// Native print engine, test build: puts a vector white ink plate and a CutContour layer into a PDF.
//
// The white plate is the sheet drawn a second time in "white" mode (Art.sheet with white = true),
// printed by Chromium to a PDF of its own, then copied into the colour PDF as a form whose every
// colour is turned into the spot colour. Paths and text stay vector; a picture becomes a stencil
// made from its own transparency, at its own resolution. Both layers overprint, so the colour
// underneath is untouched in a RIP that knows spot colours.
const {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFArray,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream
} = require('../../../../src/pdf-lib.cjs');
const zlib = require('node:zlib');

const PT = 72 / 25.4;

/** Every colour operator in a content stream becomes 100 % of the spot colour /SFW. */
function recolour(src) {
  const num = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)';
  const n = count => `(?:${num}\\s+){${count}}`;
  const swaps = [
    // fill
    [new RegExp(`(^|\\s)${n(3)}rg(?=\\s)`, 'g'), '$1/SFW cs 1 scn'],
    [new RegExp(`(^|\\s)${n(1)}g(?=\\s)`, 'g'), '$1/SFW cs 1 scn'],
    [new RegExp(`(^|\\s)${n(4)}k(?=\\s)`, 'g'), '$1/SFW cs 1 scn'],
    [new RegExp(`(^|\\s)/[\\w.-]+\\s+cs(?=\\s)`, 'g'), '$1/SFW cs'],
    [new RegExp(`(^|\\s)(?:${num}\\s+)*(?:/[\\w.-]+\\s+)?scn?(?=\\s)`, 'g'), '$1 1 scn'],
    // stroke
    [new RegExp(`(^|\\s)${n(3)}RG(?=\\s)`, 'g'), '$1/SFW CS 1 SCN'],
    [new RegExp(`(^|\\s)${n(1)}G(?=\\s)`, 'g'), '$1/SFW CS 1 SCN'],
    [new RegExp(`(^|\\s)${n(4)}K(?=\\s)`, 'g'), '$1/SFW CS 1 SCN'],
    [new RegExp(`(^|\\s)/[\\w.-]+\\s+CS(?=\\s)`, 'g'), '$1/SFW CS'],
    [new RegExp(`(^|\\s)(?:${num}\\s+)*(?:/[\\w.-]+\\s+)?SCN?(?=\\s)`, 'g'), '$1 1 SCN']
  ];
  let out = ' ' + src + ' ';
  for (const [re, to] of swaps) out = out.replace(re, to);
  return out;
}

/** Copies the white page into `doc` as a form drawn in the spot colour. Returns what it found. */
function whiteForm(doc, embedded, spot) {
  const ctx = doc.context,
    seen = new Set(),
    found = { streams: 0, images: 0, stencils: 0, shadings: 0 };
  const sep = ctx.register(
    ctx.obj([
      PDFName.of('Separation'),
      PDFName.of(spot),
      PDFName.of('DeviceCMYK'),
      ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 0, 0, 0], N: 1 })
    ])
  );
  const decode = s => Buffer.from(decodePDFRawStream(s).decode());
  // A form or a page content: recolour it and every form it draws; pictures become stencils.
  function walk(ref) {
    if (seen.has(ref.toString())) return;
    seen.add(ref.toString());
    const s = ctx.lookup(ref);
    if (!(s instanceof PDFRawStream)) return;
    const sub = s.dict.get(PDFName.of('Subtype'))?.toString();
    if (sub === '/Image') return stencil(ref, s);
    found.streams++;
    const text = recolour(decode(s).toString('latin1'));
    if (/\ssh\s/.test(text)) found.shadings++;
    const dict = s.dict.clone(ctx);
    dict.delete(PDFName.of('Filter'));
    dict.delete(PDFName.of('DecodeParms'));
    dict.delete(PDFName.of('Length'));
    const res = (dict.lookup(PDFName.of('Resources')) || ctx.obj({})).clone(ctx);
    const spaces = res.lookupMaybe(PDFName.of('ColorSpace'), PDFDict) || ctx.obj({});
    spaces.set(PDFName.of('SFW'), sep);
    res.set(PDFName.of('ColorSpace'), spaces);
    // Fully opaque: the white goes down solid wherever there is artwork.
    const states = res.lookupMaybe(PDFName.of('ExtGState'), PDFDict);
    if (states)
      for (const [, v] of states.entries()) {
        const g = ctx.lookup(v);
        if (g instanceof PDFDict) {
          g.set(PDFName.of('ca'), ctx.obj(1));
          g.set(PDFName.of('CA'), ctx.obj(1));
          g.delete(PDFName.of('SMask'));
        }
      }
    dict.set(PDFName.of('Resources'), res);
    ctx.assign(ref, ctx.flateStream(Buffer.from(text, 'latin1'), Object.fromEntries([])));
    const fresh = ctx.lookup(ref);
    for (const [k, v] of dict.entries()) fresh.dict.set(k, v);
    const objects = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (objects) for (const [, v] of objects.entries()) if (v instanceof PDFRef) walk(v);
    const pats = res.lookupMaybe(PDFName.of('Pattern'), PDFDict);
    if (pats) for (const [, v] of pats.entries()) if (v instanceof PDFRef) walk(v);
  }
  // A picture: its transparency (or, without one, its whole rectangle) as a 1-bit stencil.
  function stencil(ref, s) {
    found.images++;
    const w = s.dict.get(PDFName.of('Width')).asNumber(),
      h = s.dict.get(PDFName.of('Height')).asNumber(),
      stride = Math.ceil(w / 8),
      bits = Buffer.alloc(stride * h, 0xff),
      smask = s.dict.get(PDFName.of('SMask'));
    if (smask) {
      const a = decode(ctx.lookup(smask)),
        abpc = ctx.lookup(smask).dict.get(PDFName.of('BitsPerComponent'))?.asNumber() || 8;
      if (abpc !== 8) throw Error('Unsupported alpha depth ' + abpc);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) if (a[y * w + x] >= 128) bits[y * stride + (x >> 3)] &= ~(128 >> (x & 7));
      found.stencils++;
    } else bits.fill(0);
    ctx.assign(
      ref,
      ctx.flateStream(bits, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: w,
        Height: h,
        ImageMask: true,
        BitsPerComponent: 1,
        Decode: [0, 1]
      })
    );
  }
  walk(embedded.ref);
  return found;
}

