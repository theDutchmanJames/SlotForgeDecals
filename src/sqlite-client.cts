'use strict';
// Runs storage calls one at a time in the SQLite worker (sqlite-worker.cjs), which owns the
// database. A call resolves with the worker's answer; if the worker fails, every waiting call fails.
import workerThreads = require('node:worker_threads');
import path = require('node:path');
const { Worker } = workerThreads;
type Job = {
  id: number;
  root: string;
  method: string;
  args: unknown;
  resolve: (value: any) => void;
  reject: (error: unknown) => void;
};
let worker: InstanceType<typeof Worker> | null = null,
  active: Job | null = null,
  sequence = 0;
const queue: Job[] = [];
function failed(w: InstanceType<typeof Worker>, error: unknown) {
  if (worker !== w) return;
  worker = null;
  const jobs = [...(active ? [active] : []), ...queue.splice(0)];
  active = null;
  for (const job of jobs) job.reject(error);
  w.terminate().catch(() => {});
}
function pump() {
  if (active || !queue.length) return;
  if (!worker) {
    let w: InstanceType<typeof Worker>;
    try {
      w = new Worker(path.join(__dirname, 'sqlite-worker.cjs'));
    } catch (error) {
      for (const job of queue.splice(0)) job.reject(error);
      return;
    }
    worker = w;
    w.on('message', msg => {
      if (worker !== w) return;
      if (msg.id !== active?.id) return failed(w, Error('Unexpected storage acknowledgement.'));
      const job = active!;
      active = null;
      msg.error ? job.reject(Error(msg.error)) : job.resolve(msg.value);
      if (queue.length) pump();
      else w.unref();
    });
    w.on('error', e => failed(w, e));
    w.on('exit', () => failed(w, Error('Storage worker stopped before confirming the operation.')));
  }
  active = queue.shift()!; // the queue is not empty: pump() returned above when it was
  worker.ref();
  try {
    const { id, root, method, args } = active!;
    worker.postMessage({ id, root, method, args });
  } catch (e) {
    failed(worker, e);
  }
}
/** Runs one storage method (see run() in sqlite-store.cjs) on the workspace at root. */
function call(root: string, method: string, args?: unknown): Promise<any> {
  return new Promise((resolve, reject) => {
    queue.push({ id: ++sequence, root: path.resolve(root), method, args, resolve, reject });
    pump();
  });
}
// Releases the open database file (the worker keeps it open between calls), e.g. before deleting it.
const close = (root: string) => call(root, 'close');
const api = { call, close };
export = api;
