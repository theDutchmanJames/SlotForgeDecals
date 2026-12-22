// A test's own folder in test-output goes when the test ends, also when it failed.
//   const run = tidy(path.join(root, 'test-output', 'name-' + Date.now()));
// Two exceptions: SLOTFORGE_KEEP_TESTS=1 keeps the folder (to look at its screenshots), and on GitHub a
// failed test keeps it, because the release build uploads those screenshots. What Windows still holds
// at that moment stays: that is no test failure.
const fs: typeof import('node:fs') = require('node:fs'),
  { spawnSync }: typeof import('node:child_process') = require('node:child_process'),
  { _electron: electron }: typeof import('playwright') = require('playwright');
const folders: string[] = [],
  open = new Set<number>();
// A test that fails before its try block leaves the app open, and on Windows Playwright then stops only
// the shell around it. The app would keep running and hold its files, so remember its own process here.
const launch = electron.launch.bind(electron);
electron.launch = async options => {
  const app = await launch(options),
    pid = await app.evaluate(() => process.pid).catch(() => 0);
  if (pid) {
    open.add(pid);
    app.on('close', () => open.delete(pid));
  }
  return app;
};
function clear(code: number) {
  for (const pid of open)
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F']);
      else process.kill(pid, 'SIGKILL');
    } catch {}
  if (process.env.SLOTFORGE_KEEP_TESTS === '1' || (code && process.env.CI)) return;
  // Windows lets go of a stopped app's files a moment later, so try again for a few seconds.
  for (const dir of folders)
    for (let i = 0; i < 50 && fs.existsSync(dir); i++)
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      }
}
function tidy(dir: string): string {
  if (!folders.length) process.on('exit', clear);
  folders.push(dir);
  return dir;
}
const testExports = { tidy };
module.exports = testExports;
export type Exports = typeof testExports;
