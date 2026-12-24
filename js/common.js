// Actions shared by the home screen, the panels and command search.
import { S, emit, page, els, select, commit, uid, clone, make, newPage } from './state.js';
import { pageCanvas, SHAPES, LINES, fitText, scaleEl, forgetText, drawEl } from './render.js';
import { put, keepVersion, persist } from './store.js';
import { ensureFonts } from './fonts.js';
import * as E from './editor.js';
import { h, toast, pick, eachColour, docColours } from './ui.js';

export const phone = () => innerWidth <= 760;
export const INK = '#10201D';
export const thumbOf = (doc, pg = doc.pages[0], max = 440) => pageCanvas(doc, pg, max / Math.max(doc.w, doc.h)).toDataURL('image/webp', .9);

// ---- saving ----
let saveT, note; export const saveLabel = n => { note = n; }, unsaved = () => !!saveT;
export async function flush() {
  clearTimeout(saveT); saveT = null; if (!S.doc) return; const id = S.designId, doc = clone(S.doc);
  try { await put('designs', { id, title: doc.title, updated: Date.now(), doc, thumb: thumbOf(doc) }); if (note?.isConnected && !saveT) note.textContent = 'Saved on this device'; keepVersion(id, doc).catch(console.error); }
  catch (e) { console.error(e); if (note) note.textContent = 'Not saved'; toast('This design could not be saved. The browser may be out of storage, so export a design file to be safe.'); }
}
export const queueSave = () => { if (note) note.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(flush, 500); };
export async function create(doc) { await ensureFonts(doc.pages.flatMap(p => p.els)); const id = uid(); await put('designs', { id, title: doc.title, updated: Date.now(), doc, thumb: thumbOf(doc) }); persist(); location.hash = '#/d/' + id; }

// ---- templates ----
export const tplPages = async t => { if (await ensureFonts(t.pages().flatMap(p => p.els))) forgetText(); return t.pages().map(p => ({ ...p, id: uid() })); };
const thumbs = new Map(); let line = Promise.resolve();
export function tplThumb(t) { const i = h('img', { alt: '', width: t.w, height: t.h, draggable: false }); i.style.aspectRatio = `${t.w}/${t.h}`; if (thumbs.has(t)) i.src = thumbs.get(t); else line = line.then(async () => { if (!thumbs.has(t)) { const [p] = await tplPages(t); thumbs.set(t, thumbOf(t, p, 460)); } i.src = thumbs.get(t); }).catch(console.error); return i; }
export async function applyTemplate(t) {
  const ps = await tplPages(t), D = S.doc, blank = D.pages.length === 1 && !els().length;
  if (blank) { D.w = t.w; D.h = t.h; D.pages = ps; S.page = 0; if (D.title === 'Untitled design') D.title = t.name; } else { ps.forEach(p => rescale(p, t.w, t.h, D.w, D.h)); D.pages.splice(S.page + 1, 0, ...ps); S.page++; toast(ps.length > 1 ? `Added as ${ps.length} new pages, scaled to fit.` : 'Added as a new page, scaled to fit.'); }
  S.sel = new Set(); commit(); emit('sel'); emit('added'); E.fit();
}
export function rescale(p, w, H, W2, H2, scale = true) {
  const k = scale ? Math.min(W2 / w, H2 / H) : 1, ox = (W2 - w * k) / 2, oy = (H2 - H * k) / 2;
  for (const e of p.els) { const full = !e.rot && ['pattern', 'image', 'shape'].includes(e.type) && e.w >= w * .98 && e.h >= H * .98; if (full) { Object.assign(e, { x: 0, y: 0, w: W2, h: H2 }); continue; } scaleEl(e, k); e.x = e.x * k + ox; e.y = e.y * k + oy; }
}

// ---- pages ----
export function goPage(i) { E.endText(); S.page = Math.max(0, Math.min(S.doc.pages.length - 1, i)); S.sel = new Set(); S.reframe = null; emit('sel'); emit('pages'); emit('draw'); }
export function addPage() { S.doc.pages.splice(S.page + 1, 0, newPage({ bg: page().bg, anim: page().anim, trans: page().trans })); goPage(S.page + 1); commit(); }
export function copyPage(i = S.page) { const q = clone(S.doc.pages[i]), g = {}; q.id = uid(); q.els.forEach(e => { e.id = uid(); if (e.group) e.group = g[e.group] ??= uid(); }); S.doc.pages.splice(i + 1, 0, q); goPage(i + 1); commit(); }
export function dropPage(i = S.page) { if (S.doc.pages.length < 2) return; S.doc.pages.splice(i, 1); goPage(i <= S.page ? S.page - 1 : S.page); commit(); toast('Page deleted. Ctrl+Z brings it back.'); }
export function movePage(a, b) { if (a === b || !S.doc.pages[b]) return; const [m] = S.doc.pages.splice(a, 1); S.doc.pages.splice(b, 0, m); goPage(b); commit(); }

