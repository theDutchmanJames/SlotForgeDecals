// Smart guides: while decals are dragged, their edges and centres snap to the edges and centres of
// the other decals on the page, the page's middle and its margins, and a line shows what they line
// up with. Equal gaps snap too: a decal dropped between or beside two others at the same distance.
// The window uses it as the global Guides; the tests require the built guides.js.
var Guides = (() => {
  'use strict';
  type Line = { x1: number; y1: number; x2: number; y2: number; gap?: boolean };
  type Result = { dx: number; dy: number; lines: Line[] };
  const ends = (lo: number, size: number) => [lo, lo + size / 2, lo + size];

  /**
   * Snaps a moving box (already moved by dx, dy) to the targets, within tol mm on each axis.
   * page: the sheet's size and margin, whose middle and margins are targets too.
   */
  function snap(
    moving: Box,
    targets: Box[],
    page: { w: number; h: number; margin: number },
    tol: number
  ): Result {
    const sheet: Box = { x: 0, y: 0, w: page.w, h: page.h },
      inner: Box = {
        x: page.margin,
        y: page.margin,
        w: page.w - 2 * page.margin,
        h: page.h - 2 * page.margin
      };
    const axis = (horizontal: boolean) => {
      const lo = (b: Box) => (horizontal ? b.x : b.y),
        size = (b: Box) => (horizontal ? b.w : b.h);
      let best: { shift: number; at: number; boxes: Box[]; gap?: [number, number][] } | null = null;
      const consider = (shift: number, at: number, box: Box, gap?: [number, number][]) => {
        if (Math.abs(shift) > tol) return;
        if (!best || Math.abs(shift) < Math.abs(best.shift) - 1e-6) best = { shift, at, boxes: [box], gap };
        else if (Math.abs(shift - best.shift) < 1e-6 && !gap && !best.gap) best.boxes.push(box);
      };
      const mine = ends(lo(moving), size(moving));
      for (const t of targets)
        for (const v of ends(lo(t), size(t))) for (const m of mine) consider(v - m, v, t);
      consider(size(sheet) / 2 - mine[1], size(sheet) / 2, sheet);
      for (const v of [lo(inner), lo(inner) + size(inner)])
        for (const m of [mine[0], mine[2]]) consider(v - m, v, inner);
      // Equal gaps, with decals that overlap the moving one across the axis (in the same row or column).
      const across = (b: Box) =>
        horizontal
          ? b.y < moving.y + moving.h && moving.y < b.y + b.h
          : b.x < moving.x + moving.w && moving.x < b.x + b.w;
      const row = targets.filter(across).sort((a, b) => lo(a) - lo(b));
      for (let n = 0; n + 1 < row.length; n++) {
        const a = row[n],
          b = row[n + 1],
          gap = lo(b) - (lo(a) + size(a));
        if (gap <= 0) continue;
        // Beside the pair: after b, or before a, at the same gap.
        const after = lo(b) + size(b) + gap,
          before = lo(a) - gap - size(moving);
        consider(after - lo(moving), after, b, [
          [lo(a) + size(a), lo(b)],
          [lo(b) + size(b), after]
        ]);
        consider(before - lo(moving), before, a, [
          [before + size(moving), lo(a)],
          [lo(a) + size(a), lo(b)]
        ]);
      }
      // Between two neighbours, at equal distance from each.
      for (let n = 0; n + 1 < row.length; n++) {
        const a = row[n],
          b = row[n + 1],
          room = lo(b) - (lo(a) + size(a)) - size(moving);
        if (room <= 0) continue;
        const at = lo(a) + size(a) + room / 2;
        consider(at - lo(moving), at, a, [
          [lo(a) + size(a), at],
          [at + size(moving), lo(b)]
        ]);
      }
      return best as { shift: number; at: number; boxes: Box[]; gap?: [number, number][] } | null;
    };
    const gx = axis(true),
      gy = axis(false),
      dx = gx?.shift || 0,
      dy = gy?.shift || 0,
      m = { x: moving.x + dx, y: moving.y + dy, w: moving.w, h: moving.h },
      lines: Line[] = [];
    if (gx) {
      if (gx.gap) {
        const y = m.y + m.h / 2;
        for (const [a, b] of gx.gap) lines.push({ x1: a, y1: y, x2: b, y2: y, gap: true });
      } else {
        const boxes = [m, ...gx.boxes];
        lines.push({
          x1: gx.at,
          y1: Math.min(...boxes.map(b => b.y)),
          x2: gx.at,
          y2: Math.max(...boxes.map(b => b.y + b.h))
        });
      }
    }
    if (gy) {
      if (gy.gap) {
        const x = m.x + m.w / 2;
        for (const [a, b] of gy.gap) lines.push({ x1: x, y1: a, x2: x, y2: b, gap: true });
      } else {
        const boxes = [m, ...gy.boxes];
        lines.push({
          x1: Math.min(...boxes.map(b => b.x)),
          y1: gy.at,
          x2: Math.max(...boxes.map(b => b.x + b.w)),
          y2: gy.at
        });
      }
    }
    return { dx, dy, lines };
  }
  /** The guide lines as SVG, k mm being one screen pixel; equal gaps get end marks. */
  function markup(lines: Line[], k: number) {
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    return `<g id="smart-guides" pointer-events="none" stroke="#ff2d95" stroke-width="${k}">${lines
      .map(l => {
        if (!l.gap) return line(l.x1, l.y1, l.x2, l.y2);
        const t = 4 * k,
          across = l.y1 === l.y2;
        return (
          line(l.x1, l.y1, l.x2, l.y2) +
          (across
            ? line(l.x1, l.y1 - t, l.x1, l.y1 + t) + line(l.x2, l.y2 - t, l.x2, l.y2 + t)
            : line(l.x1 - t, l.y1, l.x1 + t, l.y1) + line(l.x2 - t, l.y2, l.x2 + t, l.y2))
        );
      })
      .join('')}</g>`;
  }
  return { snap, markup };
})();
if (typeof module === 'object') module.exports = Guides;
