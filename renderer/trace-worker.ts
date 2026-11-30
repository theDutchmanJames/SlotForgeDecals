'use strict';
importScripts('../vendor/imagetracer/imagetracer_v1.2.6.js', 'trace-core.js');
/** The bundled tracing engine (vendor/imagetracer), loaded above. */
declare const ImageTracer: Parameters<typeof DecalTrace.trace>[2];
self.onmessage = (
  event: MessageEvent<{ width: number; height: number; buffer: ArrayBuffer; settings: Record<string, any> }>
) => {
  try {
    const { width, height, buffer, settings } = event.data;
    self.postMessage({
      result: DecalTrace.trace({ width, height, data: new Uint8ClampedArray(buffer) }, settings, ImageTracer)
    });
  } catch (error) {
    self.postMessage({ error: (error as Error).message || 'The image could not be traced.' });
  }
};
