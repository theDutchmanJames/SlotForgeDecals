const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'editor-controls-' + Date.now()));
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
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.showInactive();
      w.setSize(1100, 720);
    });
    await page.waitForFunction(() => window.Studio?.ready);
  };
  const close = () => page.locator('#dialog [data-action="close"]').first().click();
  const gallery = () => page.locator('[data-action="shapes"]').click();
  try {
    await attach();
    await page.locator('#workshop [data-ws="blank"]').click();
    assert.equal(await page.locator('#ctx-bar [data-action="save-decal"]').count(), 0);
    assert.equal(await page.locator('.library-panel [data-action="import"]').count(), 0);
    await page.locator('#project-name').click();
    await page.locator('#name-input').fill('Club Racing Decals');
    await page.locator('#name-submit').click();
    assert.match((await page.locator('#project-name').getAttribute('aria-label'))!, /Click to rename/);
    await gallery();
    await page.locator('[data-place=\"rect\"]').click();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => Studio.project.items.length), 1);
    assert(!(await page.locator('#dialog').evaluate((d: HTMLDialogElement) => d.open)));
    await gallery();
    await page.locator('[data-place=\"ellipse\"]').click();
    await page.keyboard.press('Enter');
    await page.evaluate(() => Studio.select(Studio.project.items.map(i => i.id)));
    const before = await page.evaluate(() => JSON.stringify(Studio.project.items));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    assert.match((await page.locator('.dialog-head p').textContent())!, /2 selected items/);
    await page.locator('#save-decal-name').fill('Paired badge');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(
      await page.evaluate(
        async () =>
          (await desktop.readDecal((await desktop.queryLibrary({ scope: 'decals', limit: 1 })).entries[0]))
            .decal.art.children.length
      ),
      2
    );
    assert.equal(await page.evaluate(() => JSON.stringify(Studio.project.items)), before);
    await page.locator('[data-right-tab="sheet"]').click();
    await page.locator('#orientation').selectOption('landscape');
    assert.equal(await page.evaluate(() => Studio.project.orientation), 'landscape');
    assert.equal(await page.locator('#orientation').inputValue(), 'landscape');
    assert.equal(await page.evaluate(() => JSON.stringify(Studio.project.items)), before);
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.orientation), 'portrait');
    assert.equal(await page.locator('#scale-badge').textContent(), '1:32');
    await page.locator('#scale-badge').click();
    await page.waitForSelector('#new-scale');
    await close();
    await page.evaluate(async () => {
      await Library.import(
        Array.from({ length: 50 }, (_, n) => ({
          id: DM.uid(),
          name: 'Sponsor ' + n,
          scale: 32,
          art: DM.item('rect')
        })),
        []
      );
      for (let n = 0; n < 50; n++) {
        const p = DM.project('Sheet ' + n);
        await desktop.saveProject({ project: p });
      }
      revision++;
      render();
    });
    for (const view of ['grid', 'list']) {
      await page.locator('[data-action="sidebar-' + view + '"]').click();
      const b = await page
        .locator('#library-grid')
        .evaluate(e => ({ client: e.clientHeight, scroll: e.scrollHeight, height: innerHeight }));
      assert(b.scroll > b.client);
      assert(b.client < b.height * 0.4);
      await page.locator('#library-grid').evaluate(e => (e.scrollTop = 150));
      await page.evaluate(() => Studio.select([]));
      assert.equal(await page.locator('#library-grid').evaluate(e => e.scrollTop), 150);
    }
    // The left panel's tabs: Layers hides the library, Library shows it again.
    await page.locator('[data-left-tab="layers"]').click();
    assert(!(await page.locator('#library-grid').isVisible()));
    await page.locator('[data-left-tab="library"]').click();
    assert(await page.locator('#library-grid').isVisible());
    // The Decal Library page: cards in several columns, scrolling within the page.
    await page.locator('nav [data-action="library"]').click();
    await page.waitForSelector('#shelf .sh-card');
    const layout = await page.locator('#shelf .sh-grid').evaluate(e => ({
      columns: getComputedStyle(e).gridTemplateColumns.split(' ').length,
      h: e.parentElement!.clientHeight,
      scroll: e.parentElement!.scrollHeight
    }));
    assert(layout.columns >= 3, JSON.stringify(layout));
    assert(layout.scroll > layout.h);
    await page.screenshot({ path: path.join(run, 'library-page.png') });
    await page.locator('nav [data-action="editor"]').click();
    // Existing double stripes can become a configurable pattern without losing placement.
    await gallery();
    await page.locator('[data-place=\"stripe\"]').click();
    await page.keyboard.press('Enter');
    const stripe = await page.evaluate(() => JSON.parse(JSON.stringify(Studio.project.items.at(-1))));
    await page.locator('[data-action="edit-shape"]').click();
    assert.equal(await page.locator('#shape-count').inputValue(), '2');
    await page.locator('#shape-count').fill('12');
    await page.locator('#shape-apply').click();
    assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.children!.length), 12);
    assert.deepEqual(
      await page.evaluate(() => {
        const i = Studio.project.items.at(-1);
        return [i!.id, i!.x, i!.y, i!.w];
      }),
      [stripe.id, stripe.x, stripe.y, stripe.w]
    );
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.kind), 'stripe');
    await page.locator('#redo').click();
    // New native vector shapes and editable patterns, including adjust, cancel and undo.
    for (const type of ['star', 'arrow', 'checkerboard', 'stripes']) {
      // Pick it in the Shape flyout, add it with Enter, then adjust it like any placed shape.
      await gallery();
      await page.locator('[data-place="' + type + '"]').click();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.shapeOptions.type), type);
      if (type === 'star') {
        await page.locator('[data-action="edit-shape"]').click();
        await page.locator('#shape-count').fill('7');
        await page.locator('#shape-apply').click();
        assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.shapeOptions.count), 7);
      }
    }
    // Physical square sizes and stripe widths stay fixed as counts and spacing change.
    await page.evaluate(() =>
      Studio.select([Studio.project.items.find(i => i.shapeOptions?.type === 'checkerboard')!.id])
    );
    await page.locator('[data-action="edit-shape"]').click();
    await page.locator('#shape-squareSize').fill('3');
    await page.locator('#shape-columns').fill('8');
    await page.locator('#shape-rows').fill('5');
    await page.locator('#shape-apply').click();
    assert.deepEqual(
      await page.evaluate(() => {
        const i = current();
        return [i!.w, i!.h, (i!.children![0].w * i!.w) / i!.baseW, (i!.children![0].h * i!.h) / i!.baseH];
      }),
      [24, 15, 3, 3]
    );
    await page.evaluate(() =>
      Studio.select([Studio.project.items.filter(i => i.shapeOptions?.type === 'stripes').at(-1)!.id])
    );
    await page.locator('[data-action="edit-shape"]').click();
    await page.locator('#shape-count').fill('12');
    await page.locator('#shape-gapMm').fill('3');
    await page.locator('#shape-stripeWidth').fill('2');
    await page.locator('#shape-equal-widths').click();
    await page.locator('#stripe-width-0').fill('4');
    await page.locator('#stripe-width-1').fill('0.5');
    await page.screenshot({ path: path.join(run, 'stripe-widths.png') });
    await page.locator('#shape-apply').click();
    const stripeSizes = () =>
      page.evaluate(() => {
        const i = Studio.project.items.filter(i => i.shapeOptions?.type === 'stripes').at(-1),
          k = i!.h / i!.baseH;
        return {
          h: i!.h,
          widths: i!.children!.map(c => c.h * k),
          gaps: i!.children!.slice(1).map((c, n) => (c.y - i!.children![n].y - i!.children![n].h) * k)
        };
      });
    let measurements = await stripeSizes();
    assert.equal(measurements.h, 57.5);
    assert.deepEqual(measurements.widths, [4, 0.5, ...Array(10).fill(2)]);
    for (const gap of measurements.gaps) assert(Math.abs(gap - 3) < 1e-8);
    await page.locator('[data-action="edit-shape"]').click();
    assert.equal(await page.locator('#stripe-width-1').inputValue(), '0.5');
    await page.locator('#shape-gapMm').fill('5');
    await page.locator('#shape-apply').click();
    measurements = await stripeSizes();
    assert.equal(measurements.h, 79.5);
    assert.deepEqual(measurements.widths, [4, 0.5, ...Array(10).fill(2)]);
    await page.locator('#undo').click();
    assert.equal((await stripeSizes()).h, 57.5);
    await page.evaluate(() =>
      Studio.select([Studio.project.items.find(i => i.shapeOptions?.type === 'star')!.id])
    );
    await page.locator('[data-action="edit-shape"]').click();
    await page.locator('#shape-count').fill('8');
    await page.locator('#shape-apply').click();
    assert.equal(
      await page.evaluate(
        () => Studio.project.items.find(i => i.shapeOptions?.type === 'star')!.points!.length
      ),
      16
    );
    await page.locator('#undo').click();
    assert.equal(
      await page.evaluate(
        () => Studio.project.items.find(i => i.shapeOptions?.type === 'star')!.points!.length
      ),
      14
    );
    // Reopening and resizing patterns must preserve user colours, including sub-millimetre cells.
    for (const type of ['checkerboard', 'stripes']) {
      await page.evaluate(
        type => Studio.select([Studio.project.items.find(i => i.shapeOptions?.type === type)!.id]),
        type
      );
      await page.locator('[data-action="edit-shape"]').click();
      await page.locator('#shape-fill').fill('#123456');
      await page.locator('#shape-fill2').fill('#abcdef');
      await page.locator('#shape-apply').click();
      await page.evaluate(() =>
        mutate(() => {
          const i = current();
          i!.w = 1;
          i!.h = 1;
        })
      );
      await page.locator('[data-action="edit-shape"]').click();
      assert.equal(await page.locator('#shape-fill').inputValue(), '#123456');
      assert.equal(await page.locator('#shape-fill2').inputValue(), '#abcdef');
      await page
        .locator(type === 'stripes' ? '#shape-count' : '#shape-columns')
        .fill(type === 'stripes' ? '12' : '20');
      await page.locator('#shape-apply').click();
      const saved = await page.evaluate(() => JSON.parse(JSON.stringify(current())));
      if (type === 'stripes') {
        assert.equal(saved.w, 1);
        assert(Math.abs(saved.h - 1) < 1e-8);
      } else {
        assert.equal(saved.w, 2.5);
        assert.equal(saved.h, 0.625);
      }
      assert.equal(saved.children[0].fill, '#123456');
      assert.equal(saved.children[1].fill, '#abcdef');
    }
    await gallery();
    await page.screenshot({ path: path.join(run, 'shape-toolbox.png') });
    await page.locator('#make-flyout [data-fly-close]').click();
    // A placed pattern is adjusted from the Decal tab: invalid counts cannot be applied.
    await page.evaluate(() =>
      Studio.select([Studio.project.items.find(i => i.shapeOptions?.type === 'checkerboard')!.id])
    );
    await page.locator('[data-action="edit-shape"]').click();
    await page.locator('#shape-columns').fill('21');
    assert(await page.locator('#shape-apply').isDisabled());
    await page.locator('#shape-columns').fill('6');
    await page.screenshot({ path: path.join(run, 'pattern-preview.png') });
    await close();
    await page.evaluate(() => {
      Studio.project.items = Studio.project.items.filter(i => i.shapeOptions);
      Studio.select([]);
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Club Racing Decals.pdf')),
        'application/pdf'
      ),
      pdf = doc.loadPage(0);
    let paths = 0,
      images = 0;
    const printedStripes: { y: number; h: number }[] = [];
    const device = new m.Device({
      fillPath(p, _eo, ctm) {
        paths++;
        const points: number[][] = [];
        p.walk({
          moveTo(x, y) {
            points.push([x, y]);
          },
          lineTo(x, y) {
            points.push([x, y]);
          },
          closePath() {}
        });
        if (!points.length) return;
        const xs = points.map(([x, y]) => ((x * ctm[0] + y * ctm[2] + ctm[4]) * 25.4) / 72),
          ys = points.map(([x, y]) => ((x * ctm[1] + y * ctm[3] + ctm[5]) * 25.4) / 72);
        if (Math.abs(Math.max(...xs) - Math.min(...xs) - 60) < 0.01)
          printedStripes.push({ y: Math.min(...ys), h: Math.max(...ys) - Math.min(...ys) });
      },
      fillImage() {
        images++;
      }
    });
    pdf.run(device, m.Matrix.identity);
    device.close();
    device.destroy();
    pdf.destroy();
    doc.destroy();
    assert(paths >= 20);
    assert.equal(images, 0);
    printedStripes.sort((a, b) => a.y - b.y);
    assert.equal(printedStripes.length, 12);
    for (let n = 0; n < 12; n++) {
      assert(Math.abs(printedStripes[n].h - [4, 0.5, ...Array(10).fill(2)][n]) < 0.01);
      if (n)
        assert(Math.abs(printedStripes[n].y - printedStripes[n - 1].y - printedStripes[n - 1].h - 3) < 0.01);
    }
    for (const theme of ['dark', 'light'])
      for (const width of [1100, 1400, 1600]) {
        await page.evaluate(t => setTheme(t), theme);
        await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setSize(w, 800), width);
        // Workbench top bar: its parts fit the window on one line and never overlap.
        const boxes = await page.locator('.wb-top > :not(.spacer)').evaluateAll(els =>
          els.map(e => {
            const r = e.getBoundingClientRect();
            return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
          })
        );
        for (const b of boxes) assert(b.x >= 0 && b.right <= width);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i],
              b = boxes[j];
            assert(
              a.right <= b.x + 0.1 || b.right <= a.x + 0.1 || a.bottom <= b.y + 0.1 || b.bottom <= a.y + 0.1
            );
          }
        for (const b of boxes)
          assert(b.y >= 0 && b.bottom <= 56.5, 'Inside the top bar: ' + JSON.stringify(b));
        // The sheet's name sits above its saved state and paper facts.
        const rect = (s: string) =>
          page.locator(s).evaluate(e => {
            const r = e.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom };
          });
        assert((await rect('#project-name')).bottom <= (await rect('.wb-sheet-meta')).top + 0.5);
        await page.screenshot({ path: path.join(run, 'editor-' + theme + '-' + width + '.png') });
      }
    await page.locator('#print-menu-button').click();
    await page.locator('#print-menu [data-action="export-sheet"]').click();
    await page.waitForSelector('#collection-confirm');
    await page.waitForFunction(
      () => document.querySelector('#collection-items')?.dataset.loading === 'false'
    );
    assert.equal(await page.locator('[data-select]:checked').count(), 1);
    await close();
    await page.locator('nav [data-action="sharing"]').click();
    await page.locator('.pp-step[data-pp-step="share"]').click();
    await page.locator('#print-page [data-alias="export-sheet"]').click();
    await page.waitForSelector('#collection-confirm');
    await page.waitForFunction(
      () => document.querySelector('#collection-items')?.dataset.loading === 'false'
    );
    assert.equal(await page.locator('[data-select]:checked').count(), 1);
    await close();
    await page.locator('nav [data-action="editor"]').click();
    await page.locator('#sheet-menu-button').click();
    await page.locator('#sheet-menu [data-action="new"]').click();
    await page.waitForFunction(() => !projectTask);
    assert.equal(await page.evaluate(() => Studio.project.name), 'Untitled sheet');
    assert(
      (await page.evaluate(() => desktop.listProjects())).entries.some(
        (e: { name: string }) => e.name === 'Club Racing Decals'
      )
    );
    await page.locator('[data-left-tab="layers"]').click();
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    assert(!(await page.locator('#library-grid').isVisible()), 'the chosen tab is remembered');
    await page.locator('[data-left-tab="library"]').click();
    assert.equal(await page.locator('#library-grid').getAttribute('data-library-view'), 'list');
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        paths,
        images,
        checks:
          'two-column scrollable libraries with 50 entries, bounded/collapsible sidebar, grid/list persistence, selected-artwork save, visible naming, orientation/undo, scale label, Add Sheet and consistent export, native vector shapes and parameter editing, PDF, compact layouts',
        errors
      })
    );
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
