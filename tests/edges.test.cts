// How exact edges are: cut lines against the true distance from the artwork, traced pictures against
// the shapes they were drawn from, and Merge & Cut against Clipper2. These numbers are what the
// methods were chosen for (docs/ui-reference/exact-edges-2026-12); a change that loses them fails here.
const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  E = require('../renderer/edges.js'),
  C = require('../renderer/cutlines.js'),
  T = require('../renderer/trace-core.js'),
  P = require('../renderer/path-tools.js'),
  Clipper = require('../vendor/clipper2/clipper2.js'),
  M = require('../renderer/model.js');
type Distance = (x: number, y: number) => number;
const disc =
  (cx: number, cy: number, r: number): Distance =>
  (x, y) =>
    Math.hypot(x - cx, y - cy) - r;
const bar =
  (cx: number, cy: number, w: number, h: number, angle: number): Distance =>
  (x, y) => {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      u = Math.abs((x - cx) * c + (y - cy) * s) - w / 2,
      v = Math.abs((y - cy) * c - (x - cx) * s) - h / 2;
    return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v);
  };
/** How much of a pixel a shape covers, 0–1, as a drawing program would draw it. */
function covered(shape: Distance, x: number, y: number, n = 8) {
  const d = shape(x + 0.5, y + 0.5);
  if (d < -1) return 1;
  if (d > 1) return 0;
  let on = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) if (shape(x + (i + 0.5) / n, y + (j + 0.5) / n) <= 0) on++;
  return on / (n * n);
}

test('cut lines are within a few thousandths of a millimetre of the exact offset', () => {
  const k = 20,
    size = 30 * k;
  for (const [name, shape, mean, most] of [
    ['disc', disc(15 * k, 15 * k, 8 * k), 0.004, 0.012],
    ['slanted bar', bar(15 * k, 15 * k, 18 * k, 4 * k, 0.3), 0.02, 0.045]
  ] as [string, Distance, number, number][]) {
    const alpha = new Uint8Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) alpha[y * size + x] = Math.round(covered(shape, x, y) * 255);
    for (const offset of [0, 0.5, 1, 3]) {
      const lines = C.contourFromAlpha(alpha, size, size, k, 0, 0, offset);
      assert.equal(lines.length, 1);
      let sum = 0,
        count = 0,
        worst = 0;
      const line = lines[0];
      line.forEach((p: any, i: number) => {
        const q = line[(i + 1) % line.length];
        for (let t = 0; t < 1; t += 0.25) {
          const off = Math.abs(shape((p.x + (q.x - p.x) * t) * k, (p.y + (q.y - p.y) * t) * k) / k - offset);
          sum += off;
          count++;
          worst = Math.max(worst, off);
        }
      });
      assert.ok(sum / count < mean, `${name} +${offset}: ${(sum / count).toFixed(4)} mm off on average`);
      assert.ok(worst < most, `${name} +${offset}: ${worst.toFixed(4)} mm off at most`);
      assert.ok(line.length < 700, 'not a point per pixel: ' + line.length);
    }
  }
});
test('a glow around the artwork stays inside the cut line', () => {
  const size = 200,
    alpha = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 100, y - 100) - 40;
      alpha[y * size + x] = d < 0 ? 255 : d < 20 ? 60 : 0;
    }
  const [line] = C.contourFromAlpha(alpha, size, size, 10, 0, 0, 0.5, 0);
  const reach = Math.max(...line.map((p: any) => Math.hypot(p.x - 10, p.y - 10)));
  assert.ok(reach > 6.3 && reach < 6.6, 'glow to 6 mm, line at ' + reach);
});

/** A picture of coloured shapes, the later ones on top; optionally with JPEG-like noise. */
function picture(size: number, shapes: [Distance, number[]][], noise = 0) {
  const data = new Uint8ClampedArray(size * size * 4);
  let seed = 7;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (const [shape, colour] of shapes) {
        const c = covered(shape, x, y);
        r = r * (1 - c) + colour[0] * c;
        g = g * (1 - c) + colour[1] * c;
        b = b * (1 - c) + colour[2] * c;
        a = a * (1 - c) + c;
      }
      const jitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
      data.set(
        a ? [r / a + jitter(), g / a + jitter(), b / a + jitter(), a * 255] : [0, 0, 0, 0],
        (y * size + x) * 4
      );
    }
  return { width: size, height: size, data };
}
/** Points along every path of a trace, by colour. */
function outlines(svg: string) {
  return [...svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)].map(([, fill, d]) => {
    const points: [number, number][] = [];
    let at = [0, 0];
    for (const [, op, rest] of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
      const v = rest.trim().split(/\s+/).map(Number);
      const p = op === 'C' ? [at, [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]] : [at, at, v, v];
      if (op !== 'M')
        for (let t = 0; t < 1; t += 0.1) {
          const s = 1 - t,
            f = (k: number) =>
              s ** 3 * p[0][k] + 3 * s * s * t * p[1][k] + 3 * s * t * t * p[2][k] + t ** 3 * p[3][k];
          points.push([f(0), f(1)]);
        }
      at = v.slice(-2);
    }
    return { fill, points };
  });
}
const RED = [226, 30, 50],
  WHITE = [255, 255, 255],
  BLACK = [17, 17, 17];
const roundel: [Distance, number[]][] = [
  [disc(150, 150, 130), RED],
  [disc(150, 150, 105), WHITE],
  [bar(150, 150, 120, 40, 0.4), BLACK]
];

