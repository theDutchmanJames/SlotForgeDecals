// The print PDF's own inks, written by Decals (the native print engine, docs/ui-reference/native-print-2026-12):
// - white ink as vector shapes in a named spot colour: the sheet drawn in white mode, printed by Chromium,
//   with every colour in it turned into the spot colour (pictures: a stencil of their own transparency;
//   a page with masks or patterns that cannot be plain shapes: a 600 PPI stencil);
// - cut lines as a CutContour spot colour, which print-and-cut machines read as "cut here";
// - both overprint, so the colour underneath is untouched;
// - optionally CMYK, converted by the bundled Ghostscript with a colour profile you choose.
const {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream
}: typeof import('./pdf-lib.cjs') = require('./pdf-lib.cjs');
const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  os: typeof import('node:os') = require('node:os');
const { spawn }: typeof import('node:child_process') = require('node:child_process');

/** Points per millimetre. */
const PT = 72 / 25.4;
const SPOT = /^[A-Za-z][A-Za-z0-9_-]{0,40}$/;
export type Polygon = { x: number; y: number }[];

/** Sets every page of a PDF to the exact paper size in millimetres, artwork kept at the top left. */
async function exactPage(bytes: Uint8Array, dimensions: { w: number; h: number }): Promise<Uint8Array> {
  const { number }: typeof import('../renderer/model.js') = require('../renderer/model.js'),
    w = number(dimensions.w, 1, 1000, 'Paper width') * PT,
    h = number(dimensions.h, 1, 1000, 'Paper height') * PT,
    pdf = await PDFDocument.load(bytes);
  for (const page of pdf.getPages()) {
    // PDF coordinates start at the bottom. Keep the artwork at the top-left when
    // correcting Chromium rounding or cropping a small slice from a full page.
    const oldHeight = page.getHeight();
    page.translateContent(0, h - oldHeight);
    page.setMediaBox(0, 0, w, h);
    page.setCropBox(0, 0, w, h);
  }
  pdf.setProducer('SlotForge Decals');
  return pdf.save();
}

/** Artwork that cannot become plain white shapes; its page gets a pixel mask instead. */
class NotVector extends Error {}

/** A content stream's tokens: names, numbers, strings, arrays' brackets and operators, one each. */
const TOKENS =
  /%[^\r\n]*|\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\))*\)|<<|>>|<[0-9A-Fa-f\s]*>|[[\]{}]|\/[^\s()<>[\]{}/%]*|[^\s()<>[\]{}/%]+/g;
const FILL = new Set(['g', 'rg', 'k', 'sc', 'scn', 'cs']),
  STROKE = new Set(['G', 'RG', 'K', 'SC', 'SCN', 'CS']);
