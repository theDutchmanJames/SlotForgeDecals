const fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  { spawnSync }: typeof import('node:child_process') = require('node:child_process');
let failed = false;
// The .js files built from renderer/*.ts must match their source (npm run build makes them).
const built = spawnSync(process.execPath, [path.join(__dirname, 'build-ts.cts'), '--check'], {
  encoding: 'utf8'
});
if (built.status) {
  console.error(built.stderr || built.stdout);
  process.exit(1);
}
for (const dir of ['src', 'renderer', 'scripts', 'tests'])
  for (const name of fs.readdirSync(dir)) {
    if (!/\.(c?js)$/.test(name) || name === 'pdf-lib.cjs') continue;
    const file = path.join(dir, name),
      r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (r.status) {
      failed = true;
      console.error(file, r.stderr);
    }
  }
// The tests and scripts run straight from their .cts, so Node must be able to strip their types.
const { stripTypeScriptTypes }: typeof import('node:module') = require('node:module');
for (const dir of ['scripts', 'tests'])
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.cts')))
    try {
      stripTypeScriptTypes(fs.readFileSync(path.join(dir, name), 'utf8'));
    } catch (e) {
      failed = true;
      console.error(path.join(dir, name), (e as Error).message);
    }
if (failed) process.exit(1);
console.log('JavaScript syntax checks passed.');
// Type check: the window (which also writes the declarations the next two read), the workers, the
// desktop side, and the tests and scripts.
// TypeScript 7's package doesn't export its bin path, so it's found by file.
const tsc = path.join(__dirname, '../node_modules/typescript/bin/tsc');
for (const project of [
  'renderer/tsconfig.json',
  'renderer/tsconfig.worker.json',
  'src/tsconfig.json',
  'tsconfig.tools.json'
]) {
  const r = spawnSync(process.execPath, [tsc, '-p', project], { encoding: 'utf8' });
  if (r.status) {
    failed = true;
    console.error(r.stdout || r.stderr);
  }
}
if (failed) process.exit(1);
console.log('Type checks passed.');
