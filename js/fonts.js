// Fonts that ship with the app, so a design looks the same on every computer.
const W = (name, file, o = {}) => ({ name, file, w: '400', ...o });
export const BUNDLED = [
  W('Hanken Grotesk', 'hanken-grotesk', { w: '100 900' }), W('Archivo', 'archivo', { w: '100 900' }), W('Outfit', 'outfit', { w: '100 900' }),
  W('Bricolage Grotesque', 'bricolage-grotesque', { w: '200 800' }), W('Syne', 'syne', { w: '400 800' }), W('Unbounded', 'unbounded', { w: '200 900' }),
  W('Anton', 'anton'), W('Bebas Neue', 'bebas-neue'), W('Righteous', 'righteous'), W('Rubik Mono One', 'rubik-mono-one'),
  W('Fraunces', 'fraunces', { w: '100 900' }), W('Playfair Display', 'playfair-display', { w: '400 900' }), W('Newsreader', 'newsreader', { w: '200 800' }),
  W('DM Serif Display', 'dm-serif-display'), W('Young Serif', 'young-serif'), W('Instrument Serif', 'instrument-serif'),
  W('Caveat', 'caveat', { w: '400 700' }), W('Pacifico', 'pacifico'), W('Permanent Marker', 'permanent-marker'), W('JetBrains Mono', 'jetbrains-mono', { w: '100 800' }),
  W('Cairo', 'cairo', { w: '200 1000', ar: true }), W('Reem Kufi', 'reem-kufi', { w: '400 700', ar: true }), W('Amiri', 'amiri', { ar: true })];
const LOCAL = ['Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Times New Roman', 'Courier New', 'Impact', 'Bahnschrift', 'Segoe UI', 'Palatino Linotype'];
export const MINE = []; // fonts the person added
export const fontGroups = () => [['Your fonts', MINE], ['Included', BUNDLED.map(f => f.name)], ['On this computer', LOCAL]].filter(g => g[1].length);

const AR = 'U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E, U+2010-2011, U+204F, U+2E41';
for (const f of BUNDLED) { // registering is free: the file is only fetched the first time the font is used
  const o = { weight: f.w, display: 'swap' }, url = n => `url(${new URL(`../fonts/${n}.woff2`, import.meta.url)})`;
  document.fonts.add(new FontFace(f.name, url(f.file), f.ar ? { ...o, unicodeRange: 'U+0000-05FF, U+1E00-1FFF, U+2000-200B, U+2012-204E, U+20A0-20CF, U+2100-214F' } : o));
  if (f.ar) document.fonts.add(new FontFace(f.name, url(f.file + '-arabic'), { ...o, unicodeRange: AR }));
}
const ready = new Set();
// Loads every font a list of items uses. Resolves true when something new arrived and text must be measured again.
export async function ensureFonts(items) {
  const jobs = [];
  for (const e of items) { if (!e.font) continue; const text = e.text || e.data || 'Aa', key = `${e.weight || 400}|${e.font}|${/[\u0590-\u08FF]/.test(text)}`;
    if (ready.has(key)) continue; ready.add(key); jobs.push(document.fonts.load(`${e.weight || 400} 40px "${e.font.replace(/["\\]/g, '')}"`, text).catch(() => ready.delete(key))); }
  if (!jobs.length) return false;
  await Promise.all(jobs); return true;
}
