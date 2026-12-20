// Help & Guides, as in SlotForge Anvil and Frame (their src/help.ts): a window with a start page,
// topics grouped like the app, search, and an article for every tool; and the Help drawer, with the
// article for the tool in use while the sheet stays in view (F1). The articles are in
// help-articles.ts. The app tells Help how to open a tool and which first steps are done
// (Help.configure). The window uses it as the global Help; the tests require the built help.js.
/** One help article. */
interface HelpArticle {
  id: string;
  title: string;
  /** One line in plain words. */
  note: string;
  /** Extra search words. */
  words: string;
  /** Ids of the articles it leads to. */
  related?: string[];
  /** What its "Open" button opens (Help.configure's openTool), and the button's words. */
  tool?: string;
  toolLabel?: string;
  /** HTML. */
  body: string;
}
interface HelpGroup {
  id: string;
  title: string;
  words: string;
  topics: HelpArticle[];
}
type HelpTopic = HelpArticle & { group: HelpGroup };
interface HelpOptions {
  openTool?(tool: string): void;
  /** For each first step, whether it is done (null when there is nothing to tell). */
  done?(): boolean[] | null;
  /** Called when the window opens or closes, and when the drawer does. */
  changed?(): void;
}

var Help = ((groups: HelpGroup[]) => {
  'use strict';
  const esc = (s: unknown) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
    );
  const plain = (s: unknown) =>
    String(s ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&[a-z#0-9]+;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const normal = (s: unknown) =>
    plain(s)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  const ALL: HelpTopic[] = groups.flatMap(g => g.topics.map(t => ({ ...t, group: g })));
  const byId = new Map(ALL.map(t => [t.id, t]));
  const INDEX = ALL.map(t => ({
    t,
    title: normal(t.title),
    key: normal(`${t.title} ${t.note} ${t.words} ${t.body} ${t.group.title}`)
  }));

  function search(q: string): HelpTopic[] {
    const n = normal(q),
      terms = n.split(' ').filter(Boolean);
    if (!terms.length) return [];
    return INDEX.filter(x => terms.every(w => x.key.includes(w)))
      .map(x => ({
        t: x.t,
        score: x.title === n ? 3 : x.title.includes(n) ? 2 : terms.some(w => x.title.includes(w)) ? 1 : 0
      }))
      .sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title))
      .map(x => x.t);
  }
  function marked(text: string, q: string): string {
    const terms = normal(q)
      .split(' ')
      .filter(w => w.length > 1)
      .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!terms.length) return esc(text);
    return String(text)
      .split(new RegExp(`(${terms.join('|')})`, 'gi'))
      .map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)))
      .join('');
  }
  function snippet(t: HelpTopic, q: string): string {
    const text = plain(`${t.note}. ${t.body}`),
      terms = normal(q).split(' ').filter(Boolean),
      at = Math.max(0, terms.map(w => text.toLowerCase().indexOf(w)).find(n => n >= 0) ?? 0),
      from = Math.max(0, at - 50);
    return (from ? '…' : '') + text.slice(from, from + 150) + (from + 150 < text.length ? '…' : '');
  }

  // The start page's steps: title, line, and the article each one opens.
  const FIRST_STEPS: [string, string, string][] = [
    [
      'Add your artwork',
      'Image on the tool rail, a logo dropped on the sheet, or text and numbers.',
      'import'
    ],
    ['Check it on the car', 'The Car page: drag each decal onto the car and size it there.', 'car-page'],
    [
      'Arrange the sheet',
      'The Layout tab: align, repeat and pack the decals onto the paper.',
      'auto-arrange'
    ],
    ['Print a test sheet', 'Print & share → Test print, on plain paper at 100 %.', 'test-print'],
    ['Print on decal paper', 'Print & share → Print on decal paper: save the PDF.', 'decal-paper']
  ];

  let opts: HelpOptions = {};
  const state = { topic: 'home', query: '', open: new Set<string>(), recent: [] as string[], here: '' };
  const drawer: { topic: string; query: string; el: HTMLElement | null } = { topic: '', query: '', el: null };
  let box: HTMLDialogElement | null = null;
  const seen = (id: string) => {
    if (byId.has(id)) state.recent = [id, ...state.recent.filter(x => x !== id)].slice(0, 12);
  };

  function rail() {
    const cur = state.query ? '' : state.topic;
    return `<button type="button" class="help-topic help-start" data-help="home"${cur === 'home' ? ' aria-current="page"' : ''}>Help home</button>${groups
      .map(g => {
        const has = g.topics.some(t => t.id === cur);
        return `<details class="help-group" data-help-group="${g.id}"${has || state.open.has(g.id) ? ' open' : ''}><summary>${esc(g.title)}<em>${g.topics.length}</em></summary>${g.topics
          .map(
            t =>
              `<button type="button" class="help-topic" data-help="${t.id}"${t.id === cur ? ' aria-current="page"' : ''}>${esc(t.title)}${t.id === state.here ? '<span class="help-herek">here</span>' : ''}</button>`
          )
          .join('')}</details>`;
      })
      .join('')}`;
  }

  function home() {
    const flags = opts.done?.() ?? null,
      steps = FIRST_STEPS.map(([t, line, id], i): [string, string, boolean, string] => [
        t,
        line,
        !!flags?.[i],
        id
      ]),
      done = flags ? steps.filter(s => s[2]).length : 0,
      next = flags ? steps.findIndex(s => !s[2]) : -1;
    const recent = state.recent.filter(id => byId.has(id)).slice(0, 6);
    return `<div class="help-home">
      <section class="help-startcard"><span class="help-k">Start here${flags ? ` · ${done} of ${steps.length} done` : ''}</span><h3 tabindex="-1">Your first decal sheet, step by step</h3>
        ${flags ? `<div class="help-progress" role="progressbar" aria-label="Your first decal sheet" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${done}"><span style="width:${(done / steps.length) * 100}%"></span></div>` : ''}
        <ol class="help-steps">${steps.map(([t, line, ok, id], i) => `<li class="${ok ? 'done' : i === next ? 'next' : ''}"><button type="button" data-help="${id}"><i>${ok ? '✓ Done' : i === next ? 'Next' : `Step ${i + 1}`}</i><b>${esc(t)}</b><small>${esc(line)}</small></button></li>`).join('')}</ol>
        <button type="button" class="ghost small" data-help="first-sheet">Read the whole guide →</button></section>
      ${recent.length ? `<div><span class="help-k">You read lately</span><div class="help-related">${recent.map(id => `<button class="help-chip" type="button" data-help="${id}">${esc(byId.get(id)!.title)} →</button>`).join('')}</div></div>` : ''}
      <div><span class="help-k">Browse by part of Decals · ${ALL.length} articles</span><div class="help-tiles">${groups
        .filter(g => g.topics.length)
        .map(
          g =>
            `<button type="button" class="help-tile" data-help="${g.topics[0].id}"><b>${esc(g.title)}</b><em>${g.topics.length}</em><small>${esc(g.words)}</small></button>`
        )
        .join('')}</div></div>
    </div>`;
  }

  // An article, in the window (full) or in the drawer.
  function article(t: HelpTopic, full: boolean): string {
    const i = ALL.indexOf(t),
      prev = ALL[i - 1],
      next = ALL[i + 1];
    const step = (x: HelpTopic | undefined, dir: 'prev' | 'next') =>
      x
        ? `<button type="button" class="help-step ${dir}" data-help="${x.id}"><small>${dir === 'prev' ? '← Before' : 'Next →'}</small>${esc(x.title)}</button>`
        : '<span></span>';
    const related = (t.related ?? []).filter(id => byId.has(id) && id !== t.id);
    return `<article class="help-article"><div class="help-crumb">Help / ${esc(t.group.title)}</div><h3 tabindex="-1">${esc(t.title)}</h3>
      ${t.id === state.here ? '<span class="help-here">About what you are doing</span>' : ''}
      <div class="help-plain"><b>In plain words</b><p>${t.note}</p></div>
      <div class="help-body">${t.body}</div>
      ${t.tool ? `<div class="help-actions"><button class="primary small" type="button" data-help-tool="${esc(t.tool)}">${esc(t.toolLabel || 'Open it')} ↗</button></div>` : ''}
      ${related.length ? `<span class="help-k">Related guides</span><div class="help-related">${related.map(id => `<button class="help-chip" type="button" data-help="${id}">${esc(byId.get(id)!.title)} →</button>`).join('')}</div>` : ''}
      ${full ? `<nav class="help-nextprev">${step(prev, 'prev')}${step(next, 'next')}</nav>` : ''}</article>`;
  }

  function hits(query: string): string {
    const list = search(query);
    return `<div class="help-crumb">Help / Search</div><h3 tabindex="-1">Find an answer</h3><p class="help-muted" role="status">${list.length} ${list.length === 1 ? 'article' : 'articles'} matching “${esc(query)}”</p>
      ${list.map(t => `<button type="button" class="help-hit" data-help="${t.id}"><strong>${marked(t.title, query)}</strong><small>${esc(t.group.title)}</small><span>${marked(snippet(t, query), query)}</span></button>`).join('') || '<p class="help-muted">Try other words, or browse the topics on the left.</p>'}`;
  }

  // An "Open …" button: close Help (the window and the drawer), then open the tool.
  function useTool(tool: string) {
    box?.close();
    closeDrawer();
    opts.openTool?.(tool);
  }

  // ---- the window
  function draw(focus = false) {
    if (!box) return;
    box.querySelector('.help-rail')!.innerHTML = rail();
    const r = box.querySelector('.help-reader') as HTMLElement,
      t = byId.get(state.topic);
    r.innerHTML = state.query.trim() ? hits(state.query) : t ? article(t, true) : home();
    r.scrollTop = 0;
    if (focus) (r.querySelector('h3') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function go(id: string) {
    state.query = '';
    (box!.querySelector('[data-help-search]') as unknown as HTMLInputElement).value = '';
    state.topic = byId.has(id) ? id : 'home';
    seen(state.topic);
    draw(true);
  }
  function build() {
    box = document.createElement('dialog');
    box.className = 'help-dialog';
    box.id = 'help-window';
    box.setAttribute('aria-label', 'Help and Guides');
    box.innerHTML = `<section class="help-hub"><header class="help-header"><div class="help-heading"><span class="help-k">SlotForge Decals</span><h2>Help &amp; Guides</h2><p>From your artwork to decals on the car.</p></div>
      <label class="help-search"><span class="help-k">Find an answer</span><input type="search" data-help-search maxlength="200" placeholder="Search Help, such as white ink or warp"></label>
      <button type="button" class="ghost icon-only help-close" aria-label="Close Help" title="Close (Esc)">✕</button></header>
      <div class="help-shell"><nav class="help-rail" aria-label="Help topics"></nav><div class="help-reader"></div></div></section>`;
    (box.querySelector('.help-close') as HTMLElement).onclick = () => box!.close();
    box.addEventListener('close', () => opts.changed?.());
    box.addEventListener('click', e => {
      if (e.target === box) return box!.close();
      const b = (e.target as Element).closest('[data-help],[data-help-tool]') as HTMLElement | null;
      if (!b) return;
      if (b.dataset.helpTool) return useTool(b.dataset.helpTool);
      go(b.dataset.help!);
    });
    box.addEventListener(
      'toggle',
      e => {
        const g = (e.target as Element).closest?.('[data-help-group]') as HTMLDetailsElement | null;
        if (g) g.open ? state.open.add(g.dataset.helpGroup!) : state.open.delete(g.dataset.helpGroup!);
      },
      true
    );
    box.querySelector('[data-help-search]')!.addEventListener('input', e => {
      state.query = (e.target as unknown as HTMLInputElement).value;
      draw();
    });
    document.body.append(box);
  }
  /** Opens the window at an article (or 'home'; none: where it was), marking `here` as the one for what is in use. */
  function open(id?: string, here: string = state.here) {
    closeDrawer();
    if (!box) build();
    state.here = here;
    if (id) {
      state.query = '';
      (box!.querySelector('[data-help-search]') as unknown as HTMLInputElement).value = '';
      state.topic = byId.has(id) ? id : 'home';
      seen(state.topic);
    }
    draw();
    if (!box!.open) box!.showModal();
    (box!.querySelector(state.query ? '[data-help-search]' : '.help-reader h3') as HTMLElement | null)?.focus(
      {
        preventScroll: true
      }
    );
    opts.changed?.();
  }

  // ---- the drawer
  function drawDrawer(focus = false) {
    const body = drawer.el!.querySelector('.help-dbody') as HTMLElement,
      t = byId.get(drawer.topic);
    body.innerHTML = drawer.query.trim()
      ? hits(drawer.query)
      : t
        ? article(t, false)
        : '<p class="help-muted">No help for this yet. Open Help for every guide.</p>';
    body.scrollTop = 0;
    if (focus) (body.querySelector('h3') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function buildDrawer() {
    const el = (drawer.el = document.createElement('aside'));
    el.className = 'help-drawer';
    el.id = 'help-drawer';
    el.setAttribute('aria-label', 'Help for what you are doing');
    el.hidden = true;
    el.innerHTML = `<header class="help-dhead"><label class="help-dsearch"><span class="help-k">Search Help</span><input type="search" data-help-dsearch maxlength="200" placeholder="Search Help"></label><button type="button" class="help-key" data-help-dclose title="Close (Esc)">Esc</button></header>
      <div class="help-dbody"></div>
      <footer class="help-dfoot"><span><kbd>F1</kbd> help for what you are doing</span><button type="button" class="small help-dopen" data-help-dfull>Open in Help ↗</button></footer>`;
    el.addEventListener('click', e => {
      if ((e.target as Element).closest('[data-help-dclose]')) return closeDrawer();
      if ((e.target as Element).closest('[data-help-dfull]'))
        return open(drawer.query.trim() ? 'home' : drawer.topic || 'home');
      const tool = (e.target as Element).closest('[data-help-tool]') as HTMLElement | null;
      if (tool) return useTool(tool.dataset.helpTool!);
      const b = (e.target as Element).closest('[data-help]') as HTMLElement | null;
      if (!b) return;
      drawer.query = '';
      (el.querySelector('[data-help-dsearch]') as unknown as HTMLInputElement).value = '';
      drawer.topic = b.dataset.help!;
      seen(drawer.topic);
      drawDrawer(true);
    });
    el.querySelector('[data-help-dsearch]')!.addEventListener('input', e => {
      drawer.query = (e.target as unknown as HTMLInputElement).value;
      drawDrawer();
    });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeDrawer();
      }
    });
    document.body.append(el);
  }
  function openDrawer(id: string) {
    if (!drawer.el) buildDrawer();
    state.here = id;
    drawer.topic = id;
    drawer.query = '';
    (drawer.el!.querySelector('[data-help-dsearch]') as unknown as HTMLInputElement).value = '';
    seen(id);
    drawer.el!.hidden = false;
    document.body.classList.add('help-drawer-open');
    drawDrawer(true);
    opts.changed?.();
  }
  function closeDrawer() {
    if (!drawer.el || drawer.el.hidden) return;
    drawer.el.hidden = true;
    document.body.classList.remove('help-drawer-open');
    opts.changed?.();
  }

  return {
    GROUPS: groups,
    TOPICS: ALL,
    FIRST_STEPS,
    search,
    has: (id: string) => byId.has(id),
    title: (id: string) => byId.get(id)?.title || '',
    /** An article's line in plain words (HTML). */
    note: (id: string) => byId.get(id)?.note || '',
    configure(next: HelpOptions) {
      opts = next;
    },
    open,
    openDrawer,
    closeDrawer,
    /** F1: the drawer for what is in use, or closes it again. */
    toggleDrawer(id: string) {
      if (drawer.el && !drawer.el.hidden) closeDrawer();
      else openDrawer(id);
    },
    /** While the drawer is open it follows what is in use. */
    follow(id: string) {
      if (drawer.el && !drawer.el.hidden && id && id !== state.here && !drawer.query.trim()) openDrawer(id);
    },
    get drawerOpen() {
      return !!drawer.el && !drawer.el.hidden;
    },
    get windowOpen() {
      return !!box?.open;
    }
  };
})(typeof module === 'object' ? require('./help-articles.js') : HELP_GROUPS);
if (typeof module === 'object') module.exports = Help;
