const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  S: typeof import('../src/sqlite-store.cjs') = require('../src/sqlite-store.cjs'),
  D: DMApi = require('../renderer/model.js');
function fixture(t: import('node:test').TestContext) {
  fs.mkdirSync('test-output', { recursive: true });
  const root = fs.mkdtempSync(path.resolve('test-output/catalog-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  return { root, run: (method: string, args?: any) => S.execute(root, method, args) };
}
type Snapshot = {
  format: string;
  version: number;
  libraryMode?: string;
  project: ReturnType<DMApi['project']>;
  library: any[];
  libraryFonts: any[];
  settings: Record<string, unknown>;
};
const snapshot = (): Snapshot => ({
  format: 'slotforge-decals-workspace',
  version: 1,
  libraryMode: 'external',
  project: D.project('Current sheet'),
  library: [],
  libraryFonts: [],
  settings: { theme: 'dark' }
});
const decal = (n: number | string, art = D.item('rect')) => ({
  id: 'decal-' + n,
  name: 'Decal ' + n,
  tags: Number(n) % 2 ? 'Team red' : 'Team blue',
  scale: 32,
  art,
  added: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z'
});
test('upgrade splits v1 library, preserves originals and leaves a verified pre-upgrade backup', t => {
  const { root, run } = fixture(t),
    original = { ...snapshot(), library: [decal(1), decal(1)], libraryFonts: [] };
  delete original.libraryMode;
  const bytes = JSON.stringify(original);
  fs.writeFileSync(path.join(root, 'workspace.json'), bytes);
  const loaded = run('load');
  assert.equal(loaded.libraryCount, 2);
  assert.deepEqual(loaded.data.library, []);
  assert.equal(loaded.data.libraryMode, 'external');
  assert.equal(fs.readFileSync(path.join(root, 'workspace.json'), 'utf8'), bytes);
  const entries = run('catalog-query').entries;
  assert.equal(new Set(entries.map((e: { id: any }) => e.id)).size, 2);
  assert.deepEqual(
    entries.map((e: any) => run('catalog-read', e).decal.art.id).sort(),
    original.library.map(e => e.art.id).sort()
  );
  const backup = fs
    .readdirSync(path.join(root, 'Backups'))
    .find(n => n.startsWith('before-library-upgrade-'));
  assert(backup);
  const db = S.connection(path.join(root, 'Backups', backup));
  try {
    assert.equal(db.prepare('PRAGMA user_version').get()!.user_version, 1);
    S.verifyAll(db);
  } finally {
    db.close();
  }
  assert(run('verify'));
});
test('queries page metadata only, search tags literally, sort naturally and filter artwork', t => {
  const { run } = fixture(t);
  run('catalog-import', { decals: Array.from({ length: 140 }, (_, n) => decal(n)), fonts: [] });
  const a = run('catalog-query', { sort: 'name', limit: 48 }),
    b = run('catalog-query', { sort: 'name', limit: 48, offset: 48 });
  assert.equal(a.total, 140);
  assert.equal(a.entries[2].name, 'Decal 2');
  assert.equal(b.entries[0].name, 'Decal 48');
  assert.equal(new Set([...a.entries, ...b.entries].map(e => e.id)).size, 96);
  assert(
    a.entries.every((e: { art: any; fonts: any; thumbnail: any }) => !e.art && !e.fonts && !e.thumbnail)
  );
  assert.equal(run('catalog-query', { search: 'TEAM RED' }).total, 70);
  assert.equal(run('catalog-query', { search: '%' }).total, 0);
  assert.equal(run('catalog-query', { filter: 'image' }).total, 0);
  assert.throws(() => run('catalog-query', { limit: 61 }), /page/);
  assert.throws(() => run('catalog-query', { sort: 'DROP TABLE records' }), /order/);
});
test('autosave cannot overwrite the library, and updates/deletes require current record stamps', t => {
  const { run } = fixture(t),
    saved = run('catalog-save', { decal: decal(1), fonts: [] }),
    value = run('catalog-read', saved),
    data = snapshot();
  run('save', { data });
  data.project.name = 'Edited';
  run('save', { data });
  assert.equal(run('load').libraryCount, 1);
  assert.throws(() => run('save', { data: { ...data, library: [decal(2)] } }), /Autosave/);
  assert.equal(run('catalog-query').total, 1);
  const updated = run('catalog-save', {
    ...value,
    decal: { ...value.decal, name: 'New name' },
    expected: saved.stamp
  });
  assert.throws(() => run('catalog-read', saved), /changed/);
  assert.throws(() => run('catalog-delete', saved), /changed/);
  assert.throws(() => run('catalog-save', { ...value, expected: saved.stamp }), /changed/);
  run('catalog-delete', updated);
  assert.equal(run('load').libraryCount, 0);
});
test('failed imports are atomic and selected exports preserve artwork and required fonts', t => {
  const { run } = fixture(t),
    font = { family: 'sf-font-test', data: 'data:font/ttf;base64,AAAA' },
    art = D.item('text', { font: font.family, text: '27' });
  const a = run('catalog-save', { decal: decal(1, art), fonts: [font] });
  assert.throws(() => run('catalog-import', { decals: [decal(2), { art: null }], fonts: [] }));
  assert.equal(run('catalog-query').total, 1);
  const pack = JSON.parse(run('catalog-export', { kind: 'decals', entries: [a] }));
  assert.equal(pack.decals[0].art.text, '27');
  assert.deepEqual(pack.fonts, [font]);
  assert.equal(D.readPack(pack).decals.length, 1);
  const project = snapshot().project;
  project.pages = 2;
  project.items = [D.item('rect', { page: 0 }), D.item('ellipse', { page: 1 })];
  const sheets = JSON.parse(
    run('catalog-export', {
      kind: 'sheets',
      entries: [{ current: true, pagesSelected: [1] }],
      current: project
    })
  );
  assert.equal(sheets.project.pages, 1);
  assert.equal(sheets.project.items[0].kind, 'ellipse');
});
test('10,000 decals stay out of startup and autosave payloads, survive backup and enforce the limit', t => {
  const { root, run } = fixture(t);
  const src = 'data:image/png;base64,' + Buffer.alloc(1024, 42).toString('base64'),
    art = D.item('image', { src, pixelsW: 10, pixelsH: 10 });
  for (let n = 0; n < 20; n++)
    run('catalog-import', {
      decals: Array.from({ length: 500 }, (_, i) => decal(n * 500 + i, art)),
      fonts: []
    });
  const data = snapshot();
  run('save', { data });
  const loaded = run('load');
  assert.equal(loaded.libraryCount, 10000);
  assert(Buffer.byteLength(JSON.stringify(loaded)) < 10000);
  assert.equal(loaded.data.library.length, 0);
  const last = run('catalog-query', { sort: 'name', offset: 9984, limit: 48 });
  assert.equal(last.entries.length, 16);
  assert.equal(last.entries.at(-1).name, 'Decal 9999');
  assert.equal(run('catalog-read', last.entries[0]).decal.art.src, src);
  assert.throws(() => run('catalog-save', { decal: decal('overflow'), fonts: [] }), /10,000/);
  const first = run('catalog-read', run('catalog-query').entries[0]);
  run('catalog-save', { ...first, expected: first.entry.stamp });
  assert.equal(run('load').libraryCount, 10000);
  assert.throws(() => run('legacy-export', { data }), /Complete Backup/);
  const destination = path.join(root, 'all.sfdbbackup');
  run('backup', { destination });
  run('catalog-delete', run('catalog-query').entries[0]);
  assert.equal(run('load').libraryCount, 9999);
  run('restore', { source: destination });
  assert.equal(run('load').libraryCount, 10000);
  assert(run('verify'));
});

test('My cars: saved once, listed by name, renamed, limited, kept by backups and deleted', t => {
  const { root, run } = fixture(t),
    src = 'data:image/png;base64,' + Buffer.alloc(2048, 7).toString('base64'),
    car = (id: string, name: string) => ({
      id,
      name,
      length: 140,
      width: 62,
      height: 48,
      side: { src, width: 1000, height: 400, bounds: { x: 100, y: 0, w: 800, h: 400 } },
      top: null
    });
  assert.deepEqual(run('catalog-cars'), []);
  const saved = run('catalog-car-save', car('car-b', 'Porsche 917'));
  run('catalog-car-save', car('car-a', 'Ford GT40'));
  assert.deepEqual(
    run('catalog-cars').map((c: SavedCar) => c.name),
    ['Ford GT40', 'Porsche 917'],
    'sorted by name'
  );
  assert.equal(run('catalog-cars')[1].side.src, src);
  assert(saved.added && saved.updated);
  // Renaming keeps when it was first saved.
  const renamed = run('catalog-car-save', { ...saved, name: 'Gulf 917' });
  assert.equal(renamed.added, saved.added);
  assert.equal(run('catalog-cars').length, 2);
  // My cars stay out of the workspace that autosave sends.
  run('save', { data: snapshot() });
  assert(!JSON.stringify(run('load')).includes(src));
  assert.equal(run('stats').cars, 2);
  // Checked like everything else that is stored.
  assert.throws(() => run('catalog-car-save', { ...car('car-c', ''), name: ' ' }), /name/);
  assert.throws(() => run('catalog-car-save', { ...car('car-c', 'No photo'), side: null }), /photo/);
  assert.throws(
    () =>
      run('catalog-car-save', {
        ...car('car-c', 'Bad'),
        side: { src: 'data:text/html,x', width: 1, height: 1 }
      }),
    /Invalid car reference/
  );
  // A complete backup keeps My cars, and restoring brings a deleted car back.
  const destination = path.join(root, 'cars.sfdbbackup');
  run('backup', { destination });
  run('catalog-car-delete', { id: 'car-a' });
  assert.deepEqual(
    run('catalog-cars').map((c: SavedCar) => c.id),
    ['car-b']
  );
  assert.throws(() => run('catalog-car-delete', { id: 'car-a' }), /no longer/);
  run('restore', { source: destination });
  assert.equal(run('catalog-cars').length, 2);
  assert(run('verify'));
  // Up to 50 cars.
  for (let n = 0; n < 48; n++) run('catalog-car-save', car('more-' + n, 'Car ' + n));
  assert.throws(() => run('catalog-car-save', car('one-too-many', 'Car 51')), /up to 50 cars/);
  run('catalog-car-save', { ...renamed, name: 'Still fine' });
});

test('a failed v1 split rolls back and its complete backup restores with every original decal', t => {
  const { root, run } = fixture(t),
    font = { family: 'sf-font-kept', data: 'data:font/ttf;base64,AAAA' },
    original = {
      ...snapshot(),
      library: [decal(1, D.item('text', { font: font.family })), decal(2)],
      libraryFonts: [font]
    };
  delete original.libraryMode;
  fs.writeFileSync(path.join(root, 'workspace.json'), JSON.stringify(original));
  S.initialize(root);
  const put = S.put;
  let writes = 0;
  try {
    S.put = (db, scope, ...args) => {
      if (scope === 'decals' && ++writes === 2) throw Error('Injected catalog write failure');
      return put(db, scope, ...args);
    };
    assert.throws(() => run('load'), /Injected/);
  } finally {
    S.put = put;
  }
  const db = S.connection(path.join(root, S.FILE));
  try {
    assert.equal(db.prepare('PRAGMA user_version').get()!.user_version, 1);
    assert.equal(db.prepare("SELECT count(*) n FROM records WHERE scope='decals'").get()!.n, 0);
    assert.equal(S.workspaceRead(db).data.library.length, 2);
    S.verifyAll(db);
  } finally {
    db.close();
  }
  const oldBackup = path.join(
    root,
    'Backups',
    fs.readdirSync(path.join(root, 'Backups')).find(n => n.startsWith('before-library-upgrade-'))!
  );
  run('load');
  run('catalog-delete', run('catalog-query').entries[0]);
  assert.equal(run('load').libraryCount, 1);
  const restored = run('restore', { source: oldBackup });
  assert.equal(restored.libraryCount, 2);
  assert.deepEqual(restored.data.library, []);
  const pack = JSON.parse(run('legacy-export', { data: restored.data }));
  assert.deepEqual(pack.libraryFonts, [font]);
  assert.deepEqual(
    pack.library
      .map((d: { art: any }) => d.art)
      .sort((a: { id: string }, b: { id: any }) => a.id.localeCompare(b.id)),
    original.library.map(d => D.validateItem(d.art)).sort((a, b) => a.id.localeCompare(b.id))
  );
  assert(run('verify'));
});
test('legacy export includes unsaved edits and restore keeps recovery metadata and rejects stale writes', t => {
  process.env.SLOTFORGE_SNAPSHOT_MS = '0'; // a snapshot at every save
  t.after(() => delete process.env.SLOTFORGE_SNAPSHOT_MS);
  const { root, run } = fixture(t),
    data = snapshot();
  run('save', { data });
  run('catalog-save', { decal: decal(1), fonts: [] });
  data.project.name = 'Unsaved name';
  const backup = JSON.parse(run('legacy-export', { data }));
  assert.equal(backup.project.name, 'Unsaved name');
  assert.equal(backup.library.length, 1);
  assert(!backup.libraryMode);
  const stale = run('load').stamp;
  data.project.name = 'Newer';
  run('save', { data });
  assert.throws(() => run('legacy-restore', { data: backup, expected: stale }), /changed/);
  assert.equal(run('load').data.project.name, 'Newer');
  assert.equal(run('load').libraryCount, 1);
  const restored = run('legacy-restore', { data: backup, expected: run('load').stamp });
  assert.equal(restored.data.project.name, 'Unsaved name');
  assert.equal(restored.libraryCount, 1);
  assert(restored.data.libraryMode);
  run('save', { data: { ...restored.data, project: { ...restored.data.project, name: 'After restore' } } });
  const recovery = run('catalog-query', { scope: 'workspace' }).entries.find(
    (e: { name: string }) => e.name === 'Unsaved name'
  );
  assert.equal(recovery.pages, 1);
  assert.equal(recovery.count, 0);
  assert(recovery.updated);
  assert(fs.readdirSync(path.join(root, 'Backups')).some(n => n.startsWith('before-workspace-restore-')));
  assert(run('verify'));
});
test('selected decal exports reject font name collisions without changing originals', t => {
  const { run } = fixture(t),
    font = { family: 'sf-font-same', data: 'data:font/ttf;base64,AAAA' },
    other = { ...font, data: 'data:font/ttf;base64,BBBB' },
    art = D.item('text', { font: font.family });
  const a = run('catalog-save', { decal: decal(1, art), fonts: [font] }),
    b = run('catalog-save', { decal: decal(2, art), fonts: [other] });
  assert.throws(() => run('catalog-export', { kind: 'decals', entries: [a, b] }), /different fonts/);
  assert.deepEqual(run('catalog-read', a).fonts, [font]);
  assert.deepEqual(run('catalog-read', b).fonts, [other]);
});

test('legacy workspace recovery attaches the embedded fonts used by its sheet', t => {
  const { root, run } = fixture(t),
    font = { family: 'sf-font-recovery', data: 'data:font/ttf;base64,AAAA' },
    data = snapshot();
  data.libraryFonts = [font];
  data.project.items = [D.item('text', { font: font.family, text: 'Recover me' })];
  delete data.libraryMode;
  fs.mkdirSync(path.join(root, 'Backups'));
  fs.writeFileSync(path.join(root, 'Backups', 'workspace-1.json'), JSON.stringify(data));
  fs.writeFileSync(path.join(root, 'workspace.json'), JSON.stringify(snapshot()));
  run('load');
  const entry = run('catalog-query', { scope: 'workspace' }).entries[0];
  assert.deepEqual(run('read', { entry }).project.fonts, [font]);
  assert.equal(run('read', { entry }).project.items[0].text, 'Recover me');
});
test('deleting a sheet keeps it recoverable and lists it once among deleted sheets', t => {
  const { run } = fixture(t);
  run('load');
  const keep = D.project('Keep me'),
    gone = D.project('Delete me');
  run('saveSheet', { project: keep });
  run('saveSheet', { project: gone });
  run('saveSheet', { project: { ...gone, name: 'Delete me, saved twice' } });
  const live = run('catalog-query', { scope: 'projects' }).entries;
  assert.deepEqual(live.map((e: { name: any }) => e.name).sort(), ['Delete me, saved twice', 'Keep me']);
  const entry = live.find((e: { id: any }) => e.id === gone.id);
  assert.throws(() => run('deleteSheet', { id: gone.id, stamp: 'stale' }), /changed/);
  assert(run('deleteSheet', { id: gone.id, stamp: entry.stamp }));
  assert.deepEqual(
    run('catalog-query', { scope: 'projects' }).entries.map((e: { name: any }) => e.name),
    ['Keep me']
  );
  const deleted = run('catalog-query', { scope: 'deleted' }).entries;
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].name, 'Delete me, saved twice');
  assert.equal(run('read', { entry: deleted[0] }).project.name, 'Delete me, saved twice');
  // Its earlier version stays in its history.
  assert.equal(run('catalog-query', { scope: 'history', projectId: gone.id }).total, 2);
  assert.throws(() => run('deleteSheet', { id: gone.id }), /no longer saved/);
  // Saving the sheet again (opening a recovered copy uses a new id) takes it off the deleted list.
  run('saveSheet', { project: { ...gone, name: 'Back again' } });
  assert.equal(run('catalog-query', { scope: 'deleted' }).total, 0);
});
test('decal shelves: tags, favourites and recent use survive saves, and sheets using a decal are found', t => {
  const { run } = fixture(t);
  run('load');
  const list = [decal(1), decal(2), decal(3)];
  list[0].tags = 'Sponsors, Team Forge';
  list[1].tags = 'sponsors';
  list[2].tags = '';
  const saved = list.map(d => run('catalog-save', { decal: d, fonts: [] }));
  const shelves = run('catalog-shelves');
  assert.equal(shelves.total, 3);
  assert.equal(shelves.untagged, 1);
  assert.deepEqual(
    shelves.tags.map((t: { tag: any; count: any }) => [t.tag, t.count]),
    [
      ['Sponsors', 2],
      ['Team Forge', 1]
    ]
  );
  assert.equal(run('catalog-query', { filter: 'tag:SPONSORS' }).total, 2);
  assert.equal(run('catalog-query', { filter: 'tag:Team' }).total, 0, 'whole tags only');
  assert.equal(run('catalog-query', { filter: 'untagged' }).entries[0].id, 'decal-3');
  // Marking changes the index only: the stamp stays valid, and a later save keeps the marks.
  run('catalog-mark', { id: 'decal-2', favourite: true, used: true });
  assert.equal(run('catalog-query', { filter: 'favourite' }).entries[0].id, 'decal-2');
  const recent = run('catalog-query', { filter: 'recent', sort: 'used' }).entries[0];
  assert.equal(recent.id, 'decal-2');
  assert.equal(recent.stamp, saved[1].stamp);
  run('catalog-save', { decal: { ...list[1], name: 'Renamed' }, fonts: [], expected: recent.stamp });
  const renamed = run('catalog-query', { filter: 'favourite' }).entries[0];
  assert.equal(renamed.name, 'Renamed');
  assert(renamed.used);
  run('catalog-mark', { id: 'decal-2', favourite: false });
  assert.equal(run('catalog-shelves').favourites, 0);
  assert.throws(() => run('catalog-query', { filter: 'nonsense' }), /filter/);
  // Sheets holding a copy, also inside a group; only the latest version of each sheet counts.
  const a = D.project('Club racing'),
    b = D.project('Other sheet'),
    inner = { ...D.item('rect'), libraryId: 'decal-1' };
  a.items = [{ ...D.item('rect'), libraryId: 'decal-1' }];
  b.items = [D.group([inner])];
  run('saveSheet', { project: a });
  run('saveSheet', { project: { ...a, name: 'Club racing v2' } });
  run('saveSheet', { project: b });
  assert.deepEqual(
    run('catalog-used-on', { id: 'decal-1' })
      .map((e: { name: any }) => e.name)
      .sort(),
    ['Club racing v2', 'Other sheet']
  );
  assert.deepEqual(run('catalog-used-on', { id: 'decal-3' }), []);
});
test('decals imported together share one added time and list in name order, every time', t => {
  const { run } = fixture(t);
  run('catalog-import', {
    decals: ['Zulu stripe', 'Alpha roundel', 'Mike number', 'Bravo badge'].map((name, n) => ({
      ...decal(n),
      name
    })),
    fonts: []
  });
  const entries = run('catalog-query', { sort: 'added' }).entries;
  assert.equal(new Set(entries.map((e: { added: any }) => e.added)).size, 1, 'one import, one moment');
  assert.deepEqual(
    entries.map((e: { name: any }) => e.name),
    ['Alpha roundel', 'Bravo badge', 'Mike number', 'Zulu stripe']
  );
});
