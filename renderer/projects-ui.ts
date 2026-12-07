'use strict';
let projectTask = false;
const projectDate = (value: string | number | Date) => {
  const date = new Date(typeof value === 'string' ? value : NaN);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};
async function projectThumbnail(p: SheetProject) {
  const svg = Art.sheet(p, 0),
    img = new Image();
  img.src = Art.url(svg);
  await img.decode();
  const s = DM.size(p),
    c = document.createElement('canvas');
  c.width = Math.round((300 * s.w) / Math.max(s.w, s.h));
  c.height = Math.round((300 * s.h) / Math.max(s.w, s.h));
  const ctx = c.getContext('2d');
  ctx!.fillStyle = '#fff';
  ctx!.fillRect(0, 0, c.width, c.height);
  ctx!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
async function projectRun<T>(fn: () => Promise<T>) {
  CanvasTools.resolve();
  if (projectTask) return;
  projectTask = true;
  const owned = !$('#dialog').open;
  if (owned)
    Messages.progress({
      title: 'Saving your sheet',
      sub: 'In your workspace on this computer',
      icon: 'save',
      steps: ['Keeping your work in the local workspace'],
      note: 'This takes a moment for big sheets.',
      id: 'project-task-note'
    });
  $('#dialog-content').inert = true;
  try {
    return await fn();
  } finally {
    projectTask = false;
    $('#dialog-content').inert = false;
    // Close only its own "Saving" note, not a window the task opened (such as a recovery preview).
    if (owned && $('#dialog').open && $('#project-task-note')) closeDialog();
  }
}
async function saveCurrentProject(includeBlank = false, versionName?: string) {
  CanvasTools.resolve();
  await flush();
  const p = DM.validateProject(DM.clone(project));
  // Skip a new empty workspace, but preserve edits to explicitly saved/imported templates.
  if (!includeBlank && !p.items.length && p.name === 'Untitled sheet') {
    const saved = await desktop.queryLibrary({ scope: 'projects', id: p.id, limit: 1 });
    if (!saved.unreadable && !saved.total) return null;
  }
  const thumbnail = await projectThumbnail(p).catch(() => null);
  await desktop.saveProject({ project: p, thumbnail, ...(versionName ? { versionName } : {}) });
  return { project: p, thumbnail };
}
// Saving (clarity remake B): every change is saved, so there is no Save. The save line under the
// sheet name says when, and opens the sheet's versions, where you keep one with a name. Ctrl+S
// opens it too.
const Versions = (() => {
  let savedAt = 0;
  const ago = (ms: number) => {
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min} min ago`;
    return 'at ' + new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  };
  function paint() {
    const s = $('#save-status');
    if (!s || s.classList.contains('saving') || s.classList.contains('error')) return;
    s.innerHTML = `<i></i>Saved ${savedAt ? ago(savedAt) : 'locally'}${icon('chev')}`;
  }
  function saved() {
    savedAt = Date.now();
    paint();
  }
  setInterval(paint, 30000);
  function menu() {
    return $('#versions-menu');
  }
  async function list() {
    const box = $('#version-list');
    if (!box) return;
    const id = project.id;
    const [latest, history] = await Promise.all([
      desktop.queryLibrary({ scope: 'projects', id, limit: 1 }),
      desktop.queryLibrary({ scope: 'history', projectId: id, sort: 'updated', limit: 5 })
    ]);
    if (project.id !== id || !$('#version-list')) return;
    const rows = [...latest.entries, ...history.entries.filter((h: any) => !h.deleted)].slice(0, 5);
    box.innerHTML = rows.length
      ? rows
          .map(
            (r: any) =>
              `<div class="ver${r.versionName ? ' named' : ''}"><i></i><span class="grow">${r.versionName ? `<b>${E(r.versionName)}</b>` : 'Saved'}</span><small>${E(projectDate(r.modified || r.updated))}</small></div>`
          )
          .join('')
      : '<p class="hint">No versions yet. Keep one to come back to this sheet as it is now.</p>';
  }
  function open() {
    const m = menu();
    closeMenus(m);
    m.innerHTML = `<div class="ver-head"><b>Every change is saved</b><small>Decals saves this sheet as you work. Keep a version to come back to it as it is now.</small></div><form class="ver-name" id="version-form"><input id="version-name" maxlength="80" placeholder="Name it, e.g. Before the new sponsor" aria-label="Version name"><button class="primary" id="version-keep">Keep</button></form><hr><div id="version-list" class="ver-list"><p class="hint">Loading…</p></div><hr><button role="menuitem" id="versions-all">${icon('history')}<span>All versions<small>In the Workshop, where you can open one</small></span></button>`;
    m.hidden = false;
    $('#save-status').setAttribute('aria-expanded', 'true');
    $('#version-form').onsubmit = (e: Event) => {
      e.preventDefault();
      keep($('#version-name').value).catch(fail);
    };
    $('#versions-all').onclick = () => {
      closeMenus();
      Workshop.show({ sheet: project.id });
    };
    $('#version-name').focus();
    list().catch(() => {});
  }
  function toggle() {
    if (menu().hidden) open();
    else closeMenus();
  }
  async function keep(name: string) {
    if (projectTask) return;
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, 80);
    await projectRun(() => saveCurrentProject(true, clean || undefined));
    closeMenus();
    toast(clean ? `Kept as a version: “${clean}”.` : 'Kept as a version.');
    Workshop.render();
  }
  return { paint, saved, open, toggle, keep };
})();
async function exportEditableProject(entry = null) {
  await sheetExportDialog(entry ? [entry] : undefined);
}
async function switchProject(
  incoming: unknown,
  { recovered = false, imported = false }: { recovered?: boolean; imported?: boolean } = {}
) {
  const next = DM.validateProject(incoming);
  Art.inspectItems(next.items);
  if (recovered) {
    next.id = DM.uid();
    next.name = (next.name + ' · recovered').slice(0, 160);
    next.updated = new Date().toISOString();
  }
  if (imported) {
    next.id = DM.uid();
    next.updated = new Date().toISOString();
  }
  await Art.loadFonts(next.fonts);
  await saveCurrentProject();
  if (imported || recovered || next.items.length || next.name !== 'Untitled sheet')
    await desktop.saveProject({ project: next, thumbnail: await projectThumbnail(next).catch(() => null) });
  const previous = { project, page, selected, undoSteps, future };
  project = next;
  page = 0;
  selected = new Set();
  undoSteps = [];
  future = [];
  changed();
  try {
    await flush();
  } catch (e) {
    ({ project, page, selected, undoSteps, future } = previous);
    changed();
    render();
    throw e;
  }
  closeDialog();
  render();
  Workshop.hide();
  toast(
    recovered
      ? 'Opened a recovered copy. Your other sheets and decal library are kept.'
      : imported
        ? 'Imported an independent copy into your sheets.'
        : 'Opened ' + next.name + '.'
  );
}
async function openProjectEntry(entry: any) {
  await projectRun(async () => {
    const data = await desktop.readProject(entry, true);
    await switchProject(data.project);
  });
}
async function newProject() {
  await projectRun(() => switchProject(DM.project()));
}
function sheetRow(p: SheetProject, source: Record<string, any> = {}) {
  return {
    ...source,
    id: p.id,
    name: p.name,
    pages: p.pages,
    added: p.added,
    updated: p.updated || source.modified,
    meta:
      p.pages +
      ' ' +
      DM.pageFormat(p).label +
      ' ' +
      (p.pages === 1 ? 'page' : 'pages') +
      ' · ' +
      (p.count ?? p.items.length) +
      ' decals · 1:' +
      p.scale
  };
}
async function sheetEntries(
  args: { search?: string; offset?: number; limit?: number; [field: string]: any } = {}
) {
  const includeCurrent =
      !args.search ||
      project.name.normalize('NFKC').toLowerCase().includes(args.search.normalize('NFKC').toLowerCase()),
    offset = args.offset || 0,
    limit = args.limit || 48;
  const result = await desktop.queryLibrary({
    ...args,
    scope: 'projects',
    excludeId: project.id,
    offset: Math.max(0, offset - (includeCurrent ? 1 : 0)),
    limit: limit - (includeCurrent && offset === 0 ? 1 : 0)
  });
  const entries = result.entries.map((e: SheetProject & Record<string, any>) => sheetRow(e, e));
  if (includeCurrent && offset === 0)
    entries.unshift(sheetRow({ ...project, count: project.items.length }, { current: true }));
  return { ...result, total: result.total + (includeCurrent ? 1 : 0), entries };
}
// Saved sheets carry the thumbnail made when they were saved. Only the current sheet, imported
// sheets without one and unsaved rows are rendered here.
async function sheetThumbnail(e: Record<string, any>) {
  if (!e.current && !e.project && e.file) {
    const stored = await desktop.projectThumbnail(e).catch(() => null);
    if (stored) return stored;
  }
  return projectThumbnail(await loadSheetRow(e));
}
function sheetPreview(e: Record<string, any>) {
  return Library.thumbnail('sheet:' + (e.stamp || project.id + ':' + project.updated), () =>
    sheetThumbnail(e)
  );
}
async function loadSheetRow(e: Record<string, any>) {
  const p = e.current
    ? DM.validateProject(project)
    : e.project
      ? DM.validateProject(e.project)
      : DM.validateProject((await desktop.readProject(e)).project);
  Art.inspectItems(p.items);
  return p;
}
async function sheetPreviews(
  session: {
    selected?: () => any[];
    pageChoices?: Map<any, any>;
    render?: () => void;
    refresh?: () => Promise<void>;
    alive?: () => any;
    watchPreviews: any;
    thumbnail?: (e: { thumbnail: unknown }) => void;
  },
  _entries: { id: string; name: string; pages: number; added: string; updated: any; meta: string }[]
) {
  session.watchPreviews(sheetThumbnail);
}

async function sheetExportDialog(
  selected = [sheetRow({ ...project, count: project.items.length }, { current: true })]
) {
  return collectionBrowser({
    title: 'Export a Sheet',
    subtitle: 'Choose sheets and pages. Selection stays checked when you change pages.',
    kind: 'sheets',
    query: sheetEntries,
    preview: sheetPreview,
    selected,
    pages: true,
    max: 100,
    selectionLimit: 100,
    commitLabel: 'Export',
    note: 'Maximum 100 sheets and 160 MB per file. All pages are included unless you choose specific pages.',
    commit: async (entries: any[], pageChoices: { get: (arg0: any) => any }) => {
      if (entries.some((e: { current: any }) => e.current)) await saveCurrentProject(true);
      const file = await desktop.exportLibrary({
        kind: 'sheets',
        entries: entries.map((e: { id: any }) => ({ ...e, pagesSelected: pageChoices.get(e.id) })),
        current: entries.some((e: { current: any }) => e.current) ? DM.clone(project) : undefined,
        name: entries.length === 1 ? entries[0].name : 'My sheet collection'
      });
      toast(file ? 'Editable sheet exported.' : 'Sheet export cancelled. Your saved sheets are kept.');
      return !!file;
    }
  });
}
async function sheetImportDialog(raw: any) {
  const sheets = SheetFiles.read(raw);
  for (const p of sheets) Art.inspectItems(p.items);
  // Incoming IDs are not selection keys: a collection may contain independent copies.
  const entries = sheets.map((p, n) => ({ ...sheetRow(p, { project: p }), id: 'incoming-' + n }));
  const session = collectionBrowser({
    title: 'Import a Sheet',
    subtitle: 'Choose sheets to add to your library. Your current work stays open.',
    kind: 'sheets',
    entries,
    selected: entries.map(e => e.id),
    pages: true,
    load: loadSheetRow,
    max: 100,
    commitLabel: 'Import',
    note: 'Imported sheets become independent copies. All pages are included unless you choose specific pages.',
    commit: async (chosen: any[], pageChoices: { get: (arg0: any) => any }) => {
      const incoming = chosen.map((e: { project: unknown; id: any; pages: any }) =>
        SheetFiles.pages(e.project, pageChoices.get(e.id) || Array.from({ length: e.pages }, (_, n) => n))
      );

      await flush();
      await desktop.importProjects(incoming);
      toast('Imported ' + incoming.length + ' sheet(s) into the Workshop.');
      return true;
    }
  });
  sheetPreviews(session, entries).catch(fail);
}
async function recoveryPreview(entry: any) {
  await projectRun(async () => {
    const data = await desktop.readProject(entry),
      p = DM.validateProject(data.project);
    Art.inspectItems(p.items);
    const thumbnail = await projectThumbnail(p);
    Messages.decide({
      title: 'Recover this sheet?',
      sub: p.name,
      kind: 'restore',
      icon: 'history',
      body: `<div class="recovery-preview"><img src="${E(thumbnail)}" alt="Recovered sheet preview"><div><p><strong>${p.count ?? p.items.length} decals · ${p.pages} ${E(DM.pageFormat(p).label)} ${p.pages === 1 ? 'page' : 'pages'}</strong></p><p class="hint">${E(projectDate(p.updated))}</p></div></div>`,
      will: ['A separate recovered copy opens'],
      safe: ['Your current sheet is saved first', 'Your library and preferences'],
      buttons:
        '<button data-action="projects">Back to the Workshop</button><button id="recover-project" class="primary">Open recovered copy</button>'
    });
    // Keep the reviewed snapshot in memory: rotating workspace backup filenames cannot change it.
    $('#recover-project').onclick = () => projectRun(() => switchProject(p, { recovered: true })).catch(fail);
  });
}
