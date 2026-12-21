// The Warp dialog (Decal tab → Tools → Warp): bend, perspective, slant or wave a decal with a live
// preview. Applying makes it vector shapes again, or a
// picture at print resolution when it has pictures or fades (warp.ts keeps the original).
var WarpUI = {
  open(item: SheetItem, onApply: (warped: SheetItem) => void) {
    'use strict';
    if (item.locked) throw Error('Unlock this decal before warping it.');
    if (item.kind === 'slice') throw Error('Slices cannot be warped.');
    const original = item.warpSource ? Warp.source(item) : item;
    let s: WarpSettings = item.warp ? Warp.settings(item.warp) : { type: 'bend', amount: 30 };
    const LABELS: Record<WarpSettings['type'], [string, string]> = {
      bend: ['Bend', 'Along an arc: a stripe that follows a curved body line. Positive arches up.'],
      taper: ['Perspective', 'One end narrower, as on a bonnet or roof that slopes away.'],
      slant: ['Slant', 'Leans the decal forwards or backwards, for speed lines and numbers.'],
      wave: ['Wave', 'Up and down along its length, like a flag.']
    };
    showDialog(
      item.warp ? 'Adjust warp' : 'Warp decal',
      'Bend, narrow, slant or wave this decal. The original is kept, so the warp can be changed or removed later.',
      `<div class="warp-layout"><div class="warp-stage"><canvas id="warp-preview" aria-label="Warped decal preview"></canvas></div><div class="warp-controls"><div class="seg warp-types" role="group" aria-label="Warp">${Warp.TYPES.map(t => `<button data-warp-type="${t}">${LABELS[t][0]}</button>`).join('')}</div><p class="hint" id="warp-about"></p><div class="field"><label for="warp-amount">Amount</label><div class="opacity-control"><input id="warp-amount" type="range" step="1"><div class="unit-input"><input id="warp-amount-n" type="number" step="1"><span>%</span></div></div></div><div class="field" id="warp-edge-field"><label>Narrower end</label><div class="seg" role="group" aria-label="Narrower end">${Warp.EDGES.map(e => `<button data-warp-edge="${e}">${e[0].toUpperCase() + e.slice(1)}</button>`).join('')}</div></div><div class="field" id="warp-waves-field"><label for="warp-waves">Waves</label><input id="warp-waves" type="number" min=".5" max="4" step=".5"></div><p class="hint" id="warp-size" role="status"></p><p class="hint">${ToShapes.flat(original) ? 'The warped decal stays vector: sharp at any size.' : 'With pictures or fades in it, the warped decal prints as a sharp 600 dpi picture.'} Its colours and text are changed on the original: remove the warp, edit, and warp again.</p></div></div>`,
      '<button data-action="close">Cancel</button><button id="warp-apply" class="primary">Apply warp</button>',
      true
    );
    const dialog = document.querySelector('#dialog')!,
      q = (sel: string) => dialog.querySelector(sel) as PageElement;
    const upright = {
      ...original,
      x: 0,
      y: 0,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      ink: 'colour',
      locked: false
    };
    const picture = new Image();
    picture.src = Art.url(Art.standalone(upright, activeFonts()));
    const loaded = picture.decode();
    let frame = 0;
    // The source drawn at k pixels per mm, warped into a canvas of the warped size.
    function render(k: number, out: HTMLCanvasElement) {
      const m = Warp.mesh(s, original.w, original.h),
        src = document.createElement('canvas');
      src.width = Math.max(1, Math.round(original.w * k));
      src.height = Math.max(1, Math.round(original.h * k));
      const sctx = src.getContext('2d', { willReadFrequently: true })!;
      sctx.drawImage(picture, 0, 0, src.width, src.height);
      out.width = Math.max(1, Math.ceil(m.box.w * k));
      out.height = Math.max(1, Math.ceil(m.box.h * k));
      const ctx = out.getContext('2d')!,
        pixels = ctx.createImageData(out.width, out.height);
      Warp.paint(sctx.getImageData(0, 0, src.width, src.height), pixels, s, original.w, original.h, m.box, k);
      ctx.putImageData(pixels, 0, 0);
      src.width = src.height = 1;
      return m.box;
    }
    function sync() {
      for (const b of dialog.querySelectorAll<HTMLElement>('[data-warp-type]'))
        b.setAttribute('aria-pressed', String(b.dataset.warpType === s.type));
      for (const b of dialog.querySelectorAll<HTMLElement>('[data-warp-edge]'))
        b.setAttribute('aria-pressed', String(b.dataset.warpEdge === (s.edge || 'right')));
      q('#warp-about').textContent = LABELS[s.type][1];
      const min = s.type === 'taper' ? 0 : -100;
      for (const el of [q('#warp-amount'), q('#warp-amount-n')]) {
        el.min = String(min);
        el.max = '100';
        el.value = String(Math.round(s.amount));
      }
      q('#warp-edge-field').hidden = s.type !== 'taper';
      q('#warp-waves-field').hidden = s.type !== 'wave';
      q('#warp-waves').value = String(s.waves || 1);
      preview();
    }
    function preview() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(async () => {
        try {
          await loaded;
          if (!q('#warp-preview')) return;
          const m = Warp.mesh(s, original.w, original.h),
            k = Math.min(30, 520 / Math.max(m.box.w, m.box.h, original.w, original.h));
          const box = render(k, q('#warp-preview') as unknown as HTMLCanvasElement);
          q('#warp-size').textContent = `Warped size: ${box.w.toFixed(1)} × ${box.h.toFixed(1)} mm`;
          q('#dialog-error').textContent = '';
        } catch (e) {
          q('#dialog-error').textContent = (e as Error).message;
        }
      });
    }
    const set = (change: Partial<WarpSettings>) => {
      try {
        s = Warp.settings({ ...s, ...change });
      } catch (e) {
        q('#dialog-error').textContent = (e as Error).message;
        return;
      }
      sync();
    };
    for (const b of dialog.querySelectorAll<HTMLElement>('[data-warp-type]'))
      b.onclick = () => {
        const type = b.dataset.warpType as WarpSettings['type'];
        set({
          type,
          amount: type === s.type ? s.amount : { bend: 30, taper: 40, slant: 20, wave: 30 }[type],
          ...(type === 'taper' ? { edge: s.edge || 'right' } : {}),
          ...(type === 'wave' ? { waves: s.waves || 1 } : {})
        });
      };
    for (const b of dialog.querySelectorAll<HTMLElement>('[data-warp-edge]'))
      b.onclick = () => set({ edge: b.dataset.warpEdge as WarpSettings['edge'] });
    q('#warp-amount').oninput = () => {
      q('#warp-amount-n').value = q('#warp-amount').value;
      s = { ...s, amount: Number(q('#warp-amount').value) };
      preview();
    };
    q('#warp-amount-n').onchange = () => set({ amount: Number(q('#warp-amount-n').value) });
    q('#warp-waves').onchange = () => set({ waves: Number(q('#warp-waves').value) });
    q('#warp-apply').onclick = async () => {
      const button = q('#warp-apply');
      button.disabled = true;
      button.textContent = 'Warping…';
      await new Promise(requestAnimationFrame);
      try {
        await loaded;
        const m = Warp.mesh(s, original.w, original.h);
        if (ToShapes.flat(original)) {
          const drawn = document.createElement('canvas'),
            size = render(Math.min(60, 1500 / Math.max(m.box.w, m.box.h, original.w, original.h)), drawn),
            shapes = await ToShapes.trace(drawn);
          drawn.width = drawn.height = 1;
          if (!q('#warp-apply')) return; // closed meanwhile
          if (shapes) {
            onApply(Warp.warped(item, s, { svg: shapes.svg, w: size.w, h: size.h }));
            return closeDialog();
          }
        }
        // 600 dpi, lowered for large decals so the picture stays within 6000 pixels.
        const k = Math.min(600 / 25.4, 6000 / Math.max(m.box.w, m.box.h, original.w, original.h)),
          out = document.createElement('canvas'),
          box = render(k, out);
        const result = Warp.warped(item, s, {
          src: out.toDataURL('image/png'),
          pixelsW: out.width,
          pixelsH: out.height,
          w: box.w,
          h: box.h
        });
        out.width = out.height = 1;
        onApply(result);
        closeDialog();
      } catch (e) {
        q('#dialog-error').textContent = (e as Error).message;
        button.disabled = false;
        button.textContent = 'Apply warp';
      }
    };
    sync();
  }
};
