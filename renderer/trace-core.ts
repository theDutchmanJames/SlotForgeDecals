/* Picture to vector shapes. The colours come from the flat parts of the picture; a pixel on an edge
   is a mix of the colours beside it, and the mix says where in the pixel the edge runs (edges.ts
   finds it and fits lines, curves and corners). The window and the trace worker use this as the
   global DecalTrace; the tests require the built trace-core.js. */
var DecalTrace = (Edges => {
  'use strict';
  type TraceOptions = {
    colors: number;
    threshold: number;
    detail: 'smooth' | 'balanced' | 'fine';
    removeWhite: boolean;
  };
  /** RGBA pixels, 4 bytes each. */
  type Pixels = { width: number; height: number; data: Uint8ClampedArray | ArrayLike<number> };
  type RGB = [number, number, number];
  /** A colour and how many pixels have it. */
  type Bin = [number, number, number, number];
  const MAX_EDGE = 1536;
  function options(raw: Record<string, any> = {}): TraceOptions {
    const colors = Number(raw.colors ?? 6),
      threshold = Number(raw.threshold ?? 128);
    if (!Number.isInteger(colors) || colors < 1 || colors > 16)
      throw Error('Choose between 1 and 16 colours.');
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 254)
      throw Error('Transparency threshold must be between 1 and 254.');
    const detail = raw.detail ?? 'balanced';
    if (!['smooth', 'balanced', 'fine'].includes(detail)) throw Error('Choose a supported detail level.');
    return { colors, threshold, detail, removeWhite: raw.removeWhite === true };
  }
  function removeWhiteEdges(data: Uint8ClampedArray, w: number, h: number): number {
    const visited = new Uint8Array(w * h),
      queue = new Uint32Array(w * h);
    let read = 0,
      write = 0,
      removed = 0;
    const add = (n: number) => {
      if (visited[n]) return;
      visited[n] = 1;
      const p = n * 4;
      if (data[p + 3] === 0 || (data[p] >= 245 && data[p + 1] >= 245 && data[p + 2] >= 245))
        queue[write++] = n;
    };
    for (let x = 0; x < w; x++) {
      add(x);
      add((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      add(y * w);
      add(y * w + w - 1);
    }
    while (read < write) {
      const n = queue[read++],
        p = n * 4;
      if (data[p + 3]) removed++;
      data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
      const x = n % w;
      if (x) add(n - 1);
      if (x < w - 1) add(n + 1);
      if (n >= w) add(n - w);
      if (n < w * (h - 1)) add(n + w);
    }
    return removed;
  }
  const far = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const FLAT = 1,
    CLEAR = 2;
  /** Checks the picture and settings; clears what is below the transparency threshold or white around it. */
  function prepare(image: Pixels, raw?: Record<string, any>) {
    const settings = options(raw),
      { width, height } = image;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > MAX_EDGE ||
      height > MAX_EDGE ||
      !image.data ||
      image.data.length !== width * height * 4
    )
      throw Error('Invalid tracing image. Use at most 1536 pixels per edge.');
    const n = width * height,
      data = new Uint8ClampedArray(image.data),
      // How much of each pixel counts: half at the threshold, so that is where the edge is found.
      alpha = new Float32Array(n);
    let translucent = 0,
      visible = 0;
    for (let i = 0; i < n; i++) {
      const p = i * 4,
        a = data[p + 3];
      if (a > 0 && a < 255) translucent++;
      alpha[i] =
        a < settings.threshold
          ? (a / settings.threshold) * 0.5
          : 0.5 + ((a - settings.threshold) / (255 - settings.threshold)) * 0.5;
      if (a < settings.threshold) data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
      else data[p + 3] = 255;
    }
    const removed = settings.removeWhite ? removeWhiteEdges(data, width, height) : 0;
    for (let i = 0; i < n; i++) if (data[i * 4 + 3]) visible++;
    if (!visible)
      throw Error(
        'No visible artwork remains. Lower the transparency threshold or keep the white background.'
      );
    return { image: { width, height, data }, alpha, visible, settings, translucent, removed };
  }
  /** Up to `count` colours that really cover a part of the picture, not the mixes on its edges. */
  function paletteFor(solid: Bin[], all: Bin[], count: number, visible: number): RGB[] {
    const palette: RGB[] = [
      (solid.length ? solid : all).reduce((a, b) => (b[3] > a[3] ? b : a)).slice(0, 3) as RGB
    ];
    // First colours with an area of their own; then, clearly different, those of thin lines and dots.
    for (const [bins, apart, least] of [
      [solid, 600, Math.max(4, visible * 0.0004)],
      [all, 3600, Math.max(4, visible * 0.0005)]
    ] as [Bin[], number, number][])
      while (palette.length < count) {
        let best: Bin | null = null,
          score = 0;
        for (const bin of bins) {
          if (bin[3] < least) continue;
          const d = Math.min(...palette.map(c => far(c, bin)));
          if (d > apart && d * Math.sqrt(bin[3]) > score) ((score = d * Math.sqrt(bin[3])), (best = bin));
        }
        if (!best) break;
        palette.push(best.slice(0, 3) as RGB);
      }
    for (let pass = 0; pass < 8; pass++) {
      const sums = palette.map(() => [0, 0, 0, 0]);
      for (const bin of all) {
        const sum = sums[nearest(bin, palette)];
        for (let k = 0; k < 3; k++) sum[k] += bin[k] * bin[3];
        sum[3] += bin[3];
      }
      sums.forEach((s, c) => {
        if (s[3]) palette[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
      });
    }
    return palette;
  }
  function nearest(colour: ArrayLike<number>, palette: ArrayLike<number>[]): number {
    let best = 0;
    for (let c = 1; c < palette.length; c++)
      if (far(palette[c], colour) < far(palette[best], colour)) best = c;
    return best;
  }

  /**
   * The picture's colours, and for each of them how much of every pixel it covers (0–1). `noisy`: the
   * flat parts are not quite flat, as in a JPEG or a photo.
   */
  function layers(p: ReturnType<typeof prepare>, source: ArrayLike<number>) {
    const { width: w, height: h, data } = p.image,
      n = w * h,
      { alpha, settings } = p,
      // White taken away around the artwork: its edge pixels are still mixed with that white.
      white = (i: number) => p.removed > 0 && !data[i * 4 + 3] && source[i * 4 + 3] >= settings.threshold,
      value = (i: number): [number, number, number, number] => [
        source[i * 4] * alpha[i],
        source[i * 4 + 1] * alpha[i],
        source[i * 4 + 2] * alpha[i],
        alpha[i] * 255
      ];
    const step = (a: number, b: number) =>
      Math.max(
        Math.abs(source[a * 4] - source[b * 4]),
        Math.abs(source[a * 4 + 1] - source[b * 4 + 1]),
        Math.abs(source[a * 4 + 2] - source[b * 4 + 2]),
        Math.abs(source[a * 4 + 3] - source[b * 4 + 3])
      );
    const kind = new Uint8Array(n);
    let flat = 0,
      uneven = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (white(i) || source[i * 4 + 3] < 4) {
          kind[i] = CLEAR;
          continue;
        }
        if (!data[i * 4 + 3]) continue;
        const left = x ? step(i, i - 1) : 0,
          up = y ? step(i, i - w) : 0;
        if (left > 13 || up > 13 || (x < w - 1 && step(i, i + 1) > 13) || (y < h - 1 && step(i, i + w) > 13))
          continue;
        kind[i] = FLAT;
        flat++;
        if (left || up) uneven++;
      }
    // Almost nothing flat (a photo, or very small lettering): every visible pixel counts.
    const usable = flat > p.visible * 0.25,
      counts = (i: number) => (usable ? kind[i] === FLAT : kind[i] !== CLEAR && data[i * 4 + 3] > 0);
    const histogram = (use: (i: number) => boolean): Bin[] => {
      const bins = new Map<number, number[]>();
      for (let i = 0; i < n; i++) {
        if (!use(i)) continue;
        const key = ((source[i * 4] >> 3) << 10) | ((source[i * 4 + 1] >> 3) << 5) | (source[i * 4 + 2] >> 3);
        let bin = bins.get(key);
        if (!bin) bins.set(key, (bin = [0, 0, 0, 0]));
        for (let k = 0; k < 3; k++) bin[k] += source[i * 4 + k];
        bin[3]++;
      }
      return [...bins.values()].map(b => [b[0] / b[3], b[1] / b[3], b[2] / b[3], b[3]] as Bin);
    };
    const all = histogram(counts),
      solid = usable
        ? histogram(i => {
            const x = i % w;
            if (!x || x === w - 1 || i < w || i >= n - w) return false;
            for (const o of [0, -1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1])
              if (kind[i + o] !== FLAT) return false;
            return true;
          })
        : all,
      palette = paletteFor(solid, all, settings.colors, p.visible),
      none = palette.length,
      // What a pixel can be a mix of: the colours, and what is around the artwork.
      mixes: number[][] = [...palette.map(c => [...c, 255]), p.removed ? [255, 255, 255, 255] : [0, 0, 0, 0]],
      cover = palette.map(() => new Float32Array(n)),
      label = new Int8Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (kind[i] === CLEAR) label[i] = none;
      else if (counts(i)) {
        const c = nearest([source[i * 4], source[i * 4 + 1], source[i * 4 + 2]], palette);
        label[i] = c;
        cover[c][i] = data[i * 4 + 3] ? 1 : 0;
      }
    }
    const every = mixes.map((_, c) => c);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (label[i] >= 0) continue;
        // The colours beside this edge; a blurred edge is wider, so look on until there are two.
        const near = new Set<number>();
        for (let reach = 1; reach <= 6 && (reach <= 2 || near.size < 2); reach++)
          for (let v = Math.max(0, y - reach); v <= Math.min(h - 1, y + reach); v++)
            for (let u = Math.max(0, x - reach); u <= Math.min(w - 1, x + reach); u++) {
              if (Math.max(Math.abs(u - x), Math.abs(v - y)) < reach) continue;
              const c = label[v * w + u];
              if (c >= 0) near.add(c);
            }
        const pixel = value(i),
          list = near.size ? [...near] : every,
          away = (c: number) => mixes[c].reduce((sum, m, k) => sum + (m - pixel[k]) ** 2, 0),
          closest = (from: number[]) => from.reduce((a, b) => (away(b) < away(a) ? b : a));
        let a = closest(list),
          b = a,
          part = 1,
          best = Infinity;
        for (let one = 0; one < list.length; one++)
          for (let two = one + 1; two < list.length; two++) {
            const c = mixes[list[one]],
              d = mixes[list[two]];
            let down = 0,
              up = 0,
              off = 0;
            for (let k = 0; k < 4; k++) {
              down += (c[k] - d[k]) ** 2;
              up += (pixel[k] - d[k]) * (c[k] - d[k]);
            }
            const t = Math.min(1, Math.max(0, up / (down || 1)));
            for (let k = 0; k < 4; k++) off += (pixel[k] - d[k] - t * (c[k] - d[k])) ** 2;
            if (off < best) ((best = off), (a = list[one]), (b = list[two]), (part = t));
          }
        // Not a mix of its neighbours: a thin line or dot in a colour of its own.
        if (near.size < 2 && best > 1500) ((a = b = closest(every)), (part = 1));
        if (a < none) cover[a][i] += part;
        if (b < none && b !== a) cover[b][i] += 1 - part;
      }
    return { palette, cover, noisy: uneven > flat * 0.05 || !usable };
  }
  /** Softens the covers a little: compression noise makes the edges bumpy. */
  function soften(cover: Float32Array[], w: number, h: number, times: number) {
    const half = new Float32Array(w * h);
    for (let pass = 0; pass < times; pass++)
      for (const f of cover) {
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            half[i] = (f[x ? i - 1 : i] + 2 * f[i] + f[x < w - 1 ? i + 1 : i]) / 4;
          }
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            f[i] = (half[y ? i - w : i] + 2 * half[i] + half[y < h - 1 ? i + w : i]) / 4;
          }
      }
  }

  /**
   * How much of each pixel colour c covers, with what it runs on under the colours above it: all the way
   * where they fill a hole in it completely, and a good pixel, with a smooth edge, elsewhere.
   */
  function under(cover: Float32Array[], c: number, above: number[], w: number, h: number): Float32Array {
    const own = cover[c],
      field = own.slice();
    if (!above.length) return field;
    const over = new Float32Array(w * h);
    for (const o of above) for (let i = 0; i < over.length; i++) over[i] += cover[o][i];
    // Holes: every connected part without this colour that the ones above cover.
    const seen = new Uint8Array(w * h),
      part: number[] = [];
    for (let from = 0; from < over.length; from++) {
      if (seen[from] || own[from] >= 0.5 || over[from] < 0.5) continue;
      part.length = 0;
      part.push(from);
      seen[from] = 1;
      let covered = true;
      for (let n = 0; n < part.length; n++) {
        const i = part[n],
          x = i % w;
        if (own[i] + over[i] < 0.9 || !x || x === w - 1 || i < w || i >= over.length - w) covered = false;
        for (const m of [
          x ? i - 1 : i,
          x < w - 1 ? i + 1 : i,
          i >= w ? i - w : i,
          i < over.length - w ? i + w : i
        ])
          if (!seen[m] && own[m] < 0.5) ((seen[m] = 1), part.push(m));
      }
      if (covered) for (const i of part) field[i] = 1;
    }
    // Along an open edge: a wide average of the colour falls off evenly, so its edge is smooth.
    const half = new Float32Array(w * h),
      REACH = 2,
      SIZE = 2 * REACH + 1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let u = -REACH; u <= REACH; u++) sum += own[y * w + Math.min(w - 1, Math.max(0, x + u))];
        half[y * w + x] = sum / SIZE;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!over[i] || field[i] === 1) continue;
        let sum = 0;
        for (let v = -REACH; v <= REACH; v++) sum += half[Math.min(h - 1, Math.max(0, y + v)) * w + x];
        field[i] = Math.min(1, own[i] + over[i] * Math.min(1, (2 * sum) / SIZE));
      }
    return field;
  }
  function trace(image: Pixels, raw?: Record<string, any>) {
    const p = prepare(image, raw),
      { width: w, height: h } = p.image,
      { palette, cover, noisy } = layers(p, image.data),
      detail = p.settings.detail,
      // tolerance: how far a curve may be from the edge, in pixels; least: the smallest shape, in pixels.
      fine = { smooth: 0.6, balanced: 0.25, fine: 0.15 }[detail],
      // (A drawing made large just to be traced says itself how closely to follow its edges.)
      own = Number(raw?.tolerance),
      tolerance = own > 0 && own <= 2 ? own : noisy ? Math.max(fine, detail === 'fine' ? 0.25 : 0.35) : fine,
      least = { smooth: 16, balanced: noisy ? 8 : 5, fine: 2 }[detail],
      reach = noisy ? 6 : 4;
    if (noisy) soften(cover, w, h, detail === 'fine' ? 1 : 2);
    const size = cover.map(f => f.reduce((a, b) => a + b, 0)),
      order = palette
        .map((_, c) => c)
        .filter(c => size[c] > 1)
        .sort((a, b) => size[b] - size[a] || a - b),
      shapes: string[] = [];
    let colors = 0;
    order.forEach((c, rank) => {
      // A colour runs on under the ones drawn over it, so no gap shows between them.
      const field = under(cover, c, order.slice(rank + 1), w, h);
      const loops = Edges.contour(field, w, h, 0.5)
        .map(loop => ({ loop, area: Edges.area(loop), holes: [] as [number, number][][] }))
        .filter(l => Math.abs(l.area) >= least);
      if (!loops.length) return;
      const sign = Math.sign(loops.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a)).area),
        outer = loops.filter(l => Math.sign(l.area) === sign);
      for (const hole of loops)
        if (Math.sign(hole.area) !== sign) {
          // The smallest shape around it.
          const around = outer
            .filter(o => Math.abs(o.area) > Math.abs(hole.area) && Edges.inside(hole.loop[0], o.loop))
            .sort((a, b) => Math.abs(a.area) - Math.abs(b.area))[0];
          around?.holes.push(hole.loop);
        }
      const fill = `rgb(${palette[c].map(v => Math.round(v)).join(',')})`;
      for (const o of outer) {
        const d = [o.loop, ...o.holes]
          .map(loop => Edges.pathData(Edges.curves(loop, { tolerance, reach })))
          .join(' ');
        shapes.push(`<path fill="${fill}" d="${d}"/>`);
      }
      colors++;
    });
    if (!shapes.length)
      throw Error('No shapes were found. Try Fine detail or a lower transparency threshold.');
    if (shapes.length > 18000)
      throw Error('This trace has too many shapes. Reduce colours or choose Smooth detail.');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${shapes.join('')}</svg>`;
    if (svg.length > 12e6) throw Error('This trace is too complex. Reduce colours or choose Smooth detail.');
    return {
      svg,
      paths: shapes.length,
      colors,
      translucent: p.translucent,
      removed: p.removed,
      width: w,
      height: h,
      settings: p.settings
    };
  }
  return { options, prepare, trace, MAX_EDGE };
})(typeof module === 'object' ? (require('./edges.js') as typeof Edges) : Edges);
if (typeof module === 'object') module.exports = DecalTrace;
