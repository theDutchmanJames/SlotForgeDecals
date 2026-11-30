'use strict';
const workerThreads: typeof import('node:worker_threads') = require('node:worker_threads');
// This file only runs as the storage worker, where parentPort is always there.
const parentPort = workerThreads.parentPort!;
parentPort.on('message', ({ id, root, method, args }) => {
  try {
    parentPort.postMessage({ id, value: require('./sqlite-store.cjs').session(root, method, args) });
  } catch (e) {
    parentPort.postMessage({ id, error: (e as Error).message });
  }
});
// Nothing requires this file; the empty export only makes it a module of its own for TypeScript.
export = {};
