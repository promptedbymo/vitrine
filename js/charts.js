// Charts drawn from lines of "Label, value".
import { fontOf } from './render.js';
export function readData(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)[,\t:]\s*([^,\t:]*?(-?[\d.,\s]*\d)[^\d]*)$/) || l.match(/^(.*?)\s+((-?[\d.]+)\S*)$/); return m ? { label: m[1].trim(), raw: m[2].trim(), v: parseFloat(m[3].replace(/[\s,]/g, '')) || 0 } : { label: l, raw: '0', v: 0 }; });
}
const mix = (a, b, t) => { const p = s => { const n = parseInt(String(s).slice(1), 16) || 0; return [n >> 16, n >> 8 & 255, n & 255]; }, x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
export function drawChart(ctx, e, measure) {
  const D = readData(e.data), { w, h, size } = e, top = Math.max(1e-9, ...D.map(d => d.v)), low = Math.min(0, ...D.map(d => d.v)), span = top - low, gap = size * .45; if (!D.length) return;
  const text = (t, x, y, align = 'center', weight = e.weight, color = e.color) => { ctx.font = fontOf({ ...e, weight }); ctx.letterSpacing = '0px'; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(t, x, y); };
  const clip = (t, max) => { if (measure(e, t) <= max) return t; while (t.length > 1 && measure(e, t + '…') > max) t = t.slice(0, -1); return t + '…'; };
  if (e.kind === 'bar') {
    const lw = Math.min(w * .4, Math.max(...D.map(d => measure(e, d.label))) + gap), vw = e.labels ? Math.max(...D.map(d => measure(e, d.raw, size, 700))) + gap : 0, rh = h / D.length, bh = rh * .62;
    D.forEach((d, i) => { const y = i * rh + rh / 2, L = Math.max(2, (w - lw - vw) * Math.max(0, d.v) / top); text(clip(d.label, lw - gap), 0, y, 'left'); ctx.fillStyle = d.v === top ? e.c2 : e.c1; ctx.beginPath(); ctx.roundRect(lw, y - bh / 2, L, bh, Math.min(bh * .18, L / 2)); ctx.fill(); if (e.labels) text(d.raw, lw + L + gap * .7, y, 'left', 700); }); return;
  }
  if (e.kind === 'donut') {
    const legend = e.labels ? Math.min(w * .48, Math.max(...D.map(d => measure(e, `${d.label}  ${d.raw}`))) + size * 1.9) : 0, r = Math.min((w - legend) / 2, h / 2), sum = D.reduce((s, d) => s + Math.max(0, d.v), 0) || 1; let a = -Math.PI / 2;
    D.forEach((d, i) => { const b = a + Math.max(0, d.v) / sum * Math.PI * 2, c = mix(e.c1, e.c2, D.length > 1 ? i / (D.length - 1) : 0); ctx.beginPath(); ctx.arc(r, h / 2, r, a, b); ctx.arc(r, h / 2, r * .58, b, a, true); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); a = b;
      if (legend) { const y = h / 2 + (i - (D.length - 1) / 2) * size * 1.6, x = r * 2 + size; ctx.beginPath(); ctx.arc(x, y, size * .32, 0, 7); ctx.fill(); text(clip(`${d.label}  ${d.raw}`, legend - size * 1.8), x + size * .7, y, 'left'); } }); return;
  }
  if (e.kind === 'progress') {
    const rh = h / D.length; D.forEach((d, i) => { const bh = Math.min(rh * .34, size * .9), y = i * rh + rh * .68, t = Math.min(1, Math.max(0, d.v / 100)); if (e.labels) { text(d.label, 0, i * rh + rh * .3, 'left'); text(d.raw, w, i * rh + rh * .3, 'right', 700); }
      ctx.globalAlpha *= .22; ctx.fillStyle = e.c1; ctx.beginPath(); ctx.roundRect(0, y - bh / 2, w, bh, bh / 2); ctx.fill(); ctx.globalAlpha /= .22; ctx.fillStyle = e.c1; ctx.beginPath(); ctx.roundRect(0, y - bh / 2, Math.max(bh, w * t), bh, bh / 2); ctx.fill(); }); return;
  }
  const foot = size * 1.7, head = e.labels ? size * 1.6 : size * .3, H = h - foot - head, y0 = head + H * top / span, step = w / D.length, Y = v => head + H * (top - v) / span;
  D.forEach((d, i) => text(clip(d.label, step - gap * .5), step * (i + .5), h - size * .7));
  if (e.kind === 'column') D.forEach((d, i) => { const bw = step * .66, y = Math.min(Y(d.v), y0), L = Math.max(2, Math.abs(Y(d.v) - y0)); ctx.fillStyle = d.v === top ? e.c2 : e.c1; ctx.beginPath(); ctx.roundRect(step * i + (step - bw) / 2, y, bw, L, d.v < 0 ? 0 : [Math.min(bw * .12, L), Math.min(bw * .12, L), 0, 0]); ctx.fill(); if (e.labels) text(d.raw, step * (i + .5), y - size * .75, 'center', 700); });
  else {
    const P = D.map((d, i) => [step * (i + .5), Y(d.v)]), trace = () => { ctx.beginPath(); P.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p)); }, lw = Math.max(2, size * .18);
    if (e.kind === 'area') { trace(); ctx.lineTo(P.at(-1)[0], y0); ctx.lineTo(P[0][0], y0); ctx.closePath(); ctx.globalAlpha *= .25; ctx.fillStyle = e.c1; ctx.fill(); ctx.globalAlpha /= .25; }
    trace(); ctx.strokeStyle = e.c1; ctx.lineWidth = lw; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke();
    P.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(x, y, lw * 1.5, 0, 7); ctx.fillStyle = D[i].v === top ? e.c2 : e.c1; ctx.fill(); if (e.labels) text(D[i].raw, x, y - size, 'center', 700); });
  }
}
