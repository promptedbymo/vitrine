// PNG, JPG, PDF, ZIP and project files, written by hand so no library is needed.
import { pageCanvas, assets } from './render.js';
import { addAsset, docAssets } from './store.js';
import { cleanDoc } from './state.js';
const enc = new TextEncoder();
const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('This size is too large for the browser to export. Try a smaller scale.')), type, q));
const flat = (doc, p, scale) => { const c = pageCanvas(doc, p, scale), f = document.createElement('canvas'); f.width = c.width; f.height = c.height; const x = f.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, f.width, f.height); x.drawImage(c, 0, 0); return f; };
export const maxScale = doc => Math.min(16000 / Math.max(doc.w, doc.h), Math.sqrt(2e8 / (doc.w * doc.h)));
export const png = (doc, p, scale, transparent) => blobOf(pageCanvas(doc, p, scale, transparent), 'image/png');
export const jpg = (doc, p, scale, q) => blobOf(flat(doc, p, scale), 'image/jpeg', q);

export const webp = (doc, p, scale, q, transparent) => blobOf(pageCanvas(doc, p, scale, transparent), 'image/webp', q);

export async function pdf(doc, pages, scale, q) {
  const parts = [], off = []; let len = 0;
  const add = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };
  const obj = (n, f) => { off[n] = len; add(`${n} 0 obj\n`); f(); add('\nendobj\n'); };
  const PAPER = { '1240x1754': [595.28, 841.89], '1050x600': [252, 144], '1500x2100': [360, 504], '1800x2400': [1296, 1728], '1050x700': [252, 168] }, flip = PAPER[`${doc.h}x${doc.w}`]; // real paper sizes, in points
  const [W, H] = (PAPER[`${doc.w}x${doc.h}`] || (flip && [flip[1], flip[0]]) || [doc.w * .75, doc.h * .75]).map(v => v.toFixed(2)); // anything else is 96 px to the inch
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  for (const [i, p] of pages.entries()) {
    const n = 3 + i * 3, c = flat(doc, p, scale), data = new Uint8Array(await (await blobOf(c, 'image/jpeg', q)).arrayBuffer()), cs = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(n, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
    obj(n + 1, () => add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(n + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`); add(data); add('\nendstream'); });
  }
  const x = len, N = off.length;
  add(`xref\n0 ${N}\n0000000000 65535 f \n${off.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${N} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
export async function zip(files) {
  const out = [], dir = []; let pos = 0;
  for (const [name, blob] of files) {
    const d = new Uint8Array(await blob.arrayBuffer()), n = enc.encode(name), c = crc(d);
    const common = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(8, 0x5C21, true); v.setUint32(10, c, true); v.setUint32(14, d.length, true); v.setUint32(18, d.length, true); v.setUint16(22, n.length, true); };
    const L = new Uint8Array(30), l = new DataView(L.buffer); l.setUint32(0, 0x04034b50, true); common(new DataView(L.buffer, 4));
    const C = new Uint8Array(46), v = new DataView(C.buffer); v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(new DataView(C.buffer, 6)); v.setUint32(42, pos, true);
    out.push(L, n, d); dir.push(C, n); pos += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), E = new Uint8Array(22), e = new DataView(E.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, pos, true);
  return new Blob([...out, ...dir, E], { type: 'application/zip' });
}

export const projectFile = doc => new Blob([JSON.stringify({ app: 'vitrine', doc, assets: Object.fromEntries([...new Set(docAssets(doc))].filter(i => assets.has(i)).map(i => [i, assets.get(i).data])) })], { type: 'application/json' });
export async function openProject(file) {
  let j; try { j = JSON.parse(await file.text()); } catch { throw new Error('This file is not a Vitrine design file.'); }
  const doc = cleanDoc(j.doc), map = {};
  for (const [id, data] of Object.entries(j.assets || {})) if (/^data:image\/(png|jpeg|webp);base64,/.test(data)) map[id] = (await addAsset(data, 'Imported image')).id;
  doc.pages.forEach(p => p.els.forEach(e => { if (e.type === 'image') e.asset = map[e.asset] || null; }));
  return doc;
}
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]+/g, '-'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Everything in one file: every design with its pictures, for moving to another computer or keeping safe.
export const backupFile = (designs, pics) => new Blob([JSON.stringify({ app: 'vitrine-backup', designs, assets: pics })], { type: 'application/json' });
export async function readAny(file) {
  let j; try { j = JSON.parse(await file.text()); } catch { throw new Error('This file is not a Vitrine design file.'); }
  if (j.app !== 'vitrine-backup') return [await openProject(file)];
  const out = []; for (const doc of Array.isArray(j.designs) ? j.designs : []) out.push(await openProject(new Blob([JSON.stringify({ doc, assets: Object.fromEntries([...new Set(docAssets(doc))].filter(i => j.assets?.[i]).map(i => [i, j.assets[i]])) })])));
  return out;
}
