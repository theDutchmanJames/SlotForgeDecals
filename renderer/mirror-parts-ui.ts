'use strict';
// "Keep parts readable…" (Decal tab, picture decals): drag ovals or rectangles over lettering or a
// badge that must not be mirrored, and see the mirrored picture next to it. The parts are saved on
// the decal; Mirror and Other side then keep them as they are (mirror-parts.ts does the pixels).
const MirrorPartsUI = (() => {
  const PREVIEW = 420;
  function show(item: SheetItem) {
    const W = item.pixelsW,
      H = item.pixelsH,
      fx = !!item.flipX,
      fy = !!item.flipY;
    // Parts are stored in the picture's own pixels; here they are drawn as the decal is shown.
    const toShown = (p: KeepPart): KeepPart => ({
      ...p,
      x: fx ? W - p.x - p.w : p.x,
      y: fy ? H - p.y - p.h : p.y
    });
    const toStored = toShown; // the same flip both ways
    let parts: KeepPart[] = (item.keepParts || []).map(toShown),
      shape: KeepPart['shape'] = 'ellipse',
      draft: KeepPart | null = null,
      start: { x: number; y: number } | null = null,
      source: ImageData | null = null,
      scale = 1;
    const flip = `transform:scale(${fx ? -1 : 1},${fy ? -1 : 1})`;
    showDialog(
      'Keep parts readable',
      'For a flat picture: the parts you mark stay as they are when the decal is mirrored.',
      `<div class="mp-wrap" id="mp-wrap"><div class="mp-col"><span class="mp-label">Your picture: drag over each part to keep</span>
        <div class="mp-stage" id="mp-stage" style="aspect-ratio:${W}/${H}"><img src="${E(item.src)}" alt="" draggable="false" style="${flip}"><svg id="mp-marks" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg></div>
        <div class="mp-tools"><div class="seg" role="group" aria-label="Shape of a part"><button data-mp-shape="ellipse" aria-pressed="true">Oval</button><button data-mp-shape="rect" aria-pressed="false">Rectangle</button></div><span class="spacer"></span><button class="ghost" id="mp-clear">Clear all</button></div>
        <div class="mp-list" id="mp-list"></div></div>
      <div class="mp-col"><span class="mp-label">Mirrored</span><div class="mp-stage mp-result" style="aspect-ratio:${W}/${H}"><canvas id="mp-preview" style="${flip}"></canvas></div>
        <p class="hint">Works best when a part has its own background around it, like a badge or a roundel. Ovals and rectangles look the same mirrored, so the part covers its mirrored copy exactly.</p></div></div>`,
      `${item.keepParts ? '<button class="danger" id="mp-remove">Remove readable parts</button><span class="spacer"></span>' : ''}<button data-action="close">Cancel</button><button class="primary" id="mp-save">Save parts</button>`,
      true
    );
    const stage = $('#mp-stage'),
      marks = $('#mp-marks');
    const mark = (p: KeepPart, n: number | string, cls = '') => {
      const label = `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" font-size="${Math.max(W, H) / 22}">${n}</text>`;
      return `<g class="mp-mark ${cls}">${
        p.shape === 'ellipse'
          ? `<ellipse cx="${p.x + p.w / 2}" cy="${p.y + p.h / 2}" rx="${p.w / 2}" ry="${p.h / 2}"/>`
          : `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>`
      }${label}</g>`;
    };
    function preview() {
      const canvas = $('#mp-preview') as unknown as HTMLCanvasElement;
      if (!source || !canvas) return;
      const stored = parts.map(toStored).map(p => {
        const x = Math.round(p.x * scale),
          y = Math.round(p.y * scale);
        return {
          ...p,
          x,
          y,
          w: Math.max(1, Math.min(source!.width - x, Math.round(p.w * scale))),
          h: Math.max(1, Math.min(source!.height - y, Math.round(p.h * scale)))
        };
      });
      canvas.width = source.width;
      canvas.height = source.height;
      const out = MirrorParts.mirrorPixels(source.data, source.width, source.height, stored);
      canvas.getContext('2d')!.putImageData(new ImageData(out, source.width, source.height), 0, 0);
    }
    function draw() {
      marks.innerHTML =
        parts.map((p, n) => mark(p, n + 1)).join('') + (draft ? mark(draft, '', 'draft') : '');
      $('#mp-list').innerHTML = parts.length
        ? parts
            .map(
              (p, n) =>
                `<span class="mp-chip"><b>${n + 1}</b>${p.shape === 'ellipse' ? 'Oval' : 'Rectangle'} · ${p.w} × ${p.h} px<button class="ghost icon-only" data-mp-remove="${n}" aria-label="Remove part ${n + 1}" title="Remove part ${n + 1}">${icon('x')}</button></span>`
            )
            .join('')
        : '<span class="hint">No parts yet: drag over the lettering or badge that must stay readable.</span>';
      for (const b of $$('[data-mp-shape]'))
        b.setAttribute('aria-pressed', String(b.dataset.mpShape === shape));
      $('#mp-clear').disabled = !parts.length;
      preview();
    }
    // The pointer in the picture's pixels, as shown.
    const at = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)),
        y: Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H))
      };
    };
    const box = (a: { x: number; y: number }, b: { x: number; y: number }): KeepPart => {
      const x = Math.floor(Math.min(a.x, b.x)),
        y = Math.floor(Math.min(a.y, b.y));
      return {
        shape,
        x,
        y,
        w: Math.min(W - x, Math.ceil(Math.max(a.x, b.x)) - x),
        h: Math.min(H - y, Math.ceil(Math.max(a.y, b.y)) - y)
      };
    };
    stage.onpointerdown = e => {
      if (e.button !== 0) return;
      if (parts.length >= MirrorParts.MAX_PARTS) {
        $('#dialog-error').textContent = `Up to ${MirrorParts.MAX_PARTS} parts.`;
        return;
      }
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      start = at(e);
      draft = null;
    };
    stage.onpointermove = e => {
      if (!start) return;
      draft = box(start, at(e));
      draw();
    };
    stage.onpointerup = e => {
      if (!start) return;
      const part = box(start, at(e));
      start = draft = null;
      // A click or a tiny drag is not a part.
      if (part.w >= Math.max(3, W / 100) && part.h >= Math.max(3, H / 100)) parts.push(part);
      $('#dialog-error').textContent = '';
      draw();
    };
    stage.onpointercancel = () => {
      start = draft = null;
      draw();
    };
    $('#mp-wrap').onclick = e => {
      const b = (e.target as PageElement).closest('button');
      if (!b) return;
      if (b.dataset.mpShape) {
        shape = b.dataset.mpShape as KeepPart['shape'];
        draw();
      } else if (b.dataset.mpRemove !== undefined) {
        parts.splice(Number(b.dataset.mpRemove), 1);
        draw();
      } else if (b.id === 'mp-clear') {
        parts = [];
        draw();
      }
    };
    const save = (next: KeepPart[] | null) => {
      mutate(() => {
        const live = project.items.find(x => x.id === item.id);
        if (!live || live.kind !== 'image') throw Error('This picture is no longer on the sheet.');
        if (live.locked) throw Error('Unlock this decal before editing.');
        if (next?.length) live.keepParts = next.map(toStored);
        else delete live.keepParts;
      });
      closeDialog();
    };
    $('#mp-save').onclick = () => {
      try {
        save(parts);
        if (parts.length)
          toast(
            `${parts.length === 1 ? 'The part stays' : 'These parts stay'} readable when this decal is mirrored.`,
            false,
            {
              action: {
                label: 'Add mirrored copy',
                run: () => Promise.resolve(actions['mirror-pair']()).catch(fail)
              }
            }
          );
      } catch (e) {
        $('#dialog-error').textContent = (e as Error).message;
      }
    };
    if ($('#mp-remove'))
      $('#mp-remove').onclick = () => {
        try {
          save(null);
          toast('Readable parts removed: mirroring flips the whole picture again.', false, { undo: true });
        } catch (e) {
          $('#dialog-error').textContent = (e as Error).message;
        }
      };
    draw();
    // The preview works on a smaller copy of the picture.
    MirrorParts.pixels(item.src)
      .then(({ canvas }) => {
        const k = Math.min(1, PREVIEW / Math.max(canvas.width, canvas.height)),
          small = document.createElement('canvas');
        small.width = Math.max(1, Math.round(canvas.width * k));
        small.height = Math.max(1, Math.round(canvas.height * k));
        const ctx = small.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(canvas, 0, 0, small.width, small.height);
        source = ctx.getImageData(0, 0, small.width, small.height);
        scale = small.width / W;
        canvas.width = canvas.height = 1;
        preview();
      })
      .catch(fail);
  }
  return { show };
})();
