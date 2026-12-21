/* SlotForge Decals — print & cut contours. Physical units are millimetres.
   A decal's cut line is either a rectangle around its frame or a contour that follows its
   artwork, both grown by the sheet's offset. The decal is drawn once and its edge is read between
   the pixels (edges.ts); Clipper2 (vendor/clipper2) then grows it by the exact offset with round
   corners: small gaps (between letters, for example) are bridged so a design gets one cut line, and
   holes are filled. */
var Cutlines = ((DM: DMApi, Edges, Clipper2) => {
  'use strict';
  type Point = { x: number; y: number };
  /** One closed cut line, in millimetres on the sheet. */
  type Polygon = Point[];
  const BRIDGE_MM = 2; // gaps up to about twice this are bridged into one cut line
  // How far a cut line may be from the exact one, in mm, to need fewer points.
  const ROUND = 0.002,
    SIMPLE = 0.004;

  /**
   * How opaque each pixel is (0–255, w × h, `k` pixels per mm, its corner at originX, originY) → the
   * cut lines in millimetres on the sheet, `offset` outside the artwork.
   */
  function contourFromAlpha(
    alpha: Uint8Array,
    w: number,
    h: number,
    k: number,
    originX: number,
    originY: number,
    offset: number,
    bridge = BRIDGE_MM
  ): Polygon[] {
    const { inflatePathsD, simplifyPathsD, booleanOpD, areaD, JoinType, EndType, ClipType, FillRule } =
        Clipper2,
      grow = (paths: Polygon[], by: number): Polygon[] =>
        by ? inflatePathsD(paths, by, JoinType.Round, EndType.Polygon, 2, 4, ROUND) : paths,
      join = (paths: Polygon[]): Polygon[] => booleanOpD(ClipType.Union, paths, null, FillRule.NonZero, 4),
      // Outer lines only: a hole runs the other way round.
      outer = (paths: Polygon[]) => paths.filter(p => areaD(p) > 0),
      edge = (level: number): Polygon[] => {
        const loops = Edges.contour(alpha, w, h, level).filter(l => Math.abs(Edges.area(l)) >= 0.5);
        if (!loops.length) return [];
        // Clipper2 wants outer lines with a positive area.
        const largest = loops.reduce((a, b) => (Math.abs(Edges.area(b)) > Math.abs(Edges.area(a)) ? b : a)),
          turn = Edges.area(largest) < 0;
        const paths = loops.map(l =>
          (turn ? l.slice().reverse() : l).map(([x, y]) => ({ x: x / k, y: y / k }))
        );
        // Points that make no difference go first: the offset is then several times as fast.
        return outer(simplifyPathsD(paths, ROUND / 2, true));
      };
    // Half covered is where a sharp edge is. A soft edge or a glow goes on further: what is still
    // visible there is kept inside the line too.
    const sharp = edge(127.5);
    let grown = grow(join(sharp), offset + bridge);
    if (softens(alpha, w, h)) {
      // On a sharp edge this one lies up to a pixel further out, so it is grown a pixel less.
      const visible = grow(join(edge(24)), Math.max(0, offset + bridge - 1 / k));
      grown = join([...grown, ...visible]);
    }
    const lines = grow(outer(grown), -bridge);
    return simplifyPathsD(outer(join(lines)), SIMPLE, true)
      .filter(p => p.length >= 3 && Math.abs(areaD(p)) * k * k >= 1)
      .map(p => p.map(q => ({ x: originX + q.x, y: originY + q.y })));
  }
  /** Is there a see-through part wider than the edge of a sharp shape? */
  function softens(alpha: Uint8Array, w: number, h: number): boolean {
    let soft = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          a = alpha[i];
        if (a < 24 || a >= 128) continue;
        let near = false;
        for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1) && !near; v++)
          for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++)
            if (alpha[v * w + u] >= 128) near = true;
        if (!near && ++soft > 3) return true;
      }
    return false;
  }
  // Rectangle around the decal's frame (rotates with it), grown by the offset.
  function rectangle(i: SheetItem, offset: number): Polygon[] {
    const a = ((i.rotation || 0) * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      cx = i.x + i.w / 2,
      cy = i.y + i.h / 2,
      hw = i.w / 2 + offset,
      hh = i.h / 2 + offset;
    return [
      [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh]
      ].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }))
    ];
  }
  // Browser only: draws one decal (fonts and images included) and says how opaque each pixel is.
  async function draw(i: SheetItem, p: SheetProject, pad: number, pxPerMm: number, mode: 'all' | 'white') {
    const b = DM.bounds(i),
      vx = b.x - pad,
      vy = b.y - pad,
      vw = b.w + 2 * pad,
      vh = b.h + 2 * pad;
    const k = Math.min(pxPerMm, 2400 / Math.max(vw, vh)),
      w = Math.max(4, Math.ceil(vw * k)),
      h = Math.max(4, Math.ceil(vh * k));
    // Only the fonts this decal uses: embedding every sheet font made each drawing megabytes larger.
    const fonts = DM.fontsFor([i], p.fonts)
      .map(f => `@font-face{font-family:'${f.family}';src:url('${f.data}');}`)
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="none"><style>${fonts}</style>${Art.solidElement(i, 'cut', mode)}</svg>`;
    const img = new Image();
    img.src = Art.url(svg);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx!.drawImage(img, 0, 0, w, h);
    const rgba = ctx!.getImageData(0, 0, w, h).data,
      alpha = new Uint8Array(w * h);
    for (let n = 0; n < w * h; n++) alpha[n] = rgba[n * 4 + 3];
    canvas.width = canvas.height = 1;
    return { alpha, w, h, k, x: vx, y: vy };
  }
  // The decal's cut line, from its drawing.
  async function shape(
    i: SheetItem,
    p: SheetProject,
    offset: number,
    pxPerMm: number,
    bridge = BRIDGE_MM
  ): Promise<Polygon[]> {
    const { alpha, w, h, k, x: vx, y: vy } = await draw(i, p, offset + BRIDGE_MM + 0.5, pxPerMm, 'all');
    // Traced in the pixel worker when there is one (a large decal took up to half a second here).
    const done =
      typeof PixelWork === 'undefined'
        ? null
        : await PixelWork.run({
            job: 'contour',
            alpha: alpha.slice().buffer,
            w,
            h,
            k,
            x: vx,
            y: vy,
            offset,
            bridge
          }).catch(() => null);
    return done || contourFromAlpha(alpha, w, h, k, vx, vy, offset, bridge);
  }
  /**
   * The decal's real outline (no offset; gaps between letters are not bridged, holes are filled). For
   * a decal that is cut as a rectangle, that is its rectangle.
   */
  function outline(i: SheetItem, p: SheetProject): Promise<Polygon[]> {
    if (DM.cutMode(i, p) === 'rect') return Promise.resolve(rectangle(i, 0));
    const key = 'outline|' + signature(i, p, 0, 8);
    let shapes = cache.get(key);
    if (!shapes) {
      // To place decals by, a twentieth of a millimetre is exact enough, and much quicker.
      shapes = shape({ ...i, x: 0, y: 0 }, p, 0, 8, 0).then(found =>
        Clipper2.simplifyPathsD(found, 0.05, true)
      );
      if (cache.size > 400) cache.delete(cache.keys().next().value!);
      cache.set(key, shapes);
      shapes.then(
        found => {
          if (known.size > 400) known.delete(known.keys().next().value!);
          known.set(key, found);
          clearTimeout(telling);
          telling = window.setTimeout(() => api.changed?.(), 60);
        },
        () => cache.delete(key)
      );
    }
    return shapes.then(found => shift(found, i.x, i.y));
  }
  /** The decal's outline if it has been made already, or null. */
  const outlineNow = (i: SheetItem, p: SheetProject): Polygon[] | null => {
    const found = known.get('outline|' + signature(i, p, 0, 8));
    return found ? shift(found, i.x, i.y) : null;
  };
  const known = new Map<string, Polygon[]>(),
    distances = new Map<string, boolean>();
  let telling = 0;
  /**
   * Where a decal's white ink goes, `inwards` mm smaller all round (holes that much larger). White that
   * is printed on its own, not under a colour, keeps its size.
   */
  function whiteOf(i: SheetItem, p: SheetProject, inwards: number): Promise<Polygon[]> {
    const key = `white|${inwards}|` + signature(i, p, 0, 24);
    let white = cache.get(key);
    if (!white) {
      white = makeWhite({ ...i, x: 0, y: 0 }, p, inwards);
      if (cache.size > 400) cache.delete(cache.keys().next().value!);
      cache.set(key, white);
      white.catch(() => cache.delete(key));
    }
    return white.then(found => shift(found, i.x, i.y));
  }
  async function makeWhite(i: SheetItem, p: SheetProject, inwards: number): Promise<Polygon[]> {
    const alone = (x: SheetItem): boolean => x.ink === 'white-only' || !!x.children?.some(alone),
      { alpha, w, h, k, x, y } = await draw(i, p, 0.5, 24, 'white'),
      { inflatePathsD, simplifyPathsD, booleanOpD, areaD, JoinType, EndType, ClipType, FillRule } = Clipper2,
      rings = Edges.contour(alpha, w, h, 127.5)
        .filter(l => Math.abs(Edges.area(l)) >= 0.5)
        .map(l => l.map(([u, v]) => ({ x: u / k, y: v / k })));
    // Even-odd gives shapes a positive area and holes a negative one, whichever way they ran.
    let white: Polygon[] = simplifyPathsD(
      booleanOpD(ClipType.Union, rings, null, FillRule.EvenOdd, 4),
      ROUND / 2,
      true
    );
    if (inwards > 0 && !alone(i))
      white = inflatePathsD(white, -inwards, JoinType.Round, EndType.Polygon, 2, 4, ROUND);
    return white
      .filter(r => r.length > 2 && Math.abs(areaD(r)) > 1e-4)
      .map(r => r.map(q => ({ x: x + q.x, y: y + q.y })));
  }
  /**
   * Are two decals at least `gap` mm apart by their real shapes? null while their outlines are being
   * made; Cutlines.changed is called when there are new ones.
   */
  function apart(a: SheetItem, b: SheetItem, gap: number, p: SheetProject): boolean | null {
    const find = (i: SheetItem): [string, Polygon[] | undefined] => {
      if (DM.cutMode(i, p) === 'rect')
        return [JSON.stringify(rectangle({ ...i, x: 0, y: 0 }, 0)), rectangle({ ...i, x: 0, y: 0 }, 0)];
      const key = 'outline|' + signature(i, p, 0, 8);
      if (!known.has(key)) outline(i, p).catch(() => {});
      return [key, known.get(key)];
    };
    const [ka, one] = find(a),
      [kb, two] = find(b);
    if (!one || !two) return null;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      key = [ka, kb, dx.toFixed(3), dy.toFixed(3), gap].join('|');
    let far = distances.get(key);
    if (far === undefined) {
      const { inflatePathsD, booleanOpD, JoinType, EndType, ClipType, FillRule } = Clipper2,
        // A hair less, so decals placed at exactly the gap are not too close.
        around =
          gap > 0.03 ? inflatePathsD(one, gap - 0.03, JoinType.Round, EndType.Polygon, 2, 4, 0.01) : one;
      far = !booleanOpD(ClipType.Intersection, around, shift(two, dx, dy), FillRule.NonZero, 4).length;
      if (distances.size > 3000) distances.clear();
      distances.set(key, far);
    }
    return far;
  }
  // Cache by decal content and rotation, not position: moving a decal reuses its traced
  // contour. Large image/font strings are shortened in the key.
  const cache = new Map<string, Promise<Polygon[]>>();
  const MOVABLE = new Set(['id', 'name', 'x', 'y', 'page', 'locked', 'carPositions', 'libraryId', 'cutMode']);
  const signature = (i: SheetItem, p: SheetProject, offset: number, k: number) => {
    const top = { ...i };
    for (const key of MOVABLE) delete top[key];
    return (
      offset +
      '|' +
      k +
      '|' +
      DM.fontsFor([i], p.fonts)
        .map(f => f.family)
        .join(',') +
      '|' +
      JSON.stringify(top, (_key, v) =>
        typeof v === 'string' && v.length > 240 ? v.length + ':' + v.slice(0, 80) + v.slice(-80) : v
      )
    );
  };
  const shift = (polygons: Polygon[], dx: number, dy: number): Polygon[] =>
    polygons.map(poly => poly.map(pt => ({ x: pt.x + dx, y: pt.y + dy })));
  async function forItem(
    i: SheetItem,
    p: SheetProject,
    { pxPerMm = 10 }: { pxPerMm?: number } = {}
  ): Promise<Polygon[]> {
    const settings = DM.cutSettings(p.cut),
      mode = DM.cutMode(i, p);
    if (mode === 'none') return [];
    if (mode === 'rect') return rectangle(i, settings.offset);
    const key = signature(i, p, settings.offset, pxPerMm);
    if (!cache.has(key)) {
      if (cache.size > 400) cache.delete(cache.keys().next().value!);
      cache.set(
        key,
        shape({ ...i, x: 0, y: 0 }, p, settings.offset, pxPerMm).catch(e => {
          cache.delete(key);
          throw e;
        })
      );
    }
    return shift((await cache.get(key))!, i.x, i.y);
  }
  async function forPage(
    p: SheetProject,
    page: number,
    options?: { pxPerMm?: number }
  ): Promise<{ item: SheetItem; polygons: Polygon[] }[]> {
    const out: { item: SheetItem; polygons: Polygon[] }[] = [];
    for (const i of p.items.filter(x => x.page === page))
      out.push({ item: i, polygons: await forItem(i, p, options) });
    return out;
  }
  const pathData = (polygons: Polygon[]) =>
    polygons
      .map(
        poly =>
          'M ' + poly.map(pt => `${Number(pt.x.toFixed(3))} ${Number(pt.y.toFixed(3))}`).join(' L ') + ' Z'
      )
      .join(' ');
  const api = {
    /** Called when new outlines are ready (see apart). */
    changed: null as (() => void) | null,
    outline,
    outlineNow,
    apart,
    whiteOf,
    BRIDGE_MM,
    contourFromAlpha,
    rectangle,
    forItem,
    forPage,
    pathData
  };
  return api;
})(
  typeof module === 'object' ? require('./model.js') : DM,
  typeof module === 'object' ? (require('./edges.js') as typeof Edges) : Edges,
  typeof module === 'object' ? (require('../vendor/clipper2/clipper2.js') as typeof Clipper2) : Clipper2
);
if (typeof module === 'object') module.exports = Cutlines;
