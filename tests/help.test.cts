const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  H: typeof Help = require('../renderer/help.js');

test('every article is complete, has its own id, and leads only to articles that exist', () => {
  const ids = H.TOPICS.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length, 'no id twice');
  assert(ids.length >= 50, ids.length + ' articles');
  for (const t of H.TOPICS) {
    assert(t.title && t.note && t.body && t.words, t.id);
    for (const r of t.related || []) assert(H.has(r), `${t.id} → ${r}`);
    assert(!/<(p|li)>\s*<\/(p|li)>/.test(t.body), t.id + ' has no empty paragraphs');
  }
  for (const [, , id] of H.FIRST_STEPS) assert(H.has(id), 'first step ' + id);
  assert(H.has('first-sheet'));
});
test('every Open button goes to something the app can open', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.ts'), 'utf8'),
    block = app.slice(
      app.indexOf('const actions = {'),
      app.indexOf('\n};', app.indexOf('const actions = {'))
    ),
    actions = new Set([...block.matchAll(/^ {2}'?([\w-]+)'?:/gm)].map(m => m[1]));
  const prefixes: Record<string, string[]> = {
    make: ['text', 'number', 'shape'],
    layout: ['align', 'repeat', 'pages', 'pack'],
    print: ['check', 'proof', 'print', 'cut', 'share'],
    sp: ['settings', 'fonts'],
    tab: ['decal', 'layout', 'sheet']
  };
  for (const t of H.TOPICS.filter(t => t.tool)) {
    const [kind, arg] = t.tool!.split(':');
    if (arg !== undefined) assert(prefixes[kind]?.includes(arg), `${t.id}: ${t.tool}`);
    else assert(actions.has(kind), `${t.id}: ${t.tool} is not an action`);
    assert(t.toolLabel, t.id + ' names its button');
  }
});
test('search finds by title first, by any word in the text, and ignores accents and case', () => {
  assert.equal(H.search('Warp')[0].id, 'warp');
  assert(H.search('white ink').some(t => t.id === 'white-ink'));
  assert(H.search('SILHOUETTE cricut').some(t => t.id === 'cutter'));
  assert.equal(H.search('  ').length, 0);
  assert.deepEqual(
    H.search('colour fade')
      .map(t => t.id)
      .slice(0, 1),
    ['fades']
  );
});
