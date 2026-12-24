// Finds the subject of a picture with a small neural network (U2-Net-P), on this computer, off the main thread.
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
const N = 320; let session;
onmessage = async ({ data: { id, bitmap } }) => {
  try {
    session ??= await ort.InferenceSession.create(new URL('../vendor/u2netp.onnx', import.meta.url).href, { executionProviders: ['wasm'] });
    const c = new OffscreenCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#808080'; x.fillRect(0, 0, N, N); x.imageSmoothingQuality = 'high'; x.drawImage(bitmap, 0, 0, N, N); bitmap.close();
    const p = x.getImageData(0, 0, N, N).data, a = new Float32Array(3 * N * N); let top = 1; for (let i = 0; i < p.length; i++) if (i % 4 < 3 && p[i] > top) top = p[i];
    for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) a[k * N * N + i] = (p[i * 4 + k] / top - [.485, .456, .406][k]) / [.229, .224, .225][k];
    const r = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', a, [1, 3, N, N]) }), m = r[session.outputNames[0]].data; let lo = 1e9, hi = -1e9; for (const v of m) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const mask = Float32Array.from(m, v => (v - lo) / (hi - lo || 1)); postMessage({ id, mask, n: N }, [mask.buffer]);
  } catch (e) { session = null; postMessage({ id, error: String(e?.message || e) }); }
};
