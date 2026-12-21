// The data model: sheets, decals, sizes, checks and portable packs. The window and its workers use it
// as the global DM; the desktop side and the tests require('../renderer/model.js'), the file built
// from this one (npm run build).
var DM = (() => {
  'use strict';
  const uid = () => globalThis.crypto.randomUUID();
  // Copy editable containers without serializing immutable image/font strings.
  function clone<T>(value: T): T {
    if (value === null || typeof value !== 'object')
      return (typeof value === 'number' && !Number.isFinite(value) ? null : value) as T;
    if (Array.isArray(value)) return value.map(v => (v === undefined ? null : clone(v))) as T;
    const out = {};
    for (const [key, v] of Object.entries(value))
      if (v !== undefined)
        Object.defineProperty(out, key, {
          value: clone(v),
          enumerable: true,
          writable: true,
          configurable: true
        });
    return out as T;
  }
  const timestamp = (value: unknown): string | null =>
    typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const number = (v: unknown, min: number, max: number, label = 'Number'): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) throw Error(`${label} must be between ${min} and ${max}.`);
    return n;
  };
  const esc = (s: unknown): string =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c =>
        (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<string, string>)[
          c
        ]
    );
  const PAGE_SIZES = Object.freeze({
    a4: Object.freeze({ label: 'A4', w: 210, h: 297 }),
    a5: Object.freeze({ label: 'A5', w: 148, h: 210 }),
    photo4x6: Object.freeze({ label: 'Photo 4×6 in', w: 101.6, h: 152.4 }),
    letter: Object.freeze({ label: 'US Letter', w: 215.9, h: 279.4 })
  });
  // Custom paper (for odd decal-paper sizes) is stored as portrait width × height in mm.
  const CUSTOM_PAGE = Object.freeze({ min: 50, max: 600 });
  function customPage(c: any): { w: number; h: number } {
    const w = number(c?.w, CUSTOM_PAGE.min, CUSTOM_PAGE.max, 'Custom paper width'),
      h = number(c?.h, CUSTOM_PAGE.min, CUSTOM_PAGE.max, 'Custom paper height');
    return { w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 };
  }
  function pageFormat(p: { pageSize?: string; customPage?: any }): {
    label: string;
    w: number;
    h: number;
    custom?: boolean;
  } {
    const key = p.pageSize ?? 'a4';
    if (key === 'custom') {
      const c = customPage(p.customPage);
      return { label: `Custom ${c.w} × ${c.h} mm`, ...c, custom: true };
    }
    if (typeof key !== 'string' || !Object.hasOwn(PAGE_SIZES, key))
      throw Error('Unsupported sheet size. Choose A4, A5, US Letter, Photo 4×6 in or a custom size.');
    return PAGE_SIZES[key as keyof typeof PAGE_SIZES];
  }
  const size = (p: {
    pageSize?: string;
    customPage?: any;
    orientation?: string;
  }): { w: number; h: number } => {
    const s = pageFormat(p);
    return p.orientation === 'landscape' ? { w: s.h, h: s.w } : { w: s.w, h: s.h };
  };
  // Built-in car preview bodies. Length is the real car's length in mm; the model's width and
  // height follow the image proportions, so switching body never distorts the picture.
  const CAR_BODIES: Readonly<Record<string, Readonly<{ label: string; length: number }>>> = Object.freeze({
    gt: Object.freeze({ label: 'Modern GT', length: 4480 }),
    'classic-gt': Object.freeze({ label: 'Classic endurance GT', length: 4180 }),
    touring: Object.freeze({ label: 'Touring saloon', length: 4800 }),
    rally: Object.freeze({ label: 'Rally hatchback', length: 4100 }),
    'group-c': Object.freeze({ label: 'Group C prototype', length: 4800 }),
    'classic-formula': Object.freeze({ label: 'Classic formula car', length: 4400 }),
    'modern-formula': Object.freeze({ label: 'Modern formula car', length: 5600 }),
    'modern-prototype': Object.freeze({ label: 'Modern endurance prototype', length: 5100 }),
    'stock-car': Object.freeze({ label: 'Stock car', length: 4912 })
  });
  const fileVersion = (p: SheetProject) => (pageFormat(p) === PAGE_SIZES.a4 ? 1 : 2);
  const proofBars = (p: SheetProject) => {
    const s = size(p);
    return { x: s.w >= 120 ? 100 : 50, y: s.h >= 120 ? 100 : 50 };
  };
  function project(name = 'Untitled sheet'): SheetProject {
    return {
      id: uid(),
      name,
      added: new Date().toISOString(),
      pageSize: 'a4',
      orientation: 'portrait',
      scale: 32,
      margin: 5,
      gap: 3,
      pages: 1,
      items: [],
      fonts: [],
      paper: 'clear',
      whiteInk: false,
      spotName: 'RDG_WHITE',
      whiteChoke: 0,
      pdfColour: 'rgb',
      profile: '',
      preview: { view: 'side', body: 'gt', length: 140, width: 62, height: 48, side: null, top: null },
      cut: cutSettings(),
      updated: new Date().toISOString()
    };
  }
  function item(kind: string, extra: Record<string, any> = {}): SheetItem {
    return {
      id: uid(),
      kind,
      name: kind === 'text' ? 'Race number' : kind[0].toUpperCase() + kind.slice(1),
      x: 15,
      y: 15,
      w: 25,
      h: 15,
      page: 0,
      rotation: 0,
      flipX: false,
      flipY: false,
      fill: '#e5484d',
      stroke: '#111827',
      strokeWidth: 0,
      opacity: 1,
      locked: false,
      ink: 'colour',
      ...extra
    };
  }
  // Accumulate actual child geometry through every group transform. Include the
  // design frame too, so intentionally empty margins retain their physical size.
  function polygons(item: SheetItem): { x: number; y: number }[][] {
    const out: { x: number; y: number }[][] = [];
    type Point = { x: number; y: number };
    const visit = (i: SheetItem, parent: (p: Point) => Point) => {
      const a = ((i.rotation || 0) * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a),
        cx = i.x + i.w / 2,
        cy = i.y + i.h / 2;
      const point = (x: number, y: number) =>
        parent({
          x: cx + (x - i.w / 2) * c - (y - i.h / 2) * s,
          y: cy + (x - i.w / 2) * s + (y - i.h / 2) * c
        });
      out.push(
        [
          [0, 0],
          [i.w, 0],
          [i.w, i.h],
          [0, i.h]
        ].map(([x, y]) => point(x, y))
      );
      if (i.kind === 'group')
        for (const child of i.children!)
          visit(child, p =>
            point(
              ((i.flipX ? i.baseW - p.x : p.x) * i.w) / i.baseW,
              ((i.flipY ? i.baseH - p.y : p.y) * i.h) / i.baseH
            )
          );
    };
    visit(item, p => p);
    return out;
  }
  function bounds(i: SheetItem): Box {
    let x = Infinity,
      y = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const poly of polygons(i))
      for (const p of poly) {
        x = Math.min(x, p.x);
        y = Math.min(y, p.y);
        right = Math.max(right, p.x);
        bottom = Math.max(bottom, p.y);
      }
    return { x, y, w: right - x, h: bottom - y };
  }
  function resizeDimensions(i: SheetItem, w: number, h: number, proportional = true) {
    if (!Number.isFinite(w) || !Number.isFinite(h)) throw Error('Invalid resize.');
    const stroke = i.strokeWidth || 0,
      upper = Math.min(1000 / i.w, proportional ? 1000 / i.h : Infinity, stroke ? 50 / stroke : Infinity),
      lower = Math.max(0.1 / i.w, proportional ? 0.1 / i.h : 0),
      k = Math.max(lower, Math.min(upper, w / i.w));
    return {
      w: Math.max(0.1, Math.min(1000, i.w * k)),
      h: proportional ? Math.max(0.1, Math.min(1000, i.h * k)) : Math.max(0.1, Math.min(1000, h)),
      strokeWidth: Math.min(50, stroke * k),
      ...(i.outline2 ? { outline2: { ...i.outline2, width: Math.min(25, i.outline2.width * k) } } : {})
    };
  }
  function union(items: SheetItem[]): Box {
    const bs = items.map(bounds);
    const x = Math.min(...bs.map(b => b.x)),
      y = Math.min(...bs.map(b => b.y));
    return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
  }
  // Separating-axis test: a marquee must touch the rotated artwork, not just its bounding box.
  function intersectsSelection(i: SheetItem, r: Box): boolean {
    const box = [
      { x: r.x, y: r.y },
      { x: r.x + r.w, y: r.y },
      { x: r.x + r.w, y: r.y + r.h },
      { x: r.x, y: r.y + r.h }
    ];
    return polygons(i).some(art => {
      const edges = [
          { x: art[1].x - art[0].x, y: art[1].y - art[0].y },
          { x: art[3].x - art[0].x, y: art[3].y - art[0].y }
        ],
        axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...edges.map(e => ({ x: -e.y, y: e.x }))];
      return axes.every(axis => {
        const p = art.map(v => v.x * axis.x + v.y * axis.y),
          q = box.map(v => v.x * axis.x + v.y * axis.y);
        return Math.max(...p) >= Math.min(...q) - 1e-8 && Math.max(...q) >= Math.min(...p) - 1e-8;
      });
    });
  }
  function overlaps(a: Box, b: Box, gap = 0): boolean {
    const epsilon = 0.00001;
    return (
      a.x < b.x + b.w + gap - epsilon &&
      a.x + a.w + gap > b.x + epsilon &&
      a.y < b.y + b.h + gap - epsilon &&
      a.y + a.h + gap > b.y + epsilon
    );
  }
  function containsSlice(i: SheetItem): boolean {
    return i.kind === 'slice' || (i.kind === 'group' && i.children!.some(containsSlice));
  }
  function group(items: SheetItem[]): SheetItem {
    if (!items.length || items.some(i => i.page !== items[0].page))
      throw Error('Select artwork on the same page.');
    const retainInk = items.some(containsSlice);
    if (!retainInk && items.some(i => i.ink !== items[0].ink))
      throw Error('Give the selected decals the same ink treatment before grouping.');
    const b = union(items);
    return item('group', {
      ...b,
      name: 'Grouped decal',
      ink: retainInk ? 'colour' : items[0].ink,
      page: items[0].page,
      baseW: b.w,
      baseH: b.h,
      children: items.map(i => ({
        ...clone(i),
        x: i.x - b.x,
        y: i.y - b.y,
        ink: retainInk ? i.ink : 'colour'
      })),
      fill: '#ffffff'
    });
  }
  // A slice's ink field is a summary, so bake a group override into its
  // contents before validation. Existing white-only artwork must stay off
  // the colour plate when adding white backing.
  function inheritInk(i: SheetItem, ink: string) {
    if (i.kind === 'slice') {
      i.children!.forEach(c => inheritInk(c, ink));
      i.ink = i.children!.some(hasWhite) ? 'colour-white' : 'colour';
    } else i.ink = ink === 'white-only' || i.ink === 'white-only' ? 'white-only' : ink;
    return i;
  }
  function fitPlacement(i: SheetItem, p: SheetProject): { x: number; y: number } {
    const b = bounds(i),
      s = size(p);
    const clamp = (position: number, length: number, paper: number) => {
      const margin = length <= paper - 2 * p.margin ? p.margin : 0;
      return Math.max(margin, Math.min(position, Math.max(margin, paper - margin - length)));
    };
    // Round to a nanometre so float noise (e.g. 215.9 mm Letter) does not leave 1e-14 offsets.
    const tidy = (v: number) => Math.round(v * 1e6) / 1e6;
    return { x: tidy(clamp(b.x, b.w, s.w) + (i.x - b.x)), y: tidy(clamp(b.y, b.h, s.h) + (i.y - b.y)) };
  }
  // First free position inside the margins, scanning rows top-left to bottom-right and
  // keeping the sheet's cutting gap to existing artwork. Returns null when nothing fits.
  // fromY: start the search at this row (a row the earlier search already reached).
  function freeSpot(
    i: SheetItem,
    p: SheetProject,
    others: SheetItem[],
    fromY?: number
  ): { x: number; y: number } | null {
    if (others.length > 5000) return null; // about 15 ms at 2,000 decals; the old 400 failed busy pages
    const s = size(p),
      b = bounds(i),
      gap = Math.max(0, p.gap ?? 3),
      m = p.margin,
      boxes = others.map(bounds),
      eps = 1e-6;
    if (b.w > s.w - 2 * m + eps || b.h > s.h - 2 * m + eps) return null;
    const first = fromY !== undefined && fromY > m ? m + Math.floor(fromY - m + eps) : m;
    for (let y = first; y + b.h <= s.h - m + eps; y += 1) {
      let x = m;
      while (x + b.w <= s.w - m + eps) {
        const hit = boxes.find(
          o => x < o.x + o.w + gap && x + b.w + gap > o.x && y < o.y + o.h + gap && y + b.h + gap > o.y
        );
        if (!hit) return { x: x + (i.x - b.x), y: y + (i.y - b.y) };
        x = hit.x + hit.w + gap;
      }
    }
    return null;
  }
  function ungroup(g: SheetItem): SheetItem[] {
    if (g.locked) throw Error('Unlock this group before ungrouping.');
    if (g.opacity > 0 && g.opacity < 1) {
      const bs = g.children!.map(bounds);
      for (let a = 0; a < bs.length; a++)
        for (let b = a + 1; b < bs.length; b++)
          if (overlaps(bs[a], bs[b]))
            throw Error(
              'Overlapping elements share this group’s transparency. Use Edit group to preserve its appearance.'
            );
    }
    if (g.rotation !== 0) throw Error('Set group rotation to 0° before ungrouping.');
    if (Math.abs(g.w / g.baseW - g.h / g.baseH) > 0.0001)
      throw Error('Restore the group’s original proportions before ungrouping.');
    const k = g.w / g.baseW;
    return g.children!.map(i => {
      const child = {
        ...clone(i),
        id: uid(),
        x: g.x + (g.flipX ? g.baseW - i.x - i.w : i.x) * k,
        y: g.y + (g.flipY ? g.baseH - i.y - i.h : i.y) * k,
        w: i.w * k,
        h: i.h * k,
        rotation: !!g.flipX !== !!g.flipY ? -i.rotation : i.rotation,
        flipX: !!i.flipX !== !!g.flipX,
        flipY: !!i.flipY !== !!g.flipY,
        strokeWidth: (i.strokeWidth || 0) * k,
        ...(i.outline2 ? { outline2: { ...i.outline2, width: i.outline2.width * k } } : {}),
        opacity: (i.opacity ?? 1) * (g.opacity ?? 1),
        page: g.page
      };
      delete child.hidden; // a part hidden in the group shows again as a decal of its own
      return g.ink === 'colour' ? child : inheritInk(child, g.ink);
    });
  }
  function arrange(p: SheetProject) {
    const out = clone(p),
      s = size(p),
      m = p.margin,
      g = p.gap;
    const placed = out.items.filter(i => i.locked).map(i => ({ ...bounds(i), page: i.page }));
    for (const i of out.items.filter(i => !i.locked)) {
      const b = bounds(i);
      if (b.w > s.w - 2 * m + 0.0001 || b.h > s.h - 2 * m + 0.0001)
        throw Error(`“${i.name}” is larger than the printable area. Resize it first.`);
      let found = false;
      for (let page = 0; page < 50 && !found; page++) {
        const obstacles = placed.filter(b => b.page === page);
        const xs = [m, ...obstacles.map(b => b.x + b.w + g)].sort((a, b) => a - b),
          ys = [m, ...obstacles.map(b => b.y + b.h + g)].sort((a, b) => a - b);
        for (const y of ys) {
          for (const x of xs) {
            const c = { x, y, w: b.w, h: b.h };
            if (
              x + b.w > s.w - m + 0.0001 ||
              y + b.h > s.h - m + 0.0001 ||
              obstacles.some(b => overlaps(c, b, g))
            )
              continue;
            i.x += x - b.x;
            i.y += y - b.y;
            i.page = page;
            placed.push({ ...c, page });
            found = true;
            break;
          }
          if (found) break;
        }
      }
      if (!found) throw Error('This arrangement needs more than 50 pages.');
    }
    out.pages = Math.max(1, ...out.items.map(i => i.page + 1));
    return out;
  }
  /**
   * What to look at before printing. `apart`: says whether two decals whose boxes are too close are
   * far enough from each other by their real shapes (Cutlines.apart); without it the boxes decide.
   */
  function warnings(p: SheetProject, apart?: (a: SheetItem, b: SheetItem) => boolean) {
    const s = size(p),
      out: { id: string; other?: string; type: string; text: string }[] = [],
      boxes = new Map(p.items.map(i => [i, bounds(i)] as const));
    for (const i of p.items) {
      const b = boxes.get(i)!;
      if (
        b.x < p.margin - 0.001 ||
        b.y < p.margin - 0.001 ||
        b.x + b.w > s.w - p.margin + 0.001 ||
        b.y + b.h > s.h - p.margin + 0.001
      )
        out.push({
          id: i.id,
          type: 'margin',
          text: `${i.name}: outside the ${p.margin} mm printable margin.`
        });
      for (const im of rasters(i)) {
        if (im.ppi < 300)
          out.push({
            id: i.id,
            type: 'resolution',
            text: `${i.name}: ${Math.round(im.ppi)} PPI at this size (300 PPI suggested).`
          });
      }
      if (hasWhite(i) && !p.whiteInk)
        out.push({
          id: i.id,
          type: 'white',
          text: `${i.name}: requires white ink; enable it in Paper & white ink.`
        });
    }
    // Only decals on the same page can be too close: compare within each page (same order as
    // comparing every pair, a fraction of the work on a sheet with several pages).
    const byPage = new Map<number, SheetItem[]>();
    for (const i of p.items) {
      if (!byPage.has(i.page)) byPage.set(i.page, []);
      byPage.get(i.page)!.push(i);
    }
    const later = new Map();
    for (const list of byPage.values()) list.forEach((i, n) => later.set(i, [list, n + 1]));
    for (const x of p.items) {
      const [list, from] = later.get(x);
      for (let b = from; b < list.length; b++) {
        const y = list[b];
        if (overlaps(boxes.get(x)!, boxes.get(y)!, p.gap) && !apart?.(x, y))
          out.push({
            id: x.id,
            other: y.id,
            type: 'spacing',
            text: `${x.name} and ${y.name}: less than ${p.gap} mm cutting space.`
          });
        if (out.length > 120) return out;
      }
    }
    return out;
  }
  // Drawn shapes and text: their colours and outlines are set in the Decal tab.
  const PAINTABLE = ['rect', 'ellipse', 'triangle', 'polygon', 'path', 'line', 'stripe', 'text'];
  /** The room a decal's outlines take at its edge: the outline plus the second outline on both sides. */
  const edge = (i: SheetItem) => (i.strokeWidth || 0) + 2 * (i.outline2?.width || 0);
  /** Outline widths follow a decal that is resized by k. */
  function scaleOutlines(i: SheetItem, k: number) {
    i.strokeWidth = Math.min(50, (i.strokeWidth || 0) * k);
    if (i.outline2) i.outline2 = { ...i.outline2, width: Math.min(25, i.outline2.width * k) };
  }
  function hasWhite(i: SheetItem): boolean {
    return i.ink !== 'colour' || (['group', 'slice'].includes(i.kind) && i.children!.some(hasWhite));
  }
  /** White ink on clear paper means white behind every decal, unless a decal is set otherwise. */
  const autoWhite = (p: { whiteInk: boolean; paper: string }) => p.whiteInk && p.paper === 'clear';
  // autoInk marks backing the sheet added, so taking it away leaves backing the user chose.
  function swapInk(i: SheetItem, on: boolean) {
    // A slice's ink is a summary of its parts, so the parts change.
    if (i.kind === 'slice') i.children!.forEach(c => swapInk(c, on));
    else if (on && i.ink === 'colour') {
      i.ink = 'colour-white';
      i.autoInk = true;
    } else if (!on && i.autoInk) {
      i.ink = 'colour';
      delete i.autoInk;
    }
  }
  /**
   * Keeps white backing in step with the sheet after a change from `before`:
   * - turning white ink on (on clear paper) backs every colour decal with white;
   * - turning it off, or switching to white paper, takes that backing away again
   *   (backing the user chose, and white-only parts, stay);
   * - while it is on, a decal added to the sheet gets white backing.
   * A decal set back to colour only afterwards keeps that choice.
   */
  function whiteBacking(p: SheetProject, before: SheetProject) {
    const now = autoWhite(p);
    if (now !== autoWhite(before)) for (const i of p.items) swapInk(i, now);
    else if (now) {
      const old = new Set(before.items.map(i => i.id));
      for (const i of p.items) if (!old.has(i.id)) swapInk(i, true);
    }
    return p;
  }
  /** The print resolution (ppi) of every bitmap in a decal, groups and slices included. */
  function rasters(i: SheetItem, kx = 1, ky = 1): { ppi: number }[] {
    if (i.kind === 'group' || i.kind === 'slice')
      return i.children!.flatMap(c => rasters(c, (kx * i.w) / i.baseW, (ky * i.h) / i.baseH));
    if (i.kind === 'image')
      return [{ ppi: Math.min((i.pixelsW / (i.w * kx)) * 25.4, (i.pixelsH / (i.h * ky)) * 25.4) }];
    return [];
  }
  function artworkType(i: SheetItem): string {
    if (i.kind === 'image') return 'Raster';
    if (i.kind === 'svg')
      return i.mixed || /<(?:\w+:)?image\b/i.test(i.svg || '')
        ? 'Mixed raster / vector'
        : i.traceSource
          ? 'Traced vector'
          : 'Vector';
    if (i.kind === 'group' || i.kind === 'slice') {
      const types = new Set<string>(i.children!.map(artworkType));
      if (types.size === 1) return [...types][0];
      if (types.has('Mixed raster / vector') || types.has('Raster')) return 'Mixed raster / vector';
      return 'Vector + traced';
    }
    return 'Vector';
  }
  // Image and font data URLs are checked once: every change validates the whole project, and the
  // regex over megabytes of base64 cost about 1 ms per MB each time. Clones share these strings.
  const checked = new Set();
  const checkedURL = (pattern: RegExp, s: unknown) => {
    if (typeof s !== 'string') return false;
    if (checked.has(s)) return true;
    if (!pattern.test(s)) return false;
    if (checked.size > 400) checked.clear();
    checked.add(s);
    return true;
  };
  const isImageURL = (s: unknown) => checkedURL(/^data:image\/(png|jpeg|webp);base64,[A-Za-z\d+/=]+$/, s),
    isFontURL = (s: unknown) => checkedURL(/^data:font\/(ttf|otf|woff|woff2);base64,[A-Za-z\d+/=]+$/, s);
  function validateItem(raw: any, depth = 0): SheetItem {
    if (
      depth > 8 ||
      !raw ||
      ![
        'rect',
        'ellipse',
        'triangle',
        'polygon',
        'path',
        'line',
        'stripe',
        'text',
        'svg',
        'image',
        'group',
        'slice'
      ].includes(raw.kind)
    )
      throw Error('Unsupported decal element.');
    const i = clone(raw);
    i.id = typeof i.id === 'string' ? i.id : uid();
    i.name = String(i.name || 'Decal').slice(0, 160);
    for (const k of ['x', 'y']) i[k] = number(i[k], -10000, 10000, k);
    for (const k of ['w', 'h']) i[k] = number(i[k], 0.1, 1000, k);
    i.rotation = number(i.rotation || 0, -3600, 3600, 'Rotation');
    i.page = number(i.page || 0, 0, 49, 'Page');
    if (!Number.isInteger(i.page)) throw Error('Invalid page.');
    i.opacity = number(i.opacity ?? 1, 0, 1, 'Opacity');
    i.strokeWidth = number(i.strokeWidth || 0, 0, 50, 'Outline');
    for (const k of ['fill', 'stroke', 'fill2']) {
      if (i[k] !== undefined && !/^(#[a-f\d]{6}|none)$/i.test(i[k])) throw Error('Invalid colour.');
    }
    const paintable = PAINTABLE.includes(i.kind);
    if (i.gradient !== undefined) {
      const g = i.gradient;
      if (!paintable || i.kind === 'stripe' || !g || typeof g !== 'object')
        throw Error('Only drawn shapes and text can have a colour fade.');
      if (!/^#[a-f\d]{6}$/i.test(g.to)) throw Error('Invalid colour.');
      i.gradient = {
        type: g.type === 'radial' ? 'radial' : 'linear',
        to: g.to,
        toAlpha: number(g.toAlpha ?? 1, 0, 1, 'Fade opacity'),
        angle: number(g.angle || 0, -360, 360, 'Fade angle'),
        mid: number(g.mid ?? 0.5, 0.05, 0.95, 'Fade middle')
      };
      if (i.fill === 'none') delete i.gradient;
    }
    if (i.outline2 !== undefined) {
      const o = i.outline2;
      if (!paintable || ['line', 'stripe'].includes(i.kind) || !o || typeof o !== 'object')
        throw Error('Only drawn shapes and text can have a second outline.');
      if (!/^#[a-f\d]{6}$/i.test(o.color)) throw Error('Invalid outline colour.');
      i.outline2 = { width: number(o.width, 0, 25, 'Second outline'), color: o.color };
      if (!i.outline2.width) delete i.outline2;
    }
    i.ink = ['colour', 'colour-white', 'white-only'].includes(i.ink) ? i.ink : 'colour';
    if (i.autoInk !== true || i.ink !== 'colour-white') delete i.autoInk;
    // Per-decal cut line override; absent means "use the sheet's cutting setting".
    if (i.cutMode !== undefined && !CUT_MODES.includes(i.cutMode)) delete i.cutMode;
    i.locked = !!i.locked;
    i.flipX = i.flipX === true;
    i.flipY = i.flipY === true;
    if (i.kind === 'group' || i.kind === 'slice') {
      if (
        !Array.isArray(i.children) ||
        !i.children.length ||
        i.children.length > (i.kind === 'slice' ? 2000 : 200)
      )
        throw Error('Invalid decal group.');
      i.baseW = number(i.baseW, 0.1, 1000);
      i.baseH = number(i.baseH, 0.1, 1000);
      i.children = i.children.map((c: unknown) => validateItem(c, depth + 1));
      // Hidden parts (Layers tab); a group keeps at least one part showing.
      for (const c of i.children) if (c.hidden !== true || i.kind !== 'group') delete c.hidden;
      if (i.children.every((c: SheetItem) => c.hidden)) delete i.children[0].hidden;
      if (i.kind === 'slice') i.ink = i.children.some(hasWhite) ? 'colour-white' : 'colour';
    }
    if (i.curve !== undefined) {
      if (i.kind !== 'text') throw Error('Only text can have a bend.');
      i.curve = number(raw.curve, -300, 300, 'Text bend');
    }
    if (i.artOutline) {
      const a = i.artOutline;
      if (
        i.kind !== 'group' ||
        i.children.length !== 2 ||
        i.children[0].kind !== 'svg' ||
        !['svg', 'image'].includes(i.children[1].kind)
      )
        throw Error('Invalid outlined artwork.');
      if (!/^#[a-f\d]{6}$/i.test(a.color)) throw Error('Invalid outline colour.');
      i.artOutline = {
        width: number(a.width, 0.05, 10, 'Outline width'),
        color: a.color,
        threshold: number(a.threshold, 1, 254, 'Transparency threshold'),
        ppi: number(a.ppi, 1, 100000, 'Outline sampling')
      };
      if (!Number.isInteger(i.artOutline.threshold)) throw Error('Invalid transparency threshold.');
    }
    if (i.radius !== undefined) i.radius = number(i.radius, 0, 500, 'Corner radius');
    if (i.kind === 'polygon') {
      if (edge(i) > Math.min(i.w, i.h)) throw Error('Outline thickness must fit inside the shape.');
      if (!Array.isArray(i.points) || i.points.length < 3 || i.points.length > 64)
        throw Error('Invalid polygon.');
      i.points = i.points.map((p: unknown) => {
        if (!Array.isArray(p) || p.length !== 2) throw Error('Invalid polygon point.');
        return p.map(n => number(n, 0, 1, 'Polygon point'));
      });
    }
    if (i.kind === 'path') {
      if (edge(i) > Math.min(i.w, i.h)) throw Error('Line width must fit inside the path bounds.');
      if (!Array.isArray(i.pathContours) || !i.pathContours.length || i.pathContours.length > 200)
        throw Error('Invalid path contours.');
      let count = 0;
      i.pathContours = i.pathContours.map((c: any) => {
        if (
          !c ||
          typeof c.closed !== 'boolean' ||
          !Array.isArray(c.nodes) ||
          c.nodes.length < 2 ||
          (count += c.nodes.length) > 2048
        )
          throw Error('A path needs 2–2,048 points.');
        return {
          closed: c.closed,
          nodes: c.nodes.map((n: any) =>
            Object.fromEntries(
              ['p', 'i', 'o'].map(k => {
                if (!n || !Array.isArray(n[k]) || n[k].length !== 2)
                  throw Error('Invalid path point or handle.');
                return [
                  k,
                  n[k].map(v => {
                    if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Invalid path coordinate.');
                    return number(v, 0, 1, 'Path coordinate');
                  })
                ];
              })
            )
          )
        };
      });
    }
    if (i.kind === 'text') {
      i.text = String(i.text || '').slice(0, 500);
      i.font = String(i.font || 'Arial').slice(0, 100);
      i.bold = !!i.bold;
      i.italic = !!i.italic;
      i.spacing = number(i.spacing || 0, -10, 50, 'Letter spacing');
      if (i.textBounds) {
        const b = i.textBounds;
        i.textBounds = {
          x: number(b.x, -100000, 100000),
          y: number(b.y, -100000, 100000),
          w: number(b.w, 0.001, 100000),
          h: number(b.h, 0.001, 100000),
          ...(b.advance !== undefined ? { advance: number(b.advance, 0.001, 1000000, 'Text length') } : {})
        };
      }
    }
    if (i.warpSource !== undefined || i.warp !== undefined) {
      if (!['image', 'svg'].includes(i.kind) || !i.warpSource || !i.warp)
        throw Error('Invalid warped decal.');
      i.warpSource = validateItem(i.warpSource, depth + 1);
      const w = i.warp,
        type = ['bend', 'taper', 'slant', 'wave'].includes(w.type) ? w.type : 'bend';
      i.warp = { type, amount: number(w.amount ?? 0, type === 'taper' ? 0 : -100, 100, 'Warp amount') };
      if (type === 'taper')
        i.warp.edge = ['right', 'left', 'top', 'bottom'].includes(w.edge) ? w.edge : 'right';
      if (type === 'wave') i.warp.waves = number(w.waves ?? 1, 0.5, 4, 'Waves');
    }
    if (i.vectorSource) {
      if (
        i.kind !== 'svg' ||
        typeof i.vectorSource.svg !== 'string' ||
        !i.vectorSource.svg.length ||
        i.vectorSource.svg.length > 12e6
      )
        throw Error('Invalid original vector artwork.');
      i.vectorSource = { svg: i.vectorSource.svg };
    }
    if (i.traceSource) {
      const s = i.traceSource;
      if (i.kind !== 'svg' || typeof s.src !== 'string' || !isImageURL(s.src) || s.src.length > 28e6)
        throw Error('Invalid original tracing image.');
      i.traceSource = {
        src: s.src,
        pixelsW: number(s.pixelsW, 1, 20000),
        pixelsH: number(s.pixelsH, 1, 20000)
      };
      const t = i.traceSettings || {};
      const colors = number(t.colors ?? 6, 1, 16, 'Trace colours'),
        threshold = number(t.threshold ?? 128, 1, 254, 'Transparency threshold');
      if (!Number.isInteger(colors) || !Number.isInteger(threshold)) throw Error('Invalid tracing settings.');
      i.traceSettings = {
        colors,
        threshold,
        detail: ['smooth', 'balanced', 'fine'].includes(t.detail) ? t.detail : 'balanced',
        removeWhite: t.removeWhite === true
      };
    }
    if (i.imageSource) {
      const s = i.imageSource,
        e = i.imageEdits,
        c = e?.crop;
      if (
        !(i.kind === 'image' || (i.kind === 'svg' && i.traceSource)) ||
        typeof s.src !== 'string' ||
        !isImageURL(s.src) ||
        s.src.length > 28e6
      )
        throw Error('Invalid original preparation image.');
      i.imageSource = {
        src: s.src,
        pixelsW: number(s.pixelsW, 1, 20000),
        pixelsH: number(s.pixelsH, 1, 20000)
      };
      if (
        !Number.isInteger(s.pixelsW) ||
        !Number.isInteger(s.pixelsH) ||
        !c ||
        ![c.x, c.y, c.w, c.h].every(Number.isInteger) ||
        c.x < 0 ||
        c.y < 0 ||
        c.w < 1 ||
        c.h < 1 ||
        c.x + c.w > s.pixelsW ||
        c.y + c.h > s.pixelsH ||
        !/^#[a-f\d]{6}$/i.test(e.color)
      )
        throw Error('Invalid image preparation settings.');
      i.imageEdits = {
        crop: { x: c.x, y: c.y, w: c.w, h: c.h },
        color: e.color,
        tolerance: number(e.tolerance, 0, 100),
        removeBackground: e.removeBackground === true
      };
      const raster = i.kind === 'image' ? i : i.traceSource;
      if (raster.pixelsW !== c.w || raster.pixelsH !== c.h)
        throw Error('Prepared image dimensions do not match its crop.');
    } else if (i.imageEdits) throw Error('Image preparation needs its retained original.');
    if (i.carPositions) {
      const positions: Record<string, { x: number; y: number }> = {};
      for (const view of ['side', 'top'])
        if (i.carPositions[view])
          positions[view] = {
            x: number(i.carPositions[view].x, -10000, 10000),
            y: number(i.carPositions[view].y, -10000, 10000)
          };
      i.carPositions = positions;
    }
    if (i.kind === 'svg') {
      if (typeof i.svg !== 'string' || i.svg.length > 12e6) throw Error('SVG is too large.');
    }
    if (i.kind === 'image') {
      if (typeof i.src !== 'string' || !isImageURL(i.src) || i.src.length > 28e6)
        throw Error('Invalid image.');
      i.pixelsW = number(i.pixelsW, 1, 20000);
      i.pixelsH = number(i.pixelsH, 1, 20000);
    }
    // Mirroring: a decal that is never flipped, and parts of a picture that stay unflipped
    // (mirror-parts.ts). Parts that no longer fit the picture (it was cropped or replaced) go.
    if (i.keepReadable !== true) delete i.keepReadable;
    if (depth === 0) delete i.hidden; // only parts of a group can be hidden
    const parts = i.kind === 'image' ? keepParts(i.keepParts, i.pixelsW, i.pixelsH) : null;
    if (parts) i.keepParts = parts;
    else delete i.keepParts;
    return i;
  }
  function validateProject(raw: any): SheetProject {
    if (!raw || !Array.isArray(raw.items) || raw.items.length > 2000)
      throw Error('Invalid sheet project (maximum 2,000 decals).');
    const p = { ...project(), ...clone(raw) };
    p.added = timestamp(raw.added) || timestamp(raw.created) || timestamp(raw.updated);
    p.updated = timestamp(raw.updated) || p.added;
    p.pageSize = raw.pageSize ?? 'a4';
    if (p.pageSize === 'custom') p.customPage = customPage(raw.customPage);
    else delete p.customPage;
    pageFormat(p);
    p.id = typeof p.id === 'string' ? p.id : uid();
    p.name = String(p.name || 'Untitled sheet').slice(0, 160);
    p.orientation = p.orientation === 'landscape' ? 'landscape' : 'portrait';
    p.scale = number(p.scale, 1, 1000, 'Scale');
    p.margin = number(p.margin, 0, 40, 'Margin');
    p.gap = number(p.gap, 0, 30, 'Cutting gap');
    p.pages = number(p.pages, 1, 50, 'Pages');
    if (!Number.isInteger(p.pages)) throw Error('Invalid page count.');
    p.items = p.items.map((i: unknown) => validateItem(i));
    const ids = new Set();
    for (const i of p.items) {
      if (ids.has(i.id) || i.page >= p.pages) throw Error('Duplicate item or invalid page.');
      ids.add(i.id);
    }
    if (!Array.isArray(p.fonts) || p.fonts.length > 30) throw Error('Too many fonts.');
    for (const f of p.fonts) {
      if (!/^sf-font-[a-z0-9-]+$/.test(f.family) || !isFontURL(f.data) || f.data.length > 14e6)
        throw Error('Invalid embedded font.');
    }
    p.preview = { ...project().preview, ...p.preview };
    for (const k of ['length', 'width', 'height'])
      p.preview[k] = number(p.preview[k], 5, 1000, 'Model dimension');
    for (const view of ['side', 'top']) p.preview[view] = carReference(p.preview[view]);
    // The saved car (My cars) this sheet's own car came from, so it can be updated from here.
    if (typeof p.preview.carId !== 'string' || !/^[\w-]{1,80}$/.test(p.preview.carId)) delete p.preview.carId;
    p.preview.view = p.preview.view === 'top' ? 'top' : 'side';
    p.preview.body = Object.hasOwn(CAR_BODIES, p.preview.body) ? p.preview.body : 'gt';
    p.spotName = /^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(p.spotName) ? p.spotName : 'RDG_WHITE';
    // How much smaller the white under the colours is than the colours, in mm.
    p.whiteChoke = Math.min(0.5, Math.max(0, Number(p.whiteChoke) || 0));
    // The PDF's colours: RGB for home printers, CMYK (with an ICC profile from the workspace, or the default).
    p.pdfColour = p.pdfColour === 'cmyk' ? 'cmyk' : 'rgb';
    p.profile =
      typeof p.profile === 'string' && /^[\w .()+-]{1,120}\.(icc|icm)$/i.test(p.profile) ? p.profile : '';
    p.cut = cutSettings(p.cut);
    return p;
  }
  // Print & cut: how each decal is cut out. "shape" follows the artwork's outline,
  // "rect" cuts a rectangle; both are grown by the offset (mm) around the artwork.
  const CUT_MODES: CutSettings['mode'][] = ['shape', 'rect', 'none'];
  function cutSettings(raw?: any): CutSettings {
    const c = raw && typeof raw === 'object' ? raw : {};
    return {
      mode: CUT_MODES.includes(c.mode) ? c.mode : 'shape',
      offset: Number.isFinite(Number(c.offset)) ? Math.min(5, Math.max(0, Number(c.offset))) : 1,
      preview: c.preview !== false,
      pdfLines: c.pdfLines === true,
      // printed: a thin dark line to cut along by hand or scan; contour: a CutContour spot line for print-and-cut.
      pdfLineStyle: c.pdfLineStyle === 'contour' ? 'contour' : 'printed'
    };
  }
  const cutMode = (i: SheetItem, p: SheetProject): CutSettings['mode'] =>
    i.cutMode || cutSettings(p.cut).mode;
  // The same check as MirrorParts.check (model.ts is read on its own by the desktop side and tests).
  function keepParts(raw: unknown, width: number, height: number) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 20) return null;
    const parts: { shape: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number }[] = [];
    for (const p of raw) {
      if (!p || !['rect', 'ellipse'].includes(p.shape)) return null;
      const { x, y, w, h } = p;
      if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1) return null;
      if (x + w > width || y + h > height) return null;
      parts.push({ shape: p.shape, x, y, w, h });
    }
    return parts;
  }
  // A photo of your own model for one view: the picture, its pixel size, and the part from nose to
  // tail (bounds). null when that view uses the included car.
  function carReference(ref: any) {
    if (!ref) return null;
    if (!isImageURL(ref.src) || ref.src.length > 28e6) throw Error('Invalid car reference.');
    const out: CarReference = {
      src: ref.src,
      width: number(ref.width, 1, 20000),
      height: number(ref.height, 1, 20000)
    };
    if (ref.bounds) {
      const b = ref.bounds;
      out.bounds = {
        x: number(b.x, 0, out.width),
        y: number(b.y, 0, out.height),
        w: number(b.w, 0.1, out.width),
        h: number(b.h, 0.1, out.height)
      };
    }
    return out;
  }
  // My cars: your own model saved once (its photos and measurements), to use on any sheet.
  function validateCar(raw: any): SavedCar {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^[\w-]{1,80}$/.test(raw.id))
      throw Error('Invalid saved car.');
    const name = String(raw.name || '')
      .trim()
      .slice(0, 80);
    if (!name) throw Error('Give the car a name.');
    const side = carReference(raw.side),
      top = carReference(raw.top);
    if (!side && !top) throw Error('A saved car needs a side or a top photo.');
    return {
      id: raw.id,
      name,
      length: number(raw.length, 5, 1000, 'Model length'),
      width: number(raw.width, 5, 1000, 'Model width'),
      height: number(raw.height, 5, 1000, 'Model height'),
      side,
      top,
      added: typeof raw.added === 'string' ? raw.added.slice(0, 40) : '',
      updated: typeof raw.updated === 'string' ? raw.updated.slice(0, 40) : ''
    };
  }
  const LIMITS = { library: 10000, pack: 500, fonts: 30, cars: 50 };
  function fontsFor(items: SheetItem[], fonts: SheetFont[]): SheetFont[] {
    const families = new Set(),
      svgs: string[] = [];
    const visit = (i: SheetItem) => {
      if (i.kind === 'text') families.add(i.font);
      if (i.kind === 'svg') svgs.push(i.svg);
      if (['group', 'slice'].includes(i.kind)) i.children!.forEach(visit);
    };
    items.forEach(visit);
    return [...new Map(fonts.map(f => [f.family, f])).values()].filter(
      f => families.has(f.family) || svgs.some(s => s.includes(f.family))
    );
  }
  function validateLibrary(entries: any[], fonts: SheetFont[] = []) {
    if (!Array.isArray(entries) || entries.length > LIMITS.library)
      throw Error('The library limit is 10,000 decals. Remove a saved decal before adding another.');
    const library = entries.map(d => ({
      ...clone(d),
      added: timestamp(d.added) || timestamp(d.updated),
      updated: timestamp(d.updated) || timestamp(d.added),
      id: String(d.id || uid()),
      name: String(d.name || 'Decal').slice(0, 160),
      tags: String(d.tags || '').slice(0, 300),
      creator: String(d.creator || '').slice(0, 160),
      scale: number(d.scale || 32, 1, 1000, 'Library scale'),
      art: validateItem(d.art)
    }));
    return { library, libraryFonts: validateProject({ ...project(), fonts }).fonts };
  }
  function validateWorkspace(data: any) {
    if (data?.format !== 'slotforge-decals-workspace' || ![1, 2].includes(data.version))
      throw Error('Unsupported workspace version.');
    const p = validateProject(data.project);
    return {
      ...clone(data),
      version: fileVersion(p),
      project: p,
      ...validateLibrary(data.library || [], data.libraryFonts || [])
    };
  }
  function pack(decals: any[], fonts: SheetFont[] = []) {
    if (!Array.isArray(decals) || !decals.length || decals.length > LIMITS.pack)
      throw Error('Select 1–500 decals per pack. Export larger collections in separate packs.');
    const selectedFonts = fontsFor(
      decals.map(d => d.art),
      fonts
    );
    validateProject({ ...project(), fonts: selectedFonts });
    return {
      format: 'slotforge-decals',
      version: 1,
      created: new Date().toISOString(),
      decals: clone(decals),
      fonts: clone(selectedFonts)
    };
  }
  function readPack(raw: any) {
    if (
      raw?.format !== 'slotforge-decals' ||
      raw.version !== 1 ||
      !Array.isArray(raw.decals) ||
      !raw.decals.length ||
      raw.decals.length > 500
    )
      throw Error('Choose a supported .sfdecal package (1–500 decals).');
    const p = validateProject({ ...project(), fonts: raw.fonts || [] });
    return {
      fonts: p.fonts,
      decals: raw.decals.map((d: any) => ({
        id: uid(),
        name: String(d.name || 'Imported decal').slice(0, 160),
        tags: String(d.tags || '').slice(0, 300),
        creator: String(d.creator || '').slice(0, 160),
        scale: number(d.scale || 32, 1, 1000),
        art: validateItem({ ...d.art, page: 0 }),
        added: new Date().toISOString(),
        updated: new Date().toISOString()
      }))
    };
  }
  return {
    uid,
    clone,
    esc,
    number,
    PAGE_SIZES,
    CAR_BODIES,
    CUSTOM_PAGE,
    customPage,
    pageFormat,
    fileVersion,
    proofBars,
    size,
    project,
    item,
    bounds,
    resizeDimensions,
    union,
    intersectsSelection,
    overlaps,
    group,
    ungroup,
    fitPlacement,
    freeSpot,
    CUT_MODES,
    cutSettings,
    cutMode,
    arrange,
    warnings,
    hasWhite,
    autoWhite,
    whiteBacking,
    PAINTABLE,
    edge,
    scaleOutlines,
    rasters,
    artworkType,
    validateItem,
    validateProject,
    validateWorkspace,
    validateLibrary,
    validateCar,
    fontsFor,
    LIMITS,
    pack,
    readPack
  };
})();
if (typeof module === 'object') module.exports = DM;
