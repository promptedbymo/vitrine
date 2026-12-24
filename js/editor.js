// The stage: drawing, selecting, moving, resizing, rotating, text editing, freehand and reframing.
import { S, on, emit, page, els, selected, select, commit, undo, redo, uid, make, cleanEl, clone } from './state.js';
import { ensureFonts } from './fonts.js';
import { drawPage, drawEl, corners, bounds, hits, rotate, scaleEl, fitText, isLine, fontOf, isRTL, assets, cropOf, forgetText } from './render.js';
import { importFile, hydrate } from './store.js';
import { drawMoment } from './anim.js';
import { h, toast, guard } from './ui.js';

let stage, cv, ctx, dpr = 1, W = 0, H = 0, guides = [], marquee = null, act = null, hover = null, space = false, stroke = null, pending = false, under = null, insets = () => [40, 40, 40, 40];
const ACC = '#0A7F68', HALO = 'rgba(255,255,255,.85)', touches = new Map(); let pinch = null;
export const setInsets = f => { insets = f; };
export function redraw() { if (pending) return; pending = true; let done = false; const go = () => { if (!done) { done = true; pending = false; paintStage(); } }; requestAnimationFrame(go); setTimeout(go, 60); }
on('draw', redraw); on('doc', () => { under = null; redraw(); fonts(); }); on('sel', redraw);
// Fonts load on first use. Once a new one arrives, text boxes using it are measured again.
export async function fonts() { const D = S.doc; if (D && await ensureFonts(D.pages.flatMap(p => p.els)) && S.doc) { forgetText(); S.doc.pages.forEach(p => p.els.forEach(e => e.type === 'text' && fitText(e))); redraw(); emit('fonts'); } }

export function mountStage(el) {
  stage = el; cv = h('canvas', { tabIndex: 0, 'aria-label': 'Design canvas. Select an item, then use arrow keys to move it.' }); ctx = cv.getContext('2d'); stage.append(cv);
  let first = true; under = null; new ResizeObserver(() => { const r = stage.getBoundingClientRect(); if (!r.width) return; dpr = devicePixelRatio || 1; W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; if (first || S.view.auto) { first = false; fit(); } paintStage(); }).observe(stage);
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', dbl); cv.addEventListener('wheel', wheel, { passive: false });
  stage.addEventListener('dragover', e => { e.preventDefault(); }); stage.addEventListener('drop', guard(async e => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (f.length) await addFiles(f, toPage(e)); }));
}
// Fits the page into the space the floating panels leave free.
export function fit() { if (!S.doc || !W) return; const [t, r, b, l] = insets(), w = Math.max(80, W - l - r), hh = Math.max(80, H - t - b), z = Math.min(w / S.doc.w, hh / S.doc.h); S.view = { z, x: l + (w - S.doc.w * z) / 2, y: t + (hh - S.doc.h * z) / 2, auto: true }; emit('view'); placeEditor(); redraw(); }
export const refit = () => { if (S.view.auto) fit(); };
export function zoomTo(z, cx = W / 2, cy = H / 2) { const v = S.view; z = Math.min(8, Math.max(.03, z)); S.view = { z, x: cx - (cx - v.x) * z / v.z, y: cy - (cy - v.y) * z / v.z }; emit('view'); placeEditor(); redraw(); }
export const toPage = e => { const r = cv.getBoundingClientRect(), v = S.view; return [(e.clientX - r.left - v.x) / v.z, (e.clientY - r.top - v.y) / v.z]; };
const scr = ([x, y]) => [x * S.view.z + S.view.x, y * S.view.z + S.view.y];
const free = () => selected().filter(e => !e.locked && !e.hidden);

function selBox() { const s = selected(); return s.length ? s.length === 1 ? s[0] : bounds(s) : null; }
function handles() {
  const s = free(); if (!s.length || s.length !== selected().length || S.editing) return [];
  const b = selBox(), one = s.length === 1, out = [];
  const at = (hx, hy, off = 0) => { const [x, y] = rotate(hx * b.w / 2, hy * b.h / 2 + off / S.view.z, b.rot); return scr([b.x + b.w / 2 + x, b.y + b.h / 2 + y]); };
  const line = one && isLine(s[0]), txt = one && s[0].type === 'text';
  if (!line) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push({ hx: x, hy: y, p: at(x, y) });
  if (one && !['icon', 'qr'].includes(s[0].type)) { for (const x of [-1, 1]) out.push({ hx: x, hy: 0, p: at(x, 0) }); if (!line && !txt) for (const y of [-1, 1]) out.push({ hx: 0, hy: y, p: at(0, y) }); }
  out.push({ rot: true, p: at(0, 1, 30), base: at(0, 1) }); return out;
}

