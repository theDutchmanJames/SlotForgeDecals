'use strict';
// The heavy pixel work off the editor's thread: tracing a cut contour from how opaque a decal's pixels are, with the
// same code as on the main thread.
importScripts('model.js', 'edges.js', '../vendor/clipper2/clipper2.js', 'cutlines.js');
type PixelJob = {
  id: number;
  job: 'contour';
  alpha: ArrayBuffer;
  w: number;
  h: number;
  k: number;
  x: number;
  y: number;
  offset: number;
  /** Gaps up to about twice this are joined, in mm. */
  bridge?: number;
};
self.onmessage = ({ data }: MessageEvent<PixelJob>) => {
  const { id } = data;
  try {
    if (data.job === 'contour') {
      const { alpha, w, h, k, x, y, offset, bridge } = data;
      self.postMessage({
        id,
        result: Cutlines.contourFromAlpha(new Uint8Array(alpha), w, h, k, x, y, offset, bridge)
      });
    } else throw Error('Unknown pixel job.');
  } catch (error) {
    self.postMessage({ id, error: (error as Error).message || 'The pixel work failed.' });
  }
};
