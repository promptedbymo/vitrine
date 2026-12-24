// Starts the app: routing, theme, the light behind the glass, and the editor's frame.
import { S, on, emit, selected, commit, undo, redo, canUndo, canRedo, openDoc, page } from './state.js';
import { drawPage, forgetText, fitText, pageCanvas } from './render.js';
import { get, hydrate, docAssets, loadFonts, loadBrand } from './store.js';
import { ensureFonts } from './fonts.js';
import { TEMPLATES } from './templates.js';
import * as E from './editor.js';
import * as D from './dialogs.js';
import { home } from './home.js';
import { mountDrawer, setDrawer, drawerOpen } from './drawer.js';
import { mountPanel, drawPanel, showTab, cutout } from './inspect.js';
import { openPalette } from './palette.js';
import { h, icon, ib, mark, toast, guard, menu, closePop, colour, popOpen } from './ui.js';
import { phone, flush, unsaved, queueSave, saveLabel, goPage, addPage, copyPage, dropPage, movePage, addText, addShape, tplPages, upload } from './common.js';
import { select } from './state.js';

const root = document.getElementById('app');
// ---- theme ----
const saved = () => { try { return localStorage.getItem('vitrine-theme'); } catch { return null; } }, sys = matchMedia('(prefers-color-scheme: dark)');
const theme = { dark: () => document.documentElement.dataset.theme === 'dark', set: d => { document.documentElement.dataset.theme = d ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]').content = d ? '#0B1513' : '#D5E4DF'; },
  flip: () => { theme.set(!theme.dark()); try { localStorage.setItem('vitrine-theme', theme.dark() ? 'dark' : 'light'); } catch { /* private window */ } }, item: () => [theme.dark() ? 'sun' : 'moon', theme.dark() ? 'Light theme' : 'Dark theme', theme.flip] };
theme.set(saved() ? saved() === 'dark' : sys.matches); sys.addEventListener('change', () => { if (!saved()) theme.set(sys.matches); });

// ---- the glass takes its light from the page behind it ----
const amb = h('canvas'); amb.width = 40; amb.height = 26; document.body.prepend(h('div.ambient', amb)); let ambT;
function shine(doc, pg) { const x = amb.getContext('2d'), k = Math.max(40 / doc.w, 26 / doc.h), c = pageCanvas(doc, pg, k * 4); x.imageSmoothingQuality = 'high'; x.drawImage(c, (40 - doc.w * k) / 2, (26 - doc.h * k) / 2, doc.w * k, doc.h * k); }
const relight = () => { clearTimeout(ambT); ambT = setTimeout(() => { if (S.doc) shine(S.doc, page()); }, 160); };

