// Saved styles: the look of a drawn shape or text (colours, fade, outlines, opacity, and for text its
// typeface) under a name, to give a whole set of decals the same look in one click. Styles are kept
// in the settings, so every sheet has them. The window uses it as the global DecalStyles; the tests
// require the built decal-styles.js.
var DecalStyles = ((DM: DMApi) => {
  'use strict';
  const MAX = 24;
  const TEXT_KEYS = ['font', 'bold', 'italic', 'spacing'] as const;

  /** The look of a decal, or null when it has none to save (pictures, logos, groups). */
  function capture(i: SheetItem, name: string, id: string = DM.uid()): DecalStyle | null {
    if (!DM.PAINTABLE.includes(i.kind)) return null;
    const s: DecalStyle = {
      id,
      name: String(name).slice(0, 60),
      fill: i.fill,
      stroke: i.stroke,
      strokeWidth: i.strokeWidth || 0,
      opacity: i.opacity ?? 1
    };
    if (i.gradient) s.gradient = { ...i.gradient };
    if (i.outline2) s.outline2 = { ...i.outline2 };
    if (i.kind === 'text')
      s.text = { font: i.font, bold: !!i.bold, italic: !!i.italic, spacing: i.spacing || 0 };
    return s;
  }
  /**
   * Gives a decal (and the drawn parts of a group) the style. Returns the text decals whose
   * lettering changed, which must be measured again; null when nothing in it can take a style.
   */
  function apply(i: SheetItem, s: DecalStyle): SheetItem[] | null {
    if (i.kind === 'group') {
      const changed = i.children!.map(c => apply(c, s));
      return changed.some(Boolean) ? changed.flatMap(c => c || []) : null;
    }
    if (!DM.PAINTABLE.includes(i.kind)) return null;
    const outline = !['line', 'stripe'].includes(i.kind);
    i.fill = s.fill;
    i.opacity = s.opacity;
    if (s.gradient && i.kind !== 'stripe' && s.fill !== 'none') i.gradient = { ...s.gradient };
    else delete i.gradient;
    if (outline) {
      i.stroke = s.stroke;
      i.strokeWidth = s.strokeWidth;
      if (s.outline2) i.outline2 = { ...s.outline2 };
      else delete i.outline2;
    }
    if (i.kind === 'text' && s.text) {
      const before = TEXT_KEYS.map(k => i[k]).join('|');
      Object.assign(i, s.text);
      if (TEXT_KEYS.map(k => i[k]).join('|') !== before) return [i];
    }
    return [];
  }
  /** Saved styles as read from the settings: anything damaged is left out. */
  function valid(list: unknown): DecalStyle[] {
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX).flatMap(raw => {
      try {
        const s = raw as DecalStyle;
        if (!s || typeof s.id !== 'string' || typeof s.name !== 'string') return [];
        // Checked the way a decal is: as a text decal (which can take every part of a style).
        const t = DM.validateItem(
          DM.item('text', {
            text: 'Aa',
            w: 20,
            h: 10,
            fill: s.fill,
            stroke: s.stroke,
            strokeWidth: s.strokeWidth,
            opacity: s.opacity,
            ...(s.gradient ? { gradient: s.gradient } : {}),
            ...(s.outline2 ? { outline2: s.outline2 } : {}),
            ...(s.text || {})
          })
        );
        const out = capture(t, s.name, s.id)!;
        if (!s.text) delete out.text;
        return [out];
      } catch {
        return [];
      }
    });
  }
  return { MAX, capture, apply, valid };
})(typeof module === 'object' ? require('./model.js') : DM);
if (typeof module === 'object') module.exports = DecalStyles;
