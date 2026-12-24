// The left rail and the drawer it opens.
import { S, on, emit, els, select, commit, make, CHARTS } from './state.js';
import { assets, SHAPES, LINES, PATTERNS, fitText, forgetText } from './render.js';
import { all, put, hydrate, importFile, addFont, saveBrand } from './store.js';
import { TEMPLATES } from './templates.js';
import { ensureFonts, fontGroups } from './fonts.js';
import { findIcons, iconEl } from './icons.js';
import { SOURCES, bring } from './online.js';
import * as E from './editor.js';
import { h, icon, ib, svg, toast, guard, popover, closePop, pick, colour, slider, seg, field, docColours } from './ui.js';
import { phone, INK, tplThumb, applyTemplate, addText, addShape, shapeEl, put1, mini, upload, recolour, brandFonts, shuffle } from './common.js';

const RAIL = [['templates', 'template', 'Templates'], ['text', 'text', 'Text'], ['elements', 'elements', 'Elements'], ['photos', 'photos', 'Photos'], ['uploads', 'uploads', 'Uploads'], ['draw', 'draw', 'Draw'], ['brand', 'brand', 'Brand']];
let rail, box, open = null, body, find = { templates: '', elements: '', photos: '' }, part = 'all', solid = false, src = 'commons';
export const drawerOpen = () => open;
export function mountDrawer() { rail = h('nav.rail.glass.float', { 'aria-label': 'Add to design' }); box = h('div'); open = null; drawRail(); return [rail, box]; }
const drawRail = () => rail.replaceChildren(...RAIL.map(([id, i, n]) => h('button', { type: 'button', 'aria-expanded': String(open === id), onclick: () => setDrawer(open === id ? null : id) }, icon(i), n)));
export function setDrawer(id) {
  const was = open; open = id; S.mode = id === 'draw' ? 'draw' : 'select'; if (id === 'draw') select([]); drawRail(); box.replaceChildren(); emit('layout');
  if (!id) return; body = h('div.body'); box.append(h('aside.drawer.glass.float' + (was && was !== id ? '.swap' : ''), { 'aria-label': RAIL.find(r => r[0] === id)[2] }, h('header', h('h2', RAIL.find(r => r[0] === id)[2]), ib('close', 'Close panel', () => setDrawer(null))), body)); guard(P[id])();
}
on('mode', m => { if (rail?.isConnected) setDrawer(m === 'draw' ? 'draw' : null); }); on('library', () => { if (open === 'uploads') P.uploads(); });
on('added', () => { if (phone() && open) setDrawer(null); }); on('stagedown', () => { if (phone() && open && open !== 'draw') setDrawer(null); });

// Click adds an item to the page; dragging drops it where you let go.
function item(label, preview, place, cls = '') {
  const b = h('button.item' + cls, { type: 'button', 'data-tip': cls.includes('wide') ? null : label, 'aria-label': label }, preview); let s = null, ghost;
  b.onpointerdown = e => { if (e.button || e.pointerType === 'touch') return; s = [e.clientX, e.clientY]; b.setPointerCapture(e.pointerId); };
  b.onpointermove = e => { if (!s) return; if (!ghost && Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 6) { ghost = preview.cloneNode(true); if (preview.tagName === 'CANVAS') ghost.getContext('2d').drawImage(preview, 0, 0); ghost.classList.add('dragghost'); document.body.append(ghost); box.firstChild?.classList.add('faded'); } if (ghost) ghost.style.transform = `translate(${e.clientX - 42}px, ${e.clientY - 42}px)`; };
  const end = e => { if (ghost) { ghost.remove(); box.firstChild?.classList.remove('faded'); const r = box.firstChild?.getBoundingClientRect(); if (e.type === 'pointerup' && !(r && e.clientX < r.right)) guard(place)(E.toPage(e)); b.dataset.dragged = 1; setTimeout(() => delete b.dataset.dragged); } s = ghost = null; };
  b.onpointerup = end; b.onpointercancel = end; b.onclick = () => { if (!b.dataset.dragged) guard(place)(); }; b.ondragstart = e => e.preventDefault(); return b;
}
const grid = (...k) => h('div.items', ...k), two = (...k) => h('div.items.two', ...k);
const search = (key, hint, go) => h('div.searchbox', icon('search'), h('input', { type: 'search', placeholder: hint, 'aria-label': hint.replace('…', ''), value: find[key], autocomplete: 'off', oninput: e => { find[key] = e.target.value; go(); }, onkeydown: e => { if (e.key === 'Enter') go(true); } }));
const imgTile = (a, wide) => item(a.name, h('img', { src: a.data, alt: '', draggable: false }), at => E.placeAsset(a.id, at).then(() => emit('added')));

