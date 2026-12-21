// Any flat-coloured decal as exact shapes: it is drawn large, and its edges are read between the
// pixels (trace-core.ts), which is within about 0.005 mm. Warp uses it to keep vector decals vector, and
// "Turn into shapes" makes text and logos into shapes for Edit points and Merge & cut. The result is
// compared with the drawing before it is used; fades and pictures cannot be done this way.
const ToShapes = (() => {
  'use strict';
  type Traced = { svg: string; width: number; height: number };
  /** Is all of it in flat colours: no pictures, fades or patterns? */
  function flat(i: SheetItem): boolean {
    if (i.kind === 'image' || i.gradient) return false;
    if (i.kind === 'svg') return !/<image|<(linear|radial)Gradient|<pattern/i.test(i.svg || '');
    return !i.children || i.children.every(flat);
  }
  /** Traces a canvas in the trace worker, all its colours and at the finest detail. */
  function run(pixels: ImageData): Promise<Traced> {
    return new Promise((resolve, reject) => {
      const worker = new Worker('trace-worker.js'),
        done = (act: () => void) => {
          clearTimeout(timer);
          worker.terminate();
          act();
        },
        timer = setTimeout(() => done(() => reject(Error('Making the shapes took too long.'))), 45000);
      worker.onerror = () => done(() => reject(Error('The shapes could not be made.')));
      worker.onmessage = e =>
        done(() => (e.data.error ? reject(Error(e.data.error)) : resolve(e.data.result as Traced)));
      const copy = pixels.data.slice();
      worker.postMessage(
        {
          width: pixels.width,
          height: pixels.height,
          buffer: copy.buffer,
          settings: { colors: 16, detail: 'fine', threshold: 128, tolerance: 0.3 }
        },
        [copy.buffer]
      );
    });
  }
  /** Do the shapes look the same as the drawing? Up to 0.2 % of it may differ (its tiniest details). */
  async function same(pixels: ImageData, svg: string): Promise<boolean> {
    const { width: w, height: h, data: a } = pixels,
      image = new Image();
    image.src = Art.url(svg.replace('<svg ', `<svg width="${w}" height="${h}" `));
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, w, h);
    const b = ctx.getImageData(0, 0, w, h).data,
      differ = (p: number, q: number, x: ArrayLike<number>, y: ArrayLike<number>) => {
        const s = x[p + 3] / 255,
          t = y[q + 3] / 255;
        let most = Math.abs(x[p + 3] - y[q + 3]);
        for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs(x[p + k] * s - y[q + k] * t));
        return most;
      };
    let visible = 0,
      off = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        if (a[p + 3] > 127) visible++;
        const d = differ(p, p, a, b);
        if (d <= 12) continue;
        // On an edge the two drawings may differ a little; in a flat part they may not.
        const calm =
          (!x || differ(p, p - 4, a, a) < 14) &&
          (!y || differ(p, p - w * 4, a, a) < 14) &&
          (x === w - 1 || differ(p, p + 4, a, a) < 14) &&
          (y === h - 1 || differ(p, p + w * 4, a, a) < 14);
        if (calm || d > 160) off++;
      }
    canvas.width = canvas.height = 1;
    return off <= Math.max(3, visible * 0.002);
  }
  /** The canvas's drawing as shapes (an SVG in its pixels), or null if they would not look the same. */
  async function trace(canvas: HTMLCanvasElement): Promise<Traced | null> {
    const pixels = canvas
      .getContext('2d', { willReadFrequently: true })!
      .getImageData(0, 0, canvas.width, canvas.height);
    try {
      const traced = await run(pixels);
      return (await same(pixels, traced.svg)) ? traced : null;
    } catch {
      return null;
    }
  }
  /** Path data (M, L, C, Z) as contours for a path decal, every point through `place`. */
  function contours(d: string, place: (p: [number, number]) => [number, number]) {
    type Node = { p: [number, number]; i: [number, number]; o: [number, number] };
    const out: { closed: true; nodes: Node[] }[] = [];
    let nodes: Node[] = [];
    for (const [, op, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const v = (rest.match(/-?[\d.]+/g) || []).map(Number),
        at = (n: number) => place([v[n], v[n + 1]]);
      if (op === 'M') ((nodes = [{ p: at(0), i: at(0), o: at(0) }]), out.push({ closed: true, nodes }));
      else if (op === 'L') nodes.push({ p: at(0), i: at(0), o: at(0) });
      else if (op === 'C') {
        nodes[nodes.length - 1].o = at(0);
        nodes.push({ p: at(4), i: at(2), o: at(4) });
      } else {
        // The last point is the first one again: its curve comes into the first.
        const last = nodes[nodes.length - 1];
        if (nodes.length > 1 && Math.hypot(last.p[0] - nodes[0].p[0], last.p[1] - nodes[0].p[1]) < 1e-3) {
          nodes[0].i = last.i;
          nodes.pop();
        }
      }
    }
    return out.filter(c => c.nodes.length > 1);
  }
  /**
   * The decal as shapes in the same place: one path for a decal in one colour, a group with a path
   * for each colour otherwise. Its turn and flips are in the shapes.
   */
  async function convert(item: SheetItem): Promise<SheetItem> {
    if (item.locked) throw Error('Unlock this decal first.');
    if (!flat(item))
      throw Error(
        'Only artwork in flat colours can become shapes. Pictures: use Trace to vector. Fades: remove the fade first.'
      );
    const upright = {
        ...item,
        x: 0,
        y: 0,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        ink: 'colour',
        locked: false
      },
      image = new Image();
    image.src = Art.url(Art.standalone(upright, activeFonts()));
    await image.decode();
    // A little room around it, so an edge on the decal's border is an edge in the drawing too.
    const k = Math.min(60, 1500 / Math.max(item.w, item.h)),
      pad = 8,
      canvas = document.createElement('canvas');
    canvas.width = Math.ceil(item.w * k) + 2 * pad;
    canvas.height = Math.ceil(item.h * k) + 2 * pad;
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(image, pad, pad, item.w * k, item.h * k);
    const traced = await trace(canvas);
    canvas.width = canvas.height = 1;
    if (!traced) throw Error('This artwork is too detailed to become shapes. It stays as it is.');
    const a = (item.rotation * Math.PI) / 180,
      cx = item.x + item.w / 2,
      cy = item.y + item.h / 2,
      place = ([px, py]: [number, number]): [number, number] => {
        const x = ((px - pad) / k - item.w / 2) * (item.flipX ? -1 : 1),
          y = ((py - pad) / k - item.h / 2) * (item.flipY ? -1 : 1);
        return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
      };
    const parts: { fill: string; contours: ReturnType<typeof contours> }[] = [];
    for (const [, fill, d] of traced.svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)) {
      const more = contours(d, place),
        last = parts[parts.length - 1],
        points = (list: typeof more) => list.reduce((n, c) => n + c.nodes.length, 0);
      if (
        last &&
        last.fill === fill &&
        last.contours.length + more.length <= 200 &&
        points(last.contours) + points(more) <= 2048
      )
        last.contours.push(...more);
      else parts.push({ fill, contours: more });
    }
    const colour = (rgb: string) =>
      '#' + (rgb.match(/\d+/g) || []).map(n => Number(n).toString(16).padStart(2, '0')).join('');
    const paths = parts.map((part, n) =>
      PathTools.artwork(part.contours, {
        name: parts.length > 1 ? `${item.name} ${n + 1}` : item.name,
        fill: colour(part.fill),
        strokeWidth: 0,
        page: item.page,
        ink: item.ink
      })
    );
    const out = paths.length > 1 ? DM.group(paths) : paths[0];
    Object.assign(out, {
      id: item.id,
      name: item.name,
      opacity: item.opacity,
      ink: item.ink,
      page: item.page
    });
    if (item.cutMode) out.cutMode = item.cutMode;
    if (item.carPositions) {
      out.carPositions = DM.clone(item.carPositions);
      for (const pos of Object.values(out.carPositions) as { x: number; y: number }[]) {
        pos.x += out.x - item.x;
        pos.y += out.y - item.y;
      }
    }
    return DM.validateItem(out);
  }
  return { flat, trace, convert };
})();
