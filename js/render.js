// One canvas renderer for the editor, thumbnails and every export, so what you see is what you save.
import { qrMatrix } from './qr.js';
import { drawChart } from './charts.js';
export const assets = new Map(); // id -> { img, w, h }
const scratch = document.createElement('canvas').getContext('2d');
const RTL = /[\u0590-\u08FF\uFB1D-\uFEFC]/;
export const isRTL = s => RTL.test(s);

const poly = (w, h, n, rot = -Math.PI / 2, inner = 0) => {
  const p = new Path2D(), pts = [], N = inner ? n * 2 : n;
  for (let i = 0; i < N; i++) { const r = inner && i % 2 ? inner : 1, a = rot + i * 2 * Math.PI / N; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo']((q[0] - x0) / (x1 - x0) * w, (q[1] - y0) / (y1 - y0) * h)); p.closePath(); return p;
};
const from = (w, h, f) => { const p = new Path2D(); f(p, w, h); p.closePath(); return p; };
const pts = list => (w, h) => from(w, h, p => list.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x * w, y * h)));
const ell = (p, x, y, rx, ry, a = 0, b = 7, c = false) => p.ellipse(x, y, rx, ry, 0, a, Math.min(b, a + 2 * Math.PI), c);
export const SHAPES = {
  rect: ['Rectangle', (w, h, r = 0) => { const p = new Path2D(); p.roundRect(0, 0, w, h, Math.min(r, w / 2, h / 2)); return p; }],
  ellipse: ['Circle', (w, h) => from(w, h, p => ell(p, w / 2, h / 2, w / 2, h / 2))],
  triangle: ['Triangle', pts([[.5, 0], [1, 1], [0, 1]])],
  corner: ['Corner', pts([[0, 0], [1, 1], [0, 1]])],
  sail: ['Sail', (w, h) => from(w, h, p => { p.moveTo(0, 0); p.quadraticCurveTo(w * .95, h * .42, w, h); p.quadraticCurveTo(w * .5, h * .9, 0, h); })],
  pennant: ['Pennant', pts([[0, 0], [1, .5], [0, 1]])],
  swallowtail: ['Swallowtail', pts([[0, 0], [1, 0], [.78, .5], [1, 1], [0, 1]])],
  diamond: ['Diamond', pts([[.5, 0], [1, .5], [.5, 1], [0, .5]])],
  pentagon: ['Pentagon', (w, h) => poly(w, h, 5)],
  hexagon: ['Hexagon', (w, h) => poly(w, h, 6, 0)],
  octagon: ['Octagon', (w, h) => poly(w, h, 8, Math.PI / 8)],
  star: ['Star', (w, h) => poly(w, h, 5, -Math.PI / 2, .45)],
  spark: ['Spark', (w, h) => poly(w, h, 4, -Math.PI / 2, .28)],
  burst: ['Burst', (w, h) => poly(w, h, 16, -Math.PI / 2, .8)],
  half: ['Half circle', (w, h) => from(w, h, p => ell(p, w / 2, h, w / 2, h, Math.PI, 2 * Math.PI))],
  quarter: ['Quarter', (w, h) => from(w, h, p => { p.moveTo(0, h); p.lineTo(0, 0); ell(p, 0, h, w, h, -Math.PI / 2, 0); })],
  arch: ['Arch', (w, h) => from(w, h, p => { const r = Math.min(w / 2, h); p.moveTo(0, h); p.lineTo(0, r); ell(p, w / 2, r, w / 2, r, Math.PI, 2 * Math.PI); p.lineTo(w, h); })],
  drop: ['Drop', (w, h) => from(w, h, p => { p.moveTo(w / 2, 0); p.bezierCurveTo(w * .62, h * .28, w, h * .42, w, h * .66); p.bezierCurveTo(w, h * 1.11, 0, h * 1.11, 0, h * .66); p.bezierCurveTo(0, h * .42, w * .38, h * .28, w / 2, 0); })],
  heart: ['Heart', (w, h) => from(w, h, p => { p.moveTo(w / 2, h); p.bezierCurveTo(-w * .32, h * .45, w * .12, -h * .28, w / 2, h * .2); p.bezierCurveTo(w * .88, -h * .28, w * 1.32, h * .45, w / 2, h); })],
  pebble: ['Pebble', (w, h) => from(w, h, p => { p.moveTo(w * .28, h * .06); p.bezierCurveTo(w * .62, -h * .1, w * 1.03, h * .13, w * .99, h * .5); p.bezierCurveTo(w * .95, h * .9, w * .6, h * 1.06, w * .3, h * .96); p.bezierCurveTo(-w * .06, h * .84, -w * .08, h * .22, w * .28, h * .06); })],
  bubble: ['Speech', (w, h) => { const p = new Path2D(), b = h * .8, r = Math.min(w, b) * .2; p.moveTo(r, 0); p.arcTo(w, 0, w, b, r); p.arcTo(w, b, 0, b, r); p.lineTo(w * .42, b); p.lineTo(w * .2, h); p.lineTo(w * .22, b); p.arcTo(0, b, 0, 0, r); p.arcTo(0, 0, w, 0, r); p.closePath(); return p; }],
  wave: ['Wave', (w, h) => from(w, h, p => { p.moveTo(0, h * .3); p.bezierCurveTo(w * .25, -h * .2, w * .3, h * .55, w * .55, h * .3); p.bezierCurveTo(w * .75, h * .08, w * .85, h * .1, w, h * .3); p.lineTo(w, h); p.lineTo(0, h); })],
  chevron: ['Chevron', pts([[0, 0], [.7, 0], [1, .5], [.7, 1], [0, 1], [.3, .5]])],
  arrowblock: ['Block arrow', pts([[0, .28], [.58, .28], [.58, 0], [1, .5], [.58, 1], [.58, .72], [0, .72]])],
  cross: ['Plus', pts([[.34, 0], [.66, 0], [.66, .34], [1, .34], [1, .66], [.66, .66], [.66, 1], [.34, 1], [.34, .66], [0, .66], [0, .34], [.34, .34]])],
};
export const LINES = { line: 'Line', arrow: 'Arrow', double: 'Two-way arrow' };
export const isLine = e => e.type === 'shape' && e.kind in LINES;
export const shapePath = (kind, w, h, r) => (SHAPES[kind] || SHAPES.rect)[1](w, h, r);

