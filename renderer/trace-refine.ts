/* Edit only the solid-colour path SVGs produced by the tracer. */
var TraceRefine = {
  color(value: unknown): string {
    const s = String(value || '')
      .trim()
      .toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s))
      return (
        '#' +
        s
          .slice(1)
          .split('')
          .map(c => c + c)
          .join('')
      );
    const m = s.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
    if (m && m.slice(1).every(n => +n <= 255))
      return (
        '#' +
        m
          .slice(1)
          .map(n => (+n).toString(16).padStart(2, '0'))
          .join('')
      );
    throw Error('Re-trace this artwork to edit its solid colours and shapes.');
  },
  load(source: string) {
    const clean = Art.sanitize(source),
      doc = new DOMParser().parseFromString(clean.svg, 'image/svg+xml'),
      root = doc.documentElement;
    if (
      [...root.children].some(e => !['path', 'title', 'desc'].includes(e.localName) || e.children.length) ||
      root.hasAttribute('style') ||
      root.hasAttribute('class')
    )
      throw Error('Re-trace this artwork to edit its colours and shapes.');
    let nodes = [...root.querySelectorAll('path')];
    if (!nodes.length || nodes.length > 18000) throw Error('The trace needs between 1 and 18,000 shapes.');
    const hidden = (p: SVGPathElement) =>
      p.style.length === 1 &&
      p.style.display === 'none' &&
      p.style.getPropertyPriority('display') === 'important';
    for (const p of nodes) {
      if (
        (p.hasAttribute('style') && !hidden(p)) ||
        p.hasAttribute('class') ||
        p.hasAttribute('clip-path') ||
        p.hasAttribute('mask')
      )
        throw Error('Re-trace this artwork to edit its colours and shapes.');
      TraceRefine.color(p.getAttribute('fill'));
    }
    nodes = nodes.filter(p => !hidden(p));
    if (!nodes.length) throw Error('Keep at least one visible trace shape.');
    const serialize = () => new XMLSerializer().serializeToString(root);
    return {
      get count() {
        return nodes.length;
      },
      svg: serialize,
      palette() {
        const colors = new Map<string, number[]>();
        nodes.forEach((p, n) => {
          const color = TraceRefine.color(p.getAttribute('fill'));
          if (!colors.has(color)) colors.set(color, []);
          colors.get(color)!.push(n);
        });
        return [...colors].map(([color, shapes]) => ({ color, shapes }));
      },
      recolor(color: string, next: string): number {
        if (!/^#[\da-f]{6}$/i.test(next)) throw Error('Enter a six-digit colour such as #e5484d.');
        let changed = 0;
        for (const p of nodes)
          if (TraceRefine.color(p.getAttribute('fill')) === color) {
            const old = p.getAttribute('fill');
            if (p.getAttribute('stroke') === old) p.setAttribute('stroke', next);
            p.setAttribute('fill', next);
            changed++;
          }
        return changed;
      },
      remove(index: number) {
        if (nodes.length === 1) throw Error('Keep at least one shape in the decal.');
        if (!Number.isInteger(index) || !nodes[index])
          throw Error('Click a shape in the vector preview first.');
        nodes[index].remove();
        nodes.splice(index, 1);
      },
      preview(selected?: number): string {
        const clone = root.cloneNode(true) as Element;
        clone.removeAttribute('width');
        clone.removeAttribute('height');
        clone.setAttribute('aria-label', 'Editable traced vector preview');
        [...clone.querySelectorAll('path')]
          .filter(p => !hidden(p))
          .forEach((p, n) => {
            p.setAttribute('data-trace-shape', String(n));
            p.setAttribute('tabindex', '-1');
            p.setAttribute('pointer-events', 'visiblePainted');
            if (n === selected) {
              p.setAttribute('stroke', '#ffa000');
              p.setAttribute('stroke-width', '2');
              p.setAttribute('vector-effect', 'non-scaling-stroke');
            }
          });
        return new XMLSerializer().serializeToString(clone);
      }
    };
  }
};
