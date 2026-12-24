// Background remover. Runs on the pixels locally: it learns the colours along the picture's border,
// floods inward through matching pixels, softens the edge and cleans the background tint out of it.
const dist = (d, i, r, g, b) => { const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b; return Math.sqrt(.3 * dr * dr + .5 * dg * dg + .2 * db * db); };

export function borderColours(d, w, h, k = 4) {
  const px = [], step = Math.max(1, Math.floor((w + h) / 700));
  const add = (x, y) => { const i = (y * w + x) * 4; if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]); };
  for (let x = 0; x < w; x += step) { add(x, 0); add(x, h - 1); } for (let y = 0; y < h; y += step) { add(0, y); add(w - 1, y); }
  if (!px.length) return [];
  let cs = Array.from({ length: k }, (_, i) => px[Math.floor(i * px.length / k)].slice()), count = [];
  for (let it = 0; it < 8; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const p of px) { let b = 0, bd = 1e9; cs.forEach((c, j) => { const e = dist(p, 0, ...c); if (e < bd) { bd = e; b = j; } }); const s = sum[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    cs = cs.map((c, j) => sum[j][3] ? sum[j].slice(0, 3).map(v => v / sum[j][3]) : c); count = sum.map(s => s[3]);
  }
  return cs.filter((_, j) => count[j] > px.length * .08); // ignore small patches where the subject touches the edge
}

// Clears matching pixels in `mask` (255 = keep). seeds: pixel indexes, or null for the whole border.
export function clearMatching(img, mask, colours, tol, { seeds = null, everywhere = false } = {}) {
  const { data: d, width: w, height: h } = img, N = w * h, soft = tol * .6 + 4;
  const near = i => { let m = 1e9; for (const c of colours) m = Math.min(m, dist(d, i * 4, c[0], c[1], c[2])); return m; };
  const seen = new Uint8Array(N), stack = new Int32Array(N); let top = 0;
  const visit = i => { if (seen[i]) return; seen[i] = 1; const m = d[i * 4 + 3] < 20 ? 0 : near(i);
    if (m <= tol) { mask[i] = 0; stack[top++] = i; } else if (m < tol + soft) mask[i] = Math.min(mask[i], Math.round((m - tol) / soft * 255)); };
  if (everywhere) { for (let i = 0; i < N; i++) visit(i); return; }
  if (seeds) seeds.forEach(visit); else { for (let x = 0; x < w; x++) { visit(x); visit(N - 1 - x); } for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); } }
  while (top) { const i = stack[--top], x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < N - w) visit(i + w); }
}
export function smooth(mask, w, h, r) {
  for (let pass = 0; pass < r; pass++) { const s = mask.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; mask[i] = (s[i] * 4 + (s[i - 1] + s[i + 1] + s[i - w] + s[i + w]) * 2 + s[i - w - 1] + s[i - w + 1] + s[i + w - 1] + s[i + w + 1]) / 16; } }
}
export function compose(img, mask, colours) {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), d = out.data;
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i], j = i * 4;
    if (a > 12 && a < 250 && colours.length) { let c = colours[0], m = 1e9; for (const q of colours) { const e = dist(d, j, ...q); if (e < m) { m = e; c = q; } }
      const t = Math.max(.25, a / 255); for (let k = 0; k < 3; k++) d[j + k] = (d[j + k] - (1 - t) * c[k]) / t; }
    d[j + 3] = d[j + 3] * a / 255;
  }
  return out;
}