// ---- editor ----
let ui = {};
async function editor(id) {
  if (S.doc && unsaved()) await flush();
  const rec = await get('designs', id); if (!rec) { toast('That design is not on this device.'); location.hash = '#/'; return; }
  for (const p of rec.doc.pages) { p.dur ??= 4; p.anim ??= 'none'; p.trans ??= 'cut'; p.els.forEach(e => { e.delay ??= -1; }); } // designs made before motion existed
  await hydrate([...docAssets(rec.doc), ...S.brand.logos]); if (await ensureFonts(rec.doc.pages.flatMap(p => p.els))) forgetText(); openDoc(rec.doc, id); document.title = rec.title + ', Vitrine';
  const rename = v => { S.doc.title = v.trim() || 'Untitled design'; ui.title.value = S.doc.title; document.title = S.doc.title + ', Vitrine'; commit(true); }, note = h('span.saved', { role: 'status' }, 'Saved on this device'); saveLabel(note);
  ui = { undo: ib('undo', 'Undo (Ctrl+Z)', undo), redo: ib('redo', 'Redo (Ctrl+Y)', redo), stage: h('main.stage'), pages: h('div.pagelist'), quick: h('div.quick.glass.thick.float.away', { role: 'toolbar', 'aria-label': 'Selected item' }), zoom: h('button.zoomval', { 'data-tip': 'Zoom', onclick: e => menu(e.currentTarget, [['fit', 'Fit page', E.fit, { key: 'Ctrl 0' }], ...[.5, 1, 2].map(z => ['search', `${z * 100}%`, () => E.zoomTo(z)])]) }),
    title: h('input.title', { type: 'text', value: rec.doc.title, 'aria-label': 'Design name', maxLength: 120, spellcheck: false, onchange: e => rename(e.target.value), onkeydown: e => { if (e.key === 'Enter') e.target.blur(); } }) };
  const more = e => menu(e.currentTarget, [['search', 'Search everything', () => openPalette(theme), { key: 'Ctrl K' }], ['resize', 'Resize', D.resizeBox], ['rows', 'Make many at once', D.bulkBox], ['find', 'Find and replace', D.findBox], ['history', 'Earlier versions', D.versionsBox], ['-'], ['play', 'Present', () => D.present()], ['layers', 'Layers', () => showTab('layers')], ['motion', 'Motion', () => showTab('motion')], ['sliders', 'Page settings', () => { select([]); showTab('style'); }], ['-'], theme.item(), ['keyboard', 'Keyboard shortcuts', D.keysBox]]);
  root.className = 'editor'; root.replaceChildren(ui.stage, ui.quick,
    h('header.topl.glass.float', h('a.homebtn', { href: '#/', 'data-tip': 'All designs', 'aria-label': 'All designs' }, mark()), ui.title, note),
    h('div.topr.glass.float', ui.undo, ui.redo, h('span.row.tight.wideonly', ib('search', 'Search everything (Ctrl+K)', () => openPalette(theme)), ib('play', 'Present', () => D.present())), ib('more', 'More', more), h('button.btn.primary', { onclick: () => D.exportBox() }, 'Export')),
    ...mountDrawer(), mountPanel({ resize: D.resizeBox, play: () => D.present(true, 0), preview: peek }),
    h('div.strip.glass.float', { role: 'group', 'aria-label': 'Pages' }, ui.pages, h('button.add', { type: 'button', 'data-tip': 'Add page', 'aria-label': 'Add page', onclick: addPage }, icon('plus'))),
    h('div.zoom.glass.float', ib('minus', 'Zoom out (Ctrl+−)', () => E.zoomTo(S.view.z / 1.25)), ui.zoom, ib('plus', 'Zoom in (Ctrl++)', () => E.zoomTo(S.view.z * 1.25))));
  E.setInsets(insets); E.mountStage(ui.stage); cache.clear(); drawPages(); drawPanel(); hist(); relight(); if (!rec.doc.pages.some(p => p.els.length) && !phone()) setDrawer('templates');
}
const insets = () => phone() ? [70, 14, drawerOpen() || document.querySelector('.panel.open') ? innerHeight * .56 + 12 : 150, 14] : [76, 324, 98, drawerOpen() ? innerWidth <= 1080 ? 400 : 428 : 104];
const hist = () => { ui.undo.disabled = !canUndo(); ui.redo.disabled = !canRedo(); };
// Plays the current page's entrance once, right on the stage.
let peekStop; function peek() { peekStop?.(); peekStop = E.playOnStage(); }

on('save', queueSave); on('layout', E.refit); on('palette', () => openPalette(theme)); on('page', d => goPage(S.page + d)); on('pages', () => { drawPages(); relight(); }); on('fonts', () => { cache.clear(); drawPages(); drawPanel(); });
on('doc', () => { if (!S.doc) return; hist(); drawPages(); relight(); if (document.activeElement !== ui.title) ui.title.value = S.doc.title; quick(); });
on('sel', () => S.doc && quick()); on('view', () => { if (ui.zoom) ui.zoom.textContent = Math.round(S.view.z * 100) + '%'; });
on('fillframe', guard(async e => { select([e.id]); await upload(); })); on('editdata', e => { select([e.id]); showTab('style'); requestAnimationFrame(() => { const i = document.querySelector('.panel textarea.data, .panel input[type=text]'); i?.focus(); i?.select?.(); }); });
on('quick', k => guard(k === 'text' ? () => addText(0) : () => addShape(k))());