const FX = [['Neon sign', { fx: 'neon', font: 'Pacifico', color: '#FFFFFF', fxColor: '#FF3D8B' }, '#1C1030'], ['Pop art', { fx: 'extrude', font: 'Anton', color: '#F2B632', fxColor: '#E4572E' }], ['Sticker', { fx: 'outline', font: 'Righteous', color: '#0B6E5B', fxColor: '#FFFFFF', fxSize: 90 }, '#8CC9BA'], ['Highlight', { fx: 'block', font: 'Archivo', weight: 800, fxColor: '#F2B632' }], ['Double', { fx: 'echo', font: 'Unbounded', weight: 800, color: '#E4572E', fxColor: INK }], ['Hollow', { fx: 'hollow', font: 'Anton', color: '#1B4DD8' }],
  ['Sunrise', { font: 'Bricolage Grotesque', weight: 800, color: { from: '#E4572E', to: '#F2B632', angle: 90 } }], ['Around we go', { curve: 45, font: 'Fraunces', weight: 700, color: '#0B6E5B' }], ['Handwritten', { font: 'Caveat', weight: 700, color: '#7A3E9D' }], ['Wide and calm', { upper: true, ls: 220, font: 'Hanken Grotesk', weight: 600 }], ['Marker', { font: 'Permanent Marker', color: '#D7263D' }], ['Lifted', { fx: 'lift', font: 'Syne', weight: 800, color: '#FFFFFF' }, '#5B8DEF']];
const PAIRS = [['Slow Sunday', 'Fresh bread, good company', 'Fraunces', 'Hanken Grotesk', 600], ['MATCH DAY', 'Kick-off at three', 'Anton', 'Archivo', 400], ['New arrivals', 'In store from Friday', 'Playfair Display', 'Outfit', 700], ['Build notes', 'Week nine', 'Bricolage Grotesque', 'JetBrains Mono', 800], ['أهلاً وسهلاً', 'يسعدنا حضوركم', 'Reem Kufi', 'Cairo', 700]];
const DATA = 'Mon, 12\nTue, 19\nWed, 8\nThu, 24\nFri, 31';

