// Designs, pictures and fonts are kept in this browser's IndexedDB.
import { assets } from './render.js';
import { uid } from './state.js';
import { MINE } from './fonts.js';
const db = new Promise((ok, no) => {
  const r = indexedDB.open('vitrine', 1);
  r.onupgradeneeded = () => { for (const s of ['designs', 'assets', 'fonts', 'versions']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, f, from = db) => { const t = (await from).transaction(store, mode), q = f(t.objectStore(store)); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const all = s => run(s, 'readonly', o => o.getAll());
export const put = (s, v, k) => run(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
export const persist = () => navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear designs when space runs low

export const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file could not be read as an image.')); i.src = src; });
export async function hydrate(ids) {
  await Promise.all([...new Set(ids)].filter(i => i && !assets.has(i)).map(async id => {
    const a = await get('assets', id); if (a) try { assets.set(id, { img: await loadImg(a.data), w: a.w, h: a.h, data: a.data }); } catch { /* leave the frame empty */ }
  }));
}
export const docAssets = d => d.pages.flatMap(p => p.els.map(e => e.asset)).filter(Boolean);
export async function addAsset(data, name = 'Image', extra = {}) {
  const img = await loadImg(data), a = { id: uid(), name, data, w: img.naturalWidth, h: img.naturalHeight, added: Date.now(), ...extra };
  await put('assets', a); assets.set(a.id, { img, w: a.w, h: a.h, data }); return a;
}
const MAX = 2600;
export async function importFile(file, extra) {
  if (!/^image\//.test(file.type)) throw new Error(`${file.name} is not an image.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url); let w = img.naturalWidth || 1200, h = img.naturalHeight || 1200;
    if (file.type === 'image/svg+xml' && Math.max(w, h) < 1200) { const k = 1200 / Math.max(w, h); w *= k; h *= k; }
    const k = Math.min(1, MAX / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    return await addAsset(file.type === 'image/jpeg' ? c.toDataURL('image/jpeg', .92) : c.toDataURL('image/png'), file.name.replace(/\.[^.]+$/, ''), extra);
  } finally { URL.revokeObjectURL(url); }
}
export async function loadFonts() {
  for (const f of await all('fonts')) try { document.fonts.add(await new FontFace(f.name, f.buf).load()); if (!MINE.includes(f.name)) MINE.push(f.name); } catch { /* skip a broken font */ }
}
export async function addFont(file) {
  const name = file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} -]/gu, ' ').trim() || 'My font', buf = await file.arrayBuffer();
  let face; try { face = await new FontFace(name, buf).load(); } catch { throw new Error('That file is not a font this browser can read. Try a TTF, OTF or WOFF file.'); }
  document.fonts.add(face); await put('fonts', { id: name, name, buf }); if (!MINE.includes(name)) MINE.push(name); return name;
}
const BRAND = { colors: ['#10201D', '#0B6E5B', '#F2B632', '#E4572E', '#EEF4F1'], head: 'Bricolage Grotesque', body: 'Hanken Grotesk', logos: [] };
export const loadBrand = async () => ({ ...BRAND, ...(await get('kv', 'brand')) });
export const saveBrand = b => put('kv', b, 'brand');

// Earlier versions of a design: one at most every five minutes, newest twelve kept.
export async function keepVersion(id, doc, force) {
  const mine = (await all('versions')).filter(v => v.design === id).sort((a, b) => b.at - a.at);
  if (!force && mine[0] && Date.now() - mine[0].at < 3e5) return;
  const json = JSON.stringify(doc); if (mine[0]?.json === json) return;
  await put('versions', { id: uid(), design: id, at: Date.now(), json });
  for (const v of mine.slice(11)) await del('versions', v.id);
}
export const versionsOf = async id => (await all('versions')).filter(v => v.design === id).sort((a, b) => b.at - a.at);
export async function removeDesign(id) { for (const v of await versionsOf(id)) await del('versions', v.id); await del('designs', id); }

// Designs made in Pennant, the earlier editor, when it has been used in this browser on the same address.
export async function pennant() {
  const list = await indexedDB.databases?.() || []; if (!list.some(d => d.name === 'sariya-canvas')) return null;
  const old = new Promise((ok, no) => { const r = indexedDB.open('sariya-canvas'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const read = s => run(s, 'readonly', o => o.getAll(), old), designs = await read('designs').catch(() => []), done = await get('kv', 'pennant-done') || [];
  const fresh = designs.filter(d => !done.includes(d.id)); if (!fresh.length) return null;
  return { count: fresh.length, bring: async () => { for (const a of await read('assets')) await put('assets', a); for (const d of fresh) await put('designs', { ...d, id: uid() }); await put('kv', [...done, ...fresh.map(d => d.id)], 'pennant-done'); } };
}
