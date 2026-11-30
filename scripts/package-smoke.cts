// Launch the actual packaged application; exercise import, physical PDF geometry and persistence.
const fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { spawnSync }: typeof import('node:child_process') = require('node:child_process');
const version = require('../package.json').version,
  root = path.resolve(__dirname, '..'),
  dist = path.join(root, 'dist', `v${version}`);
const candidates =
  process.platform === 'win32'
    ? ['win-unpacked/SlotForge Decals.exe']
    : process.platform === 'darwin'
      ? [
          'mac-arm64/SlotForge Decals.app/Contents/MacOS/SlotForge Decals',
          'mac/SlotForge Decals.app/Contents/MacOS/SlotForge Decals'
        ]
      : ['linux-unpacked/slotforge-decals', 'linux-arm64-unpacked/slotforge-decals'];
const executable =
  process.env.SLOTFORGE_TEST_EXE || candidates.map(p => path.join(dist, p)).find(p => fs.existsSync(p));
assert(executable, 'The native unpacked application must exist');
const env = { ...process.env, SLOTFORGE_TEST_EXE: executable };
for (const suite of [
  'sqlite-desktop',
  'paged-libraries',
  'vector-edit',
  'paths',
  'editor-controls',
  'sheet-sharing',
  'pdf-review-zoom',
  'slicing',
  'slice-regressions',
  'page-sizes',
  'dialog',
  'integration',
  'review-fixes',
  'ui'
]) {
  console.log(`Packaged ${process.platform}/${process.arch}: ${suite}`);
  const result = spawnSync(process.execPath, [`tests/${suite}.cts`], { cwd: root, stdio: 'inherit', env });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `Packaged ${suite} checks pass`);
}
