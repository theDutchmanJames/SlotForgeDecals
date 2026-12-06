'use strict';
// Splitting a vector file into its parts on import (Import bay, "Split into parts"). The parts are
// the file's own top-level elements (descending through a single wrapping group, as Illustrator
// and Inkscape layers usually are). Each part becomes an 'svg' decal: a copy of the whole file
// with the other parts taken out and a viewBox tight around it, so <defs>, <style>, gradients and
// clipping keep working. The parts go into one group that looks exactly like the whole file.
// A file stays whole when splitting could change how it looks: parts that refer to each other,
// blend modes between them, or fewer than 2 or more than 20 parts.
const SvgSplit = (() => {
  const MAX_PARTS = 20;
  // Not drawn by themselves: kept in every part.
  const KEEP = new Set([
    'defs',
    'style',
    'title',
    'desc',
    'metadata',
    'clippath',
    'mask',
    'symbol',
    'pattern',
    'lineargradient',
    'radialgradient',
    'filter',
    'marker'
  ]);
  // CSS that depends on an element's siblings: there the other parts are hidden instead of taken out.
  const STRUCTURAL = /:(nth-|first-|last-|only-)|[+~]/;
  type Analysis =
    { ok: true; doc: Document; parts: Element[]; hide: boolean } | { ok: false; reason: string };

  function analyze(svg: string): Analysis {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
      root = doc.documentElement;
    if (root.localName !== 'svg' || doc.querySelector('parsererror'))
      return { ok: false, reason: 'the file could not be read' };
    let level: Element = root,
      parts: Element[] = [];
    for (let depth = 0; depth < 6; depth++) {
      parts = [...level.children].filter(c => !KEEP.has(c.localName.toLowerCase()));
      if (parts.length === 1 && parts[0].localName === 'g') level = parts[0];
      else break;
    }
    if (parts.length < 2) return { ok: false, reason: 'it is drawn as one piece' };
    if (parts.length > MAX_PARTS)
      return { ok: false, reason: `it has ${parts.length} pieces; up to ${MAX_PARTS} are split` };
    const css = [...doc.querySelectorAll('style')].map(s => s.textContent || '').join('\n');
    if (
      /blend-mode/i.test(css) ||
      [...doc.querySelectorAll('*')].some(
        e => /blend-mode/i.test(e.getAttribute('style') || '') || e.hasAttribute('mix-blend-mode')
      )
    )
      return { ok: false, reason: 'its pieces blend into each other' };
    // A piece that uses something defined inside another piece cannot stand alone.
    const owner = (el: Element | null) => parts.findIndex(p => p === el || p.contains(el));
    for (const el of doc.querySelectorAll('*')) {
      const from = owner(el);
      if (from < 0) continue;
      const refs: string[] = [];
      for (const a of el.attributes) {
        if (/(^|:)href$/.test(a.name) && a.value.startsWith('#')) refs.push(a.value.slice(1));
        for (const m of a.value.matchAll(/url\(\s*['"]?#([^)'"\s]+)/g)) refs.push(m[1]);
      }
      for (const id of refs) {
        const target = doc.getElementById(id),
          to = owner(target);
        if (to >= 0 && to !== from) return { ok: false, reason: 'its pieces share shapes' };
      }
    }
    return { ok: true, doc, parts, hide: STRUCTURAL.test(css) };
  }

  // Vector files only: traced pictures and artwork with a kept original (to refine or restore it
  // later) stay one decal, or that original would be lost.
  const splittable = (art: SheetItem) =>
    art.kind === 'svg' && !art.traceSource && !art.vectorSource && !art.imageSource;
  /** How many parts a file would be split into, or why it stays whole. */
  function preview(svg: string): { parts: number } | { reason: string } {
    const a = analyze(svg);
    return a.ok ? { parts: a.parts.length } : { reason: a.reason };
  }

  // The same element in a copy of the file: found by its position among its siblings.
  function pathOf(el: Element) {
    const steps: number[] = [];
    for (let e: Element = el; e.parentElement; e = e.parentElement)
      steps.unshift([...e.parentElement.children].indexOf(e));
    return steps;
  }
  const follow = (root: Element, steps: number[]) => steps.reduce<Element>((e, n) => e.children[n], root);
  const viewBox = (root: Element) => {
    const v = (root.getAttribute('viewBox') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    return v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0 ? v : null;
  };
  // Each part's box in the file's own units (its viewBox), measured off-screen.
  function measure(doc: Document, parts: Element[], vb: number[]) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none';
    const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
    svg.setAttribute('width', '1000');
    svg.setAttribute('height', String((1000 * vb[3]) / vb[2]));
    svg.setAttribute('preserveAspectRatio', 'none');
    host.append(svg);
    document.body.append(host);
    try {
      const toRoot = svg.getScreenCTM()!.inverse();
      const pad = Math.max(vb[2], vb[3]) * 0.015;
      return parts.map(p => {
        const el = follow(svg, pathOf(p)) as unknown as SVGGraphicsElement;
        let b: DOMRect;
        try {
          b = el.getBBox();
        } catch {
          return null;
        }
        if (!(b.width > 0 || b.height > 0)) return null;
        const m = toRoot.multiply(el.getScreenCTM()!);
        const corners = [
          [b.x, b.y],
          [b.x + b.width, b.y],
          [b.x, b.y + b.height],
          [b.x + b.width, b.y + b.height]
        ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
        // Strokes are not in the box: a little room around it, within the file's own frame.
        const x0 = Math.max(vb[0], Math.min(...corners.map(c => c.x)) - pad),
          y0 = Math.max(vb[1], Math.min(...corners.map(c => c.y)) - pad),
          x1 = Math.min(vb[0] + vb[2], Math.max(...corners.map(c => c.x)) + pad),
          y1 = Math.min(vb[1] + vb[3], Math.max(...corners.map(c => c.y)) + pad);
        return x1 - x0 > vb[2] / 2000 && y1 - y0 > vb[3] / 2000
          ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
          : null;
      });
    } finally {
      host.remove();
    }
  }
  // A readable name: the element's id when someone named it, its text, or "Part n".
  function partName(el: Element, n: number) {
    const id = (el.getAttribute('id') || '').trim();
    if (
      id &&
      !/^(path|g|rect|circle|ellipse|polygon|polyline|line|text|tspan|use|image|group|shape|svg|layer|_x\d+_)?[-_\s]*\d*$/i.test(
        id
      )
    )
      return id.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const text =
      el.localName === 'text' || el.querySelector('text')
        ? (el.textContent || '').replace(/\s+/g, ' ').trim()
        : '';
    return text ? text.slice(0, 40) : 'Part ' + n;
  }

  /**
   * The svg decal split into a group of its parts (same size and look), or null when it stays
   * whole. Must run in the window: the parts are measured in the page.
   */
  function toGroup(art: SheetItem): SheetItem | null {
    if (!splittable(art)) return null;
    const a = analyze(art.svg);
    if (!a.ok) return null;
    const vb = viewBox(a.doc.documentElement);
    if (!vb) return null;
    const boxes = measure(a.doc, a.parts, vb),
      kx = art.w / vb[2],
      ky = art.h / vb[3];
    const children: SheetItem[] = [];
    a.parts.forEach((part, n) => {
      const box = boxes[n];
      if (!box) return;
      // A copy of the whole file with every other part taken out (or hidden).
      const copy = a.doc.documentElement.cloneNode(true) as Element;
      const mine = follow(copy, pathOf(part)),
        others = a.parts.filter(p => p !== part).map(p => follow(copy, pathOf(p)));
      for (const o of others)
        if (a.hide) o.setAttribute('style', `${o.getAttribute('style') || ''};display:none !important`);
        else o.remove();
      copy.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
      copy.removeAttribute('width');
      copy.removeAttribute('height');
      const clean = Art.sanitize(new XMLSerializer().serializeToString(copy));
      const w = box.w * kx,
        h = box.h * ky;
      children.push(
        DM.item('svg', {
          name: partName(mine, children.length + 1),
          svg: clean.svg,
          ratio: w / h,
          mixed: clean.mixed,
          x: (box.x - vb[0]) * kx,
          y: (box.y - vb[1]) * ky,
          w,
          h
        })
      );
    });
    if (children.length < 2) return null;
    const group = DM.group(children);
    group.name = art.name;
    return group;
  }
  return { MAX_PARTS, splittable, preview, toGroup };
})();