// While something is dragged, everything beneath it is painted once and reused, so big designs stay smooth.
function paintPage(d, v) {
  const env = { scale: v.z * dpr, skip: S.editing }, L = els(), first = act && ['move', 'resize', 'rotate'].includes(act.kind) ? L.findIndex(e => S.sel.has(e.id)) : -1;
  if (first < 3) { under = null; return drawPage(ctx, d, page(), env); }
  const key = [v.x, v.y, v.z, W, H, dpr, first, S.page, L.length].join();
  if (under?.key !== key) { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.setTransform(v.z * dpr, 0, 0, v.z * dpr, v.x * dpr, v.y * dpr); x.imageSmoothingQuality = 'high'; drawPage(x, d, { bg: page().bg, els: L.slice(0, first) }, env); under = { key, c }; }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(under.c, 0, 0); ctx.restore(); drawPage(ctx, d, { els: L.slice(first) }, { ...env, transparent: true });
}
function overlays(d, v) {
  if (!S.grid && !S.margins) return; ctx.save(); ctx.lineWidth = 1;
  if (S.grid) { const n = 12, u = Math.min(d.w, d.h) / n; ctx.strokeStyle = 'rgba(10,127,104,.28)'; ctx.beginPath(); for (let x = d.w / 2 % u; x < d.w; x += u) { const [a] = scr([x, 0]); ctx.moveTo(a, v.y); ctx.lineTo(a, v.y + d.h * v.z); } for (let y = d.h / 2 % u; y < d.h; y += u) { const [, b] = scr([0, y]); ctx.moveTo(v.x, b); ctx.lineTo(v.x + d.w * v.z, b); } ctx.stroke(); }
  if (S.margins) { const m = Math.min(d.w, d.h) * .05 * v.z; ctx.strokeStyle = '#E4572E'; ctx.setLineDash([6, 4]); ctx.strokeRect(v.x + m, v.y + m, d.w * v.z - m * 2, d.h * v.z - m * 2); }
  ctx.restore();
}
function paintStage() {
  if (!S.doc || !W || !stage?.isConnected) return; const v = S.view, d = S.doc;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.shadowColor = 'rgba(8,30,24,.28)'; ctx.shadowBlur = 38 * dpr; ctx.shadowOffsetY = 12 * dpr; ctx.fillStyle = '#fff'; ctx.fillRect(v.x, v.y, d.w * v.z, d.h * v.z); ctx.restore();
  ctx.save(); ctx.translate(v.x, v.y); ctx.scale(v.z, v.z); ctx.imageSmoothingQuality = 'high';
  if (playing != null) drawMoment(ctx, { ...d, pages: [d.pages[S.page]] }, 0, playing, v.z * dpr); else paintPage(d, v); if (stroke) drawEl(ctx, stroke, { scale: v.z * dpr }); ctx.restore(); overlays(d, v); emit('painted', act);
  const outline = (e, c, w) => { ctx.beginPath(); corners(e).map(scr).forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p)); ctx.closePath(); ctx.strokeStyle = HALO; ctx.lineWidth = w + 2; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  if (S.reframe) { const e = els().find(x => x.id === S.reframe), A = e && assets.get(e.asset); if (A) { const c = cropOf(e, A), [ox, oy] = [-c.sx * c.s, -c.sy * c.s];
    ctx.save(); ctx.translate(v.x, v.y); ctx.scale(v.z, v.z); ctx.translate(e.x + e.w / 2, e.y + e.h / 2); ctx.rotate(e.rot * Math.PI / 180); ctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1); ctx.translate(-e.w / 2, -e.h / 2);
    const hole = new Path2D(); hole.rect(ox, oy, A.w * c.s, A.h * c.s); hole.rect(0, 0, e.w, e.h); ctx.clip(hole, 'evenodd'); ctx.globalAlpha = .35; ctx.drawImage(A.img, ox, oy, A.w * c.s, A.h * c.s); ctx.restore(); outline(e, '#F2B632', 3); } return; }
  if (hover && !act && !S.sel.has(hover.id)) outline(hover, ACC, 1);
  const s = selected(); if (s.length > 1) s.forEach(e => outline(e, 'rgba(10,127,104,.6)', 1)); const b = selBox(); if (b && !S.editing) outline(b, ACC, 1.5);
  if (act?.kind !== 'move') for (const k of handles()) {
    const [x, y] = k.p; ctx.fillStyle = '#fff'; ctx.strokeStyle = ACC; ctx.lineWidth = 1.5; ctx.beginPath();
    if (k.rot) { ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 4, -2.4, 2.2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 5.4, y - 3.2); ctx.lineTo(x - 1.4, y - 3.6); ctx.lineTo(x - 3.6, y + .4); ctx.closePath(); ctx.fillStyle = ACC; ctx.fill();
    } else { ctx.save(); ctx.translate(x, y); ctx.rotate((b.rot || 0) * Math.PI / 180); if (k.hx && k.hy) ctx.arc(0, 0, 5.5, 0, 7); else k.hx ? ctx.roundRect(-3, -9, 6, 18, 3) : ctx.roundRect(-9, -3, 18, 6, 3); ctx.fill(); ctx.stroke(); ctx.restore(); }
  }
  ctx.strokeStyle = '#E4572E'; ctx.lineWidth = 1; for (const [ax, p] of guides) { ctx.beginPath(); if (ax === 'x') { const [x] = scr([p, 0]); ctx.moveTo(x, 0); ctx.lineTo(x, H); } else { const [, y] = scr([0, p]); ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); }
  if (marquee) { const [x, y] = scr([marquee.x, marquee.y]); ctx.fillStyle = 'rgba(10,127,104,.12)'; ctx.strokeStyle = ACC; ctx.fillRect(x, y, marquee.w * v.z, marquee.h * v.z); ctx.strokeRect(x, y, marquee.w * v.z, marquee.h * v.z); }
  if (act?.label) { ctx.font = '600 12px "Hanken Grotesk"'; ctx.textAlign = 'left'; const t = act.label, w = ctx.measureText(t).width + 16, [x, y] = act.at; ctx.fillStyle = '#10201D'; ctx.beginPath(); ctx.roundRect(x + 14, y + 14, w, 24, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(t, x + 22, y + 30); }
}

