const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function run() {
  const dir = process.argv[2];
  if (!dir) throw Error('Provide an exports directory.');
  const m = await import('mupdf');
  for (const name of (await fs.readdir(dir)).filter(n => n.endsWith('.pdf'))) {
    const doc = m.Document.openDocument(await fs.readFile(path.join(dir, name)), 'application/pdf');
    const results = [];
    for (let n = 0; n < doc.countPages(); n++) {
      const page = doc.loadPage(n),
        bounds = page.getBounds();
      const w = bounds[2] - bounds[0],
        h = bounds[3] - bounds[1];
      assert.ok(
        Object.values((require('../renderer/model.js') as DMApi).PAGE_SIZES).some(s =>
          [
            [s.w, s.h],
            [s.h, s.w]
          ].some(
            ([pw, ph]) => Math.abs(w - (pw / 25.4) * 72) < 0.001 && Math.abs(h - (ph / 25.4) * 72) < 0.001
          )
        ),
        'Supported paper dimensions'
      );
      let paths = 0,
        images = 0,
        texts = 0;
      const dev = new m.Device({
        fillPath() {
          paths++;
        },
        strokePath() {
          paths++;
        },
        fillText() {
          texts++;
        },
        fillImage() {
          images++;
        }
      });
      page.run(dev, m.Matrix.identity);
      dev.close();
      dev.destroy();
      const pix = page.toPixmap(m.Matrix.scale(1.5, 1.5), m.ColorSpace.DeviceRGB, false);
      await fs.writeFile(path.join(dir, name.replace('.pdf', `-page-${n + 1}.png`)), pix.asPNG());
      results.push({ w, h, paths, images, texts });
      pix.destroy();
      page.destroy();
    }
    console.log(name, JSON.stringify(results));
    doc.destroy();
  }
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