/** Every colour operator in a content stream becomes 100 % of the spot colour /SFW. */
function recolour(src: string): string {
  const out: string[] = ['/SFW cs 1 scn /SFW CS 1 SCN'];
  let operands: string[] = [];
  for (const t of src.match(TOKENS) || []) {
    if (t[0] === '%') continue;
    if (/^[-+.\d]/.test(t) || /^[/(<>[\]]/.test(t) || ['true', 'false', 'null'].includes(t)) {
      operands.push(t);
      continue;
    }
    // Shadings painted straight onto the page, and pictures written into the stream.
    if (t === 'sh' || t === 'BI') throw new NotVector(t);
    if (FILL.has(t)) out.push('/SFW cs 1 scn');
    else if (STROKE.has(t)) out.push('/SFW CS 1 SCN');
    else out.push([...operands, t].join(' '));
    operands = [];
  }
  return out.join('\n') + '\n';
}

/** Recolours the form `ref` (and everything it draws) into the spot colour `sep`. */
function whiteForm(doc: any, ref: any, sep: any) {
  const ctx = doc.context,
    seen = new Set<string>(),
    decode = (s: any) => Buffer.from(decodePDFRawStream(s).decode());
  function walk(r: any) {
    if (seen.has(r.toString())) return;
    seen.add(r.toString());
    const s = ctx.lookup(r);
    if (!(s instanceof PDFRawStream)) return;
    if (s.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') return stencil(r, s);
    const dict = s.dict.clone(ctx);
    for (const k of ['Filter', 'DecodeParms', 'Length']) dict.delete(PDFName.of(k));
    const res = (dict.lookup(PDFName.of('Resources')) || ctx.obj({})).clone(ctx);
    const spaces = res.lookupMaybe(PDFName.of('ColorSpace'), PDFDict) || ctx.obj({});
    spaces.set(PDFName.of('SFW'), sep);
    res.set(PDFName.of('ColorSpace'), spaces);
    // At least half opaque is white, less is not (a see-through decal is drawn solid here: Art.sheet).
    const each = (key: string, fn: (value: any) => void) => {
      const list = res.lookupMaybe(PDFName.of(key), PDFDict);
      if (list) for (const [, v] of list.entries()) fn(ctx.lookup(v));
    };
    each('ExtGState', g => {
      const mask = g.lookup(PDFName.of('SMask'));
      if (mask && mask.toString() !== '/None') throw new NotVector('soft mask');
      for (const k of ['ca', 'CA']) {
        const alpha = g.lookup(PDFName.of(k));
        if (alpha) g.set(PDFName.of(k), ctx.obj(alpha.asNumber() >= 0.5 ? 1 : 0));
      }
    });
    each('Pattern', pattern => {
      if (
        (pattern instanceof PDFDict ? pattern : pattern.dict)
          .lookup(PDFName.of('PatternType'))
          ?.asNumber() === 1
      )
        throw new NotVector('tiled pattern');
    });
    each('Font', font => {
      if (font.lookup(PDFName.of('Subtype'))?.toString() === '/Type3') throw new NotVector('drawn font');
    });
    dict.set(PDFName.of('Resources'), res);
    const fresh = ctx.flateStream(Buffer.from(recolour(decode(s).toString('latin1')), 'latin1'));
    for (const [k, v] of dict.entries()) fresh.dict.set(k, v);
    ctx.assign(r, fresh);
    const drawn = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (drawn) for (const [, v] of drawn.entries()) if (v instanceof PDFRef) walk(v);
  }
  // A picture: where it is at least half opaque (without transparency: all of it), as a 1-bit stencil.
  function stencil(r: any, s: any) {
    const w = s.dict.get(PDFName.of('Width')).asNumber(),
      h = s.dict.get(PDFName.of('Height')).asNumber(),
      stride = Math.ceil(w / 8),
      bits = Buffer.alloc(stride * h, 0),
      smask = s.dict.get(PDFName.of('SMask'));
    if (smask) {
      const m = ctx.lookup(smask);
      if (
        m.dict.get(PDFName.of('Width'))?.asNumber() !== w ||
        m.dict.get(PDFName.of('Height'))?.asNumber() !== h
      )
        throw new NotVector('picture mask size');
      if (m.dict.get(PDFName.of('BitsPerComponent'))?.asNumber() !== 8) throw new NotVector('picture mask');
      const a = decode(m);
      bits.fill(0xff);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) if (a[y * w + x] >= 128) bits[y * stride + (x >> 3)] &= ~(128 >> (x & 7));
    }
    ctx.assign(
      r,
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
  walk(ref);
}

/** Page n's white as a 1-bit stencil (600 PPI, less on very large sheets), drawn by MuPDF. */
async function whiteMask(ctx: any, white: Uint8Array, n: number) {
  const m = await import('mupdf');
  const doc = m.Document.openDocument(white, 'application/pdf');
  try {
    const page = doc.loadPage(n),
      [x0, y0, x1, y1] = page.getBounds(),
      k = Math.min(600 / 72, 7100 / Math.max(x1 - x0, y1 - y0)),
      pixmap = page.toPixmap([k, 0, 0, k, 0, 0], m.ColorSpace.DeviceGray, true),
      w = pixmap.getWidth(),
      h = pixmap.getHeight(),
      line = pixmap.getStride(),
      data = pixmap.getPixels(),
      stride = Math.ceil(w / 8),
      bits = Buffer.alloc(stride * h, 0xff);
    // Two bytes a pixel: grey, then how opaque it is.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (data[y * line + x * 2 + 1] >= 128) bits[y * stride + (x >> 3)] &= ~(128 >> (x & 7));
    pixmap.destroy();
    page.destroy();
    return ctx.flateStream(bits, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: w,
      Height: h,
      ImageMask: true,
      BitsPerComponent: 1,
      Decode: [0, 1]
    });
  } finally {
    doc.destroy();
  }
}

/**
 * Adds the spot colour layers to the colour PDF. `white`: the white-mode PDF (same pages and size),
 * `whitePages[n]`: whether page n has white; or `whiteShapes[n]`: page n's white in mm, the rings of one
 * decal after another; `cuts[n]`: page n's cut lines in mm (CutContour).
 */
async function addInks(
  colour: Uint8Array,
  {
    white = null,
    whitePages = [],
    whiteShapes = null,
    spotName = 'RDG_WHITE',
    cuts = null
  }: {
    white?: Uint8Array | null;
    whitePages?: boolean[];
    whiteShapes?: Polygon[][][] | null;
    spotName?: string;
    cuts?: Polygon[][] | null;
  }
): Promise<Uint8Array> {
  if (!SPOT.test(spotName)) throw Error('Invalid white spot name.');
  const doc = await PDFDocument.load(colour),
    ctx = doc.context,
    pages = doc.getPages();
  if (white && (await PDFDocument.load(white)).getPageCount() !== pages.length)
    throw Error('White ink page count mismatch.');
  if (cuts && (!Array.isArray(cuts) || cuts.length !== pages.length))
    throw Error('Cut line page count mismatch.');
  const separation = (name: string, cmyk: number[]) =>
    ctx.register(
      ctx.obj([
        PDFName.of('Separation'),
        PDFName.of(name),
        PDFName.of('DeviceCMYK'),
        ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: cmyk, N: 1 })
      ])
    );
  const whiteSep = separation(spotName, [0, 0, 0, 0]),
    cutSep = separation('CutContour', [0, 1, 0, 0]),
    overprint = ctx.register(ctx.obj({ Type: 'ExtGState', OP: true, op: true, OPM: 1 }));
  for (let n = 0; n < pages.length; n++) {
    const page = pages[n],
      height = page.getHeight(),
      polys = (cuts?.[n] || []).filter(p => Array.isArray(p) && p.length >= 3),
      hasWhite = !!white && !!whitePages[n],
      shapes = (whiteShapes?.[n] || []).filter(s => s.length);
    if (!hasWhite && !shapes.length && !polys.length) continue;
    const res = page.node.Resources() || ctx.obj({});
    page.node.set(PDFName.of('Resources'), res);
    const dict = (key: string) => {
      const d = res.lookupMaybe(PDFName.of(key), PDFDict) || ctx.obj({});
      res.set(PDFName.of(key), d);
      return d;
    };
    dict('ExtGState').set(PDFName.of('SFOverprint'), overprint);
    let ops = 'q /SFOverprint gs\n';
    if (hasWhite) {
      dict('ColorSpace').set(PDFName.of('SFWhite'), whiteSep);
      try {
        const [form] = await doc.embedPdf(white, [n]);
        await form.embed();
        whiteForm(doc, form.ref, whiteSep);
        dict('XObject').set(PDFName.of('SFWhitePlate'), form.ref);
        ops += '/SFWhitePlate Do\n';
      } catch (e) {
        if (!(e instanceof NotVector)) throw e;
        dict('XObject').set(PDFName.of('SFWhiteMask'), ctx.register(await whiteMask(ctx, white, n)));
        ops += `q /SFWhite cs 1 scn ${page.getWidth()} 0 0 ${height} 0 0 cm /SFWhiteMask Do Q\n`;
      }
    }
    /** A closed line in PDF points, from millimetres with the page's top left as 0. */
    const ring = (points: Polygon) => {
      for (const p of points)
        if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) throw Error('Invalid print shape.');
      return (
        points
          .map((p, i) => `${(p.x * PT).toFixed(3)} ${(height - p.y * PT).toFixed(3)} ${i ? 'l' : 'm'}`)
          .join('\n') + '\nh\n'
      );
    };
    if (shapes.length) {
      dict('ColorSpace').set(PDFName.of('SFWhite'), whiteSep);
      ops += '/SFWhite cs 1 scn\n';
      // Each decal on its own, its holes left out.
      for (const rings of shapes) ops += rings.map(ring).join('') + 'f*\n';
    }
    if (polys.length) {
      dict('ColorSpace').set(PDFName.of('SFCut'), cutSep);
      ops += '/SFCut CS 1 SCN 0.25 w 1 j 1 J\n';
      for (const poly of polys) ops += ring(poly) + 'S\n';
    }
    page.node.addContentStream(ctx.register(ctx.flateStream(ops + 'Q\n')));
  }
  doc.setProducer('SlotForge Decals');
  return doc.save();
}