const topHit = (p, locked = false) => [...els()].reverse().find(e => !e.hidden && (locked || !e.locked) && hits(e, ...p, 8 / S.view.z));
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const overHandle = p => handles().findLast(k => Math.hypot(k.p[0] - p[0], k.p[1] - p[1]) < (coarse ? 24 : k.rot ? 14 : 11));

let coarse = false, playing = null;
const spread = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
function down(e) {
  coarse = e.pointerType === 'touch'; if (coarse) { touches.set(e.pointerId, local(e)); if (touches.size === 2) { if (act?.moved) commit(); act = stroke = marquee = null; guides = []; pinch = { ...spread(), v: { ...S.view } }; return; } if (touches.size > 2) return; }
  if (S.editing) endText(); cv.focus({ preventScroll: true }); emit('stagedown'); cv.setPointerCapture(e.pointerId); const p = toPage(e), sp = local(e);
  if (e.button === 1 || space) { act = { kind: 'pan', sp, v: { ...S.view } }; return; }
  if (e.button) return;
  if (S.mode === 'draw') { stroke = make.path({ x: 0, y: 0, w: 1, h: 1, stroke: S.pen.color, strokeW: S.pen.width, opacity: S.pen.alpha, pts: [p] }); act = { kind: 'draw' }; return; }
  if (S.reframe) { const el = els().find(x => x.id === S.reframe); if (el && hits(el, ...p, 0)) { act = { kind: 'reframe', p, el, px: el.px, py: el.py }; return; } S.reframe = null; commit(); emit('sel'); }
  const k = overHandle(sp); if (k) { const b = { ...selBox() }; act = { kind: k.rot ? 'rotate' : 'resize', k, b, p, at: sp, start: free().map(x => structuredClone(x)) }; return; }
  const el = topHit(p);
  if (el) {
    if (e.shiftKey) { if (S.sel.has(el.id)) { const gone = new Set([el.id, ...els().filter(x => el.group && x.group === el.group).map(x => x.id)]); select([...S.sel].filter(i => !gone.has(i))); } else select([el.id], true); }
    else if (!S.sel.has(el.id)) select([el.id]);
    act = { kind: 'move', p, sp, start: free().map(x => ({ id: x.id, x: x.x, y: x.y })), b: free().length ? bounds(free()) : null, alt: e.altKey, targets: snapTargets() };
  } else { if (!e.shiftKey) select([]); act = coarse ? { kind: 'pan', sp, v: { ...S.view } } : { kind: 'marquee', p, prev: [...S.sel] }; }
}
function snapTargets() { const t = { x: [0, S.doc.w / 2, S.doc.w], y: [0, S.doc.h / 2, S.doc.h] }; for (const e of els()) if (!S.sel.has(e.id) && !e.hidden) { const b = bounds([e]); t.x.push(b.x, b.x + b.w / 2, b.x + b.w); t.y.push(b.y, b.y + b.h / 2, b.y + b.h); } return t; }
function snap(t, a, size, d) { const tol = 6 / S.view.z; let best = null; for (const o of [0, size / 2, size]) for (const v of t) { const g = v - (a + d + o); if (Math.abs(g) < tol && (!best || Math.abs(g) < Math.abs(best.g))) best = { g, v }; } return best; }

