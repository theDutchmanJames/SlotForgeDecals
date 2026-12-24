'use strict';
// Redraws only what changed. Building a page's markup is quick; making the browser parse it, load its
// pictures and lay it out again is what takes the time on a full sheet. KeepDom.sync gives an element
// the listed children and keeps every child whose markup is still the same.
const KeepDom = (() => {
  /** One child: a key that stays the same between redraws, and markup of exactly one element. */
  type Part = [key: string, html: string];
  const drawn = new WeakMap<Element, { key: string; html: string }>();

  // New elements are parsed together: one call for a first draw of hundreds of decals.
  function build(parent: Element, parts: Part[]): Element[] {
    if (!parts.length) return [];
    const template = document.createElement('template'),
      svg = parent.namespaceURI === 'http://www.w3.org/2000/svg',
      html = parts.map(p => p[1]).join('');
    template.innerHTML = svg ? `<svg xmlns="http://www.w3.org/2000/svg">${html}</svg>` : html;
    const made = [...(svg ? template.content.firstElementChild! : template.content).children];
    if (made.length !== parts.length) throw Error('Every redrawn part must be one element.');
    made.forEach((el, n) => drawn.set(el, { key: parts[n][0], html: parts[n][1] }));
    return made;
  }

  // Anything in parent that is not in parts goes, also what was added to it afterwards.
  function sync(parent: Element, parts: Part[]) {
    const old = new Map<string, Element>();
    for (const el of parent.children) {
      const was = drawn.get(el);
      if (was) old.set(was.key, el);
    }
    const kept = new Set<Element>(),
      fresh: Part[] = [];
    const plan = parts.map(part => {
      const el = old.get(part[0]);
      if (el && !kept.has(el) && drawn.get(el)!.html === part[1]) {
        kept.add(el);
        return el;
      }
      fresh.push(part);
      return null;
    });
    const made = build(parent, fresh);
    for (const node of [...parent.childNodes]) if (!kept.has(node as Element)) node.remove();
    let at = parent.firstChild,
      next = 0;
    for (const el of plan) {
      const node = el || made[next++];
      if (node === at) at = at.nextSibling;
      else parent.insertBefore(node, at);
    }
  }
  return { sync };
})();
