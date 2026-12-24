// Free pictures from two open collections. Only the search words are sent, and only when the person searches.
import { importFile } from './store.js';
const ask = async url => { let r; try { r = await fetch(url, { referrerPolicy: 'no-referrer', credentials: 'omit' }); } catch { throw new Error('Could not reach the picture library. Check your connection and try again.'); } if (!r.ok) throw new Error('The picture library is not answering right now. Try again in a minute.'); return r.json(); };
const plain = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim().slice(0, 80);
async function commons(q, from) {
  // CC0 dedications and works marked as public domain only, so nothing here needs a credit line
  const p = new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: 6, gsrlimit: 30, gsroffset: from, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: 500, gsrsearch: `filetype:bitmap ${q} haswbstatement:P275=Q6938433|P6216=Q19652` });
  let j; for (let i = 0; i < 3; i++) { j = await ask('https://commons.wikimedia.org/w/api.php?' + p); if (!j.error) break; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } // it says "too busy" now and then
  if (j.error) throw new Error('The photo library is busy right now. Try again in a minute.');
  const list = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ p, i: p.imageinfo?.[0] })).filter(({ i }) => i && /^image\/(jpeg|png|webp)$/.test(i.mime) && /^(cc0|public domain|pd)/i.test(i.extmetadata?.LicenseShortName?.value || ''));
  return { next: j.continue?.gsroffset || 0, list: list.map(({ p, i }) => ({ id: p.title, title: p.title.replace(/^File:|\.\w+$/g, ''), by: plain(i.extmetadata?.Artist?.value), w: i.width, h: i.height, thumb: i.thumburl, page: i.descriptionurl,
    full: i.width > 1920 && i.thumburl.includes('/500px-') ? i.thumburl.replace('/500px-', '/1920px-') : i.url })) };
}
async function art(q, from) {
  const page = from || 1, p = new URLSearchParams({ q, limit: 30, page, fields: 'id,title,image_id,artist_title,thumbnail' }); p.set('query[term][is_public_domain]', 'true');
  const j = await ask('https://api.artic.edu/api/v1/artworks/search?' + p), url = (i, w) => `https://www.artic.edu/iiif/2/${encodeURIComponent(i)}/full/${w},/0/default.jpg`;
  return { next: j.pagination.current_page < Math.min(30, j.pagination.total_pages) ? page + 1 : 0, list: j.data.filter(a => a.image_id).map(a => ({ id: 'art' + a.id, title: a.title, by: plain(a.artist_title), w: a.thumbnail?.width || 4, h: a.thumbnail?.height || 3, thumb: url(a.image_id, 400), full: url(a.image_id, 1686), page: `https://www.artic.edu/artworks/${a.id}` })) };
}
export const SOURCES = { commons: ['Photos', commons, 'Wikimedia Commons'], art: ['Art', art, 'Art Institute of Chicago'] };
export async function bring(p) {
  let r; for (const u of [p.full, p.full.replace('/full/1686,', '/full/843,').replace('/1920px-', '/1280px-'), p.thumb]) { r = await fetch(u, { referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => null); if (r?.ok) break; }
  if (!r?.ok) throw new Error('That picture could not be downloaded. Try another one.');
  const b = await r.blob(); return importFile(new File([b], p.title.slice(0, 80) + '.jpg', { type: b.type }), { credit: [p.title, p.by, p.page].filter(Boolean).join(', ') });
}
