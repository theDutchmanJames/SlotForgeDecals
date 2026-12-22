const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'image-prep-' + Date.now()));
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
  const done = () => page.locator('#dialog [data-action="close"]').last().click();
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(Studio.project.items)));
  const open = async () => {
    await page.locator('#ctx-bar [data-action="prepare-image"]').click();
    await page.waitForFunction(() => !document.querySelector('#prep-apply')!.disabled);
  };
  const update = async () => {
    await page.locator('#prep-update').click();
    await page.waitForFunction(() => !document.querySelector('#prep-apply')!.disabled);
  };
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 200;
      c.height = 120;
      const ctx = c.getContext('2d');
      ctx!.fillStyle = '#fff';
      ctx!.fillRect(0, 0, 200, 120);
      ctx!.fillStyle = '#ed2438';
      ctx!.fillRect(40, 20, 120, 80);
      ctx!.fillStyle = '#fff';
      ctx!.fillRect(40, 20, 10, 10);
      ctx!.fillRect(80, 45, 40, 30);
      const i = DM.item('image', {
        name: 'Background cleanup',
        src: c.toDataURL(),
        pixelsW: 200,
        pixelsH: 120,
        x: 20,
        y: 30,
        w: 40,
        h: 24,
        rotation: 30,
        flipX: true,
        carPositions: { side: { x: 30, y: 10 }, top: { x: 50, y: 20 } }
      });
      Studio.project.items = [i];
      Studio.select([i.id]);
    });
    const original = (await state())[0];
    await open();
    const initialSrc = await page.locator('#prep-preview').getAttribute('src');
    await page.locator('[data-prep-bg="dark"]').click();
    assert.equal(await page.locator('.prep-compare').getAttribute('data-background'), 'dark');
    assert.equal(await page.locator('#prep-preview').getAttribute('src'), initialSrc);
    await page.locator('#prep-pick').click();
    const p = await page.locator('#prep-original').evaluate((svg: SVGGraphicsElement) => {
      const p = new DOMPoint(5, 5).matrixTransform(svg.getScreenCTM()!);
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(p.x, p.y);
    assert.equal(await page.locator('#prep-color').inputValue(), '#ffffff');
    assert.ok(await page.locator('#prep-remove').isChecked());
    assert.ok(await page.locator('#prep-apply').isDisabled());
    await page.locator('#prep-tolerance').fill('100');
    await page.locator('#prep-update').click();
    await page.waitForFunction(() =>
      document.querySelector('#dialog .bay-error')!.textContent.includes('No visible')
    );
    assert.ok(await page.locator('#prep-apply').isDisabled());
    assert.deepEqual((await state())[0], original);
    await page.locator('#prep-tolerance').fill('8');
    await page.locator('#prep-trim').click();
    await page.waitForFunction(() => !document.querySelector('#prep-apply')!.disabled);
    assert.equal(await page.locator('#prep-x').inputValue(), '40');
    assert.equal(await page.locator('#prep-y').inputValue(), '20');
    assert.equal(await page.locator('#prep-w').inputValue(), '120');
    assert.equal(await page.locator('#prep-h').inputValue(), '80');
    await page.screenshot({ path: path.join(run, 'cleanup-preview.png') });
    // The exact pixel fields sit in a closed section of the Clean up step.
    await page.locator('#dialog .bay-more summary').click();
    await page.locator('#prep-w').fill('0');
    await page.locator('#prep-update').click();
    await page.waitForFunction(() =>
      document.querySelector('#dialog .bay-error')!.textContent.includes('whole pixels')
    );
    assert.ok(await page.locator('#prep-apply').isDisabled());
    await page.locator('#prep-w').fill('120');
    await update();
    await page.locator('#prep-apply').click();
    let art = (await state())[0];
    assert.equal(art.w, 24);
    assert.equal(art.h, 16);
    assert.equal(art.x, 28);
    assert.equal(art.y, 34);
    assert.equal(art.rotation, 30);
    assert.equal(art.flipX, true);
    assert.deepEqual(art.carPositions, { side: { x: 38, y: 14 }, top: { x: 58, y: 24 } });
    assert.equal(art.imageSource.src, original.src);
    const samples = await page.evaluate(async () => {
      const i = Studio.project.items[0],
        im = new Image();
      im.src = i.src;
      await im.decode();
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const ctx = c.getContext('2d');
      ctx!.drawImage(im, 0, 0);
      return {
        corner: [...ctx!.getImageData(0, 0, 1, 1).data],
        middle: [...ctx!.getImageData(60, 40, 1, 1).data],
        red: [...ctx!.getImageData(20, 20, 1, 1).data]
      };
    });
    assert.deepEqual(samples.corner, [0, 0, 0, 0]);
    assert.deepEqual(samples.middle, [255, 255, 255, 255]);
    assert.deepEqual(samples.red, [237, 36, 56, 255]);
    await page.keyboard.press('Control+z');
    assert.deepEqual((await state())[0], original);
    await page.keyboard.press('Control+Shift+z');
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    const prepared = (await state())[0];
    // Cancelling a new crop, and closing while a worker is running, leave the sheet alone.
    await open();
    const points = await page.locator('#prep-original').evaluate((svg: SVGGraphicsElement) =>
      [new DOMPoint(50, 30), new DOMPoint(140, 90)].map(p => {
        const q = p.matrixTransform(svg.getScreenCTM()!);
        return { x: q.x, y: q.y };
      })
    );
    await page.mouse.move(points[0].x, points[0].y);
    await page.mouse.down();
    await page.mouse.move(points[1].x, points[1].y, { steps: 4 });
    await page.mouse.up();
    assert.ok(+(await page.locator('#prep-w').inputValue()) < 120);
    assert.ok(await page.locator('#prep-apply').isDisabled());
    await page.locator('#prep-update').click();
    await done();
    assert.deepEqual((await state())[0], prepared);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Decals exported')
    );
    const pack = JSON.parse(
      await fs.readFile(path.join(run, 'exports', 'Background cleanup.sfdecal'), 'utf8')
    );
    assert.equal(pack.decals[0].art.imageSource.src, original.src);
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    assert.deepEqual((await state())[0], prepared);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="trace"]').click();
    await page.waitForFunction(() => !document.querySelector('#trace-apply')!.disabled);
    await page.locator('#trace-apply').click();
    assert.equal((await state())[0].kind, 'svg');
    assert.ok((await state())[0].imageSource);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="restore-image"]').click();
    assert.equal((await state())[0].kind, 'image');
    assert.ok((await state())[0].imageEdits);
    await page.locator('#inspector [data-decal-tab="size"]').click();
    await page.locator('#prop-w').fill('48');
    await page.locator('#prop-w').press('Tab');
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="restore-prepared"]').click();
    art = (await state())[0];
    assert.equal(art.src, original.src);
    assert.equal(art.w, 80);
    assert.equal(art.h, 48);
    assert.equal(art.imageSource, undefined);
    await page.keyboard.press('Control+z');
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    const beforeCopy = (await state())[0];
    await open();
    await page.locator('#dialog .bay-more summary').click();
    await page.locator('#prep-x').fill('50');
    await page.locator('#prep-w').fill('110');
    await update();
    await page.locator('#prep-copy').click();
    assert.equal((await state()).length, 2);
    assert.deepEqual((await state())[0], beforeCopy);
    assert.notEqual((await state())[1].id, beforeCopy.id);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="lock"]').click();
    // A locked decal offers only Unlock, Duplicate and Save to library: no image preparation.
    await page.locator('#ctx-bar [data-action="lock"]').waitFor();
    assert.equal(await page.locator('#ctx-bar [data-action="prepare-image"]').count(), 0);
    assert.equal(await page.locator('#ctx-bar [data-action="restore-prepared"]').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          samples,
          checks:
            'colour picking, empty/invalid safeguards, transparent/light/dark preview, trim and manual crop, unchanged PPI and mirrored/rotated placement, car positions, cancellation, undo, original restoration, copy, locks, sharing, tracing round-trip and persistence',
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