// ---- adding things ----
const small = () => Math.min(S.doc.w, S.doc.h), accent = () => S.brand.colors[1] || '#0B6E5B';
export const put1 = (el, at) => { E.add(el, at || spot(el)); emit('added'); return el; };
// New items land in the middle of what is on screen, stepping aside when something is already exactly there.
function spot(el) { const c = E.centre(), x = Math.min(S.doc.w, Math.max(0, c[0])), y = Math.min(S.doc.h, Math.max(0, c[1])), near = S.view.auto ? [S.doc.w / 2, S.doc.h / 2] : [x, y]; let n = 0; while (els().some(e => Math.abs(e.x + e.w / 2 - near[0] - n) < 2 && Math.abs(e.y + e.h / 2 - near[1] - n) < 2)) n += small() * .035; return [near[0] + n, near[1] + n]; }
export async function addText(i, at) {
  const [t, size, weight, w, font, lh] = [['Add a headline', .1, 700, .8, S.brand.head, 1.08], ['Add a subheading', .055, 600, .7, S.brand.head, 1.15], ['Add a few lines of text', .032, 400, .6, S.brand.body, 1.4]][i];
  const e = make.text({ text: t, size: Math.min(S.doc.w, S.doc.h * 1.2) * size, weight, w: S.doc.w * w, font, align: 'center', lh }); await ensureFonts([e]); forgetText(); put1(fitText(e), at); if (!at) E.editText(e, true);
}
export function shapeEl(k, s = small() * .3) { return k in LINES ? make.shape({ name: LINES[k], kind: k, w: s * 1.4, h: s * .12, fill: 'none', stroke: accent(), strokeW: s * .025 }) : make.shape({ name: SHAPES[k][0], kind: k, w: s, h: ['wave', 'half', 'swallowtail', 'pennant', 'chevron', 'arrowblock'].includes(k) ? s * .6 : s, fill: accent(), stroke: INK }); }
export const addShape = (k, at) => put1(shapeEl(k), at);
export const upload = async () => { const f = await pick('image/png,image/jpeg,image/webp,image/gif,image/svg+xml', true); if (f.length) { await E.addFiles(f); emit('added'); } };
export function mini(el, w = 56, H = 56) { const c = h('canvas'), d = 2, m = 5; c.width = w * d; c.height = H * d; c.style.width = w + 'px'; const x = c.getContext('2d'), k = Math.min((w - m * 2) / el.w, (H - m * 2) / el.h) * d; x.translate((c.width - el.w * k) / 2, (c.height - el.h * k) / 2); x.scale(k, k); drawEl(x, { ...el, x: 0, y: 0, rot: 0, hidden: false, opacity: 1, blend: 'source-over' }, { scale: k }); return c; }

// ---- colour ----
const lum = c => { const n = parseInt(c.slice(1), 16); return .3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255); };
// Swaps colours from darkest to lightest, so whatever was readable stays readable.
function remap(to) { const from = docColours([page()]).sort((a, b) => lum(a) - lum(b)), b = [...to].sort((a, c) => lum(a) - lum(c)); if (!b.length || !from.length) return; const map = new Map(from.map((c, i) => [c, b[from.length < 2 ? b.length - 1 : Math.round(i * (b.length - 1) / (from.length - 1))]])); eachColour(page(), c => map.get(c) || c); commit(); }
export function recolour() { if (!S.brand.colors.length) return toast('Add a brand colour first.'); remap(S.brand.colors); toast('Brand colours applied.', ['Undo', () => import('./state.js').then(m => m.undo())]); }
const SETS = [['#0B2545', '#13698A', '#F3B61F', '#F4F1DE'], ['#2B0F3A', '#C2306B', '#FF9F43', '#FFF0DB'], ['#0F3D2E', '#3C8D5A', '#E8C547', '#F5F7E8'], ['#3B1C0A', '#C65D21', '#EFB366', '#FFF6E6'], ['#14143C', '#4C5FD5', '#F26CA7', '#F1F0FF'], ['#1A1A1A', '#D7263D', '#F0D3C9', '#FFFFFF'], ['#08363B', '#0E9AA7', '#FF6F59', '#F0FBF9'], ['#263238', '#607D3B', '#D9A441', '#F3EFE2'], ['#3A0D2E', '#8E3B8A', '#6BC5D2', '#F9EEF7'], ['#10201D', '#0B6E5B', '#F2B632', '#EEF4F1']];
let turn = 0; export const shuffle = () => remap(SETS[turn++ % SETS.length]);
export function brandFonts() { const L = S.doc.pages.flatMap(p => p.els).filter(e => e.type === 'text'), m = Math.max(0, ...L.map(e => e.size)); L.forEach(e => { e.font = e.size > m * .45 ? S.brand.head : S.brand.body; fitText(e); }); commit(); }
// Pulls the main colours out of a picture.
export function paletteOf(img, n = 5) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data, bins = new Map();
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = d[i] >> 5 << 10 | d[i + 1] >> 5 << 5 | d[i + 2] >> 5, b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); }
  const L = [...bins.values()].map(b => { const p = b.slice(0, 3).map(v => v / b[3]), sat = Math.max(...p) - Math.min(...p); return { p, s: b[3] * (1 + sat / 90) }; }).sort((a, b) => b.s - a.s), out = [];
  for (const gap of [70, 40, 0]) for (const q of L) if (out.length < n && !out.includes(q) && out.every(o => Math.hypot(...o.p.map((v, i) => v - q.p[i])) > gap)) out.push(q);
  return out.map(o => '#' + o.p.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase());
}