export function paint(ctx, fill, w, h) {
  if (!fill || typeof fill === 'string') return fill || 'transparent';
  const a = (fill.angle || 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), l = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
  const g = ctx.createLinearGradient(w / 2 - dx * l, h / 2 - dy * l, w / 2 + dx * l, h / 2 + dy * l);
  try { g.addColorStop(0, fill.from); g.addColorStop(1, fill.to); } catch { return '#888'; }
  return g;
}

export const fontOf = (e, size = e.size) => `${e.italic ? 'italic ' : ''}${e.weight} ${size}px "${String(e.font).replace(/["\\]/g, '')}", "Hanken Grotesk", "Segoe UI", sans-serif`;
function setFont(ctx, e) { ctx.font = fontOf(e); ctx.letterSpacing = `${e.ls * e.size / 1000}px`; ctx.direction = isRTL(e.text) ? 'rtl' : 'ltr'; ctx.textBaseline = 'alphabetic'; }
// Measuring text is the slowest part of a redraw, so the result is kept until something that affects it changes.
let memo = new WeakMap(); export const forgetText = () => { memo = new WeakMap(); };
export function layout(e) {
  const key = `${e.text}|${e.font}|${e.size}|${e.weight}|${e.italic}|${e.upper}|${e.ls}|${e.w}|${!!e.curve}`, m = memo.get(e);
  if (m?.key === key) return m.out;
  const out = measure(e); memo.set(e, { key, out }); return out;
}
function measure(e) {
  setFont(scratch, e);
  const m = s => scratch.measureText(s).width, out = [];
  for (const para of (e.upper ? e.text.toUpperCase() : e.text).split('\n')) {
    if (e.curve) { out.push(para); continue; }
    let line = '';
    for (let word of para.split(/(?<=\s)/)) {
      if (line && m((line + word).trimEnd()) > e.w + .5) { out.push(line.trimEnd()); line = ''; }
      while (m(word.trimEnd()) > e.w + .5 && word.length > 1) {
        let n = word.length - 1; while (n > 1 && m(word.slice(0, n)) > e.w) n--;
        out.push(word.slice(0, n)); word = word.slice(n);
      }
      line += word;
    }
    out.push(line.trimEnd());
  }
  return out.map(t => ({ t, w: m(t) }));
}
const bend = (e, width) => { const th = e.curve / 100 * Math.PI * 1.6; return { th, r: width / Math.abs(th || 1) }; };
export function fitText(e) {
  const L = layout(e);
  if (e.curve) { const { th, r } = bend(e, L[0].w), half = Math.min(Math.abs(th) / 2, Math.PI); e.h = e.size * 1.3 + r * (1 - Math.cos(half)); }
  else e.h = L.length * e.size * e.lh;
  return e;
}
function drawText(ctx, e, env) {
  const L = layout(e); setFont(ctx, e);
  const lh = e.size * e.lh, fm = ctx.measureText('x'), up = fm.fontBoundingBoxAscent, base = (lh - up - fm.fontBoundingBoxDescent) / 2 + up; // same baseline a browser text box uses
  const solid = typeof e.color === 'object' ? e.color.from : e.color, amount = (e.fxSize ?? 50) / 50;
  const pass = (color, stroke, dx = 0, dy = 0) => {
    color = typeof color === 'object' ? e.curve ? color.from : paint(ctx, color, e.w, e.h) : color;
    ctx[stroke ? 'strokeStyle' : 'fillStyle'] = color;
    if (stroke) { ctx.lineWidth = Math.max(1, e.size * .035 * (stroke === true ? amount : stroke)); ctx.lineJoin = 'round'; }
    const put = (t, x, y) => stroke ? ctx.strokeText(t, x, y) : ctx.fillText(t, x, y);
    if (e.curve) {
      const t = L[0].t, { th, r } = bend(e, L[0].w), s = Math.sign(th), half = Math.min(Math.abs(th) / 2, Math.PI);
      ctx.textAlign = 'center';
      const cy = s > 0 ? e.size + r : e.h - e.size * .3 - r;
      // joined scripts bend word by word so letters stay connected
      const parts = isRTL(t) ? t.split(/(?<=\s)/).reverse() : [...t]; let run = 0;
      for (const ch of parts) { const cw = ctx.measureText(ch).width, a = (run + cw / 2) / r - Math.abs(th) / 2; run += cw;
        ctx.save(); ctx.translate(e.w / 2 + dx, cy + dy); ctx.rotate(s * a); put(ch, 0, s > 0 ? -r : r); ctx.restore(); }
      return;
    }
    ctx.textAlign = e.align;
    L.forEach((l, i) => {
      const x = e.align === 'left' ? 0 : e.align === 'right' ? e.w : e.w / 2, y = i * lh + base;
      put(l.t, x + dx, y + dy);
      if (e.underline && l.t) { const x0 = e.align === 'left' ? 0 : e.align === 'right' ? e.w - l.w : (e.w - l.w) / 2; ctx.fillStyle = color; ctx.fillRect(x0 + dx, y + dy + e.size * .1, l.w, Math.max(1, e.size * .055)); }
    });
  };
  if (e.fx === 'block' && !e.curve) {
    ctx.fillStyle = e.fxColor; const p = e.size * .16;
    L.forEach((l, i) => { if (!l.t) return; const x0 = e.align === 'left' ? 0 : e.align === 'right' ? e.w - l.w : (e.w - l.w) / 2; ctx.fillRect(x0 - p, i * lh + (lh - e.size) / 2 - p * .2, l.w + p * 2, e.size + p * .8); });
    ctx.shadowColor = 'transparent';
  }
  const glow = (c, b, y = 0) => { ctx.shadowColor = c; ctx.shadowBlur = b * env.scale; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = y * env.scale; };
  if (e.fx === 'echo') { const d = e.size * .055 * amount; pass(e.fxColor, false, d, d); ctx.shadowColor = 'transparent'; }
  if (e.fx === 'outline') { pass(e.fxColor, 5 * amount); ctx.shadowColor = 'transparent'; }
  if (e.fx === 'neon') { glow(e.fxColor, e.size * .5 * amount); pass(e.color); glow(e.fxColor, e.size * .16 * amount); }
  if (e.fx === 'lift') glow('rgba(0,0,0,.42)', e.size * .28 * amount, e.size * .07 * amount);
  if (e.fx === 'extrude') { const n = Math.max(3, Math.round(12 * amount)), d = e.size * .012; for (let i = n; i > 0; i--) pass(e.fxColor, false, i * d, i * d); ctx.shadowColor = 'transparent'; }
  pass(e.fx === 'hollow' ? solid : e.color, e.fx === 'hollow');
}

