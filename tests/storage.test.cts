const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  { Workspace }: typeof import('../src/storage.cjs') = require('../src/storage.cjs'),
  DM = require('../renderer/model.js');
test('serialized SQLite writes survive reload; originals remain migration recovery copies', async () => {
  const parent = path.resolve(__dirname, '../test-output');
  await fs.mkdir(parent, { recursive: true });
  const dir = await fs.mkdtemp(path.join(parent, 'storage-'));
  try {
    const data = {
      format: 'slotforge-decals-workspace',
      version: 1,
      project: DM.project('First'),
      library: []
    };
    await fs.mkdir(path.join(dir, 'Backups'));
    await fs.writeFile(path.join(dir, 'workspace.json'), '{broken');
    await fs.writeFile(path.join(dir, 'Backups/workspace-1.json'), JSON.stringify(data));
    const ws = new Workspace(dir),
      loaded = await ws.read();
    assert(loaded.recovered);
    assert.equal(loaded.data.project.name, 'First');
    await Promise.all([ws.save(data), ws.save({ ...data, project: { ...data.project, name: 'Second' } })]);
    assert.equal((await new Workspace(dir).read()).data.project.name, 'Second');
    assert.equal(await fs.readFile(path.join(dir, 'workspace.json'), 'utf8'), '{broken');
  } finally {
    await require('../src/sqlite-client.cjs').close(dir);
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