let turn = 0;
const P = {
  templates() {
    const out = h('div.tplgrid'), go = () => { const w = find.templates.toLowerCase().split(/\s+/), same = t => Math.abs(t.w / t.h - S.doc.w / S.doc.h) < .06, T = TEMPLATES.filter(t => w.every(x => `${t.name} ${t.tag} ${t.words || ''}`.toLowerCase().includes(x))).sort((a, b) => same(b) - same(a)); out.replaceChildren(...T.map(t => h('button.tpl', { type: 'button', onclick: guard(() => applyTemplate(t)) }, h('span.pic', tplThumb(t)), h('b', t.name)))); if (!T.length) out.append(h('p.hint', 'No template matches that.')); };
    body.replaceChildren(search('templates', 'Search templates…', go), out); go();
  },
  async text() {
    const b = S.brand, styles = FX.map(([n, o, bg]) => { const s = 40, e = make.text({ name: n, text: n, size: s, lh: 1.3, align: 'center', ...o }); return [n, e, bg]; }); body.replaceChildren(h('div.stack', ['Headline', 'Subheading', 'Body text'].map((n, i) => item(n, h('span', { style: { fontFamily: `"${i < 2 ? b.head : b.body}"`, fontSize: [28, 20, 15][i] + 'px', fontWeight: [700, 600, 400][i] } }, 'Add ' + n.toLowerCase()), at => addText(i, at), '.wide'))));
    await ensureFonts([...styles.map(s => s[1]), ...PAIRS.flatMap(p => [{ font: p[2], weight: p[4], text: p[0] }, { font: p[3], weight: 400, text: p[1] }])]); if (open !== 'text') return; forgetText();
    const size = (e, k) => { const c = { ...e, id: make.text({}).id, size: e.size * k, w: 1e5 }; fitText(c); const x = document.createElement('canvas').getContext('2d'); x.font = `${c.weight} ${c.size}px "${c.font}"`; x.letterSpacing = c.ls * c.size / 1000 + 'px'; c.w = x.measureText(c.upper ? c.text.toUpperCase() : c.text).width * 1.02 + c.size * .5; return fitText(c); };
    body.append(h('h3', 'Styles'), two(styles.map(([n, e, bg]) => { const p = mini(size(e, 1), 124, 74); if (bg) p.style.background = bg; else p.style.background = '#F4F9F7'; p.style.borderRadius = '10px'; return item(n, p, at => { const c = size(e, S.doc.w * .1 / 40), k = Math.min(1, S.doc.w * .85 / c.w); put1(k < 1 ? size(e, S.doc.w * .1 / 40 * k) : c, at); }); })),
      h('h3', 'Pairs'), h('div.stack', PAIRS.map(([a, c, f, g, w]) => item(`${f} with ${g}`, h('span', { style: { display: 'grid', gap: '3px' } }, h('span', { style: { font: `${w} 25px "${f}"` } }, a), h('span', { style: { font: `400 14px "${g}"` } }, c)), at => { const s = Math.min(S.doc.w, S.doc.h * 1.2), g1 = make.text({}).id, W = S.doc.w * .7, t = fitText(make.text({ text: a, font: f, weight: w, size: s * .1, w: W, align: 'center', lh: 1.1, group: g1 })), u = fitText(make.text({ text: c, font: g, size: s * .038, w: W, align: 'center', lh: 1.3, group: g1 })), q = at || [S.doc.w / 2, S.doc.h / 2]; t.x = u.x = q[0] - W / 2; t.y = q[1] - (t.h + u.h) / 2; u.y = t.y + t.h + s * .012; els().push(t, u); select([t.id]); commit(); emit('added'); }, '.wide'))));
  },
  elements() {
    const out = h('div.stack', { style: { gap: '12px' } }), tabs = h('div'), my = ++turn, s0 = Math.min(S.doc.w, S.doc.h), hit = (...n) => { const q = find.elements.trim().toLowerCase(); return !q || q.split(/\s+/).every(w => n.join(' ').toLowerCase().includes(w)); }; let t;
    const block = (id, title, make2, list, more) => (part === 'all' || part === id) && list.length ? [h('div.row.between', h('h3', title), more), make2(list)] : [];
    const go = async () => {
      const tab = part, q = find.elements; tabs.replaceChildren(seg([['all', 'All'], ['icons', 'Icons'], ['shapes', 'Shapes'], ['data', 'Data'], ['more', 'Frames']], part, v => { part = v; go(); }));
      const shapes = [...Object.keys(SHAPES), ...Object.keys(LINES)].filter(k => hit(LINES[k] || SHAPES[k][0], k, 'shape', k in LINES ? 'line' : '')), charts = Object.keys(CHARTS).filter(k => hit(CHARTS[k], 'chart graph data')), extra = [['Table', 'table grid schedule'], ['QR code', 'qr code link scan']].filter(x => hit(...x)), frames = ['rect', 'ellipse', 'arch', 'hexagon', 'pebble', 'sail', 'heart', 'star', 'diamond', 'drop', 'wave', 'bubble'].filter(k => hit(SHAPES[k][0], 'frame photo mask')), pats = Object.keys(PATTERNS).filter(k => hit(PATTERNS[k], 'pattern background'));
      const icons = part === 'all' || part === 'icons' ? await findIcons(q, solid) : []; if (my !== turn || open !== 'elements' || tab !== part || q !== find.elements) return; let n = part === 'icons' ? 150 : 24;
      const iconGrid = L => { const g = grid(), put = () => g.replaceChildren(...L.slice(0, n).map(i => item(iconEl(i, 1, INK).name, svg(i.d, i.solid ? 256 : 24, i.solid), at => put1(iconEl(i, s0 * .2, INK), at))), L.length > n ? h('button.item', { type: 'button', onclick: () => { n += 150; put(); } }, 'More') : ''); put(); return g; };
      out.replaceChildren(...block('icons', 'Icons', iconGrid, icons, seg([[false, 'Outline'], [true, 'Solid']], solid, v => { solid = v; go(); })),
        ...block('shapes', 'Shapes', L => h('div.items.dark-ink', L.map(k => item(LINES[k] || SHAPES[k][0], mini({ ...shapeEl(k, 100), ...(k in LINES ? { stroke: INK, strokeW: 6, h: 30 } : { fill: INK }) }), at => addShape(k, at)))), part === 'all' && !q ? shapes.slice(0, 16) : shapes),
        ...block('data', 'Charts, tables and codes', L => h('div.items.two.dark-ink', L), [...charts.map(k => { const mk = s => make.chart({ name: CHARTS[k] + ' chart', kind: k, w: s, h: s * (k === 'donut' ? .55 : .66), size: s * .042, data: k === 'progress' ? 'Reading, 72%\nRunning, 45%\nSleep, 88%' : DATA }); return item(CHARTS[k] + ' chart', mini({ ...mk(400), size: 26, labels: k === 'donut' ? false : k === 'progress' }, 118, 76), at => put1(mk(s0 * .62), at)); }),
          ...extra.map(([n]) => { const mk = s => n === 'Table' ? make.table({ w: s, h: s * .5, size: s * .042 }) : make.qr({ w: s * .5, h: s * .5 }); return item(n, mini(n === 'Table' ? mk(300) : { ...mk(300), c2: 'none' }, 118, 76), at => { const e = put1(mk(s0 * .62), at); if (n !== 'Table') emit('editdata', e); }); })]),
        ...block('more', 'Frames for pictures', L => grid(L.map(k => { const mk = s => make.image({ name: SHAPES[k][0] + ' frame', mask: k, w: s, h: k === 'arch' || k === 'drop' ? s * 1.25 : s }); return item(SHAPES[k][0] + ' frame', mini(mk(100)), at => { put1(mk(s0 * .45), at); toast('Drag a picture onto the frame, or double-click it to choose one.'); }); })), frames),
        ...block('more', 'Patterns', L => two(L.map(k => { const i = Object.keys(PATTERNS).indexOf(k), c = [['#EEF4F1', '#0B6E5B'], ['#F2B632', INK], ['#FFFFFF', '#E4572E'], ['#0E4D4A', '#156560'], ['#CFE8F5', '#1B4DD8'], ['#EE7FA6', '#FFD3E0'], [INK, '#F2B632'], ['#FFFFFF', '#B5C7C1'], ['#F7E9C8', '#C08A2B'], ['#3A2E8C', '#F2B632']][i], mk = s => make.pattern({ name: PATTERNS[k], kind: k, c1: c[0], c2: c[1], w: s * 1.4, h: s, n: 9 }); return item(PATTERNS[k], mini(mk(100), 118, 82), at => put1(mk(s0 * .5), at)); })), pats));
      if (!out.children.length) out.append(h('p.hint', 'Nothing matches that. Try a simpler word.'));
    };
    body.replaceChildren(search('elements', 'Search 3,600 icons, shapes, charts…', () => { clearTimeout(t); t = setTimeout(guard(go), 130); }), tabs, out); return go();
  },
  photos() {
    const out = h('div.masonry'), foot = h('div.stack'), my = ++turn; let next = 0, t, busy = 0;
    const go = guard(async more => { const q = find.photos.trim(), run = ++busy; if (!more) out.replaceChildren(); if (!q) return idle(); foot.replaceChildren(h('p.hint', h('i.spin'), ' Searching…'));
      let r; try { r = await SOURCES[src][1](q, more ? next : 0); } catch (e) { if (run === busy) foot.replaceChildren(h('p.hint', e.message), h('button.btn', { onclick: () => go(more) }, 'Try again')); return; } if (run !== busy || my !== turn || open !== 'photos') return; next = r.next;
      out.append(...r.list.map(p => { const img = h('img', { src: p.thumb, alt: p.title, loading: 'lazy', referrerPolicy: 'no-referrer', width: p.w, height: p.h, draggable: false, onerror: e => e.target.closest('.item')?.remove() }); const b = item(p.title.slice(0, 70), img, async at => { if (b.dataset.busy) return; b.dataset.busy = 1; b.style.opacity = .5; try { const a = await bring(p); await E.placeAsset(a.id, at); emit('added'); } finally { delete b.dataset.busy; b.style.opacity = ''; } }); return b; }));
      foot.replaceChildren(...(out.children.length ? [next ? h('button.btn', { onclick: () => go(true) }, 'Show more') : '', h('p.hint', `Public domain, from ${SOURCES[src][2]}. Free to use, no credit needed. Check people and brands before advertising with them.`)].filter(Boolean) : [h('p.hint', 'Nothing found. Try one or two simple words, in English.')])); });
    const idle = () => foot.replaceChildren(h('div.row', ['mountains', 'coffee', 'football', 'flowers', 'city night', 'space', 'food', 'texture'].map(w => h('button.btn', { onclick: () => { find.photos = w; P.photos(); } }, w))), h('p.hint', `Your search words are sent to ${SOURCES[src][2]}. Nothing else leaves this device.`));
    body.replaceChildren(search('photos', src === 'art' ? 'Search paintings and prints…' : 'Search free photos…', now => { clearTimeout(t); t = setTimeout(go, now ? 0 : 650); }), seg(Object.entries(SOURCES).map(([k, v]) => [k, v[0]]), src, v => { src = v; P.photos(); }), out, foot); return go();
  },
  async uploads() {
    const lib = (await all('assets')).filter(a => !a.hidden).sort((a, b) => b.added - a.added); if (open !== 'uploads') return;
    body.replaceChildren(h('button.btn.primary', { onclick: guard(upload) }, icon('uploads'), 'Upload pictures'), h('p.hint', 'You can also drop files onto the page, or paste a picture with Ctrl+V.'), h('div.masonry', lib.map(a => h('div.libitem', imgTile(a), ib('close', `Remove ${a.name} from this list`, guard(async () => { await put('assets', { ...a, hidden: true }); P.uploads(); }))))));
  },
  draw() {
    const pens = [['Pen', { width: .004, alpha: 1 }], ['Marker', { width: .014, alpha: 1 }], ['Highlighter', { width: .035, alpha: .4 }]], w = Math.max(S.doc.w, S.doc.h);
    body.replaceChildren(h('p.hint', 'Draw straight on the page. Each stroke is its own item, so you can move or recolour it later.'), seg(pens.map(([n]) => [n, n]), S.pen.name || '', n => { const o = pens.find(p => p[0] === n)[1]; Object.assign(S.pen, { name: n, width: Math.max(1, Math.round(w * o.width)), alpha: o.alpha }); P.draw(); }), h('div.row', h('span.lab', 'Colour'), colour('Pen colour', S.pen.color, v => S.pen.color = v)), slider('Width', S.pen.width, 1, 120, v => S.pen.width = v, () => {}, ' px'), slider('Opacity', S.pen.alpha * 100, 10, 100, v => S.pen.alpha = v / 100, () => {}, '%'), h('button.btn.primary', { onclick: () => setDrawer(null) }, 'Done drawing'));
  },
  async brand() {
    await hydrate(S.brand.logos); if (open !== 'brand') return; const b = S.brand, again = () => { saveBrand(b); P.brand(); };
    body.replaceChildren(h('h3', 'Colours'), h('div.chips', b.colors.map((c, i) => h('div.libitem', colour('Brand colour ' + (i + 1), c, v => { b.colors[i] = v; }, { onDone: again }), ib('close', 'Remove this colour', () => { b.colors.splice(i, 1); again(); }))), b.colors.length < 12 ? ib('plus', 'Add a colour', () => { b.colors.push(docColours().find(c => !b.colors.includes(c)) || '#1B4DD8'); again(); }) : ''),
      h('div.row', h('button.btn', { onclick: recolour }, 'Use on this page'), h('button.btn', { onclick: shuffle }, icon('shuffle'), 'Surprise me')),
      h('h3', 'Fonts'), field('Headings', fontButton(b.head, v => { b.head = v; again(); })), field('Body', fontButton(b.body, v => { b.body = v; again(); })), h('div.row', h('button.btn', { onclick: brandFonts }, 'Use in this design'), h('button.btn', { onclick: guard(async () => { const [f] = await pick('.ttf,.otf,.woff,.woff2'); if (f) { toast(`${await addFont(f)} is ready to use.`); P.brand(); } }) }, 'Add a font')),
      h('h3', 'Logos'), grid(b.logos.filter(i => assets.has(i)).map(i => h('div.libitem', imgTile({ id: i, name: 'Logo', data: assets.get(i).data }), ib('close', 'Remove logo', () => { b.logos = b.logos.filter(x => x !== i); again(); })))), h('button.btn', { onclick: guard(async () => { for (const x of await pick('image/*', true)) b.logos.push((await importFile(x, { hidden: true })).id); again(); }) }, icon('uploads'), 'Upload a logo'));
  },
};
// Font menu: every name is set in its own typeface.
export function fontButton(value, set) {
  const btn = h('button.fontbtn', { type: 'button', 'aria-label': 'Font: ' + value, style: { fontFamily: `"${value}"` } }, value, h('span', '⌄')); btn.onclick = () => {
    const list = h('div.fontlist'), draw = q => list.replaceChildren(...fontGroups().flatMap(([g, names]) => { const L = names.filter(n => n.toLowerCase().includes(q.toLowerCase())); return L.length ? [h('small', g), ...L.map(n => h('button', { type: 'button', 'aria-pressed': String(n === value), style: { fontFamily: `"${n}"` }, onclick: guard(async () => { closePop(); await ensureFonts([{ font: n }]); forgetText(); set(n); }) }, n))] : []; }));
    draw(''); popover(btn, h('div.stack', h('div.searchbox', icon('search'), h('input', { type: 'search', placeholder: 'Find a font…', 'aria-label': 'Find a font', oninput: e => draw(e.target.value) })), list)); list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
  }; return btn;
}
