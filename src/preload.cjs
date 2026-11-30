const { contextBridge, ipcRenderer } = require('electron');
/** The window's way to the desktop side; renderer code reaches it as `desktop`.
 * @type {import('../types/desktop').DesktopApi} */
const api = {
  queryLibrary: args => ipcRenderer.invoke('library-query', args),
  readDecal: entry => ipcRenderer.invoke('decal-read', entry),
  saveDecal: data => ipcRenderer.invoke('decal-save', data),
  importDecals: data => ipcRenderer.invoke('decal-import', data),
  deleteDecal: entry => ipcRenderer.invoke('decal-delete', entry),
  libraryShelves: () => ipcRenderer.invoke('library-shelves'),
  markDecal: args => ipcRenderer.invoke('decal-mark', args),
  decalUsedOn: id => ipcRenderer.invoke('decal-used-on', { id }),
  exportLibrary: data => ipcRenderer.invoke('library-export', data),
  exportWorkspace: data => ipcRenderer.invoke('workspace-export', data),
  restoreWorkspace: data => ipcRenderer.invoke('workspace-restore', data),
  load: () => ipcRenderer.invoke('load'),
  save: data => ipcRenderer.invoke('save', data),
  listProjects: options => ipcRenderer.invoke('projects-list', options),
  readProject: (entry, remember = false) => ipcRenderer.invoke('projects-read', { entry, remember }),
  projectThumbnail: entry => ipcRenderer.invoke('projects-thumbnail', entry),
  saveProject: data => ipcRenderer.invoke('projects-save', data),
  deleteProject: entry => ipcRenderer.invoke('projects-delete', entry),
  importProjects: data => ipcRenderer.invoke('projects-import', data),
  exportFile: (type, name, data) => ipcRenderer.invoke('export-file', { type, name, data }),
  exportPDF: payload => ipcRenderer.invoke('export-pdf', payload),
  exportCutPackage: payload => ipcRenderer.invoke('export-cut-package', payload),
  convert: payload => ipcRenderer.invoke('convert', payload),
  reloadWorkspace: () => ipcRenderer.send('reload-workspace'),
  storageStats: () => ipcRenderer.invoke('storage-stats'),
  completeBackup: () => ipcRenderer.invoke('complete-backup'),
  completeRestore: () => ipcRenderer.invoke('complete-restore'),
  folder: () => ipcRenderer.invoke('folder'),
  // Update check (Settings → Updates and the update window); resolves to { ok, value } or { error }.
  updateCheck: (action, payload) => ipcRenderer.invoke('update:action', String(action), payload),
  onUpdateChange: callback => ipcRenderer.on('update:changed', () => callback()),
  onClose: callback => ipcRenderer.on('close-request', callback),
  closeReady: () => ipcRenderer.send('close-ready')
};
contextBridge.exposeInMainWorld('desktop', api);