const measureText = (e, t, size = e.size, weight = e.weight) => { scratch.font = fontOf({ ...e, weight }, size); scratch.letterSpacing = '0px'; return scratch.measureText(t).width; };
export const PATTERNS = { dots: 'Dots', stripes: 'Stripes', checks: 'Checks', rays: 'Rays', waves: 'Waves', ripples: 'Ripples', pennants: 'Pennants', grid: 'Grid', scales: 'Scales', confetti: 'Confetti' };
function drawPattern(ctx, e) {
  const { w, h } = e, u = Math.max(w, h) / Math.max(2, e.n);
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  if (e.c1 !== 'none') { ctx.fillStyle = e.c1; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = ctx.strokeStyle = e.c2; ctx.beginPath();
  const grid = f => { for (let r = 0; r * u < h + u; r++) for (let c = 0; c * u < w + u; c++) f(c * u, r * u, c, r); };
  switch (e.kind) {
    case 'stripes': for (let x = -h; x < w + h; x += u) { ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.lineTo(x + h + u / 2, 0); ctx.lineTo(x + u / 2, h); ctx.closePath(); } ctx.fill(); break;
    case 'checks': grid((x, y, c, r) => (c + r) % 2 && ctx.rect(x, y, u, u)); ctx.fill(); break;
    case 'rays': { const n = Math.round(e.n) * 2, R = w + h; for (let i = 0; i < n; i += 2) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI; ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); ctx.lineTo(w / 2 + Math.cos(b) * R, h / 2 + Math.sin(b) * R); ctx.closePath(); } ctx.fill(); break; }
    case 'waves': ctx.lineWidth = u * .2; for (let y = 0; y < h + u; y += u) { ctx.moveTo(-u, y); for (let x = -u; x < w + u; x += u * 2) { ctx.quadraticCurveTo(x + u / 2, y - u * .7, x + u, y); ctx.quadraticCurveTo(x + u * 1.5, y + u * .7, x + u * 2, y); } } ctx.stroke(); break;
    case 'ripples': ctx.lineWidth = u * .28; for (let r = u / 2; r < Math.hypot(w, h); r += u) { ctx.moveTo(w * .3 + r, h * .75); ctx.arc(w * .3, h * .75, r, 0, 7); } ctx.stroke(); break;
    case 'pennants': grid((x, y, c, r) => { const o = r % 2 ? u / 2 : 0; ctx.moveTo(x - o, y + u * .15); ctx.lineTo(x - o + u * .75, y + u * .5); ctx.lineTo(x - o, y + u * .85); ctx.closePath(); }); ctx.fill(); break;
    case 'grid': ctx.lineWidth = Math.max(1, u * .05); for (let x = u; x < w; x += u) { ctx.moveTo(x, 0); ctx.lineTo(x, h); } for (let y = u; y < h; y += u) { ctx.moveTo(0, y); ctx.lineTo(w, y); } ctx.stroke(); break;
    case 'scales': ctx.lineWidth = u * .1; for (let r = 0; r * u / 2 < h + u; r++) for (let c = -1; c * u < w + u; c++) { const x = c * u + (r % 2 ? u / 2 : 0), y = r * u / 2; for (const k of [.5, .3]) { ctx.moveTo(x + u * k, y); ctx.arc(x, y, u * k, 0, Math.PI); } } ctx.stroke(); break;
    case 'confetti': { let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; const n = e.n * e.n * .8; for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.3, l = u * .3; ctx.moveTo(x + Math.cos(a) * l, y + Math.sin(a) * l); for (const b of [2.4, 3.5, 5.6]) ctx.lineTo(x + Math.cos(a + b) * l * .8, y + Math.sin(a + b) * l * .8); ctx.closePath(); } ctx.fill(); break; }
    default: grid((x, y, c, r) => { const o = r % 2 ? u / 2 : 0; ctx.moveTo(x + o + u * .2, y + u / 2); ctx.arc(x + o, y + u / 2, u * .2, 0, 7); }); ctx.fill();
  }
}

