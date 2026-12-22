const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'tracing-' + Date.now()));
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
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForSelector('#workshop [data-action="demo"]');
    // Create a raster fixture, then use the real artwork chooser from the welcome screen.
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 400;
      const x = c.getContext('2d');
      x!.fillStyle = '#e5484d';
      x!.beginPath();
      x!.arc(320, 200, 170, 0, Math.PI * 2);
      x!.arc(320, 200, 144, 0, Math.PI * 2, true);
      x!.fill();
      x!.fillStyle = '#161b22';
      x!.font = 'bold 230px Arial';
      x!.textAlign = 'center';
      x!.textBaseline = 'middle';
      x!.fillText('27', 320, 210);
      return c.toDataURL('image/png').split(',')[1];
    });
    const fixture = path.join(run, 'My racing number.png');
    await fs.writeFile(fixture, Buffer.from(png, 'base64'));
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#workshop [data-ws="image"]').click();
    await (await chooser).setFiles(fixture);
    // A bitmap opens the import bay at Clean up; the step rail goes straight to sizing.
    await page.locator('[data-bay-step="size"]').click();
    await page.locator('#import-width').fill('18');
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 1);
    const original = await page.evaluate(() => ({ ...Studio.project.items[0] }));
    assert.equal(original.kind, 'image');
    assert.equal(original.w, 18);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="trace"]').click();
    await page.waitForFunction(
      () => !document.querySelector('#trace-apply')!.disabled,
      {},
      { timeout: 50000 }
    );
    await page.locator('.trace-generation summary').click();
    await page.locator('#trace-colors').fill('2');
    assert.ok(await page.locator('#trace-apply').isDisabled());
    await page.locator('#trace-update').click();
    await page.waitForFunction(
      () => !document.querySelector('#trace-apply')!.disabled,
      {},
      { timeout: 50000 }
    );
    await page.screenshot({ path: path.join(run, 'tracing-preview.png') });
    await page.locator('#trace-apply').click();
    const vector = await page.evaluate(() => ({ ...Studio.project.items[0] }));
    assert.equal(vector.kind, 'svg');
    assert.equal(vector.w, original.w);
    assert.equal(vector.h, original.h);
    assert.deepEqual(vector.traceSource, { src: original.src, pixelsW: 640, pixelsH: 400 });
    assert.ok(vector.svg.includes('<path'));
    assert.ok(!vector.svg.includes('<image'));
    assert.equal(await page.evaluate(() => Studio.libraryCount), 0);
    const colours = [...vector.svg.matchAll(/fill="rgb\((\d+),(\d+),(\d+)\)"/g)].map(m =>
      m.slice(1).map(Number)
    );
    assert.ok(
      colours.some(c => Math.abs(c[0] - 22) < 3 && Math.abs(c[1] - 27) < 3 && Math.abs(c[2] - 34) < 3),
      'Dark lettering retains its colour'
    );
    assert.ok(
      colours.some(c => Math.abs(c[0] - 229) < 3 && Math.abs(c[1] - 72) < 3 && Math.abs(c[2] - 77) < 3),
      'Red roundel retains its colour'
    );
    const alpha = await page.evaluate(async () => {
      const image = new Image();
      image.src = Art.url(Studio.project.items[0].svg);
      await image.decode();
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 400;
      const x = c.getContext('2d');
      x!.drawImage(image, 0, 0, 640, 400);
      return [
        [0, 0],
        [320, 75],
        [320, 40]
      ].map(([a, b]) => x!.getImageData(a, b, 1, 1).data[3]);
    });
    assert.deepEqual(alpha, [0, 0, 255]);
    await page.locator('[data-action="undo"]').click();
    assert.equal(await page.evaluate(() => Studio.project.items[0].kind), 'image');
    await page.locator('[data-action="redo"]').click();
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="trace"]').click();
    await page.waitForFunction(
      () => !document.querySelector('#trace-apply')!.disabled,
      {},
      { timeout: 50000 }
    );
    assert.equal(await page.locator('#trace-colors').inputValue(), '2');
    await page.locator('#trace-copy').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 2);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="restore-image"]').click();
    assert.equal(await page.evaluate(() => Studio.project.items[1].kind), 'image');
    // Cancel a new job immediately; a late worker result must never mutate artwork.
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="trace"]').click();
    await page.locator('#dialog [data-action="close"]').last().click();
    assert.equal(await page.evaluate(() => Studio.project.items[1].kind), 'image');
    await page.locator('#ctx-bar [data-action="delete"]').click();
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="export-svg"]').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('SVG exported')
    );
    await page.evaluate(() => {
      Studio.project.name = 'Traced number';
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Traced number.pdf')),
        'application/pdf'
      ),
      sheet = doc.loadPage(0);
    let paths = 0,
      images = 0;
    const dev = new m.Device({
      fillPath() {
        paths++;
      },
      fillImage() {
        images++;
      }
    });
    sheet.run(dev, m.Matrix.identity);
    dev.close();
    dev.destroy();
    assert.ok(paths >= 3);
    assert.equal(images, 0);
    sheet.destroy();
    doc.destroy();
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-name').fill('Traced number');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Decals exported')
    );
    await page.locator('#pack-file').setInputFiles(path.join(run, 'exports', 'Traced number.sfdecal'));
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(await page.evaluate(() => Studio.libraryCount), 2);
    // Saved decals use the library; artwork import remains available in Import & Export.
    await page.locator('nav [data-action="library"]').click();
    assert.ok(await page.locator('#shelf [data-action="import-pack"]').isVisible());
    await page.locator('nav [data-action="editor"]').click();
    await page.locator('nav [data-action="sharing"]').click();
    await page.locator('.pp-step[data-pp-step="share"]').click();
    const chooseLibrary = page.waitForEvent('filechooser');
    await page.locator('#print-page [data-alias="import"]').click();
    await (await chooseLibrary).setFiles(fixture);
    await page.locator('#cancel-import').click();
    assert.equal(await page.evaluate(() => Studio.project.items.length), 1);
    await page.locator('nav [data-action="sharing"]').click();
    await page.locator('.pp-step[data-pp-step="share"]').click();
    assert.ok(await page.locator('#print-page [data-alias="import"]').isVisible());
    assert.ok(await page.locator('#print-page [data-alias="import-pack"]').isVisible());
    await page.locator('nav [data-action="editor"]').click();
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    assert.equal(await page.evaluate(() => Studio.project.items[0].kind), 'svg');
    assert.equal(
      await page.evaluate(
        async () =>
          (await desktop.readDecal((await desktop.queryLibrary({ scope: 'decals', limit: 1 })).entries[0]))
            .decal.art.traceSettings.colors
      ),
      2
    );
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="restore-image"]').click();
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), original.src);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          paths,
          images,
          checks:
            'real image chooser, worker tracing, preview invalidation, replace, copy, cancel, undo/redo, source restoration, SVG/PDF export, library sharing, restart persistence',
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
