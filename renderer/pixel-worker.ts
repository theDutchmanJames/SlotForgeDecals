'use strict';
// The heavy pixel work off the editor's thread: tracing a cut contour from a decal's mask, with the
// same code as on the main thread.
importScripts('model.js', 'cutlines.js');
type PixelJob = {
  id: number;
  job: 'contour';
  mask: ArrayBuffer;
  w: number;
  h: number;
  k: number;
  x: number;
  y: number;
  offset: number;
};
self.onmessage = ({ data }: MessageEvent<PixelJob>) => {
  const { id } = data;
  try {
    if (data.job === 'contour') {
      const { mask, w, h, k, x, y, offset } = data;
      self.postMessage({ id, result: Cutlines.contourFromMask(new Uint8Array(mask), w, h, k, x, y, offset) });
    } else throw Error('Unknown pixel job.');
  } catch (error) {
    self.postMessage({ id, error: (error as Error).message || 'The pixel work failed.' });
  }
};
