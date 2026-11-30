// Types only, never built or loaded: tells TypeScript that require('./sheet-files.js') returns the
// same object as the global SheetFiles (see sheet-files.ts and model.types.ts).
declare const sheetFiles: typeof SheetFiles;
// @ts-ignore -- the window code forbids export = (it is stripped, not compiled); this file never is.
export = sheetFiles;
