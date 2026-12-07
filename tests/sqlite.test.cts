const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  D: DMApi = require('../renderer/model.js'),
  S: typeof import('../src/sqlite-store.cjs') = require('../src/sqlite-store.cjs');
function fixture(t: import('node:test').TestContext) {
  fs.mkdirSync('test-output', { recursive: true });
  const root = fs.mkdtempSync(path.resolve('test-output/sqlite-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const run = (method: string, args?: any) => S.execute(root, method, args);
  return { root, run };
}
function workspace(name = 'Sheet') {
  const project = D.project(name),
    png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  project.items = [
    D.item('image', { src: png, pixelsW: 1, pixelsH: 1 }),
    D.item('svg', {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'
    })
  ];
  project.fonts = [{ family: 'sf-font-test', data: 'data:font/ttf;base64,AAAA' }];
  return D.validateWorkspace({
    format: 'slotforge-decals-workspace',
    version: 1,
    project,
    library: [],
    libraryFonts: [],
    libraryMode: 'external',
    settings: { theme: 'light' }
  });
}
test('migration preserves workspace, every sheet and history, originals and shared artwork', t => {
  const { root, run } = fixture(t),
    w = workspace();
  fs.mkdirSync(path.join(root, 'Projects/History'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Backups'));
  const files = {
    'workspace.json': w,
    'Backups/workspace-1.json': { ...w, project: { ...w.project, name: 'Earlier' } },
    'Projects/a.sfsheet': { format: 'slotforge-decals-sheet', version: 1, project: w.project },
    'Projects/History/old.sfsheet': {
      format: 'slotforge-decals-sheet',
      version: 1,
      project: { ...w.project, name: 'Historic' }
    }
  };
  for (const [file, data] of Object.entries(files))
    fs.writeFileSync(path.join(root, file), JSON.stringify(data));
  fs.writeFileSync(path.join(root, 'Projects/bad.sfsheet'), '{bad');
  const opened = run('load');
  assert.deepEqual(opened.data, w);
  assert.equal(opened.warnings.length, 1);
  assert.equal(run('list').entries.length, 1);
  assert.equal(run('list').unreadable, 1);
  assert.equal(run('list', { scope: 'history' }).entries.length, 1);
  assert.equal(run('stats').assets, 3);
  for (const [file, data] of Object.entries(files))
    assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), JSON.stringify(data));
  assert.equal(fs.readFileSync(path.join(root, 'Projects/bad.sfsheet'), 'utf8'), '{bad');
  assert(run('verify'));
  run('save', { data: { ...w, project: { ...w.project, name: 'New' } } });
  assert.equal(fs.readFileSync(path.join(root, 'workspace.json'), 'utf8'), JSON.stringify(w));
  assert.equal(run('load').data.project.name, 'New');
});
test('corrupt SQLite never silently falls back to stale JSON', t => {
  const { root, run } = fixture(t),
    w = workspace();
  fs.writeFileSync(path.join(root, 'workspace.json'), JSON.stringify(w));
  run('load');
  fs.writeFileSync(path.join(root, S.FILE), 'broken');
  assert.throws(() => run('load'));
  assert.equal(fs.readFileSync(path.join(root, 'workspace.json'), 'utf8'), JSON.stringify(w));
});
test('failed migration publication leaves all legacy data unchanged and can be retried', t => {
  const { root, run } = fixture(t),
    w = workspace();
  fs.writeFileSync(path.join(root, 'workspace.json'), JSON.stringify(w));
  const link = fs.linkSync;
  fs.linkSync = () => {
    throw Error('Injected disk failure');
  };
  try {
    assert.throws(() => run('load'), /disk failure/);
  } finally {
    fs.linkSync = link;
  }
  assert(!fs.existsSync(path.join(root, S.FILE)));
  assert.equal(fs.readFileSync(path.join(root, 'workspace.json'), 'utf8'), JSON.stringify(w));
  assert.deepEqual(run('load').data, w);
});
test('workspace history, no-op saves and stale writer protection survive restart', t => {
  process.env.SLOTFORGE_SNAPSHOT_MS = '0'; // a snapshot at every save
  t.after(() => delete process.env.SLOTFORGE_SNAPSHOT_MS);
  const { run } = fixture(t),
    w = workspace();
  const initial = run('load');
  run('save', { data: w, expected: initial.stamp });
  const saved = run('load'),
    stat = run('stats');
  run('save', { data: w, expected: saved.stamp });
  assert.equal(run('load').stamp, saved.stamp);
  assert.deepEqual(run('stats'), stat);
  run('save', { data: { ...w, project: { ...w.project, name: 'Changed' } }, expected: saved.stamp });
  assert.throws(() => run('save', { data: w, expected: saved.stamp }), /another session/);
  const entry = run('list', { scope: 'workspace' }).entries[0];
  assert.equal(run('read', { entry }).project.name, 'Sheet');
  run('save', { data: { ...w, project: { ...w.project, name: 'Third' } } });
  assert.throws(() => run('read', { entry }), /changed/);
});
test('small placement edits reuse assets and unchanged item documents', t => {
  const { root, run } = fixture(t),
    w = workspace();
  run('save', { data: w });
  let db = S.connection(path.join(root, S.FILE));
  const before = db.prepare('SELECT count(*) n FROM documents').get()!.n as number;
  db.close();
  w.project.items[0].x += 1;
  run('save', { data: w });
  db = S.connection(path.join(root, S.FILE));
  assert.equal(db.prepare('SELECT count(*) n FROM assets').get()!.n, 3);
  assert.equal((db.prepare('SELECT count(*) n FROM documents').get()!.n as number) - before, 2);
  db.close();
});
test('dependent writes roll back together after a failure', t => {
  const { root, run } = fixture(t),
    w = workspace();
  run('saveSheet', { project: w.project });
  const db = S.connection(path.join(root, S.FILE)),
    before = db.prepare('SELECT count(*) n FROM records').get()!.n;
  try {
    assert.throws(
      () =>
        S.transaction(db, () => {
          const p = { ...w.project, name: 'Changed' };
          S.saveSheet(db, { project: p }, true);
        }),
      /Injected/
    );
    assert.equal(db.prepare('SELECT count(*) n FROM records').get()!.n, before);
  } finally {
    db.close();
  }
  assert.equal(run('read', { entry: run('list').entries[0] }).project.name, 'Sheet');
});
test('a named version keeps its name when a later save moves it into history', t => {
  const { run } = fixture(t),
    w = workspace();
  run('saveSheet', { project: w.project, versionName: '  Race   day ' });
  assert.equal(run('list').entries[0].versionName, 'Race day', 'trimmed and tidied');
  // The same sheet again keeps the name; naming it again renames that save.
  run('saveSheet', { project: w.project });
  assert.equal(run('list').entries[0].versionName, 'Race day');
  run('saveSheet', { project: w.project, versionName: 'Before the sponsor' });
  assert.equal(run('list').entries[0].versionName, 'Before the sponsor');
  assert.equal(run('list', { scope: 'history' }).entries.length, 0, 'renaming adds no history');
  // A changed sheet moves the named one into history, still named, and starts unnamed.
  run('saveSheet', { project: { ...w.project, name: 'Changed' } });
  assert.equal(run('list').entries[0].versionName, undefined);
  const history = run('list', { scope: 'history', projectId: w.project.id }).entries;
  assert.deepEqual(
    history.map((h: { versionName?: string }) => h.versionName),
    ['Before the sponsor']
  );
  assert.throws(() => run('saveSheet', { project: w.project, versionName: 42 }), /version name/);
});
test('batch imports are all-or-nothing and preserve independent sheet identities', t => {
  const { run } = fixture(t),
    w = workspace();
  run('saveSheet', { project: w.project });
  assert.throws(() => run('import', [w.project, { items: null }]));
  assert.equal(run('list').entries.length, 1);
  const entries = run('import', [w.project, w.project]);
  assert.equal(new Set(entries.map((e: { id: any }) => e.id)).size, 2);
  assert.equal(run('list').entries.length, 3);
});
test('complete backups restore every sheet, history, library and original with recovery copy', t => {
  const { root, run } = fixture(t),
    w = workspace();
  run('save', { data: w });
  run('saveSheet', { project: w.project });
  run('saveSheet', { project: { ...w.project, name: 'Saved revision' } });
  const destination = path.join(root, 'all.sfdbbackup');
  run('backup', { destination });
  const oldEntry = run('list').entries[0];
  run('import', [D.project('Extra')]);
  run('save', { data: { ...w, library: [], project: { ...w.project, name: 'Other' } } });
  const restored = run('restore', { source: destination });
  assert.deepEqual(restored.data, w);
  assert.equal(run('list').entries.length, 1);
  assert.equal(run('list', { scope: 'history' }).entries.length, 1);
  assert(fs.statSync(restored.recovery).size > 0);
  assert.throws(() => run('read', { entry: oldEntry }), /changed/);
  const db = S.connection(restored.recovery);
  try {
    assert.equal(S.workspaceRead(db).data.project.name, 'Other');
    S.verifyAll(db);
  } finally {
    db.close();
  }
  assert(run('verify'));
  const other = fixture(t);
  other.run('load');
  other.run('restore', { source: destination });
  assert.deepEqual(other.run('load').data, w);
  assert.equal(other.run('list').entries.length, 1);
});
test('damaged backup and failed output cannot replace current data', t => {
  const { root, run } = fixture(t),
    w = workspace();
  run('save', { data: w });
  const destination = path.join(root, 'all.sfdbbackup');
  run('backup', { destination });
  const db = S.connection(destination);
  db.exec("UPDATE assets SET value=x'00'");
  db.close();
  assert.throws(() => run('restore', { source: destination }), /damaged|integrity/);
  assert.deepEqual(run('load').data, w);
  assert.throws(() => run('backup', { destination: path.join(root, 'missing', 'out.sfdbbackup') }));
  assert.deepEqual(run('load').data, w);
});
test('restore recovers both a broken SQLite header and damaged artwork, retaining the damaged bytes', t => {
  for (const damage of ['header', 'asset']) {
    const { root, run } = fixture(t),
      w = workspace();
    run('save', { data: w });
    const destination = path.join(root, 'all.sfdbbackup');
    run('backup', { destination });
    const file = path.join(root, S.FILE);
    if (damage === 'header') fs.writeFileSync(file, 'broken database');
    else {
      const db = S.connection(file);
      db.exec("UPDATE assets SET value=x'00'");
      db.close();
    }
    const damaged = fs.readFileSync(file),
      result = run('restore', { source: destination });
    assert.deepEqual(fs.readFileSync(result.recovery), damaged);
    assert.deepEqual(run('load').data, w);
    assert(run('verify'));
  }
});
test('backups reject damaged reference indexes before publishing', t => {
  const { root, run } = fixture(t);
  run('save', { data: workspace() });
  const db = S.connection(path.join(root, S.FILE));
  db.exec('DELETE FROM asset_links');
  db.close();
  const destination = path.join(root, 'bad.sfdbbackup');
  assert.throws(() => run('backup', { destination }), /reference index/);
  assert(!fs.existsSync(destination));
});
test('garbage collection retains saved history and bounds rotating workspace snapshots', t => {
  // Every save takes a snapshot here; normally the newest one stays for ten minutes.
  process.env.SLOTFORGE_SNAPSHOT_MS = '0';
  t.after(() => delete process.env.SLOTFORGE_SNAPSHOT_MS);
  const { root, run } = fixture(t),
    w = workspace();
  run('save', { data: w });
  run('saveSheet', { project: w.project });
  const image = w.project.items[0].src;
  w.project.items = [];
  w.project.fonts = [];
  w.library = [];
  w.libraryFonts = [];
  run('saveSheet', { project: w.project });
  for (let n = 0; n < 20; n++) {
    w.project.name = 'Change ' + n;
    run('save', { data: w });
  }
  assert.equal(run('list', { scope: 'workspace' }).entries.length, 3);
  const history = run('list', { scope: 'history' }).entries;
  assert.equal(history.length, 1);
  assert.equal(run('read', { entry: history[0] }).project.items[0].src, image);
  assert.equal(run('stats').assets, 3);
  assert(run('verify'));
  const db = S.connection(path.join(root, S.FILE));
  assert((db.prepare('SELECT count(*) n FROM documents').get()!.n as number) < 15);
  db.close();
  const other = fixture(t),
    unused = workspace();
  other.run('save', { data: unused });
  for (let n = 0; n < 5; n++) {
    w.project.name = 'Blank ' + n;
    other.run('save', { data: w });
  }
  assert.equal(other.run('stats').assets, 0);
  assert(other.run('verify'));
});
test('migration preserves last-opened sheet ordering', t => {
  const { root, run } = fixture(t);
  fs.mkdirSync(path.join(root, 'Projects'));
  for (const name of ['a', 'b'])
    fs.writeFileSync(
      path.join(root, 'Projects', name + '.sfsheet'),
      JSON.stringify({ format: 'slotforge-decals-sheet', version: 1, project: workspace(name).project })
    );
  fs.writeFileSync(
    path.join(root, 'Projects/.recent.json'),
    JSON.stringify({ 'a.sfsheet': '2026-01-02T00:00:00.000Z', 'b.sfsheet': '2026-01-01T00:00:00.000Z' })
  );
  assert.equal(run('list').entries[0].file, 'a.sfsheet');
});
test('ordinary exports cannot overwrite retained sheets or the database', async t => {
  const { root, run } = fixture(t),
    { writeExport }: typeof import('../src/export-file.cjs') = require('../src/export-file.cjs');
  run('save', { data: workspace() });
  const file = path.join(root, S.FILE),
    before = fs.readFileSync(file);
  await assert.rejects(writeExport(root, file, 'sfsheet', 'bad'), /filename/);
  await assert.rejects(
    writeExport(root, path.join(root, 'Projects/old.sfsheet'), 'sfsheet', 'bad'),
    /live workspace/
  );
  assert.deepEqual(fs.readFileSync(file), before);
  const target = path.join(root, 'Exports/shared.sfsheet');
  await writeExport(root, target, 'sfsheet', 'first');
  await writeExport(root, target, 'sfsheet', 'second');
  assert.equal(fs.readFileSync(target, 'utf8'), 'second');
});
test('complete backup can recover a workspace whose legacy migration cannot start', t => {
  const source = fixture(t),
    w = workspace();
  source.run('save', { data: w });
  const destination = path.join(source.root, 'all.sfdbbackup');
  source.run('backup', { destination });
  const target = fixture(t),
    legacy = path.join(target.root, 'workspace.json');
  fs.writeFileSync(legacy, '{unreadable');
  assert.throws(() => target.run('load'), /could not be migrated/);
  assert(!fs.existsSync(path.join(target.root, S.FILE)));
  assert.throws(() => target.run('restore', { source: legacy }));
  assert(!fs.existsSync(path.join(target.root, S.FILE)));
  target.run('restore', { source: destination });
  assert.deepEqual(target.run('load').data, w);
  assert.equal(fs.readFileSync(legacy, 'utf8'), '{unreadable');
  assert(target.run('verify'));
});
