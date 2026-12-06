/** A text decal's measured outline, in the units of a 100-unit font; `advance` is the bent line's length. */
type TextBounds = { x: number; y: number; w: number; h: number; advance?: number };
var Art = (function () {
  'use strict';
  const E = DM.esc,
    NS = 'http://www.w3.org/2000/svg';
  const tags = new Set(
    'svg g defs path rect circle ellipse polygon polyline line text tspan clipPath mask linearGradient radialGradient stop pattern image use style symbol title desc'.split(
      ' '
    )
  );
  const attributes = new Set(
    'id d x y x1 y1 x2 y2 cx cy r rx ry width height points transform fill fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity fill-opacity stroke-opacity font-size font-family font-weight font-style text-anchor dominant-baseline letter-spacing viewBox preserveAspectRatio clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits gradientUnits gradientTransform offset stop-color stop-opacity spreadMethod patternUnits patternContentUnits patternTransform href xmlns xmlns:xlink style class vector-effect display visibility color dx dy rotate xml:space paint-order overflow mix-blend-mode isolation'.split(
      ' '
    )
  );
  function sanitize(source: string | any[]) {
    if (typeof source !== 'string' || source.length > 12e6)
      throw Error('SVG exceeds the 12 MB artwork limit.');
    if (/<!DOCTYPE|<!ENTITY/i.test(source))
      throw Error('SVG document entities are not supported. Re-export as a plain SVG.');
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
      svg = doc.documentElement;
    if (doc.querySelector('parsererror') || svg.localName !== 'svg')
      throw Error('This file is not a valid SVG.');
    const elements = [svg, ...svg.querySelectorAll('*')];
    if (elements.length > 20000)
      throw Error('SVG exceeds 20,000 objects. Simplify it or import a high-resolution PNG.');
    for (const el of elements) {
      if (!tags.has(el.localName))
        throw Error(
          `SVG feature “${el.localName}” is not supported. Expand it in a vector editor or use a PNG.`
        );
      if (el.localName === 'style') {
        const css = el.textContent;
        if (
          /@|expression|javascript|\\|<|>/.test(css) ||
          [...css.matchAll(/url\((.*?)\)/gi)].some(m => !/^['"]?#[\w:.-]+['"]?$/.test(m[1].trim()))
        )
          throw Error('SVG stylesheet uses unsupported or external resources.');
      }
      for (const a of [...el.attributes]) {
        const key = a.localName,
          val = a.value;
        if (key.startsWith('on') || (!attributes.has(a.name) && !attributes.has(key))) {
          el.removeAttributeNode(a);
          continue;
        }
        if (key === 'href') {
          if (
            !/^#[\w:.-]+$/.test(val) &&
            !(el.localName === 'image' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z\d+/=]+$/.test(val))
          )
            throw Error('SVG contains a linked image or resource. Embed it before importing.');
        } else if (
          /javascript:|expression\s*\(|@import|\\/i.test(val) ||
          [...val.matchAll(/url\((.*?)\)/gi)].some(m => !/^['"]?#[\w:.-]+['"]?$/.test(m[1].trim()))
        )
          throw Error('SVG contains an unsupported resource reference.');
      }
    }
    const drawingCSS = new Set(
      'fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-opacity opacity font-size font-family font-weight font-style text-anchor dominant-baseline letter-spacing clip-path clip-rule mask stop-color stop-opacity vector-effect display visibility paint-order color transform transform-origin transform-box mix-blend-mode isolation'.split(
        ' '
      )
    );
    const checkStyle = (style: CSSStyleDeclaration) => {
      for (const property of style)
        if (!drawingCSS.has(property))
          throw Error(
            `SVG CSS property “${property}” is not supported. Expand the artwork or export a plain SVG.`
          );
    };
    for (const el of elements) {
      if (el.hasAttribute('style')) checkStyle(el.style);
      if (el.localName === 'style') {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(el.textContent);
        for (const rule of sheet.cssRules) {
          if (!(rule as CSSStyleRule).style) throw Error('Unsupported SVG CSS rule.');
          checkStyle((rule as CSSStyleRule).style);
        }
      }
    }
    const ids = new Map([...svg.querySelectorAll('[id]')].map(e => [e.id, e]));
    let referenceWork = 0;
    function check(el: Element, trail: string[] = [], depth = 0) {
      if (++referenceWork > 50000)
        throw Error('SVG expands to too many symbol references. Expand or simplify its symbols.');
      if (depth > 30) throw Error('SVG references are too deeply nested. Expand its symbols first.');
      for (const u of el.localName === 'use' ? [el] : el.querySelectorAll('use')) {
        const id = (
            u.getAttribute('href') ||
            u.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
            ''
          ).slice(1),
          target = ids.get(id);
        if (!target || trail.includes(id)) throw Error('SVG has a missing or circular symbol reference.');
        check(target, [...trail, id], depth + 1);
      }
    }
    check(svg);
    let vb = (svg.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
    if (vb.length !== 4 || vb.some(v => !Number.isFinite(v)) || vb[2] <= 0 || vb[3] <= 0) {
      const w = parseFloat(svg.getAttribute('width')!),
        h = parseFloat(svg.getAttribute('height')!);
      if (!w || !h) throw Error('SVG needs a valid viewBox or width and height.');
      vb = [0, 0, w, h];
      svg.setAttribute('viewBox', vb.join(' '));
    }
    const physical = (v: string | null) => {
      const m = String(v || '').match(/^([\d.]+)\s*(mm|cm|in|pt)$/);
      return m ? Number(m[1]) * { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72 }[m[2]]! : null;
    };
    const widthMm = physical(svg.getAttribute('width')),
      heightMm = physical(svg.getAttribute('height'));
    svg.setAttribute('xmlns', NS);
    return {
      svg: new XMLSerializer().serializeToString(svg),
      viewBox: vb,
      widthMm,
      heightMm,
      complexity: elements.length,
      mixed: !!svg.querySelector('image')
    };
  }
  // Prepared SVG artwork per source text and id prefix. Least recently used sources are dropped
  // first (it used to be cleared completely past 100 entries, so sheets with more SVG logos re-parsed
  // every logo on every redraw). Keyed by the source string itself, whose hash the engine caches.
  const svgCache = new Map();
  let svgCacheSize = 0;
  const SVG_CACHE_SOURCES = 300,
    SVG_CACHE_CHARS = 50e6;
  function svgBody(source: any, prefix: string) {
    const forSource = svgCache.get(source);
    if (forSource?.has(prefix)) {
      svgCache.delete(source);
      svgCache.set(source, forSource);
      return forSource.get(prefix);
    }
    const value = prepareSvg(source, prefix);
    if (forSource) {
      svgCache.delete(source);
      svgCache.set(source, forSource);
    } else svgCache.set(source, new Map());
    svgCache.get(source).set(prefix, value);
    svgCacheSize += value.length;
    for (const [oldest, entries] of svgCache) {
      if (svgCache.size <= SVG_CACHE_SOURCES && svgCacheSize <= SVG_CACHE_CHARS) break;
      if (oldest === source) continue;
      for (const v of entries.values()) svgCacheSize -= v.length;
      svgCache.delete(oldest);
    }
    return value;
  }
  function prepareSvg(source: string, prefix: string) {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
      svg = doc.documentElement;
    const ids = new Map([...svg.querySelectorAll('[id]')].map((n, j) => [n.id, prefix + '-' + j]));
    for (const n of [svg, ...svg.querySelectorAll('*')]) {
      if (n.id) n.id = ids.get(n.id) || prefix;
      for (const a of [...n.attributes]) {
        let val = a.value;
        val = val.replace(/url\(\s*['"]?#([\w:.-]+)['"]?\s*\)/g, (_m, id) => `url(#${ids.get(id) || id})`);
        if (a.localName === 'href' && val.startsWith('#'))
          val = '#' + (ids.get(val.slice(1)) || val.slice(1));
        n.setAttributeNS(a.namespaceURI, a.name, val);
      }
      if (n.localName === 'style')
        n.textContent = n.textContent.replace(/#([\w-]+)/g, (m, id) => (ids.has(id) ? '#' + ids.get(id) : m));
    }
    svg.setAttribute('id', prefix + '-root');
    for (const style of svg.querySelectorAll('style')) {
      const css = new CSSStyleSheet();
      css.replaceSync(style.textContent);
      style.textContent = [...css.cssRules]
        .map(r => {
          const rule = r as CSSStyleRule;
          if (!rule.selectorText) return '';
          const selector = rule.selectorText
            .split(',')
            .map((s: string) =>
              s.trim() === ':root' || s.trim() === 'svg'
                ? '#' + prefix + '-root'
                : '#' + prefix + '-root ' + s.trim()
            )
            .join(',');
          return selector + '{' + rule.style.cssText + '}';
        })
        .join('');
    }
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.removeProperty('width');
    svg.style.removeProperty('height');
    svg.setAttribute('preserveAspectRatio', 'none');
    return new XMLSerializer().serializeToString(svg);
  }
  let measureId = 0;
  function textBox(i: SheetItem): TextBounds {
    const svg = document.createElementNS(NS, 'svg'),
      t = document.createElementNS(NS, 'text');
    svg.style.cssText = 'position:absolute;left:-9999px;visibility:hidden';
    for (const [key, value] of Object.entries({
      'font-family': i.font || 'Arial',
      'font-size': 100,
      'font-weight': i.bold ? 700 : 400,
      'font-style': i.italic ? 'italic' : 'normal',
      'letter-spacing': i.spacing || 0
    }))
      t.setAttribute(key, String(value));
    t.textContent = i.text || ' ';
    svg.append(t);
    document.body.append(svg);
    try {
      let advance;
      if (i.curve) {
        advance = Math.max(0.001, t.getComputedTextLength());
        const id = 'text-measure-' + ++measureId,
          path = document.createElementNS(NS, 'path'),
          defs = document.createElementNS(NS, 'defs'),
          tp = document.createElementNS(NS, 'textPath');
        path.id = id;
        path.setAttribute('d', Finishing.arc(advance, i.curve)!);
        defs.append(path);
        svg.prepend(defs);
        tp.setAttribute('href', '#' + id);
        tp.setAttribute('startOffset', '50%');
        tp.setAttribute('text-anchor', 'middle');
        tp.textContent = i.text || ' ';
        t.replaceChildren(tp);
      }
      const b = t.getBBox();
      return {
        x: b.x,
        y: b.y,
        w: Math.max(b.width, 1),
        h: Math.max(b.height, 1),
        ...(advance ? { advance } : {})
      };
    } finally {
      svg.remove();
    }
  }
  // Text without stored bounds (older sheets, imports) is measured once per look, not per redraw.
  // Fonts changing (loadFonts) clears it, since metrics depend on the loaded font.
  const textCache = new Map<string, TextBounds>();
  function measuredText(i: SheetItem): TextBounds {
    const key = JSON.stringify([i.font, !!i.bold, !!i.italic, i.spacing || 0, i.text, i.curve || 0]);
    if (!textCache.has(key)) {
      if (textCache.size > 500) textCache.delete(textCache.keys().next().value!);
      textCache.set(key, textBox(i));
    }
    return textCache.get(key)!;
  }
  function bendText(i: SheetItem, value: unknown) {
    const old = i.textBounds || textBox(i),
      w = i.w,
      h = i.h,
      k = h / old.h;
    i.curve = DM.number(value, -300, 300, 'Text bend');
    const b = textBox(i);
    i.textBounds = b;
    i.w = b.w * k;
    i.h = b.h * k;
    i.x += (w - i.w) / 2;
    i.y += (h - i.h) / 2;
    for (const pos of Object.values(i.carPositions || {}) as { x: number; y: number }[]) {
      pos.x += (w - i.w) / 2;
      pos.y += (h - i.h) / 2;
    }
  }

  function body(i: SheetItem, prefix = 'a', mode = 'all'): string {
    const content = rawBody(i, prefix, mode);
    return i.flipX || i.flipY
      ? `<g data-mirror="true" transform="translate(${i.flipX ? i.w : 0} ${i.flipY ? i.h : 0}) scale(${i.flipX ? -1 : 1} ${i.flipY ? -1 : 1})">${content}</g>`
      : content;
  }
  // A fade's colours as SVG stops; while the white plate or a cut shape is drawn it is solid.
  function gradientStops(i: SheetItem) {
    const g = i.gradient!,
      from = i.fill,
      to = g.to,
      alpha = solid ? 1 : g.toAlpha,
      mix = (n: number) =>
        Math.round((parseInt(from.slice(n, n + 2), 16) + parseInt(to.slice(n, n + 2), 16)) / 2)
          .toString(16)
          .padStart(2, '0');
    return `<stop offset="0" stop-color="${E(from)}"/><stop offset="${g.mid}" stop-color="#${mix(1)}${mix(3)}${mix(5)}" stop-opacity="${(1 + alpha) / 2}"/><stop offset="1" stop-color="${E(to)}" stop-opacity="${alpha}"/>`;
  }
  /** The fade's <linearGradient>/<radialGradient> over the box (x, y, w, h) in the shape's own units. */
  function gradientDef(i: SheetItem, id: string, x: number, y: number, w: number, h: number) {
    const g = i.gradient!;
    if (g.type === 'radial')
      return `<radialGradient id="${E(id)}" cx=".5" cy=".5" r=".5">${gradientStops(i)}</radialGradient>`;
    const a = (g.angle * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      half = (Math.abs(w * c) + Math.abs(h * s)) / 2,
      mx = x + w / 2,
      my = y + h / 2;
    return `<linearGradient id="${E(id)}" gradientUnits="userSpaceOnUse" x1="${mx - c * half}" y1="${my - s * half}" x2="${mx + c * half}" y2="${my + s * half}">${gradientStops(i)}</linearGradient>`;
  }
  function rawBody(i: SheetItem, prefix = 'a', mode = 'all'): string {
    // The outline (sw) sits inside the box; a second outline (o) goes around it, also inside.
    const sw = i.strokeWidth || 0,
      o = i.outline2?.width || 0,
      edge = sw + 2 * o,
      faded = !!i.gradient && i.fill !== 'none' && i.kind !== 'stripe',
      fillId = prefix + '-fill',
      fill = faded ? `url(#${E(fillId)})` : E(i.fill || '#111827'),
      stroke = E(i.stroke || '#111827'),
      common = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`,
      x = edge / 2,
      y = edge / 2,
      w = Math.max(0.01, i.w - edge),
      h = Math.max(0.01, i.h - edge);
    const defs = faded && i.kind !== 'text' ? `<defs>${gradientDef(i, fillId, 0, 0, i.w, i.h)}</defs>` : '';
    // The second outline: the same outline drawn wider underneath, in its own colour.
    const under = (markup: string) =>
      o
        ? markup
            .replace(/ fill="[^"]*"/g, ' fill="none"')
            .replace(/ stroke="[^"]*"/, ` stroke="${E(i.outline2!.color)}"`)
            .replace(/ stroke-width="[^"]*"/, ` stroke-width="${edge}"`) + markup
        : markup;
    switch (i.kind) {
      case 'rect':
        return (
          defs +
          under(
            `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(i.radius || 0, w / 2, h / 2)}" ${common}/>`
          )
        );
      case 'ellipse':
        return (
          defs + under(`<ellipse cx="${i.w / 2}" cy="${i.h / 2}" rx="${w / 2}" ry="${h / 2}" ${common}/>`)
        );
      case 'path':
        return (
          defs +
          [true, false]
            .map(closed => {
              const contours = i.pathContours!.filter(c => c.closed === closed);
              return contours.length
                ? under(
                    `<path d="${PathTools.data(contours, p => [x + p[0] * w, y + p[1] * h])}" fill="${closed ? fill : 'none'}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`
                  )
                : '';
            })
            .join('')
        );
      case 'polygon':
        return (
          defs +
          under(
            `<polygon points="${i.points!.map(([a, b]) => [x + a * w, y + b * h].join(',')).join(' ')}" ${common} stroke-linejoin="round"/>`
          )
        );
      case 'triangle':
        return (
          defs +
          under(
            `<path d="M ${i.w / 2} ${y} L ${i.w - x} ${i.h - y} L ${x} ${i.h - y} Z" ${common} stroke-linejoin="round"/>`
          )
        );
      case 'line':
        return defs + `<rect width="${i.w}" height="${i.h}" fill="${fill}"/>`;
      case 'stripe':
        return `<rect width="${i.w}" height="${i.h * 0.42}" fill="${fill}"/><rect y="${i.h * 0.58}" width="${i.w}" height="${i.h * 0.42}" fill="${E(i.fill2 || '#245cc3')}"/>`;
      case 'text': {
        const b = i.textBounds && (!i.curve || i.textBounds.advance) ? i.textBounds : measuredText(i),
          id = prefix + '-text-curve',
          k = b.h / h;
        const path = i.curve ? Finishing.arc(b.advance, i.curve) : null;
        const lettering =
          path || faded
            ? `<defs>${path ? `<path id="${E(id)}" d="${path}"/>` : ''}${faded ? gradientDef(i, fillId, b.x, b.y, b.w, b.h) : ''}</defs>`
            : '';
        const contents = path
          ? `<textPath href="#${E(id)}" startOffset="50%" text-anchor="middle">${E(i.text || ' ')}</textPath>`
          : E(i.text || ' ');
        const text = (paint: string, colour: string, width: number) =>
          `<text x="0" y="0" font-family="${E(i.font || 'Arial')}" font-size="100" font-weight="${i.bold ? '700' : '400'}" font-style="${i.italic ? 'italic' : 'normal'}" letter-spacing="${i.spacing || 0}" fill="${paint}" stroke="${colour}" stroke-width="${width * k}" stroke-linejoin="round" paint-order="stroke fill">${contents}</text>`;
        return `<g transform="translate(${x} ${y}) scale(${w / b.w} ${h / b.h}) translate(${-b.x} ${-b.y})">${lettering}${o ? text('none', E(i.outline2!.color), edge) : ''}${text(fill, stroke, sw)}</g>`;
      }
      case 'svg':
        return `<svg width="${i.w}" height="${i.h}" overflow="hidden">${svgBody(i.svg, prefix)}</svg>`;
      case 'image':
        return `<image href="${E(i.src)}" width="${i.w}" height="${i.h}" preserveAspectRatio="none"/>`;
      case 'slice':
        return `<defs><clipPath id="${prefix}-slice"><rect width="${i.w}" height="${i.h}"/></clipPath></defs><g clip-path="url(#${prefix}-slice)"><g transform="scale(${i.w / i.baseW} ${i.h / i.baseH})">${i
          .children!.filter((c: SheetItem) => mode !== 'white' || DM.hasWhite(c))
          .map((c: SheetItem, j: number) => element(c, prefix + 's' + j, mode))
          .join('')}</g></g>`;
      case 'group':
        return `<g transform="scale(${i.w / i.baseW} ${i.h / i.baseH})">${i
          .children!.filter(
            (c: SheetItem) => !c.hidden && (mode !== 'white' || i.ink !== 'colour' || DM.hasWhite(c))
          )
          .map((c: SheetItem, j: number) =>
            element(c, prefix + 'c' + j, mode === 'white' && i.ink !== 'colour' ? 'all' : mode)
          )
          .join('')}</g>`;
      default:
        return '';
    }
  }
  // While the white plate or a cut shape is drawn, every part is solid: see-through decals still
  // need their white and their cut line. While a proof is drawn, white-only parts (in groups
  // too) show in magenta so they can be seen on paper.
  let solid = false,
    proofing = false,
    proofWhite = false;
  function drawing(flags: { solid: any; proof?: any }, fn: { (): string; (): string; (): any }) {
    const was = [solid, proofing];
    solid = !!flags.solid;
    proofing = !!flags.proof;
    try {
      return fn();
    } finally {
      [solid, proofing] = was;
    }
  }
  function element(i: SheetItem, prefix = 'a', mode = 'colour'): string {
    if (mode === 'colour' && i.ink === 'white-only') return '';
    // Inside a white-only group every part is white-only (grouping moves the ink to the group).
    const white = proofing && (i.ink === 'white-only' || proofWhite);
    if (white) {
      i = { ...i, fill: '#bf36a8', stroke: '#bf36a8' };
      delete i.gradient;
      if (i.outline2) i.outline2 = { ...i.outline2, color: '#bf36a8' };
    }
    const was = proofWhite;
    proofWhite = white;
    try {
      return `<g transform="translate(${i.x + i.w / 2} ${i.y + i.h / 2}) rotate(${i.rotation || 0}) translate(${-i.w / 2} ${-i.h / 2})" opacity="${solid ? 1 : (i.opacity ?? 1)}">${body(i, prefix, mode)}</g>`;
    } finally {
      proofWhite = was;
    }
  }
  const solidElement = (i: any, prefix: string | undefined, mode: string | undefined) =>
    drawing({ solid: true }, () => element(i, prefix, mode));
  const fontsCSS = (fonts: any[]) =>
    fonts
      .map((f: { family: any; data: any }) => `@font-face{font-family:'${f.family}';src:url('${f.data}');}`)
      .join('');
  function standalone(i: SheetItem, fonts: SheetFont[] = []) {
    const b = DM.bounds({ ...i, x: 0, y: 0 });
    return `<svg xmlns="${NS}" width="${b.w}mm" height="${b.h}mm" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><style>${fontsCSS(fonts)}</style>${element({ ...i, x: 0, y: 0 }, 'preview', 'all')}</svg>`;
  }
  const url = (svg: string | number | boolean) =>
    'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  // fonts: false leaves the font CSS out (the print document has it once in its head).
  function sheet(
    p: SheetProject,
    page: number,
    proof = false,
    white = false,
    dimensions?: { w: number; h: number },
    preview = false,
    extra = '',
    /** false: no fonts in the drawing (the print file embeds each font once for all pages). */
    fonts: SheetFont[] | false = p.fonts
  ): string {
    const s = dimensions || DM.size(p);
    let content = drawing({ solid: white, proof }, () =>
      p.items
        .filter(i => i.page === page && (white ? DM.hasWhite(i) : proof || preview || i.ink !== 'white-only'))
        .map((i, j) => element(i, `p${page}i${j}`, white ? 'white' : proof || preview ? 'all' : 'colour'))
        .join('')
    );
    if (proof) {
      const bars = DM.proofBars(p);
      content += `<path d="M 10 ${s.h - 8} h ${bars.x} m ${-bars.x} -2 v 4 m ${bars.x} -4 v 4 M ${s.w - 8} 10 v ${bars.y} m -2 ${-bars.y} h 4 m -4 ${bars.y} h 4" fill="none" stroke="#333" stroke-width=".2"/><text x="10" y="${s.h - 15}" font-size="2.5" fill="#333">${bars.x} mm horizontal · ${bars.y} mm vertical</text><text x="10" y="${s.h - 11}" font-size="2.5" fill="#333">PRINT AT ACTUAL SIZE / 100%</text><rect x="${p.margin}" y="${p.margin}" width="${s.w - p.margin * 2}" height="${s.h - p.margin * 2}" fill="none" stroke="#999" stroke-width=".15" stroke-dasharray="1 1"/>`;
    }
    return `<svg xmlns="${NS}" width="${s.w}mm" height="${s.h}mm" viewBox="0 0 ${s.w} ${s.h}"><style>${
      fonts
        ? fontsCSS(
            DM.fontsFor(
              p.items.filter(i => i.page === page),
              fonts
            )
          )
        : ''
    }</style>${content}${extra}</svg>`;
  }
  async function masks(p: SheetProject, dimensions?: { w: number; h: number }) {
    const s = dimensions || DM.size(p),
      // 600 DPI, lowered for long custom sheets so the plate stays within the PDF's 7100 px.
      dpi = Math.min(600, (7100 * 25.4) / Math.max(s.w, s.h)),
      width = Math.min(7100, Math.round((s.w / 25.4) * dpi)),
      height = Math.min(7100, Math.round((s.h / 25.4) * dpi)),
      out = [];
    for (let page = 0; page < p.pages; page++) {
      if (!p.items.some(i => i.page === page && DM.hasWhite(i))) {
        out.push(null);
        continue;
      }
      const img = new Image();
      img.src = url(sheet(p, page, false, true, dimensions));
      await img.decode();
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx!.drawImage(img, 0, 0, width, height);
      // Packed into 1-bit rows in the pixel worker when there is one (about 0.4 s per A4 page).
      let packed =
        typeof PixelWork === 'undefined'
          ? null
          : await (() => {
              const rgba = ctx!.getImageData(0, 0, width, height).data;
              return PixelWork.run({ job: 'white', rgba: rgba.buffer, width, height }, [rgba.buffer]);
            })().catch(() => null);
      if (!packed) {
        const rgba = ctx!.getImageData(0, 0, width, height).data,
          stride = Math.ceil(width / 8),
          bits = new Uint8Array(stride * height);
        bits.fill(255);
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++)
            if (rgba[(y * width + x) * 4 + 3] >= 128) bits[y * stride + (x >> 3)] &= ~(128 >> (x & 7));
        let binary = '';
        for (let n = 0; n < bits.length; n += 8192)
          binary += String.fromCharCode(...bits.subarray(n, n + 8192));
        packed = btoa(binary);
      }
      out.push({ width, height, bits: packed });
      c.width = c.height = 1;
    }
    return out;
  }
  // extras[page] is extra SVG markup drawn on top of that page, such as printed cut lines.
  function printHTML(
    p: SheetProject,
    proof = false,
    dimensions?: { w: number; h: number },
    extras: string[] = []
  ): string {
    const s = dimensions || DM.size(p);
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;"><style>@page{size:${s.w}mm ${s.h}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}section{width:${s.w}mm;height:${s.h}mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}svg{display:block}${fontsCSS(DM.fontsFor(p.items, p.fonts))}</style></head><body>${Array.from({ length: p.pages }, (_, page) => `<section>${sheet(p, page, proof, false, dimensions, false, extras[page] || '', false)}</section>`).join('')}</body></html>`;
  }
  const loadedFonts = new Map();
  let pinnedFonts = new Set();
  function trimFonts(required = new Set()) {
    let bytes = [...loadedFonts.values()].reduce((n, f) => n + f.data.length, 0);
    for (const [family, f] of loadedFonts) {
      if (loadedFonts.size <= 48 && bytes <= 24e6) break;
      if (pinnedFonts.has(family) || required.has(family)) continue;
      document.fonts.delete(f.face);
      loadedFonts.delete(family);
      bytes -= f.data.length;
    }
  }
  function pinFonts(fonts: any[]) {
    pinnedFonts = new Set(fonts.map((f: { family: any }) => f.family));
    trimFonts();
  }
  async function loadFonts(fonts: any[]) {
    // New fonts are decoded in parallel, then registered in list order (the last one per family wins).
    const fresh = new Map();
    for (const f of fonts) {
      const old = loadedFonts.get(f.family);
      fresh.delete(f.family);
      if (old?.data === f.data) {
        loadedFonts.delete(f.family);
        loadedFonts.set(f.family, old);
      } else fresh.set(f.family, f);
    }
    const faces = await Promise.all(
      [...fresh.values()].map(f =>
        // A damaged font file rejects with a bare "NetworkError"; say which font it is.
        new FontFace(f.family, `url(${f.data})`).load().catch(() => {
          throw Error(
            `The font “${f.name || f.family}” could not be read. It may be damaged: import it again or choose another font.`
          );
        })
      )
    );
    [...fresh.values()].forEach((f, n) => {
      const old = loadedFonts.get(f.family);
      if (old) document.fonts.delete(old.face);
      document.fonts.add(faces[n]);
      loadedFonts.delete(f.family);
      loadedFonts.set(f.family, { face: faces[n], data: f.data });
    });
    if (fresh.size) textCache.clear();
    trimFonts(new Set(fonts.map((f: { family: any }) => f.family)));
  }
  function inspectItems(items: any) {
    for (const i of items) {
      if (i.kind === 'svg') {
        i.svg = sanitize(i.svg).svg;
        if (i.vectorSource) i.vectorSource.svg = sanitize(i.vectorSource.svg).svg;
      }
      if (['group', 'slice'].includes(i.kind)) inspectItems(i.children);
    }
    return items;
  }
  return {
    sanitize,
    body,
    element,
    solidElement,
    textBox,
    bendText,
    standalone,
    url,
    sheet,
    masks,
    printHTML,
    loadFonts,
    pinFonts,
    inspectItems
  };
})();