function move(e) {
  if (touches.has(e.pointerId)) { touches.set(e.pointerId, local(e)); if (pinch) { if (touches.size < 2) return; const q = spread(), z = Math.min(8, Math.max(.03, pinch.v.z * q.d / pinch.d)), k = z / pinch.v.z; S.view = { z, x: q.c[0] - (pinch.c[0] - pinch.v.x) * k, y: q.c[1] - (pinch.c[1] - pinch.v.y) * k }; emit('view'); redraw(); return; } }
  const p = toPage(e), sp = local(e);
  if (!act) { const k = S.mode === 'select' && !S.reframe && overHandle(sp), h0 = hover; hover = S.mode === 'select' && !S.reframe && !k ? topHit(p) : null;
    cv.style.cursor = space ? 'grab' : S.mode === 'draw' ? 'crosshair' : S.reframe ? 'move' : k ? k.rot ? 'grab' : ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round((Math.atan2(k.hy, k.hx) * 180 / Math.PI + (selBox().rot || 0)) / 45) % 4) + 4) % 4] : hover ? 'move' : 'default'; if (h0 !== hover) redraw(); return; }
  const by = id => els().find(x => x.id === id); act.at = sp;
  if (act.kind === 'pan') { S.view = { ...act.v, auto: false, x: act.v.x + sp[0] - act.sp[0], y: act.v.y + sp[1] - act.sp[1] }; emit('view'); }
  else if (act.kind === 'draw') { for (const c of e.getCoalescedEvents?.() || [e]) { const q = toPage(c), l = stroke.pts.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 2 / S.view.z) stroke.pts.push(q); } }
  else if (act.kind === 'reframe') { const A = assets.get(act.el.asset), c = cropOf(act.el, A), el = act.el; let [dx, dy] = rotate(p[0] - act.p[0], p[1] - act.p[1], -el.rot); if (el.flipX) dx = -dx; if (el.flipY) dy = -dy; const cl = v => Math.min(1, Math.max(0, v)); if (A.w - c.sw > 1) el.px = cl(act.px - dx / c.s / (A.w - c.sw)); if (A.h - c.sh > 1) el.py = cl(act.py - dy / c.s / (A.h - c.sh)); }
  else if (act.kind === 'marquee') { const [x, y] = act.p; marquee = { x: Math.min(x, p[0]), y: Math.min(y, p[1]), w: Math.abs(p[0] - x), h: Math.abs(p[1] - y) }; const m = marquee; select([...act.prev, ...els().filter(q => { if (q.locked || q.hidden) return false; const b = bounds([q]); return b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y && !(b.x < m.x && b.y < m.y && b.x + b.w > m.x + m.w && b.y + b.h > m.y + m.h); }).map(q => q.id)]); }
  else if (act.kind === 'move' && act.b) {
    if (!act.moved && Math.hypot(sp[0] - act.sp[0], sp[1] - act.sp[1]) < 4) return;
    if (!act.moved && act.alt) { const map = {}; const copies = free().map(x => ({ ...structuredClone(x), id: uid(), group: x.group && (map[x.group] ??= uid()) })); els().push(...copies); act.start = copies.map(x => ({ id: x.id, x: x.x, y: x.y })); select(copies.map(x => x.id)); }
    act.moved = true; let dx = p[0] - act.p[0], dy = p[1] - act.p[1]; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; guides = [];
    if (!e.ctrlKey && S.snap) { const a = snap(act.targets.x, act.b.x, act.b.w, dx), b = snap(act.targets.y, act.b.y, act.b.h, dy); if (a) { dx += a.g; guides.push(['x', a.v]); } if (b) { dy += b.g; guides.push(['y', b.v]); } }
    for (const s of act.start) { const x = by(s.id); x.x = s.x + dx; x.y = s.y + dy; } act.label = `${Math.round(act.b.x + dx)}, ${Math.round(act.b.y + dy)}`;
  }
  else if (act.kind === 'rotate') { const cx = act.b.x + act.b.w / 2, cy = act.b.y + act.b.h / 2, ang = (x, y) => Math.atan2(y - cy, x - cx) * 180 / Math.PI; let d = ang(...p) - ang(...act.p), r0 = act.start.length === 1 ? act.start[0].rot : 0, r = r0 + d; if (e.shiftKey) r = Math.round(r / 15) * 15; else { const q = Math.round(r / 45) * 45; if (Math.abs(q - r) < 2) r = q; } d = r - r0;
    for (const s of act.start) { const x = by(s.id), [ox, oy] = rotate(s.x + s.w / 2 - cx, s.y + s.h / 2 - cy, d); x.x = cx + ox - s.w / 2; x.y = cy + oy - s.h / 2; x.rot = ((s.rot + d + 540) % 360) - 180; } act.label = `${Math.round(((r + 540) % 360) - 180)}°`; }
  else if (act.kind === 'resize') { act.start.length === 1 ? resizeOne(by(act.start[0].id), act.start[0], act.k, p, e) : resizeMany(by, p); }
  redraw();
}
function resizeOne(x, s, { hx, hy }, p, e) {
  const txt = s.type === 'text', ay = txt && !hy ? 1 : hy, [ox, oy] = rotate(-hx * s.w / 2, -ay * s.h / 2, s.rot), a = [s.x + s.w / 2 + ox, s.y + s.h / 2 + oy];
  const [dx, dy] = rotate(p[0] - a[0], p[1] - a[1], -s.rot); let w = hx ? Math.max(8, dx * hx) : s.w, H2 = hy ? Math.max(8, dy * hy) : s.h;
  Object.assign(x, structuredClone(s));
  if (hx && hy && (txt || (s.type === 'image' && !e.altKey) || s.type === 'path' || s.type === 'icon' || s.type === 'qr' || e.shiftKey)) { const k = Math.max(w / s.w, H2 / s.h); w = s.w * k; H2 = s.h * k; if (txt) x.size = Math.max(4, s.size * k); }
  x.w = w; x.h = H2; if (txt) fitText(x);
  const [cx, cy] = rotate(hx * x.w / 2, ay * x.h / 2, s.rot); x.x = a[0] + cx - x.w / 2; x.y = a[1] + cy - x.h / 2; act.label = txt && hy ? `${Math.round(x.size)} px text` : `${Math.round(x.w)} x ${Math.round(x.h)}`;
}
function resizeMany(by, p) { const { b, k } = act, ax = k.hx > 0 ? b.x : b.x + b.w, ay = k.hy > 0 ? b.y : b.y + b.h, f = Math.max(.02, (p[0] - ax) * k.hx / b.w, (p[1] - ay) * k.hy / b.h);
  for (const s of act.start) { const x = by(s.id); Object.assign(x, structuredClone(s)); scaleEl(x, f); x.x = ax + (s.x - ax) * f; x.y = ay + (s.y - ay) * f; } act.label = Math.round(f * 100) + '%'; }
