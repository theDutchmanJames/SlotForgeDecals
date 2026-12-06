'use strict';
// Mirroring a picture while some parts stay readable: for a flat logo where lettering (a badge, an
// emblem) sits on artwork that should point the other way, such as a flag behind it. The picture
// is flipped, then each kept part is copied back unflipped into the place where its flipped copy
// landed. Parts are rectangles and ovals: both look the same mirrored, so the copy covers its
// flipped copy exactly. Mirroring again with the parts' new places gives back the original pixels.
type KeepPart = { shape: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number };
const MirrorParts = (() => {
  const MAX_PARTS = 20;
  // Whether the pixel at (x, y) inside a part's box belongs to the part (its centre is tested).
  function inside(p: KeepPart, x: number, y: number) {
    if (p.shape === 'rect') return true;
    const dx = (x + 0.5) / p.w - 0.5,
      dy = (y + 0.5) / p.h - 0.5;
    return dx * dx + dy * dy <= 0.25;
  }
  /** The parts' places once the picture (width pixels wide) is mirrored. */
  function mirrored(parts: KeepPart[], width: number): KeepPart[] {
    return parts.map(p => ({ ...p, x: width - p.x - p.w }));
  }
  /** RGBA pixels (w × h) mirrored left to right, with the kept parts copied back unflipped. */
  function mirrorPixels(data: Uint8ClampedArray, w: number, h: number, parts: KeepPart[]) {
    if (data.length !== w * h * 4) throw Error('The picture data does not match its size.');
    const out = new Uint8ClampedArray(data.length),
      row = w * 4;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const from = y * row + x * 4,
          to = y * row + (w - 1 - x) * 4;
        out[to] = data[from];
        out[to + 1] = data[from + 1];
        out[to + 2] = data[from + 2];
        out[to + 3] = data[from + 3];
      }
    for (const p of parts) {
      const left = w - p.x - p.w;
      for (let y = 0; y < p.h; y++)
        for (let x = 0; x < p.w; x++) {
          if (!inside(p, x, y)) continue;
          const from = (p.y + y) * row + (p.x + x) * 4,
            to = (p.y + y) * row + (left + x) * 4;
          out[to] = data[from];
          out[to + 1] = data[from + 1];
          out[to + 2] = data[from + 2];
          out[to + 3] = data[from + 3];
        }
    }
    return out;
  }

  // In the window: decode a picture, mirror it with its parts, and encode it as a PNG.
  async function pixels(src: string) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    return { canvas, ctx, data: ctx.getImageData(0, 0, canvas.width, canvas.height) };
  }
  async function mirrorSource(src: string, parts: KeepPart[], width: number) {
    const { canvas, ctx, data } = await pixels(src);
    // A picture stored at another size than recorded: the parts follow it.
    const k = canvas.width / width,
      scaled =
        k === 1
          ? parts
          : parts.map(p => {
              const x = Math.round(p.x * k),
                y = Math.round(p.y * k);
              return {
                ...p,
                x,
                y,
                w: Math.max(1, Math.min(canvas.width - x, Math.round(p.w * k))),
                h: Math.max(1, Math.min(canvas.height - y, Math.round(p.h * k)))
              };
            });
    const out = mirrorPixels(data.data, canvas.width, canvas.height, scaled);
    ctx.putImageData(new ImageData(out, canvas.width, canvas.height), 0, 0);
    const result = canvas.toDataURL('image/png');
    canvas.width = canvas.height = 1;
    return result;
  }
  /**
   * The new picture of an image decal mirrored with its kept parts, and the parts' new places. A
   * retained original from Crop & remove background is mirrored the same way (its crop too), so
   * adjusting the crop later keeps the mirror. The decal's own flip settings are left as they are.
   */
  async function bake(item: SheetItem): Promise<Partial<SheetItem>> {
    const parts = item.keepParts as KeepPart[];
    const result: Partial<SheetItem> = {
      src: await mirrorSource(item.src, parts, item.pixelsW),
      keepParts: mirrored(parts, item.pixelsW)
    };
    if (item.imageSource && item.imageEdits) {
      const s = item.imageSource,
        crop = item.imageEdits.crop;
      const shifted = parts.map(p => ({ ...p, x: p.x + crop.x, y: p.y + crop.y }));
      result.imageSource = { ...s, src: await mirrorSource(s.src, shifted, s.pixelsW) };
      result.imageEdits = { ...item.imageEdits, crop: { ...crop, x: s.pixelsW - crop.x - crop.w } };
    }
    return result;
  }
  return { MAX_PARTS, inside, mirrored, mirrorPixels, pixels, bake };
})();
if (typeof module === 'object') module.exports = MirrorParts;
