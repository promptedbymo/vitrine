// QR code maker (byte mode, medium error correction, versions 1 to 40), following ISO/IEC 18004.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BL = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
const align = v => { if (v < 2) return []; const n = Math.floor(v / 7) + 2, s = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6]; for (let p = v * 4 + 10; r.length < n; p -= s) r.splice(1, 0, p); return r; };
const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; };
function ecc(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const q = new Array(g.length + 1).fill(0); g.forEach((c, j) => { q[j] ^= c; if (c) q[j + 1] ^= EXP[LOG[c] + i]; }); g = q; }
  const r = new Array(n).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); if (f) for (let i = 0; i < n; i++) if (g[i + 1]) r[i] ^= EXP[LOG[g[i + 1]] + LOG[f]]; } return r;
}
const cache = new Map();
export function qrMatrix(text) {
  if (cache.has(text)) return cache.get(text);
  const bytes = [...new TextEncoder().encode(text)]; let v = 1; for (; v <= 40; v++) if (bytes.length + (v < 10 ? 2 : 3) <= raw(v) - EC[v] * BL[v]) break; if (v > 40) throw new Error('That is too much text for a QR code.');
  const cap = raw(v) - EC[v] * BL[v], bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }; put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 236; data.length < cap; p ^= 253) data.push(p);
  const nb = BL[v], short = nb - raw(v) % nb, sl = Math.floor(raw(v) / nb) - EC[v], blocks = []; for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k += sl + (i < short ? 0 : 1)); blocks.push([d, ecc(d, EC[v])]); }
  const out = []; for (let i = 0; i <= sl; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]); for (let i = 0; i < EC[v]; i++) for (const [, c] of blocks) out.push(c[i]);
  const n = v * 4 + 17, m = Array.from({ length: n }, () => new Uint8Array(n)), fix = Array.from({ length: n }, () => new Uint8Array(n)), set = (x, y, b) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = b ? 1 : 0; fix[y][x] = 1; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const A = align(v); for (const [i, y] of A.entries()) for (const [j, x] of A.entries()) if (!(i === 0 && j === 0 || i === 0 && j === A.length - 1 || i === A.length - 1 && j === 0)) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) set(x + a, y + b, Math.max(Math.abs(a), Math.abs(b)) !== 1);
  const format = mask => { let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const f = (mask << 10 | r) ^ 0x5412, b = i => f >> i & 1; // medium level is 00
    for (let i = 0; i < 6; i++) set(8, i, b(i)); set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, b(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, b(i)); set(8, n - 8, 1); };
  format(0); if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1F25; const f = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, f >> i & 1); set(b, a, f >> i & 1); } }
  let i = 0; for (let x = n - 1; x > 0; x -= 2) { if (x === 6) x = 5; for (let k = 0; k < n; k++) { const y = (x + 1 & 2) === 0 ? n - 1 - k : k; for (const c of [x, x - 1]) if (!fix[y][c] && i < out.length * 8) { m[y][c] = out[i >> 3] >> 7 - (i & 7) & 1; i++; } } }
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && M[k](x, y) === 0) m[y][x] ^= 1; };
  const score = () => { let s = 0, dark = 0; const line = g => { for (let a = 0; a < n; a++) { let run = 1, str = '' + g(a, 0); for (let b = 1; b < n; b++) { const c = g(a, b); str += c; if (c === g(a, b - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } str = '0000' + str + '0000'; for (const p of ['00001011101', '10111010000']) for (let q = str.indexOf(p); q >= 0; q = str.indexOf(p, q + 1)) s += 40; } }; line((a, b) => m[a][b]); line((a, b) => m[b][a]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) s += 3; } return s + Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10; };
  let best = 0, low = 1e9; for (let k = 0; k < 8; k++) { flip(k); format(k); const s = score(); if (s < low) { low = s; best = k; } flip(k); } flip(best); format(best);
  cache.set(text, m); if (cache.size > 40) cache.delete(cache.keys().next().value); return m;
}
