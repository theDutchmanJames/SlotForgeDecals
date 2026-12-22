const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'paths-' + Date.now()));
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
      w.setSize(1400, 900);
    });
    await page.waitForFunction(() => window.Studio?.ready);
  };
  const close = async () => {
    if (await page.locator('#path-cancel').count()) await page.locator('#path-cancel').click();
    else if (await page.locator('#combine-cancel').count()) await page.locator('#combine-cancel').click();
    else await page.locator('#dialog [data-action="close"]').first().click();
  };
  const pos = async (x: number, y: number) =>
    page.locator('#paper').evaluate(
      async (el: SVGGraphicsElement, [x, y]) => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM()!);
        return { x: p.x, y: p.y };
      },
      [x, y]
    );
  const click = async (x: number, y: number) => {
    const p = await pos(x, y);
    await page.mouse.click(p.x, p.y);
  };
  const drag = async (a: [number, number], b: [number, number]) => {
    const p = await pos(...a),
      q = await pos(...b);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(q.x, q.y, { steps: 10 });
    await page.mouse.up();
  };
  const newPath = async () => {
    await page.locator('.tool-rail [data-action="draw-path"]').click();
    assert(!(await page.locator('#dialog').evaluate((d: HTMLDialogElement) => d.open)));
    assert(await page.locator('#inspector #path-controls').isVisible());
  };
  try {
    await attach();
    await page.locator('#workshop [data-ws="blank"]').click();
    // Drafts stay on the main canvas and are not accidentally saved or lost on tool changes.
    await newPath();
    const pressAt = await pos(20, 20),
      dragTo = await pos(30, 30);
    await page.mouse.move(pressAt.x, pressAt.y);
    await page.mouse.down();
    await page.mouse.move(dragTo.x, dragTo.y);
    await page.keyboard.press('Control+z');
    await page.mouse.up();
    assert(await page.locator('#path-apply').isDisabled());
    await close();
    await newPath();
    await click(20, 20);
    await page.evaluate(() => Studio.flush());
    assert.equal(await page.evaluate(() => Studio.project.items.length), 0);
    await page.locator('#sheet-menu-button').click();
    await page.locator('#sheet-menu [data-action="new"]').click();
    assert(await page.locator('#path-controls').isVisible());
    assert.equal(await page.evaluate(() => Studio.project.items.length), 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#path-controls').count(), 0);
    await newPath();
    await click(20, 20);
    await click(70, 20);
    await page.locator('#path-width').fill('1.2');
    const physical = await page.locator('#path-drawing').innerHTML();
    const zoomAt = await pos(40, 40);
    await page.mouse.move(zoomAt.x, zoomAt.y);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    assert.equal(await page.locator('#path-width').inputValue(), '1.2');
    assert.equal(await page.locator('#path-drawing').innerHTML(), physical);
    await page.locator('#undo').click();
    assert(await page.locator('#path-apply').isDisabled());
    await page.locator('#redo').click();
    assert(!(await page.locator('#path-apply').isDisabled()));
    await page.locator('.tool-rail [data-flyout="text"]').click();
    // The Text flyout waits for the sheet: Enter adds it in free space, Enter again ends typing.
    await page.keyboard.press('Enter');
    await page.waitForSelector('#text-inline');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#path-controls').count(), 0);
    assert.deepEqual(await page.evaluate(() => Studio.project.items.map(i => i.kind)), ['path', 'text']);
    await page.locator('#undo').click();
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 0);
    await page.locator('#zoom').click();
    await newPath();
    await drag([20, 20], [30, 10]);
    await drag([70, 20], [85, 35]);
    await click(60, 70);
    await click(20, 20);
    assert(await page.locator('#path-closed').isChecked());
    await page.screenshot({ path: path.join(run, 'bezier-editor.png') });
    await page.locator('#path-apply').click();
    const initial = await page.evaluate(() => DM.clone(current()));
    assert.equal(initial!.kind, 'path');
    assert(initial!.pathContours![0].closed);
    assert.equal(initial!.pathContours![0].nodes.length, 3);
    assert.notDeepEqual(initial!.pathContours![0].nodes[0].p, initial!.pathContours![0].nodes[0].o);
    await page.locator('[data-action="edit-path"]').click();
    await click(20, 20);
    await page.locator('#path-insert').click();
    await page.locator('#path-apply').click();
    assert.equal(await page.evaluate(() => current()!.pathContours![0].nodes.length), 4);
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.items[0].pathContours![0].nodes.length), 3);
    // Opening and finishing an unchanged path must preserve the project and Redo stack.
    const unchanged = await page.evaluate(() => ({
      project: DM.clone(project),
      history: undoSteps.length,
      future: future.length
    }));
    assert(unchanged.future > 0);
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('[data-action="edit-path"]').click();
    await page.locator('#path-apply').click();
    assert.deepEqual(
      await page.evaluate(() => ({
        project: DM.clone(project),
        history: undoSteps.length,
        future: future.length
      })),
      unchanged
    );
    assert(!(await page.locator('#redo').isDisabled()));
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('[data-action="edit-path"]').click();
    await click(20, 20);
    await drag([30, 10], [35, 5]);
    assert(Math.abs(Number(await page.locator('[data-path-handle="o"]').getAttribute('cx')) - 35) < 0.001);
    await page.locator('#path-undo').click();
    await click(20, 20);
    await page.locator('#path-corner').click();
    await page.locator('#path-undo').click();
    await close();
    assert.deepEqual(await page.evaluate(() => DM.clone(Studio.project.items[0])), initial);
    await newPath();
    await page.locator('[data-path-mode="freehand"]').click();
    const start = await pos(30, 100);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let n = 1; n <= 30; n++) {
      const p = await pos(30 + n * 2, 100 + Math.sin(n / 5) * 8);
      await page.mouse.move(p.x, p.y);
    }
    await page.mouse.up();
    const drawn = await page.evaluate(() => ({
      enabled: !$('#path-apply').disabled,
      info: $('#path-info').textContent,
      error: $('#path-error').textContent,
      points: $$('#path-nodes [data-path-point]').length,
      mode: $$('[data-path-mode]')
        .filter(b => b.getAttribute('aria-pressed') === 'true')
        .map(b => b.dataset.pathMode),
      paper: $('#paper').getBoundingClientRect().toJSON(),
      surface: $('#sheet-scroll').getBoundingClientRect().toJSON()
    }));
    if (!drawn.enabled) {
      await page.screenshot({ path: path.join(run, 'freehand-failure.png') });
      throw Error('Freehand gesture did not create a path: ' + JSON.stringify(drawn));
    }
    await page.locator('#path-apply').click();
    const open = await page.evaluate(() => DM.clone(current()));
    assert(!open!.pathContours![0].closed);
    assert(open!.pathContours![0].nodes.length < 31);
    await page.locator('[data-action="edit-path"]').click();
    assert.equal(await page.locator('#paper').getAttribute('viewBox'), '0 0 210 297');
    await page.locator('#path-width').fill('0');
    assert(await page.locator('#path-apply').isDisabled());
    await close();
    await page.evaluate(() => {
      const a = DM.item('rect', { x: 30, y: 30, w: 60, h: 40, name: 'Base' }),
        b = DM.item('ellipse', { x: 45, y: 40, w: 20, h: 20, name: 'Cutter' });
      mutate(() => {
        project.items = [a, b];
        selected = new Set();
      });
    });
    await page.locator('.tool-rail [data-action="combine-shapes"]').click();
    assert(!(await page.locator('#dialog').evaluate((d: HTMLDialogElement) => d.open)));
    assert(await page.locator('#combine-apply').isDisabled());
    await click(35, 35);
    await page.keyboard.down('Shift');
    await click(55, 50);
    await page.keyboard.up('Shift');
    assert(!(await page.locator('#combine-apply').isDisabled()));
    await page.locator('#combine-operation').selectOption('subtract');
    await page.screenshot({ path: path.join(run, 'cut-preview.png') });
    await page.locator('#combine-apply').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 1);
    assert.equal(await page.evaluate(() => current()!.pathContours!.length), 2);
    const cut = await page.evaluate(() => DM.clone(current()));
    const pixels = await page.evaluate(async () => {
      const i = current()!,
        img = new Image();
      img.src = Art.url(Art.standalone(i));
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 400;
      const ctx = c.getContext('2d');
      ctx!.drawImage(img, 0, 0, 600, 400);
      return {
        hole: [...ctx!.getImageData(250, 200, 1, 1).data],
        solid: [...ctx!.getImageData(50, 50, 1, 1).data]
      };
    });
    assert.equal(pixels.hole[3], 0);
    assert.equal(pixels.solid[3], 255);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-name').fill('Cut badge');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.deepEqual(
      await page.evaluate(
        async () =>
          (await desktop.readDecal((await desktop.queryLibrary({ scope: 'decals', limit: 1 })).entries[0]))
            .decal.art.pathContours
      ),
      cut!.pathContours
    );
    await page.evaluate(() => {
      project.name = 'Path verification';
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Path verification.pdf')),
        'application/pdf'
      ),
      pdf = doc.loadPage(0);
    let paths = 0,
      images = 0,
      curves = 0;
    const device = new m.Device({
      fillPath(p) {
        paths++;
        p.walk({
          moveTo() {},
          lineTo() {},
          curveTo() {
            curves++;
          },
          closePath() {}
        });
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
    assert(paths > 0);
    assert(curves >= 4);
    assert.equal(images, 0);
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 2);
    await page.evaluate(() => Studio.select(Studio.project.items.map(i => i.id)));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="combine-shapes"]').click();
    await page.locator('#combine-keep').check();
    await page.locator('#combine-apply').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 3);
    await page.evaluate(() => Studio.select([Studio.project.items.at(-1)!.id]));
    await page.locator('[data-action="edit-path"]').click();
    await page.evaluate(() => setTheme('light'));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1100, 720));
    await page.screenshot({ path: path.join(run, 'path-light-compact.png') });
    assert(await page.locator('#path-apply').isVisible());
    assert(await page.evaluate(() => $('#inspector').scrollWidth <= $('#inspector').clientWidth + 1));
    await close();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1400, 900));
    // A focused inspector field still honours Ctrl+S and saves the committed path to the library.
    await newPath();
    await click(100, 100);
    await click(130, 120);
    await page.locator('#path-width').fill('1.7');
    await page.keyboard.press('Control+s');
    // Ctrl+S finishes the path and opens Keep a version; Enter keeps it in the Workshop.
    await page.locator('#version-name').waitFor();
    await page.locator('#version-name').press('Enter');
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent!.startsWith('Kept as a version')
    );
    await page.waitForFunction(() => !CanvasTools.active && !projectTask);
    assert.equal(await page.evaluate(() => current()!.strokeWidth), 1.7);
    assert(
      await page.evaluate(async () => {
        const entries = await desktop.listProjects();
        const saved = await desktop.readProject(
          entries.entries.find((e: { id: string }) => e.id === project.id),
          true
        );
        return saved.project.items.some(
          (i: { id: string; strokeWidth: number }) => i.id === current()!.id && i.strokeWidth === 1.7
        );
      })
    );
    // Invalid widths cannot silently finish or save an unfinished draft.
    await page.locator('[data-action="edit-path"]').click();
    const validBefore = await page.evaluate(() => JSON.stringify(project));
    await page.locator('#path-width').fill('0');
    await page.keyboard.press('Control+s');
    assert(await page.locator('#path-controls').isVisible());
    assert.equal(await page.evaluate(() => JSON.stringify(project)), validBefore);
    await close();
    // Previews stay at the resulting layer position; handles remain above the sheet artwork.
    await page.evaluate(() => {
      const a = DM.item('rect', { x: 30, y: 30, w: 60, h: 40 }),
        b = DM.item('ellipse', { x: 45, y: 40, w: 20, h: 20 }),
        cover = DM.item('rect', { x: 40, y: 35, w: 10, h: 10, fill: '#00ff00' });
      mutate(() => {
        project.items = [a, b, cover];
        selected = new Set([a.id, b.id]);
      });
    });
    await page.locator('.tool-rail [data-action="combine-shapes"]').click();
    await page.locator('#combine-keep').check();
    assert(
      await page.evaluate(() => {
        const overlay = $('#canvas-tool-overlay'),
          cover = $$('#paper .sheet-item').at(-1)!;
        return (
          !!(overlay.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          $$('#paper .sheet-item')
            .slice(0, 2)
            .every(el =>
              [...el.firstElementChild!.children]
                .filter(
                  c =>
                    !c.classList.contains('item-hit') &&
                    !c.classList.contains('selection') &&
                    !c.classList.contains('handle')
                )
                .every(c => (c as SVGElement).style.opacity === '1')
            )
        );
      })
    );
    assert(await page.evaluate(() => $('#inspector').scrollWidth <= $('#inspector').clientWidth + 1));
    await page.screenshot({ path: path.join(run, 'review-layer-preview.png') });
    await page.locator('#combine-apply').click();
    assert.equal(await page.evaluate(() => project.items[2].kind), 'path');
    await page.locator('[data-action="edit-path"]').click();
    await page.locator('#path-width').fill('.7');
    assert(
      await page.evaluate(() => {
        const art = $('#path-drawing'),
          cover = $$('#paper .sheet-item').at(-1)!,
          nodes = $('#path-nodes');
        return (
          !!(art.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          !!(cover.compareDocumentPosition(nodes) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          $$('#path-drawing').length === 1
        );
      })
    );
    await close();
    await page.evaluate(() => {
      mutate(() => {
        project.items = project.items.filter(i => i.kind === 'path');
      });
    });
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.kind), 'path');
    assert.equal(
      await page.evaluate(
        async () =>
          (await desktop.readDecal((await desktop.queryLibrary({ scope: 'decals', limit: 1 })).entries[0]))
            .decal.art.pathContours.length
      ),
      2
    );
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        paths,
        curves,
        images,
        pixels,
        checks:
          'main-canvas tool launchers and right inspector, pending draft/autosave protection, safe tool switching, Ctrl-wheel, canvas selection for merge/cut, pen/Bezier drawing, closure, point insertion, freehand smoothing, cancel and undo, real transparent cuts, keeping originals, editable library and restart, curved vector PDF, themes',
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