export function cropOf(e, A) {
  const s = Math.max(e.w / A.w, e.h / A.h) * Math.max(1, e.zoom), sw = e.w / s, sh = e.h / s;
  return { s, sw, sh, sx: (A.w - sw) * e.px, sy: (A.h - sh) * e.py };
}
// Shadows take the first colour and highlights the second. The last result per picture is kept.
const duo = new Map();
function duotone(e, A, c, filter, scale) {
  const w = Math.max(1, Math.min(4000, Math.round(e.w * scale))), h = Math.max(1, Math.min(4000, Math.round(e.h * scale)));
  const key = [e.asset, w, h, c.sx, c.sy, c.sw, filter, e.duoA, e.duoB].join('|'), old = duo.get(e.id); if (old?.key === key) return old.cv;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  x.filter = `${filter} grayscale(100%)`; x.drawImage(A.img, c.sx, c.sy, c.sw, c.sh, 0, 0, w, h); x.filter = 'none';
  const im = x.getImageData(0, 0, w, h), d = im.data, rgb = s => { const n = parseInt(s.slice(1), 16) || 0; return [n >> 16, n >> 8 & 255, n & 255]; }, p = rgb(e.duoA), q = rgb(e.duoB);
  for (let i = 0; i < d.length; i += 4) { const t = d[i] / 255; for (let k = 0; k < 3; k++) d[i + k] = p[k] + (q[k] - p[k]) * t; }
  x.putImageData(im, 0, 0); duo.set(e.id, { key, cv }); if (duo.size > 12) duo.delete(duo.keys().next().value); return cv;
}
function drawIcon(ctx, e) {
  if (!e.d) return; const box = e.solid ? 256 : 24, sx = e.w / box, sy = e.h / box, c = e.color; ctx.scale(sx, sy); const p = new Path2D(e.d);
  if (e.solid) { ctx.fillStyle = c; ctx.fill(p); } else { ctx.strokeStyle = c; ctx.lineWidth = e.strokeW; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(p); }
}
function drawTable(ctx, e) {
  const rows = e.data.split('\n').filter(r => r.trim()).map(r => r.split(/\t|\|/).map(c => c.trim())), n = Math.max(1, ...rows.map(r => r.length)), cw = e.w / n, rh = e.h / Math.max(1, rows.length), pad = e.size * .55;
  rows.forEach((r, i) => { ctx.fillStyle = i ? i % 2 ? '#0000' : e.c2 : e.c1; ctx.fillRect(0, i * rh, e.w, rh); ctx.shadowColor = 'transparent';
    for (let j = 0; j < n; j++) { const t = { ...e, text: r[j] || '', w: Math.max(4, cw - pad * 2), weight: i ? e.weight : 700, upper: false, curve: 0, ls: 0 }; const L = measure(t); setFont(ctx, t);
      const lh = e.size * 1.2, top = i * rh + (rh - L.length * lh) / 2; ctx.save(); ctx.beginPath(); ctx.rect(j * cw, i * rh, cw, rh); ctx.clip(); ctx.fillStyle = i ? e.color : e.head; const rtl = isRTL(t.text); ctx.textAlign = rtl ? 'right' : 'left';
      L.forEach((l, k) => ctx.fillText(l.t, rtl ? (j + 1) * cw - pad : j * cw + pad, top + k * lh + e.size * .92)); ctx.restore(); } });
  ctx.strokeStyle = e.stroke; ctx.lineWidth = Math.max(1, e.size * .05); ctx.beginPath(); for (let i = 1; i < rows.length; i++) { ctx.moveTo(0, i * rh); ctx.lineTo(e.w, i * rh); } ctx.stroke();
}
function drawQR(ctx, e) {
  let m; try { m = qrMatrix(e.text || ' '); } catch { m = null; }
  if (e.c2 !== 'none') { ctx.fillStyle = e.c2; ctx.fillRect(0, 0, e.w, e.h); ctx.shadowColor = 'transparent'; } if (!m) return;
  const n = m.length + 8, u = e.w / n, v = e.h / n; ctx.fillStyle = e.c1; ctx.beginPath(); // four clear modules all round, which scanners need
  m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let k = x; while (r[k + 1]) k++; ctx.rect((x + 4) * u, (y + 4) * v, (k - x + 1) * u, v * 1.02); x = k; } }); ctx.fill();
}
function drawImage(ctx, e, env) {
  const A = assets.get(e.asset), plain = e.mask === 'rect' && !e.radius, path = shapePath(e.mask, e.w, e.h, e.radius);
  if (!A) { // empty frame: a quiet horizon so it reads as "put a picture here"
    ctx.save(); ctx.fillStyle = '#C7D8D2'; ctx.fill(path); ctx.shadowColor = 'transparent'; ctx.clip(path);
    ctx.fillStyle = '#A9BCB6'; ctx.fill(new Path2D(`M0 ${e.h * .72}Q${e.w * .3} ${e.h * .5} ${e.w * .55} ${e.h * .74}T${e.w} ${e.h * .62}V${e.h}H0Z`));
    ctx.beginPath(); ctx.arc(e.w * .7, e.h * .32, Math.min(e.w, e.h) * .1, 0, 7); ctx.fill(); ctx.restore(); return;
  }
  const c = cropOf(e, A), a = e.adj, f = [];
  if (a.brightness !== 100) f.push(`brightness(${a.brightness}%)`); if (a.contrast !== 100) f.push(`contrast(${a.contrast}%)`);
  if (a.saturate !== 100) f.push(`saturate(${a.saturate}%)`); if (a.grayscale) f.push(`grayscale(${a.grayscale}%)`);
  if (a.warmth > 0) f.push(`sepia(${a.warmth * .6}%)`); if (a.warmth < 0) f.push(`hue-rotate(${-a.warmth * .25}deg)`);
  if (a.hue) f.push(`hue-rotate(${a.hue}deg)`); if (a.blur) f.push(`blur(${a.blur * env.scale}px)`);
  if (!plain) { if (e.shadow) { ctx.fillStyle = '#fff'; ctx.fill(path); ctx.shadowColor = 'transparent'; } ctx.clip(path); }
  else if (a.blur) { ctx.beginPath(); ctx.rect(0, 0, e.w, e.h); ctx.clip(); }
  if (e.duoA && e.duoB) ctx.drawImage(duotone(e, A, c, f.join(' '), env.scale), 0, 0, e.w, e.h);
  else { if (f.length) ctx.filter = f.join(' '); ctx.drawImage(A.img, c.sx, c.sy, c.sw, c.sh, 0, 0, e.w, e.h); ctx.filter = 'none'; }
  if (a.vignette) { ctx.shadowColor = 'transparent'; const r = Math.hypot(e.w, e.h) / 2, g = ctx.createRadialGradient(e.w / 2, e.h / 2, r * .35, e.w / 2, e.h / 2, r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a.vignette / 100})`); ctx.fillStyle = g; ctx.fillRect(0, 0, e.w, e.h); }
}

function drawLine(ctx, e) {
  const y = e.h / 2, sw = Math.max(1, e.strokeW || 6), a = sw * 3.2, L = e.kind !== 'line', D = e.kind === 'double';
  ctx.strokeStyle = ctx.fillStyle = e.stroke; ctx.lineWidth = sw;
  if (e.dash === 'dash') ctx.setLineDash([sw * 3, sw * 2]); if (e.dash === 'dot') { ctx.setLineDash([.1, sw * 2]); ctx.lineCap = 'round'; }
  ctx.beginPath(); ctx.moveTo(D ? a * .8 : 0, y); ctx.lineTo(e.w - (L ? a * .8 : 0), y); ctx.stroke(); ctx.setLineDash([]);
  const head = (x, d) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - d * a, y - a * .6); ctx.lineTo(x - d * a, y + a * .6); ctx.closePath(); ctx.fill(); };
  if (L) head(e.w, 1); if (D) head(0, -1);
}

export function drawEl(ctx, e, env) {
  if (e.hidden) return;
  ctx.save();
  ctx.translate(e.x + e.w / 2, e.y + e.h / 2); ctx.rotate(e.rot * Math.PI / 180); ctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1); ctx.translate(-e.w / 2, -e.h / 2);
  ctx.globalAlpha = e.opacity; if (e.blend && e.blend !== 'source-over') ctx.globalCompositeOperation = e.blend;
  if (e.shadow) { ctx.shadowColor = e.shadow.color; ctx.shadowBlur = e.shadow.blur * env.scale; ctx.shadowOffsetX = e.shadow.x * env.scale; ctx.shadowOffsetY = e.shadow.y * env.scale; }
  if (e.type === 'text') drawText(ctx, e, env);
  else if (e.type === 'icon') drawIcon(ctx, e);
  else if (e.type === 'chart') drawChart(ctx, e, measureText);
  else if (e.type === 'table') drawTable(ctx, e);
  else if (e.type === 'qr') drawQR(ctx, e);
  else if (e.type === 'image') drawImage(ctx, e, env);
  else if (e.type === 'pattern') drawPattern(ctx, e);
  else if (e.type === 'path') {
    ctx.strokeStyle = e.stroke; ctx.lineWidth = e.strokeW; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
    const P = e.pts.map(p => [p[0] * e.w, p[1] * e.h]);
    if (P.length) { ctx.moveTo(...P[0]); for (let i = 1; i < P.length - 1; i++) ctx.quadraticCurveTo(...P[i], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); ctx.lineTo(P.at(-1)[0] + .01, P.at(-1)[1]); }
    ctx.stroke();
  } else if (isLine(e)) drawLine(ctx, e);
  else {
    const p = shapePath(e.kind, e.w, e.h, e.radius);
    if (e.fill !== 'none') { ctx.fillStyle = paint(ctx, e.fill, e.w, e.h); ctx.fill(p); if (e.strokeW) ctx.shadowColor = 'transparent'; }
    if (e.strokeW) { ctx.strokeStyle = e.stroke; ctx.lineWidth = e.strokeW; ctx.lineJoin = 'round'; if (e.dash === 'dash') ctx.setLineDash([e.strokeW * 3, e.strokeW * 2]); if (e.dash === 'dot') { ctx.setLineDash([.1, e.strokeW * 2]); ctx.lineCap = 'round'; } ctx.stroke(p); }
  }
  ctx.restore();
}
// Draws a page in page units; the caller has already scaled ctx by env.scale.
export function drawPage(ctx, doc, pg, env) {
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip();
  if (!env.transparent) { ctx.fillStyle = paint(ctx, pg.bg, doc.w, doc.h); ctx.fillRect(0, 0, doc.w, doc.h); }
  for (const e of pg.els) if (e.id !== env.skip) drawEl(ctx, e, env);
  ctx.restore();
}
export function pageCanvas(doc, pg, scale, transparent = false) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(doc.w * scale)); c.height = Math.max(1, Math.round(doc.h * scale));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(c.width / doc.w, c.height / doc.h); drawPage(x, doc, pg, { scale, transparent }); return c;
}

const rotate = (x, y, d) => { const a = d * Math.PI / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
export { rotate };
export const corners = e => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [x, y] = rotate(a * e.w / 2, b * e.h / 2, e.rot); return [e.x + e.w / 2 + x, e.y + e.h / 2 + y]; });
export function bounds(list) {
  const P = list.flatMap(corners), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, rot: 0 };
}
export function hits(e, px, py, pad) {
  let [x, y] = rotate(px - e.x - e.w / 2, py - e.y - e.h / 2, -e.rot); if (e.flipX) x = -x; if (e.flipY) y = -y; x += e.w / 2; y += e.h / 2;
  const thin = isLine(e) || e.type === 'path' ? pad : 0;
  if (x < -thin || y < -thin || x > e.w + thin || y > e.h + thin) return false;
  const kind = e.type === 'shape' && !isLine(e) ? e.kind : e.type === 'image' ? e.mask : null;
  return kind && kind !== 'rect' ? scratch.isPointInPath(shapePath(kind, e.w, e.h, e.radius), x, y) : true;
}
export function scaleEl(e, k) {
  e.w *= k; e.h *= k;
  for (const p of e.type === 'icon' ? [] : ['size', 'strokeW', 'radius']) if (e[p]) e[p] *= k;
  if (e.shadow) e.shadow = { ...e.shadow, blur: e.shadow.blur * k, x: e.shadow.x * k, y: e.shadow.y * k };
  if (e.type === 'text') fitText(e);
}
