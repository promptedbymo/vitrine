// Page and item animation: one function draws any moment in time, used by the preview, presenting and video export.
import { drawEl, paint, bounds } from './render.js';
const out = t => 1 - Math.pow(1 - t, 4), clamp = t => Math.min(1, Math.max(0, t));
const back = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
export const IN = .7; // seconds an entrance takes
export const kindOf = (e, pg) => e.anim || pg.anim || 'none';
export function startOf(e, i, pg) { if (e.delay >= 0) return e.delay; const n = pg.els.filter(x => !x.hidden).length; return Math.min(i * .14, i * Math.max(.02, (pg.dur * .5) / Math.max(1, n))); }
function drawAt(ctx, e, kind, p, env, doc) {
  if (kind === 'none' || p >= 1) return drawEl(ctx, e, env); if (p <= 0) return;
  const q = out(p), S = Math.min(doc.w, doc.h), c = { ...e, opacity: e.opacity * clamp(p * 1.6) };
  ctx.save();
  if (kind === 'rise') ctx.translate(0, (1 - q) * S * .09); if (kind === 'drop') ctx.translate(0, (q - 1) * S * .09); if (kind === 'left') ctx.translate((q - 1) * S * .14, 0);
  if (kind === 'pop' || kind === 'turn') { const k = kind === 'pop' ? .6 + .4 * back(p) : .85 + .15 * q; ctx.translate(e.x + e.w / 2, e.y + e.h / 2); ctx.scale(k, k); if (kind === 'turn') ctx.rotate((q - 1) * .5); ctx.translate(-e.x - e.w / 2, -e.y - e.h / 2); }
  if (kind === 'wipe') { const b = bounds([e]), m = (e.shadow?.blur || 0) + (e.size || 0) * .3; c.opacity = e.opacity; ctx.beginPath(); ctx.rect(b.x - m, b.y - m, (b.w + m * 2) * q, b.h + m * 2); ctx.clip(); }
  if (kind === 'blurin') ctx.filter = `blur(${((1 - q) * S * .025 * env.scale).toFixed(1)}px)`;
  drawEl(ctx, c, env); ctx.restore();
}
export function drawMoment(ctx, doc, i, t, scale) {
  const pg = doc.pages[i], prev = doc.pages[i - 1], T = .6, env = { scale }, body = (pp, tt) => { ctx.fillStyle = paint(ctx, pp.bg, doc.w, doc.h); ctx.fillRect(0, 0, doc.w, doc.h); pp.els.forEach((e, k) => { if (!e.hidden) drawAt(ctx, e, kindOf(e, pp), (tt - startOf(e, k, pp)) / IN, env, doc); }); };
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip();
  if (prev && pg.trans !== 'cut' && t < T) { const q = out(t / T); body(prev, 1e9);
    if (pg.trans === 'slide') { ctx.translate(doc.w * (1 - q), 0); body(pg, t); } else if (pg.trans === 'wipe') { ctx.beginPath(); ctx.rect(0, 0, doc.w * q, doc.h); ctx.clip(); body(pg, t); }
    else { const c = layer(ctx.canvas.width, ctx.canvas.height), x = c.getContext('2d'); x.setTransform(ctx.getTransform()); x.fillStyle = paint(x, pg.bg, doc.w, doc.h); x.fillRect(0, 0, doc.w, doc.h); pg.els.forEach((e, k) => { if (!e.hidden) drawAt(x, e, kindOf(e, pg), (t - startOf(e, k, pg)) / IN, env, doc); }); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = q; ctx.drawImage(c, 0, 0); }
  } else body(pg, t);
  ctx.restore();
}
let lay; const layer = (w, h) => { lay ??= document.createElement('canvas'); lay.width = w; lay.height = h; return lay; };
export const length = doc => doc.pages.reduce((s, p) => s + p.dur, 0);
export function where(doc, t) { for (let i = 0; i < doc.pages.length; i++) { if (t < doc.pages[i].dur) return [i, t]; t -= doc.pages[i].dur; } return [doc.pages.length - 1, doc.pages.at(-1).dur]; }

// Plays the design in real time on a hidden canvas and records it.
export const videoType = () => ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
export function record(doc, side, progress, stop) {
  return new Promise((ok, no) => {
    const type = videoType(); if (!type) return no(new Error('This browser cannot record video. Try the latest Chrome or Edge.'));
    const k = Math.min(1.5, side / Math.max(doc.w, doc.h)), c = document.createElement('canvas'), even = v => Math.max(2, Math.round(v / 2) * 2); c.width = even(doc.w * k); c.height = even(doc.h * k);
    const x = c.getContext('2d', { alpha: false }), total = length(doc), paintAt = t => { const [i, s] = where(doc, t); x.setTransform(c.width / doc.w, 0, 0, c.height / doc.h, 0, 0); x.imageSmoothingQuality = 'high'; drawMoment(x, doc, i, s, k); };
    paintAt(0); const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: Math.max(6e6, c.width * c.height * 6) }), parts = []; let t0, timer;
    rec.ondataavailable = e => e.data.size && parts.push(e.data); rec.onerror = e => { clearInterval(timer); no(e.error || new Error('Recording stopped unexpectedly.')); };
    rec.onstop = () => { clearInterval(timer); stop.aborted ? no(new DOMException('Cancelled', 'AbortError')) : ok(new Blob(parts, { type: type.split(';')[0] })); };
    rec.onstart = () => { t0 = performance.now(); timer = setInterval(() => { const t = (performance.now() - t0) / 1000; if (stop.aborted || t >= total) { clearInterval(timer); paintAt(total); setTimeout(() => rec.state !== 'inactive' && rec.stop(), 60); return; } paintAt(t); progress(t / total); }, 1000 / 30); };
    rec.start(500);
  });
}
