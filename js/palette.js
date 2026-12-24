// Command search: one box that finds every action, shape, icon and template.
import { S, emit, select, els, undo, redo } from './state.js';
import { SHAPES, LINES } from './render.js';
import { TEMPLATES } from './templates.js';
import { findIcons, iconEl } from './icons.js';
import * as E from './editor.js';
import * as D from './dialogs.js';
import { h, icon, svg, dialog, guard } from './ui.js';
import { addText, addShape, addPage, copyPage, dropPage, applyTemplate, tplThumb, put1, upload, shuffle, recolour, INK } from './common.js';
import { setDrawer } from './drawer.js';
import { showTab } from './inspect.js';

const act = theme => [['text', 'Add headline', () => addText(0), 'T'], ['text', 'Add body text', () => addText(2)], ['uploads', 'Upload pictures', guard(upload)], ['photos', 'Find free photos', () => setDrawer('photos')], ['draw', 'Draw', () => emit('mode', 'draw'), 'P'], ['chart', 'Charts and tables', () => setDrawer('elements')],
  ['plus', 'New page', addPage], ['copy', 'Duplicate page', () => copyPage()], ['trash', 'Delete page', () => dropPage()], ['play', 'Present', () => D.present()], ['download', 'Export', () => D.exportBox()], ['photos', 'Export as PNG', () => D.exportBox('png')], ['page', 'Export as PDF', () => D.exportBox('pdf')], ['play', 'Export as video', () => D.exportBox('video')], ['save', 'Save design file', () => D.exportBox('vitrine')],
  ['resize', 'Resize design', D.resizeBox], ['rows', 'Make many at once from a list', D.bulkBox], ['find', 'Find and replace text', D.findBox], ['history', 'Earlier versions', D.versionsBox], ['shuffle', 'Shuffle page colours', shuffle], ['brand', 'Use brand colours on this page', recolour], ['brand', 'Brand kit', () => setDrawer('brand')], ['layers', 'Layers', () => showTab('layers')], ['motion', 'Motion', () => showTab('motion')],
  ['fit', 'Fit page to screen', E.fit, 'Ctrl 0'], ['grid', S.grid ? 'Hide grid' : 'Show grid', () => { S.grid = !S.grid; emit('sel'); emit('draw'); }], ['page', S.margins ? 'Hide safe margins' : 'Show safe margins', () => { S.margins = !S.margins; emit('sel'); emit('draw'); }], ['undo', 'Undo', undo, 'Ctrl Z'], ['redo', 'Redo', redo, 'Ctrl Y'], ['check', 'Select all', () => select(els().filter(x => !x.locked && !x.hidden).map(x => x.id)), 'Ctrl A'], [theme.dark() ? 'sun' : 'moon', theme.dark() ? 'Light theme' : 'Dark theme', theme.flip], ['keyboard', 'Keyboard shortcuts', D.keysBox], ['home', 'All designs', () => { location.hash = '#/'; }]];
export function openPalette(theme) {
  if (document.querySelector('dialog[open]')) return; const A = act(theme), list = h('div.results', { role: 'listbox', id: 'found' }); let L = [], at = 0, run = 0;
  const go = i => { const r = L[i]; if (!r) return; d.close(); guard(r[2])(); }, mark = () => { [...list.children].forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-selected', i === at); }); list.children[at]?.scrollIntoView({ block: 'nearest' }); box.setAttribute('aria-activedescendant', 'found' + at); };
  const show = () => { list.replaceChildren(...L.map(([p, n, , k], i) => h('button', { type: 'button', role: 'option', id: 'found' + i, tabIndex: -1, onpointermove: () => { if (at !== i) { at = i; mark(); } }, onclick: () => go(i) }, h('span.thumb', typeof p === 'string' ? icon(p) : p()), h('span', n), k && h('small', k)))); if (!L.length) list.append(h('p.hint', { style: { padding: '14px' } }, 'Nothing matches that.')); at = 0; mark(); };
  const find = async () => { const q = box.value.trim().toLowerCase(), my = ++run, w = q.split(/\s+/), ok = t => w.every(x => t.toLowerCase().includes(x)); L = q ? A.filter(a => ok(a[1])).sort((a, b) => b[1].toLowerCase().startsWith(q) - a[1].toLowerCase().startsWith(q)) : A.slice(0, 14);
    if (q) { L.push(...Object.entries({ ...LINES, ...Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, v[0]])) }).filter(([, n]) => ok(n)).slice(0, 5).map(([k, n]) => ['elements', n, () => addShape(k), 'Shape'])); L.push(...TEMPLATES.filter(t => ok(`${t.name} ${t.words || ''}`)).slice(0, 5).map(t => [() => tplThumb(t), t.name, () => applyTemplate(t), 'Template'])); } show();
    if (q.length > 1) { const I = await findIcons(q, false).catch(() => []); if (my !== run || !I.length) return; const keep = at; L.push(...I.slice(0, 12).map(i => [() => svg(i.d), iconEl(i, 1, INK).name, () => put1(iconEl(i, Math.min(S.doc.w, S.doc.h) * .2, INK)), 'Icon'])); show(); at = keep; mark(); } };
  const box = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'found', placeholder: 'Search actions, icons, shapes and templates', 'aria-label': 'Search everything', autocomplete: 'off', spellcheck: false, oninput: find, onkeydown: e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % Math.max(1, L.length); mark(); } else if (e.key === 'Enter') { e.preventDefault(); go(at); } } });
  const d = dialog('', h('div', h('div.searchbox', icon('search'), box), list), 'find'); box.focus(); find();
}