// ---- quick bar: the few things you reach for most, next to what you selected ----
function quick() {
  const L = selected(), e = L[0], q = ui.quick; if (!q) return; if (popOpen() && q.querySelector('.swatch') && document.querySelector('.pop .picker')) return; if (!e) { q.classList.add('away'); return; }
  const key = { text: 'color', icon: 'color', path: 'stroke', chart: 'c1', table: 'c1', qr: 'c1', pattern: 'c2', shape: e.fill === 'none' ? 'stroke' : 'fill' }[e.type], same = L.every(x => x.type === e.type), one = L.length === 1, locked = L.some(x => x.locked), grouped = e.group && L.every(x => x.group === e.group);
  if (locked) { q.replaceChildren(h('button.btn', { onclick: () => { L.forEach(x => x.locked = false); commit(); emit('sel'); } }, icon('unlock'), 'Unlock')); return; }
  q.replaceChildren(...[key && same ? colour('Colour', e[key], v => { L.forEach(x => x[key] = v); emit('draw'); }, { gradient: ['text', 'shape'].includes(e.type) && key !== 'stroke', onDone: () => { commit(); quick(); } }) : '',
    one && e.type === 'text' ? ib('edit', 'Edit text (Enter)', () => E.editText(e)) : '', one && e.type === 'image' && e.asset ? [ib('wand', 'Remove background', () => cutout(e)), ib('crop', 'Crop', () => E.startReframe(e))] : '', one && e.type === 'image' && !e.asset ? ib('photos', 'Choose a picture', () => emit('fillframe', e)) : '', one && ['chart', 'table', 'qr'].includes(e.type) ? h('button.btn', { onclick: () => emit('editdata', e) }, 'Edit') : '',
    !one ? h('button.btn', { onclick: grouped ? E.ungroup : E.group }, icon(grouped ? 'ungroup' : 'group'), grouped ? 'Ungroup' : 'Group') : '', h('span.phoneonly', ib('sliders', 'Style', () => showTab('style'))), ib('copy', 'Duplicate (Ctrl+D)', E.duplicate), ib('trash', 'Delete (Del)', E.remove),
    ib('more', 'More', x => menu(x.currentTarget, [['brush', 'Copy look', E.copyLook], ['palette', 'Paste look', E.pasteLook, { disabled: !S.look }], ['-'], ['top', 'Bring to front', () => E.order('top')], ['bottom', 'Send to back', () => E.order('bottom')], ['ac', 'Centre on page', () => { E.align('ac'); E.align('am'); }], ['lock', 'Lock', () => { L.forEach(x => x.locked = true); commit(); emit('sel'); }], ['motion', 'Motion', () => showTab('motion')]]))].flat().filter(Boolean));
}
on('painted', () => { const q = ui.quick, r = S.sel.size && !E.acting() ? E.selRect() : null; if (!q?.isConnected) return; q.classList.toggle('away', !r); if (!r) return; const w = q.offsetWidth, H = q.offsetHeight, [t, right, , left] = insets(), lo = phone() ? 8 : left - 6, hi = r.W - (phone() ? 8 : right - 6) - w; let y = r.y - H - 14; if (y < t - 8) y = r.b + 46 + H < r.H - 90 ? r.b + 46 : t - 4; q.style.transform = `translate(${Math.round(Math.max(lo, Math.min(hi, (r.x + r.r) / 2 - w / 2)))}px, ${Math.round(Math.max(t - 8, Math.min(y, r.H - 160)))}px)`; });

// ---- page strip: only pages that changed are drawn again ----
const cache = new Map(); let pagesT; function drawPages() { clearTimeout(pagesT); pagesT = setTimeout(() => {
  if (!S.doc || !ui.pages?.isConnected) return; const X = S.doc, tall = phone() ? 42 : 50, k = Math.min(tall / X.h, 84 / X.w), keep = new Set(); let from = null;
  ui.pages.replaceChildren(...X.pages.map((p, i) => { const sig = `${X.w}x${X.h}|${JSON.stringify(p)}`; let c = cache.get(p.id); if (c?.sig !== sig) { const cv = pageCanvas(X, p, k * 2); cv.style.width = X.w * k + 'px'; cv.style.height = X.h * k + 'px'; cache.set(p.id, c = { sig, cv }); } keep.add(p.id);
    const opts = a => menu(a, [['copy', 'Duplicate page', () => copyPage(i)], ['left', 'Move earlier', () => movePage(i, i - 1), { disabled: !i }], ['right', 'Move later', () => movePage(i, i + 1), { disabled: i === X.pages.length - 1 }], ['-'], ['trash', 'Delete page', () => dropPage(i), { danger: true, disabled: X.pages.length < 2 }]]);
    return h('div.pg' + (i === S.page ? '.on' : ''), { draggable: X.pages.length > 1, ondragstart: e => { from = i; e.dataTransfer.setData('text/x-page', i); }, ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'), ondrop: e => { e.preventDefault(); if (from != null) movePage(from, i); } },
      h('button.pgthumb', { type: 'button', 'data-tip': i === S.page ? 'Page options' : `Page ${i + 1}`, 'aria-label': `Page ${i + 1}${i === S.page ? ', options' : ''}`, 'aria-current': i === S.page ? 'page' : null, onclick: e => i === S.page ? opts(e.currentTarget) : goPage(i), oncontextmenu: e => { e.preventDefault(); opts(e.currentTarget); } }, c.cv)); }));
  for (const id of cache.keys()) if (!keep.has(id)) cache.delete(id); ui.pages.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}, 40); }

// ---- start ----
addEventListener('visibilitychange', () => { if (document.hidden && unsaved()) flush(); }); addEventListener('pagehide', () => { if (unsaved()) flush(); });
const route = guard(async () => {
  closePop(); document.querySelectorAll('dialog, .show').forEach(d => d.close ? d.close() : d.remove()); const m = location.hash.match(/^#\/d\/(\w+)/); if (m) return editor(m[1]);
  if (S.doc) { E.endText(); if (unsaved()) await flush(); } S.doc = null; ui = {}; const last = await home(root, { theme }); if (last) { await hydrate(docAssets(last.doc)); shine(last.doc, last.doc.pages[0]); } else { const t = TEMPLATES.find(t => t.name.startsWith('Low tide')); shine(t, (await tplPages(t))[0]); }
});
addEventListener('hashchange', route); await loadFonts().catch(console.error); S.brand = await loadBrand(); route();
