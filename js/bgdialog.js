// The "Cut out" window: automatic background removal plus wand, erase and restore touch-ups.
import { borderColours, clearMatching, smooth, compose } from './cutout.js';
import { subjectMask } from './ai.js';
import { assets } from './render.js';
import { addAsset } from './store.js';
import { h, dialog, slider, guard, toast } from './ui.js';
// The part of a canvas that has anything on it, as [x, y, w, h].
function used(c) { const { data: d, width: w, height: H } = c.getContext('2d').getImageData(0, 0, c.width, c.height); let a = w, b = H, r = -1, t = -1; for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < a) a = x; if (x > r) r = x; if (y < b) b = y; t = y; } return r < 0 ? null : [a, b, r - a + 1, t - b + 1]; }
export function openCutout(assetId, name, onDone, trim = false) {
  const A = assets.get(assetId), k = Math.min(1, 1800 / Math.max(A.w, A.h)), w = Math.round(A.w * k), H = Math.round(A.h * k);
  const src = h('canvas'); src.width = w; src.height = H; const sx = src.getContext('2d', { willReadFrequently: true }); sx.drawImage(A.img, 0, 0, w, H);
  const img = sx.getImageData(0, 0, w, H), colours = borderColours(img.data, w, H), ops = []; let mask, tool = 'wand', brush = 40, live = null;
  let ai = null; const o = { how: 'ai', tol: 26, soft: 1, everywhere: false }, out = h('canvas.cut', { 'aria-label': 'Cutout preview' }); out.width = w; out.height = H; const ox = out.getContext('2d');
  const dab = (m, op) => { const r = op.r, r2 = r * r; const pts = op.pts; for (let n = 0; n < pts.length; n++) { const [ax, ay] = pts[Math.max(0, n - 1)], [bx, by] = pts[n], L = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (r / 3))); for (let t = n ? 1 : L; t <= L; t++) { const cx = ax + (bx - ax) * t / L, cy = ay + (by - ay) * t / L; for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d <= r2) m[y * w + x] = op.t === 'erase' ? 0 : 255; } } } };
  const apply = (m, op) => { if (op.t === 'wand') { const i = Math.round(op.p[1]) * w + Math.round(op.p[0]), j = i * 4; clearMatching(img, m, [[img.data[j], img.data[j + 1], img.data[j + 2]]], o.tol, { seeds: [i] }); } else dab(m, op); };
  const show = () => ox.putImageData(compose(img, mask, colours), 0, 0);
  const compute = () => { mask = new Uint8ClampedArray(w * H).fill(255); if (o.how === 'ai' && ai) mask.set(ai); if (o.how === 'colour') clearMatching(img, mask, colours, o.tol, o); ops.forEach(q => apply(mask, q)); if (o.soft) smooth(mask, w, H, o.soft); show(); undoB.disabled = !ops.length; };
  let tm; const later = () => { clearTimeout(tm); tm = setTimeout(compute, 60); };
  const at = e => { const r = out.getBoundingClientRect(); return [Math.min(w - 1, Math.max(0, (e.clientX - r.left) / r.width * w)), Math.min(H - 1, Math.max(0, (e.clientY - r.top) / r.height * H))]; };
  out.onpointerdown = e => { out.setPointerCapture(e.pointerId); if (tool === 'wand') { ops.push({ t: 'wand', p: at(e) }); compute(); return; } live = { t: tool, r: Math.max(1, brush / 2 * w / out.getBoundingClientRect().width), pts: [at(e)] }; dab(mask, live); show(); };
  out.onpointermove = e => { if (!live) return; live.pts.push(at(e)); dab(mask, { ...live, pts: live.pts.slice(-2) }); show(); };
  out.onpointerup = out.onpointercancel = () => { if (live) { ops.push(live); live = null; compute(); } };
  const undoB = h('button.btn', { type: 'button', onclick: () => { ops.pop(); compute(); } }, 'Undo touch-up'), tools = h('div.seg');
  const drawTools = () => { tools.replaceChildren(...[['wand', 'Wand'], ['erase', 'Erase'], ['restore', 'Restore']].map(([t, n]) => h('button', { type: 'button', 'aria-pressed': String(t === tool), onclick: () => { tool = t; drawTools(); } }, n))); hint.textContent = { wand: 'Click any leftover area to clear that colour.', erase: 'Paint over anything you want gone.', restore: 'Paint to bring the picture back.' }[tool]; };
  const hint = h('p.hint'); const how = h('div.seg'), extra = h('div.stack'), busy = h('div.cutbusy', { role: 'status' }, h('i'), 'Finding the subject…');
  const gate = () => { save.disabled = o.how === 'ai' && !ai; }; // nothing to use until the subject is found
  const find = async () => { if (ai) return; busy.hidden = false; gate(); try { ai = await subjectMask(src, img); } catch (e) { o.how = 'colour'; drawHow(); toast(e.message); } finally { busy.hidden = true; gate(); } if (d.isConnected) compute(); };
  const drawHow = () => { gate(); how.replaceChildren(...[['ai', 'Subject'], ['colour', 'By colour'], ['none', 'By hand']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(o.how === k), onclick: () => { o.how = k; drawHow(); compute(); if (k === 'ai') guard(find)(); } }, n)));
    extra.replaceChildren(h('p.hint', { ai: 'Finds the main subject for you. Runs on this device, so your picture is never uploaded.', colour: 'Clears a plain backdrop, starting from the edges. Best for logos and studio shots.', none: 'Starts with the whole picture. Use the tools below.' }[o.how]), ...(o.how === 'colour' ? [slider('Strength', o.tol, 4, 90, v => { o.tol = v; later(); }, () => {}), check('Also clear matching areas inside', 'everywhere')] : [])); };
  const check = (t, key) => h('label.check', h('input', { type: 'checkbox', checked: o[key], onchange: e => { o[key] = e.target.checked; compute(); } }), t);
  const save = h('button.btn.primary', { type: 'button', onclick: guard(async () => { save.disabled = true; const box = used(out); if (!box) throw new Error('Nothing is left in the picture. Restore part of it first.');
    let c = out; if (trim) { c = document.createElement('canvas'); c.width = box[2]; c.height = box[3]; c.getContext('2d').drawImage(out, -box[0], -box[1]); }
    const a = await addAsset(c.toDataURL('image/png'), name.replace(/ cutout$/, '') + ' cutout'); onDone(a.id, trim && [box[0] / out.width, box[1] / out.height, box[2] / out.width, box[3] / out.height]); d.close(); }) }, 'Use cutout');
  const d = dialog('Remove background', h('div.cutwrap', h('div.cutstage', out, busy), h('div.cutside', how, extra, slider('Soft edge', o.soft, 0, 4, v => { o.soft = v; later(); }, () => {}), h('h3', 'Touch up'), tools, hint, slider('Brush', brush, 6, 160, v => { brush = v; }, () => {}), h('div.row.end', undoB, save))), 'wide'); drawTools(); drawHow(); compute(); guard(find)();
}
