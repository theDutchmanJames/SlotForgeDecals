// The PDF/EPS converter, as built from src/converter.cts. It loads mupdf (an ES module) with
// import(); a build that turned that into require() broke every PDF import, and only the desktop
// suites noticed. This runs it directly.
const test: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { PDFDocument, rgb }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs');
const { convert }: typeof import('../src/converter.cjs') = require('../src/converter.cjs');
test('a PDF page converts to SVG at its size in millimetres', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage([595.28, 841.89]); // A4
  page.drawRectangle({ x: 100, y: 600, width: 170.08, height: 85.04, color: rgb(0.85, 0.17, 0.17) });
  doc.addPage([200, 100]);
  const bytes = await doc.save();
  // With several pages it first says how many (the Import bay lets you pick), then converts the one chosen.
  assert.deepEqual(await convert({ bytes, format: 'pdf' }), { pages: 2 });
  const result = await convert({ bytes, format: 'pdf', page: 1 }); // pages count from 1
  assert.match(result.svg!, /<svg[\s>]/);
  assert(Math.abs(result.widthMm! - 210) < 0.5 && Math.abs(result.heightMm! - 297) < 0.5, 'A4 in mm');
});
test('anything but an EPS or PDF is refused', async () => {
  await assert.rejects(convert({ bytes: new Uint8Array([1, 2, 3]), format: 'png' }), /EPS or PDF/);
});
