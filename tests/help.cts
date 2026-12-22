// Desktop check for Help & Guides: the window (start page with the first steps ticking off, search,
// topics, articles and their Open buttons), the F1 drawer that explains what is in use and follows
// it, the header with the "? Help" pill on every page, panel and window, and Help articles in Find (Ctrl+K). Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'help-' + Date.now()));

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
    const win = page.locator('#help-window'),
      drawer = page.locator('#help-drawer');

    // The window: the start page, nothing done on a blank sheet.
    await page.locator('.wb-icons [data-action="help"]').click();
    assert(await win.isVisible());
    assert.match((await win.locator('.help-startcard .help-k').textContent())!, /0 of 5 done/);
    assert.equal(await win.locator('.help-steps li.next').count(), 1);
    assert((await win.locator('.help-tile').count()) >= 8, 'a tile for each part of Decals');
    // Search, then an article.
    await win.locator('[data-help-search]').fill('white ink');
    assert((await win.locator('.help-hit').count()) >= 2);
    assert.match(
      (await win.locator('.help-hit mark').first().textContent())!,
      /^white$/i,
      'the words are marked'
    );
    await win.locator('.help-hit', { hasText: 'White ink' }).first().click();
    assert.equal(await win.locator('.help-article h3').textContent(), 'White ink');
    assert(await win.locator('.help-plain').isVisible(), 'in plain words first');
    await win.locator('.help-step.next').click();
    assert.equal(await win.locator('.help-article h3').textContent(), 'Cut lines');
    // The rail: open a group and an article in it.
    await win.locator('[data-help-group="car"] summary').click();
    await win.locator('.help-topic[data-help="car-page"]').click();
    assert.equal(await win.locator('.help-topic[aria-current="page"]').getAttribute('data-help'), 'car-page');
    await page.screenshot({ path: path.join(run, 'help-window.png') });
    // Its Open button goes there and closes Help.
    await win.locator('[data-help-tool="car-page"]').click();
    assert(await page.locator('#car-page').isVisible(), 'Open the Car page');
    assert(!(await win.isVisible()));
    await page.locator('nav [data-action="editor"]').click();

    // The first steps tick off: artwork on the sheet, placed on the car.
    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('text', { id: 't', name: 'Name', x: 30, y: 30, w: 40, h: 8, text: 'RACER' }),
        DM.item('rect', { id: 'r', name: 'Panel', x: 30, y: 60, w: 30, h: 20, fill: '#2255ee' })
      ];
      Studio.project.items[0].carPositions = { side: { x: 10, y: 10 } };
      Studio.select([]);
    });
    await page.locator('.wb-icons [data-action="help"]').click();
    await win.locator('.help-topic.help-start').click();
    assert.match((await win.locator('.help-startcard .help-k').textContent())!, /3 of 5 done/);
    await page.screenshot({ path: path.join(run, 'help-home.png') });
    await page.keyboard.press('Escape');

    // F1: the drawer explains what is in use, and follows it.
    await page.evaluate(() => Studio.select(['t']));
    await page.locator('[data-right-tab="decal"]').click();
    await page.keyboard.press('F1');
    assert(await drawer.isVisible());
    assert.equal(await drawer.locator('.help-article h3').textContent(), 'Text');
    assert(await drawer.locator('.help-here').isVisible(), 'marked as about what you are doing');
    assert(await page.locator('.wb-right').isVisible(), 'the Decal tab stays in view');
    await page.screenshot({ path: path.join(run, 'help-drawer.png') });
    await page.locator('[data-right-tab="layout"]').click();
    await page.waitForFunction(
      () => document.querySelector('#help-drawer .help-article h3')?.textContent !== 'Text'
    );
    assert.match(
      (await drawer.locator('.help-article h3').textContent())!,
      /Align|Repeat|Pages|Auto-arrange/
    );
    // A related guide inside the drawer stays put while you read.
    await drawer.locator('.help-chip').first().click();
    const reading = await drawer.locator('.help-article h3').textContent();
    await page.waitForTimeout(100);
    assert.equal(await drawer.locator('.help-article h3').textContent(), reading);
    await drawer.locator('[data-help-dfull]').click();
    assert(await win.isVisible(), 'Open in Help');
    assert(!(await drawer.isVisible()));
    await page.keyboard.press('Escape');
    await page.locator('[data-right-tab="decal"]').click();
    await page.keyboard.press('F1');
    assert(await drawer.isVisible());
    await page.keyboard.press('Escape');
    assert(!(await drawer.isVisible()), 'Esc closes the drawer');
    assert.deepEqual(await page.evaluate(() => [...selected]), ['t'], 'and keeps the selection');
    // The panel's header names what is in use, with a line in plain words; its pill opens the drawer.
    const panel = page.locator('#panel-help');
    assert.equal(await panel.locator('.help-head-title').textContent(), 'Text');
    assert((await panel.locator('p').textContent())!.length > 10);
    await panel.locator('.help-pill').click();
    assert.equal(await drawer.locator('.help-article h3').textContent(), 'Text', 'the pill opens it');
    const box = (await drawer.boundingBox())!,
      right = (await page.locator('.wb-right').boundingBox())!;
    assert(right.x + right.width <= box.x + 1, 'the drawer is right of the Decal tab, not over it');
    await panel.locator('.help-pill').click();
    assert(!(await drawer.isVisible()), 'and closes it');
    // Every full page opens with the same header, and makes room for the drawer.
    for (const [action, sel, title] of [
      ['projects', '#workshop', 'Workshop'],
      ['car-page', '#car-page', 'Car'],
      ['library', '#shelf', 'Decal Library'],
      ['sharing', '#print-page', 'Print & share']
    ]) {
      await page.locator(`.wb-nav [data-action="${action}"]`).click();
      await page.waitForFunction(
        t => document.querySelector('#page-help .help-head-title')?.textContent === t,
        title
      );
      await page.screenshot({ path: path.join(run, `head-${action}.png`) });
      await page.locator('#page-help .help-pill').click();
      const d = (await drawer.boundingBox())!,
        p = (await page.locator(sel).boundingBox())!;
      assert(p.x + p.width <= d.x + 1, title + ' makes room for the drawer');
      await page.screenshot({ path: path.join(run, `drawer-${action}.png`) });
      await page.locator('#page-help .help-pill').click();
    }
    // On Print & share it follows the step.
    const line = await page.locator('#page-help p').textContent();
    await page.locator('.pp-step[data-pp-step="cut"]').click();
    await page.waitForFunction(t => document.querySelector('#page-help p')?.textContent !== t, line);
    await page.evaluate(() => SettingsPage.show('settings'));
    await page.waitForFunction(
      () => document.querySelector('#page-help .help-head-title')?.textContent === 'Settings'
    );
    await page.screenshot({ path: path.join(run, 'head-settings.png') });
    await page.locator('.wb-nav [data-action="editor"]').click();
    assert(!(await page.locator('#page-help').isVisible()), 'the editor has it in its panel');
    await page.evaluate(() => Studio.select(['t']));
    await page.keyboard.press('F1');
    assert(await drawer.isVisible(), 'F1 opens it again');
    await page.keyboard.press('F1');
    assert(!(await drawer.isVisible()), 'F1 again closes it');

    // A window: its pill opens Help on top, and closing Help returns to the window.
    await page.evaluate(() => Studio.select(['r']));
    await page.locator('#ctx-bar [data-action="warp"]').click();
    await page.locator('#warp-preview').waitFor();
    await page.screenshot({ path: path.join(run, 'help-pill.png') });
    await page.locator('#dialog [data-help-pill="warp"]').click();
    assert.equal(await win.locator('.help-article h3').textContent(), 'Warp: bend, perspective, slant, wave');
    await win.locator('.help-close').click();
    assert(await page.locator('#warp-preview').isVisible(), 'the Warp window is still open');
    await page.keyboard.press('F1');
    assert(await win.isVisible(), 'F1 over a window opens Help');
    await page.keyboard.press('Escape');
    await page.locator('#dialog [data-action="close"]').last().click();

    // Find (Ctrl+K) lists Help articles too.
    await page.keyboard.press('Control+k');
    await page.locator('#finder input').fill('warp');
    const hit = page.locator('#finder [data-hit]', { hasText: 'Warp: bend' });
    assert.match((await hit.textContent())!, /Help/);
    await hit.click();
    assert.equal(await win.locator('.help-article h3').textContent(), 'Warp: bend, perspective, slant, wave');
    await page.keyboard.press('Escape');

    // Settings has no Help tab any more; asking it for Help opens the window.
    await page.evaluate(() => SettingsPage.show('help'));
    assert(await win.isVisible());
    assert.equal(await page.locator('[data-sp-tab="help"]').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Help passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
