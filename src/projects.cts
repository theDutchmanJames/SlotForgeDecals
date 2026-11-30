'use strict';
const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  { call }: typeof import('./sqlite-client.cjs') = require('./sqlite-client.cjs');
class Projects {
  root: string;
  constructor(root: string) {
    this.root = root;
  }
  async init() {
    for (const folder of ['Projects', 'Projects/History', 'Backups'])
      await fs.mkdir(path.join(this.root, folder), { recursive: true });
  }
  list(options?: unknown) {
    return call(this.root, 'list', options);
  }
  read(entry: unknown, { remember = false }: { remember?: boolean } = {}) {
    return call(this.root, 'read', { entry, remember });
  }
  thumbnail(entry: unknown) {
    return call(this.root, 'thumbnail', { entry });
  }
  save(data: unknown) {
    return call(this.root, 'saveSheet', data);
  }
  remove(entry: { id: string; stamp: string }) {
    return call(this.root, 'deleteSheet', { id: entry?.id, stamp: entry?.stamp });
  }
  importMany(data: unknown) {
    return call(this.root, 'import', data);
  }
}
const api = { Projects };
export = api;