function up(e) {
  if (e) { touches.delete(e.pointerId); if (pinch) { if (!touches.size) pinch = null; return; } }
  const a = act; act = null; guides = []; marquee = null; if (!a) return;
  if (a.kind === 'draw') { const P = stroke.pts, xs = P.map(p => p[0]), ys = P.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), hh = Math.max(1, Math.max(...ys) - y); els().push({ ...stroke, x, y, w, h: hh, pts: P.map(p => [+((p[0] - x) / w).toFixed(4), +((p[1] - y) / hh).toFixed(4)]) }); stroke = null; }
  if (a.kind !== 'pan' && a.kind !== 'marquee') commit(); redraw();
}
function dbl(e) {
  if (S.mode !== 'select') return; const el = topHit(toPage(e)); if (!el) return;
  if (el.type === 'text') { select([el.id]); editText(el); } else if (['chart', 'table', 'qr'].includes(el.type)) { select([el.id]); emit('editdata', el); }
  else if (el.type === 'image') { if (el.asset) startReframe(el); else emit('fillframe', el); }
}
export function startReframe(el) { select([el.id]); S.reframe = el.id; toast('Drag to move the picture inside its frame. Scroll to zoom. Press Esc when done.'); emit('sel'); }
let wt; function wheel(e) {
  e.preventDefault(); const el = S.reframe && els().find(x => x.id === S.reframe);
  if (el) { el.zoom = Math.min(6, Math.max(1, el.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); redraw(); clearTimeout(wt); wt = setTimeout(commit, 300); return; }
  if (e.ctrlKey || e.metaKey) return zoomTo(S.view.z * Math.exp(-e.deltaY * .0022), ...local(e));
  const f = e.deltaMode ? 30 : 1; S.view = { ...S.view, auto: false, x: S.view.x - (e.shiftKey ? e.deltaY : e.deltaX) * f, y: S.view.y - (e.shiftKey ? 0 : e.deltaY) * f }; placeEditor(); redraw();
}

// Text editing happens in a real text box laid exactly over the canvas text.
let box = null;
export function editText(el, all = false) {
  if (el.locked) return; endText(); S.editing = el.id;
  box = h('textarea.textbox', { value: el.text, spellcheck: true, 'aria-label': 'Edit text', oninput: () => { el.text = box.value; fitText(el); placeEditor(); emit('save'); }, onblur: () => endText(), onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); endText(); cv.focus(); } } });
  stage.append(box); placeEditor(); box.focus(); if (all) box.select(); redraw();
}
function placeEditor() { const e = box && els().find(x => x.id === S.editing); if (!e) return; const z = S.view.z, [x, y] = scr([e.x, e.y]); Object.assign(box.style, { left: x + 'px', top: y + 'px', width: e.w * z + 2 + 'px', height: e.h * z + e.size * z * .3 + 'px', font: fontOf(e, e.size * z), lineHeight: e.lh, letterSpacing: e.ls * e.size * z / 1000 + 'px', textAlign: e.align, color: typeof e.color === 'object' ? e.color.from : e.color, direction: isRTL(e.text) ? 'rtl' : 'ltr', textTransform: e.upper ? 'uppercase' : 'none', transform: `rotate(${e.rot}deg)`, transformOrigin: `${e.w * z / 2}px ${e.h * z / 2}px` }); }
export function endText() { if (!box) return; const b = box; box = null; const e = els().find(x => x.id === S.editing); S.editing = null; b.remove(); if (e && !e.text.trim()) { S.doc.pages[S.page].els = els().filter(x => x !== e); S.sel.clear(); emit('sel'); } commit(); redraw(); }

