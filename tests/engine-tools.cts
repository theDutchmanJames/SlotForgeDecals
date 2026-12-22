// Desktop check for the tools that use exact edges: Turn into shapes (text and logos, turned and
// flipped) and merging the result, the spacing check and Auto-arrange by real shape, and white ink
// pulled in from the edge. Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'engine-tools-' + Date.now()));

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
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 950);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    await page.locator('#workshop [data-ws="blank"]').click();
    const item = (id: string) => page.evaluate(id => Studio.project.items.find(i => i.id === id)!, id);
    /** The page as pixels, 10 per mm: how many differ clearly from the picture taken before. */
    const picture = (key: string) =>
      page.evaluate(async key => {
        const img = new Image();
        img.src = Art.url(Art.sheet(Studio.project, 0, false, false, undefined, true));
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 2100;
        c.height = 2970;
        const x = c.getContext('2d')!;
        x.fillStyle = '#fff';
        x.fillRect(0, 0, 2100, 2970);
        x.drawImage(img, 0, 0, 2100, 2970);
        const now = x.getImageData(0, 0, 2100, 2970).data,
          store = window as unknown as Record<string, Uint8ClampedArray>,
          before = store[key];
        if (!before) return ((store[key] = now), -1);
        let off = 0;
        for (let n = 0; n < now.length; n += 4)
          if (Math.max(...[0, 1, 2].map(k => Math.abs(now[n + k] - before[n + k]))) > 90) off++;
        return off;
      }, key);

    // Turn into shapes: a turned and flipped text, and a logo in three colours. They look the same.
    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('text', {
          id: 'text',
          name: 'Number',
          x: 30,
          y: 40,
          w: 50,
          h: 25,
          text: '27',
          font: 'Arial',
          bold: true,
          fill: '#111111',
          rotation: 25
        }),
        DM.item('text', {
          id: 'flip',
          name: 'Flipped',
          x: 120,
          y: 40,
          w: 50,
          h: 18,
          text: 'RQ&g',
          font: 'Georgia',
          fill: '#c01020',
          flipX: true,
          rotation: -10
        }),
        {
          ...svgAsset(
            'Logo',
            '<rect width="40" height="20" fill="#1144aa"/><circle cx="12" cy="10" r="7" fill="#ffffff"/><path d="M22 4L37 10 22 16Z" fill="#ffd400"/>',
            40,
            20
          ),
          id: 'logo',
          x: 40,
          y: 100,
          w: 60,
          h: 30
        },
        DM.item('rect', { id: 'plate', name: 'Plate', x: 120, y: 100, w: 60, h: 40, fill: '#22aa55' })
      ].map(i => DM.validateItem(i));
      Studio.select([]);
    });
    await picture('before');
    for (const id of ['text', 'flip', 'logo']) {
      await page.evaluate(id => Studio.select([id]), id);
      await page.locator('#ctx-more').click();
      await page.locator('#ctx-menu [data-action="to-shapes"]').click();
      await page.waitForFunction(
        id => ['path', 'group'].includes(Studio.project.items.find(i => i.id === id)!.kind),
        id
      );
    }
    const off = await picture('before');
    // Small text is drawn with its letters fitted to the pixels, which shapes are not: a few hundred.
    assert(off >= 0 && off < 300, 'looks the same: ' + off + ' of 6 million pixels differ');
    assert.equal((await item('text')).kind, 'path');
    const logo = await item('logo');
    assert.equal(logo.kind, 'group');
    const points = (i: SheetItem): number =>
      (i.pathContours || []).reduce((n, c) => n + c.nodes.length, 0) +
      (i.children || []).reduce((n, c) => n + points(c), 0);
    assert(points(logo) < 60, 'few enough points to edit: ' + points(logo));
    assert(points(await item('text')) < 110, 'and for the number: ' + points(await item('text')));
    assert.deepEqual(logo.children!.map(c => c.fill).sort(), ['#1144aa', '#ffd400', '#ffffff']);
    await page.screenshot({ path: path.join(run, 'shapes.png') });

    // The number can now be cut out of a plate.
    const cut = await page.evaluate(() => {
      const plate = DM.item('rect', { id: 'p', x: 20, y: 30, w: 70, h: 50, fill: '#22aa55' }),
        text = Studio.project.items.find(i => i.id === 'text')!,
        out = PathTools.combine([plate, text], 'subtract', 'p');
      return { contours: out.pathContours!.length, w: out.w };
    });
    assert.equal(cut.contours, 3, 'the plate and a hole for each digit');
    assert(Math.abs(cut.w - 70) < 0.01);
    // A fade cannot become shapes, and says why.
    const refused = await page.evaluate(() =>
      ToShapes.convert(
        DM.item('text', {
          text: 'X',
          gradient: { type: 'linear', to: '#000000', toAlpha: 1, angle: 0, mid: 0.5 }
        })
      ).then(
        () => '',
        e => e.message
      )
    );
    assert.match(refused, /flat colours/);

    // Two round decals whose boxes overlap, but which are 3.3 mm apart: nothing to warn about.
    const place = (x: number) =>
      page.evaluate(x => {
        Studio.project.gap = 3;
        Studio.project.items = [
          DM.item('ellipse', { id: 'a', name: 'A', x: 30, y: 30, w: 30, h: 30 }),
          DM.item('ellipse', { id: 'b', name: 'B', x, y: x, w: 30, h: 30 })
        ];
        Studio.select([]);
      }, x);
    const spacing = () => page.evaluate(() => sheetWarnings().filter(w => w.type === 'spacing').length);
    await place(53.6);
    assert.equal(
      await page.evaluate(() => DM.warnings(Studio.project).length),
      1,
      'their boxes are too close'
    );
    await page.waitForFunction(() => !sheetWarnings().length);
    await page.waitForFunction(() => /Ready to print/.test(document.getElementById('checks')!.textContent!));
    await place(52.5);
    await page.waitForTimeout(200);
    assert.equal(await spacing(), 1, 'at 1.8 mm they are too close');

    // Auto-arrange by shape: eight plates standing on their corners lie into each other.
    await page.evaluate(() => {
      Studio.project.items = Array.from({ length: 8 }, (_, n) =>
        DM.item('rect', { id: 't' + n, name: 'T' + n, x: 40, y: 40, w: 50, h: 50, rotation: 45 })
      );
      Studio.select([]);
    });
    await page.locator('[data-right-tab="layout"]').click();
    if ((await page.locator('[data-layout-open="pack"]').getAttribute('aria-expanded')) !== 'true')
      await page.locator('[data-layout-open="pack"]').click();
    assert.match((await page.locator('#pack-summary').textContent())!, /2 pages/);
    await page.locator('#pack-shape').check();
    await page.waitForFunction(() =>
      /fitted by shape/.test(document.getElementById('pack-summary')!.textContent!)
    );
    await page.screenshot({ path: path.join(run, 'by-shape.png') });
    assert.match((await page.locator('#pack-summary').textContent())!, /1 page instead of 2/);
    await page.locator('#pack-apply').click();
    assert.equal(await page.evaluate(() => Studio.project.pages), 1);
    await page.waitForFunction(() => !sheetWarnings().length);
    await page.locator('#pack-shape').uncheck();

    // White pulled in: 0.2 mm smaller all round, a hole 0.2 mm larger, white-only ink as it was.
    const white = await page.evaluate(async () => {
      const p = DM.clone(Studio.project),
        area = (rings: { x: number; y: number }[][]) =>
          Math.abs(rings.reduce((s, r) => s + Clipper2.areaD(r), 0)),
        ring = {
          ...svgAsset(
            'Ring',
            '<path fill-rule="evenodd" d="M0 0H40V40H0ZM10 10V30H30V10Z" fill="#d00"/>',
            40,
            40
          ),
          ink: 'colour-white',
          x: 20,
          y: 20
        },
        alone = DM.item('rect', { x: 20, y: 20, w: 10, h: 10, ink: 'white-only' });
      return {
        full: area(await Cutlines.whiteOf(ring, p, 0)),
        less: area(await Cutlines.whiteOf(ring, p, 0.2)),
        alone: area(await Cutlines.whiteOf(alone, p, 0.2))
      };
    });
    assert(Math.abs(white.full - 1200) < 1, 'all of it: ' + white.full);
    assert(Math.abs(white.less - (39.6 ** 2 - 20.4 ** 2)) < 1.5, 'pulled in: ' + white.less);
    assert(Math.abs(white.alone - 100) < 0.5, 'white on its own: ' + white.alone);
    // From the Print page into the PDF.
    await page.locator('nav [data-action="sharing"]').click();
    await page.locator('.pp-step[data-pp-step="print"]').click();
    await page.locator('label:has(#pp-white)').click();
    await page.locator('#pp-choke').fill('0.1');
    await page.locator('#pp-choke').press('Tab');
    assert.equal(await page.evaluate(() => Studio.project.whiteChoke), 0.1);
    await page.screenshot({ path: path.join(run, 'choke.png') });
    await page.evaluate(() => (Studio.project.name = 'Pulled in'));
    await page.locator('#pp-save').click();
    await page.waitForFunction(() => !busy, null, { timeout: 60000 });
    const {
        PDFDocument,
        PDFName,
        decodePDFRawStream
      }: typeof import('../src/pdf-lib.cjs') = require('../src/pdf-lib.cjs'),
      pdf = await PDFDocument.load(await fs.readFile(path.join(run, 'exports', 'Pulled in.pdf'))),
      first = pdf.getPage(0);
    assert.equal(
      first.node.Resources().lookup(PDFName.of('ColorSpace')).lookup(PDFName.of('SFWhite')).get(1).toString(),
      '/RDG_WHITE'
    );
    const ops = Buffer.from(
      decodePDFRawStream(pdf.context.lookup(first.node.Contents().asArray().at(-1))).decode()
    ).toString('latin1');
    assert.equal(ops.match(/f\*/g)?.length, 8, 'white for each decal');
    assert.deepEqual(errors, []);
    console.log('Engine tools passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
