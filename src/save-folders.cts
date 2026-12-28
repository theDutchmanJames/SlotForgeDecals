'use strict';
// Where the save windows start: in the folder used last, also after a restart. Exports and backups each
// remember their own, so a backup on a USB stick does not move where the next PDF goes.
const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path');
type Kind = 'exports' | 'backups';
class SaveFolders {
  /** Kept in the app's own data folder: it belongs to this computer, not to the workspace. */
  file: string;
  /** Where each kind starts until a folder is chosen, or when the chosen one is gone. */
  defaults: Record<Kind, string>;
  last: Promise<Partial<Record<Kind, unknown>>>;
  constructor(profile: string, defaults: Record<Kind, string>) {
    this.file = path.join(profile, 'save-folders.json');
    this.defaults = defaults;
    this.last = fs
      .readFile(this.file, 'utf8')
      .then(text => {
        const { exports, backups } = JSON.parse(text);
        return { exports, backups };
      })
      .catch(() => ({}));
  }
  async start(kind: Kind): Promise<string> {
    const folder = (await this.last)[kind];
    if (typeof folder === 'string' && path.isAbsolute(folder))
      try {
        if ((await fs.stat(folder)).isDirectory()) return folder;
      } catch {}
    await fs.mkdir(this.defaults[kind], { recursive: true }).catch(() => {});
    return this.defaults[kind];
  }
  /** Call this once the file is really saved there. */
  async used(kind: Kind, folder: string): Promise<void> {
    const last = await this.last;
    if (last[kind] === folder) return;
    last[kind] = folder;
    // Not being able to keep it only means that the next start begins in the usual folder.
    await fs.writeFile(this.file, JSON.stringify(last)).catch(() => {});
  }
}
const api = { SaveFolders };
export = api;
