// Path tools: freehand and point-by-point paths, smoothing, and combining shapes (Merge & Cut) with
// paper.js, checked by Clipper2. The window uses it as the global PathTools; the tests require the built path-tools.js.
/** How Merge & Cut combines shapes. */
type PathOperation = 'unite' | 'subtract' | 'intersect' | 'exclude';
var PathTools = ((DM: DMApi, getPaper: () => any, Edges, Clipper2) => {
  'use strict';
  /** A point, [x, y]. */
  type Pt = number[];
  /** A curve point with its incoming and outgoing handles, all in millimetres on the sheet. */
  type PathNode = { p: Pt; i: Pt; o: Pt };
  type Contour = { closed: boolean; nodes: PathNode[] };
  // paper.js (vector booleans and curve fitting) takes about 0.4 s to load in a fresh window, so the
  // app loads it after startup (ready()). Only smoothing freehand paths and Merge & Cut need it.
  // paper.js has no types here; its scope is used as it comes.
  let shared: any = null,
    loading: Promise<void> | null = null;
  function use() {
    if (!shared) {
      const paper = getPaper();
      if (!paper) throw Error('Path tools are still loading. Try again in a moment.');
      shared = new paper.PaperScope();
      shared!.setup(new shared!.Size(1000, 1000));
      shared!.settings.insertItems = false;
    }
    shared!.activate();
    return shared;
  }
  function ready(): Promise<void> {
    if (getPaper()) return Promise.resolve();
    return (loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '../vendor/paper/paper-core.min.js';
      script.onload = () => resolve();
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(Error('Path tools could not be loaded.'));
      };
      document.head.append(script);
    }));
  }
  function contours(item: SheetItem): Contour[] {
    return item.pathContours!.map(c => ({
      closed: c.closed,
      nodes: c.nodes.map(
        n =>
          Object.fromEntries(
            (['p', 'i', 'o'] as const).map(k => [
              k,
              world(item, [
                DM.edge(item) / 2 + n[k][0] * Math.max(0.001, item.w - DM.edge(item)),
                DM.edge(item) / 2 + n[k][1] * Math.max(0.001, item.h - DM.edge(item))
              ])
            ])
          ) as PathNode
      )
    }));
  }
  function world(i: SheetItem, p: Pt): Pt {
    const x = (i.flipX ? i.w - p[0] : p[0]) - i.w / 2,
      y = (i.flipY ? i.h - p[1] : p[1]) - i.h / 2,
      a = (i.rotation * Math.PI) / 180;
    return [
      i.x + i.w / 2 + x * Math.cos(a) - y * Math.sin(a),
      i.y + i.h / 2 + x * Math.sin(a) + y * Math.cos(a)
    ];
  }
  function artwork(contours: Contour[], style: Record<string, any> = {}): SheetItem {
    const points = contours.flatMap(c => c.nodes.flatMap(n => [n.p, n.i, n.o]));
    if (!points.length) throw Error('Draw a path first.');
    const xs = points.map(p => p[0]),
      ys = points.map(p => p[1]),
      left = Math.min(...xs),
      top = Math.min(...ys),
      sw = (style.strokeWidth ?? 0.5) + 2 * (style.outline2?.width || 0),
      w = Math.max(0.1, Math.max(...xs) - left + sw),
      h = Math.max(0.1, Math.max(...ys) - top + sw);
    const normalized = contours.map(c => ({
      closed: !!c.closed,
      nodes: c.nodes.map(
        n =>
          Object.fromEntries(
            (['p', 'i', 'o'] as const).map(k => [
              k,
              [
                Math.max(0, Math.min(1, (n[k][0] - left) / Math.max(0.001, w - sw))),
                Math.max(0, Math.min(1, (n[k][1] - top) / Math.max(0.001, h - sw)))
              ]
            ])
          ) as PathNode
      )
    }));
    return DM.validateItem(
      DM.item('path', {
        ...style,
        x: left - sw / 2,
        y: top - sw / 2,
        w,
        h,
        rotation: 0,
        flipX: false,
        flipY: false,
        strokeWidth: style.strokeWidth ?? 0.5,
        pathContours: normalized
      })
    );
  }
  function data(contours: Contour[], map: (p: Pt) => number[] = p => p): string {
    return contours
      .map(c => {
        if (!c.nodes.length) return '';
        const xy = (p: Pt) => map(p).join(' '),
          nodes = c.nodes;
        let d = 'M ' + xy(nodes[0].p);
        for (let n = 1; n < nodes.length + (c.closed ? 1 : 0); n++) {
          const prev = nodes[n - 1],
            next = nodes[n % nodes.length];
          d += ' C ' + xy(prev.o) + ' ' + xy(next.i) + ' ' + xy(next.p);
        }
        return d + (c.closed ? ' Z' : '');
      })
      .join(' ');
  }
  function paperPath(contours: Contour[]) {
    const scope = use();
    const p = new scope!.CompoundPath({ pathData: data(contours), insert: false });
    p.fillRule = 'evenodd';
    return p;
  }
  function fromPaper(p: any): Contour[] {
    return (p.className === 'Path' ? [p] : p.children || [])
      .filter((c: { segments: string | any[] }) => c.segments?.length >= 2)
      .map((c: { closed: any; segments: any[] }) => ({
        closed: c.closed,
        nodes: c.segments.map(
          (s: {
            point: { x: any; y: any };
            handleIn: { x: any; y: any };
            handleOut: { x: any; y: any };
          }) => ({
            p: [s.point.x, s.point.y],
            i: [s.point.x + s.handleIn.x, s.point.y + s.handleIn.y],
            o: [s.point.x + s.handleOut.x, s.point.y + s.handleOut.y]
          })
        )
      }));
  }
  function smooth(points: Pt[], tolerance = 0.6): Contour {
    const scope = use();
    const p = new scope!.Path({ segments: points, insert: false });
    try {
      p.simplify(tolerance);
      return fromPaper(p)[0];
    } finally {
      p.remove();
    }
  }
  function split(contour: Contour, index: number): number {
    const n = contour.nodes,
      next = (index + 1) % n.length;
    if (!contour.closed && next === 0) throw Error('Choose a point before the end of the line.');
    const a = n[index],
      b = n[next],
      mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      ab = mid(a.p, a.o),
      bc = mid(a.o, b.i),
      cd = mid(b.i, b.p),
      abc = mid(ab, bc),
      bcd = mid(bc, cd),
      p = mid(abc, bcd);
    a.o = ab;
    b.i = cd;
    n.splice(index + 1, 0, { p, i: abc, o: bcd });
    return index + 1;
  }
  function eligible(i: SheetItem): boolean {
    return (
      !i.locked &&
      (i.kind === 'group'
        ? i.children!.every(eligible)
        : ['rect', 'ellipse', 'triangle', 'polygon', 'line', 'stripe', 'path'].includes(i.kind) &&
          i.fill !== 'none' &&
          (i.kind !== 'path' || i.pathContours!.every(c => c.closed)))
    );
  }
  function geometry(i: SheetItem): any {
    const scope = use();
    if (!eligible(i))
      throw Error(
        'Use unlocked, filled native shapes or closed paths. Ungroup to select individual shapes. Text and logos: choose Turn into shapes under “…” first.'
      );
    let p: any;
    const sw = DM.edge(i),
      x = sw / 2,
      w = Math.max(0.001, i.w - sw),
      h = Math.max(0.001, i.h - sw);
    if (i.kind === 'group') {
      const children = i.children!.map(geometry);
      p = children.shift();
      try {
        for (const child of children) {
          const next = p.unite(child, { insert: false });
          p.remove();
          child.remove();
          p = next;
        }
      } catch (e) {
        p.remove();
        children.forEach(c => c.remove());
        throw e;
      }
      p.scale(i.w / i.baseW, i.h / i.baseH, new scope!.Point(0, 0));
    } else if (i.kind === 'path')
      p = paperPath(
        i.pathContours!.map(c => ({
          closed: c.closed,
          nodes: c.nodes.map(
            n =>
              Object.fromEntries(
                (['p', 'i', 'o'] as const).map(k => [k, [x + n[k][0] * w, x + n[k][1] * h]])
              ) as PathNode
          )
        }))
      );
    else if (i.kind === 'rect')
      p = new scope!.Path.Rectangle({
        rectangle: [x, x, w, h],
        radius: Math.min(i.radius || 0, w / 2, h / 2),
        insert: false
      });
    else if (i.kind === 'ellipse') p = new scope!.Path.Ellipse({ rectangle: [x, x, w, h], insert: false });
    else if (i.kind === 'line') p = new scope!.Path.Rectangle({ rectangle: [0, 0, i.w, i.h], insert: false });
    else if (i.kind === 'stripe') {
      p = new scope!.CompoundPath({
        children: [
          new scope!.Path.Rectangle({ rectangle: [0, 0, i.w, i.h * 0.42], insert: false }),
          new scope!.Path.Rectangle({ rectangle: [0, i.h * 0.58, i.w, i.h * 0.42], insert: false })
        ],
        insert: false
      });
    } else {
      const points =
        i.kind === 'triangle'
          ? [
              [0.5, 0],
              [1, 1],
              [0, 1]
            ]
          : i.points;
      p = new scope!.Path({
        segments: points!.map(([a, b]) => [x + a * w, x + b * h]),
        closed: true,
        insert: false
      });
    }
    p.fillRule = 'evenodd';
    p.scale(i.flipX ? -1 : 1, i.flipY ? -1 : 1, new scope!.Point(i.w / 2, i.h / 2));
    p.rotate(i.rotation || 0, new scope!.Point(i.w / 2, i.h / 2));
    p.translate([i.x, i.y]);
    return p;
  }
  // ---- Merge & Cut, checked. paper.js keeps the curves, but shapes that touch or share an edge can
  // make it drop or add a piece. Clipper2 works on fine straight pieces and does not have that
  // trouble, so it says what the result must be; if paper.js is off, its result is used instead,
  // with curves fitted through it again.
  /** A paper.js path as closed runs of points, at most 0.002 mm off its curves. */
  function flattened(path: any): ClipperPoint[][] {
    const p = path.clone({ insert: false });
    try {
      p.flatten(0.002);
      const rings = (p.className === 'Path' ? [p] : p.children || [])
        .map((c: any) => c.segments.map((s: any) => ({ x: s.point.x, y: s.point.y })))
        .filter((r: ClipperPoint[]) => r.length > 2);
      return Clipper2.booleanOpD(Clipper2.ClipType.Union, rings, null, Clipper2.FillRule.EvenOdd, 4);
    } finally {
      p.remove();
    }
  }
  const total = (rings: ClipperPoint[][]) => Math.abs(rings.reduce((sum, r) => sum + Clipper2.areaD(r), 0));
  /** Do the two cover the same area, but for a hair along the edge? */
  function same(a: ClipperPoint[][], b: ClipperPoint[][]): boolean {
    const off = Clipper2.booleanOpD(Clipper2.ClipType.Xor, a, b, Clipper2.FillRule.NonZero, 4),
      edge = b.reduce(
        (sum, r) =>
          sum +
          r.reduce(
            (n, p, i) => n + Math.hypot(p.x - r[(i + 1) % r.length].x, p.y - r[(i + 1) % r.length].y),
            0
          ),
        0
      );
    return total(off) <= 0.001 + edge * 0.005;
  }
  /** Runs of points as contours with curves: points 0.05 mm apart, curves within 0.005 mm. */
  function refit(rings: ClipperPoint[][]): Contour[] {
    const step = 0.05;
    return rings
      .filter(r => Math.abs(Clipper2.areaD(r)) > 1e-4)
      .map(ring => {
        const points: [number, number][] = [];
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length],
            parts = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / step));
          for (let k = 0; k < parts; k++)
            points.push([(p.x + ((q.x - p.x) * k) / parts) / step, (p.y + ((q.y - p.y) * k) / parts) / step]);
        });
        const { start, segments } = Edges.curves(points, { tolerance: 0.1, corner: 20, reach: 3 }),
          mm = (p: [number, number]): Pt => [p[0] * step, p[1] * step],
          nodes: PathNode[] = [{ p: mm(start), i: mm(start), o: mm(start) }];
        segments.forEach((s, i) => {
          const last = i === segments.length - 1,
            p = mm(s[s.length - 1]);
          if (s.length === 3) nodes[nodes.length - 1].o = mm(s[0]);
          const before = s.length === 3 ? mm(s[1]) : p;
          if (last) nodes[0].i = before;
          else nodes.push({ p, i: before, o: p });
        });
        return { closed: true, nodes };
      });
  }
  function baseFill(i: SheetItem): string {
    return i.kind === 'group' ? baseFill(i.children![0]) : i.fill;
  }
  function combine(items: SheetItem[], operation: PathOperation, baseId?: string): SheetItem {
    if (!['unite', 'subtract', 'intersect', 'exclude'].includes(operation))
      throw Error('Choose a shape operation.');
    if (items.length < 2 || items.length > 20) throw Error('Select 2–20 shapes.');
    if (new Set(items.map(i => i.page)).size > 1) throw Error('Choose shapes on the same page.');
    let nodes = 0;
    const count = (i: SheetItem) => {
      nodes += i.pathContours?.reduce((n, c) => n + c.nodes.length, 0) || i.points?.length || 4;
      i.children?.forEach(count);
    };
    items.forEach(count);
    if (nodes > 4000) throw Error('Simplify the selection before combining (maximum 4,000 points).');
    const base = items.find(i => i.id === baseId) || items[0],
      ordered = [base, ...items.filter(i => i !== base)],
      paths: any[] = [];
    try {
      for (const i of ordered) paths.push(geometry(i));
      const type = {
        unite: Clipper2.ClipType.Union,
        subtract: Clipper2.ClipType.Difference,
        intersect: Clipper2.ClipType.Intersection,
        exclude: Clipper2.ClipType.Xor
      }[operation];
      const exact = paths
        .map(flattened)
        .reduce((a, b) => Clipper2.booleanOpD(type, a, b, Clipper2.FillRule.NonZero, 4));
      let c: Contour[] = [];
      if (total(exact) > 1e-4) {
        try {
          let result = paths[0];
          for (let n = 1; n < ordered.length; n++) {
            result = result[operation](paths[n], { insert: false });
            paths.push(result);
          }
          if (same(flattened(result), exact)) c = fromPaper(result);
        } catch {
          // Clipper2's result below.
        }
        if (!c.length) c = refit(exact);
      }
      if (!c.length)
        throw Error('This operation leaves no shape. Try another operation or reposition the shapes.');
      return artwork(c, {
        name: {
          unite: 'Merged shape',
          subtract: 'Cut shape',
          intersect: 'Overlap shape',
          exclude: 'Excluded overlap'
        }[operation],
        fill: baseFill(base),
        stroke: base.stroke,
        strokeWidth: 0,
        opacity: base.opacity,
        ink: base.ink,
        page: base.page
      });
    } finally {
      paths.forEach(p => p.remove());
    }
  }
  return { contours, artwork, data, smooth, split, combine, eligible, ready };
})(
  typeof module === 'object' ? require('./model.js') : DM,
  typeof module === 'object'
    ? () => require('paper')
    : // window.paper is also the sheet's <svg id="paper"> until the library loads.
      () => ((globalThis as any).paper?.PaperScope ? (globalThis as any).paper : null),
  typeof module === 'object' ? (require('./edges.js') as typeof Edges) : Edges,
  typeof module === 'object' ? (require('../vendor/clipper2/clipper2.js') as typeof Clipper2) : Clipper2
);
if (typeof module === 'object') module.exports = PathTools;
