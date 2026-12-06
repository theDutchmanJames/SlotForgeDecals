const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  M: DMApi = require('../renderer/model.js'),
  S: typeof DecalStyles = require('../renderer/decal-styles.js');

const look = M.item('text', {
  text: 'GO',
  font: 'Georgia',
  italic: true,
  fill: '#ff0000',
  gradient: { type: 'radial', to: '#0000ff', toAlpha: 0, angle: 0, mid: 0.3 },
  stroke: '#000000',
  strokeWidth: 0.5,
  outline2: { width: 0.25, color: '#ffffff' },
  opacity: 0.8
});
test('a style keeps a look; only drawn shapes and text have one', () => {
  const s = S.capture(look, 'Hot', 'id-1')!;
  assert.deepEqual(s.text, { font: 'Georgia', bold: false, italic: true, spacing: 0 });
  assert.deepEqual([s.fill, s.gradient!.to, s.outline2!.width, s.opacity], ['#ff0000', '#0000ff', 0.25, 0.8]);
  assert.equal(S.capture(M.item('image', {}), 'x'), null);
  assert(!('text' in S.capture(M.item('rect', {}), 'Box')!));
});
test('applying a style: shapes take colours and outlines, text its typeface too, groups their parts', () => {
  const s = S.capture(look, 'Hot')!;
  const rect = M.item('rect', { fill: '#00ff00' });
  assert.deepEqual(S.apply(rect, s), []);
  assert.deepEqual([rect.fill, rect.gradient!.type, rect.outline2!.color], ['#ff0000', 'radial', '#ffffff']);
  const stripe = M.item('stripe', { fill: '#00ff00', fill2: '#123456' });
  S.apply(stripe, s);
  assert.equal(stripe.gradient, undefined, 'stripes take no fade or outlines');
  assert.equal(stripe.outline2, undefined);
  const text = M.item('text', { text: 'A', font: 'Arial' });
  assert.deepEqual(S.apply(text, s), [text], 'the lettering changed');
  assert.equal(text.font, 'Georgia');
  const group = M.group([M.item('rect', { x: 0, y: 0 }), M.item('image', { x: 20, y: 0 })]);
  assert.deepEqual(S.apply(group, s), []);
  assert.equal(group.children![0].fill, '#ff0000');
  assert.equal(S.apply(M.item('image', {}), s), null);
  // A solid style removes a fade.
  const solid = S.capture(M.item('rect', { fill: '#111111' }), 'Plain')!;
  S.apply(rect, solid);
  assert.equal(rect.gradient, undefined);
  assert.equal(rect.outline2, undefined);
});
test('saved styles are checked when read: damaged ones are left out, and at most 24 are kept', () => {
  const good = S.capture(look, 'Hot')!;
  const list = S.valid([
    good,
    { ...good, id: 'b', fill: 'red' },
    null,
    { id: 'c' },
    { ...good, id: 'd', strokeWidth: 99 }
  ]);
  assert.deepEqual(
    list.map(s => s.id),
    [good.id]
  );
  assert.deepEqual(S.valid('nope'), []);
  assert.equal(S.valid(Array.from({ length: 30 }, (_, n) => ({ ...good, id: 'x' + n }))).length, S.MAX);
});
