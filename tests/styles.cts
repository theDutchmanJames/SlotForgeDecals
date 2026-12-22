// Desktop check for saved styles: the look of a text decal (colours, fade, both outlines, typeface)
// is saved under a name, given to a shape and another text in one click (one undo step), kept after
// a restart, and deleted again. Pictures cannot take a style. Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'styles-' + Date.now()));

async function main() {
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const launch = async () => {
    const app = await electron.launch({
      executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
      args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
      env
    });
    const page = await app.firstWindow();
    page.on('pageerror', e => errors.push(e.stack || e.message));
    await page.waitForFunction(() => window.Studio?.ready);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 900);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    return { app, page };
  };
  const errors: string[] = [];
  let { app, page } = await launch();
  try {
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.evaluate(() => {
      Studio.project.items = [
        DM.item('text', {
          id: 'src',
          name: 'Sponsor',
          x: 20,
          y: 20,
          w: 50,
          h: 12,
          text: 'SPONSOR',
          font: 'Georgia',
          bold: true,
          fill: '#ffcc00',
          gradient: { type: 'linear', to: '#ff6600', toAlpha: 1, angle: 90, mid: 0.5 },
          stroke: '#000000',
          strokeWidth: 0.6,
          outline2: { width: 0.4, color: '#ffffff' }
        }),
        DM.item('text', {
          id: 'other',
          name: 'Other',
          x: 20,
          y: 60,
          w: 40,
          h: 10,
          text: 'OTHER',
          font: 'Arial'
        }),
        DM.item('rect', { id: 'box', name: 'Box', x: 90, y: 60, w: 20, h: 20, fill: '#2255ee' }),
        DM.item('image', {
          id: 'pic',
          name: 'Picture',
          x: 130,
          y: 60,
          w: 10,
          h: 10,
          src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          pixelsW: 1,
          pixelsH: 1
        })
      ];
      Studio.select(['src']);
    });
    await page.locator('[data-right-tab="decal"]').click();
    await page.locator('[data-style-save]').click();
    await page.locator('#name-input').fill('Sponsor gold');
    await page.locator('#name-submit').click();
    await page.locator('#styles-sec .style-chip').waitFor();
    const saved = await page.evaluate(() => settings.decalStyles!);
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0].text, { font: 'Georgia', bold: true, italic: false, spacing: 0 });

    // Give it to the other text, the box and the picture together: one undo step.
    const steps = await page.evaluate(() => {
      Studio.select(['other', 'box', 'pic']);
      return document.querySelectorAll('#styles-sec [data-style-apply]').length;
    });
    assert.equal(steps, 1, 'the style shows for a selection');
    await page.locator('#styles-sec [data-style-apply]').click();
    const after = await page.evaluate(() => Studio.project.items);
    const other = after.find(i => i.id === 'other')!,
      box = after.find(i => i.id === 'box')!,
      pic = after.find(i => i.id === 'pic')!;
    assert.deepEqual(
      [other.font, other.bold, other.fill, other.gradient?.to, other.outline2?.width, other.strokeWidth],
      ['Georgia', true, '#ffcc00', '#ff6600', 0.4, 0.6]
    );
    assert(Math.abs(other.h - 10) < 1e-9 && other.textBounds, 'the lettering is measured again, height kept');
    assert.deepEqual([box.fill, box.outline2?.color, box.strokeWidth], ['#ffcc00', '#ffffff', 0.6]);
    assert.equal(pic.gradient, undefined, 'pictures keep their look');
    await page.locator('#toast').waitFor();
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(() => Studio.project.items.find(i => i.id === 'box')!.fill), '#2255ee');

    // Only pictures: no styles section.
    await page.evaluate(() => Studio.select(['pic']));
    assert.equal(await page.locator('#styles-sec').count(), 0);
    await page.evaluate(() => Studio.flush());
    await app.close();

    // Kept after a restart, and deleted.
    ({ app, page } = await launch());
    await page.evaluate(() => Studio.select([Studio.project.items.find(i => i.kind === 'rect')!.id]));
    await page.locator('[data-right-tab="decal"]').click();
    assert.equal(await page.locator('#styles-sec .style-chip').count(), 1, 'kept');
    await page.locator('#styles-sec').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(run, 'styles.png') });
    await page.locator('[data-style-delete]').click();
    assert.equal(await page.locator('#styles-sec .style-chip').count(), 0);
    assert.deepEqual(await page.evaluate(() => settings.decalStyles), []);
    assert.deepEqual(errors, []);
    console.log('Styles passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
