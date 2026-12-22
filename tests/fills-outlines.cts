// Desktop check for colour fades and second outlines: the Decal tab turns a shape's fill into a fade
// or a radial fade, sets its colours, direction and middle, and adds a second outline; the sheet,
// the white plate and the print file draw them; fading into nothing keeps the white plate solid.
// Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'fills-outlines-' + Date.now()));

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
        DM.item('rect', {
          id: 'panel',
          name: 'Panel',
          x: 20,
          y: 20,
          w: 60,
          h: 30,
          fill: '#d0101a',
          strokeWidth: 0
        }),
        DM.item('text', {
          id: 'num',
          name: 'Number',
          x: 100,
          y: 20,
          w: 30,
          h: 30,
          text: '7',
          fill: '#ffffff',
          stroke: '#111111',
          strokeWidth: 1
        })
      ];
      Studio.select(['panel']);
    });
    await page.locator('[data-right-tab="decal"]').click();
    const item = (id: string) => page.evaluate(id => Studio.project.items.find(i => i.id === id)!, id);

    // Fade: from the fill into a second colour, left to right by default.
    await page.locator('[data-fill-style="linear"]').click();
    let panel = await item('panel');
    assert.equal(panel.gradient!.type, 'linear');
    assert.equal(panel.gradient!.to, '#ffffff', 'a dark fill fades into white');
    await page.locator('#fade-to').evaluate((el: HTMLInputElement) => {
      el.value = '#1030c0';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#fade-angle').fill('90');
    await page.locator('#fade-angle').dispatchEvent('change');
    panel = await item('panel');
    assert.deepEqual([panel.gradient!.to, panel.gradient!.angle], ['#1030c0', 90]);
    assert(
      await page.evaluate(() => !!document.querySelector('#paper linearGradient[id$="-fill"] stop')),
      'the sheet draws the fade'
    );
    // Top and bottom of the panel show the two colours (angle 90 runs top to bottom).
    const colourAt = (x: number, y: number) =>
      page.evaluate(
        async ([x, y]) => {
          const img = new Image();
          img.src = Art.url(Art.sheet(Studio.project, 0));
          await img.decode();
          const c = document.createElement('canvas');
          c.width = 300;
          c.height = Math.round((300 * img.height) / img.width);
          const ctx = c.getContext('2d')!;
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const k = c.width / DM.size(Studio.project).w;
          return [...ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data];
        },
        [x, y]
      );
    const top = await colourAt(50, 21),
      bottom = await colourAt(50, 49);
    assert(top[0] > 180 && top[2] < 80, 'red at the top: ' + top);
    assert(bottom[2] > 150 && bottom[0] < 60, 'blue at the bottom: ' + bottom);

    // Radial, then fading into nothing: the colour plate fades, the white plate stays solid.
    await page.locator('[data-fill-style="radial"]').click();
    await page.locator('#fade-clear').check();
    panel = await item('panel');
    assert.deepEqual([panel.gradient!.type, panel.gradient!.toAlpha], ['radial', 0]);
    assert(await page.evaluate(() => !!document.querySelector('#paper radialGradient')));
    const plates = await page.evaluate(() => {
      Studio.project.items[0].ink = 'colour-white';
      const colour = Art.sheet(Studio.project, 0),
        white = Art.sheet(Studio.project, 0, false, true);
      return { colour, white };
    });
    assert.match(plates.colour, /stop-opacity="0"/);
    assert.doesNotMatch(plates.white, /stop-opacity="0"/, 'the white plate is solid');

    // Solid again.
    await page.locator('[data-fill-style="solid"]').click();
    assert.equal((await item('panel')).gradient, undefined);

    // Second outline on the number: drawn underneath, inside the decal's box.
    await page.evaluate(() => Studio.select(['num']));
    await page.locator('#outline2-width').fill('1.5');
    await page.locator('#outline2-width').dispatchEvent('change');
    await page.locator('#outline2-color').evaluate((el: HTMLInputElement) => {
      el.value = '#ff8800';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const num = await item('num');
    assert.deepEqual(num.outline2, { width: 1.5, color: '#ff8800' });
    const texts = await page.evaluate(() =>
      [...document.querySelectorAll('#paper .sheet-item[data-id="num"] text')].map(t => [
        t.getAttribute('stroke'),
        t.getAttribute('fill')
      ])
    );
    assert.deepEqual(texts, [
      ['#ff8800', 'none'],
      ['#111111', '#ffffff']
    ]);
    // Resizing with the handle-free Width field scales both outlines.
    await page.locator('[data-decal-tab="size"]').click();
    await page.locator('#prop-w').fill('60');
    await page.locator('#prop-w').dispatchEvent('change');
    const big = await item('num');
    assert(
      Math.abs(big.outline2!.width - 3) < 0.01 && Math.abs(big.strokeWidth - 2) < 0.01,
      'outlines scale'
    );
    // Recolour sees the second outline's colour.
    assert(
      await page.evaluate(() => ColourKit.coloursIn(Studio.project.items).includes('#ff8800')),
      'recolour lists it'
    );
    await page.screenshot({ path: path.join(run, 'fills-outlines.png') });
    await page.evaluate(() => Studio.select(['panel']));
    await page.locator('[data-decal-tab="look"]').click();
    await page.locator('[data-fill-style="linear"]').click();
    await page.locator('#fade-mid').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(run, 'fade.png') });
    assert.deepEqual(errors, []);
    console.log('Fills and outlines passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
