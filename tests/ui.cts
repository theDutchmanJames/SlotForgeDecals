const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'ui-' + Date.now()));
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
    env,
    timeout: 30000
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    await page.locator('#workshop [data-action="demo"]').click();
    await page.waitForFunction(() => window.Studio.project.items.length > 0);
    await page.screenshot({ path: path.join(run, 'editor.png') });
    assert.equal(await page.locator('.library-card').count(), 6);
    assert.equal(await page.locator('#paper .sheet-item').count(), 22);
    await page.locator('.tool-rail [data-flyout="text"]').click();
    // The Text flyout waits for the sheet: Enter adds it in free space, Enter again ends typing.
    await page.keyboard.press('Enter');
    await page.waitForSelector('#text-inline');
    await page.keyboard.press('Enter');
    await page.locator('#text-value').fill('JAMES');
    await page.locator('#text-value').press('Tab');
    await page.locator('#inspector [data-decal-tab="size"]').click();
    await page.locator('#prop-h').fill('8');
    await page.locator('#prop-h').press('Tab');
    assert.equal(await page.evaluate(() => Studio.project.items.at(-1)!.h), 8);
    await page
      .locator('#font-file')
      .setInputFiles(
        process.env.TEST_FONT ||
          (process.platform === 'win32'
            ? 'C:/Windows/Fonts/arial.ttf'
            : process.platform === 'darwin'
              ? '/System/Library/Fonts/Supplemental/Arial.ttf'
              : '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
      );
    await page.waitForFunction(() => Studio.project.fonts.length === 1);
    assert.ok(await page.evaluate(() => Studio.project.items.at(-1)!.font.startsWith('sf-font-')));
    // Exercise pointer edits with a rotated item, using its actual screen transform.
    await page.locator('#inspector [data-decal-tab="size"]').click();
    await page.locator('#prop-rotation').fill('25');
    await page.locator('#prop-rotation').press('Tab');
    const old = await page.evaluate(() => ({ ...Studio.project.items.at(-1) }));
    await page.locator('#paper .sheet-item').last().scrollIntoViewIfNeeded();
    const center = await page.evaluate(() => {
      const i = Studio.project.items.at(-1),
        p = new DOMPoint(i!.x + i!.w / 2, i!.y + i!.h / 2).matrixTransform(
          document.querySelector('#paper')!.getScreenCTM()!
        );
      return { x: p.x, y: p.y };
    });
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    await page.mouse.move(center.x + 20, center.y + 10);
    await page.mouse.up();
    assert.notEqual(await page.evaluate(() => Studio.project.items.at(-1)!.x), old.x);
    const handle = await page.locator('#paper [data-handle]').boundingBox();
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle!.x + handle!.width / 2 + 20, handle!.y + handle!.height / 2 + 10);
    await page.mouse.up();
    assert.ok((await page.evaluate(() => Studio.project.items.at(-1)!.w)) > old.w!);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-name').fill('My driver decal');
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(await page.evaluate(() => Studio.libraryCount), 7);
    await page.locator('[data-action="undo"]').click();
    await page.locator('[data-action="redo"]').click();
    // Auto-arrange lives in the Layout tab; its button packs every page.
    await page.locator('[data-right-tab="layout"]').click();
    if (!(await page.locator('#pack-apply').count())) await page.locator('[data-layout-open="pack"]').click();
    await page.locator('#pack-apply').click();
    await page.evaluate(() => Studio.flush());
    await page.evaluate(() => Studio.exportPDF(false, true));
    await page.evaluate(() => Studio.exportPDF(true));
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.locator('#print-menu-button').click();
    await page.locator('#print-menu [data-action="export-sheet"]').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Editable sheet exported')
    );
    await page
      .locator('#project-file')
      .setInputFiles(path.join(run, 'exports', 'Club Racing • No. 27.sfsheet'));
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    assert.equal(await page.evaluate(() => Studio.project.fonts.length), 1);
    const exports = await fs.readdir(path.join(run, 'exports'));
    assert.ok(exports.some(f => f.endsWith('.pdf')));
    assert.ok(exports.some(f => f.endsWith('.sfdecal')));
    assert.ok(exports.some(f => f.endsWith('.sfsheet')));
    await page.evaluate(() => Studio.select([Studio.project.items[0].id]));
    await page.screenshot({ path: path.join(run, 'editor-final.png') });
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        { run, exports, items: await page.evaluate(() => Studio.project.items.length), errors },
        null,
        2
      )
    );
  } catch (e) {
    await page.screenshot({ path: path.join(run, 'failure.png') }).catch(() => {});
    throw e;
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
