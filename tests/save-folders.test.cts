// Where the save windows start: the last folder for exports and for backups, kept for the next start.
const test: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs') = require('node:fs'),
  os: typeof import('node:os') = require('node:os'),
  path: typeof import('node:path') = require('node:path');
const { SaveFolders }: typeof import('../src/save-folders.cjs') = require('../src/save-folders.cjs');
function setUp(t: import('node:test').TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'decals-folders-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = (name: string) => {
    fs.mkdirSync(path.join(root, name));
    return path.join(root, name);
  };
  const defaults = { exports: path.join(root, 'Exports'), backups: path.join(root, 'Backups') },
    profile = dir('profile');
  return { profile, defaults, dir, open: () => new SaveFolders(profile, defaults) };
}
test('each kind starts in its usual folder, then in the one used last, also after a restart', async t => {
  const s = setUp(t),
    folders = s.open(),
    prints = s.dir('prints'),
    stick = s.dir('stick');
  assert.equal(await folders.start('exports'), s.defaults.exports);
  assert(fs.existsSync(s.defaults.exports), 'the usual folder is made when it is not there yet');
  await folders.used('exports', prints);
  assert.equal(await folders.start('exports'), prints);
  assert.equal(await folders.start('backups'), s.defaults.backups);
  await folders.used('backups', stick);
  assert.equal(await s.open().start('exports'), prints);
  assert.equal(await s.open().start('backups'), stick);
});
test('a folder that is gone or a damaged file falls back to the usual folder', async t => {
  const s = setUp(t),
    prints = s.dir('prints');
  await s.open().used('exports', prints);
  fs.rmdirSync(prints);
  assert.equal(await s.open().start('exports'), s.defaults.exports);
  fs.mkdirSync(prints);
  assert.equal(await s.open().start('exports'), prints, 'and is used again once it is back');
  for (const text of ['{', 'null', '[]', '{"exports":5}', '{"exports":"prints"}']) {
    fs.writeFileSync(path.join(s.profile, 'save-folders.json'), text);
    assert.equal(await s.open().start('exports'), s.defaults.exports, text);
  }
});
test('a data folder that cannot be written still remembers until the app closes', async t => {
  const s = setUp(t),
    prints = s.dir('prints'),
    folders = new SaveFolders(path.join(s.profile, 'missing'), s.defaults);
  await folders.used('exports', prints);
  assert.equal(await folders.start('exports'), prints);
});
