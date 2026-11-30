// Builds the TypeScript files into the JavaScript files beside them, which is what runs:
// - renderer/*.ts → .js (loaded by index.html, the workers, the desktop side and the tests). Node's
//   type stripping replaces the types with spaces, so the .js keeps every line and column of the
//   .ts: error lines, coverage and debugging point at the source. erasableSyntaxOnly in the
//   tsconfig keeps every renderer .ts file strippable.
// - src/*.cts → .cjs (the desktop side, run by Electron and the tests). Typed CommonJS needs
//   `import x = require(...)` and `export =`, which stripping can't do, so these go through
//   TypeScript's compiler, tsc (TypeScript 7 has no compiler API to call from code). It writes into
//   a temporary folder, and only the src/*.cjs files are copied back: compiling src/ also emits the
//   window files it uses (model.ts, sheet-files.ts), which the renderer job builds itself.
// TypeScript does the checking (npm run typecheck). The built files are listed in .gitignore.
//   node scripts/build-ts.cts          build what changed
//   node scripts/build-ts.cts --check  fail if a built file is missing or out of date
const fs: typeof import('node:fs') = require('node:fs'),
  os: typeof import('node:os') = require('node:os'),
  path: typeof import('node:path') = require('node:path'),
  { spawnSync }: typeof import('node:child_process') = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  check = process.argv.includes('--check');
const strip = (text: string): string => {
  // stripTypeScriptTypes is still marked experimental in Node 24; its warning isn't news here.
  const emit = process.emitWarning as (...args: unknown[]) => void;
  process.emitWarning = ((w: unknown, ...rest: unknown[]) =>
    String(w).includes('stripTypeScriptTypes')
      ? undefined
      : emit.call(process, w, ...rest)) as typeof process.emitWarning;
  try {
    return (require('node:module') as typeof import('node:module')).stripTypeScriptTypes(text, {
      mode: 'strip'
    });
  } finally {
    process.emitWarning = emit;
  }
};
// The desktop side, compiled once by tsc: { 'main.cts': text of main.cjs, … }.
function compileDesktop() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'decals-src-'));
  try {
    const r = spawnSync(
      process.execPath,
      [
        path.join(root, 'node_modules/typescript/bin/tsc'),
        '-p',
        path.join(root, 'src/tsconfig.json'),
        '--noEmit',
        'false',
        '--outDir',
        out,
        '--rootDir',
        root
      ],
      { cwd: root, encoding: 'utf8' }
    );
    // Type errors are for npm run typecheck to report; tsc still writes the files. A file it could
    // not write at all (a syntax error) is missing below.
    const built: Record<string, string> = {};
    for (const name of fs
      .readdirSync(path.join(root, 'src'))
      .filter(n => n.endsWith('.cts') && !n.endsWith('.d.cts'))) {
      const file = path.join(out, 'src', name.replace(/\.cts$/, '.cjs'));
      if (!fs.existsSync(file))
        throw Error(`tsc wrote no ${name.replace(/\.cts$/, '.cjs')}:\n${r.stdout || r.stderr}`);
      built[name] = fs.readFileSync(file, 'utf8');
    }
    return built;
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}
let desktop = null;
const jobs = [
  {
    dir: 'renderer',
    wanted: (n: string) => n.endsWith('.ts') && !n.endsWith('.d.ts') && !n.endsWith('.types.ts'),
    target: (n: string) => n.replace(/\.ts$/, '.js'),
    build: (text: string, _name: string) => strip(text)
  },
  {
    dir: 'src',
    wanted: (n: string) => n.endsWith('.cts') && !n.endsWith('.d.cts'),
    target: (n: string) => n.replace(/\.cts$/, '.cjs'),
    build: (_text: string, name: string) => (desktop ??= compileDesktop())[name]
  }
];
const stale = [];
for (const job of jobs)
  for (const name of fs.readdirSync(path.join(root, job.dir)).filter(job.wanted)) {
    const source = path.join(root, job.dir, name),
      target = path.join(root, job.dir, job.target(name)),
      built =
        job.build(fs.readFileSync(source, 'utf8'), name) +
        `// Built from ${name} by scripts/build-ts.cts: edit the TypeScript file, not this one.\n`;
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current === built) continue;
    if (check) stale.push(path.relative(root, target));
    else fs.writeFileSync(target, built);
  }
if (stale.length) {
  console.error(`Out of date: ${stale.join(', ')}. Run npm run build.`);
  process.exit(1);
}
