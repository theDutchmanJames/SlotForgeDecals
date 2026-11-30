// Builds the TypeScript files into the JavaScript files beside them, which is what runs:
// - renderer/*.ts → .js (loaded by index.html, the workers, the desktop side and the tests). Node's
//   type stripping replaces the types with spaces, so the .js keeps every line and column of the
//   .ts: error lines, coverage and debugging point at the source. erasableSyntaxOnly in the
//   tsconfig keeps every renderer .ts file strippable.
// - src/*.cts → .cjs (the desktop side, run by Electron and the tests). Typed CommonJS needs
//   `import x = require(...)` and `export =`, which stripping can't do, so these go through
//   TypeScript's single-file compiler (ts.transpileModule): same code, but not the same line numbers.
// TypeScript does the checking (npm run typecheck). The built files are listed in .gitignore.
//   node scripts/build-ts.cjs          build what changed
//   node scripts/build-ts.cjs --check  fail if a built file is missing or out of date
const fs = require('node:fs'),
  path = require('node:path');
const strip = text => {
  // stripTypeScriptTypes is still marked experimental in Node 24; its warning isn't news here.
  const emit = process.emitWarning;
  process.emitWarning = (w, ...rest) =>
    String(w).includes('stripTypeScriptTypes') ? undefined : emit.call(process, w, ...rest);
  try {
    return require('node:module').stripTypeScriptTypes(text, { mode: 'strip' });
  } finally {
    process.emitWarning = emit;
  }
};
const compile = (text, fileName) => {
  const ts = require('typescript');
  const out = ts.transpileModule(text, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: {
      // NodeNext: a .cts file is CommonJS, but a real import() (mupdf is an ES module) must stay an
      // import(). Plain CommonJS output would turn it into a require(), which can't load mupdf.
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2023,
      verbatimModuleSyntax: true
    }
  });
  if (out.diagnostics?.length)
    throw Error(
      fileName +
        ': ' +
        out.diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')).join('; ')
    );
  return out.outputText;
};
const root = path.resolve(__dirname, '..'),
  check = process.argv.includes('--check'),
  jobs = [
    {
      dir: 'renderer',
      wanted: n => n.endsWith('.ts') && !n.endsWith('.d.ts') && !n.endsWith('.types.ts'),
      target: n => n.replace(/\.ts$/, '.js'),
      build: text => strip(text)
    },
    {
      dir: 'src',
      wanted: n => n.endsWith('.cts') && !n.endsWith('.d.cts'),
      target: n => n.replace(/\.cts$/, '.cjs'),
      build: compile
    }
  ];
const stale = [];
for (const job of jobs)
  for (const name of fs.readdirSync(path.join(root, job.dir)).filter(job.wanted)) {
    const source = path.join(root, job.dir, name),
      target = path.join(root, job.dir, job.target(name)),
      built =
        job.build(fs.readFileSync(source, 'utf8'), name) +
        `// Built from ${name} by scripts/build-ts.cjs: edit the TypeScript file, not this one.\n`;
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current === built) continue;
    if (check) stale.push(path.relative(root, target));
    else fs.writeFileSync(target, built);
  }
if (stale.length) {
  console.error(`Out of date: ${stale.join(', ')}. Run npm run build.`);
  process.exit(1);
}
