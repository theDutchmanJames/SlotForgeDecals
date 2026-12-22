// Desktop check for warping: the Warp dialog bends a stripe along an arc (a picture kept with its
// original), the bend shows in the picture's pixels, Adjust warp reopens it with its settings,
// perspective narrows one end of a text decal, and Remove warp brings back the original in place.
// Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'warp-' + Date.now()));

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
          id: 'stripe',
          name: 'Stripe',
          x: 20,
          y: 40,
          w: 80,
          h: 6,
          fill: '#d0101a',
          rotation: 10
        }),
        DM.item('text', {
          id: 'logo',
          name: 'Logo',
          x: 30,
          y: 90,
          w: 60,
          h: 15,
          text: 'BONNET',
          fill: '#1144aa'
        })
      ];
      Studio.select(['stripe']);
    });
    await page.locator('[data-right-tab="decal"]').click();
    const item = (id: string) => page.evaluate(id => Studio.project.items.find(i => i.id === id)!, id);
    const centre = (i: SheetItem) => [i.x + i.w / 2, i.y + i.h / 2];

    // Bend (the default): the stripe arches up.
    await page.locator('#ctx-bar [data-action="warp"]').click();
    await page.locator('#warp-preview').waitFor();
    await page.waitForFunction(() =>
      /Warped size/.test(document.getElementById('warp-size')!.textContent || '')
    );
    await page.locator('#warp-amount-n').fill('60');
    await page.locator('#warp-amount-n').dispatchEvent('change');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(run, 'warp-dialog.png') });
    await page.locator('#warp-apply').click();
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    let s = await item('stripe');
    assert.equal(s.kind, 'svg', 'a vector decal stays vector');
    assert.deepEqual(s.warp, { type: 'bend', amount: 60 });
    assert.equal(s.warpSource!.kind, 'rect');
    assert.equal(s.rotation, 10, 'keeps its turn');
    assert(s.h > 15, 'an arc is taller than the stripe: ' + s.h);
    assert.deepEqual(
      centre(s).map(n => Math.round(n * 100) / 100),
      [60, 43],
      'same middle'
    );
    // The middle of the picture is red at the top; its ends are red lower down.
    const rows = await page.evaluate(
      async src => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const top = (x: number) => {
          const col = ctx.getImageData(x, 0, 1, c.height).data;
          for (let y = 0; y < c.height; y++) if (col[y * 4 + 3] > 128) return y / c.height;
          return 1;
        };
        // Seams: inside the band (columns across the middle), every pixel is solid red.
        let seams = 0;
        const bad: number[][] = [];
        for (let x = Math.round(c.width * 0.3); x < c.width * 0.7; x += 3) {
          const col = ctx.getImageData(x, 0, 1, c.height).data,
            solid = [...Array(c.height).keys()].filter(y => col[y * 4 + 3] > 128);
          for (let y = solid[0] + 2; y < solid[solid.length - 1] - 2; y++)
            if (col[y * 4 + 3] < 250 || Math.abs(col[y * 4] - 0xd0) > 6) {
              seams++;
              if (seams < 8)
                bad.push([x, y, solid[0], solid[solid.length - 1], ...col.slice(y * 4, y * 4 + 4)]);
            }
        }
        return [
          top(Math.round(c.width / 2)),
          top(Math.round(c.width * 0.05)),
          seams,
          JSON.stringify(bad),
          c.width,
          c.height
        ] as any[];
      },
      await page.evaluate(svg => Art.url(svg!.replace('<svg ', '<svg width="1500" ')), s.svg)
    );
    assert(rows[0] < 0.05 && rows[1] > 0.4, 'arched: ' + rows);
    assert.equal(rows[2], 0, 'no seams inside the band ' + rows.slice(3));

    // Adjust warp reopens with its settings; the original stays the one warped.
    await page.locator('#ctx-bar [data-action="warp"]').click();
    assert.equal(await page.locator('#warp-amount-n').inputValue(), '60');
    assert.equal(await page.locator('[data-warp-type="bend"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-warp-type="wave"]').click();
    await page.locator('#warp-apply').click();
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    s = await item('stripe');
    assert.deepEqual([s.warp!.type, s.warpSource!.kind, s.warpSource!.w], ['wave', 'rect', 80]);

    // Remove warp: the stripe again, where it was.
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="remove-warp"]').click();
    s = await item('stripe');
    assert.deepEqual([s.kind, s.w, s.h, s.rotation], ['rect', 80, 6, 10]);
    assert.deepEqual(
      centre(s).map(n => Math.round(n * 100) / 100),
      [60, 43]
    );
    await page.keyboard.press('Control+z');
    assert.equal((await item('stripe')).kind, 'svg', 'undo brings the warp back');

    // Perspective: the right end of the text narrower.
    await page.evaluate(() => Studio.select(['logo']));
    await page.locator('#ctx-bar [data-action="warp"]').click();
    await page.locator('[data-warp-type="taper"]').click();
    await page.locator('[data-warp-edge="right"]').click();
    await page.locator('#warp-apply').click();
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    const l = await item('logo');
    assert.deepEqual(l.warp, { type: 'taper', amount: 40, edge: 'right' });
    assert.equal(l.warpSource!.text, 'BONNET');
    await page.screenshot({ path: path.join(run, 'warped.png') });
    assert.equal(l.kind, 'svg');
    // A fade cannot be shapes: that one becomes a picture at 600 dpi.
    await page.evaluate(() => {
      const i = Studio.project.items.find(i => i.id === 'logo')!;
      delete i.warpSource;
      Object.assign(i, DM.item('rect', { id: 'logo', x: i.x, y: i.y, w: 40, h: 12, fill: '#d01020' }));
      i.gradient = { type: 'linear', to: '#0020d0', toAlpha: 1, angle: 0, mid: 0.5 };
      delete i.warp;
      Studio.project.items = Studio.project.items.map(x => (x.id === 'logo' ? DM.validateItem(i) : x));
      Studio.select(['logo']);
    });
    await page.locator('#ctx-bar [data-action="warp"]').click();
    await page.locator('#warp-apply').click();
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    const faded = await item('logo');
    assert.equal(faded.kind, 'image');
    assert(faded.pixelsW / faded.w > 23, 'about 600 dpi');
    // The white plate and the print file draw warped decals.
    assert.match(await page.evaluate(() => Art.sheet(Studio.project, 0)), /<image href="data:image\/png/);
    assert.deepEqual(errors, []);
    console.log('Warp passed.', run);
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
