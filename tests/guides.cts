// Desktop check for smart guides: dragging a decal near another snaps their edges together and
// shows a guide line while dragging; Alt moves freely; the Guides switch turns them off and is kept.
// Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'guides-' + Date.now()));

async function main() {
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile')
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
      w.setSize(1500, 900);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('rect', { id: 'a', name: 'A', x: 40, y: 40, w: 30, h: 15, fill: '#2266dd' }),
        DM.item('rect', { id: 'b', name: 'B', x: 90, y: 120, w: 20, h: 12, fill: '#dd2222' })
      ];
      Studio.select([]);
    });
    const screen = (x: number, y: number) =>
      page.evaluate(
        ([x, y]) => {
          const p = new DOMPoint(x, y).matrixTransform(
            (document.getElementById('paper') as unknown as SVGSVGElement).getScreenCTM()!
          );
          return [p.x, p.y];
        },
        [x, y]
      );
    const b = () => page.evaluate(() => Studio.project.items.find(i => i.id === 'b')!);
    // Grab B in its middle and move it so its left edge lands 0.6 mm right of A's (40).
    const drag = async (toX: number, toY: number, alt = false, look?: string) => {
      const [sx, sy] = await screen(100, 126);
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      if (alt) await page.keyboard.down('Alt');
      const [ex, ey] = await screen(toX, toY);
      await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
      await page.mouse.move(ex, ey, { steps: 4 });
      await page.waitForTimeout(80);
      const shown = await page.locator('#smart-guides line').count();
      if (look) await page.screenshot({ path: path.join(run, look) });
      await page.mouse.up();
      if (alt) await page.keyboard.up('Alt');
      return shown;
    };
    const reset = () =>
      page.evaluate(() => {
        Object.assign(
          Studio.project.items.find(i => i.id === 'b')!,
          { x: 90, y: 120 }
        );
        Studio.select([]);
      });
    let lines = await drag(50.6 + 0.3, 126 - 40.3, false, 'guide.png'); // left edge near 40.6 → 40; snapped mm first
    let pos = await b();
    assert.equal(pos.x, 40, 'left edges meet: ' + pos.x);
    assert(lines > 0, 'a guide shows while dragging');
    assert.equal(await page.locator('#smart-guides').count(), 0, 'and goes when the drag ends');

    // Alt: free movement, no guides.
    await reset();
    lines = await drag(50.9, 85.7, true);
    pos = await b();
    assert.equal(lines, 0);
    assert(Math.abs(pos.x - 40.9) < 0.3, 'Alt keeps it where it was dropped: ' + pos.x);

    // The Guides switch turns them off (Snap still rounds to whole mm) and is remembered.
    await reset();
    await page.locator('label:has(#guides)').click();
    assert.equal(await page.evaluate(() => settings.smartGuides ?? null), false);
    lines = await drag(50.6 + 0.3, 126 - 40.3);
    pos = await b();
    assert.equal(lines, 0);
    assert.equal(pos.x, 41, 'only whole-millimetre snap: ' + pos.x);
    assert.deepEqual(errors, []);
    console.log('Smart guides passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
