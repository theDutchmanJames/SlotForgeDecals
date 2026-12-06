'use strict';
// The loupe: Z (or the magnifier under the sheet) turns the pointer into a round lens that shows
// the sheet under it magnified, for checking small lettering and edges without zooming the whole
// sheet. It is an SVG <use> of the sheet itself, so it always shows the sheet as it is now, and
// clicks pass through it. Its size and how much it magnifies (times the sheet's zoom) are kept in
// the settings; Alt + mousewheel changes the magnification while it is on.
const Loupe = (() => {
  const SIZES = [
      ['160', 'S'],
      ['240', 'M'],
      ['320', 'L']
    ],
    LEVELS = [2, 3, 4, 6];
  let active = false,
    pointer: { x: number; y: number } | null = null;
  const size = () => (SIZES.some(([s]) => Number(s) === settings.loupeSize) ? settings.loupeSize! : 240);
  const level = () => (LEVELS.includes(settings.loupeZoom!) ? settings.loupeZoom! : 3);
  function lens() {
    let el = document.getElementById('loupe') as PageElement | null;
    if (!el) {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div id="loupe" class="loupe" hidden aria-hidden="true"><svg id="loupe-view" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"><use href="#paper"/></svg><i class="loupe-cross"></i><span id="loupe-level" class="loupe-level"></span></div>'
      );
      el = document.getElementById('loupe') as PageElement;
    }
    return el;
  }
  // Inside the sheet's scroll area: the lens shows; outside it hides.
  function over(x: number, y: number) {
    const r = $('#sheet-scroll').getBoundingClientRect();
    return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  function update() {
    const el = lens();
    if (!active || !pointer || !over(pointer.x, pointer.y)) {
      el.hidden = true;
      return;
    }
    const paper = $('#paper') as unknown as SVGSVGElement,
      ctm = paper.getScreenCTM();
    if (!ctm) return;
    const s = DM.size(project),
      d = size(),
      k = level(),
      at = new DOMPoint(pointer.x, pointer.y).matrixTransform(ctm.inverse()),
      r = d / 2 / (ctm.a * k);
    const view = el.querySelector('svg')!,
      use = view.querySelector('use')!;
    view.setAttribute('viewBox', `${at.x - r} ${at.y - r} ${2 * r} ${2 * r}`);
    use.setAttribute('width', String(s.w));
    use.setAttribute('height', String(s.h));
    el.style.width = el.style.height = d + 'px';
    el.style.left = pointer.x - d / 2 + 'px';
    el.style.top = pointer.y - d / 2 + 'px';
    $('#loupe-level').textContent = Math.round(((ctm.a * k) / MM_PX) * 100) + '%';
    el.hidden = false;
  }
  function bar() {
    const host = $('#loupe-bar');
    host.hidden = !active;
    host.innerHTML = `<span class="loupe-title">Loupe</span><div class="seg" role="group" aria-label="Loupe size">${SIZES.map(([s, l]) => `<button data-loupe-size="${s}" aria-pressed="${Number(s) === size()}" title="${s} px">${l}</button>`).join('')}</div><div class="seg" role="group" aria-label="Loupe magnification">${LEVELS.map(n => `<button data-loupe-zoom="${n}" aria-pressed="${n === level()}">${n}×</button>`).join('')}</div>`;
    const button = $('#loupe-toggle');
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
  }
  function set(on: boolean) {
    if (on === active) return;
    active = on;
    document.body.classList.toggle('loupe-on', on);
    bar();
    update();
  }
  const toggle = () => set(!active);
  function remember(key: 'loupeSize' | 'loupeZoom', value: number) {
    settings[key] = value;
    revision++;
    scheduleSave();
    bar();
    update();
  }
  document.addEventListener(
    'pointermove',
    e => {
      pointer = { x: e.clientX, y: e.clientY };
      if (active) update();
    },
    { passive: true }
  );
  document.addEventListener('click', e => {
    const b = (e.target as PageElement).closest?.('[data-loupe-size],[data-loupe-zoom]');
    if (!b) return;
    if (b.dataset.loupeSize) remember('loupeSize', Number(b.dataset.loupeSize));
    else remember('loupeZoom', Number(b.dataset.loupeZoom));
  });
  // Scrolling or zooming the sheet moves it under a still pointer.
  let frame = 0;
  const later = () => {
    if (active) frame ||= requestAnimationFrame(() => ((frame = 0), update()));
  };
  $('#sheet-scroll').addEventListener('scroll', later, { passive: true });
  $('#sheet-scroll').addEventListener('wheel', later, { passive: true });
  // Alt + mousewheel over the sheet: the next magnification up or down.
  $('#sheet-scroll').addEventListener(
    'wheel',
    e => {
      if (!active || !e.altKey || e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      const n = LEVELS.indexOf(level()) + (e.deltaY < 0 ? 1 : -1);
      if (n >= 0 && n < LEVELS.length) remember('loupeZoom', LEVELS[n]);
    },
    { passive: false }
  );
  return {
    toggle,
    set,
    update,
    get active() {
      return active;
    }
  };
})();
