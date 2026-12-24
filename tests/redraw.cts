// The Car and Print pages redraw only what changed. After every edit here the page must be exactly
// what a full redraw makes, untouched decals must keep their elements, and the editor behind the page
// must be up to date when it comes back. Also: the favourites count without counting the whole library.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'redraw-' + Date.now()));
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(run, 'exports')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
    args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
    env
  });
  const page = await app.firstWindow(),
    errors: string[] = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  try {
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 950);
      w.showInactive();
    });
    await page.waitForFunction(() => window.Studio?.ready);
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.evaluate(() => {
      const picture = document.createElement('canvas');
      picture.width = picture.height = 20;
      const src = picture.toDataURL();
      mutate(() => {
        project.pages = 2;
        project.items = Array.from({ length: 24 }, (_, n) => {
          const place = {
            id: 'd' + n,
            name: 'Decal ' + (n % 9),
            page: n < 18 ? 0 : 1,
            x: 10 + (n % 6) * 25,
            y: 10 + Math.floor(n / 6) * 25,
            w: 12 + (n % 9),
            h: 10,
            carPositions: n % 3 ? { side: { x: n * 3, y: 8 } } : undefined
          };
          return n % 3 === 0
            ? DM.item('image', { ...place, src, pixelsW: 20, pixelsH: 20 })
            : n % 3 === 1
              ? DM.item('text', { ...place, text: 'No ' + n })
              : DM.item('rect', place);
        });
      });
    });

    // Random edits, focus changes, undo and redo; the same seed every time.
    const compared = await page.evaluate(async () => {
      let seed = 7;
      const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      // White ink and cut lines are drawn in later, and a flashing mark is numbered: neither counts.
      const look = (host: Element) => {
        const copy = host.cloneNode(true) as Element;
        for (const el of copy.querySelectorAll('.pp-white,.pp-cut')) el.remove();
        return copy.innerHTML;
      };
      const check = (id: string, draw: () => void, what: string) => {
        const host = document.getElementById(id)!,
          partial = look(host);
        host.innerHTML = '';
        draw();
        if (partial !== look(host)) throw Error(`${id} differs from a full redraw after ${what}`);
      };
      const edits: Record<string, () => void> = {
        move: () => {
          const i = project.items[random(project.items.length)];
          mutate(() => {
            i.x += 1;
            i.carPositions = { side: { x: random(90), y: 6 }, top: { x: random(90), y: 9 } };
          });
        },
        'take off': () => mutate(() => delete project.items[random(project.items.length)].carPositions),
        resize: () => mutate(() => (project.items[random(project.items.length)].w = 5 + random(20))),
        rename: () => mutate(() => (project.items[random(project.items.length)].name = 'New ' + random(5))),
        remove: () => mutate(() => project.items.splice(random(project.items.length), 1)),
        add: () =>
          mutate(() =>
            project.items.splice(
              random(project.items.length),
              0,
              DM.item('rect', { id: DM.uid(), name: 'Added', x: 30, y: 30, w: 9, h: 9 })
            )
          ),
        order: () => mutate(() => project.items.push(project.items.splice(random(5), 1)[0])),
        car: () => mutate(() => (project.preview.length = 100 + random(40))),
        margin: () => mutate(() => (project.margin = 5 + random(6))),
        undo: () => actions.undo(),
        redo: () => actions.redo()
      };
      const names = Object.keys(edits);
      let n = 0;
      CarPage.show();
      await loadCar(carBody());
      for (; n < 90; n++) {
        const name = names[random(names.length)];
        edits[name]();
        const rows = document.querySelectorAll<HTMLElement>('#cp-list button');
        if (n % 3 === 0) rows[random(rows.length)].click();
        if (n % 20 === 9) document.querySelectorAll<HTMLElement>('[data-cp-view]')[random(3)].click();
        check('car-page', () => CarPage.render(), `edit ${n} (${name})`);
      }
      for (const step of ['check', 'proof', 'print', 'cut']) {
        PrintPage.show(step);
        for (let k = 0; k < 20; k++, n++) {
          const name = names[random(names.length)];
          edits[name]();
          if (k % 4 === 0)
            document.querySelectorAll<HTMLElement>('[data-pp-page],[data-pp-overlay]')[random(4)]?.click();
          check('print-page', () => PrintPage.render(), `edit ${n} (${name}, ${step})`);
        }
      }
      PrintPage.hide();
      return n;
    });
    assert.equal(compared, 170);

    // One decal moved: every other decal keeps its element, on both pages, and so do its pictures.
    const kept = await page.evaluate(() => {
      settings.carPageView = 'both';
      mutate(() => {
        for (const i of project.items) i.carPositions = { side: { x: 10, y: 6 } };
      });
      const count = (open: () => void, selector: string) => {
        open();
        const before = [...document.querySelectorAll(selector)],
          i = project.items.find(i => i.page === 0 && !i.locked)!;
        mutate(() => {
          i.x += 0.5;
          i.carPositions = { side: { x: (i.carPositions?.side?.x || 0) + 1, y: 6 } };
        });
        const after = new Set(document.querySelectorAll(selector));
        return [before.length, before.filter(el => !after.has(el)).length];
      };
      return [
        count(() => CarPage.show(), '[data-cp-svg="side"] > g'),
        count(() => PrintPage.show('proof'), '#pp-sheet > g:not(.pp-mark)')
      ];
    });
    for (const [all, replaced] of kept) {
      assert(all > 3, JSON.stringify(kept));
      assert(replaced <= 1, 'only the moved decal is drawn again: ' + JSON.stringify(kept));
    }

    // The editor is not drawn while a page covers it, and is right when it comes back.
    const paper = await page.evaluate(() => {
      const before = $('#paper').innerHTML;
      mutate(() => (project.items[0].x += 7));
      const covered = $('#paper').innerHTML === before;
      PrintPage.hide();
      const back = $('#paper').innerHTML;
      renderPaper();
      return { covered, changed: back !== before, same: back === $('#paper').innerHTML };
    });
    assert.deepEqual(paper, { covered: true, changed: true, same: true });

    // Flash the same mark twice: it flashes both times.
    await page.evaluate(() => {
      mutate(() => (project.items[0].x = 0));
      PrintPage.show('check');
    });
    for (let n = 0; n < 2; n++) {
      await page.locator('[data-pp-show]').first().click();
      assert.equal(await page.locator('#pp-sheet .pp-mark.flash').count(), 1);
      await page.waitForFunction(() => !document.querySelector('.pp-mark.flash'));
    }

    // Favourites are counted along, also with two quick clicks, and agree with the library itself.
    await page.evaluate(async () => {
      for (let n = 0; n < 4; n++)
        await Library.save(
          {
            id: 'fav' + n,
            name: 'Fav ' + n,
            scale: 32,
            tags: 'A',
            art: DM.item('rect', { w: 9, h: 9 })
          } as any,
          []
        );
      Shelf.show();
    });
    await page.waitForFunction(() => document.querySelectorAll('[data-fav]').length === 4);
    const shown = () => page.locator('[data-shelf="favourite"] .n').textContent();
    const agrees = async (n: number) => {
      await page.waitForFunction(
        n => document.querySelector('[data-shelf="favourite"] .n')?.textContent === String(n),
        n
      );
      assert.equal((await page.evaluate(() => desktop.libraryShelves())).favourites, n);
    };
    await page.locator('[data-fav]').nth(0).click();
    await agrees(1);
    await page.locator('[data-fav]').nth(1).click();
    await agrees(2);
    await page.evaluate(() => {
      const star = document.querySelectorAll<HTMLElement>('[data-fav]')[2];
      star.click();
      star.click();
    });
    await page.waitForTimeout(300);
    await agrees(2);
    await page.locator('[data-fav]').nth(0).click();
    await agrees(1);
    assert.equal(await shown(), '1');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result: 'passed', compared, kept }));
  } catch (e) {
    await page.screenshot({ path: path.join(run, 'failure.png') }).catch(() => {});
    throw e;
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
