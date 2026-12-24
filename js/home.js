// The home screen: start from a size, a template, or something made earlier.
import { S, uid, newDoc, sizeOf, clone } from './state.js';
import { all, put, removeDesign, pennant, get } from './store.js';
import { TEMPLATES } from './templates.js';
import * as X from './export.js';
import { h, ib, icon, mark, toast, guard, menu, confirmBox, pick, seg, shelf } from './ui.js';
import { create, tplPages, tplThumb } from './common.js';
import { docAssets } from './store.js';

export const openFile = guard(async () => { const [f] = await pick('.vitrine,.canvas,application/json'); if (!f) return; const docs = await X.readAny(f); if (docs.length === 1) return create(docs[0]); for (const d of docs) await put('designs', { id: uid(), title: d.title, updated: Date.now(), doc: d, thumb: (await import('./common.js')).thumbOf(d) }); toast(`${docs.length} designs restored.`); dispatchEvent(new Event('hashchange')); });
const backup = guard(async () => { const list = await all('designs'); if (!list.length) return toast('There is nothing to back up yet.'); const pics = {}; for (const id of new Set(list.flatMap(d => docAssets(d.doc)))) { const a = await get('assets', id); if (a) pics[id] = a.data; } X.download(X.backupFile(list.map(d => d.doc), pics), `Vitrine backup ${new Date().toISOString().slice(0, 10)}.vitrine`); await put('kv', Date.now(), 'backup'); toast('Backup saved to your downloads.'); });
export const useTemplate = guard(async t => create(newDoc(t.name, t.w, t.h, await tplPages(t))));

export async function home(root, { theme }) {
  document.title = 'Vitrine'; const mine = (await all('designs')).sort((a, b) => b.updated - a.updated), old = await pennant().catch(() => null), last = await get('kv', 'backup');
  let q = '', tag = 'All'; const tags = ['All', ...new Set(TEMPLATES.map(t => t.tag))], out = h('div.wall'), made = h('div.wall'), tabs = h('div'), madeBox = h('section', h('h2', 'Your designs'), made), sized = h('div');
  const has = (...s) => q.toLowerCase().split(/\s+/).every(w => s.join(' ').toLowerCase().includes(w));
  const card = d => h('div.mine', h('a.pic', { href: '#/d/' + d.id, 'aria-label': 'Open ' + d.title }, h('img', { src: d.thumb, alt: '' })), h('div.meta', h('div', h('b', d.title), h('small', new Date(d.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))),
    ib('more', `Options for ${d.title}`, e => menu(e.currentTarget, [['copy', 'Make a copy', guard(async () => { const t = d.title + ' copy'; await put('designs', { ...clone(d), id: uid(), title: t, updated: Date.now(), doc: { ...d.doc, title: t } }); home(root, { theme }); })], ['save', 'Save design file', guard(async () => { const { hydrate } = await import('./store.js'); await hydrate(docAssets(d.doc)); X.download(X.projectFile(d.doc), d.title + '.vitrine'); })], ['-'], ['trash', 'Delete', guard(async () => { if (await confirmBox('Delete this design?', `“${d.title}” and its earlier versions will be removed from this device. This cannot be undone.`, 'Delete design')) { await removeDesign(d.id); home(root, { theme }); } }), { danger: true }]]))));
  const draw = () => {
    const m = q.match(/^\s*(\d{2,4})\s*(?:x|×|by|\*|\s)\s*(\d{2,4})\s*$/i), T = TEMPLATES.filter(t => (tag === 'All' || t.tag === tag) && has(t.name, t.tag, t.words || '', `${t.w}x${t.h}`)), M = mine.filter(d => has(d.title));
    sized.replaceChildren(...(m ? [h('button.btn.primary', { onclick: guard(() => create(newDoc('Untitled design', sizeOf(m[1]), sizeOf(m[2])))) }, icon('plus'), `Blank page, ${sizeOf(m[1])} × ${sizeOf(m[2])} pixels`)] : [])); if (m) return;
    tabs.replaceChildren(seg(tags.map(t => [t, t]), tag, t => { tag = t; draw(); })); madeBox.hidden = !M.length; made.replaceChildren(...M.map(card));
    out.replaceChildren(...(T.length ? T.map(t => h('button.tpl', { type: 'button', onclick: () => useTemplate(t) }, h('span.pic', tplThumb(t)), h('b', t.name), h('small', `${t.w} × ${t.h}${t.count > 1 ? `, ${t.count} pages` : ''}`))) : [h('p.none-found', 'No template matches that. Try a broader word, or start from a blank size above.')]));
  };
  const more = e => menu(e.currentTarget, [['folder', 'Open a design file', openFile], ['save', 'Back up all designs', backup], ['-'], theme.item()]);
  root.className = 'home'; root.replaceChildren(
    h('header.masthead', h('div.word', mark(), h('span', { translate: false }, 'Vitrine')), h('div.row.tight', h('button.btn', { onclick: openFile }, icon('folder'), 'Open'), ib('more', 'More', more))),
    h('main', h('div.lead', h('h1', 'Put something on show.'), h('div.ask.glass.searchbox', icon('search'), h('input', { type: 'search', placeholder: 'Search templates, or type a size like 1200 x 800', 'aria-label': 'Search templates and designs, or type a size', autocomplete: 'off', oninput: e => { q = e.target.value.trim(); draw(); } })), sized,
      h('div.case.glass', shelf(guard((w, H) => create(newDoc('Untitled design', w, H)))))),
      old ? h('div.row', h('p', `${old.count === 1 ? '1 design' : `${old.count} designs`} from the earlier editor can be opened here too.`), h('button.btn', { onclick: guard(async () => { await old.bring(); home(root, { theme }); toast('Copied over. The originals are untouched.'); }) }, 'Bring them in')) : '',
      madeBox, h('section', h('div.row.between', h('h2', 'Templates'), tabs), out),
      h('p.foot', 'Your designs are saved in this browser, on this device. Clearing the browser’s site data removes them, so ', mine.length && (!last || Date.now() - last > 12096e5) ? h('a', { href: '#', onclick: e => { e.preventDefault(); backup(); } }, 'save a backup file') : 'keep a backup file', ' of anything you would miss.')));
  draw(); return mine[0];
}
