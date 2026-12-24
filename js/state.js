// Shared editor state, undo history and a tiny event bus.
export const S = { doc: null, designId: null, page: 0, sel: new Set(), view: { z: 1, x: 0, y: 0 }, mode: 'select', reframe: null, editing: null,
  pen: { color: '#0B6E5B', width: 10, alpha: 1 }, brand: null, grid: false, margins: false, snap: true, look: null };
const subs = {};
export const on = (e, f) => (subs[e] ??= []).push(f);
export const emit = (e, x) => (subs[e] || []).forEach(f => f(x));

let hist = [], at = -1;
export const page = () => S.doc.pages[S.page];
export const els = () => page().els;
export const selected = () => els().filter(e => S.sel.has(e.id));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
export const clone = v => JSON.parse(JSON.stringify(v));

export function openDoc(doc, id) {
  Object.assign(S, { doc, designId: id, page: 0, sel: new Set(), mode: 'select', reframe: null, editing: null });
  hist = [JSON.stringify(doc)]; at = 0;
}
// keepPanel: the control that made the change keeps focus instead of being rebuilt
export function commit(keepPanel = false) {
  const j = JSON.stringify(S.doc);
  if (j === hist[at]) return;
  hist = hist.slice(Math.max(0, at - 99), at + 1); hist.push(j); at = hist.length - 1;
  emit('doc', keepPanel === true); emit('save');
}
function travel(d) {
  if (!hist[at + d]) return;
  at += d; S.doc = JSON.parse(hist[at]);
  S.page = Math.min(S.page, S.doc.pages.length - 1); S.reframe = null;
  const ids = new Set(els().map(e => e.id)); S.sel = new Set([...S.sel].filter(i => ids.has(i)));
  emit('doc'); emit('sel'); emit('save');
}
export const undo = () => travel(-1), redo = () => travel(1);
export const canUndo = () => at > 0, canRedo = () => at < hist.length - 1;

export function select(ids, add = false) {
  const next = add ? new Set(S.sel) : new Set(), groups = new Set();
  for (const id of ids) { next.add(id); const g = els().find(e => e.id === id)?.group; if (g) groups.add(g); }
  if (groups.size) els().forEach(e => { if (groups.has(e.group)) next.add(e.id); });
  if (S.reframe && !next.has(S.reframe)) S.reframe = null;
  if (next.size === S.sel.size && [...next].every(i => S.sel.has(i))) return;
  S.sel = next; emit('sel');
}

export const SIZES = [
  ['Square post', 1080, 1080], ['Portrait post', 1080, 1350], ['Story or Short', 1080, 1920], ['Video thumbnail', 1280, 720], ['Slides', 1920, 1080],
  ['A4 page', 1240, 1754], ['Poster', 1800, 2400], ['Invitation', 1500, 2100], ['Business card', 1050, 600], ['Channel banner', 2560, 1440],
  ['Link preview', 1200, 630], ['Logo', 1000, 1000], ['Phone wallpaper', 1170, 2532], ['A4 landscape', 1754, 1240]];
export const ANIMS = { '': 'Same as page', none: 'None', fade: 'Fade', rise: 'Rise', drop: 'Drop', left: 'Slide in', pop: 'Pop', wipe: 'Wipe', turn: 'Turn', blurin: 'Focus' };
export const TRANS = { cut: 'Cut', fade: 'Fade', slide: 'Slide', wipe: 'Wipe' };
export const BLENDS = { 'source-over': 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'soft-light': 'Soft light', difference: 'Difference', color: 'Colour', luminosity: 'Light only' };
export const CHARTS = { column: 'Columns', bar: 'Bars', line: 'Line', area: 'Area', donut: 'Ring', progress: 'Progress' };

