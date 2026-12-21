'use strict';
importScripts('edges.js', 'trace-core.js');
self.onmessage = (
  event: MessageEvent<{ width: number; height: number; buffer: ArrayBuffer; settings: Record<string, any> }>
) => {
  try {
    const { width, height, buffer, settings } = event.data;
    self.postMessage({
      result: DecalTrace.trace({ width, height, data: new Uint8ClampedArray(buffer) }, settings)
    });
  } catch (error) {
    self.postMessage({ error: (error as Error).message || 'The image could not be traced.' });
  }
};
