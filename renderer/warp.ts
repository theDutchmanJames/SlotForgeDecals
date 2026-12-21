// Warping a decal: bending it along an arc (a stripe that follows a body line), narrowing one end
// in perspective (a logo on a sloping bonnet), slanting it, or waving it. The warped decal is vector
// shapes, or for pictures and fades a picture at print resolution; the original is kept in `warpSource`, so
// the warp can be adjusted or removed and the decal edited again. The window uses it as the global
// Warp; the tests require the built warp.js.
var Warp = ((DM: DMApi) => {
  'use strict';
  type Pt = [number, number];
  const TYPES = ['bend', 'taper', 'slant', 'wave'] as const,
    EDGES = ['right', 'left', 'top', 'bottom'] as const;

  /** Warp settings as stored, checked. */
  function settings(raw: any): WarpSettings {
    const type = TYPES.includes(raw?.type) ? raw.type : 'bend';
    const s: WarpSettings = {
      type,
      amount: DM.number(raw?.amount ?? 0, type === 'taper' ? 0 : -100, 100, 'Warp amount')
    };
    if (type === 'taper') s.edge = EDGES.includes(raw?.edge) ? raw.edge : 'right';
    if (type === 'wave') s.waves = DM.number(raw?.waves ?? 1, 0.5, 4, 'Waves');
    return s;
  }

  // The perspective map that takes four points to four others (a homography).
  function homography(from: Pt[], to: Pt[]) {
    const A: number[][] = [];
    from.forEach(([x, y], n) => {
      const [X, Y] = to[n];
      A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X]);
      A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]);
    });
    for (let c = 0; c < 8; c++) {
      let p = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const k = A[r][c] / A[c][c];
        for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
      }
    }
    const m = A.map((row, n) => row[8] / A[n][n]);
    return ([x, y]: Pt): Pt => {
      const d = m[6] * x + m[7] * y + 1;
      return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d];
    };
  }
  // A taper's corners: the narrower end pulled in by p of its length.
  function taperCorners(s: WarpSettings, w: number, h: number): Pt[] {
    const p = (Math.abs(s.amount) / 100) * 0.9;
    return {
      right: [
        [0, 0],
        [w, (p * h) / 2],
        [w, h - (p * h) / 2],
        [0, h]
      ],
      left: [
        [0, (p * h) / 2],
        [w, 0],
        [w, h],
        [0, h - (p * h) / 2]
      ],
      top: [
        [(p * w) / 2, 0],
        [w - (p * w) / 2, 0],
        [w, h],
        [0, h]
      ],
      bottom: [
        [0, 0],
        [w, 0],
        [w - (p * w) / 2, h],
        [(p * w) / 2, h]
      ]
    }[s.edge || 'right'] as Pt[];
  }
  const corners = (w: number, h: number): Pt[] => [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h]
  ];

  /** Where the point (x, y) of a w × h decal goes, in mm (not yet moved back into a box). */
  function mapper(s: WarpSettings, w: number, h: number): (p: Pt) => Pt {
    const a = s.amount / 100;
    if (s.type === 'bend') {
      if (!a) return p => p;
      // Along a circular arc of up to 180°, keeping the thickness square to the arc.
      const theta = Math.abs(a) * Math.PI,
        R = w / theta,
        up = a > 0;
      return ([x, y]) => {
        const phi = (x / w - 0.5) * theta,
          r = R + (up ? h / 2 - y : y - h / 2),
          dy = R - r * Math.cos(phi);
        return [r * Math.sin(phi), up ? dy : -dy];
      };
    }
    if (s.type === 'taper') return homography(corners(w, h), taperCorners(s, w, h));
    if (s.type === 'slant') {
      const t = Math.tan(a * (Math.PI / 3)); // up to 60°
      return ([x, y]) => [x + (h - y) * t, y];
    }
    // Wave: up and down along the length, up to half the height.
    const amp = (a * h) / 2,
      waves = s.waves || 1;
    return ([x, y]) => [x, y + amp * Math.sin((2 * Math.PI * waves * x) / w)];
  }

  /** Where a point of the warped decal (in the mapper's mm) comes from in the decal. */
  function inverse(s: WarpSettings, w: number, h: number): (p: Pt) => Pt {
    const a = s.amount / 100;
    if (s.type === 'bend') {
      if (!a) return p => p;
      const theta = Math.abs(a) * Math.PI,
        R = w / theta,
        up = a > 0;
      return ([X, Y]) => {
        const dy = up ? Y : -Y,
          r = Math.hypot(X, R - dy),
          phi = Math.atan2(X, R - dy);
        return [(phi / theta + 0.5) * w, up ? h / 2 - (r - R) : h / 2 + (r - R)];
      };
    }
    if (s.type === 'taper') return homography(taperCorners(s, w, h), corners(w, h));
    if (s.type === 'slant') {
      const t = Math.tan(a * (Math.PI / 3));
      return ([X, Y]) => [X - (h - Y) * t, Y];
    }
    const amp = (a * h) / 2,
      waves = s.waves || 1;
    return ([X, Y]) => [X, Y - amp * Math.sin((2 * Math.PI * waves * X) / w)];
  }

  /** A grid over the decal, each point in decal and warped mm, and the box the warped decal fills. */
  function mesh(s: WarpSettings, w: number, h: number) {
    const f = mapper(s, w, h),
      cols = 96,
      rows = 24;
    const points: { from: Pt; to: Pt }[][] = [];
    for (let r = 0; r <= rows; r++) {
      const row = [];
      for (let c = 0; c <= cols; c++) {
        const from: Pt = [(c / cols) * w, (r / rows) * h];
        row.push({ from, to: f(from) });
      }
      points.push(row);
    }
    const all = points.flat().map(p => p.to),
      x0 = Math.min(...all.map(p => p[0])),
      y0 = Math.min(...all.map(p => p[1])),
      // A little room, for curves that bulge between the grid's points.
      pad = Math.max(w, h) * 0.004,
      box = {
        x: x0 - pad,
        y: y0 - pad,
        w: Math.max(...all.map(p => p[0])) - x0 + 2 * pad,
        h: Math.max(...all.map(p => p[1])) - y0 + 2 * pad
      };
    for (const p of points.flat()) p.to = [p.to[0] - x0, p.to[1] - y0];
    return { points, cols, rows, box };
  }

  /**
   * Paints the warped decal: every pixel of out (the warped box at k pixels per mm) looks up where
   * it comes from in src (the decal drawn upright, any size) and blends the four nearest pixels
   * (with their transparency taken into account, so edges get no dark fringe).
   */
  function paint(src: ImageData, out: ImageData, s: WarpSettings, w: number, h: number, box: Box, k: number) {
    const back = inverse(s, w, h),
      sw = src.width,
      shh = src.height,
      kx = sw / w,
      ky = shh / h,
      from = src.data,
      to = out.data;
    for (let j = 0; j < out.height; j++)
      for (let i = 0; i < out.width; i++) {
        const [x, y] = back([box.x + (i + 0.5) / k, box.y + (j + 0.5) / k]),
          u = x * kx - 0.5,
          v = y * ky - 0.5;
        if (!(u > -1 && v > -1 && u < sw && v < shh)) continue;
        const u0 = Math.floor(u),
          v0 = Math.floor(v),
          fu = u - u0,
          fv = v - v0;
        let r = 0,
          g = 0,
          b = 0,
          al = 0;
        for (const [du, dv, f] of [
          [0, 0, (1 - fu) * (1 - fv)],
          [1, 0, fu * (1 - fv)],
          [0, 1, (1 - fu) * fv],
          [1, 1, fu * fv]
        ]) {
          const uu = u0 + du,
            vv = v0 + dv;
          if (uu < 0 || vv < 0 || uu >= sw || vv >= shh || !f) continue;
          const n = (vv * sw + uu) * 4,
            pa = (from[n + 3] / 255) * f;
          r += from[n] * pa;
          g += from[n + 1] * pa;
          b += from[n + 2] * pa;
          al += pa;
        }
        if (al <= 0) continue;
        const n = (j * out.width + i) * 4;
        to[n] = r / al;
        to[n + 1] = g / al;
        to[n + 2] = b / al;
        to[n + 3] = al * 255;
      }
  }

  /** The decal as it was before warping, at the warped decal's place, turn and print settings. */
  function source(i: SheetItem): SheetItem {
    if (!i.warpSource) throw Error('This decal is not warped.');
    const o = DM.clone(i.warpSource);
    Object.assign(o, {
      id: i.id,
      x: i.x + i.w / 2 - o.w / 2,
      y: i.y + i.h / 2 - o.h / 2,
      page: i.page,
      rotation: i.rotation,
      flipX: i.flipX,
      flipY: i.flipY,
      opacity: i.opacity,
      locked: i.locked,
      ink: i.ink
    });
    for (const key of ['cutMode', 'keepReadable', 'libraryId', 'referenceScale'])
      if (i[key] !== undefined) o[key] = i[key];
    if (i.carPositions) {
      o.carPositions = DM.clone(i.carPositions);
      for (const pos of Object.values(o.carPositions) as { x: number; y: number }[]) {
        pos.x += (i.w - o.w) / 2;
        pos.y += (i.h - o.h) / 2;
      }
    }
    return DM.validateItem(o);
  }

  /**
   * The warped decal: shapes (svg) or a picture (src, its pixel size) of the original warped with these settings,
   * in its place (same middle), with the original kept to adjust or remove the warp later.
   */
  function warped(
    original: SheetItem,
    s: WarpSettings,
    picture: { w: number; h: number } & ({ svg: string } | { src: string; pixelsW: number; pixelsH: number })
  ): SheetItem {
    const base = original.warpSource ? source(original) : original;
    const keep = DM.clone(base);
    Object.assign(keep, {
      x: 0,
      y: 0,
      page: 0,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      locked: false
    });
    for (const key of ['carPositions', 'libraryId', 'referenceScale', 'cutMode', 'keepReadable'])
      delete keep[key];
    const out = DM.item('svg' in picture ? 'svg' : 'image', {
      id: base.id,
      name: base.name,
      ...('svg' in picture
        ? { svg: picture.svg }
        : { src: picture.src, pixelsW: picture.pixelsW, pixelsH: picture.pixelsH }),
      w: picture.w,
      h: picture.h,
      x: base.x + base.w / 2 - picture.w / 2,
      y: base.y + base.h / 2 - picture.h / 2,
      page: base.page,
      rotation: base.rotation,
      flipX: base.flipX,
      flipY: base.flipY,
      opacity: base.opacity,
      locked: base.locked,
      ink: base.ink,
      warpSource: keep,
      warp: settings(s)
    });
    for (const key of ['cutMode', 'keepReadable', 'libraryId', 'referenceScale'])
      if (base[key] !== undefined) out[key] = base[key];
    if (base.carPositions) {
      out.carPositions = DM.clone(base.carPositions);
      for (const pos of Object.values(out.carPositions) as { x: number; y: number }[]) {
        pos.x += (base.w - picture.w) / 2;
        pos.y += (base.h - picture.h) / 2;
      }
    }
    return DM.validateItem(out);
  }
  return { TYPES, EDGES, settings, mapper, inverse, mesh, paint, source, warped };
})(typeof module === 'object' ? require('./model.js') : DM);
if (typeof module === 'object') module.exports = Warp;
