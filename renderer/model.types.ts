// Types only, never built or loaded: tells TypeScript that require('./model.js') returns the same
// object as the global DM (see model.ts). The tsconfigs' moduleSuffixes make require() find this
// file before model.ts, which is a plain script and so has no exports of its own.
declare const dm: DMApi;
// @ts-expect-error -- export = is fine here: this file is only read by TypeScript, never stripped.
export = dm;
