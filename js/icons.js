// The icon library: 2,200 outline icons (Lucide) and 1,400 solid ones (Phosphor). Loaded only when first needed.
import { make } from './state.js';
let lib; const load = () => lib ??= fetch('data/icons.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { lib = null; throw new Error('The icon library could not be loaded. Check your connection and try again.'); });
const START = ['heart', 'star', 'map-pin', 'phone', 'mail', 'calendar', 'clock', 'camera', 'music', 'sun', 'moon', 'cloud', 'leaf', 'flower', 'coffee', 'pizza', 'cake', 'gift', 'trophy', 'medal', 'dumbbell', 'bike', 'car', 'plane', 'house', 'store', 'shopping-cart', 'tag', 'wallet', 'book-open', 'graduation-cap', 'lightbulb', 'rocket', 'zap', 'flame', 'droplet', 'dog', 'cat', 'bird', 'fish', 'user', 'users', 'smile', 'thumbs-up', 'message-circle', 'megaphone', 'check', 'arrow-right'];
export async function findIcons(q, solid) {
  const set = (await load())[solid ? 'fill' : 'line'], words = q.toLowerCase().trim().split(/[\s-]+/).filter(Boolean);
  if (!words.length) return [...START.filter(n => set[n]), ...Object.keys(set).filter(n => !START.includes(n))].map(n => ({ n, d: set[n][0], solid }));
  const out = []; for (const [n, [d, tags]] of Object.entries(set)) { let s = 0; for (const w of words) { const p = n.split('-'); const k = n === w ? 9 : p.includes(w) ? 6 : p.some(x => x.startsWith(w)) ? 4 : ` ${tags} `.includes(` ${w} `) ? 3 : ` ${tags}`.includes(` ${w}`) ? 1.5 : 0; if (!k) { s = 0; break; } s += k; } if (s) out.push({ n, d, solid, s: s - n.length / 50 }); }
  return out.sort((a, b) => b.s - a.s);
}
export const iconEl = (i, size, color) => make.icon({ name: i.n.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), d: i.d, solid: i.solid, w: size, h: size, color });
