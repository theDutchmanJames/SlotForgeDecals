// Desktop check for the native print engine (src/white-pdf.cts): the white ink in the saved PDF is
// where the sheet has white, for every kind of artwork: fades, see-through decals, pictures, rotated
// and grouped decals, and imported artwork with masks, soft edges and invisible parts. The white ink
// is drawn from the PDF by MuPDF and compared with the app's own white drawing, pixel by pixel.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { PDFDocument, PDFName, PDFArray }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'native-print-' + Date.now())),
  SCALE = 6; // pixels per mm

/** The white ink of each page of a PDF, as 0/1 strings: its spot colour made black, all else left out. */
async function whiteOf(file: string, w: number, h: number): Promise<{ bits: string; vector: boolean }[]> {
  const src = await PDFDocument.load(await fs.readFile(file)),
    out = [];
  for (let n = 0; n < src.getPageCount(); n++) {
    const doc = await PDFDocument.load(await fs.readFile(file));
    const page = doc.getPage(n),
      res = page.node.Resources(),
      sep = res.lookup(PDFName.of('ColorSpace'))?.lookup(PDFName.of('SFWhite'));
    if (!sep) {
      out.push({ bits: '0'.repeat(w * SCALE * h * SCALE), vector: true });
      continue;
    }
    sep.lookup(3).set(PDFName.of('C1'), doc.context.obj([0, 0, 0, 1]));
    // Only the inks' own content stream: the last one.
    const streams = page.node.Contents().asArray();
    page.node.set(PDFName.of('Contents'), doc.context.obj([streams.at(-1)]));
    const vector = !!res.lookup(PDFName.of('XObject')).get(PDFName.of('SFWhitePlate'));
    const m = await import('mupdf'),
      pdf = m.Document.openDocument(await doc.save(), 'application/pdf'),
      k = (SCALE * 25.4) / 72,
      pix = pdf.loadPage(n).toPixmap([k, 0, 0, k, 0, 0], m.ColorSpace.DeviceGray, false),
      data = pix.getPixels();
    let bits = '';
    for (let y = 0; y < h * SCALE; y++)
      for (let x = 0; x < w * SCALE; x++) bits += data[y * pix.getStride() + x] < 128 ? '1' : '0';
    out.push({ bits, vector });
    pdf.destroy();
  }
  return out;
}

