// Arranging decals on a sheet: select, repeat in a grid, align, space, fill, auto-arrange, mirror and
// move pages. Pure calculation: every function takes a sheet and returns a changed copy. The window
// uses it as the global Layout; the tests require('../renderer/layout.js'), built from this file.
// The choices the Layout tab offers; the functions also check them, since they come from the page.
type LayoutAxis = 'x' | 'y';
type LayoutEdge = 'start' | 'center' | 'end';
type LayoutAlignTo = 'selection' | 'page' | 'margins';
type LayoutScope = 'all' | 'page' | 'selection';
type LayoutOrder = 'largest' | 'layers' | 'name';
var Layout = ((DM: DMApi) => {
  'use strict';
  type Ids = Iterable<string>;
  /** What a repeat or fill made: the new sheet and the ids of the copies (the grid includes the originals). */
  type Copies = { project: SheetProject; ids: string[]; added: number };
  function selection(p: SheetProject, ids: Ids, min = 1, unlocked = false): SheetItem[] {
    const wanted = new Set(ids),
      list = p.items.filter(i => wanted.has(i.id));
    if (list.length < min)
      throw Error(min === 1 ? 'Select at least one decal.' : `Select at least ${min} decals.`);
    if (list.some(i => i.page !== list[0].page)) throw Error('Select decals on the same page.');
    if (unlocked && list.some(i => i.locked))
      throw Error('Unlock all selected decals before arranging them.');
    return list;
  }
  function gridPlan(
    p: SheetProject,
    ids: Ids,
    options: { rows: unknown; columns: unknown; gapX: unknown; gapY: unknown }
  ) {
    const sources = selection(p, ids),
      b = DM.union(sources),
      rows = DM.number(options.rows, 1, 100, 'Rows'),
      columns = DM.number(options.columns, 1, 100, 'Columns'),
      gapX = DM.number(options.gapX, 0, 100, 'Horizontal gap'),
      gapY = DM.number(options.gapY, 0, 100, 'Vertical gap');
    if (!Number.isInteger(rows) || !Number.isInteger(columns))
      throw Error('Rows and columns must be whole numbers.');
    if (rows * columns < 2)
      throw Error('Choose at least two cells. The first cell is your original selection.');
    const added = (rows * columns - 1) * sources.length;
    if (p.items.length + added > 2000)
      throw Error('A project supports up to 2,000 decals. Reduce the rows or columns.');
    const width = columns * b.w + (columns - 1) * gapX,
      height = rows * b.h + (rows - 1) * gapY,
      s = DM.size(p),
      m = p.margin;
    if (
      b.x < m - 0.00001 ||
      b.y < m - 0.00001 ||
      b.x + width > s.w - m + 0.00001 ||
      b.y + height > s.h - m + 0.00001
    )
      throw Error(
        'This grid extends beyond the printable margins. Reduce its rows, columns or gaps, or move the original selection toward the top left.'
      );
    return { sources, bounds: b, rows, columns, gapX, gapY, width, height, added };
  }
  function grid(p: SheetProject, ids: Ids, options: Parameters<typeof gridPlan>[2]): Copies {
    const plan = gridPlan(p, ids, options),
      out = DM.clone(p),
      selected = plan.sources.map(i => i.id);
    for (let row = 0; row < plan.rows; row++)
      for (let col = 0; col < plan.columns; col++) {
        if (row === 0 && col === 0) continue;
        for (const source of plan.sources) {
          const i = DM.clone(source);
          i.id = DM.uid();
          i.x += col * (plan.bounds.w + plan.gapX);
          i.y += row * (plan.bounds.h + plan.gapY);
          i.locked = false;
          delete i.carPositions;
          out.items.push(i);
          selected.push(i.id);
        }
      }
    return { project: out, ids: selected, added: plan.added };
  }
  // The box decals align to: the selection itself, the whole page, or the printable area inside
  // the margins. Aligning to the page or margins works for a single decal too.
  function alignBox(p: SheetProject, list: SheetItem[], to: string): Box {
    const s = DM.size(p),
      m = p.margin;
    if (to === 'page') return { x: 0, y: 0, w: s.w, h: s.h };
    if (to === 'margins') return { x: m, y: m, w: s.w - 2 * m, h: s.h - 2 * m };
    if (to !== 'selection') throw Error('Invalid alignment target.');
    return DM.union(list);
  }
  function align(
    p: SheetProject,
    ids: Ids,
    axis: LayoutAxis,
    edge: LayoutEdge,
    to: LayoutAlignTo = 'selection'
  ): SheetProject {
    if (!['x', 'y'].includes(axis) || !['start', 'center', 'end'].includes(edge))
      throw Error('Invalid alignment.');
    const out = DM.clone(p),
      list = selection(out, ids, to === 'selection' ? 2 : 1, true),
      b = alignBox(out, list, to),
      size = axis === 'x' ? 'w' : 'h',
      factor = { start: 0, center: 0.5, end: 1 }[edge],
      target = b[axis] + b[size] * factor;
    for (const i of list) {
      const ib = DM.bounds(i);
      i[axis] += target - ib[axis] - ib[size] * factor;
    }
    return out;
  }
  function distribute(p: SheetProject, ids: Ids, axis: LayoutAxis): SheetProject {
    if (!['x', 'y'].includes(axis)) throw Error('Invalid distribution.');
    const out = DM.clone(p),
      list = selection(out, ids, 3, true).sort((a, b) => DM.bounds(a)[axis] - DM.bounds(b)[axis]),
      size = axis === 'x' ? 'w' : 'h',
      boxes = list.map(DM.bounds);
    const first = boxes[0],
      last = boxes.at(-1),
      gap =
        (last![axis] + last![size] - first[axis] - boxes.reduce((s, b) => s + b[size], 0)) /
        (list.length - 1);
    if (gap < -0.00001)
      throw Error('Not enough space for equal gaps. Move the two outer decals farther apart first.');
    let position = first[axis] + first[size] + Math.max(0, gap);
    for (let n = 1; n < list.length - 1; n++) {
      list[n][axis] += position - boxes[n][axis];
      position += boxes[n][size] + Math.max(0, gap);
    }
    return out;
  }
  // Exact spacing: the first decal (left-most or top-most) stays; the others follow it in order,
  // each the given gap after the previous one, measured between their outlines.
  function space(p: SheetProject, ids: Ids, axis: LayoutAxis, gapValue: unknown): SheetProject {
    if (!['x', 'y'].includes(axis)) throw Error('Invalid spacing direction.');
    const gap = DM.number(gapValue, 0, 200, 'Spacing'),
      out = DM.clone(p),
      list = selection(out, ids, 2, true).sort((a, b) => DM.bounds(a)[axis] - DM.bounds(b)[axis]),
      size = axis === 'x' ? 'w' : 'h';
    let position = DM.bounds(list[0])[axis] + DM.bounds(list[0])[size] + gap;
    for (const i of list.slice(1)) {
      const b = DM.bounds(i);
      i[axis] += position - b[axis];
      position += b[size] + gap;
    }
    const s = DM.size(p),
      end = position - gap;
    if (end > (axis === 'x' ? s.w : s.h) - p.margin + 0.00001)
      throw Error('At this spacing the decals run past the margin. Use a smaller gap or move the first one.');
    return out;
  }
  // The most columns and rows of the selection that fit between it and the margins.
  function maxGrid(
    p: SheetProject,
    ids: Ids,
    gapXValue: unknown,
    gapYValue: unknown
  ): { columns: number; rows: number } {
    const sources = selection(p, ids),
      b = DM.union(sources),
      s = DM.size(p),
      m = p.margin,
      gapX = DM.number(gapXValue, 0, 100, 'Horizontal gap'),
      gapY = DM.number(gapYValue, 0, 100, 'Vertical gap'),
      fit = (room: number, cell: number, gap: number) =>
        Math.max(1, Math.min(100, Math.floor((room + gap + 0.00001) / (cell + gap))));
    return { columns: fit(s.w - m - b.x, b.w, gapX), rows: fit(s.h - m - b.y, b.h, gapY) };
  }
  // Fill the free space of the selection's page with copies of the selection, keeping the
  // cutting gap from everything already there. Copies keep the selection's internal layout.
  function fill(p: SheetProject, ids: Ids, limit = 400): Copies & { copies: number } {
    const out = DM.clone(p),
      sources = selection(out, ids),
      page = sources[0].page,
      b = DM.union(sources),
      block = DM.item('rect', { x: b.x, y: b.y, w: b.w, h: b.h }),
      // Each decal measured once, as a plain box. Rows above a copy never free up again, so the
      // next search starts at the row the last copy went into.
      others = out.items
        .filter(i => i.page === page)
        .map(i => DM.item('rect', { ...DM.bounds(i), rotation: 0 })),
      added: string[] = [];
    let row = 0;
    while (out.items.length + sources.length <= 2000 && added.length < limit * sources.length) {
      const spot = DM.freeSpot(block, out, others, row);
      if (!spot) break;
      row = spot.y;
      const box = DM.item('rect', { x: spot.x, y: spot.y, w: b.w, h: b.h, page });
      for (const source of sources) {
        const i = DM.clone(source);
        i.id = DM.uid();
        i.x += spot.x - b.x;
        i.y += spot.y - b.y;
        i.locked = false;
        delete i.carPositions;
        out.items.push(i);
        added.push(i.id);
      }
      others.push(box);
    }
    return { project: out, ids: added, copies: added.length / sources.length, added: added.length };
  }
  // Auto-arrange with choices: which decals move (this page, all pages or the selection), in which
  // order, and whether a decal and its mirrored copy stay side by side. Locked decals and decals
  // outside the scope stay where they are. Nothing is resized.
  function pack(
    p: SheetProject,
    options: {
      scope?: LayoutScope;
      order?: LayoutOrder;
      page?: number;
      ids?: Ids;
      pairs?: boolean;
    } = {}
  ): { project: SheetProject; moved: number; pages: number } {
    const scope = options.scope || 'all',
      order = options.order || 'largest',
      current = options.page || 0;
    if (!['all', 'page', 'selection'].includes(scope)) throw Error('Invalid arrange scope.');
    if (!['largest', 'layers', 'name'].includes(order)) throw Error('Invalid arrange order.');
    const out = DM.clone(p),
      s = DM.size(out),
      m = out.margin,
      g = out.gap,
      wanted = new Set(options.ids || []);
    const moves = (i: SheetItem) =>
      !i.locked &&
      (scope === 'all' || (scope === 'page' ? i.page === current : wanted.has(i.id) && i.page === current));
    let movable = out.items.filter(moves);
    if (!movable.length)
      throw Error(
        scope === 'selection'
          ? 'Select unlocked decals to arrange.'
          : 'There are no unlocked decals to arrange.'
      );
    const areas = new Map(movable.map(i => [i, DM.bounds(i).w * DM.bounds(i).h])),
      index = new Map(out.items.map((i, n) => [i, n]));
    if (order === 'largest')
      movable.sort((a, b) => areas.get(b)! - areas.get(a)! || index.get(a)! - index.get(b)!);
    if (order === 'name')
      movable.sort((a, b) =>
        String(a.name || '').localeCompare(String(b.name || ''), undefined, {
          numeric: true,
          sensitivity: 'base'
        })
      );
    if (options.pairs) {
      // A mirrored copy ("Name (mirrored)") follows its original directly.
      const copies = movable.filter(i => / \(mirrored\)$/.test(i.name || ''));
      for (const c of copies) {
        const original = movable.find(i => i !== c && i.name === c.name.replace(/ \(mirrored\)$/, ''));
        if (!original) continue;
        movable.splice(movable.indexOf(c), 1);
        movable.splice(movable.indexOf(original) + 1, 0, c);
      }
    }
    // Each page keeps its obstacles and its sorted candidate edges, updated as decals land, so a
    // placement only looks at the obstacles in its own row. Same positions as trying every
    // candidate against every obstacle, far fewer checks (300 decals: seconds → milliseconds).
    const movingSet = new Set(movable),
      sheets = new Map<number, { obstacles: Box[]; xs: number[]; ys: number[] }>(),
      pages = scope === 'all' ? Array.from({ length: 50 }, (_, n) => n) : [current];
    const insert = (list: number[], v: number) => {
      let lo = 0,
        hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid] < v) lo = mid + 1;
        else hi = mid;
      }
      list.splice(lo, 0, v);
    };
    const sheet = (n: number) => {
      if (!sheets.has(n)) sheets.set(n, { obstacles: [], xs: [m], ys: [m] });
      return sheets.get(n)!;
    };
    const add = (n: number, o: Box) => {
      const at = sheet(n);
      at.obstacles.push(o);
      insert(at.xs, o.x + o.w + g);
      insert(at.ys, o.y + o.h + g);
    };
    for (const i of out.items) if (!movingSet.has(i)) add(i.page, DM.bounds(i));
    const right = s.w - m + 0.0001,
      bottom = s.h - m + 0.0001;
    for (const i of movable) {
      const b = DM.bounds(i);
      if (b.w > s.w - 2 * m + 0.0001 || b.h > s.h - 2 * m + 0.0001)
        throw Error(`“${i.name}” is larger than the printable area. Resize it first.`);
      let found = false;
      for (const page of pages) {
        const { obstacles, xs, ys } = sheet(page);
        let last = NaN;
        for (const y of ys) {
          if (y + b.h > bottom) break;
          if (y === last) continue;
          last = y;
          const row = obstacles.filter(
            (o: { y: number; h: any }) => y < o.y + o.h + g - 0.00001 && y + b.h + g > o.y + 0.00001
          );
          let lastX = NaN;
          for (const x of xs) {
            if (x + b.w > right) break;
            if (x === lastX) continue;
            lastX = x;
            const c = { x, y, w: b.w, h: b.h };
            if (row.some((o: Box) => DM.overlaps(c, o, g))) continue;
            i.x += x - b.x;
            i.y += y - b.y;
            i.page = page;
            add(page, c);
            found = true;
            break;
          }
          if (found) break;
        }
        if (found) break;
      }
      if (!found)
        throw Error(
          scope === 'all'
            ? 'These decals need more than 50 pages.'
            : 'Not everything fits on this page. Choose All pages, or make room first.'
        );
    }
    // Arranging everything drops pages left empty at the end.
    if (scope === 'all') out.pages = Math.max(1, ...out.items.map(i => i.page + 1));
    return { project: out, moved: movable.length, pages: out.pages };
  }
  // How much of a page's printable area is still free, from 0 to 1.
  function freeShare(p: SheetProject, page: number): number {
    const s = DM.size(p),
      m = p.margin,
      printable = (s.w - 2 * m) * (s.h - 2 * m),
      used = p.items
        .filter(i => i.page === page)
        .reduce((sum, i) => sum + DM.bounds(i).w * DM.bounds(i).h, 0);
    return Math.max(0, Math.min(1, 1 - used / printable));
  }
  // Print-check fixes. Into the margins: the decal moves just far enough to sit inside them.
  function intoMargins(p: SheetProject, id: string): SheetProject {
    const out = DM.clone(p),
      i = out.items.find(x => x.id === id);
    if (!i) throw Error('This decal is no longer on the sheet.');
    if (i.locked) throw Error('Unlock this decal first.');
    const s = DM.size(out),
      m = out.margin,
      b = DM.bounds(i);
    if (b.w > s.w - 2 * m + 0.00001 || b.h > s.h - 2 * m + 0.00001)
      throw Error(`“${i.name}” is larger than the printable area. Make it smaller first.`);
    i.x += Math.max(m - b.x, Math.min(0, s.w - m - (b.x + b.w)));
    i.y += Math.max(m - b.y, Math.min(0, s.h - m - (b.y + b.h)));
    return out;
  }
  // Too close to cut: the decal moves to free space on its page, keeping the cutting gap.
  function toFreeSpot(p: SheetProject, id: string): SheetProject {
    const out = DM.clone(p),
      i = out.items.find(x => x.id === id);
    if (!i) throw Error('This decal is no longer on the sheet.');
    if (i.locked) throw Error('Unlock this decal first.');
    const spot = DM.freeSpot(
      i,
      out,
      out.items.filter(x => x.page === i.page && x !== i)
    );
    if (!spot)
      throw Error('There is no free space left on this page. Move it to another page in the Layout tab.');
    i.x = spot.x;
    i.y = spot.y;
    return out;
  }
  // Mirroring and readability. A decal set to Keep readable is never flipped; inside a mirrored
  // group it only moves to its mirrored place (it is flipped back within its own box). A picture
  // with kept parts is mirrored by new pixels instead of a flip (MirrorParts.bake): the window
  // prepares those for the pictures toBake() lists and passes them in, by decal id.
  type MirrorBakes = Map<string, Partial<SheetItem>>;
  const hasParts = (i: SheetItem) => i.kind === 'image' && !!i.keepParts?.length && !i.keepReadable;
  function baked(i: SheetItem, bakes: MirrorBakes, id = i.id) {
    const b = bakes.get(id);
    if (!b) throw Error('The picture with readable parts was not prepared for mirroring.');
    Object.assign(i, DM.clone(b));
  }
  // A piece of a flipped group or slice that must still read correctly. Text counts too for
  // "Other side" (copies), as it always did.
  function unflip(i: SheetItem, key: 'flipX' | 'flipY', bakes: MirrorBakes, text: boolean) {
    if (i.keepReadable || (text && i.kind === 'text')) i[key] = !i[key];
    else if (key === 'flipX' && hasParts(i)) {
      baked(i, bakes);
      i.flipX = !i.flipX;
    } else if (i.kind === 'group' || i.kind === 'slice')
      i.children!.forEach(c => unflip(c, key, bakes, text));
  }
  /** The pictures (also inside groups) that mirroring these decals left to right changes pixel by pixel. */
  function toBake(p: SheetProject, ids: Ids, axis: LayoutAxis = 'x'): SheetItem[] {
    if (axis !== 'x') return [];
    const out: SheetItem[] = [];
    const walk = (i: SheetItem) => {
      if (i.keepReadable) return;
      if (hasParts(i)) out.push(i);
      else if (i.kind === 'group' || i.kind === 'slice') i.children!.forEach(walk);
    };
    selection(p, ids, 1).forEach(walk);
    return out;
  }
  function mirror(p: SheetProject, ids: Ids, axis: LayoutAxis, bakes: MirrorBakes = new Map()): SheetProject {
    if (!['x', 'y'].includes(axis)) throw Error('Invalid mirror direction.');
    const out = DM.clone(p),
      list = selection(out, ids, 1, true),
      key = axis === 'x' ? 'flipX' : 'flipY';
    for (const i of list) {
      if (i.keepReadable) continue;
      if (key === 'flipX' && hasParts(i)) baked(i, bakes);
      else {
        i[key] = !i[key];
        if (i.kind === 'group' || i.kind === 'slice') i.children!.forEach(c => unflip(c, key, bakes, false));
      }
      i.rotation = -(i.rotation || 0) || 0;
    }
    return out;
  }
  function movePage(p: SheetProject, ids: Ids, target: unknown): SheetProject {
    const out = DM.clone(p),
      list = selection(out, ids, 1, true),
      page = DM.number(target, 0, 49, 'Page');
    if (!Number.isInteger(page) || page > p.pages)
      throw Error('Choose an existing page or the next new page.');
    if (page === list[0].page) throw Error('These decals are already on that page.');
    out.pages = Math.max(out.pages, page + 1);
    for (const i of list) i.page = page;
    return out;
  }
  // Left/right pair: copies of the selection mirrored horizontally (layout included), for the
  // other side of the car. Text and decals set to Keep readable keep reading correctly: copied
  // unflipped, or inside groups flipped back within their own box; pictures with readable parts
  // get their mirrored pixels (bakes). Copies go to free space.
  function mirroredPair(
    p: SheetProject,
    ids: Ids,
    bakes: MirrorBakes = new Map()
  ): { project: SheetProject; ids: string[]; placed: boolean } {
    const out = DM.clone(p),
      list = selection(out, ids, 1);
    if (out.items.length + list.length > 2000) throw Error('A project supports up to 2,000 decals.');
    const boxes = list.map(DM.bounds),
      left = Math.min(...boxes.map(b => b.x)),
      right = Math.max(...boxes.map(b => b.x + b.w)),
      top = Math.min(...boxes.map(b => b.y)),
      bottom = Math.max(...boxes.map(b => b.y + b.h));
    const copies = list.map(source => {
      const c = DM.clone(source);
      c.id = DM.uid();
      c.locked = false;
      delete c.carPositions;
      c.name = String(source.name || 'Decal').slice(0, 148) + ' (mirrored)';
      c.x = left + right - (source.x + source.w);
      c.rotation = -(c.rotation || 0) || 0;
      // The bakes are by the original's id: the copy gets its own id after them.
      if (c.kind === 'text' || c.keepReadable) return c;
      if (hasParts(c)) {
        baked(c, bakes, source.id);
        return c;
      }
      c.flipX = !c.flipX;
      if (c.kind === 'group' || c.kind === 'slice')
        c.children!.forEach(ch => unflip(ch, 'flipX', bakes, true));
      return c;
    });
    // Find room for the whole mirrored set, keeping its internal layout.
    const block = DM.item('rect', { x: left, y: top, w: right - left, h: bottom - top }),
      page = list[0].page,
      spot = DM.freeSpot(
        block,
        out,
        out.items.filter(i => i.page === page)
      ),
      dx = spot ? spot.x - left : 5,
      dy = spot ? spot.y - top : 5;
    for (const c of copies) {
      c.x += dx;
      c.y += dy;
      out.items.push(c);
    }
    return { project: out, ids: copies.map(c => c.id), placed: !!spot };
  }
  return {
    selection,
    gridPlan,
    grid,
    align,
    distribute,
    space,
    maxGrid,
    fill,
    pack,
    freeShare,
    intoMargins,
    toFreeSpot,
    mirror,
    toBake,
    movePage,
    mirroredPair
  };
})(typeof module === 'object' ? require('./model.js') : DM);
if (typeof module === 'object') module.exports = Layout;