const base = { x: 0, y: 0, w: 200, h: 200, rot: 0, opacity: 1, blend: 'source-over', anim: '', delay: -1 };
export const make = {
  text: o => ({ ...base, id: uid(), type: 'text', name: 'Text', text: 'Your text', font: 'Hanken Grotesk', size: 60, weight: 400, italic: false, underline: false, upper: false,
    align: 'left', color: '#10201D', ls: 0, lh: 1.15, fx: 'none', fxColor: '#F2B632', fxSize: 50, curve: 0, ...o }),
  shape: o => ({ ...base, id: uid(), type: 'shape', name: 'Shape', kind: 'rect', fill: '#0B6E5B', stroke: '#10201D', strokeW: 0, radius: 0, ...o }),
  image: o => ({ ...base, id: uid(), type: 'image', name: 'Image', asset: null, mask: 'rect', radius: 0, zoom: 1, px: .5, py: .5, credit: '', duoA: '', duoB: '',
    adj: { brightness: 100, contrast: 100, saturate: 100, warmth: 0, hue: 0, blur: 0, grayscale: 0, vignette: 0 }, ...o }),
  pattern: o => ({ ...base, id: uid(), type: 'pattern', name: 'Pattern', kind: 'dots', c1: '#EEF4F1', c2: '#0B6E5B', n: 14, ...o }),
  path: o => ({ ...base, id: uid(), type: 'path', name: 'Drawing', pts: [], stroke: '#0B6E5B', strokeW: 10, ...o }),
  icon: o => ({ ...base, id: uid(), type: 'icon', name: 'Icon', d: '', solid: false, color: '#10201D', strokeW: 2, ...o }),
  chart: o => ({ ...base, id: uid(), type: 'chart', name: 'Chart', kind: 'column', w: 600, h: 400, data: 'Mon, 12\nTue, 19\nWed, 8\nThu, 24\nFri, 31', font: 'Hanken Grotesk', size: 24, weight: 500,
    c1: '#0B6E5B', c2: '#F2B632', color: '#10201D', labels: true, ...o }),
  table: o => ({ ...base, id: uid(), type: 'table', name: 'Table', w: 700, h: 360, data: 'Day | Class | Time\nMonday | Yoga | 6 pm\nWednesday | Boxing | 7 pm\nFriday | Swim | 5 pm', font: 'Hanken Grotesk', size: 26, weight: 400,
    c1: '#0B6E5B', c2: '#EEF4F1', color: '#10201D', stroke: '#C5D6D0', head: '#FFFFFF', ...o }),
  qr: o => ({ ...base, id: uid(), type: 'qr', name: 'QR code', text: 'https://example.com', c1: '#10201D', c2: '#FFFFFF', w: 300, h: 300, ...o }) };
export const newPage = (o = {}) => ({ id: uid(), bg: '#FFFFFF', els: [], dur: 4, anim: 'none', trans: 'cut', ...o });
export const newDoc = (title, w, h, pages) => ({ v: 2, title, w, h, pages: pages || [newPage()] });

// Anything read from a file or the clipboard goes through here before it reaches the editor.
const BOOLS = ['flipX', 'flipY', 'locked', 'hidden', 'italic', 'underline', 'upper', 'solid', 'labels'];
export function cleanEl(e) {
  if (!e || !Object.hasOwn(make, e.type)) return null;
  const d = make[e.type]({}), out = { ...d };
  for (const k of [...Object.keys(d), 'flipX', 'flipY', 'locked', 'hidden', 'group', 'shadow', 'dash']) {
    const v = e[k]; if (v === undefined || k === 'id' || k === 'type') continue;
    if (typeof d[k] === 'number') { if (Number.isFinite(v)) out[k] = v; }
    else if (BOOLS.includes(k)) out[k] = !!v;
    else if (k === 'pts') out.pts = Array.isArray(v) ? v.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(p => [p[0], p[1]]) : [];
    else if (k === 'adj') { for (const a in d.adj) if (Number.isFinite(v?.[a])) out.adj = { ...out.adj, [a]: v[a] }; }
    else if (k === 'shadow') { if (v && Number.isFinite(v.blur)) out.shadow = { color: String(v.color), blur: v.blur, x: +v.x || 0, y: +v.y || 0 }; }
    else if (k === 'fill' || (k === 'color' && e.type === 'text')) out[k] = cleanFill(v);
    else if (k === 'd') out.d = typeof v === 'string' && /^[\sMmLlHhVvCcSsQqTtAaZz0-9.,eE+-]*$/.test(v) ? v.slice(0, 20000) : '';
    else if (typeof v === 'string') out[k] = v.slice(0, 20000);
    else if (v === null || typeof v === 'number') out[k] = v === null ? d[k] ?? null : String(v);
  }
  out.w = Math.max(1, out.w); out.h = Math.max(1, out.h); out.opacity = Math.min(1, Math.max(0, out.opacity));
  return out;
}
export const cleanFill = v => v && typeof v === 'object' ? { from: String(v.from), to: String(v.to), angle: +v.angle || 0 } : String(v ?? '#FFFFFF');
export const sizeOf = v => Math.round(Math.min(8000, Math.max(40, +v || 1080)));
export function cleanDoc(d) {
  if (!d || !Array.isArray(d.pages) || !d.pages.length) throw new Error('This file is not a Vitrine design file.');
  return { v: 2, title: String(d.title || 'Untitled design').slice(0, 120), w: sizeOf(d.w), h: sizeOf(d.h),
    pages: d.pages.map(p => newPage({ bg: cleanFill(p.bg), dur: Math.min(60, Math.max(.5, +p.dur || 4)), anim: p.anim in ANIMS ? p.anim : 'none', trans: p.trans in TRANS ? p.trans : 'cut',
      els: (Array.isArray(p.els) ? p.els : []).map(cleanEl).filter(Boolean) })) };
}
