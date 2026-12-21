// The native print engine's inks (src/white-pdf.cts): white ink as vector shapes in a named spot colour,
// CutContour lines, overprint, and the checks on what it is given.
const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  {
    PDFDocument,
    PDFName,
    rgb,
    decodePDFRawStream
  }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs'),
  { addInks, recolour }: typeof import('../src/white-pdf.cjs') = require('../src/white-pdf.cjs');

const A4: [number, number] = [(210 / 25.4) * 72, (297 / 25.4) * 72];
async function doc(draw?: (page: any) => void, pages = 1) {
  const p = await PDFDocument.create();
  for (let n = 0; n < pages; n++) {
    const page = p.addPage(A4);
    draw?.(page);
  }
  return p.save();
}
const text = (s: any) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1');

test('every colour operator becomes the spot colour, fill and stroke', () => {
  const out = recolour(
    '1 0 0 rg 0 0 1 RG 0.5 g 0 G 0 0 0 1 k 1 0 0 0 K /Cs1 cs 0.2 0.3 0.4 sc /Pattern CS/Pattern cs/P3 SCN/P3 scn 0 0 m 10 10 l f'
  );
  assert.doesNotMatch(out, /\s(rg|RG|g|G|k|K|sc)\s|Cs1|P3|Pattern/);
  assert.equal(out.match(/\/SFW cs 1 scn/g)!.length, 8, 'the start and each fill colour');
  assert.match(out, /0 0 m\n10 10 l\nf/, 'the shapes stay');
  // Other operators and text are left alone, also when a text looks like a colour.
  assert.match(
    recolour('/GS0 gs 2 w (1 0 0 rg \\) (x)) Tj [<01>-5<02>]TJ'),
    /\/GS0 gs\n2 w\n\(1 0 0 rg \\\) \(x\)\) Tj\n\[ <01> -5 <02> \] TJ/
  );
  assert.throws(() => recolour('/S1 sh'), 'a shading is not a plain shape');
});

test('white ink is a vector form in the named spot colour, overprinting the colour', async () => {
  const colour = await doc(page =>
      page.drawRectangle({ x: 10, y: 10, width: 50, height: 20, color: rgb(1, 0, 0) })
    ),
    white = await doc(page =>
      page.drawRectangle({ x: 10, y: 10, width: 50, height: 20, color: rgb(0, 0, 0), opacity: 0.6 })
    );
  const out = await PDFDocument.load(
      await addInks(colour, { white, whitePages: [true], spotName: 'RDG_WHITE' })
    ),
    res = out.getPage(0).node.Resources();
  const sep = res.lookup(PDFName.of('ColorSpace')).lookup(PDFName.of('SFWhite'));
  assert.equal(sep.get(0).toString(), '/Separation');
  assert.equal(sep.get(1).toString(), '/RDG_WHITE');
  const form = res.lookup(PDFName.of('XObject')).lookup(PDFName.of('SFWhitePlate'));
  assert.equal(form.dict.get(PDFName.of('Subtype')).toString(), '/Form');
  const drawn = text(form);
  assert.match(drawn, /\/SFW cs 1 scn/);
  assert.match(drawn, /0 0 m\s+0 20 l\s+50 20 l\s+50 0 l\s+h\s+f/, 'a vector rectangle, not a picture');
  assert.doesNotMatch(drawn, /\srg\s/);
  // More than half opaque: all white.
  const states = form.dict.lookup(PDFName.of('Resources')).lookup(PDFName.of('ExtGState'));
  for (const [, v] of states.entries())
    assert.equal(out.context.lookup(v).get(PDFName.of('ca')).asNumber(), 1);
  const op = res.lookup(PDFName.of('ExtGState')).lookup(PDFName.of('SFOverprint'));
  assert.equal(op.get(PDFName.of('OP')).toString(), 'true');
  assert.ok(Math.abs(out.getPage(0).getWidth() - 595.27559) < 0.001);
});

test('cut lines are a CutContour spot line, in millimetres from the top left', async () => {
  const out = await PDFDocument.load(
    await addInks(await doc(), {
      cuts: [
        [
          [
            { x: 10, y: 10 },
            { x: 30, y: 10 },
            { x: 30, y: 20 }
          ]
        ]
      ]
    })
  );
  const res = out.getPage(0).node.Resources(),
    sep = res.lookup(PDFName.of('ColorSpace')).lookup(PDFName.of('SFCut'));
  assert.equal(sep.get(1).toString(), '/CutContour');
  const contents = out.getPage(0).node.Contents(),
    ops = contents
      .asArray()
      .map((r: any) => text(out.context.lookup(r)))
      .join('\n');
  assert.match(ops, /\/SFCut CS 1 SCN 0\.25 w/);
  assert.match(ops, /28\.346 813\.543 m\n85\.039 813\.543 l\n85\.039 785\.197 l\nh\nS/);
  assert.equal(res.lookup(PDFName.of('XObject'))?.lookup(PDFName.of('SFWhitePlate')), undefined);
});

test('pages without white or cut lines are left as they are; bad input is refused', async () => {
  const two = await doc(undefined, 2),
    white = await doc(page => page.drawRectangle({ x: 0, y: 0, width: 5, height: 5 }), 2);
  const out = await PDFDocument.load(await addInks(two, { white, whitePages: [false, true] }));
  assert.equal(
    out.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))?.lookup(PDFName.of('SFWhitePlate')),
    undefined
  );
  assert.ok(out.getPage(1).node.Resources().lookup(PDFName.of('XObject')).lookup(PDFName.of('SFWhitePlate')));
  await assert.rejects(addInks(two, { white: await doc(), whitePages: [true] }), /page count/);
  await assert.rejects(addInks(two, { spotName: '1 bad' }), /spot name/);
  await assert.rejects(
    addInks(await doc(), {
      cuts: [
        [
          [
            { x: 0, y: 0 },
            { x: NaN, y: 1 },
            { x: 2, y: 2 }
          ]
        ]
      ]
    }),
    /print shape/
  );
});