/**
 * colourBytes: the sheet as printed today, without white or cut lines; whiteBytes: the white
 * layer drawn by Chromium; cuts[page]: polygons in mm. Pages already have the exact paper size.
 */
async function compose(colourBytes, whiteBytes, cuts, { spot = 'RDG_WHITE', cutName = 'CutContour' } = {}) {
  const doc = await PDFDocument.load(colourBytes),
    white = await PDFDocument.load(whiteBytes),
    ctx = doc.context,
    report = [];
  const cutSep = ctx.register(
    ctx.obj([
      PDFName.of('Separation'),
      PDFName.of(cutName),
      PDFName.of('DeviceCMYK'),
      ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 1, 0, 0], N: 1 })
    ])
  );
  const overprint = ctx.register(ctx.obj({ Type: 'ExtGState', OP: true, op: true, OPM: 1 }));
  const pages = doc.getPages();
  for (let n = 0; n < pages.length; n++) {
    const page = pages[n],
      { height } = page.getSize(),
      res = page.node.Resources() || ctx.obj({});
    page.node.set(PDFName.of('Resources'), res);
    const objects = res.lookupMaybe(PDFName.of('XObject'), PDFDict) || ctx.obj({});
    res.set(PDFName.of('XObject'), objects);
    const spaces = res.lookupMaybe(PDFName.of('ColorSpace'), PDFDict) || ctx.obj({});
    res.set(PDFName.of('ColorSpace'), spaces);
    const states = res.lookupMaybe(PDFName.of('ExtGState'), PDFDict) || ctx.obj({});
    res.set(PDFName.of('ExtGState'), states);
    states.set(PDFName.of('SFOP'), overprint);
    spaces.set(PDFName.of('SFCut'), cutSep);
    let ops = 'q /SFOP gs\n';
    const found = { white: null, cutPaths: 0, cutPoints: 0 };
    if (white.getPage(n)) {
      const [embedded] = await doc.embedPdf(whiteBytes, [n]);
      // embedPdf registers the form lazily; make it now so it can be recoloured.
      await embedded.embed();
      found.white = whiteForm(doc, embedded, spot);
      objects.set(PDFName.of('SFWhitePlate'), embedded.ref);
      ops += '/SFWhitePlate Do\n';
    }
    const polys = cuts[n] || [];
    if (polys.length) {
      ops += '/SFCut CS 1 SCN 0.25 w 1 j 1 J\n';
      for (const poly of polys) {
        found.cutPaths++;
        found.cutPoints += poly.length;
        ops +=
          poly
            .map((p, i) => `${(p.x * PT).toFixed(3)} ${(height - p.y * PT).toFixed(3)} ${i ? 'l' : 'm'}`)
            .join('\n') + '\nh S\n';
      }
    }
    ops += 'Q\n';
    page.node.addContentStream(ctx.register(ctx.flateStream(ops)));
    report.push(found);
  }
  doc.setProducer('SlotForge Decals (native print test)');
  return { bytes: await doc.save(), report };
}

module.exports = { compose, recolour };
