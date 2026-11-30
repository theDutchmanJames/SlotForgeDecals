// Types only, never built or loaded: tells TypeScript that require('./sheet-files.js') returns the
// same object as the global SheetFiles (see sheet-files.ts and model.types.ts).
declare const sheetFiles: typeof SheetFiles;
// @ts-expect-error -- export = is fine here: this file is only read by TypeScript, never stripped.
export = sheetFiles;
