const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  G: typeof Guides = require('../renderer/guides.js');

const page = { w: 210, h: 297, margin: 10 };
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

test('edges and centres snap to another decal, with a line along what lines up', () => {
  const r = G.snap(box(51.5, 120, 20, 10), [box(50, 40, 30, 10)], page, 2);
  assert.equal(r.dx, -1.5, 'left edges meet');
  assert.equal(r.dy, 0);
  assert.deepEqual(r.lines, [{ x1: 50, y1: 40, x2: 50, y2: 130 }]);
  const c = G.snap(box(56, 120, 20, 10), [box(50, 40, 30, 10)], page, 2);
  assert.equal(c.dx, -1, 'centres meet (65 to 66 beats nothing closer)');
});
test('the page middle and the margins are guides; nothing beyond the tolerance snaps', () => {
  assert.equal(G.snap(box(96, 200, 20, 10), [], page, 2).dx, -1, 'centred on the page');
  assert.equal(G.snap(box(11, 200, 20, 10), [], page, 2).dx, -1, 'on the left margin');
  assert.equal(G.snap(box(178.5, 200, 20, 10), [], page, 2).dx, 1.5, 'on the right margin');
  const none = G.snap(box(30, 200, 20, 10), [box(120, 20, 5, 5)], page, 2);
  assert.deepEqual([none.dx, none.dy, none.lines], [0, 0, []]);
});
test('equal gaps: beside a pair, or in the middle between two decals in the same row', () => {
  const row = [box(20, 50, 10, 10), box(40, 50, 10, 10)];
  const after = G.snap(box(61, 52, 10, 10), row, page, 2);
  assert.equal(after.dx, -1, 'the same 10 mm gap after the second');
  assert.equal(after.lines.filter(l => l.gap).length, 2, 'two gap marks');
  const between = G.snap(box(35, 150, 8, 10), [box(20, 145, 10, 10), box(50, 145, 10, 10)], page, 2);
  assert.equal(between.dx, 1, '6 mm either side');
  // Decals in another row do not count for gaps.
  assert.equal(G.snap(box(61, 150, 10, 10), row, page, 0.5).dx, 0);
});
test('the guide markup draws one screen pixel wide lines', () => {
  const svg = G.markup([{ x1: 1, y1: 2, x2: 1, y2: 9 }], 0.25);
  assert.match(svg, /id="smart-guides"[^>]*stroke-width="0.25"/);
  assert.match(svg, /<line x1="1" y1="2" x2="1" y2="9"\/>/);
});
