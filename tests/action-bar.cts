// Desktop check for clarity remake B (docs/ui-reference/clarity-2026-12): what you do with decals is
// in the bar above them, with the rarer actions behind "…"; the Decal tab only holds settings in
// Look / Size / Print, and remembers the one you used; the rail only holds making tools; there is no
// Save, but the save line keeps a named version. Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'action-bar-' + Date.now()));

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

    // The rail: making tools only.
    const rail = (await page.locator('.tool-rail').innerText()).replace(/\s+/g, ' ');
    assert.match(rail, /Artwork/);
    assert.equal(await page.locator('.tool-rail [data-action="slice"]').count(), 0, 'Slice left the rail');
    assert.equal(await page.locator('.tool-rail [data-action="arrange"]').count(), 0, 'and so did Arrange');
    await page.locator('[data-left-tab="pages"]').click();
    assert(await page.locator('[data-left-pane="pages"] [data-action="slice"]').isVisible(), 'in Pages');
    await page.locator('[data-left-tab="layers"]').click();

    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('text', { id: 't', name: 'Number', x: 40, y: 60, w: 40, h: 20, text: '27' }),
        DM.item('rect', { id: 'r', name: 'Panel', x: 40, y: 110, w: 60, h: 25, fill: '#2255ee' })
      ];
      Studio.select(['t']);
    });
    await page.locator('[data-right-tab="decal"]').click();
    const bar = page.locator('#ctx-bar');
    await bar.waitFor();
    const words = async () => (await page.locator('#ctx-actions').innerText()).replace(/\s+/g, ' ');
    assert.match(await words(), /Duplicate.*Mirrored copy.*Repeat.*Align.*Warp.*Recolour/);
    // The Decal tab holds settings only: no Tools, no footer.
    assert.equal(await page.locator('#inspector .ins-tile[data-action="warp"]').count(), 0);
    assert.equal(await page.locator('#inspector .ins-foot').count(), 0);
    // "…" holds the rarer actions; one of them works from there.
    await page.locator('#ctx-more').click();
    const menu = page.locator('#ctx-menu');
    assert(await menu.isVisible());
    assert.match(
      (await menu.innerText()).replace(/\s+/g, ' '),
      /Save to library.*Bring forward.*Send back.*Lock/
    );
    await page.screenshot({ path: path.join(run, 'bar-more.png') });
    await menu.locator('[data-action="lock"]').click();
    assert(!(await menu.isVisible()), 'the menu closes after an action');
    assert.equal(await page.evaluate(() => Studio.project.items.find(i => i.id === 't')!.locked), true);
    assert.match(await words(), /Unlock/, 'a locked decal offers Unlock');
    await bar.locator('[data-action="lock"]').click();
    assert.equal(await page.evaluate(() => Studio.project.items.find(i => i.id === 't')!.locked), false);
    // Esc closes the menu.
    await page.locator('#ctx-more').click();
    await page.keyboard.press('Escape');
    assert(!(await menu.isVisible()));

    // Look / Size / Print: one pane at a time, remembered for the next decal.
    assert(await page.locator('#text-value').isVisible(), 'Look first');
    assert(!(await page.locator('#prop-w').isVisible()));
    await page.locator('[data-decal-tab="size"]').click();
    assert(await page.locator('#prop-w').isVisible());
    await page.locator('#prop-w').fill('50');
    await page.locator('#prop-w').press('Enter');
    await page.waitForFunction(() => Studio.project.items.find(i => i.id === 't')!.w === 50);
    await page.evaluate(() => Studio.select(['r']));
    assert(await page.locator('#prop-w').isVisible(), 'Size stays open for the next decal');
    assert(!(await page.locator('#fill').isVisible()));
    await page.locator('[data-decal-tab="print"]').click();
    assert(await page.locator('#ink').isVisible());
    assert(await page.locator('#keep-readable').isVisible(), 'Keep readable is under Print');
    await page.locator('[data-decal-tab="look"]').click();

    // Several decals: Group in the bar, Merge behind "…".
    await page.evaluate(() => Studio.select(['t', 'r']));
    assert.match(await words(), /^Group/);
    await page.locator('#ctx-more').click();
    assert(await page.locator('#ctx-menu [data-action="combine-shapes"]').isVisible());
    await page.keyboard.press('Escape');

    // Saving: no Save; the save line keeps a named version.
    await page.waitForFunction(() => /^Saved /.test(document.querySelector('#save-status')!.textContent!));
    await page.locator('#sheet-menu-button').click();
    assert.equal(
      await page.locator('#sheet-menu [data-action="save-sheet"]').count(),
      0,
      'no Save to Sheets'
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+s');
    await page.locator('#version-name').fill('Race day');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#toast')?.textContent?.includes('Race day'));
    await page.locator('#save-status').click();
    await page.waitForFunction(() =>
      document.querySelector('#version-list')?.textContent?.includes('Race day')
    );
    await page.screenshot({ path: path.join(run, 'versions.png') });
    await page.locator('#versions-all').click();
    await page.waitForFunction(() =>
      document.querySelector('#ws-history')?.textContent?.includes('Race day')
    );
    assert.deepEqual(errors, []);
    console.log('Action bar passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
