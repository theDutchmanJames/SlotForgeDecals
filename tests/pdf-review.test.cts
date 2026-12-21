const test: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { artwork, markup } = require('../renderer/pdf-review.js');
test('PDF review finds nested raster content and ignores retained originals of traced artwork', () => {
  const rows = artwork([
    { kind: 'image', name: 'Photo', page: 0 },
    {
      kind: 'svg',
      name: 'Traced logo',
      svg: '<svg><path/></svg>',
      traceSource: { src: 'original.png' },
      page: 0
    },
    { kind: 'svg', name: 'Embedded', svg: '<svg><image/></svg>', page: 0 },
    {
      kind: 'slice',
      name: 'Slice',
      page: 2,
      children: [
        {
          kind: 'group',
          name: 'Group',
          page: 0,
          children: [
            { kind: 'image', name: 'Nested', page: 0 },
            { kind: 'text', name: 'Number' }
          ]
        }
      ]
    }
  ]);
  assert.deepEqual(
    rows.map((r: { type: any }) => r.type),
    ['Raster', 'Traced vector', 'Mixed raster / vector', 'Raster', 'Vector']
  );
  assert.deepEqual(
    rows.map((r: { raster: any }) => r.raster),
    [true, false, true, true, false]
  );
  assert.equal(rows[3].name, 'Slice › Group › Nested');
  assert.equal(rows[3].page, 3);
});
test('PDF review escapes decal names and explains the separate white mask', () => {
  const items = [{ kind: 'rect', name: '<img onerror="bad">', ink: 'colour-white' }];
  const html = markup(items, true);
  assert(html.includes('&lt;img'));
  assert(!html.includes('<img onerror'));
  assert(html.includes('All listed artwork is vector'));
  assert(html.includes('White ink is a layer of its own'));
  assert(!markup(items, false).includes('White ink is a layer of its own'));
});
test('PDF review lists one row per decal, merges identical copies and names nested bitmaps', () => {
  const { decals } = require('../renderer/pdf-review.js');
  const roundel = () => ({
    kind: 'group',
    name: 'Roundel 27',
    page: 0,
    children: [
      { kind: 'ellipse', name: 'Ellipse' },
      { kind: 'text', name: 'Race number' }
    ]
  });
  const rows = decals([
    roundel(),
    roundel(),
    roundel(),
    {
      kind: 'group',
      name: 'Sponsor',
      page: 1,
      children: [
        { kind: 'image', name: 'Logo' },
        { kind: 'text', name: 'Name' }
      ]
    },
    { kind: 'image', name: 'Photo', page: 0 }
  ]);
  assert.deepEqual(
    rows.map((r: { name: any; count: any; parts: any; type: any; raster: any }) => [
      r.name,
      r.count,
      r.parts,
      r.type,
      r.raster
    ]),
    [
      ['Roundel 27', 3, 2, 'Vector', false],
      ['Sponsor', 1, 2, 'Mixed raster / vector', true],
      ['Photo', 1, 1, 'Raster', true]
    ]
  );
  assert.deepEqual(rows[1].rasterParts, ['Logo']);
  assert.equal(rows[1].page, 2);
});
