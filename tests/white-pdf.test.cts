const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  { PDFDocument, PDFName }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs'),
  { addWhitePlate }: typeof import('../src/white-pdf.cjs') = require('../src/white-pdf.cjs');
test('white PDF registers named Separation and correct stencil mask', async () => {
  const p = await PDFDocument.create();
  p.addPage([(210 / 25.4) * 72, (297 / 25.4) * 72]);
  const bytes = await addWhitePlate(
    await p.save(),
    [{ width: 8, height: 1, bits: Buffer.from([0x7f]).toString('base64') }],
    'RDG_WHITE'
  );
  const out = await PDFDocument.load(bytes),
    resources = out.getPage(0).node.Resources();
  const sep = resources.lookup(PDFName.of('ColorSpace')).lookup(PDFName.of('SFWhite'));
  assert.equal(sep.get(0).toString(), '/Separation');
  assert.equal(sep.get(1).toString(), '/RDG_WHITE');
  const image = resources.lookup(PDFName.of('XObject')).lookup(PDFName.of('SFWhiteMask'));
  assert.equal(image.dict.get(PDFName.of('ImageMask')).toString(), 'true');
  assert.ok(Math.abs(out.getPage(0).getWidth() - 595.27559) < 0.001);
});
