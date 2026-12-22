// Desktop check for splitting vector files on import and the foldable Layers tab: a logo with
// separate parts becomes a group that looks the same; one piece or shared shapes stay whole; the
// choice is remembered; parts fold open in the Layers tab, where they can be hidden, kept
// readable, deleted, or opened in Edit group. Uses an isolated workspace.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  run = tidy(path.join(root, 'test-output', 'split-layers-' + Date.now()));

// A logo as design programs save it: one layer group around a flag (with a gradient from <defs>),
// a roundel and its lettering, styled by a class.
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="30mm" viewBox="0 0 120 60">
<defs><linearGradient id="sky"><stop offset="0" stop-color="#0057b8"/><stop offset="1" stop-color="#7fb2ff"/></linearGradient></defs>
<style>.ink{fill:#ff6a00}</style>
<g id="Layer_1"><rect id="victory_flag" x="5" y="10" width="60" height="40" fill="url(#sky)"/>
<circle id="roundel" class="ink" cx="85" cy="30" r="25"/>
<text x="85" y="36" font-size="16" font-family="Arial" text-anchor="middle" fill="#0057b8">GULF</text></g></svg>`;
const ONE_PIECE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><path d="M0 0h40v20H0z" fill="#e5484d"/></svg>`;
const SHARED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><g><path id="star" d="M5 0l3 8h8l-6 5 2 7-7-4-7 4 2-7-6-5h8z"/></g><use href="#star" x="20"/></svg>`;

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
  const importSvg = async (name: string, svg: string) => {
    await page
      .locator('#art-file')
      .setInputFiles({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await page.locator('#place-import').waitFor();
  };
  try {
    await page.waitForFunction(() => window.Studio?.ready);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setSize(1500, 900);
      w.showInactive();
    });
    await page.waitForFunction(() => innerWidth >= 1400, null, { timeout: 10000 });
    await page.locator('#workshop [data-ws="blank"]').click();

    // A logo with parts: split by default, into its three parts.
    await importSvg('Gulf.svg', LOGO);
    assert.match((await page.locator('.bay-split').textContent())!, /Split into parts · 3 parts/);
    assert(await page.locator('#split-parts').isChecked());
    await page.screenshot({ path: path.join(run, 'import-split.png') });
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 1);
    const [logo] = await items();
    assert.equal(logo.kind, 'group');
    assert.equal(logo.name, 'Gulf');
    assert.deepEqual(
      logo.children.map((c: SheetItem) => c.name),
      ['victory flag', 'roundel', 'GULF']
    );
    assert(logo.children.every((c: SheetItem) => c.kind === 'svg'));
    assert(logo.children[0].svg.includes('sky'), 'the flag keeps its gradient');
    assert(!logo.children[0].svg.includes('<circle'), 'each part holds only itself');
    assert(logo.children[1].svg.includes('.ink'), 'the roundel keeps its style');
    // It looks like the whole file: both drawn at the same size and compared pixel by pixel.
    const difference = await page.evaluate(async svg => {
      // The file placed at 0, 0 and split there: the group then sits where its parts were.
      const clean = Art.sanitize(svg),
        whole = DM.item('svg', { svg: clean.svg, ratio: 2, x: 0, y: 0, w: 60, h: 30 }),
        g = SvgSplit.toGroup(whole)!;
      const draw = async (markup: string) => {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 600;
        c.height = 300;
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0, 600, 300);
        return x.getImageData(0, 0, 600, 300).data;
      };
      const frame = (body: string) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 60 30">${body}</svg>`;
      const a = await draw(frame(Art.element(whole, 'w', 'all')));
      const b = await draw(frame(Art.element(g, 'g', 'all')));
      let off = 0;
      for (let n = 0; n < a.length; n += 4)
        if (
          Math.abs(a[n] - b[n]) +
            Math.abs(a[n + 1] - b[n + 1]) +
            Math.abs(a[n + 2] - b[n + 2]) +
            Math.abs(a[n + 3] - b[n + 3]) >
          40
        )
          off++;
      return off / (a.length / 4);
    }, LOGO);
    assert(
      difference < 0.01,
      `the split logo looks like the whole file (${difference} of the pixels differ)`
    );

    // One piece, and pieces that share a shape, stay whole.
    await importSvg('Plate.svg', ONE_PIECE);
    assert.match(
      (await page.locator('.bay-split').textContent())!,
      /Kept as one decal: it is drawn as one piece/
    );
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 2);
    await importSvg('Stars.svg', SHARED);
    assert.match((await page.locator('.bay-split').textContent())!, /share shapes/);
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 3);
    assert.deepEqual(
      (await items()).map((i: SheetItem) => i.kind),
      ['group', 'svg', 'svg']
    );
    // Unticked, a logo stays whole, and the choice is remembered.
    await importSvg('Gulf whole.svg', LOGO);
    await page.locator('#split-parts').uncheck();
    await page.locator('#place-import').click();
    await page.waitForFunction(() => Studio.project.items.length === 4);
    assert.equal((await items())[3].kind, 'svg');
    assert.equal(await page.evaluate(() => settings.splitParts), false);
    await importSvg('Gulf again.svg', LOGO);
    assert(!(await page.locator('#split-parts').isChecked()));
    await page.locator('#split-parts').check();
    await page.locator('#cancel-import').click();

    // The Layers tab: the split logo folds open to show its parts, the top one first.
    await page.locator('[data-left-tab="layers"]').click();
    const fold = page.locator(`[data-layer-fold="${logo.id}"]`);
    assert.equal(await fold.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('[data-layer-fold]').count(), 1, 'only groups fold');
    await fold.click();
    assert.equal(await page.locator('.layer-part').count(), 3);
    assert.deepEqual(
      await page.locator('.layer-part .layer-name').evaluateAll(n => n.map(e => e.firstChild!.textContent)),
      ['GULF', 'roundel', 'victory flag']
    );
    await page.screenshot({ path: path.join(run, 'layers-open.png') });
    const byLogo = async () => (await items()).find((i: SheetItem) => i.id === logo.id);
    // Hide the flag: it is no longer drawn; one undo step.
    await page.locator(`[data-part-hide="${logo.id}:0"]`).click();
    assert.equal((await byLogo()).children[0].hidden, true);
    assert.equal(
      await page.locator(`#paper .sheet-item[data-id="${logo.id}"] rect[fill^="url"]`).count(),
      0,
      'the hidden flag is not drawn'
    );
    await page.keyboard.press('Control+z');
    assert.equal((await byLogo()).children[0].hidden, undefined);
    await page.locator(`[data-part-hide="${logo.id}:0"]`).click();
    // Keep the lettering readable when mirrored.
    await page.locator(`[data-part-readable="${logo.id}:2"]`).click();
    assert.equal((await byLogo()).children[2].keepReadable, true);
    assert.equal(
      await page.locator(`[data-part-readable="${logo.id}:2"]`).getAttribute('aria-pressed'),
      'true'
    );
    // Delete the roundel.
    await page.locator(`[data-part-delete="${logo.id}:1"]`).click();
    assert.deepEqual(
      (await byLogo()).children.map((c: SheetItem) => c.name),
      ['victory flag', 'GULF']
    );
    // The last part showing cannot be hidden.
    assert(await page.locator(`[data-part-hide="${logo.id}:1"]`).isDisabled());
    // Clicking a part opens Edit group with that part chosen.
    await page.locator(`[data-layer-part="${logo.id}:1"]`).click();
    await page.locator('#group-elements').waitFor();
    assert.equal(
      await page.locator('#group-elements button[data-group-item="1"]').getAttribute('aria-pressed'),
      'true'
    );
    await page.locator('#dialog [data-action="close"]').first().click();
    // A locked group's parts cannot be changed.
    await page.locator(`[data-layer-lock="${logo.id}"]`).click();
    assert(await page.locator(`[data-part-delete="${logo.id}:0"]`).isDisabled());
    // Ungrouping shows hidden parts again.
    await page.locator(`[data-layer-lock="${logo.id}"]`).click();
    await page.evaluate(id => Studio.select([id]), logo.id);
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="ungroup"]').click();
    await page.waitForFunction(() => Studio.project.items.length === 5);
    assert((await items()).every((i: SheetItem) => !i.hidden));
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        checks:
          'split on import (names, gradients, styles, looks the same), one piece and shared shapes stay whole, untick remembered, Layers fold, hide + undo, keep readable, delete, last part stays, Edit group on a part, locked, ungroup shows hidden'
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