async function main() {
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(run, 'exports')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
    args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
    env
  });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    const names = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 200;
      const x = c.getContext('2d')!;
      x.fillStyle = '#16a34a';
      x.beginPath();
      x.arc(100, 100, 95, 0, 7);
      x.arc(100, 100, 40, 0, 7, true);
      x.fill();
      const svg = (id: string, body: string) => {
        const a = svgAsset(id, body, 40, 20);
        return DM.item('svg', { ...a, id, name: id, w: 40, h: 20 });
      };
      const fade = (to: number, type = 'linear') => ({
        type,
        to: '#ffd400',
        toAlpha: to,
        angle: 0,
        mid: 0.5
      });
      const artwork = [
        DM.item('rect', { id: 'fade', w: 40, h: 20, fill: '#e21e32', gradient: fade(1) }),
        DM.item('ellipse', { id: 'fade to nothing', w: 40, h: 20, gradient: fade(0, 'radial') }),
        DM.item('text', {
          id: 'text $& fade',
          w: 40,
          h: 20,
          text: '$& 27',
          font: 'Arial',
          bold: true,
          gradient: fade(1)
        }),
        DM.item('ellipse', { id: 'see-through', w: 40, h: 20, opacity: 0.2 }),
        DM.item('rect', { id: 'rotated', w: 40, h: 10, rotation: 30, strokeWidth: 1, fill: 'none' }),
        DM.item('image', { id: 'picture', w: 20, h: 20, src: c.toDataURL(), pixelsW: 200, pixelsH: 200 }),
        svg(
          'svg mask',
          '<defs><mask id="m"><rect width="20" height="20" fill="#fff"/></mask></defs><rect width="40" height="20" fill="#0a0" mask="url(#m)"/>'
        ),
        svg(
          'svg pattern',
          '<defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="8" fill="#0a0"/></pattern></defs><rect width="40" height="20" fill="url(#p)"/>'
        ),
        svg(
          'svg clip',
          '<defs><clipPath id="c"><circle cx="20" cy="10" r="9"/></clipPath></defs><rect width="40" height="20" fill="#0a0" clip-path="url(#c)"/>'
        ),
        svg(
          'plain svg',
          '<path d="M1 7H35L33 9H0Z" fill="#e21e32"/><circle cx="30" cy="15" r="4" stroke="#000" fill="none"/>'
        ),
        svg(
          'svg fade',
          '<defs><linearGradient id="g"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="40" height="20" fill="url(#g)"/>'
        ),
        svg(
          'svg soft fade',
          '<defs><linearGradient id="g"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f" stop-opacity="0"/></linearGradient></defs><rect width="40" height="20" fill="url(#g)"/>'
        ),
        svg(
          'svg faint and invisible',
          '<rect width="40" height="20" fill="#fff" fill-opacity="0"/><rect width="12" height="20" fill="#f00" fill-opacity=".3"/><rect x="25" width="12" height="20" fill="#f00" fill-opacity=".8"/>'
        ),
        svg(
          'svg half group',
          '<g opacity=".3"><rect width="15" height="20" fill="#0a0"/></g><rect x="20" width="15" height="20" fill="#0a0"/>'
        )
      ];
      const p = Studio.project;
      p.name = 'Hard';
      p.whiteInk = true;
      // A page each, so a decal that needs the pixel mask does not hide what the others do.
      p.pages = artwork.length + 1;
      p.items = artwork.map((i, n) => ({ ...i, page: n, x: 30, y: 30, ink: 'colour-white' }));
      p.items.push(DM.item('rect', { id: 'colour only', page: artwork.length, x: 30, y: 30, w: 40, h: 20 }));
      return Studio.project.items.map((i: SheetItem) => i.id);
    });
    const expected = await page.evaluate(async scale => {
      const p = Studio.project,
        s = DM.size(p),
        out: string[] = [];
      for (let n = 0; n < p.pages; n++) {
        const img = new Image();
        img.src = Art.url(Art.sheet(p, n, false, true));
        await img.decode();
        const c = document.createElement('canvas');
        c.width = s.w * scale;
        c.height = s.h * scale;
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0, c.width, c.height);
        const a = x.getImageData(0, 0, c.width, c.height).data;
        let bits = '';
        for (let k = 3; k < a.length; k += 4) bits += a[k] >= 128 ? '1' : '0';
        out.push(bits);
      }
      return out;
    }, SCALE);
    const save = async (name: string, colour: 'rgb' | 'cmyk') => {
      await page.evaluate(
        async ([n, c]) => {
          Studio.project.name = n;
          Studio.project.pdfColour = c as 'rgb' | 'cmyk';
          await Studio.exportPDF(false, true);
        },
        [name, colour]
      );
      return path.join(run, 'exports', name + '.pdf');
    };
    const got = await whiteOf(await save('Hard', 'rgb'), 210, 297),
      result: Record<string, string> = {};
    const wrong: string[] = [];
    names.forEach((id: string, n: number) => {
      let off = 0,
        on = 0,
        outline = 0;
      const e = expected[n],
        g = got[n].bits,
        w = 210 * SCALE;
      for (let k = 0; k < e.length; k++) {
        if (e[k] === '1') {
          on++;
          if (e[k - 1] === '0' || e[k + 1] === '0' || e[k - w] === '0' || e[k + w] === '0') outline++;
        }
        if (e[k] !== g[k]) off++;
      }
      result[id] = `${on} px white, ${off} differ, ${got[n].vector ? 'vector' : 'pixel mask'}`;
      // Only pixels on the edge may fall the other way (drawn by two different renderers).
      if (off > outline * 1.2) wrong.push(`${id}: ${result[id]}`);
      if (id !== 'colour only') assert(on > 500, id + ' has white');
    });
    console.log(JSON.stringify(result, null, 1));
    assert.deepEqual(wrong, [], 'white ink sits where the sheet has white');
    // Decals' own artwork is always vector.
    for (const id of [
      'fade',
      'fade to nothing',
      'text $& fade',
      'see-through',
      'rotated',
      'picture',
      'plain svg',
      'svg fade'
    ])
      assert(got[names.indexOf(id)].vector, id + ' stays vector');

    // CMYK keeps the white ink as a spot colour on its own.
    const cmyk = await PDFDocument.load(await fs.readFile(await save('Hard CMYK', 'cmyk'))),
      inks = new Set<string>();
    for (const [, o] of cmyk.context.enumerateIndirectObjects())
      if (o instanceof PDFArray && o.get(0) === PDFName.of('Separation')) inks.add(String(o.get(1)));
    assert(inks.has('/RDG_WHITE'), 'white ink survives CMYK');
    assert.equal(cmyk.getPageCount(), names.length);
    assert.deepEqual(errors, []);
    console.log('Native print passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
