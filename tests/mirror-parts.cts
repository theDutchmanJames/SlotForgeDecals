// Desktop check for readable mirroring: the Keep readable switch (Mirror in place and Other side
// leave the decal unflipped) and Keep parts readable for a flat picture (marked parts stay as they
// are, the rest is mirrored). Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'mirror-parts-' + Date.now()));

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
  const page = await app.firstWindow(),
    errors: string[] = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  const items = () => page.evaluate(() => JSON.parse(JSON.stringify(Studio.project.items)));
  const byId = async (id: string) => (await items()).find((i: SheetItem) => i.id === id);
  // The colour of one pixel of a decal's picture.
  const pixel = (src: string, x: number, y: number) =>
    page.evaluate(
      async ([src, x, y]) => {
        const { ctx } = await MirrorParts.pixels(src as string);
        return [...ctx.getImageData(x as number, y as number, 1, 1).data.slice(0, 3)];
      },
      [src, x, y] as const
    );
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 900);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    await page.locator('#workshop [data-ws="blank"]').click();
    // A flat 200 × 100 picture: blue on the left, green on the right, and a badge (x 20–60,
    // y 30–70) that is yellow on its left half and black on its right half.
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 200;
      c.height = 100;
      const x = c.getContext('2d')!;
      x.fillStyle = '#0000ff';
      x.fillRect(0, 0, 100, 100);
      x.fillStyle = '#00ff00';
      x.fillRect(100, 0, 100, 100);
      x.fillStyle = '#ffff00';
      x.fillRect(20, 30, 20, 40);
      x.fillStyle = '#000000';
      x.fillRect(40, 30, 20, 40);
      Studio.project.items = [
        DM.item('image', {
          id: 'pic',
          name: 'Gulf',
          x: 30,
          y: 40,
          w: 60,
          h: 30,
          src: c.toDataURL('image/png'),
          pixelsW: 200,
          pixelsH: 100
        }),
        DM.item('rect', { id: 'logo', name: 'Logo', x: 30, y: 120, w: 30, h: 15 })
      ];
      Studio.select(['pic']);
    });

    // Keep parts readable: draw a rectangle over the badge in the picture.
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="keep-parts"]').click();
    await page.locator('#mp-stage').waitFor();
    await page.locator('[data-mp-shape="rect"]').click();
    const stage = (await page.locator('#mp-stage').boundingBox())!;
    const to = (x: number, y: number) => [
      stage.x + (x / 200) * stage.width,
      stage.y + (y / 100) * stage.height
    ];
    await page.mouse.move(...(to(20.3, 30.3) as [number, number]));
    await page.mouse.down();
    await page.mouse.move(...(to(40, 50) as [number, number]));
    await page.mouse.move(...(to(59.7, 69.7) as [number, number]));
    await page.mouse.up();
    assert.equal(await page.locator('.mp-chip').count(), 1);
    // A click is not a part.
    await page.mouse.click(...(to(150, 50) as [number, number]));
    assert.equal(await page.locator('.mp-chip').count(), 1);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(run, 'keep-parts.png') });
    await page.locator('#mp-save').click();
    const kept = (await byId('pic')).keepParts;
    assert.equal(kept.length, 1);
    assert.equal(kept[0].shape, 'rect');
    assert(
      Math.abs(kept[0].x - 20) <= 1 && Math.abs(kept[0].w - 40) <= 1 && Math.abs(kept[0].h - 40) <= 1,
      JSON.stringify(kept)
    );
    await page.locator('#ctx-menu [data-action="keep-parts"]').waitFor({ state: 'attached' });
    assert.match(
      (await page.locator('#ctx-menu [data-action="keep-parts"]').textContent())!,
      /Readable parts \(1\)/
    );

    // Other side: the copy is mirrored, but the badge still reads yellow then black.
    await page.locator('.ctx-bar [data-action="mirror-pair"]').click();
    await page.waitForFunction(() => Studio.project.items.length === 3);
    const copy = (await items()).find((i: SheetItem) => /\(mirrored\)/.test(i.name));
    assert.equal(copy.flipX, false, 'mirrored by its pixels');
    const left = 200 - kept[0].x - kept[0].w;
    assert.equal(copy.keepParts[0].x, left, 'the part moved with the mirror');
    assert.deepEqual(await pixel(copy.src, 10, 50), [0, 255, 0], 'green is on the left now');
    assert.deepEqual(await pixel(copy.src, 190, 10), [0, 0, 255], 'blue on the right');
    assert.deepEqual(await pixel(copy.src, left + 5, 50), [255, 255, 0], 'the badge starts yellow');
    assert.deepEqual(await pixel(copy.src, left + kept[0].w - 5, 50), [0, 0, 0], 'and ends black');
    assert.deepEqual(
      await pixel((await byId('pic')).src, 25, 50),
      [255, 255, 0],
      'the original is unchanged'
    );

    // Mirror in place twice gives back the very same picture.
    const before = (await byId('pic')).src;
    await page.evaluate(() => Studio.select(['pic']));
    await page.locator('[data-right-tab="layout"]').click();
    if ((await page.locator('[data-layout-open="align"]').getAttribute('aria-expanded')) !== 'true')
      await page.locator('[data-layout-open="align"]').click();
    await page.locator('[data-layout-operation="mirror-x"]').click();
    await page.waitForFunction(b => Studio.project.items.find(i => i.id === 'pic')!.src !== b, before);
    assert.deepEqual(await pixel((await byId('pic')).src, left + 5, 50), [255, 255, 0]);
    await page.keyboard.press('Control+z');
    assert.equal((await byId('pic')).src, before, 'one undo step');
    await page.keyboard.press('Control+y');
    await page.evaluate(() => Studio.select(['pic']));
    await page.locator('[data-layout-operation="mirror-x"]').click();
    await page.waitForFunction(
      k => Studio.project.items.find(i => i.id === 'pic')!.keepParts![0].x === k,
      kept[0].x
    );
    assert.deepEqual(await pixel((await byId('pic')).src, 25, 50), [255, 255, 0]);
    assert.deepEqual(await pixel((await byId('pic')).src, 55, 50), [0, 0, 0]);
    assert.deepEqual(await pixel((await byId('pic')).src, 10, 50), [0, 0, 255]);

    // Keep readable: Mirror in place leaves the decal as it is, Other side copies it unflipped.
    await page.evaluate(() => Studio.select(['logo']));
    await page.locator('[data-right-tab="decal"]').click();
    await page.locator('[data-decal-tab="print"]').click();
    await page.locator('#keep-readable').check();
    assert.equal((await byId('logo')).keepReadable, true);
    assert.equal(await page.locator('#ctx-bar [data-action="keep-parts"]').count(), 0, 'pictures only');
    await page.locator('[data-right-tab="layout"]').click();
    await page.locator('[data-layout-operation="mirror-x"]').click();
    await page.locator('.notice', { hasText: 'Nothing was flipped' }).first().waitFor();
    assert.equal((await byId('logo')).flipX, false);
    await page.locator('.ctx-bar [data-action="mirror-pair"]').click();
    await page.waitForFunction(() => Studio.project.items.length === 4);
    const logoCopy = (await items()).find((i: SheetItem) => i.name === 'Logo (mirrored)');
    assert.equal(logoCopy.flipX, false);
    assert.equal(logoCopy.keepReadable, true);
    // Switched off again, the decal mirrors as usual.
    await page.evaluate(() => Studio.select(['logo']));
    await page.locator('[data-right-tab="decal"]').click();
    await page.locator('[data-decal-tab="print"]').click();
    await page.locator('#keep-readable').uncheck();
    await page.locator('[data-right-tab="layout"]').click();
    await page.locator('[data-layout-operation="mirror-x"]').click();
    await page.waitForFunction(() => Studio.project.items.find(i => i.id === 'logo')!.flipX);

    // Removing the readable parts makes mirroring flip the whole picture again.
    await page.evaluate(() => Studio.select(['pic']));
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="keep-parts"]').click();
    await page.locator('#mp-remove').click();
    assert.equal((await byId('pic')).keepParts, undefined);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        checks:
          'keep parts readable (draw, save, Other side pixels, Mirror in place twice, undo), Keep readable switch (Mirror in place, Other side, off again), remove parts'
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
