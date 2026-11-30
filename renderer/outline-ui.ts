var OutlineUI = {
  open(item: SheetItem, onApply: (outlined: SheetItem) => void) {
    'use strict';
    const original = Finishing.source(item);
    if (item.locked) throw Error('Unlock this decal before adding an outline.');
    const prior = item.artOutline,
      initialWidth = prior ? (prior.width * (item.w / item.baseW + item.h / item.baseH)) / 2 : 0.4;
    showDialog(
      prior ? 'Adjust artwork outline' : 'Outline artwork',
      'A vector border around the visible silhouette; your original artwork stays intact.',
      `
  <div class="trace-compare"><section><h3>Original artwork</h3><div class="creation-preview"><img id="outline-original" alt="Original artwork"></div></section><section><h3>With outline</h3><div class="creation-preview"><img id="outline-preview" alt="Outlined artwork" hidden><span id="outline-placeholder" class="hint">Finding the silhouette…</span></div></section></div>
  <div class="trace-controls"><div class="field"><label for="outline-width">Outline width (mm)</label><input id="outline-width" type="number" min=".05" max="10" step=".05" value="${Math.max(0.05, Math.min(10, initialWidth)).toFixed(3)}"></div><div class="field"><label for="outline-color">Outline colour</label><input id="outline-color" type="color" value="${prior?.color || '#ffffff'}"></div><div class="field"><label for="outline-threshold">Transparency threshold (1–254)</label><input id="outline-threshold" type="number" min="1" max="254" step="1" value="${prior?.threshold || 128}"></div></div>
  <p id="outline-status" class="notice" role="status">Preparing a local contour preview…</p><p class="hint">The contour follows visible pixels, including cut-outs. An opaque background produces a rectangular border; remove it first if needed. Soft edges are approximated at the chosen threshold. The border extends outward, increasing the decal’s overall dimensions while keeping the original artwork at its printed size and placement.</p>`,
      '<button data-action="close">Cancel</button><button id="outline-update">Update silhouette</button><button id="outline-apply" class="primary" disabled>Apply outline</button>',
      true
    );
    const dialog = document.querySelector('#dialog'),
      q = (s: string) => dialog!.querySelector(s) as PageElement,
      canvas = document.createElement('canvas');
    let worker: Worker | null = null,
      timer: number | null = null,
      disposed = false,
      sequence = 0,
      paths: string[] | null = null,
      result: SheetItem | null = null,
      ppi = 0,
      sampledThreshold: number | null = null;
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
    q('#outline-original').src = Art.url(Art.standalone(upright, activeFonts()));
    const dispose = () => {
      disposed = true;
      sequence++;
      worker?.terminate();
      clearTimeout(timer!);
      canvas.width = canvas.height = 1;
      observer.disconnect();
      dialog!.removeEventListener('close', dispose);
    };
    const observer = new MutationObserver(() => {
      if (!q('#outline-apply')) dispose();
    });
    observer.observe(document.querySelector('#dialog-content')!, { childList: true });
    dialog!.addEventListener('close', dispose);
    function settings() {
      const width = DM.number(q('#outline-width').value, 0.05, 10, 'Outline width'),
        threshold = DM.number(q('#outline-threshold').value, 1, 254, 'Transparency threshold');
      if (!Number.isInteger(threshold)) throw Error('Transparency threshold must be a whole number.');
      return { width, color: q('#outline-color').value, threshold, ppi };
    }
    function fail(error: unknown) {
      if (disposed) return;
      result = null;
      q('#outline-apply').disabled = true;
      q('#dialog-error').textContent = (error as Error).message;
      q('#outline-status').textContent = 'No current preview. Adjust the settings and update the silhouette.';
      if (q('#outline-preview').hidden) q('#outline-placeholder').textContent = 'Preview unavailable';
    }
    function preview() {
      if (disposed) return;
      try {
        const options = settings();
        if (!paths || options.threshold !== sampledThreshold) {
          result = null;
          q('#outline-apply').disabled = true;
          return;
        }
        result = Finishing.outlined(original, paths, options);
        q('#outline-preview').src = Art.url(
          Art.standalone({ ...result, rotation: 0, flipX: false, flipY: false, opacity: 1 }, activeFonts())
        );
        q('#outline-preview').hidden = false;
        q('#outline-placeholder').hidden = true;
        q('#outline-apply').disabled = false;
        q('#dialog-error').textContent = '';
        q('#outline-status').textContent =
          `Overall size: ${result.w.toFixed(2)} × ${result.h.toFixed(2)} mm · ${options.width.toFixed(2)} mm outward border · Contour sampled at approximately ${Math.round(ppi)} PPI${ppi < 300 ? ' — inspect small details carefully' : ''}. Original artwork is retained (${DM.artworkType(original).toLowerCase()}); border is vector.`;
      } catch (e) {
        fail(e);
      }
    }
    async function generate() {
      const id = ++sequence;
      worker?.terminate();
      clearTimeout(timer!);
      paths = null;
      result = null;
      q('#outline-apply').disabled = true;
      q('#outline-status').textContent = 'Finding the silhouette locally…';
      q('#dialog-error').textContent = '';
      try {
        const opts = settings(),
          image = new Image();
        image.src = Art.url(Art.standalone(upright, activeFonts()));
        await image.decode();
        if (disposed || id !== sequence) return;
        const scale = Math.min(600 / 25.4, 1536 / Math.max(original.w, original.h));
        canvas.width = Math.max(1, Math.round(original.w * scale));
        canvas.height = Math.max(1, Math.round(original.h * scale));
        ppi = Math.min(canvas.width / original.w, canvas.height / original.h) * 25.4;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx!.drawImage(image, 0, 0, canvas.width, canvas.height);
        const rgba = ctx!.getImageData(0, 0, canvas.width, canvas.height);
        for (let n = 0; n < rgba.data.length; n += 4) rgba.data[n] = rgba.data[n + 1] = rgba.data[n + 2] = 0;
        worker = new Worker('trace-worker.js');
        timer = setTimeout(() => {
          if (disposed || id !== sequence) return;
          worker?.terminate();
          fail(Error('The silhouette took too long. Simplify the artwork and try again.'));
        }, 30000);
        worker.onerror = () => {
          clearTimeout(timer!);
          worker?.terminate();
          if (id === sequence) fail(Error('The silhouette worker stopped. Try again with simpler artwork.'));
        };
        worker.onmessage = e => {
          if (disposed || id !== sequence) return;
          clearTimeout(timer!);
          worker?.terminate();
          try {
            if (e.data.error)
              throw Error(
                e.data.error.includes('No visible')
                  ? 'No visible silhouette at this threshold. Lower the transparency threshold or choose artwork with visible pixels.'
                  : e.data.error
              );
            const traced = e.data.result,
              doc = new DOMParser().parseFromString(traced.svg, 'image/svg+xml');
            paths = [...doc.querySelectorAll('path')].map(p =>
              Finishing.scalePath(p.getAttribute('d'), original.w / traced.width, original.h / traced.height)
            );
            if (!paths.length) throw Error('No visible silhouette was found.');
            sampledThreshold = opts.threshold;
            preview();
          } catch (error) {
            fail(error);
          }
        };
        worker.postMessage(
          {
            width: canvas.width,
            height: canvas.height,
            buffer: rgba.data.buffer,
            settings: { colors: 1, detail: 'fine', threshold: opts.threshold }
          },
          [rgba.data.buffer]
        );
      } catch (error) {
        if (id === sequence) fail(error);
      }
    }
    q('#outline-width').oninput = preview;
    q('#outline-color').oninput = preview;
    q('#outline-threshold').oninput = () => {
      sequence++;
      worker?.terminate();
      clearTimeout(timer!);
      paths = null;
      result = null;
      q('#outline-apply').disabled = true;
      q('#outline-status').textContent = 'Threshold changed. Update the silhouette before applying.';
    };
    q('#outline-update').onclick = generate;
    q('#outline-apply').onclick = () => {
      try {
        preview();
        if (!result) return;
        onApply(result);
        closeDialog();
      } catch (e) {
        fail(e);
      }
    };
    generate();
  }
};
