// Path tools: freehand and point-by-point paths, smoothing, and combining shapes (Merge & Cut) with
// paper.js. The window uses it as the global PathTools; the tests require the built path-tools.js.
/** How Merge & Cut combines shapes. */
type PathOperation = 'unite' | 'subtract' | 'intersect' | 'exclude';
var PathTools = ((DM: DMApi, getPaper: () => any) => {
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
        'Use unlocked, filled native shapes or closed paths. Ungroup to select individual shapes; imported images, SVGs and text cannot be combined here.'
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
      let result = paths[0];
      for (let n = 1; n < ordered.length; n++) {
        result = result[operation](paths[n], { insert: false });
        paths.push(result);
      }
      const c = fromPaper(result);
      if (
        !c.length ||
        !(result.className === 'Path' ? [result] : result.children || []).some(
          (p: { area: number }) => Math.abs(p.area) > 1e-8
        )
      )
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
      () => ((globalThis as any).paper?.PaperScope ? (globalThis as any).paper : null)
);
if (typeof module === 'object') module.exports = PathTools;
