const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  M = require('../renderer/model.js');
test('A4 stays exact when orientation changes', () => {
  const p = M.project();
  assert.deepEqual(M.size(p), { w: 210, h: 297 });
  p.orientation = 'landscape';
  assert.deepEqual(M.size(p), { w: 297, h: 210 });
});
test('packing keeps physical dimensions and creates pages with cutting gaps', () => {
  const p = M.project();
  p.items = Array.from({ length: 25 }, () => M.item('rect', { w: 60, h: 70 }));
  const out = M.arrange(p);
  assert.ok(out.pages > 1);
  assert.equal(out.items.length, 25);
  assert.ok(out.items.every((i: { w: number; h: number }) => i.w === 60 && i.h === 70));
  assert.deepEqual(M.warnings(out), []);
});
test('packing protects locked artwork and respects rotated bounding boxes', () => {
  const p = M.project();
  const locked = M.item('rect', { x: 10, y: 10, w: 60, h: 30, locked: true });
  p.items = [locked, ...Array.from({ length: 12 }, () => M.item('rect', { w: 35, h: 15, rotation: 45 }))];
  const out = M.arrange(p);
  assert.deepEqual(out.items[0], locked);
  assert.deepEqual(M.warnings(out), []);
});
test('oversized artwork fails packing without altering input', () => {
  const p = M.project();
  p.items = [M.item('rect', { w: 250, h: 30 })];
  const before = M.clone(p);
  assert.throws(() => M.arrange(p), /larger/);
  assert.deepEqual(p, before);
});
test('group and ungroup preserve dimensions and rotations', () => {
  const a = M.item('rect', { x: 10, y: 15, w: 18, h: 6, rotation: 12 }),
    b = M.item('text', { x: 30, y: 20, w: 14, h: 5, text: '27' });
  const g = M.group([a, b]),
    out = M.ungroup(g);
  for (let n = 0; n < 2; n++)
    for (const key of ['x', 'y', 'w', 'h', 'rotation'])
      assert.ok(Math.abs(out[n][key] - [a, b][n][key]) < 1e-9);
});
test('raster quality uses placed millimetres and nested group scale', () => {
  const i = M.item('image', { src: 'data:image/png;base64,AAAA', pixelsW: 600, pixelsH: 300, w: 20, h: 10 });
  assert.equal(M.rasters(i)[0].ppi, 762);
  const g = M.group([i]);
  g.w *= 2;
  g.h *= 2;
  assert.equal(M.rasters(g)[0].ppi, 381);
});
test('decal packs retain reference size and create independent IDs', () => {
  const entry = { id: 'original', name: 'Badge', scale: 32, art: M.item('ellipse', { w: 18, h: 18 }) };
  const result = M.readPack(M.pack([entry]));
  assert.notEqual(result.decals[0].id, entry.id);
  assert.equal(result.decals[0].art.w, 18);
  assert.equal(result.decals[0].scale, 32);
  result.decals[0].art.w = 99;
  assert.equal(entry.art.w, 18);
});
test('invalid project dimensions, pages and duplicate IDs are rejected', () => {
  const p = M.project();
  assert.throws(() => M.validateProject({ ...p, margin: 100 }));
  const a = M.item('rect');
  assert.throws(() => M.validateProject({ ...p, items: [a, { ...a }] }));
  assert.throws(() => M.validateProject({ ...p, items: [{ ...a, w: NaN }] }));
  assert.throws(() => M.validateProject({ ...p, items: [{ ...a, page: 3 }] }));
});
test('only parts of a group can be hidden, one part always shows, and ungrouping shows them all', () => {
  const a = M.item('rect', { x: 0, y: 0, w: 10, h: 10 }),
    b = M.item('ellipse', { x: 12, y: 0, w: 10, h: 10, hidden: true });
  const g = M.group([a, b]);
  g.children![1].hidden = true;
  assert.equal(M.validateItem(g).children![1].hidden, true);
  assert(!('hidden' in M.validateItem({ ...a, hidden: true })), 'a decal on the sheet is never hidden');
  const all = M.validateItem({ ...g, children: g.children!.map((c: SheetItem) => ({ ...c, hidden: true })) });
  assert.deepEqual(
    all.children!.map((c: SheetItem) => !!c.hidden),
    [false, true],
    'the first part shows again'
  );
  assert(
    !(
      'hidden' in
      M.validateItem({ ...g, children: [g.children![0], { ...g.children![1], hidden: 'yes' }] }).children![1]
    )
  );
  assert(M.ungroup({ ...g, x: 5, y: 5 }).every((c: SheetItem) => !c.hidden));
});
test('a sheet remembers which saved car it uses; anything else in that place is dropped', () => {
  const p = M.project();
  assert.equal(M.validateProject({ ...p, preview: { ...p.preview, carId: 'car-1' } }).preview.carId, 'car-1');
  for (const carId of [42, '', '<b>', 'x'.repeat(81)])
    assert(!('carId' in M.validateProject({ ...p, preview: { ...p.preview, carId } }).preview));
});
test('fades and second outlines are checked, kept for drawn shapes and text, and scale with the decal', () => {
  const r = M.item('rect', { x: 0, y: 0, w: 20, h: 10, fill: '#ff0000' });
  const g = M.validateItem({ ...r, gradient: { type: 'odd', to: '#0000FF', angle: 45 } }).gradient!;
  assert.deepEqual(g, { type: 'linear', to: '#0000FF', toAlpha: 1, angle: 45, mid: 0.5 });
  assert.throws(() => M.validateItem({ ...r, gradient: { type: 'linear', to: 'red' } }), /colour/);
  assert.throws(() => M.validateItem({ ...r, gradient: { ...g, mid: 2 } }), /Fade middle/);
  assert(!('gradient' in M.validateItem({ ...r, fill: 'none', gradient: g })), 'no fade without a fill');
  for (const kind of ['stripe', 'svg', 'image'])
    assert.throws(() => M.validateItem({ ...M.item(kind, { svg: '<svg/>', src: '' }), gradient: g }));
  const o = M.validateItem({ ...r, strokeWidth: 1, outline2: { width: 0.5, color: '#ffffff' } });
  assert.deepEqual(o.outline2, { width: 0.5, color: '#ffffff' });
  assert.equal(M.edge(o), 2);
  assert(!('outline2' in M.validateItem({ ...r, outline2: { width: 0, color: '#ffffff' } })));
  assert.throws(() => M.validateItem({ ...M.item('line', {}), outline2: { width: 1, color: '#ffffff' } }));
  assert.throws(
    () =>
      M.validateItem({
        ...M.item('polygon', {
          w: 4,
          h: 4,
          points: [
            [0, 0],
            [1, 0],
            [0, 1]
          ],
          strokeWidth: 2
        }),
        outline2: { width: 1.5, color: '#ffffff' }
      }),
    /fit inside/
  );
  const big = M.resizeDimensions(o, 40, 20);
  assert.deepEqual([big.strokeWidth, big.outline2!.width], [2, 1]);
  const scaled = M.clone(o);
  M.scaleOutlines(scaled, 3);
  assert.deepEqual([scaled.strokeWidth, scaled.outline2!.width], [3, 1.5]);
  const parts = M.ungroup({
    ...M.group([o, M.item('ellipse', { x: 30, y: 0, w: 10, h: 10 })]),
    w: 80,
    h: 20
  });
  assert.equal(parts[0].outline2!.width, 1);
});
test('turning white ink on backs every decal on clear paper, and new decals too', () => {
  const p = M.project();
  p.items = [M.item('rect'), M.item('text', { ink: 'white-only' }), M.item('rect', { ink: 'colour-white' })];
  const inks = (q: any) => q.items.map((i: any) => i.ink);
  const on = M.clone(p);
  on.whiteInk = true;
  M.whiteBacking(on, p);
  assert.deepEqual(inks(on), ['colour-white', 'white-only', 'colour-white']);
  // A decal set back to colour only keeps that; a new one gets backing.
  const edited = M.clone(on);
  edited.items[0].ink = 'colour';
  edited.items.push(M.item('ellipse'));
  M.whiteBacking(edited, on);
  assert.deepEqual(inks(edited), ['colour', 'white-only', 'colour-white', 'colour-white']);
  // White paper or white ink off takes away only the backing it added.
  const white = M.clone(edited);
  white.paper = 'white';
  M.whiteBacking(white, edited);
  assert.deepEqual(inks(white), ['colour', 'white-only', 'colour-white', 'colour']);
  const off = M.clone(on);
  off.whiteInk = false;
  M.whiteBacking(off, on);
  assert.deepEqual(inks(M.validateProject(off)), ['colour', 'white-only', 'colour-white']);
});
