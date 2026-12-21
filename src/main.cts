const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  utilityProcess,
  net
}: typeof import('electron') = require('electron');
const path: typeof import('node:path') = require('node:path'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises');
const { Workspace }: typeof import('./storage.cjs') = require('./storage.cjs');
const { Projects }: typeof import('./projects.cjs') = require('./projects.cjs');
const { writeExport }: typeof import('./export-file.cjs') = require('./export-file.cjs');
const updates: typeof import('./update-check.cjs') = require('./update-check.cjs');
// Set up once the app is ready; every handler below runs after that.
let win: InstanceType<typeof BrowserWindow>,
  workspace: InstanceType<typeof Workspace>,
  updateCheck: InstanceType<typeof updates.UpdateCheck>,
  updateTimer: ReturnType<typeof setTimeout>,
  allowClose = false;
app.setName('SlotForge Decals');
if (process.env.SLOTFORGE_TEST_PROFILE) app.setPath('userData', process.env.SLOTFORGE_TEST_PROFILE);
// A test copy draws its window far off-screen, so a test run doesn't flash windows on the screen.
// Chromium stops drawing a window that nobody can see; these switches keep it drawing, so
// screenshots and clicks work as before. SLOTFORGE_TEST_VISIBLE=1 shows the window to watch a test.
const offscreen = !!process.env.SLOTFORGE_TEST_PROFILE && process.env.SLOTFORGE_TEST_VISIBLE !== '1';
if (offscreen) {
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    win?.show();
    win?.focus();
  });
  app.whenReady().then(async () => {
    const root = process.env.SLOTFORGE_WORKSPACE || path.join(app.getPath('documents'), 'SlotForge Decals');
    workspace = new Workspace(root);
    win = new BrowserWindow({
      width: 1600,
      height: 1050,
      minWidth: 1100,
      minHeight: 720,
      backgroundColor: '#171b21',
      title: 'SlotForge Decals',
      icon: path.join(__dirname, '../assets/icon.png'),
      show: !process.env.SLOTFORGE_TEST_PROFILE,
      ...(offscreen ? { x: -20000, y: -20000 } : {}),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: !offscreen
      }
    });
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    // What the window sends is checked by each handler: it arrives as any.
    const handle = (name: string, fn: (arg: any) => unknown) =>
      ipcMain.handle(name, async (e, arg) => {
        if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame)
          throw Error('Invalid request.');
        return fn(arg);
      });
    // Test runs open straight into the editor unless a test asks for the Workshop start page.
    handle('load', async () => ({
      ...(await workspace.read()),
      root,
      version: app.getVersion(),
      startOnWorkshop: !process.env.SLOTFORGE_TEST_PROFILE || !!process.env.SLOTFORGE_TEST_WORKSHOP
    }));
    // "A new version is available" (update-check.cts, which started out in SlotForge Circuit): installed
    // and portable apps ask GitHub once, 5 seconds after starting; a newer version opens a window with
    // What's new, Skip and Download. Development copies only check when asked in Settings.
    // Test runs never reach GitHub: they may point it at a local server (SLOTFORGE_UPDATE_API).
    const testing = !!process.env.SLOTFORGE_TEST_PROFILE;
    const testApi = testing
      ? /^http:\/\/127\.0\.0\.1:\d+$/.exec(process.env.SLOTFORGE_UPDATE_API || '')?.[0]
      : null;
    updateCheck = new updates.UpdateCheck({
      profile: app.getPath('userData'),
      current: app.getVersion(),
      homepage: require('../package.json').homepage,
      appName: 'Decals',
      artifactPrefix: 'SlotForgeDecals',
      userAgent: 'SlotForge-Decals',
      fetch: (url, init) =>
        net.fetch(testApi ? url.replace(/^https:\/\/(?:api\.)?github\.com/, testApi) : url, init),
      automatic: app.isPackaged && !testing && !process.env.SLOTFORGE_NO_UPDATE_CHECK,
      edition: {
        platform: process.platform,
        arch: process.arch,
        portable: !!process.env.PORTABLE_EXECUTABLE_FILE,
        appImage: !!process.env.APPIMAGE
      },
      downloads: testing
        ? path.join(process.env.SLOTFORGE_EXPORT_DIR || app.getPath('userData'), 'downloads')
        : app.getPath('downloads'),
      onChange: () => {
        if (win && !win.isDestroyed()) win.webContents.send('update:changed');
      }
    });
    if (testing) {
      if (!testApi)
        Object.assign(updateCheck, { repo: null, unavailable: 'Update checks are off in test runs.' });
      (global as any).updateCheck = updateCheck; // the desktop test stands in for the check at start
    }
    updateTimer = setTimeout(() => void updateCheck.startupCheck(), 5 * 1000);
    updateTimer.unref();
    ipcMain.handle('update:action', async (e, action, payload) => {
      // Only the app's own page may ask.
      if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame)
        return { error: 'Unknown page.' };
      try {
        if (action === 'status') return { ok: true, value: updateCheck.status() };
        if (action === 'check') return { ok: true, value: await updateCheck.check() };
        if (action === 'enable') return { ok: true, value: updateCheck.setEnabled(payload?.enabled) };
        if (action === 'skip') return { ok: true, value: updateCheck.skip(payload?.version) };
        if (action === 'download') {
          // Not awaited: progress and the result reach the window through update:changed.
          updateCheck.startDownload().catch(() => {});
          return { ok: true, value: updateCheck.status() };
        }
        if (action === 'cancel') return { ok: true, value: updateCheck.cancelDownload() };
        if (action === 'show') {
          const file = updateCheck.downloadedFile();
          if (testing) (global as any).shownUpdateFile = file;
          else shell.showItemInFolder(file);
          return { ok: true, value: { shown: true } };
        }
        if (action === 'open') {
          const url = updateCheck.releaseUrl();
          if (testing) (global as any).openedUpdatePage = url;
          else await shell.openExternal(url);
          return { ok: true, value: { opened: true } };
        }
        throw Error('Unknown update action.');
      } catch (err) {
        return { error: (err as Error).message, code: (err as NodeJS.ErrnoException).code };
      }
    });
    handle('save', data => {
      if (data?.libraryMode !== 'external') throw Error('Invalid editor snapshot.');
      return workspace.save(data);
    });
    for (const [channel, method] of [
      ['library-query', 'query'],
      ['decal-read', 'read'],
      ['decal-save', 'save'],
      ['decal-import', 'import'],
      ['decal-delete', 'delete'],
      ['library-shelves', 'shelves'],
      ['decal-mark', 'mark'],
      ['decal-used-on', 'used-on'],
      ['cars-list', 'cars'],
      ['car-save', 'car-save'],
      ['car-delete', 'car-delete']
    ])
      handle(channel, args => workspace.catalog(method, args));
    handle('workspace-restore', data => workspace.restoreLegacy(data));
    async function exportStored(
      type: string,
      name: unknown,
      build: () => string | Uint8Array | Promise<string | Uint8Array>
    ) {
      let file: string;
      if (process.env.SLOTFORGE_EXPORT_DIR) {
        await fs.mkdir(process.env.SLOTFORGE_EXPORT_DIR, { recursive: true });
        file = path.join(process.env.SLOTFORGE_EXPORT_DIR, safeName(name) + '.' + type);
      } else {
        const result = await dialog.showSaveDialog(win, {
          defaultPath: path.join(
            root,
            type === 'sfbackup' ? 'Backups' : 'Exports',
            safeName(name) + '.' + type
          ),
          filters: [{ name: 'SlotForge file', extensions: [type] }]
        });
        if (result.canceled) return null;
        file = result.filePath;
      }
      const text = await build();
      await writeExport(root, file, type, text);
      return file;
    }
    handle('library-export', args =>
      exportStored(args?.kind === 'decals' ? 'sfdecal' : 'sfsheet', args?.name, () =>
        workspace.catalog('export', args)
      )
    );
    handle('workspace-export', data =>
      exportStored('sfbackup', 'SlotForge-Decals-backup', () => workspace.exportLegacy(data))
    );
    const projects = new Projects(root);
    handle('projects-list', options => projects.list(options));
    handle('projects-read', ({ entry, remember }) => projects.read(entry, { remember: remember === true }));
    handle('projects-thumbnail', entry => projects.thumbnail(entry));
    handle('projects-save', data => projects.save(data));
    handle('projects-delete', entry => projects.remove(entry));
    handle('projects-import', data => projects.importMany(data));
    handle('folder', () => shell.openPath(root));
    handle('storage-stats', () => workspace.stats());
    handle('complete-backup', async () => {
      let file;
      if (process.env.SLOTFORGE_EXPORT_DIR) {
        await fs.mkdir(process.env.SLOTFORGE_EXPORT_DIR, { recursive: true });
        file = path.join(process.env.SLOTFORGE_EXPORT_DIR, 'SlotForge-Decals-complete.sfdbbackup');
      } else {
        const result = await dialog.showSaveDialog(win, {
          defaultPath: path.join(root, 'Backups', 'SlotForge-Decals-complete.sfdbbackup'),
          filters: [{ name: 'Complete Decals backup', extensions: ['sfdbbackup'] }]
        });
        if (result.canceled) return null;
        file = result.filePath;
      }
      return workspace.backup(file);
    });
    handle('complete-restore', async () => {
      const picked = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Complete Decals backup', extensions: ['sfdbbackup'] }]
      });
      if (picked.canceled) return null;
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        buttons: ['Cancel', 'Restore Complete Backup'],
        defaultId: 0,
        cancelId: 0,
        message: 'Replace the complete workspace?',
        detail:
          'This replaces all saved sheets, sheet history, decals and settings. A recovery copy of the current database will be kept first.'
      });
      if (choice.response !== 1) return null;
      return workspace.restore(picked.filePaths[0]);
    });
    // Colour profiles for CMYK PDFs: copied into the workspace's Profiles folder, named by file name.
    const profileFile = (name: unknown) => {
      if (
        typeof name !== 'string' ||
        !/^[\w .()+-]{1,120}\.(icc|icm)$/i.test(name) ||
        name !== path.basename(name)
      )
        throw Error('Invalid colour profile.');
      return path.join(root, 'Profiles', name);
    };
    handle('choose-profile', async () => {
      const picked = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'ICC colour profile', extensions: ['icc', 'icm'] }]
      });
      if (picked.canceled) return null;
      const from = picked.filePaths[0],
        data = await fs.readFile(from);
      // An ICC profile says 'acsp' at byte 36, and its device class says what it is for.
      if (data.length < 132 || data.subarray(36, 40).toString('latin1') !== 'acsp' || data.length > 20e6)
        throw Error('This is not an ICC colour profile.');
      if (data.subarray(16, 20).toString('latin1') !== 'CMYK')
        throw Error('Choose a CMYK profile: the one for your printer, paper or print shop.');
      const name = path
        .basename(from)
        .replace(/[^\w .()+-]/g, '_')
        .slice(-120);
      profileFile(name);
      await fs.mkdir(path.join(root, 'Profiles'), { recursive: true });
      await fs.writeFile(path.join(root, 'Profiles', name), data);
      return name;
    });
    handle('export-file', async ({ type, name, data }) => {
      if (!['sfdecal', 'sfsheet', 'sfbackup', 'svg'].includes(type)) throw Error('Unsupported export.');
      if (type === 'svg' && (typeof data !== 'string' || !data.startsWith('<svg') || data.length > 40e6))
        throw Error('Invalid SVG export.');
      const text = type === 'svg' ? data : JSON.stringify(data, null, 2);
      if (Buffer.byteLength(text) > 160e6) throw Error('Export exceeds 160 MB.');
      let file;
      if (process.env.SLOTFORGE_EXPORT_DIR) {
        await fs.mkdir(process.env.SLOTFORGE_EXPORT_DIR, { recursive: true });
        file = path.join(process.env.SLOTFORGE_EXPORT_DIR, `${safeName(name)}.${type}`);
      } else {
        const result = await dialog.showSaveDialog(win, {
          defaultPath: path.join(
            root,
            type === 'sfbackup' ? 'Backups' : 'Exports',
            `${safeName(name)}.${type}`
          ),
          filters: [{ name: 'SlotForge file', extensions: [type] }]
        });
        if (result.canceled) return null;
        file = result.filePath;
      }
      await writeExport(root, file, type, text);
      return file;
    });
    // Print & cut package: a new folder holding decal PNGs, sheet files and instructions.
    // Paths are validated per segment and every file goes through writeExport.
    handle('export-cut-package', async ({ name, files }) => {
      if (!Array.isArray(files) || !files.length || files.length > 700)
        throw Error('Invalid cutter package.');
      let total = 0;
      const checked = files.map(({ path: relative, data }) => {
        const parts = String(relative).split('/');
        if (
          parts.length > 2 ||
          parts.some(p => !p || p === '.' || p === '..' || /[<>:"\\|?*\x00-\x1f]/.test(p) || p.length > 120)
        )
          throw Error('Invalid file name in cutter package.');
        const type = path.extname(relative).slice(1).toLowerCase();
        if (!['png', 'dxf', 'svg', 'txt'].includes(type)) throw Error('Unsupported file in cutter package.');
        if (type === 'png' ? !(data instanceof Uint8Array) : typeof data !== 'string')
          throw Error('Invalid file data in cutter package.');
        total += data.length;
        return { parts, type, data: type === 'png' ? Buffer.from(data) : data };
      });
      if (total > 400e6) throw Error('The cutter package exceeds 400 MB.');
      let parent;
      if (process.env.SLOTFORGE_EXPORT_DIR) {
        parent = process.env.SLOTFORGE_EXPORT_DIR;
        await fs.mkdir(parent, { recursive: true });
      } else {
        const exports = path.join(root, 'Exports');
        await fs.mkdir(exports, { recursive: true });
        const picked = await dialog.showOpenDialog(win, {
          title: 'Choose where to save the cutter package',
          defaultPath: exports,
          properties: ['openDirectory', 'createDirectory']
        });
        if (picked.canceled || !picked.filePaths[0]) return null;
        parent = picked.filePaths[0];
      }
      // Never merge into or overwrite an existing folder.
      const base = safeName(name);
      let folder = path.join(parent, base);
      for (let n = 2; ; n++) {
        try {
          await fs.mkdir(folder);
          break;
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || n > 99) throw e;
          folder = path.join(parent, `${base} (${n})`);
        }
      }
      for (const { parts, type, data } of checked) {
        const file = path.join(folder, ...parts);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await writeExport(root, file, type, data);
      }
      if (!process.env.SLOTFORGE_EXPORT_DIR) shell.openPath(folder);
      return folder;
    });
    handle(
      'convert',
      data =>
        new Promise((resolve, reject) => {
          const child = utilityProcess.fork(path.join(__dirname, 'converter-worker.cjs'));
          const timer = setTimeout(() => {
            child.kill();
            reject(Error('Conversion took too long. Simplify the artwork.'));
          }, 35000);
          child.on('message', msg => {
            clearTimeout(timer);
            child.kill();
            msg.error ? reject(Error(msg.error)) : resolve(msg.result);
          });
          child.on('exit', () => {
            clearTimeout(timer);
            reject(Error('The converter stopped before completing.'));
          });
          child.postMessage(data);
        })
    );
    handle(
      'export-pdf',
      async ({
        html,
        name,
        pageSize = 'a4',
        customPage,
        landscape,
        white = null,
        whitePages = [],
        whiteShapes = null,
        cuts = null,
        cmyk = false,
        profile = '',
        spotName,
        customSize
      }) => {
        const DM: typeof import('../renderer/model.js') = require('../renderer/model.js'),
          printDimensions = DM.size({
            pageSize,
            customPage,
            orientation: landscape ? 'landscape' : 'portrait'
          });
        // Render on the standard sheet first. Chromium quantizes tiny CSS page sizes;
        // cropping the resulting PDF preserves the original artwork scale.
        const dimensions = customSize
          ? {
              w: DM.number(customSize.w, 1, printDimensions.w, 'Slice width'),
              h: DM.number(customSize.h, 1, printDimensions.h, 'Slice height')
            }
          : printDimensions;
        if (typeof html !== 'string' || html.length > 100e6) throw Error('Invalid print document.');
        if (white !== null && (typeof white !== 'string' || white.length > 100e6))
          throw Error('Invalid white ink document.');
        const icc = cmyk && profile ? profileFile(profile) : null;
        if (icc && !require('node:fs').existsSync(icc))
          throw Error('The colour profile is missing. Choose it again.');
        let file;
        if (process.env.SLOTFORGE_EXPORT_DIR) {
          await fs.mkdir(process.env.SLOTFORGE_EXPORT_DIR, { recursive: true });
          file = path.join(process.env.SLOTFORGE_EXPORT_DIR, safeName(name) + '.pdf');
        } else {
          const result = await dialog.showSaveDialog(win, {
            defaultPath: path.join(root, 'Exports', safeName(name) + '.pdf'),
            filters: [{ name: 'PDF document', extensions: ['pdf'] }]
          });
          if (result.canceled) return null;
          file = result.filePath;
        }
        const W = require('./white-pdf.cjs');
        // Each document is printed by Chromium in an isolated window: no app APIs, no network.
        const print = async (doc: string) => {
          const win = new BrowserWindow({
            show: false,
            webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true }
          });
          win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
          const temp = path.join(
            app.getPath('temp'),
            'slotforge-decals-' + require('node:crypto').randomUUID() + '.html'
          );
          try {
            await fs.writeFile(temp, doc);
            await win.loadFile(temp);
            await win.webContents.executeJavaScript(
              'Promise.all([document.fonts.ready,...Array.from(document.images).map(i=>i.decode())]).then(()=>true)'
            );
            const bytes = await win.webContents.printToPDF({
              printBackground: true,
              preferCSSPageSize: true,
              pageSize: { width: printDimensions.w / 25.4, height: printDimensions.h / 25.4 },
              landscape: false,
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              displayHeaderFooter: false
            });
            return W.exactPage(bytes, dimensions);
          } finally {
            win.destroy();
            await fs.unlink(temp).catch(() => {});
          }
        };
        let bytes = await print(html);
        if (white || whiteShapes || cuts?.length)
          bytes = await W.addInks(bytes, {
            white: white ? await print(white) : null,
            whitePages: Array.isArray(whitePages) ? whitePages.map(Boolean) : [],
            whiteShapes,
            spotName,
            cuts
          });
        if (cmyk) bytes = await W.toCMYK(bytes, String(name || 'Decals'), icc);
        await writeExport(root, file, 'pdf', bytes);
        return file;
      }
    );
    ipcMain.on('reload-workspace', e => {
      if (e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame)
        win.webContents.reload();
    });
    ipcMain.on('close-ready', e => {
      if (e.sender === win.webContents) {
        allowClose = true;
        win.close();
      }
    });
    win.on('close', e => {
      // Tests skip the save-before-closing step, unless they test that step itself.
      if (!allowClose && (!process.env.SLOTFORGE_TEST_PROFILE || process.env.SLOTFORGE_TEST_CLOSE_GUARD)) {
        e.preventDefault();
        win.webContents.send('close-request');
      }
    });
    await win.loadFile(path.join(__dirname, '../renderer/index.html'));
  });
  app.on('before-quit', () => {
    clearTimeout(updateTimer);
    updateCheck?.stop();
  });
  app.on('window-all-closed', () => app.quit());
}
function safeName(value: unknown): string {
  return (
    String(value || 'Decal sheet')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
      .slice(0, 100)
      .replace(/[. ]+$/, '') || 'Decal sheet'
  );
}
// Nothing requires this file; the empty export only makes it a module of its own for TypeScript.
export = {};
