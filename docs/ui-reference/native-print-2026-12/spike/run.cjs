// Native print engine, test build: the example sheet as today's PDF and as a native PDF, side by side.
// Run from the repository root after `npm run build`:
//   node docs/ui-reference/native-print-2026-12/spike/run.cjs <output folder>
// The app runs in an isolated workspace with its window off-screen (SLOTFORGE_TEST_PROFILE).
const path = require('node:path'),
  fs = require('node:fs'),
  { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..'),
  out = path.resolve(process.argv[2] || path.join(root, 'test-output', 'native-print-' + Date.now()));
const { _electron: electron } = require(require.resolve('playwright', { paths: [root] }));
const { compose } = require('./native-pdf.cjs');
const { exactPage } = require(path.join(root, 'src/white-pdf.cjs'));
const gs = path.join(root, 'vendor/ghostscript/bin', process.platform === 'win32' ? 'gswin64c.exe' : 'gs');

(async () => {
  fs.mkdirSync(path.join(out, 'export'), { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(out, 'ws'),
    SLOTFORGE_TEST_PROFILE: path.join(out, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(out, 'export'),
    SLOTFORGE_TEST_WORKSHOP: '1'
  };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.SLOTFORGE_TEST_VISIBLE;
  const app = await electron.launch({
    executablePath: require(require.resolve('electron', { paths: [root] })),
    args: [root],
    env
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setPosition(-20000, -20000);
      w.setSize(1500, 950);
      w.showInactive();
    });
    await page.locator('#workshop [data-action="demo"]').click();
    await page.waitForFunction(() => Studio.project.items.length > 5);
    // Clear decal paper, white ink behind everything, printed cut lines on (today's hairline).
    const picture =
      'data:image/png;base64,' +
      (
        await require(require.resolve('sharp', { paths: [root] }))(
          Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><ellipse cx="300" cy="150" rx="290" ry="140" fill="#1d4ed8"/><text x="300" y="185" font-family="Arial" font-weight="700" font-size="110" fill="#fff" text-anchor="middle">PHOTO</text></svg>'
          )
        )
          .png()
          .toBuffer()
      ).toString('base64');
    await page.evaluate(src => {
      const p = Studio.project;
      p.items.push(DM.item('image', { id: 'photo', name: 'Photo decal', x: 140, y: 250, w: 40, h: 20, src }));
      p.paper = 'clear';
      p.whiteInk = true;
      for (const i of p.items) if (i.ink === 'colour') i.ink = 'colour-white';
      p.cut = { ...DM.cutSettings(p.cut), pdfLines: true };
      render();
    }, picture);

    // 1. Today's PDF, through the app's own export.
    let t = Date.now();
    await page.evaluate(() => exportPDF(false, true));
    await page.waitForFunction(() => !busy, null, { timeout: 120000 });
    const todayMs = Date.now() - t;
    const today = fs.readdirSync(path.join(out, 'export')).find(f => f.endsWith('.pdf'));
    fs.copyFileSync(path.join(out, 'export', today), path.join(out, 'A-today.pdf'));

    // 2. The native PDF: colour, white and cut lines made apart, then put together.
    t = Date.now();
    const parts = await page.evaluate(async () => {
      const p = DM.clone(Studio.project),
        s = DM.size(p);
      await Art.loadFonts(p.fonts);
      const doc = body =>
        `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${s.w}mm ${s.h}mm;margin:0}html,body{margin:0;padding:0}section{width:${s.w}mm;height:${s.h}mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}svg{display:block}</style></head><body>${body}</body></html>`;
      const pages = Array.from({ length: p.pages }, (_, n) => n);
      const cuts = [];
      for (const n of pages)
        cuts[n] = (await Cutlines.forPage(p, n, { pxPerMm: 20 })).flatMap(x => x.polygons);
      return {
        colour: Art.printHTML(p),
        white: doc(pages.map(n => `<section>${Art.sheet(p, n, false, true)}</section>`).join('')),
        cuts,
        size: s
      };
    });
    const print = html =>
      app.evaluate(
        async ({ BrowserWindow, app: a }, { html, w, h }) => {
          const fs = process.mainModule.require('node:fs'),
            p = process.mainModule
              .require('node:path')
              .join(a.getPath('temp'), 'sf-native-' + Date.now() + '.html');
          fs.writeFileSync(p, html);
          const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
          try {
            await win.loadFile(p);
            await win.webContents.executeJavaScript(
              'document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode())))'
            );
            const bytes = await win.webContents.printToPDF({
              printBackground: true,
              preferCSSPageSize: true,
              pageSize: { width: w / 25.4, height: h / 25.4 },
              margins: { top: 0, bottom: 0, left: 0, right: 0 }
            });
            return Buffer.from(bytes).toString('base64');
          } finally {
            win.destroy();
            fs.unlinkSync(p);
          }
        },
        { html, w: parts.size.w, h: parts.size.h }
      );
    const colour = await exactPage(Buffer.from(await print(parts.colour), 'base64'), parts.size),
      white = await exactPage(Buffer.from(await print(parts.white), 'base64'), parts.size);
    fs.writeFileSync(path.join(out, 'parts-white.pdf'), white);
    const native = await compose(colour, white, parts.cuts);
    const nativeMs = Date.now() - t;
    fs.writeFileSync(path.join(out, 'B-native-rgb.pdf'), native.bytes);

    // 3. CMYK with Ghostscript (the spot colours stay spot colours).
    t = Date.now();
    execFileSync(gs, [
      '-q',
      '-dNOPAUSE',
      '-dBATCH',
      '-dSAFER',
      '-sDEVICE=pdfwrite',
      '-sColorConversionStrategy=CMYK',
      '-sProcessColorModel=DeviceCMYK',
      '-dPreserveSeparation=true',
      '-o',
      path.join(out, 'C-native-cmyk.pdf'),
      path.join(out, 'B-native-rgb.pdf')
    ]);
    const cmykMs = Date.now() - t;
    fs.writeFileSync(
      path.join(out, 'result.json'),
      JSON.stringify({ todayMs, nativeMs, cmykMs, report: native.report, errors }, null, 2)
    );
    console.log(JSON.stringify({ out, todayMs, nativeMs, cmykMs, report: native.report, errors }, null, 2));
  } finally {
    await app.close();
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
