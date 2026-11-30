'use strict';
// The open workspace: reads, saves and backs up through the SQLite worker. Saves run one after
// another, and each carries the stamp of the save before it, so a stale write is refused.
import sqliteClient = require('./sqlite-client.cjs');
const { call } = sqliteClient;
class Workspace {
  root: string;
  queue: Promise<unknown>;
  /** The last save this window knows of; the next save must start from it. */
  stamp: string | null;
  constructor(root: string) {
    this.root = root;
    this.queue = Promise.resolve();
    this.stamp = null;
  }
  async init() {
    await call(this.root, 'stats');
  }
  async read() {
    await this.queue.catch(() => {});
    const result = await call(this.root, 'load');
    this.stamp = result.stamp;
    return result;
  }
  // data arrives over IPC, so it is already this process's own copy: no need to clone it again.
  save(data: unknown): Promise<boolean> {
    const snapshot = data;
    const job = this.queue
      .catch(() => {})
      .then(async () => {
        const result = await call(this.root, 'save', { data: snapshot, expected: this.stamp });
        this.stamp = result.stamp;
        return true;
      });
    this.queue = job;
    return job;
  }
  catalog(method: string, args?: unknown) {
    return call(this.root, 'catalog-' + method, args);
  }
  async restoreLegacy(data: unknown) {
    await this.queue.catch(() => {}); // a failed autosave must not block backup or restore
    const result = await call(this.root, 'legacy-restore', { data, expected: this.stamp });
    this.stamp = result.stamp;
    return result;
  }
  exportLegacy(data: unknown) {
    return call(this.root, 'legacy-export', { data });
  }
  async close() {
    await this.queue.catch(() => {});
    return call(this.root, 'close');
  }
  stats() {
    return call(this.root, 'stats');
  }
  async backup(destination: string) {
    await this.queue.catch(() => {}); // a failed autosave must not block backup or restore
    return call(this.root, 'backup', { destination });
  }
  async restore(source: string) {
    await this.queue.catch(() => {}); // a failed autosave must not block backup or restore
    const result = await call(this.root, 'restore', { source });
    this.stamp = result.stamp;
    return result;
  }
}
const api = { Workspace };
export = api;
