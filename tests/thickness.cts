const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'thickness-' + Date.now()));
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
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
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForSelector('#workshop [data-action="demo"]');
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-place=\"line\"]').click();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#prop-strokeWidth').count(), 0);
    await page.locator('#prop-thickness').fill('4');
    await page.locator('#prop-thickness').press('Tab');
    assert.deepEqual(
      await page.evaluate(() => [Studio.project.items[0].w, Studio.project.items[0].h]),
      [40, 4]
    );
    assert.equal(await page.locator('#prop-h').inputValue(), '4');
    assert.equal(
      await page.locator('#paper .sheet-item').first().locator('rect').first().getAttribute('height'),
      '4'
    );
    await page.locator('[data-action="undo"]').click();
    assert.equal(await page.evaluate(() => Studio.project.items[0].h), 1);
    await page.locator('[data-action="redo"]').click();
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-place=\"stripe\"]').click();
    await page.keyboard.press('Enter');
    await page.locator('#prop-thickness').fill('10');
    await page.locator('#prop-thickness').press('Tab');
    assert.deepEqual(
      await page.evaluate(() => [Studio.project.items[1].w, Studio.project.items[1].h]),
      [55, 10]
    );
    const stripe = page.locator('#paper .sheet-item').nth(1);
    assert.equal(await stripe.locator('rect').nth(0).getAttribute('height'), '4.2');
    assert.equal(await stripe.locator('rect').nth(1).getAttribute('height'), '4.2');
    assert.ok(Math.abs(Number(await stripe.locator('rect').nth(1).getAttribute('y')) - 5.8) < 1e-9);
    await page.evaluate(() => {
      Studio.project.name = 'Thickness verification';
      Studio.project.items[1].x = 70;
      Studio.project.items[1].y = 40;
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Thickness verification.pdf')),
        'application/pdf'
      ),
      sheet = doc.loadPage(0),
      sizes: number[] = [];
    const dev = new m.Device({
      fillPath(p, _eo, ctm, _cs, col) {
        if (col.length < 3 || col.every(v => v > 0.95)) return;
        const pts: number[][] = [];
        p.walk({
          moveTo(x, y) {
            pts.push([x, y]);
          },
          lineTo(x, y) {
            pts.push([x, y]);
          },
          closePath() {}
        });
        if (!pts.length) return;
        const ys = pts.map(([x, y]) => x * ctm[1] + y * ctm[3] + ctm[5]);
        sizes.push(((Math.max(...ys) - Math.min(...ys)) * 25.4) / 72);
      }
    });
    sheet.run(dev, m.Matrix.identity);
    dev.close();
    dev.destroy();
    sheet.destroy();
    doc.destroy();
    assert.equal(sizes.length, 3);
    assert.ok(Math.abs(sizes[0] - 4) < 0.01);
    assert.ok(Math.abs(sizes[1] - 4.2) < 0.01);
    assert.ok(Math.abs(sizes[2] - 4.2) < 0.01);
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-place=\"rect\"]').click();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#prop-strokeWidth').count(), 1);
    assert.equal(await page.locator('#prop-thickness').count(), 0);
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await page.waitForFunction(() => window.Studio?.ready);
    assert.equal(await page.evaluate(() => Studio.project.items[0].h), 4);
    assert.equal(await page.evaluate(() => Studio.project.items[1].h), 10);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          pdfHeightsMm: sizes,
          checks:
            'line and stripe thickness, unchanged lengths, A4 drawing, undo/redo, actual-size PDF, rectangle outlines, persistence',
          errors
        },
        null,
        2
      )
    );
  } finally {
    await app.close();
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
