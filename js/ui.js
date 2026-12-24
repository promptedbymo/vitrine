// Small DOM helpers: elements, icons, tooltips, popovers, dialogs, toasts and the colour picker.
import { S, SIZES } from './state.js';
import { UI } from './uiicons.js';
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), n = document.createElement(t || 'div'); if (cls.length) n.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v); else if (k in n && !['list', 'form'].includes(k) && !k.startsWith('aria')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat(9).filter(k => k != null && k !== false && k !== '')); return n;
}
const NS = 'http://www.w3.org/2000/svg';
export const svg = (d, box = 24, solid = false) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${box} ${box}`); s.setAttribute('class', solid ? 'ic solid' : 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); return s; };
export const icon = n => svg(UI[n] || UI.more);
// label may carry its shortcut in brackets: "Undo (Ctrl+Z)"
export const ib = (i, label, onclick, o = {}) => h('button.ib' + (o.on ? '.on' : ''), { type: 'button', 'data-tip': label, 'aria-label': label.replace(/ \(.*\)$/, ''), 'aria-pressed': o.on == null ? null : String(!!o.on), disabled: !!o.disabled, onclick }, icon(i));
export const mark = () => { const d = h('span.mark', { 'aria-hidden': 'true' }); d.innerHTML = '<svg viewBox="0 0 32 32"><path d="M4 26.500h24v2.500a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" fill="currentColor"/><path d="M6.500 26V12a9.500 9.500 0 0 1 19 0v14z" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="16" cy="19.500" r="4.600" fill="#E4572E"/><path d="M10.500 17v-4.500a6 6 0 0 1 3.200-5.200" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" opacity=".55"/></svg>'; return d; };

// One shared tooltip: waits before the first, then follows along the toolbar without a delay.
let tip, tipT, tipAt = 0; const hideTip = () => { clearTimeout(tipT); if (tip) { tip.remove(); tip = null; tipAt = performance.now(); } };
addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = e.target.closest?.('[data-tip]'); if (tip?.of === b) return; const warm = tip || performance.now() - tipAt < 300; hideTip(); if (!b) return;
  tipT = setTimeout(() => { if (!b.isConnected) return; const [, t, k] = b.dataset.tip.match(/^(.*?)(?: \((.*)\))?$/); tip = h('div.tip', t, k && h('kbd', k)); tip.of = b; (b.closest('dialog') || document.body).append(tip); const r = b.getBoundingClientRect(), q = tip.getBoundingClientRect(), side = b.closest('.rail') && innerWidth > 760; tip.style.left = (side ? r.right + 10 : Math.max(6, Math.min(innerWidth - q.width - 6, r.left + r.width / 2 - q.width / 2))) + 'px'; tip.style.top = (side ? r.top + r.height / 2 - q.height / 2 : r.bottom + q.height + 12 > innerHeight ? r.top - q.height - 8 : r.bottom + 8) + 'px'; }, warm ? 0 : 450); });
addEventListener('pointerdown', hideTip, true); addEventListener('keydown', hideTip, true);

let tt; export function toast(msg, action) { document.querySelector('.toast')?.remove(); const t = h('div.toast', { role: 'status' }, msg, action && h('button', { type: 'button', onclick: () => { t.remove(); action[1](); } }, action[0])); (document.querySelector('dialog[open]') || document.body).append(t); clearTimeout(tt); tt = setTimeout(() => t.remove(), action ? 7000 : 4000); }
export const guard = f => async (...a) => { try { return await f(...a); } catch (e) { if (e?.name === 'AbortError') return; console.error(e); toast(e.message || 'That did not work. Please try again.'); } };

let pop; export const closePop = () => { if (!pop) return; const p = pop; pop = null; p.remove(); p.done?.(); };
export const popOpen = () => !!pop;
export function popover(anchor, body, done) {
  const same = pop?.anchor === anchor; closePop(); if (same) return;
  const p = h('div.pop.glass', { popover: null }, body); p.done = done; p.anchor = anchor; (anchor.closest('dialog') || document.body).append(p); const r = anchor.getBoundingClientRect(), b = p.getBoundingClientRect();
  const x = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)), up = r.bottom + 8 + b.height > innerHeight - 8 && r.top > innerHeight - r.bottom, y = up ? Math.max(8, r.top - b.height - 8) : Math.min(r.bottom + 8, Math.max(8, innerHeight - b.height - 8));
  Object.assign(p.style, { left: x + 'px', top: y + 'px', transformOrigin: `${r.left + r.width / 2 - x}px ${up ? '100%' : '0'}` }); pop = p; return p;
}
export const menu = (anchor, items) => popover(anchor, h('div.menu', { role: 'menu' }, items.filter(Boolean).map(([i, label, f, o = {}]) => i === '-' ? h('hr') : h('button' + (o.danger ? '.danger' : ''), { type: 'button', role: 'menuitem', disabled: o.disabled, onclick: () => { closePop(); f(); } }, icon(i), h('span', label), o.key && h('kbd', o.key), o.on != null && h('i.tick', o.on ? icon('check') : '')))));
addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !pop.anchor.contains(e.target)) closePop(); }, true);
addEventListener('keydown', e => { if (pop && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); const a = pop.anchor; closePop(); a.focus?.(); } }, true);
addEventListener('resize', closePop);

export function dialog(title, body, cls = '') {
  const back = document.activeElement, d = h('dialog.glass' + (cls && '.' + cls), { 'aria-label': title || 'Search' }, title && h('header', h('h2', title), ib('close', 'Close', () => d.close())), body);
  d.addEventListener('close', () => { closePop(); d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); }); d.addEventListener('pointerdown', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
export const confirmBox = (title, text, yes) => new Promise(ok => { let r = false; const d = dialog(title, h('div', h('p', text), h('div.row.end', h('button.btn', { onclick: () => d.close() }, 'Keep it'), h('button.btn.danger', { onclick: () => { r = true; d.close(); } }, yes))), 'small'); d.addEventListener('close', () => ok(r)); });

export const pick = (accept, multiple = false) => new Promise(ok => { const i = h('input', { type: 'file', accept, multiple }); i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); });
export const seg = (list, value, set, cls = '') => h('div.seg' + cls, list.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => set(v) }, n)));
const BASIC = ['#10201D', '#5C716B', '#B5C7C1', '#FFFFFF', '#0B6E5B', '#3FA796', '#1B4DD8', '#6BB7E8', '#F2B632', '#F58A3C', '#E4572E', '#EE7FA6', '#7A3E9D', '#6E4A2F'];
export const css = f => !f || f === 'none' ? 'none' : typeof f === 'string' ? f : `linear-gradient(${f.angle + 90}deg, ${f.from}, ${f.to})`;
const KEYS = { text: ['color'], shape: ['fill', 'stroke'], pattern: ['c1', 'c2'], path: ['stroke'], icon: ['color'], chart: ['c1', 'c2', 'color'], table: ['c1', 'c2', 'color', 'head', 'stroke'], qr: ['c1', 'c2'], image: ['duoA', 'duoB'] };
// Visits every colour on a page; f returns the replacement.
export function eachColour(p, f) {
  const m = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? f(v.toUpperCase()) : v, fl = v => v && typeof v === 'object' ? { ...v, from: m(v.from), to: m(v.to) } : m(v);
  p.bg = fl(p.bg); p.els.forEach(e => { for (const k of KEYS[e.type]) if (e[k] && !(k === 'stroke' && e.type === 'shape' && !e.strokeW)) e[k] = fl(e[k]); if (e.type === 'text' && !['none', 'hollow', 'lift'].includes(e.fx)) e.fxColor = m(e.fxColor); });
}
export function docColours(pages = S.doc?.pages || []) { const s = new Set(); JSON.parse(JSON.stringify(pages)).forEach(p => eachColour(p, c => (s.add(c), c))); return [...s].slice(0, 21); }

// A swatch that opens the picker. onInput runs live, onDone once when the picker closes.
export function colour(label, value, onInput, { gradient = false, none = false, onDone = () => {} } = {}) {
  let v = value; const sw = h('button.swatch', { type: 'button', 'aria-label': `${label}: ${typeof v === 'string' ? v : 'gradient'}`, 'data-tip': label });
  const show = () => { sw.style.background = v === 'none' || !v ? '' : css(v); sw.classList.toggle('none', v === 'none' || !v); }; show();
  sw.onclick = () => {
    const box = h('div.picker'); let end = 'from', txt;
    const cur = () => typeof v === 'object' ? v[end] : v === 'none' ? '#FFFFFF' : v;
    const set = c => { v = typeof v === 'object' ? { ...v, [end]: c } : c; show(); onInput(v); draw(); };
    const row = (t, list) => list.length ? [h('small', t), h('div.chips', list.map(c => h('button.chip', { type: 'button', 'aria-label': c, style: { background: c }, onclick: () => set(c) })))] : [];
    const draw = () => {
      const c = cur(), hex = /^#[0-9a-f]{6}$/i.test(c) ? c : '#000000', mode = v === 'none' ? 'none' : typeof v === 'object' ? 'grad' : 'solid';
      box.replaceChildren(
        gradient || none ? seg([['solid', 'Solid'], gradient && ['grad', 'Gradient'], none && ['none', 'None']].filter(Boolean), mode, m => { v = m === 'none' ? 'none' : m === 'solid' ? cur() : typeof v === 'object' ? v : { from: cur(), to: '#F2B632', angle: 45 }; show(); onInput(v); draw(); }) : '',
        ...(v === 'none' ? [] : [typeof v === 'object' ? seg([['from', 'Start'], ['to', 'End']], end, k => { end = k; draw(); }) : '',
          h('div.row.hexrow', h('input', { type: 'color', value: hex, 'aria-label': 'Pick a colour', oninput: e => { const c = e.target.value.toUpperCase(); v = typeof v === 'object' ? { ...v, [end]: c } : c; show(); onInput(v); txt.value = c; } }),
            txt = h('input', { type: 'text', value: c, 'aria-label': 'Hex colour', spellcheck: false, autocomplete: 'off', onchange: e => { let x = e.target.value.trim().replace('#', ''); if (/^[0-9a-f]{3}$/i.test(x)) x = x.replace(/./g, '$&$&'); if (/^[0-9a-f]{6}$/i.test(x)) set('#' + x.toUpperCase()); else toast('Use a hex colour such as #0B6E5B.'); } }),
            window.EyeDropper ? ib('dropper', 'Pick from screen', async () => { try { const r = await new EyeDropper().open(); set(r.sRGBHex.toUpperCase()); } catch { /* closed without picking */ } }) : ''),
          typeof v === 'object' ? slider('Angle', v.angle, 0, 360, a => { v = { ...v, angle: a }; show(); onInput(v); }, () => {}, '°') : '',
          ...row('Brand', S.brand?.colors || []), ...row('In this design', docColours()), ...row('Basics', BASIC)]));
    };
    draw(); popover(sw, box, onDone);
  };
  return sw;
}
export function slider(label, value, min, max, onInput, onDone = () => {}, unit = '', step = 1) {
  const show = v => +(+v).toFixed(2) + unit, out = h('output', show(value)); let cur = +value;
  const r = h('input', { type: 'range', min, max, step, value, oninput: e => { cur = +e.target.value; fill(); out.textContent = show(cur); onInput(cur); }, onchange: () => onDone(cur) }), fill = () => r.style.setProperty('--p', `${(r.value - min) / (max - min) * 100}%`); r.value = value; fill();
  return h('label.slider', h('span', label), r, out);
}
// Page sizes as panes of glass standing on a shelf, each at its true proportions.
export const shelf = (go, tall = 92) => h('div.shelf', SIZES.map(([n, w, H]) => { const k = tall / Math.max(w, H, 1400) * 1.25, s = Math.min(1, tall / (H * k), tall * 1.15 / (w * k)); return h('button', { type: 'button', 'data-size': `${w}x${H}`, onclick: () => go(w, H, n) }, h('span.stand', { style: { height: tall + 'px' } }, h('i', { style: { width: w * k * s + 'px', height: H * k * s + 'px' } })), h('b', n), h('small', `${w} × ${H}`)); }));
export const field = (label, input) => h('label.field', h('span', label), input);
