// Types only, never built or loaded: tells TypeScript that require('./model.js') returns the same
// object as the global DM (see model.ts). The tsconfigs' moduleSuffixes make require() find this
// file before model.ts, which is a plain script and so has no exports of its own.
declare const dm: DMApi;
// @ts-ignore -- the window code forbids export = (it is stripped, not compiled); this file never is.
export = dm;