/** The bundled Ghostscript (resources when packaged, vendor/ while developing). */
function ghostscript(): string {
  const filename = process.platform === 'win32' ? 'gswin64c.exe' : 'gs',
    bundled = process.resourcesPath && path.join(process.resourcesPath, 'ghostscript/bin', filename);
  return bundled && require('node:fs').existsSync(bundled)
    ? bundled
    : path.resolve(__dirname, '../vendor/ghostscript/bin', filename);
}

/** Converts the PDF to CMYK; spot colours (white ink, CutContour) stay spot colours. `profile`: an ICC file or null. */
async function toCMYK(bytes: Uint8Array, title: string, profile: string | null = null): Promise<Uint8Array> {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'slotforge-decals-cmyk-'));
  try {
    const input = path.join(temp, 'in.pdf'),
      output = path.join(temp, 'out.pdf');
    await fs.writeFile(input, bytes);
    const args = [
      '-dSAFER',
      '-dBATCH',
      '-dNOPAUSE',
      '-dQUIET',
      '-sDEVICE=pdfwrite',
      '-sColorConversionStrategy=CMYK',
      '-sProcessColorModel=DeviceCMYK',
      ...(profile ? [`-sOutputICCProfile=${profile}`, `--permit-file-read=${profile}`] : []),
      `-sOutputFile=${output}`,
      input
    ];
    await new Promise<void>((resolve, reject) => {
      const child = spawn(ghostscript(), args, {
        cwd: temp,
        windowsHide: true,
        stdio: 'ignore',
        env: {
          SystemRoot: process.env.SystemRoot,
          WINDIR: process.env.WINDIR,
          TEMP: temp,
          TMP: temp,
          HOME: temp
        }
      });
      const timeout = setTimeout(() => {
        child.kill();
        reject(Error('The CMYK conversion took too long.'));
      }, 120000);
      child.on('error', () => {
        clearTimeout(timeout);
        reject(Error('The bundled colour converter is unavailable.'));
      });
      child.on('exit', code => {
        clearTimeout(timeout);
        code === 0 ? resolve() : reject(Error('The CMYK conversion failed. Try another colour profile.'));
      });
    });
    const pdf = await PDFDocument.load(await fs.readFile(output));
    pdf.setTitle(title);
    pdf.setProducer('SlotForge Decals');
    pdf.setCreator('SlotForge Decals');
    return pdf.save();
  } finally {
    await fs.rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}

const exactA4 = (bytes: Uint8Array, landscape = false) =>
  exactPage(bytes, { w: landscape ? 297 : 210, h: landscape ? 210 : 297 });
const api = { addInks, exactPage, exactA4, recolour, toCMYK, ghostscript };
export = api;
