const { spawnSync }: typeof import('node:child_process') = require('node:child_process');
const suites = [
  'sqlite-desktop',
  'paged-libraries',
  'vector-edit',
  'paths',
  'editor-controls',
  'sheet-sharing',
  'pdf-review-zoom',
  'slicing',
  'slice-regressions',
  'page-sizes',
  'dialog',
  'ui',
  'integration',
  'tracing',
  'car-preview',
  'selection',
  'layout',
  'projects',
  'image-prep',
  'trace-refinement',
  'creation',
  'finishing',
  'thickness',
  'review-fixes',
  'quick-wins',
  'collections',
  'print-cut',
  'sheet-tools',
  'import-bay',
  'make-tools',
  'decal-shelf',
  'layout-tab',
  'car-page',
  'print-page',
  'settings-page',
  'messages',
  'full-review',
  'coverage-gaps',
  'undo-fuzz',
  'crash-desktop',
  'update-check',
  'mirror-parts',
  'loupe',
  'split-layers',
  'fills-outlines'
];
for (const suite of suites) {
  console.log(`Desktop check: ${suite}`);
  const result = spawnSync(process.execPath, [`tests/${suite}.cts`], { stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
