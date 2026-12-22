const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  sharp: typeof import('sharp') = require('sharp'),
  S: typeof import('../src/sqlite-store.cjs') = require('../src/sqlite-store.cjs'),
  D = require('../renderer/model');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'paged-libraries-' + Date.now())),
    workspace = path.join(run, 'workspace');
  await fs.mkdir(workspace, { recursive: true });
  const png =
    'data:image/png;base64,' +
    (
      await sharp({ create: { width: 40, height: 30, channels: 4, background: '#df2345' } })
        .png()
        .toBuffer()
    ).toString('base64');
  const art = D.item('image', { src: png, pixelsW: 40, pixelsH: 30, w: 20, h: 15 });
  S.execute(workspace, 'catalog-import', {
    decals: Array.from({ length: 155 }, (_, n) => ({
      id: 'seed-' + n,
      name: 'Sponsor ' + n,
      tags: n % 2 ? 'Red team' : 'Blue team',
      scale: 32,
      art
    })),
    fonts: []
  });
  for (let n = 0; n < 110; n++) {
    const project = D.project('Saved ' + n);
    project.items = [art];
    S.execute(workspace, 'saveSheet', { project });
  }
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: workspace,
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(run, 'exports')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const launch = () =>
    electron.launch({
      executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
      args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
      env
    });
  let app = await launch(),
    page = await app.firstWindow();
  const errors: string[] = [];
  const attach = async () => {
    page.on('pageerror', e => errors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.showInactive();
      win.setSize(1100, 800);
    });
    await page.waitForFunction(() => window.Studio?.ready && !document.body.inert);
  };
  const loaded = () =>
    page.waitForFunction(() => document.querySelector('#collection-items')?.dataset.loading === 'false');
  try {
    await attach();
    await page.locator('#workshop [data-ws="blank"]').click();
    await page.locator('#library-grid [data-lib]').first().waitFor();
    assert.equal(await page.evaluate(() => Studio.libraryCount), 155);
    assert.equal(await page.locator('#library-grid .library-card').count(), 48);
    assert.equal(await page.evaluate(() => assetsSnapshot().library.length), 0);
    assert((await page.evaluate(() => JSON.stringify(assetsSnapshot()).length)) < 10000);
    // The panel scrolls: near the end it loads the next 48.
    assert.match(await page.locator('#sidebar-page').innerText(), /^48 of 155/);
    await page.locator('#library-grid').evaluate(g => {
      g.scrollTop = g.scrollHeight;
      g.dispatchEvent(new Event('scroll'));
    });
    await page.waitForFunction(() => document.querySelectorAll('#library-grid .library-card').length === 96);
    assert.match(await page.locator('#sidebar-page').innerText(), /^96 of 155/);
    // The Decal Library page shows 48 decals at a time; Show more adds the next ones.
    const shelfCards = (n: number) =>
      page.waitForFunction(
        n =>
          document.querySelector('#shelf-body')?.dataset.loading === 'false' &&
          document.querySelectorAll('#shelf .sh-card').length === n,
        n
      );
    await page.locator('nav [data-action="library"]').click();
    await page.locator('#shelf-sort').selectOption('name');
    await shelfCards(48);
    await page.locator('#shelf-select').click();
    await page.locator('#shelf .sh-card .sh-pv').first().click();
    const first = await page.locator('#shelf .sh-meta b').first().textContent();
    await page.locator('#shelf-more').click();
    await shelfCards(96);
    assert.equal(await page.locator('#shelf .sh-meta b').nth(48).textContent(), 'Sponsor 48');
    await page.locator('#shelf .sh-card .sh-pv').nth(48).click();
    assert.equal(await page.locator('#shelf-picked').textContent(), '2 selected');
    await page.locator('[data-shelf-act="export-picked"]').click();
    await loaded();
    assert.match((await page.locator('#collection-confirm').textContent())!, /2 Decals/);
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    const pack = JSON.parse(
      await fs.readFile(path.join(run, 'exports', 'My decal collection.sfdecal'), 'utf8')
    );
    assert.deepEqual(pack.decals.map((d: { name: any }) => d.name).sort(), [first, 'Sponsor 48'].sort());
    assert(pack.decals.every((d: { art: { src: string } }) => d.art.src === png));
    await page.locator('[data-shelf-act="clear"]').click();
    await page.locator('#shelf-search').fill('Sponsor 1');
    await page.locator('#shelf-search').fill('Sponsor 154');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#shelf .sh-card').length === 1 &&
        document.querySelector('#shelf .sh-meta b')?.textContent === 'Sponsor 154'
    );
    await page.locator('#shelf .sh-card').hover();
    await page.locator('#shelf .sh-card [data-shelf-add]').click();
    await page.waitForFunction(() => Studio.project.items.length === 1 && !Shelf.isOpen());
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), png);
    // The Workshop shows 48 sheets at a time; Show more adds the next ones.
    const cards = (n: number) =>
      page.waitForFunction(
        n =>
          document.querySelector('#ws-grid')?.dataset.loading === 'false' &&
          document.querySelectorAll('.ws-card').length === n,
        n
      );
    await page.locator('nav [data-action="projects"]').click();
    await cards(48);
    await page.locator('#ws-more').click();
    await cards(96);
    await page.locator('#ws-more').click();
    await cards(111);
    assert(await page.locator('#ws-more').isHidden());
    await page.screenshot({ path: path.join(run, 'paged-sheets-dark.png') });
    await page.locator('nav [data-action="editor"]').click();
    await page.evaluate(() => setTheme('light'));
    await page.locator('nav [data-action="library"]').click();
    await shelfCards(48);
    await page.locator('[data-shelf-view="true"]').click();
    await page.screenshot({ path: path.join(run, 'paged-decals-light.png') });
    assert.equal(await page.locator('#shelf .sh-fig').count(), 48);
    await page.locator('nav [data-action="editor"]').click();
    await page.evaluate(() => Studio.flush());
    const cache = await page.evaluate(() => Library.cacheInfo);
    assert(cache.entries <= 64 && cache.bytes <= 8e6);
    // Conflicting embedded font names must not silently change existing text.
    await page.evaluate(async () => {
      const f = { family: 'sf-font-collision', data: 'data:font/ttf;base64,AAAA' },
        other = { ...f, data: 'data:font/ttf;base64,BBBB' };
      project.fonts = [f];
      const e = await Library.save(
        { id: DM.uid(), name: 'Collision', scale: 32, art: DM.item('text', { font: f.family }) },
        [other]
      );
      let message = '';
      try {
        await addFromLibrary(e.id);
      } catch (error) {
        message = (error as Error).message;
      }
      if (!message.includes('different font') || project.fonts[0].data !== f.data)
        throw Error('Font collision changed sheet');
      await Library.remove(e);
      project.fonts = [];
      await Studio.flush();
    });
    // Exercise the in-app restore path as well as startup recovery.
    await page.evaluate(() => desktop.completeBackup());
    const backup = path.join(run, 'exports', 'SlotForge-Decals-complete.sfdbbackup');
    await page.evaluate(async () => {
      await Library.remove((await Library.query({ limit: 1 })).entries[0]);
    });
    assert.equal(await page.evaluate(() => Studio.libraryCount), 154);
    await app.evaluate(({ dialog }, backup) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [backup] });
      dialog.showMessageBox = (async () => ({ response: 1 })) as unknown as typeof dialog.showMessageBox;
    }, backup);
    await page.evaluate(() => actions['complete-restore']());
    assert.equal(await page.evaluate(() => Studio.libraryCount), 155);
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), png);
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    assert.equal(await page.evaluate(() => Studio.libraryCount), 155);
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), png);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        checks:
          'bounded sidebar and dialog pages, SQL search and natural sorting, cross-page selections and exports, rapid searches, on-demand placement, both themes, compact layout, bounded thumbnail cache, lean autosave and restart',
        cache,
        errors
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