test('a traced roundel keeps its three colours, and its edges to a tenth of a pixel', () => {
  // Asked for more colours than there are: none are made up from the mixed pixels on the edges.
  const result = T.trace(picture(300, roundel), { colors: 8 });
  assert.equal(result.colors, 3);
  assert.deepEqual([...result.svg.matchAll(/fill="([^"]+)"/g)].map(m => m[1]).sort(), [
    'rgb(17,17,17)',
    'rgb(226,30,50)',
    'rgb(255,255,255)'
  ]);
  const shapes = outlines(result.svg);
  assert.equal(shapes.length, 3);
  const black = shapes
    .find(s => s.fill === 'rgb(17,17,17)')!
    .points.map(([x, y]) => Math.abs(roundel[2][0](x, y)));
  assert.ok(Math.max(...black) < 0.5, 'bar, corners included: ' + Math.max(...black).toFixed(3));
  assert.ok(black.reduce((a, b) => a + b) / black.length < 0.1, 'bar on average');
  const ring = shapes
    .find(s => s.fill === 'rgb(226,30,50)')!
    .points.map(([x, y]) => roundel[0][0](x, y))
    .filter(d => Math.abs(d) < 5);
  assert.ok(Math.max(...ring.map(Math.abs)) < 0.35, 'ring: ' + Math.max(...ring.map(Math.abs)).toFixed(3));
});
test('a noisy picture, as from a JPEG, gives the same few clean shapes', () => {
  const result = T.trace(picture(300, [[disc(150, 150, 400), WHITE], ...roundel], 5), { colors: 6 });
  assert.equal(result.colors, 3);
  assert.ok(result.paths <= 5, result.paths + ' shapes');
});
test('a blurred edge does not get a line of another colour along it', () => {
  // Red on white with black elsewhere: a blurred red edge on nothing passes dark reds on its way.
  const sharp = picture(200, [
      [bar(60, 60, 80, 50, 0), RED],
      [bar(140, 150, 60, 40, 0), BLACK]
    ]),
    data = new Uint8ClampedArray(sharp.data);
  for (let pass = 0; pass < 3; pass++) {
    const from = data.slice();
    for (let y = 1; y < 199; y++)
      for (let x = 1; x < 199; x++) {
        const sum = [0, 0, 0, 0];
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            const p = ((y + v) * 200 + x + u) * 4,
              a = from[p + 3];
            for (let c = 0; c < 3; c++) sum[c] += from[p + c] * a;
            sum[3] += a;
          }
        const p = (y * 200 + x) * 4;
        for (let c = 0; c < 3; c++) data[p + c] = sum[3] ? sum[c] / sum[3] : 0;
        data[p + 3] = sum[3] / 9;
      }
  }
  assert.equal(T.trace({ width: 200, height: 200, data }, { colors: 6 }).paths, 2);
});
test('white taken away leaves no pale rim', () => {
  const result = T.trace(
    picture(200, [
      [disc(100, 100, 400), WHITE],
      [disc(100, 100, 60), RED]
    ]),
    {
      colors: 4,
      removeWhite: true
    }
  );
  assert.equal(result.colors, 1);
  const off = outlines(result.svg)[0].points.map(([x, y]) => Math.abs(disc(100, 100, 60)(x, y)));
  assert.ok(Math.max(...off) < 0.4, 'edge where it was: ' + Math.max(...off).toFixed(3));
});

test('corners stay sharp and round shapes stay round', () => {
  const alpha = new Float32Array(100 * 100);
  const square = bar(50, 50, 60, 40, 0);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) alpha[y * 100 + x] = covered(square, x, y);
  const outline = E.curves(E.contour(alpha, 100, 100, 0.5)[0]);
  assert.equal(outline.segments.length, 4, 'four sides');
  assert.ok(
    outline.segments.every((s: any) => s.length === 1),
    'straight'
  );
  for (const [x, y] of outline.segments.map((s: any) => s[0]))
    assert.ok(
      Math.abs(Math.abs(x - 50) - 30) < 0.05 && Math.abs(Math.abs(y - 50) - 20) < 0.05,
      `corner ${x}, ${y}`
    );
});
test('merging shapes that share edges and corners always gives the right area', () => {
  // Squares on a grid, side by side and corner to corner: exactly what trips curve booleans.
  const at = (x: number, y: number, w: number, h: number, more = {}) =>
    M.item('rect', { id: `${x},${y}`, x, y, w, h, ...more });
  const area = (item: any) => {
    // As it is filled (even-odd): the pieces may run in opposite directions.
    const rings = P.contours(item).map((c: any) => c.nodes.map((n: any) => ({ x: n.p[0], y: n.p[1] })));
    return Clipper.booleanOpD(Clipper.ClipType.Union, rings, null, Clipper.FillRule.EvenOdd, 4).reduce(
      (sum: number, r: any) => sum + Clipper.areaD(r),
      0
    );
  };
  const near = (a: number, b: number, what: string) =>
    assert.ok(Math.abs(a - b) < 0.05, `${what}: ${a} for ${b}`);
  near(area(P.combine([at(0, 0, 10, 10), at(10, 0, 10, 10)], 'unite')), 200, 'side by side');
  near(area(P.combine([at(0, 0, 10, 10), at(0, 0, 10, 10), at(5, 0, 10, 10)], 'unite')), 150, 'on top');
  near(area(P.combine([at(0, 0, 20, 10), at(5, 0, 5, 10)], 'subtract')), 150, 'cut through');
  near(area(P.combine([at(0, 0, 10, 10), at(5, 5, 10, 10)], 'exclude')), 150, 'overlap left out');
  assert.throws(() => P.combine([at(0, 0, 10, 10), at(10, 0, 10, 10)], 'intersect'), /no shape/);
});
