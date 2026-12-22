const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'vector-edit-' + Date.now()));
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
  // Edit vector works over the sheet: Cancel ends it; other windows still close with their ✕.
  const close = async () => {
    if (await page.locator('#vector-cancel').count()) await page.locator('#vector-cancel').click();
    else await page.locator('#dialog [data-action="close"]').first().click();
  };
  const open = () => page.locator('[data-action="edit-vector"]').click();
  const state = () => page.evaluate(() => DM.clone(Studio.project.items[0]));
  try {
    await attach();
    await page.locator('#workshop [data-ws="blank"]').click();
    const source =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><style>:root{fill:white} .paint{fill:url(#paint)} rect:nth-child(2){stroke:none}</style><defs><linearGradient id="paint"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient><clipPath id="clip"><rect width="60" height="40"/></clipPath><path id="glyph" d="M0 0h8v8h-8z"/></defs><rect id="background" width="100" height="60"/><g transform="translate(20 10)" clip-path="url(#clip)"><rect id="colour" class="paint" width="60" height="40"/><rect id="white-detail" x="20" y="10" width="10" height="10" fill="white"/><use id="instance" href="#glyph" x="40" y="20" fill="black"/></g></svg>';
    await page.evaluate(svg => {
      const i = DM.item('svg', {
        name: 'Editable vector',
        svg,
        x: 20,
        y: 30,
        w: 40,
        h: 24,
        rotation: 15,
        carPositions: { side: { x: 35, y: 15 } }
      });
      Studio.project.items = [i];
      Studio.select([i.id]);
    }, source);
    const before = await state();
    await open();
    assert(await page.locator('#vector-apply').isDisabled());
    await page.locator('#vector-art #white-detail').click();
    assert.match((await page.locator('#vector-selected').textContent())!, /white-detail/);
    await page.keyboard.press('Delete');
    assert.equal(
      await page.locator('#vector-art #white-detail').evaluate(e => getComputedStyle(e).display),
      'none'
    );
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
    assert.notEqual(
      await page.locator('#vector-art #white-detail').evaluate(e => getComputedStyle(e).display),
      'none'
    );
    await page.locator('#vector-white').click();
    assert.match((await page.locator('#vector-selected').textContent())!, /background/);
    await page.screenshot({ path: path.join(run, 'vector-selected-dark.png') });
    await page.locator('#vector-remove').click();
    assert.equal(
      await page.locator('#vector-art #background').evaluate(e => getComputedStyle(e).display),
      'none'
    );
    assert.equal(
      await page.locator('#vector-art #white-detail').evaluate(e => getComputedStyle(e).display),
      'inline'
    );
    await page.locator('#vector-undo').click();
    assert.notEqual(
      await page.locator('#vector-art #background').evaluate(e => getComputedStyle(e).display),
      'none'
    );
    await page.locator('#vector-redo').click();
    await page.locator('#vector-zoom').selectOption('4');
    await page.locator('[data-vector-bg="dark"]').click();
    await page.locator('#vector-restore').click();
    assert(await page.locator('#vector-apply').isDisabled());
    await page.locator('#vector-undo').click();
    await close();
    assert.deepEqual(await state(), before);
    await open();
    await page.locator('#vector-white').click();
    await page.locator('#vector-remove').click();
    await page.locator('#vector-apply').click();
    const edited = await state();
    assert.equal(edited.vectorSource.svg, source);
    for (const key of ['x', 'y', 'w', 'h', 'rotation', 'carPositions'])
      assert.deepEqual(edited[key], before[key]);
    assert.match(edited.svg, /linearGradient/);
    assert.match(edited.svg, /clipPath/);
    assert(!edited.svg.includes('data-vector'));
    const pixels = await page.evaluate(async () => {
      const i = Studio.project.items[0],
        img = new Image();
      img.src = Art.url(Art.standalone({ ...i, rotation: 0, flipX: false, flipY: false }));
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 100;
      c.height = 60;
      const ctx = c.getContext('2d');
      ctx!.drawImage(img, 0, 0, 100, 60);
      return {
        corner: [...ctx!.getImageData(2, 2, 1, 1).data],
        white: [...ctx!.getImageData(45, 25, 1, 1).data],
        ink: [...ctx!.getImageData(25, 15, 1, 1).data]
      };
    });
    assert.equal(pixels.corner[3], 0);
    assert.deepEqual(pixels.white, [255, 255, 255, 255]);
    assert.equal(pixels.ink[3], 255);
    await page.evaluate(() => actions.undo());
    assert.equal((await state()).svg, before.svg);
    await page.evaluate(() => actions.redo());
    assert.deepEqual(await state(), edited);
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Untitled sheet.pdf')),
        'application/pdf'
      );
    let images = 0,
      paths = 0;
    const sh = doc.loadPage(0),
      device = new m.Device({
        fillPath() {
          paths++;
        },
        fillImage() {
          images++;
        }
      });
    sh.run(device, m.Matrix.identity);
    device.close();
    device.destroy();
    sh.destroy();
    doc.destroy();
    assert.equal(images, 0);
    assert(paths > 0);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.evaluate(async () => {
      await exportDecals((await Library.query({ limit: 1 })).entries);
      await Studio.flush();
    });
    const pack = JSON.parse(await fs.readFile(path.join(run, 'exports', 'Editable vector.sfdecal'), 'utf8'));
    assert.equal(pack.decals[0].art.vectorSource.svg, source);
    await page.evaluate(() => setTheme('light'));
    await open();
    await page.locator('#vector-zoom').selectOption('2');
    await page.locator('[data-vector-bg="light"]').click();
    await page.screenshot({ path: path.join(run, 'vector-edited-light.png') });
    const foot = await page.locator('#vector-lens .lens-bar').boundingBox();
    assert(foot!.y + foot!.height <= (await page.evaluate(() => innerHeight)));
    await close();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    assert.equal((await state()).vectorSource.svg, source);
    await open();
    await page.locator('#vector-restore').click();
    await page.locator('#vector-apply').click();
    assert(!(await state()).vectorSource);
    assert.equal((await state()).svg, await page.evaluate(s => Art.sanitize(s).svg, source));
    await page.evaluate(() =>
      mutate(() => {
        project.items[0].locked = true;
      })
    );
    // A locked decal's bar offers only Unlock and Duplicate, so Edit vector is out of reach.
    await page.locator('#ctx-bar [data-action="lock"]').waitFor();
    assert.equal(await page.locator('#ctx-bar [data-action="edit-vector"]').count(), 0);
    // Referenced drawing nodes cannot silently erase linked instances.
    assert(
      await page.evaluate(() => {
        const e = VectorEdit.load(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect id="a" width="5" height="5"/><use href="#a" x="5"/></svg>'
        );
        try {
          e.remove(0);
          return false;
        } catch {
          return true;
        }
      })
    );
    // Removing a child of a referenced group must not alter every linked copy.
    assert(
      await page.evaluate(() => {
        const e = VectorEdit.load(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><g id="shared"><rect width="10" height="10" fill="white"/></g><use href="#shared" x="10"/></svg>'
          ),
          before = e.svg();
        try {
          e.remove(0);
          return false;
        } catch {
          return before === e.svg();
        }
      })
    );
    // visibility is inherited but can be explicitly overridden on the drawn child.
    await page.evaluate(() => {
      const i = DM.item('svg', {
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><g visibility="hidden"><rect id="visible-child" visibility="visible" width="10" height="10" fill="white"/></g><circle cx="15" cy="5" r="3" fill="red"/></svg>'
      });
      mutate(() => {
        project.items = [i];
        selected = new Set([i.id]);
      });
    });
    await open();
    await page.locator('#vector-white').click();
    assert.match((await page.locator('#vector-selected').textContent())!, /visible-child/);
    await close();
    // Editing a trace keeps hidden paths out of refinement and keeps its vector original.
    const traceOriginal = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 100;
      c.height = 60;
      const x = c.getContext('2d');
      x!.fillStyle = '#fff';
      x!.fillRect(0, 0, 100, 60);
      x!.fillStyle = '#ff0000';
      x!.fillRect(10, 10, 30, 40);
      x!.fillStyle = '#0000ff';
      x!.fillRect(60, 10, 30, 40);
      const svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><path fill="#ffffff" d="M0 0h100v60H0Z"/><path fill="#ff0000" d="M10 10h30v40H10Z"/><path fill="#0000ff" d="M60 10h30v40H60Z"/></svg>',
        i = DM.item('svg', {
          svg,
          traceSource: { src: c.toDataURL(), pixelsW: 100, pixelsH: 60 },
          traceSettings: { colors: 3, threshold: 128, detail: 'fine', removeWhite: false }
        });
      mutate(() => {
        project.items = [i];
        selected = new Set([i.id]);
      });
      return svg;
    });
    await open();
    await page.locator('#vector-white').click();
    await page.locator('#vector-remove').click();
    await page.locator('#vector-apply').click();
    const trace = async () => {
      await page.locator('#ctx-more').click();
      await page.locator('#ctx-menu [data-action="trace"]').click();
      await page.waitForFunction(() => !document.querySelector('#trace-apply')!.disabled);
    };
    await trace();
    assert.equal(await page.locator('#trace-preview [data-trace-shape]').count(), 2);
    await page.locator('[data-trace-hex="#ff0000"]').fill('#00aa44');
    await page.locator('[data-trace-hex="#ff0000"]').press('Tab');
    await page.locator('#trace-apply').click();
    assert.equal((await state()).vectorSource.svg, traceOriginal);
    await page.evaluate(() => actions['restore-image']());
    assert.equal((await state()).kind, 'image');
    assert(!(await state()).vectorSource);
    await page.evaluate(() => {
      actions.undo();
      Studio.select([Studio.project.items[0].id]);
    });
    assert.equal((await state()).vectorSource.svg, traceOriginal);
    await trace();
    await page.locator('#trace-update').click();
    await page.waitForFunction(() => !document.querySelector('#trace-apply')!.disabled);
    await page.locator('#trace-edit-undo').click();
    assert.equal(await page.locator('#trace-preview [data-trace-shape]').count(), 2);
    await page.locator('#trace-apply').click();
    assert.equal((await state()).vectorSource.svg, traceOriginal);
    await trace();
    await page.locator('#trace-update').click();
    await page.waitForFunction(() => !document.querySelector('#trace-apply')!.disabled);
    await page.locator('#trace-apply').click();
    assert(!(await state()).vectorSource);
    await page.evaluate(() => actions['restore-image']());
    assert.equal((await state()).kind, 'image');
    assert(!(await state()).vectorSource);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        pixels,
        paths,
        images,
        checks:
          'selective removal, CSS and gradients, clipping/use definitions, white detail preservation, local and sheet undo/redo, cancel, original restore after restart, library sharing, vector PDF, locks, both themes and compact layout',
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
