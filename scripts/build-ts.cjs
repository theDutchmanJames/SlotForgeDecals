// Builds each renderer/*.ts into the .js file beside it, which is what index.html, the workers, the
// desktop side and the tests load. Node's type stripping replaces the types with spaces, so the .js
// keeps every line and column of the .ts: error lines, coverage and debugging point at the source.
// TypeScript does the checking (npm run typecheck); erasableSyntaxOnly there keeps every .ts file
// strippable. The built files are listed in .gitignore.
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
const root = path.resolve(__dirname, '..'),
  dir = path.join(root, 'renderer'),
  check = process.argv.includes('--check');
const stale = [];
for (const name of fs
  .readdirSync(dir)
  .filter(n => n.endsWith('.ts') && !n.endsWith('.d.ts') && !n.endsWith('.types.ts'))) {
  const source = path.join(dir, name),
    target = source.replace(/\.ts$/, '.js'),
    built =
      strip(fs.readFileSync(source, 'utf8')) +
      `// Built from ${name} by scripts/build-ts.cjs: edit the .ts file, not this one.\n`;
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  if (current === built) continue;
  if (check) stale.push(path.relative(root, target));
  else fs.writeFileSync(target, built);
}
if (stale.length) {
  console.error(`Out of date: ${stale.join(', ')}. Run npm run build.`);
  process.exit(1);
}