// ---- commands ----
export function copyLook() { const e = selected()[0]; if (!e) return; const { type } = e, keys = LOOK[type] || []; S.look = { type, v: clone(Object.fromEntries([...keys, 'opacity', 'blend', 'shadow'].map(k => [k, e[k]]).filter(x => x[1] !== undefined))) }; toast('Look copied. Select something else and paste it.'); emit('sel'); }
const LOOK = { text: ['font', 'size', 'weight', 'italic', 'underline', 'upper', 'align', 'color', 'ls', 'lh', 'fx', 'fxColor', 'fxSize', 'curve'], shape: ['fill', 'stroke', 'strokeW', 'dash', 'radius'], image: ['adj', 'duoA', 'duoB', 'mask', 'radius'], icon: ['color', 'strokeW'], pattern: ['c1', 'c2', 'n'], path: ['stroke', 'strokeW'], chart: ['c1', 'c2', 'color', 'font', 'size'], table: ['c1', 'c2', 'color', 'stroke', 'head', 'font', 'size'], qr: ['c1', 'c2'] };
export function pasteLook() { if (!S.look) return; for (const e of free()) { for (const [k, v] of Object.entries(clone(S.look.v))) if (e.type === S.look.type || ['opacity', 'blend', 'shadow'].includes(k)) e[k] = v; if (e.type === 'text') fitText(e); } commit(); emit('sel'); }
export function add(el, at) { if (at) { el.x = at[0] - el.w / 2; el.y = at[1] - el.h / 2; } els().push(el); select([el.id]); commit(); return el; }
export const mid = () => [S.doc.w / 2, S.doc.h / 2];
export async function placeAsset(id, at) {
  await hydrate([id]); const A = assets.get(id); if (!A) throw new Error('That picture is no longer in the library.');
  const frame = at ? topHit(at) : selected()[0]; if (frame?.type === 'image' && !frame.asset) { Object.assign(frame, { asset: id, zoom: 1, px: .5, py: .5 }); select([frame.id]); commit(); return; }
  const k = Math.min(1, S.doc.w * .6 / A.w, S.doc.h * .6 / A.h); add(make.image({ asset: id, w: A.w * k, h: A.h * k }), at || mid());
}
export async function addFiles(files, at) { for (const f of files) { const a = await importFile(f); await placeAsset(a.id, at); } emit('library'); }
export function remove() { const ids = new Set(free().map(e => e.id)); if (!ids.size) { if (S.sel.size) toast('Locked items stay put. Unlock them first.'); return; } page().els = els().filter(e => !ids.has(e.id)); select([]); commit(); }
export function insertCopies(list, off) { const map = {}, c = list.map(e => ({ ...structuredClone(e), id: uid(), x: e.x + off, y: e.y + off, locked: false, group: e.group && (map[e.group] ??= uid()) })); els().push(...c); select(c.map(x => x.id)); commit(); }
export const duplicate = () => selected().length && insertCopies(selected(), S.doc.w * .02);
export function order(how) { const L = els(), s = new Set(S.sel); if (!s.size) return;
  if (how === 'top' || how === 'bottom') { const a = L.filter(e => s.has(e.id)), b = L.filter(e => !s.has(e.id)); page().els = how === 'top' ? [...b, ...a] : [...a, ...b]; }
  else if (how === 'up') { for (let i = L.length - 2; i >= 0; i--) if (s.has(L[i].id) && !s.has(L[i + 1].id)) [L[i], L[i + 1]] = [L[i + 1], L[i]]; } else for (let i = 1; i < L.length; i++) if (s.has(L[i].id) && !s.has(L[i - 1].id)) [L[i], L[i - 1]] = [L[i - 1], L[i]]; commit(); }
