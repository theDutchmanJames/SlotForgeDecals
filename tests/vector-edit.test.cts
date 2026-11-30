const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  D = require('../renderer/model');
const original =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="white"/><circle cx="5" cy="5" r="2"/></svg>';
test('retained vector originals survive project, group and decal sharing', () => {
  const item = D.item('svg', { svg: original, vectorSource: { svg: original }, w: 25, h: 20 });
  const p = D.validateProject({ ...D.project(), items: [D.group([item, D.item('rect')])] });
  assert.equal(p.items[0].children[0].vectorSource.svg, original);
  const pack = D.readPack(D.pack([{ id: 'one', name: 'Edited', scale: 32, art: p.items[0] }]));
  assert.equal(pack.decals[0].art.children[0].vectorSource.svg, original);
});
test('invalid or oversized retained vector originals are rejected', () => {
  for (const vectorSource of [{ svg: 3 }, { svg: '' }, { svg: 'x'.repeat(12000001) }])
    assert.throws(() => D.validateItem(D.item('svg', { svg: original, vectorSource })), /original vector/);
  assert.throws(() => D.validateItem(D.item('rect', { vectorSource: { svg: original } })), /original vector/);
});
