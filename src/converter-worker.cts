process.parentPort.on('message', async ({ data }) => {
  try {
    const result = await require('./converter.cjs').convert(data);
    process.parentPort.postMessage({ result });
  } catch (e) {
    process.parentPort.postMessage({ error: (e as Error).message });
  }
});
// Nothing requires this file; the empty export only makes it a module of its own for TypeScript.
export = {};
