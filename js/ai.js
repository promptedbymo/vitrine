// Turns the network's small, soft mask into a crisp one that follows the edges in the picture.
let worker, n = 0; const wait = new Map();
export async function subjectMask(src, img) {
  worker ??= Object.assign(new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data }) => { wait.get(data.id)?.(data); wait.delete(data.id); }, onerror: () => { for (const f of wait.values()) f({ error: 'worker' }); wait.clear(); worker = null; } });
  const id = ++n, bitmap = await createImageBitmap(src), r = await new Promise(ok => { wait.set(id, ok); worker.postMessage({ id, bitmap }, [bitmap]); });
  if (r.error) { console.error(r.error); throw new Error('Automatic cutout could not start. Use “By colour” instead.'); }
  return refine(r.mask, r.n, img);
}
const blur = (a, w, h, r) => { // box average with running sums
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0, c = 0; const q = y * w; for (let x = 0; x < Math.min(r, w); x++) { s += a[q + x]; c++; } for (let x = 0; x < w; x++) { if (x + r < w) { s += a[q + x + r]; c++; } if (x - r - 1 >= 0) { s -= a[q + x - r - 1]; c--; } t[q + x] = s / c; } }
  for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let y = 0; y < Math.min(r, h); y++) { s += t[y * w + x]; c++; } for (let y = 0; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; c++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; c--; } o[y * w + x] = s / c; } }
  return o;
};
function refine(m, n, img) {
  const { data: d, width: w, height: h } = img, N = w * h, I = new Float32Array(N), p = new Float32Array(N);
  for (let y = 0; y < h; y++) { const v = Math.max(0, Math.min(n - 1.001, (y + .5) / h * n - .5)), y0 = v | 0, fy = v - y0; for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(n - 1.001, (x + .5) / w * n - .5)), x0 = u | 0, fx = u - x0, i = y0 * n + x0, k = y * w + x; p[k] = (m[i] * (1 - fx) + m[i + 1] * fx) * (1 - fy) + (m[i + n] * (1 - fx) + m[i + n + 1] * fx) * fy; I[k] = (d[k * 4] * .3 + d[k * 4 + 1] * .59 + d[k * 4 + 2] * .11) / 255; } }
  const r = Math.max(3, Math.round(Math.max(w, h) / 110)), mul = (a, b) => a.map((v, i) => v * b[i]), mI = blur(I, w, h, r), mp = blur(p, w, h, r), cI = blur(mul(I, I), w, h, r), cp = blur(mul(I, p), w, h, r), a = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) { a[i] = (cp[i] - mI[i] * mp[i]) / (cI[i] - mI[i] * mI[i] + 1e-4); b[i] = mp[i] - a[i] * mI[i]; }
  const ma = blur(a, w, h, r), mb = blur(b, w, h, r), out = new Uint8ClampedArray(N);
  for (let i = 0; i < N; i++) { const t = Math.min(1, Math.max(0, (ma[i] * I[i] + mb[i] - .28) / .44)); out[i] = t * t * (3 - 2 * t) * 255; }
  return out;
}