// Groups move as one when aligning.
export function align(how) { const s = free(); if (!s.length) return; const units = Object.values(Object.groupBy(s, e => e.group || e.id)), pageRef = units.length === 1, b = pageRef ? { x: 0, y: 0, w: S.doc.w, h: S.doc.h } : bounds(s);
  for (const u of units) { const q = bounds(u); let dx = 0, dy = 0; if (how === 'al') dx = b.x - q.x; if (how === 'ac') dx = b.x + b.w / 2 - q.x - q.w / 2; if (how === 'ar') dx = b.x + b.w - q.x - q.w; if (how === 'at') dy = b.y - q.y; if (how === 'am') dy = b.y + b.h / 2 - q.y - q.h / 2; if (how === 'ab') dy = b.y + b.h - q.y - q.h; u.forEach(e => { e.x += dx; e.y += dy; }); } commit(); }
export function distribute(ax) { const units = Object.values(Object.groupBy(free(), e => e.group || e.id)).map(u => ({ u, b: bounds(u) })), d = ax === 'x' ? 'w' : 'h'; if (units.length < 3) return toast('Select three or more items to space them evenly.'); units.sort((a, b) => a.b[ax] - b.b[ax]); const f = units[0].b, l = units.at(-1).b, gap = (l[ax] + l[d] - f[ax] - units.reduce((s, q) => s + q.b[d], 0)) / (units.length - 1); let at = f[ax]; for (const q of units) { q.u.forEach(e => { e[ax] += at - q.b[ax]; }); at += q.b[d] + gap; } commit(); }
export function group() { const s = selected(); if (s.length < 2) return; const g = uid(), ids = new Set(s.map(e => e.id)); s.forEach(e => e.group = g); const L = els(), top = L.findLastIndex(e => ids.has(e.id)), rest = L.filter((e, i) => i > top); page().els = [...L.filter((e, i) => i <= top && !ids.has(e.id)), ...s, ...rest]; commit(); emit('sel'); }
export function ungroup() { selected().forEach(e => delete e.group); commit(); emit('sel'); }

