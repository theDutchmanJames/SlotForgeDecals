const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  sharp: typeof import('sharp') = require('sharp'),
  D = require('../renderer/model');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'sqlite-desktop-' + Date.now())),
    workspace = path.join(run, 'workspace');
  await fs.mkdir(path.join(workspace, 'Projects/History'), { recursive: true });
  await fs.mkdir(path.join(workspace, 'Backups'));
  const png =
    'data:image/png;base64,' +
    (
      await sharp({
        create: { width: 30, height: 20, channels: 4, background: { r: 220, g: 20, b: 50, alpha: 0.5 } }
      })
        .png()
        .toBuffer()
    ).toString('base64');
  const font =
    'data:font/ttf;base64,' +
    (
      await fs.readFile(
        process.env.TEST_FONT ||
          (process.platform === 'win32'
            ? 'C:/Windows/Fonts/arial.ttf'
            : process.platform === 'darwin'
              ? '/System/Library/Fonts/Supplemental/Arial.ttf'
              : '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
      )
    ).toString('base64');
  const p = D.project('Migrated artwork');
  p.pageSize = 'a5';
  p.fonts = [{ family: 'sf-font-migration', data: font, name: 'Migration font' }];
  p.items = [
    D.item('image', {
      src: png,
      pixelsW: 30,
      pixelsH: 20,
      rotation: 12,
      carPositions: { side: { x: 20, y: 10 } }
    }),
    D.item('text', { text: '27', font: 'sf-font-migration', x: 50 })
  ];
  const data = D.validateWorkspace({
      format: 'slotforge-decals-workspace',
      version: 2,
      project: p,
      library: Array.from({ length: 50 }, (_, n) => ({
        id: 'legacy-' + n,
        name: 'Decal ' + n,
        scale: 32,
        art: D.clone(p.items[0])
      })),
      libraryFonts: p.fonts,
      settings: { theme: 'dark' }
    }),
    original = JSON.stringify(data);
  await fs.writeFile(path.join(workspace, 'workspace.json'), original);
  await fs.writeFile(
    path.join(workspace, 'Backups/workspace-1.json'),
    JSON.stringify({ ...data, project: { ...p, name: 'Earlier workspace' } })
  );
  for (let n = 0; n < 50; n++)
    await fs.writeFile(
      path.join(workspace, 'Projects', n + '.sfsheet'),
      JSON.stringify({
        format: 'slotforge-decals-sheet',
        version: 2,
        project: { ...p, id: 'saved-' + n, name: 'Saved ' + n }
      })
    );
  await fs.writeFile(
    path.join(workspace, 'Projects/History/old.sfsheet'),
    JSON.stringify({
      format: 'slotforge-decals-sheet',
      version: 2,
      project: { ...p, id: 'saved-0', name: 'Earlier saved' }
    })
  );
  await fs.writeFile(path.join(workspace, 'Projects/damaged.sfsheet'), '{broken');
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
    page = await app.firstWindow(),
    errors: string[] = [];
  const attach = async () => {
    page.on('pageerror', e => errors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.showInactive();
      w.setSize(1400, 900);
    });
    await page.waitForFunction(() => window.Studio?.ready && !document.body.inert);
  };
  try {
    await attach();
    assert.equal(await page.evaluate(() => Studio.libraryCount), 50);
    assert.deepEqual(await page.evaluate(() => Studio.project), data.project);
    const sheets = await page.evaluate(() => desktop.listProjects());
    assert.equal(sheets.entries.length, 50);
    assert.equal(sheets.unreadable, 1);
    const stats = await page.evaluate(() => desktop.storageStats());
    assert.equal(stats.assets, 2);
    assert.equal(stats.history, 1);
    assert.equal(await fs.readFile(path.join(workspace, 'workspace.json'), 'utf8'), original);
    await page.locator('nav [data-action="projects"]').click();
    await page.locator('.ws-shot img[src]').first().waitFor();
    assert.equal(await page.locator('.ws-card').count(), 48);
    assert((await page.locator('.ws-shot img[src]').count()) < 20, 'Only nearby previews are loaded');
    await page.screenshot({ path: path.join(run, 'migrated-library.png') });
    await page.locator('nav [data-action="editor"]').click();
    await page.evaluate(() => {
      Studio.select([project.items[0].id]);
      mutate(() => (current()!.x += 4));
    });
    await page.locator('#undo').click();
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), png);
    await page.locator('#redo').click();
    await page.evaluate(() => Studio.flush());
    await page.locator('nav [data-action="settings"]').click();
    await page.waitForFunction(() =>
      document.querySelector('#storage-usage .ss-stat b')?.textContent.endsWith('MB')
    );
    await page.locator('#settings-page [data-alias="complete-backup"]').click();
    // The Backups card records the finished backup.
    await page.waitForFunction(() => settings.lastBackup && !document.querySelector('#dialog')!.open, null, {
      timeout: 120000
    });
    assert.match((await page.locator('#sp-backup-status').textContent())!, /Last backup today/);
    const backup = path.join(run, 'exports', 'SlotForge-Decals-complete.sfdbbackup');
    assert((await fs.stat(backup)).size > 0);
    const other = path.join(run, 'restored'),
      S: typeof import('../src/sqlite-store.cjs') = require('../src/sqlite-store.cjs');
    S.execute(other, 'load');
    S.execute(other, 'restore', { source: backup });
    assert.equal(S.execute(other, 'list').entries.length, 50);
    assert.equal(S.execute(other, 'load').libraryCount, 50);
    assert.equal(S.execute(other, 'load').data.project.items[0].src, png);
    assert.equal(S.execute(other, 'load').data.project.fonts[0].data, font);
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await attach();
    assert.equal(await page.evaluate(() => Studio.project.items[0].x), p.items[0].x + 4);
    assert.equal(await page.evaluate(() => Studio.libraryCount), 50);
    assert.deepEqual(errors, [] as string[]); // (typed, or errors would narrow to never[])
    assert.equal(await fs.readFile(path.join(workspace, 'workspace.json'), 'utf8'), original);
    assert.equal(await fs.readFile(path.join(workspace, 'Projects/damaged.sfsheet'), 'utf8'), '{broken');
    await app.close();
    const damaged = S.connection(path.join(workspace, S.FILE));
    damaged.exec("UPDATE assets SET value=x'00'");
    damaged.close();
    const damagedBytes = await fs.readFile(path.join(workspace, S.FILE));
    app = await launch();
    page = await app.firstWindow();
    page.on('pageerror', e => errors.push(e.message));
    await page.locator('#restore-complete-recovery').waitFor({ timeout: 15000 });
    await app.evaluate(({ dialog, BrowserWindow }, source) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source] });
      dialog.showMessageBox = (async () => ({ response: 1 })) as unknown as typeof dialog.showMessageBox;
      BrowserWindow.getAllWindows()[0].showInactive();
    }, backup);
    await page.locator('#restore-complete-recovery').click({ timeout: 15000 });
    try {
      await page.waitForFunction(() => window.Studio?.ready && !document.body.inert, {}, { timeout: 15000 });
    } catch (error) {
      console.error(await page.locator('body').innerText());
      throw error;
    }
    assert.equal(await page.evaluate(() => Studio.libraryCount), 50);
    assert.equal(await page.evaluate(() => Studio.project.items[0].src), png);
    const recovery = (await fs.readdir(path.join(workspace, 'Backups'))).find(n =>
      n.startsWith('damaged-database-')
    );
    assert(recovery);
    assert.deepEqual(await fs.readFile(path.join(workspace, 'Backups', recovery)), damagedBytes);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        run,
        checks:
          'real-image/font migration, 50 sheets and decals, history and unreadable-original retention, visible-only previews, undo/redo, complete backup/restore to another workspace, restart and damaged-database recovery through the startup UI',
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
