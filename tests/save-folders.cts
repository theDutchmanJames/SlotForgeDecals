// Desktop check of the save windows: PDF, SVG and cutter exports start in the folder used last, backups
// in their own, also after a restart. Cancelling or a failed save changes nothing. The windows
// themselves are answered by the test, so none opens.
const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'save-folders-' + Date.now())),
    workspace = path.join(run, 'workspace'),
    prints = path.join(run, 'prints'),
    cuts = path.join(run, 'cuts'),
    stick = path.join(run, 'stick');
  for (const dir of [prints, cuts, stick]) await fs.mkdir(dir, { recursive: true });
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    SLOTFORGE_WORKSPACE: workspace,
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile')
  };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.SLOTFORGE_EXPORT_DIR; // with it, the app asks nothing
  const start = async () => {
    const app = await electron.launch({
      executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
      args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
      env: env as Record<string, string>
    });
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow, dialog, shell }) => {
      BrowserWindow.getAllWindows()[0].showInactive();
      const g = global as any;
      g.asked = [];
      g.answer = null; // the file or folder the user picks; null cancels
      dialog.showSaveDialog = (async (_: unknown, o: { defaultPath: string }) => {
        g.asked.push(o.defaultPath);
        return { canceled: !g.answer, filePath: g.answer || '' };
      }) as any;
      dialog.showOpenDialog = (async (_: unknown, o: { defaultPath: string }) => {
        g.asked.push(o.defaultPath);
        return { canceled: !g.answer, filePaths: g.answer ? [g.answer] : [] };
      }) as any;
      shell.openPath = async () => ''; // no folder window on the screen
    });
    await page.waitForFunction(() => window.Studio?.ready);
    /** Runs one export with this answer and gives the place its window started in. */
    const ask = async (what: 'svg' | 'pdf' | 'cut' | 'backup', answer: string | null) => {
      await app.evaluate((_, answer) => {
        (global as any).answer = answer;
      }, answer);
      const error = await page.evaluate(async what => {
        try {
          if (what === 'svg')
            await desktop.exportFile('svg', 'logo', '<svg xmlns="http://www.w3.org/2000/svg"/>');
          if (what === 'pdf')
            await desktop.exportPDF({ html: '<p>Test</p>', name: 'sheet', pageSize: 'a4' } as any);
          if (what === 'cut')
            await desktop.exportCutPackage({ name: 'pack', files: [{ path: 'a.txt', data: 'x' }] } as any);
          if (what === 'backup') await desktop.completeBackup();
          return '';
        } catch (e) {
          return (e as Error).message;
        }
      }, what);
      return { from: await app.evaluate(() => (global as any).asked.pop() as string), error };
    };
    return { app, ask };
  };
  const exports = path.join(workspace, 'Exports'),
    backups = path.join(workspace, 'Backups');
  let { app, ask } = await start();
  try {
    // Cancelled: the next window still starts in Exports.
    assert.equal((await ask('pdf', null)).from, path.join(exports, 'sheet.pdf'));
    assert.deepEqual(await ask('pdf', path.join(prints, 'mine.pdf')), {
      from: path.join(exports, 'sheet.pdf'),
      error: ''
    });
    assert((await fs.readFile(path.join(prints, 'mine.pdf'))).subarray(0, 5).toString() === '%PDF-');
    // The next export of another kind starts there; a save that fails does not move it.
    const failed = await ask('svg', path.join(cuts, 'logo.txt'));
    assert.equal(failed.from, path.join(prints, 'logo.svg'));
    assert.match(failed.error, /\.svg filename/);
    assert.equal((await ask('svg', null)).from, path.join(prints, 'logo.svg'));
    // The cutter package picks a folder: the chosen one counts, not the new folder inside it.
    assert.equal((await ask('cut', cuts)).from, prints);
    assert.equal(await fs.readFile(path.join(cuts, 'pack', 'a.txt'), 'utf8'), 'x');
    assert.equal((await ask('svg', null)).from, path.join(cuts, 'logo.svg'));
    // Backups keep to themselves.
    const name = 'SlotForge-Decals-complete.sfdbbackup';
    assert.deepEqual(await ask('backup', path.join(stick, name)), {
      from: path.join(backups, name),
      error: ''
    });
    assert.equal((await ask('svg', null)).from, path.join(cuts, 'logo.svg'));
    await app.close();

    ({ app, ask } = await start());
    assert.equal((await ask('pdf', null)).from, path.join(cuts, 'sheet.pdf'), 'after a restart');
    assert.equal((await ask('backup', null)).from, path.join(stick, name));
    // The folder is gone, such as a stick that was taken out.
    await fs.rm(stick, { recursive: true });
    await fs.rm(cuts, { recursive: true });
    assert.equal((await ask('backup', null)).from, path.join(backups, name));
    assert.equal((await ask('pdf', null)).from, path.join(exports, 'sheet.pdf'));
    console.log(JSON.stringify({ result: 'passed' }));
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
