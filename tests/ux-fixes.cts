// Desktop check for the quick fixes from the usability review: an empty sheet says there is nothing to
// print yet, the Shapes and Text flyouts close with Esc or a click elsewhere (but a picked shape still
// lands where you click), and Find (Ctrl+K) lists tools named after the words first.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'ux-fixes-' + Date.now()));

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

    // An empty sheet is not "ready to print".
    assert.equal((await page.locator('#checks').textContent())!.trim(), 'Nothing to print yet');
    await page.locator('#print-menu-button').click();
    assert.match((await page.locator('#print-ready').textContent())!, /Nothing to print yet/);
    await page.keyboard.press('Escape');
    await page.locator('.wb-nav [data-action="sharing"]').click();
    assert.match(
      (await page.locator('.pp-step[data-pp-step="check"]').textContent())!,
      /Nothing to print yet/
    );
    await page.locator('.wb-nav [data-action="editor"]').click();

    // Flyouts: Esc closes, a click elsewhere closes, a tab click closes.
    const fly = page.locator('#make-flyout');
    await page.locator('.tool-rail [data-flyout="shape"]').click();
    assert(await fly.isVisible());
    await page.keyboard.press('Escape');
    assert(!(await fly.isVisible()), 'Esc closes the Shapes flyout');
    await page.locator('.tool-rail [data-flyout="text"]').click();
    assert(await fly.isVisible());
    await page.locator('[data-right-tab="sheet"]').click();
    assert(!(await fly.isVisible()), 'a click elsewhere closes the Text flyout');
    await page.locator('.tool-rail [data-flyout="shape"]').click();
    await page.locator('#paper').click({ position: { x: 300, y: 500 } });
    assert(!(await fly.isVisible()), 'a click on the sheet closes it too');
    assert.equal(await page.evaluate(() => Studio.project.items.length), 0, 'and adds nothing');
    // The rail button still toggles it.
    await page.locator('.tool-rail [data-flyout="shape"]').click();
    await page.locator('.tool-rail [data-flyout="shape"]').click();
    assert(!(await fly.isVisible()), 'the rail button closes it again');
    // A picked shape still lands where you click.
    await page.locator('.tool-rail [data-flyout="shape"]').click();
    await page.locator('#make-flyout [data-place="rect"]').click();
    await page.locator('#paper').click({ position: { x: 200, y: 200 } });
    await page.waitForFunction(() => Studio.project.items.length === 1);
    assert.equal((await page.locator('#checks').textContent())!.trim(), 'Ready to print');

    // Find lists tools named after the words first.
    await page.keyboard.press('Escape');
    assert.match((await page.locator('#selection-status').textContent())!, /^1 decal on page 1/);
    await page.keyboard.press('Control+k');
    await page.locator('#finder input').fill('mirror');
    assert.match((await page.locator('#finder [data-hit="0"]').textContent())!, /^Mirrored copy/);
    await page.screenshot({ path: path.join(run, 'finder.png') });
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    console.log('UX fixes passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
