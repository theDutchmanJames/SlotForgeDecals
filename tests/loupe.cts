// Desktop check for the loupe: Z and the magnifier button turn it on and off, it follows the
// pointer over the sheet and shows the sheet magnified, its size and magnification are kept,
// Alt + mousewheel changes the magnification, Esc turns it off. Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'loupe-' + Date.now()));

async function main() {
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile')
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
  const size = async () => {
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 900);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
  };
  const lens = () =>
    page.evaluate(() => {
      const el = document.getElementById('loupe');
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        d: r.width,
        view: el.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number),
        level: el.querySelector('.loupe-level')!.textContent
      };
    });
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    await size();
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('text', { id: 'small', name: 'Small print', x: 40, y: 40, w: 30, h: 4, text: 'TINY LETTERS' })
      ];
      Studio.select([]);
    });
    const paper = (await page.locator('#paper').boundingBox())!;
    const over = (mmX: number, mmY: number) =>
      page.evaluate(
        ([x, y]) => {
          const ctm = (document.getElementById('paper') as unknown as SVGSVGElement).getScreenCTM()!;
          const p = new DOMPoint(x, y).matrixTransform(ctm);
          return [p.x, p.y];
        },
        [mmX, mmY]
      );
    // Off until Z.
    const [x, y] = await over(55, 42);
    await page.mouse.move(x, y);
    assert.equal(await lens(), null);
    await page.mouse.click(paper.x + 5, paper.y + 5); // the sheet has the keyboard focus
    await page.keyboard.press('z');
    await page.mouse.move(x + 1, y);
    await page.mouse.move(x, y);
    let l = (await lens())!;
    assert(l, 'Z shows the loupe');
    assert(Math.abs(l.x - x) < 2 && Math.abs(l.y - y) < 2, 'centred on the pointer');
    assert.equal(l.d, 240, 'medium by default');
    // It shows the sheet around the pointer, magnified 3× by default.
    const shown = await page.evaluate(
      () => (document.getElementById('paper') as unknown as SVGSVGElement).getScreenCTM()!.a
    );
    assert(Math.abs(l.view[0] + l.view[2] / 2 - 55) < 0.5 && Math.abs(l.view[1] + l.view[3] / 2 - 42) < 0.5);
    assert(Math.abs(240 / l.view[2] / shown - 3) < 0.01, 'three times the sheet zoom');
    assert.match(l.level!, /^\d+%$/);
    assert.equal(await page.locator('#loupe-toggle').getAttribute('aria-pressed'), 'true');
    assert(await page.locator('#loupe-bar').isVisible());
    await page.screenshot({ path: path.join(run, 'loupe.png') });
    // Clicks pass through it: the decal under it is selected.
    await page.mouse.click(x, y);
    assert.deepEqual(await page.evaluate(() => [...selected]), ['small']);
    // Size and magnification, kept in the settings; Alt + mousewheel steps the magnification.
    await page.locator('[data-loupe-size="320"]').click();
    await page.locator('[data-loupe-zoom="6"]').click();
    await page.mouse.move(x, y);
    l = (await lens())!;
    assert.equal(l.d, 320);
    assert(Math.abs(320 / l.view[2] / shown - 6) < 0.01);
    const sheetZoom = await page.locator('#zoom').textContent();
    await page.keyboard.down('Alt');
    await page.mouse.wheel(0, 100);
    await page.keyboard.up('Alt');
    await page.waitForFunction(() => settings.loupeZoom === 4);
    assert.equal(await page.locator('#zoom').textContent(), sheetZoom, 'the sheet zoom is not changed');
    // Off the sheet the lens hides; Esc and the button turn the loupe off.
    await page.mouse.move(5, 5);
    assert.equal(await lens(), null);
    await page.mouse.move(x, y);
    assert(await lens());
    await page.keyboard.press('Escape');
    assert.equal(await lens(), null);
    assert(await page.locator('#loupe-bar').isHidden());
    await page.locator('#loupe-toggle').click();
    await page.mouse.move(x, y);
    assert(await lens(), 'the button turns it on');
    await page.locator('#loupe-toggle').click();
    assert.equal(await lens(), null);
    // Not while typing: Z goes into the field.
    await page.locator('#decal-name').fill('Z');
    await page.locator('#decal-name').press('z');
    await page.mouse.move(x, y);
    assert.equal(await lens(), null);
    // The size and magnification are remembered after a restart.
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    page.on('pageerror', e => errors.push(e.stack || e.message));
    await page.waitForFunction(() => window.Studio?.ready);
    await size();
    const kept = await page.evaluate(() => ({ s: settings.loupeSize, z: settings.loupeZoom }));
    assert.deepEqual(kept, { s: 320, z: 4 });
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        checks:
          'Z and the button, follows the pointer, shows the sheet 3× magnified, clicks pass through, size and magnification (also Alt+wheel), hides off the sheet, Esc, not while typing, remembered'
      })
    );
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
