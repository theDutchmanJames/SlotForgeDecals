const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  M: DMApi = require('../renderer/model.js'),
  W: typeof Warp = require('../renderer/warp.js');

const near = (a: number[], b: number[], d = 1e-6) => a.every((v, n) => Math.abs(v - b[n]) < d);
test('every warp can be undone point by point (the painter looks pixels up that way)', () => {
  const all: WarpSettings[] = [
    { type: 'bend', amount: 70 },
    { type: 'bend', amount: -35 },
    { type: 'bend', amount: 0 },
    { type: 'taper', amount: 50, edge: 'right' },
    { type: 'taper', amount: 80, edge: 'top' },
    { type: 'slant', amount: -40 },
    { type: 'wave', amount: 60, waves: 2.5 }
  ];
  for (const s of all) {
    const f = W.mapper(s, 80, 12),
      g = W.inverse(s, 80, 12);
    for (const p of [
      [0, 0],
      [80, 12],
      [40, 6],
      [13.3, 2.7],
      [71, 11.5]
    ] as [number, number][])
      assert(near(g(f(p)), p, 1e-6), `${s.type} ${s.amount}: ${p} → ${f(p)} → ${g(f(p))}`);
  }
});
test('the shapes: a bend arches, a taper narrows the chosen end, a slant leans', () => {
  const up = W.mapper({ type: 'bend', amount: 50 }, 100, 10);
  assert(up([50, 0])[1] < up([0, 0])[1], 'the middle is higher than the ends');
  const t = W.mapper({ type: 'taper', amount: 50, edge: 'right' }, 100, 20);
  assert(near(t([100, 0]), [100, 4.5]) && near(t([100, 20]), [100, 15.5]), 'right end 55% high');
  assert(near(t([0, 0]), [0, 0]));
  const s = W.mapper({ type: 'slant', amount: 50 }, 100, 10);
  assert(s([0, 0])[0] > 0 && near(s([0, 10]), [0, 10]), 'the top leans right');
  const m = W.mesh({ type: 'bend', amount: 100 }, 100, 10);
  assert(m.box.h > 30 && m.box.w < 80, 'a half circle: ' + JSON.stringify(m.box));
});
test('the painter fills the warped box from the decal without gaps', () => {
  const w = 40,
    h = 10,
    k = 4,
    s: WarpSettings = { type: 'bend', amount: 40 },
    src = { width: w * k, height: h * k, data: new Uint8ClampedArray(w * k * h * k * 4) };
  for (let n = 0; n < src.data.length; n += 4) src.data.set([200, 20, 30, 255], n);
  const m = W.mesh(s, w, h),
    out = { width: Math.ceil(m.box.w * k), height: Math.ceil(m.box.h * k) } as ImageData;
  (out as any).data = new Uint8ClampedArray(out.width * out.height * 4);
  W.paint(src as ImageData, out, s, w, h, m.box, k);
  // Down the middle column: transparent above the arc, solid red through it, nothing in between.
  const x = Math.floor(out.width / 2),
    alpha = [...Array(out.height).keys()].map(y => out.data[(y * out.width + x) * 4 + 3]);
  const first = alpha.findIndex(a => a > 128),
    last = alpha.findLastIndex(a => a > 128);
  assert(first >= 0 && last - first > h * k - 4);
  assert(
    alpha.slice(first + 1, last).every(a => a === 255),
    'solid'
  );
  assert.equal(out.data[(first + 2) * out.width * 4 + x * 4], 200, 'the colour is kept exactly');
});
test('a warped decal keeps its original in its place, and removing the warp gives it back', () => {
  const rect = M.item('rect', {
    x: 10,
    y: 20,
    w: 40,
    h: 6,
    rotation: 15,
    fill: '#ff0000',
    page: 1,
    cutMode: 'rect'
  });
  rect.carPositions = { side: { x: 5, y: 5 } };
  const picture = { src: 'data:image/png;base64,AAAA', pixelsW: 100, pixelsH: 50, w: 30, h: 15 };
  const warped = W.warped(rect, { type: 'bend', amount: 30 }, picture);
  assert.deepEqual(
    [warped.kind, warped.id, warped.rotation, warped.page, warped.cutMode],
    ['image', rect.id, 15, 1, 'rect']
  );
  assert.deepEqual([warped.x + warped.w / 2, warped.y + warped.h / 2], [30, 23]);
  assert.deepEqual(warped.carPositions, { side: { x: 10, y: 0.5 } });
  assert.deepEqual(
    [warped.warpSource!.x, warped.warpSource!.rotation, warped.warpSource!.carPositions],
    [0, 0, undefined]
  );
  // Warping a warped decal starts again from the original.
  const again = W.warped(warped, { type: 'slant', amount: 10 }, picture);
  assert.equal(again.warpSource!.kind, 'rect');
  const back = W.source({ ...again, x: again.x + 5 });
  assert.deepEqual([back.kind, back.w, back.h, back.x, back.y, back.rotation], ['rect', 40, 6, 15, 20, 15]);
  assert.deepEqual(back.carPositions, { side: { x: 5, y: 5 } });
  assert.throws(() => M.validateItem({ ...rect, warp: { type: 'bend', amount: 1 } }), /warped/);
  assert.throws(() => M.validateItem({ ...warped, warp: { type: 'bend', amount: 500 } }), /Warp amount/);
  assert.equal(M.validateItem({ ...warped, warp: { type: 'odd', amount: 5 } }).warp!.type, 'bend');
});
