const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'review-fixes-' + Date.now()));
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(run, 'exports')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const launch = () =>
    electron.launch({
      executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
      args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
      env
    });
  let app = await launch(),
    page = await app.firstWindow();
  const errors: string[] = [];
  const attach = async () => {
    page.on('pageerror', e => errors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
  };
  const change = async (id: string, v: string) => {
    await page.locator(id).fill(v);
    await page.locator(id).press('Tab');
  };
  // Actions behind "…" in the bar above the selection.
  const more = async (action: string) => {
    await page.locator('#ctx-more').click();
    await page.locator(`#ctx-menu [data-action="${action}"]`).click();
  };
  try {
    await attach();
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-place=\"line\"]').click();
    await page.keyboard.press('Enter');
    // The resize handle is only 2 mm wide: wait until the layout has settled (same position over
    // several frames) and the handle is what lies under the pointer, so the drag cannot miss it.
    const { handle, scale } = (await (
      await page.waitForFunction(
        () => {
          const w = window as typeof window & { __handle?: { key: string; frames: number } | null };
          const h = document.querySelector('#paper [data-handle]');
          if (!h || document.querySelector('#dialog[open]')) return (w.__handle = null);
          const r = h.getBoundingClientRect(),
            key = [r.x, r.y, r.width, r.height].join();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          const last = w.__handle;
          w.__handle = { key, frames: last?.key === key ? last.frames + 1 : 0 };
          if (w.__handle.frames < 10 || !hit?.closest('[data-handle]')) return null;
          return {
            handle: { x: r.x, y: r.y, width: r.width, height: r.height },
            scale: document.querySelector('#paper')!.getScreenCTM()!.a
          };
        },
        null,
        { polling: 'raf' }
      )
    ).jsonValue())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 - 38 * scale, handle.y + handle.height / 2, {
      steps: 5
    });
    await page.mouse.up();
    const resized = await page.evaluate(() => {
      DM.validateProject(Studio.project);
      return { w: Studio.project.items[0].w, h: Studio.project.items[0].h };
    });
    assert.deepEqual(resized, { w: 4, h: 0.1 });
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('[data-decal-tab="size"]').click();
    await change('#prop-w', '0');
    assert.ok((await page.locator('#toast').textContent())!.includes('between'));
    await change('#prop-w', '25');
    assert.equal(await page.evaluate(() => Studio.project.items[0].w), 25);
    await more('lock');
    for (const id of ['#prop-x', '#prop-w', '#prop-opacity']) assert.ok(await page.locator(id).isDisabled());
    const lockedX = await page.evaluate(() => Studio.project.items[0].x);
    await page.locator('#prop-x').evaluate((el: HTMLInputElement) => {
      el.value = '60';
      el.dispatchEvent(new Event('change'));
    });
    assert.equal(await page.evaluate(() => Studio.project.items[0].x), lockedX);
    await page.locator('#ctx-bar [data-action="lock"]').click();
    await change('#prop-x', '60');
    assert.equal(await page.evaluate(() => Studio.project.items[0].x), 60);
    await page.evaluate(() => {
      const g = DM.group([DM.item('rect', { x: 0, y: 0, w: 10, h: 10, fill: '#ff0000' })]);
      g.x = 195;
      g.y = 20;
      Studio.project.items = [g];
      Studio.select([g.id]);
    });
    await page.locator('[data-action="edit-group"]').click();
    await change('#group-x', '20');
    await page.locator('#group-apply').click();
    assert.ok(await page.evaluate(() => DM.warnings(Studio.project).some(w => w.type === 'margin')));
    const preview = await page.evaluate(async () => {
      const svg = Art.standalone(Studio.project.items[0]),
        im = new Image();
      im.src = Art.url(svg);
      await im.decode();
      const c = document.createElement('canvas');
      c.width = 300;
      c.height = 100;
      const ctx = c.getContext('2d');
      ctx!.drawImage(im, 0, 0, 300, 100);
      return { svg, pixel: [...ctx!.getImageData(250, 50, 1, 1).data] };
    });
    assert.ok(preview.svg.includes('width="30mm"'));
    assert.deepEqual(preview.pixel, [255, 0, 0, 255]);
    // Export PDF opens the Print step of Print & share, with the open checks pointed out.
    await page.locator('[data-action="pdf"]').first().click();
    assert.ok(await page.locator('#pp-save').isVisible());
    await page.locator('nav [data-action="editor"]').click();
    await page.locator('[data-right-tab="layout"]').click();
    const packHead = page.locator('[data-layout-open="pack"]');
    if ((await packHead.getAttribute('aria-expanded')) !== 'true') await packHead.click();
    await page.locator('#pack-apply').click();
    assert.deepEqual(await page.evaluate(() => DM.warnings(Studio.project)), []);
    assert.equal(await page.evaluate(() => DM.bounds(Studio.project.items[0]).x), 5);
    await page.locator('[data-right-tab="decal"]').click();
    await page.evaluate(() => {
      const g = DM.group([DM.item('rect', { x: 20, y: 20, w: 10, h: 10, opacity: 0.8 })]);
      g.opacity = 0.5;
      Studio.project.items = [g];
      Studio.select([g.id]);
    });
    await more('ungroup');
    assert.equal(await page.evaluate(() => Studio.project.items[0].opacity), 0.4);
    await page.evaluate(() => {
      const g = DM.group([
        DM.item('rect', { x: 0, y: 0, w: 10, h: 10 }),
        DM.item('rect', { x: 5, y: 0, w: 10, h: 10 })
      ]);
      g.opacity = 0.5;
      Studio.project.items = [g];
      Studio.select([g.id]);
    });
    const before = await page.evaluate(() => JSON.stringify(Studio.project.items));
    await more('ungroup');
    assert.equal(await page.evaluate(() => JSON.stringify(Studio.project.items)), before);
    assert.ok((await page.locator('#toast').textContent())!.includes('transparency'));
    await page.evaluate(async () => {
      const art = DM.item('rect');
      let first;
      document.querySelector('#library-search')!.value = 'no matching entries';
      for (let batch = 0; batch < 20; batch++) {
        const entries = await Library.import(
          Array.from({ length: 500 }, (_, n) => ({
            id: DM.uid(),
            name: 'Saved ' + (batch * 500 + n),
            scale: 32,
            art
          })),
          []
        );
        first = first || entries[0];
      }
      Studio.project.items[0].libraryId = first.id;
      Studio.select([Studio.project.items[0].id]);
    });
    await more('save-decal');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => document.querySelector('#dialog-error')?.textContent.includes('10,000'));
    assert.equal(await page.evaluate(() => Studio.libraryCount), 10000);
    await page.locator('#update-master').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(await page.evaluate(() => Studio.libraryCount), 10000);
    await page.locator('[data-action="export-pack"]').first().click();
    assert.ok(await page.locator('#collection-confirm').isDisabled());
    await page.locator('#project-sort').selectOption('name');
    for (let n = 0; n < 10; n++) {
      await page.waitForFunction(
        () => document.querySelector('#collection-items')?.dataset.loading === 'false'
      );
      await page.locator('#collection-all').click();
      await page.locator('#collection-next').click();
    }
    await page.waitForFunction(
      () => document.querySelector('#collection-items')?.dataset.loading === 'false'
    );
    for (let n = 0; n < 20; n++) await page.locator('.collection-item [data-select]').nth(n).check();
    assert.match((await page.locator('#collection-confirm').textContent())!, /500/);
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    const pack = JSON.parse(
      await fs.readFile(path.join(run, 'exports', 'My decal collection.sfdecal'), 'utf8')
    );
    assert.equal(pack.decals.length, 500);
    assert.equal(await page.evaluate(p => DM.readPack(p).decals.length, pack), 500);
    assert.ok(
      await page.evaluate(async () => {
        try {
          await exportDecals(Array(501).fill({ id: 'too-many' }));
          return false;
        } catch {
          return true;
        }
      })
    );
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    assert.equal(await page.evaluate(() => Studio.libraryCount), 10000);
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('save');
      ipcMain.handle('save', () => {
        throw Error('Simulated workspace write failure');
      });
    });
    await page.evaluate(() => {
      mutate(() => (project.name = 'Unsaved rescue'));
    });
    assert.ok(
      await page.evaluate(async () => {
        try {
          await Studio.flush();
          return false;
        } catch {
          return true;
        }
      })
    );
    assert(
      await page.evaluate(async () => {
        try {
          await actions.backup();
          return false;
        } catch (e) {
          return (e as Error).message.includes('Complete Backup');
        }
      })
    );
    await page.evaluate(() => actions['rescue-sheet']());
    const backup = JSON.parse(await fs.readFile(path.join(run, 'exports', 'Unsaved rescue.sfsheet'), 'utf8'));
    assert.equal(backup.project.name, 'Unsaved rescue');
    assert.equal(await page.evaluate(() => Studio.libraryCount), 10000);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          resized,
          library: 10000,
          pack: pack.decals.length,
          previewPixel: preview.pixel,
          checks:
            'all eight review reproductions fixed; safe resize restart, valid correction, locked inspector, recursive print bounds, opacity-safe ungroup, library limit/update, pack round trip, unsaved-sheet rescue during save failure',
          errors
        },
        null,
        2
      )
    );
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
