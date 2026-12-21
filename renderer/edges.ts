/* SlotForge Decals: edges of artwork, read between the pixels. A pixel on an edge is only partly
   covered, and how much says where in the pixel the edge runs; contour() uses that, so an edge is
   found to a few hundredths of a pixel. curves() then turns a contour into lines, curves and sharp
   corners. Cut lines (cutlines.ts) and picture tracing (trace-core.ts) both use it. The window and
   the workers use it as the global Edges; the tests require the built edges.js. */
type EdgePoint = [number, number];
/** A line to a point, or a cubic curve: both handles and the point. */
type EdgeSegment = [EdgePoint] | [EdgePoint, EdgePoint, EdgePoint];
/** A closed outline: where it starts, and its segments back to the start. */
type EdgeOutline = { start: EdgePoint; segments: EdgeSegment[] };
var Edges = (() => {
  'use strict';
  const sub = (a: EdgePoint, b: EdgePoint): EdgePoint => [a[0] - b[0], a[1] - b[1]],
    dot = (a: EdgePoint, b: EdgePoint) => a[0] * b[0] + a[1] * b[1],
    length = (a: EdgePoint) => Math.hypot(a[0], a[1]),
    unit = (a: EdgePoint): EdgePoint => {
      const n = length(a) || 1;
      return [a[0] / n, a[1] / n];
    };
  /** The outline's signed area; holes have the opposite sign of the shapes they are in. */
  const area = (loop: EdgePoint[]) => {
    let sum = 0;
    for (let i = 0; i < loop.length; i++) {
      const [x, y] = loop[i],
        [a, b] = loop[(i + 1) % loop.length];
      sum += x * b - a * y;
    }
    return sum / 2;
  };

  /**
   * Closed outlines of where `values` (w × h, one per pixel) is above `level`, in pixels from the top
   * left. Marching squares over the pixels' middles; outside the picture counts as 0.
   */
  function contour(values: ArrayLike<number>, w: number, h: number, level: number): EdgePoint[][] {
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : values[y * w + x]),
      row = w + 2,
      next = new Map<number, number>(),
      points = new Map<number, EdgePoint>();
    // The crossing on the line from a pixel's middle to the one right of it (across) or below it (down).
    const across = (x: number, y: number) => {
      const key = ((y + 1) * row + x + 1) * 2;
      if (!points.has(key)) {
        const a = at(x, y);
        points.set(key, [x + 0.5 + (level - a) / (at(x + 1, y) - a), y + 0.5]);
      }
      return key;
    };
    const down = (x: number, y: number) => {
      const key = ((y + 1) * row + x + 1) * 2 + 1;
      if (!points.has(key)) {
        const a = at(x, y);
        points.set(key, [x + 0.5, y + 0.5 + (level - a) / (at(x, y + 1) - a)]);
      }
      return key;
    };
    for (let y = -1; y < h; y++)
      for (let x = -1; x < w; x++) {
        const on =
          (at(x, y) > level ? 1 : 0) |
          (at(x + 1, y) > level ? 2 : 0) |
          (at(x + 1, y + 1) > level ? 4 : 0) |
          (at(x, y + 1) > level ? 8 : 0);
        if (!on || on === 15) continue;
        const top = () => across(x, y),
          right = () => down(x + 1, y),
          bottom = () => across(x, y + 1),
          left = () => down(x, y);
        if (on === 1) next.set(top(), left());
        else if (on === 2) next.set(right(), top());
        else if (on === 3) next.set(right(), left());
        else if (on === 4) next.set(bottom(), right());
        else if (on === 5) (next.set(top(), left()), next.set(bottom(), right()));
        else if (on === 6) next.set(bottom(), top());
        else if (on === 7) next.set(bottom(), left());
        else if (on === 8) next.set(left(), bottom());
        else if (on === 9) next.set(top(), bottom());
        else if (on === 10) (next.set(right(), top()), next.set(left(), bottom()));
        else if (on === 11) next.set(right(), bottom());
        else if (on === 12) next.set(left(), right());
        else if (on === 13) next.set(top(), right());
        else next.set(left(), top());
      }
    const loops: EdgePoint[][] = [];
    for (const start of [...next.keys()]) {
      const loop: EdgePoint[] = [];
      for (let key: number | undefined = start; key !== undefined && next.has(key);) {
        const to: number = next.get(key)!;
        next.delete(key);
        loop.push(points.get(key)!);
        key = to;
      }
      if (loop.length > 2) loops.push(loop);
    }
    return loops;
  }

  /** The best straight line through points: a point on it and its direction (first to last point). */
  function line(points: EdgePoint[]): { on: EdgePoint; along: EdgePoint } {
    let mx = 0,
      my = 0;
    for (const p of points) ((mx += p[0]), (my += p[1]));
    mx /= points.length;
    my /= points.length;
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const p of points) {
      const x = p[0] - mx,
        y = p[1] - my;
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    let along: EdgePoint = [Math.cos(angle), Math.sin(angle)];
    if (dot(along, sub(points[points.length - 1], points[0])) < 0) along = [-along[0], -along[1]];
    return { on: [mx, my], along };
  }

  /**
   * Fits lines and cubic curves through an open run of points, never further off than `tolerance`
   * (Schneider's method: least squares, better parameters, and a split where it is furthest off).
   * from/to: the directions it leaves the first and enters the last point, both pointing inwards.
   */
  function fit(points: EdgePoint[], from: EdgePoint, to: EdgePoint, tolerance: number, out: EdgeSegment[]) {
    const n = points.length,
      a = points[0],
      b = points[n - 1],
      chord = length(sub(b, a)),
      way = unit(sub(b, a));
    let off = 0;
    for (const p of points) {
      const v = sub(p, a);
      off = Math.max(off, Math.abs(v[0] * way[1] - v[1] * way[0]));
    }
    if (
      n < 3 ||
      (off <= tolerance && chord > 1e-6 && Math.abs(dot(from, way)) > 0.97 && Math.abs(dot(to, way)) > 0.97)
    ) {
      out.push([b]);
      return;
    }
    const u = [0];
    for (let i = 1; i < n; i++) u.push(u[i - 1] + length(sub(points[i], points[i - 1])));
    const total = u[n - 1];
    for (let i = 0; i < n; i++) u[i] /= total || 1;
    let split = n >> 1;
    for (let pass = 0; pass < 8; pass++) {
      let c00 = 0,
        c01 = 0,
        c11 = 0,
        x0 = 0,
        x1 = 0;
      for (let i = 0; i < n; i++) {
        const t = u[i],
          s = 1 - t,
          b1 = 3 * t * s * s,
          b2 = 3 * t * t * s,
          near = s * s * s + b1,
          far = b2 + t * t * t,
          a1: EdgePoint = [from[0] * b1, from[1] * b1],
          a2: EdgePoint = [to[0] * b2, to[1] * b2],
          rest: EdgePoint = [
            points[i][0] - a[0] * near - b[0] * far,
            points[i][1] - a[1] * near - b[1] * far
          ];
        c00 += dot(a1, a1);
        c01 += dot(a1, a2);
        c11 += dot(a2, a2);
        x0 += dot(a1, rest);
        x1 += dot(a2, rest);
      }
      const det = c00 * c11 - c01 * c01;
      let first = det ? (x0 * c11 - x1 * c01) / det : 0,
        second = det ? (c00 * x1 - c01 * x0) / det : 0;
      if (!(first > 1e-3 * chord) || !(second > 1e-3 * chord) || first > 3 * total || second > 3 * total)
        first = second = chord / 3;
      const c1: EdgePoint = [a[0] + from[0] * first, a[1] + from[1] * first],
        c2: EdgePoint = [b[0] + to[0] * second, b[1] + to[1] * second];
      let worst = 0;
      split = n >> 1;
      for (let i = 1; i < n - 1; i++) {
        const t = u[i],
          s = 1 - t,
          at = (k: 0 | 1) =>
            s * s * s * a[k] +
            3 * s * s * t * c1[k] +
            3 * s * t * t * c2[k] +
            t * t * t * b[k] -
            points[i][k],
          speed = (k: 0 | 1) =>
            3 * (s * s * (c1[k] - a[k]) + 2 * s * t * (c2[k] - c1[k]) + t * t * (b[k] - c2[k])),
          bend = (k: 0 | 1) => 6 * (s * (c2[k] - 2 * c1[k] + a[k]) + t * (b[k] - 2 * c2[k] + c1[k])),
          r: EdgePoint = [at(0), at(1)],
          d: EdgePoint = [speed(0), speed(1)],
          dd: EdgePoint = [bend(0), bend(1)],
          e = length(r);
        if (e > worst) ((worst = e), (split = i));
        // One Newton step: the parameter whose point on the curve is nearest.
        const slope = dot(d, d) + dot(r, dd);
        if (slope) u[i] = Math.min(1, Math.max(0, t - dot(r, d) / slope));
      }
      if (worst <= tolerance) {
        out.push([c1, c2, b]);
        return;
      }
      if (worst > tolerance * 8) break;
    }
    split = Math.min(n - 2, Math.max(1, split));
    const reach = Math.min(4, split, n - 1 - split),
      back = unit(sub(points[split - reach], points[split + reach]));
    fit(points.slice(0, split + 1), from, back, tolerance, out);
    fit(points.slice(split), [-back[0], -back[1]], to, tolerance, out);
  }

  /**
   * A closed contour as lines and curves. The points are about a unit (a pixel) apart. A corner is
   * where the direction changes by more than `corner` degrees within `reach` points; it is put where
   * the edges on both sides of it meet, as the pixels round it off.
   */
  function curves(
    loop: EdgePoint[],
    { tolerance = 0.25, corner = 35, reach = 4 }: { tolerance?: number; corner?: number; reach?: number } = {}
  ): EdgeOutline {
    const n = loop.length;
    if (n < 8) return { start: loop[0], segments: [...loop.slice(1), loop[0]].map(p => [p] as EdgeSegment) };
    const at = (i: number) => loop[((i % n) + n) % n],
      span = Math.max(1, Math.min(reach, Math.floor(n / 6))),
      run = (from: number, count: number) => Array.from({ length: count }, (_, k) => at(from + k)),
      turn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = line(run(i - span - 1, span + 1)).along,
        b = line(run(i + 1, span + 1)).along;
      turn[i] = Math.abs((Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b)) * 180) / Math.PI);
    }
    const corners: { i: number; p: EdgePoint }[] = [];
    for (let i = 0; i < n; i++) {
      if (turn[i] < corner) continue;
      let sharpest = true;
      for (let k = -span; k <= span && sharpest; k++) {
        const other = turn[(i + k + n) % n];
        if (other > turn[i] || (other === turn[i] && k < 0)) sharpest = false;
      }
      if (!sharpest) continue;
      let p = at(i);
      if (span > 1) {
        const a = line(run(i - span - 1, span)),
          b = line(run(i + 2, span)),
          cross = a.along[0] * b.along[1] - a.along[1] * b.along[0];
        if (Math.abs(cross) >= 0.1) {
          const s = ((b.on[0] - a.on[0]) * b.along[1] - (b.on[1] - a.on[1]) * b.along[0]) / cross,
            meet: EdgePoint = [a.on[0] + a.along[0] * s, a.on[1] + a.along[1] * s];
          if (length(sub(meet, p)) < 1.2) p = meet;
        }
      }
      corners.push({ i, p });
    }
    const segments: EdgeSegment[] = [];
    if (!corners.length) {
      // Round all the way: start where it bends least, in four parts.
      let first = 0;
      for (let i = 1; i < n; i++) if (turn[i] < turn[first]) first = i;
      const way = (i: number) => unit(sub(at(first + i + 2), at(first + i - 2)));
      let from = 0,
        out = way(0);
      const start = out;
      for (const end of [n >> 2, n >> 1, (3 * n) >> 2, n]) {
        const along = end === n ? start : way(end);
        fit(run(first + from, end - from + 1), out, [-along[0], -along[1]], tolerance, segments);
        from = end;
        out = along;
      }
      return { start: at(first), segments };
    }
    corners.forEach(({ i, p }, m) => {
      const end = corners[(m + 1) % corners.length],
        count = (end.i - i + n) % n || n,
        points = [
          p,
          // The rounded-off points next to a corner say nothing about the edge.
          ...run(i + 1, count - 1).filter(q => length(sub(q, p)) > 0.9 && length(sub(q, end.p)) > 0.9),
          end.p
        ],
        look = Math.min(4, points.length - 1);
      fit(
        points,
        unit(sub(points[look], p)),
        unit(sub(points[points.length - 1 - look], end.p)),
        tolerance,
        segments
      );
    });
    return { start: corners[0].p, segments };
  }

  /** An outline as SVG path data (absolute M, L, C, Z), times `scale`. */
  function pathData({ start, segments }: EdgeOutline, scale = 1): string {
    const xy = (p: EdgePoint) => `${Number((p[0] * scale).toFixed(3))} ${Number((p[1] * scale).toFixed(3))}`;
    return `M ${xy(start)} ${segments.map(s => (s.length === 1 ? 'L ' : 'C ') + s.map(xy).join(' ')).join(' ')} Z`;
  }
  /** Is the point inside the loop? */
  function inside([x, y]: EdgePoint, loop: EdgePoint[]): boolean {
    let is = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const [a, b] = loop[i],
        [c, d] = loop[j];
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) is = !is;
    }
    return is;
  }
  return { contour, curves, pathData, area, inside };
})();
if (typeof module === 'object') module.exports = Edges;
