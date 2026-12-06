const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  MP: typeof MirrorParts = require('../renderer/mirror-parts.js');

// A w × h picture whose pixel (x, y) is coloured (x, y, 7, 255), so every pixel says where it came from.
function picture(w: number, h: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([x, y, 7, 255], (y * w + x) * 4);
  return data;
}
const at = (data: Uint8ClampedArray, w: number, x: number, y: number) => [
  ...data.slice((y * w + x) * 4, (y * w + x) * 4 + 4)
];

test('without parts the picture is simply mirrored left to right', () => {
  const w = 6,
    h = 3,
    out = MP.mirrorPixels(picture(w, h), w, h, []);
  assert.deepEqual(at(out, w, 0, 1), [5, 1, 7, 255]);
  assert.deepEqual(at(out, w, 5, 2), [0, 2, 7, 255]);
});

test('a kept rectangle is copied back unflipped where its mirrored copy landed', () => {
  const w = 10,
    h = 4,
    part = { shape: 'rect' as const, x: 1, y: 1, w: 3, h: 2 },
    out = MP.mirrorPixels(picture(w, h), w, h, [part]);
  // The part (x 1–3) now sits at x 6–8 and reads left to right as before.
  assert.deepEqual(at(out, w, 6, 1), [1, 1, 7, 255]);
  assert.deepEqual(at(out, w, 7, 1), [2, 1, 7, 255]);
  assert.deepEqual(at(out, w, 8, 2), [3, 2, 7, 255]);
  // Around it, and where the part was, the picture is mirrored.
  assert.deepEqual(at(out, w, 9, 1), [0, 1, 7, 255]);
  assert.deepEqual(at(out, w, 2, 1), [7, 1, 7, 255]);
  assert.deepEqual(at(out, w, 6, 0), [3, 0, 7, 255], 'the row above is outside the part');
  assert.deepEqual(MP.mirrored([part], w), [{ ...part, x: 6 }]);
});

test('an oval keeps only the pixels inside it; its corners are mirrored', () => {
  const w = 20,
    h = 10,
    part = { shape: 'ellipse' as const, x: 2, y: 0, w: 8, h: 10 },
    out = MP.mirrorPixels(picture(w, h), w, h, [part]);
  // The oval's centre stays readable at its new place (x 10–17).
  assert.deepEqual(at(out, w, 10 + 4, 5), [2 + 4, 5, 7, 255]);
  // Its box corner is outside the oval: mirrored like the rest.
  assert.deepEqual(at(out, w, 10, 0), [9, 0, 7, 255]);
  assert(MP.inside(part, 4, 5) && !MP.inside(part, 0, 0));
});

test('mirroring again with the parts at their new places gives back the original pixels', () => {
  const w = 37,
    h = 23,
    original = picture(w, h),
    parts = [
      { shape: 'ellipse' as const, x: 3, y: 2, w: 11, h: 15 },
      { shape: 'rect' as const, x: 20, y: 18, w: 9, h: 4 }
    ];
  const once = MP.mirrorPixels(original, w, h, parts),
    twice = MP.mirrorPixels(once, w, h, MP.mirrored(parts, w));
  assert.deepEqual(twice, original);
  assert.throws(() => MP.mirrorPixels(original, w + 1, h, parts), /does not match/);
});
