// The precomputed car outlines must match the car images and cover every built-in car.
const { test }: typeof import('node:test') = require('node:test'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict'),
  fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  vm: typeof import('node:vm') = require('node:vm');
const DM: DMApi = require('../renderer/model.js'),
  bounds: import('../scripts/build-car-bounds.cts').Exports = require('../scripts/build-car-bounds.cts');

test('renderer/car-bounds.js is up to date with the car images', async () => {
  const file = path.join(__dirname, '../renderer/car-bounds.js'),
    context: { CAR_BOUNDS?: unknown } = {};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { globalThis: context });
  const stored = JSON.parse(JSON.stringify(context.CAR_BOUNDS));
  assert.deepEqual(Object.keys(stored).sort(), Object.keys(DM.CAR_BODIES).sort());
  assert.deepEqual(
    stored,
    await bounds.carBounds(),
    'Car images changed: run node scripts/build-car-bounds.cts'
  );
});
