importScripts('image-prep-core.js');
onmessage = (
  e: MessageEvent<{ width: number; height: number; buffer: ArrayBuffer; settings: Record<string, any> }>
) => {
  try {
    const result = ImagePrep.process(
      { width: e.data.width, height: e.data.height, data: new Uint8ClampedArray(e.data.buffer) },
      e.data.settings
    );
    postMessage({ result: { ...result, data: undefined, buffer: result.data.buffer } }, [result.data.buffer]);
  } catch (error) {
    postMessage({ error: (error as Error).message });
  }
};
