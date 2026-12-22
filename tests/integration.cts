const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { PDFDocument, PDFName }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'integration-' + Date.now()));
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
  let app = await launch();
  let page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  try {
    // The car's Top button only shows when the canvas is wider than 720 px. On the Apple Silicon
    // release runner a resize made before the app was ready, or taller than its small screen,
    // left the window at 1100 px wide: resize once the app is ready and wait for the width.
    // macOS can also shrink the window back to its small screen later, so the car step resizes again.
    const wide = async () => {
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.setSize(1500, 900);
        w.showInactive();
      });
      await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    };
    await page.waitForFunction(() => window.Studio?.ready);
    await wide();
    await page.locator('#workshop [data-ws="blank"]').click();
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18mm" height="10mm" viewBox="0 0 180 100"><defs><linearGradient id="grad"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient><clipPath id="clip"><rect width="180" height="100" rx="20"/></clipPath></defs><style>.logo{fill:url(#grad)}</style><rect class="logo" width="180" height="100" clip-path="url(#clip)"/></svg>';
    await page
      .locator('#art-file')
      .setInputFiles({ name: 'Gradient.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await page.locator('#import-target').selectOption('24');
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 1);
    assert.equal(await page.evaluate(() => Studio.project.scale), 24);
    assert.equal(await page.evaluate(() => Studio.project.items[0].w), 18);
    assert.equal(await page.locator('#car-scale').inputValue(), '24');
    const imported = await page.evaluate(() => ({
      item: Studio.project.items[0],
      markup: document.querySelector('#paper')!.innerHTML
    }));
    assert.ok(imported.markup.includes('linearGradient'));
    assert.ok(imported.markup.includes('-root .logo'));
    const sanitizing = await page.evaluate(() => {
      const results = [];
      for (const value of [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>',
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><use id="a" href="#a"/></svg>',
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><style>body{position:fixed}</style></svg>'
      ]) {
        try {
          Art.sanitize(value);
          results.push(false);
        } catch {
          results.push(true);
        }
      }
      const complex = Art.sanitize(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
          Array.from(
            { length: 4000 },
            (_, n) => `<rect x="${n % 100}" y="${Math.floor(n / 100)}" width=".5" height=".5"/>`
          ).join('') +
          '</svg>'
      );
      return { results, count: complex.complexity };
    });
    assert.deepEqual(sanitizing, { results: [true, true, true], count: 4001 });
    const eps =
      '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 72 36\n1 0 0 setrgbcolor\n0 0 72 36 rectfill\nshowpage\n%%EOF';
    await page.locator('#art-file').setInputFiles({
      name: 'Red rectangle.eps',
      mimeType: 'application/postscript',
      buffer: Buffer.from(eps)
    });
    await page.locator('#place-import').waitFor({ timeout: 40000 });
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 2);
    assert.ok(Math.abs((await page.evaluate(() => Studio.project.items[1].w)) - 25.4) < 0.01);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==',
      'base64'
    );
    await page.locator('#art-file').setInputFiles({ name: 'Pixel.png', mimeType: 'image/png', buffer: png });
    await page.locator('[data-bay-step="size"]').click();
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 3);
    assert.ok(await page.evaluate(() => DM.warnings(Studio.project).some(w => w.type === 'resolution')));
    const width = await page.evaluate(() => innerWidth);
    if (width < 1400) console.log(`The window had shrunk to ${width} px wide; resizing it again.`);
    await wide();
    await page.locator('#car-top').click();
    assert.equal(await page.evaluate(() => Studio.project.preview.view), 'top');
    const decal = page.locator('#car-stage [data-car-decal]');
    await decal.scrollIntoViewIfNeeded();
    const b = await decal.boundingBox();
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2);
    await page.mouse.down();
    await page.mouse.move(b!.x + b!.width / 2 + 12, b!.y + b!.height / 2 + 5);
    await page.mouse.up();
    assert.ok(await page.evaluate(() => Studio.project.items[2].carPositions!.top));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-name').fill('Round-trip decal');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Decals exported')
    );
    const pack = path.join(run, 'exports', 'Round-trip decal.sfdecal');
    await page.locator('#pack-file').setInputFiles(pack);
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(await page.evaluate(() => Studio.libraryCount), 2);
    // A known green rectangle validates physical geometry, not only the page labels.
    await page.evaluate(() => {
      const p = Studio.project;
      p.name = 'Calibration';
      p.orientation = 'landscape';
      p.pages = 2;
      p.items = [
        DM.item('rect', { name: '18 by 10 mm', x: 20, y: 30, w: 18, h: 10, fill: '#00ff00' }),
        DM.item('rect', { x: 20, y: 30, w: 18, h: 10, page: 1, fill: '#00ff00' })
      ];
      Studio.select([p.items[0].id]);
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const bytes = await fs.readFile(path.join(run, 'exports', 'Calibration.pdf'));
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(), 2);
    for (const p of pdf.getPages()) {
      assert.ok(Math.abs(p.getWidth() - (297 * 72) / 25.4) < 0.001);
      assert.ok(Math.abs(p.getHeight() - (210 * 72) / 25.4) < 0.001);
    }
    const m = await import('mupdf'),
      doc = m.Document.openDocument(bytes, 'application/pdf');
    let measured: { w: number; h: number }[] = [];
    for (let n = 0; n < 2; n++) {
      const sheet = doc.loadPage(n);
      const dev = new m.Device({
        fillPath(p, _evenOdd, ctm, _colorSpace, color) {
          if (color[1] > 0.99 && color[0] < 0.01) {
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
            const transformed = pts.map(([x, y]) => [
              x * ctm[0] + y * ctm[2] + ctm[4],
              x * ctm[1] + y * ctm[3] + ctm[5]
            ]);
            const xs = transformed.map(p => p[0]),
              ys = transformed.map(p => p[1]);
            measured.push({
              w: ((Math.max(...xs) - Math.min(...xs)) * 25.4) / 72,
              h: ((Math.max(...ys) - Math.min(...ys)) * 25.4) / 72
            });
          }
        }
      });
      sheet.run(dev, m.Matrix.identity);
      dev.close();
      dev.destroy();
      sheet.destroy();
    }
    doc.destroy();
    assert.equal(measured.length, 2);
    for (const b of measured) {
      assert.ok(Math.abs(b.w - 18) < 0.01);
      assert.ok(Math.abs(b.h - 10) < 0.01);
    }
    await page.evaluate(() => {
      Studio.project.name = 'White plate';
      Studio.project.whiteInk = true;
      Studio.project.items[0].ink = 'colour-white';
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const white = await PDFDocument.load(await fs.readFile(path.join(run, 'exports', 'White plate.pdf')));
    assert.equal(
      white
        .getPage(0)
        .node.Resources()
        .lookup(PDFName.of('ColorSpace'))
        .lookup(PDFName.of('SFWhite'))
        .get(1)
        .toString(),
      '/RDG_WHITE'
    );
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await page.waitForFunction(() => window.Studio?.ready);
    assert.equal(await page.evaluate(() => Studio.project.name), 'White plate');
    assert.equal(await page.evaluate(() => Studio.libraryCount), 2);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          measured,
          checks:
            'SVG styles, 4000 objects, unsafe SVG rejection, EPS, PNG, scale, car placement, decal sharing, 2-page landscape PDF, 600 PPI white plate, persistence',
          errors
        },
        null,
        2
      )
    );
  } catch (e) {
    // Keep what the window looked like: release runners only hand back screenshots.
    await page.screenshot({ path: path.join(run, 'failure.png') }).catch(() => {});
    const layout = await page
      .evaluate(() => {
        const box = (s: string) => {
          const el = document.querySelector(s);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height), display: getComputedStyle(el).display };
        };
        return {
          window: [innerWidth, innerHeight],
          // The first hidden element from the car's Top button upwards, if any.
          hiddenAt: (() => {
            for (let el: Element | null = document.querySelector('#car-top'); el; el = el.parentElement)
              if (getComputedStyle(el).display === 'none' || (el as HTMLElement).hidden)
                return el.id || el.className;
            return null;
          })(),
          openDialogs: [...document.querySelectorAll('dialog[open]')].map(d => d.id),
          editor: box('.editor-panel'),
          fitCheck: box('#car-folder'),
          fitCheckClass: document.querySelector('#car-folder')?.className
        };
      })
      .catch(() => null);
    console.error('Layout at failure: ' + JSON.stringify(layout));
    throw e;
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
