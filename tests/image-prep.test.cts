const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  P = require('../renderer/image-prep-core.js'),
  M = require('../renderer/model.js');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
function image(w: number, h: number, color: ArrayLike<number>) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let n = 0; n < w * h; n++) data.set(color, n * 4);
  return { width: w, height: h, data };
}
function set(im: { width: any; height?: any; data: any }, x: number, y: number, color: number[]) {
  im.data.set(color, (y * im.width + x) * 4);
}
function pixel(im: { width: any; height?: any; data: any }, x: number, y: number) {
  return [...im.data.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 4)];
}
test('background removal is edge-connected, preserves enclosed colour and soft alpha, and trims exact pixels', () => {
  const im = image(7, 7, [255, 255, 255, 255]);
  for (let y = 1; y < 6; y++) for (let x = 1; x < 6; x++) set(im, x, y, [0, 0, 0, 255]);
  for (let y = 2; y < 5; y++) for (let x = 2; x < 5; x++) set(im, x, y, [255, 255, 255, 255]);
  set(im, 1, 3, [0, 0, 0, 128]);
  const before = new Uint8ClampedArray(im.data),
    result = P.process(im, { removeBackground: true, trim: true, color: '#ffffff', tolerance: 0 });
  assert.deepEqual(result.settings.crop, { x: 1, y: 1, w: 5, h: 5 });
  assert.equal(result.removed, 24);
  assert.deepEqual(pixel(result, 2, 2), [255, 255, 255, 255]);
  assert.deepEqual(pixel(result, 0, 2), [0, 0, 0, 128]);
  assert.deepEqual(im.data, before);
});
test('chosen colour and tolerance act on cropped edges and never replace the preview background', () => {
  const im = image(6, 6, [0, 0, 0, 255]);
  for (let y = 1; y < 5; y++) for (let x = 1; x < 5; x++) set(im, x, y, [1, 1, 253, 255]);
  set(im, 3, 3, [255, 0, 0, 255]);
  const options = {
      crop: { x: 1, y: 1, w: 4, h: 4 },
      removeBackground: true,
      color: '#0000ff',
      tolerance: 1
    },
    out = P.process(im, options);
  assert.deepEqual(pixel(out, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(out, 2, 2), [255, 0, 0, 255]);
  const noRemoval = P.process(im, { ...options, removeBackground: false });
  assert.deepEqual(pixel(noRemoval, 0, 0), [1, 1, 253, 255]);
  const exact = P.process(im, { ...options, tolerance: 0 });
  assert.equal(exact.removed, 0);
});
test('invalid, empty and oversized preparations fail without changing the source', () => {
  const im = image(4, 4, [255, 255, 255, 255]);
  assert.throws(() => P.process(im, { removeBackground: true }), /No visible/);
  assert.throws(() => P.process(im, { crop: { x: 0, y: 0, w: 0, h: 4 } }), /whole pixels/);
  assert.throws(() => P.process(im, { crop: { x: 2, y: 0, w: 4, h: 4 } }), /inside/);
  assert.throws(() => P.process(im, { crop: { x: 0.5, y: 0, w: 2, h: 2 } }), /whole pixels/);
  assert.throws(() => P.process(im, { tolerance: 101 }), /Tolerance/);
  assert.throws(() => P.process({ width: 5000, height: 5000, data: [] }), /16 megapixels/);
  assert.deepEqual(pixel(im, 0, 0), [255, 255, 255, 255]);
});
test('crop placement and PPI stay fixed through rotations, mirrors and car positions', () => {
  const prev = { x: 0, y: 0, w: 200, h: 120 },
    next = { x: 50, y: 20, w: 100, h: 70 };
  const world = (
    i: { w: number; flipX: any; h: number; flipY: any; rotation: number; x: number; y: number },
    r: { x: any; y: any; w: any; h: any },
    x: number,
    y: number
  ) => {
    let dx = ((x - r.x) / r.w - 0.5) * i.w * (i.flipX ? -1 : 1),
      dy = ((y - r.y) / r.h - 0.5) * i.h * (i.flipY ? -1 : 1),
      a = (i.rotation * Math.PI) / 180;
    return {
      x: i.x + i.w / 2 + dx * Math.cos(a) - dy * Math.sin(a),
      y: i.y + i.h / 2 + dx * Math.sin(a) + dy * Math.cos(a)
    };
  };
  for (const flipX of [false, true])
    for (const flipY of [false, true]) {
      const i = M.item('image', {
          x: 20,
          y: 30,
          w: 40,
          h: 24,
          rotation: 37,
          flipX,
          flipY,
          pixelsW: 200,
          pixelsH: 120,
          carPositions: { side: { x: 30, y: 10 }, top: { x: 50, y: 20 } }
        }),
        out = { ...i, ...P.geometry(i, prev, next), pixelsW: 100, pixelsH: 70 };
      const a = world(i, prev, 60, 40),
        b = world(out, next, 60, 40);
      near(a.x, b.x);
      near(a.y, b.y);
      near(M.rasters(i)[0].ppi, M.rasters(out)[0].ppi);
      for (const view of ['side', 'top']) {
        const c = world({ ...i, ...i.carPositions[view] }, prev, 60, 40),
          d = world({ ...out, ...out.carPositions[view] }, next, 60, 40);
        near(c.x, d.x);
        near(c.y, d.y);
      }
    }
});
test('preparation metadata survives sharing and tracing, and restores at the current scale', () => {
  const src = 'data:image/png;base64,AAAA',
    i = M.item('image', { src, pixelsW: 200, pixelsH: 120, w: 40, h: 24, rotation: 30, flipX: true }),
    result = {
      width: 120,
      height: 80,
      settings: {
        crop: { x: 40, y: 20, w: 120, h: 80 },
        color: '#ffffff',
        tolerance: 12,
        removeBackground: true
      }
    };
  const out = M.validateItem(P.prepared(i, result, src)),
    pack = M.readPack(M.pack([{ name: 'Prepared', scale: 32, art: out }]));
  assert.deepEqual(pack.decals[0].art.imageEdits, out.imageEdits);
  const vector = {
    ...out,
    kind: 'svg',
    svg: '<svg/>',
    traceSource: { src: out.src, pixelsW: out.pixelsW, pixelsH: out.pixelsH }
  };
  delete vector.src;
  delete vector.pixelsW;
  delete vector.pixelsH;
  assert.ok(M.validateItem(vector).imageSource);
  out.w *= 2;
  out.h *= 2;
  const restored = P.restore(out);
  assert.equal(restored.w, 80);
  assert.equal(restored.h, 48);
  assert.equal(restored.imageSource, undefined);
  assert.equal(restored.pixelsW, 200);
  assert.throws(
    () => M.validateItem({ ...out, imageEdits: { ...out.imageEdits, crop: { x: 0, y: 0, w: 10, h: 10 } } }),
    /dimensions/
  );
});
test('a removed background leaves no rim: edge pixels get the colour of the artwork, partly see-through', () => {
  // A red disc on white, its edge mixed with the white as any drawing program does.
  const size = 60,
    im = image(size, size, [255, 255, 255, 255]),
    cover = (x: number, y: number) => Math.min(1, Math.max(0, 20.5 - Math.hypot(x + 0.5 - 30, y + 0.5 - 30)));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const c = cover(x, y);
      set(im, x, y, [255 - 29 * c, 255 - 225 * c, 255 - 205 * c, 255]);
    }
  const out = P.process(im, { removeBackground: true, tolerance: 12 });
  let worst = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(out, x, y);
      if (!a) continue;
      // Seen on blue decal-covered bodywork: how much lighter than it should be.
      const c = cover(x, y),
        shown = g * (a / 255) + 0 * (1 - a / 255),
        right = 30 * c;
      worst = Math.max(worst, shown - right);
      assert.ok(r > 215 && b < 70, `its own colour at ${x},${y}: ${[r, g, b, a]}`);
    }
  assert.ok(worst < 6, 'pale rim: ' + worst.toFixed(1));
  // A thin line of its own along the edge is not mistaken for a mix.
  const lined = image(20, 20, [255, 255, 255, 255]);
  for (let y = 4; y < 16; y++)
    for (let x = 4; x < 16; x++)
      set(lined, x, y, x < 6 || y < 6 || x > 13 || y > 13 ? [150, 150, 150, 255] : [0, 0, 0, 255]);
  assert.deepEqual(pixel(P.process(lined, { removeBackground: true }), 4, 10), [150, 150, 150, 255]);
});
