const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'finishing-' + Date.now()));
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
  page.on('pageerror', e => errors.push(e.message));
  const done = () => page.locator('#dialog [data-action="close"]').last().click(),
    state = () => page.evaluate(() => JSON.parse(JSON.stringify(Studio.project.items))),
    select = (n: number) => page.evaluate(n => Studio.select([Studio.project.items[n].id]), n);
  const edit = async (selector: string, value: string) => {
    await page.locator(selector).fill(value);
    await page.locator(selector).press('Tab');
  };
  // Actions behind "…" in the bar above the selection; the Decal tab's panes.
  const more = async (action: string) => {
    await page.locator('#ctx-more').click();
    await page.locator(`#ctx-menu [data-action="${action}"]`).click();
  };
  const pane = (name: string) => page.locator(`[data-decal-tab="${name}"]`).click();
  const outline = async () => {
    await more('artwork-outline');
    await page.waitForFunction(() => !document.querySelector('#outline-apply')!.disabled);
  };
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.locator('.tool-rail [data-flyout="text"]').click();
    // The Text flyout waits for the sheet: Enter adds it in free space, Enter again ends typing.
    await page.keyboard.press('Enter');
    await page.waitForSelector('#text-inline');
    await page.keyboard.press('Enter');
    await page.locator('#font-file').setInputFiles(process.env.TEST_FONT || 'C:/Windows/Fonts/arial.ttf');
    await page.waitForFunction(() => Studio.project.fonts.length === 1);
    await edit('#text-value', 'SLOTFORGE');
    await pane('size');
    await edit('#prop-h', '6');
    await page.evaluate(() => {
      const i = Studio.project.items[0];
      i.carPositions = { side: { x: 25, y: 10 } };
    });
    const straight = (await state())[0];
    await pane('look');
    await edit('#prop-curve', '120');
    const up = (await state())[0];
    assert.equal(up.curve, 120);
    assert.ok(up.h > straight.h);
    assert.ok(Math.abs(up.x + up.w / 2 - straight.x - straight.w / 2) < 1e-7);
    assert.ok(
      Math.abs(up.carPositions.side.y + up.h / 2 - straight.carPositions.side.y - straight.h / 2) < 1e-7
    );
    assert.equal(await page.locator('#paper textPath').count(), 1);
    await edit('#prop-curve', '-120');
    assert.equal((await state())[0].curve, -120);
    await edit('#prop-curve', '0');
    const flat = (await state())[0];
    assert.ok(Math.abs(flat.w - straight.w) < 0.001);
    assert.ok(Math.abs(flat.h - straight.h) < 0.001);
    await edit('#prop-curve', '120');
    await page.screenshot({ path: path.join(run, 'curved-text.png') });
    // Curved text remains editable inside groups and survives sheet undo/redo.
    await page.evaluate(() => {
      const g = DM.group([Studio.project.items[0]]);
      Studio.project.items = [g];
      Studio.select([g.id]);
    });
    await page.locator('[data-action="edit-group"]').click();
    await edit('#group-curve', '-90');
    await page.locator('#group-apply').click();
    assert.equal((await state())[0].children[0].curve, -90);
    await page.keyboard.press('Control+z');
    assert.equal((await state())[0].children[0].curve, 120);
    await page.keyboard.press('Control+Shift+z');
    await page.evaluate(() => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><defs><linearGradient id="g"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs><path fill="url(#g)" fill-rule="evenodd" d="M0 0H200V100H0Z M70 30H130V70H70Z"/></svg>';
      const i = DM.item('svg', {
        name: 'Gradient logo',
        svg,
        x: 70,
        y: 50,
        w: 20,
        h: 10,
        rotation: 25,
        flipX: true,
        carPositions: { side: { x: 50, y: 12 } }
      });
      Studio.project.items.push(i);
      Studio.select([i.id]);
    });
    const original = (await state())[1];
    await outline();
    await page.locator('#outline-width').fill('0');
    assert.ok(await page.locator('#outline-apply').isDisabled());
    await page.locator('#outline-width').fill('1');
    await page.locator('#outline-color').fill('#00aa44');
    await page.locator('#outline-threshold').fill('180');
    assert.ok(await page.locator('#outline-apply').isDisabled());
    await page.locator('#outline-update').click();
    await page.waitForFunction(() => !document.querySelector('#outline-apply')!.disabled);
    await page.screenshot({ path: path.join(run, 'svg-outline.png') });
    await page.locator('#outline-apply').click();
    const outlined = (await state())[1];
    assert.equal(outlined.w, 22);
    assert.equal(outlined.h, 12);
    assert.equal(outlined.children[1].svg, original.svg);
    assert.equal(outlined.rotation, 25);
    assert.equal(outlined.flipX, true);
    assert.deepEqual(outlined.carPositions, { side: { x: 49, y: 11 } });
    assert.equal(outlined.artOutline.width, 1);
    assert.equal(await page.locator('.artwork-badge').textContent(), 'Vector');
    await page.keyboard.press('Control+z');
    assert.deepEqual((await state())[1], original);
    await page.keyboard.press('Control+Shift+z');
    await select(1);
    await outline();
    await page.locator('#outline-width').fill('.5');
    await done();
    assert.deepEqual((await state())[1], outlined);
    await outline();
    await page.locator('#outline-width').fill('.5');
    await page.locator('#outline-apply').click();
    assert.equal((await state())[1].w, 21);
    await more('remove-outline');
    const restored = (await state())[1];
    for (const k of ['id', 'x', 'y', 'w', 'h', 'rotation', 'flipX', 'svg', 'carPositions'])
      assert.deepEqual(restored[k], original[k]);
    await page.keyboard.press('Control+z');
    await select(1);
    await more('save-decal');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Decals exported')
    );
    const pack = JSON.parse(await fs.readFile(path.join(run, 'exports', 'Gradient logo.sfdecal'), 'utf8'));
    assert.equal(pack.decals[0].art.artOutline.width, 0.5);
    await page.evaluate(() => {
      Studio.project.name = 'Curves and vector outlines';
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Curves and vector outlines.pdf')),
        'application/pdf'
      ),
      sheet = doc.loadPage(0);
    let images = 0,
      paths = 0,
      texts = 0,
      strokes: number[] = [];
    const dev = new m.Device({
      fillImage() {
        images++;
      },
      fillPath() {
        paths++;
      },
      fillText() {
        texts++;
      },
      strokePath(_path, stroke, ctm) {
        strokes.push((stroke.getLineWidth() * Math.hypot(ctm[0], ctm[1]) * 25.4) / 72);
      }
    });
    sheet.run(dev, m.Matrix.identity);
    dev.close();
    dev.destroy();
    sheet.destroy();
    doc.destroy();
    assert.equal(images, 0);
    assert.ok(texts > 0 || paths > 0);
    assert.ok(
      strokes.some(w => Math.abs(w - 1) < 0.01),
      '0.5 mm outward border is stroked at 1 mm beneath the art'
    );
    // Transparent raster: preserve its original pixels, add only vector borders.
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 240;
      const ctx = c.getContext('2d');
      ctx!.fillStyle = '#ff0000';
      ctx!.fillRect(40, 40, 320, 160);
      ctx!.clearRect(140, 80, 120, 80);
      const i = DM.item('image', {
        name: 'Raster cut-out',
        src: c.toDataURL(),
        pixelsW: 400,
        pixelsH: 240,
        w: 20,
        h: 12,
        x: 100,
        y: 70
      });
      Studio.project.items.push(i);
      Studio.select([i.id]);
    });
    const raster = (await state())[2];
    await outline();
    await page.locator('#outline-width').fill('.5');
    await page.locator('#outline-color').fill('#00aa44');
    await page.locator('#outline-apply').click();
    assert.equal((await state())[2].children[1].src, raster.src);
    assert.equal(await page.locator('.artwork-badge').textContent(), 'Mixed raster / vector');
    const samples = await page.evaluate(async () => {
      const i = Studio.project.items[2],
        im = new Image();
      im.src = Art.url(Art.standalone(i));
      await im.decode();
      const c = document.createElement('canvas');
      c.width = 420;
      c.height = 260;
      const ctx = c.getContext('2d');
      ctx!.drawImage(im, 0, 0, 420, 260);
      return [
        [45, 120],
        [65, 120],
        [155, 120],
        [210, 120],
        [10, 10]
      ].map(([x, y]) => [...ctx!.getImageData(x, y, 1, 1).data]);
    });
    assert.deepEqual(samples, [
      [0, 170, 68, 255],
      [255, 0, 0, 255],
      [0, 170, 68, 255],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]);
    await page.evaluate(() => Studio.flush());
    const saved = await state();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    assert.deepEqual(await state(), saved);
    await select(2);
    await outline();
    await done();
    await more('remove-outline');
    assert.equal((await state())[2].src, raster.src);
    // No visible contour and cancelling unfinished work must leave the sheet alone.
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 10;
      const i = DM.item('image', { name: 'Empty raster', src: c.toDataURL(), pixelsW: 10, pixelsH: 10 });
      Studio.project.items.push(i);
      Studio.select([i.id]);
    });
    const empty = await state();
    await more('artwork-outline');
    await page.waitForFunction(() =>
      document.querySelector('#dialog-error')!.textContent.includes('No visible')
    );
    assert.ok(await page.locator('#outline-apply').isDisabled());
    await done();
    assert.deepEqual(await state(), empty);
    await select(1);
    await page.evaluate(() => {
      actions['artwork-outline']();
      closeDialog();
    });
    await page.waitForTimeout(100);
    assert.deepEqual(await state(), empty);
    await select(0);
    await page.locator('[data-action="edit-group"]').click();
    await edit('#group-curve', '300');
    assert.ok(await page.locator('#group-apply').isEnabled());
    await edit('#group-curve', '-300');
    assert.ok(await page.locator('#group-apply').isEnabled());
    await done();
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          pdf: { images, paths, texts, strokes },
          samples,
          checks:
            'text bend both directions, straight restoration, groups, silhouette holes, gradients, raster pixels, physical border width, undo/cancel, saved pack and restart',
          errors
        },
        null,
        2
      )
    );
  } catch (e) {
    console.log(
      await page.evaluate(() => ({
        dialog: document.querySelector('#dialog-error')?.textContent,
        status: document.querySelector('#outline-status')?.textContent,
        toast: document.querySelector('#toast')?.textContent
      }))
    );
    throw e;
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