const typing = t => t.closest?.('input:not([type=range]):not([type=color]),textarea,select,[contenteditable]'), busy = () => !S.doc || document.querySelector('dialog[open]');
addEventListener('keydown', e => {
  if (S.doc && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); endText(); emit('palette'); return; }
  if (busy() || typing(e.target)) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); let done = true;
  if (c && k === 'z') e.shiftKey ? redo() : undo(); else if (c && k === 'y') redo(); else if (c && e.altKey && k === 'c') copyLook(); else if (c && e.altKey && k === 'v') pasteLook(); else if (c && k === 'd') duplicate(); else if (c && k === 'a') select(els().filter(x => !x.locked && !x.hidden).map(x => x.id));
  else if (c && k === 'g') e.shiftKey ? ungroup() : group(); else if (c && k === '0') fit(); else if (c && (k === '=' || k === '+')) zoomTo(S.view.z * 1.2); else if (c && k === '-') zoomTo(S.view.z / 1.2); else if (c) done = false;
  else if (k === 'delete' || k === 'backspace') remove(); else if (k === ']') order(e.shiftKey ? 'top' : 'up'); else if (k === '[') order(e.shiftKey ? 'bottom' : 'down');
  else if (k === 'escape') { if (S.reframe) { S.reframe = null; commit(); emit('sel'); } else if (S.mode === 'draw') emit('mode', 'select'); else { select([]); emit('stagedown'); } }
  else if (k === 'enter' && e.target === cv && selected().length === 1 && selected()[0].type === 'text') editText(selected()[0]);
  else if (k === ' ' && (e.target === cv || e.target === document.body)) { space = true; cv.style.cursor = 'grab'; }
  else if (k.startsWith('arrow') && e.target.type !== 'range' && free().length) { const s = e.shiftKey ? 10 : 1, d = { arrowleft: [-s, 0], arrowright: [s, 0], arrowup: [0, -s], arrowdown: [0, s] }[k]; free().forEach(x => { x.x += d[0]; x.y += d[1]; }); commit(); }
  else if (k === '/') emit('palette'); else if (k === 't') emit('quick', 'text'); else if (k === 'r') emit('quick', 'rect'); else if (k === 'o') emit('quick', 'ellipse'); else if (k === 'l') emit('quick', 'line'); else if (k === 'pageup' || k === 'pagedown') emit('page', k === 'pageup' ? -1 : 1); else if (k === 'p') emit('mode', S.mode === 'draw' ? 'select' : 'draw'); else done = false;
  if (done) e.preventDefault();
});
addEventListener('keyup', e => { if (e.key === ' ') space = false; }); addEventListener('blur', () => space = false);
const copy = cut => e => { if (busy() || typing(e.target) || !selected().length) return; e.preventDefault(); const L = selected(); e.clipboardData.setData('application/x-vitrine-items', JSON.stringify(L)); e.clipboardData.setData('text/plain', L.filter(x => x.type === 'text').map(x => x.text).join('\n')); if (cut) remove(); };
addEventListener('copy', copy(false)); addEventListener('cut', copy(true));
addEventListener('paste', guard(async e => {
  if (busy() || typing(e.target)) return; const d = e.clipboardData, own = d.getData('application/x-vitrine-items'), files = [...d.files].filter(f => f.type.startsWith('image/')), t = d.getData('text/plain').trim();
  if (own) { e.preventDefault(); const L = JSON.parse(own).map(cleanEl).filter(Boolean); await hydrate(L.map(x => x.asset)); insertCopies(L, S.doc.w * .02); } else if (files.length) { e.preventDefault(); await addFiles(files); } else if (t) { e.preventDefault(); add(fitText(make.text({ text: t.slice(0, 5000), w: S.doc.w * .6, size: S.doc.w * .04, font: S.brand.body })), mid()); }
}));

// Where the current selection sits on screen, for the quick bar that follows it.
export function selRect() { const b = selBox(); if (!b || S.reframe) return null; const P = corners(b).map(scr), xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys), W, H }; }
export const acting = () => !!act && act.kind !== 'pan' || !!S.editing;
export const centre = () => { const [t, r, b, l] = insets(); return [((W - r + l) / 2 - S.view.x) / S.view.z, ((H - b + t) / 2 - S.view.y) / S.view.z]; };
// Plays the page's entrance once in place. Returns a function that stops it.
export function playOnStage() { let run = true; const t0 = performance.now(), i = S.page; (function f() { const t = (performance.now() - t0) / 1000; if (!run || !S.doc || act || S.page !== i || t > Math.min(S.doc.pages[i].dur, 6)) { playing = null; redraw(); return; } playing = t; paintStage(); requestAnimationFrame(f); })(); return () => { run = false; }; }
