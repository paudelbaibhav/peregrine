// Every screen that is not the drive: the pause menu (Esc) and the big map (M). The game opens in the drive itself (Dec 24: "when I open the game, it's not like simulations, race"),
// so there is no start screen. Works with the keys, the mouse and a controller. What the rows do is main.js' business (pages: name -> () => rows).
//   a row: { label, value?: () => text, go?: () => {}, change?: (by) => {}, page?: name, note?: text, now?: true (it has the cursor when the page opens) }
//   a page with a look of its own (`looks`: name -> (rows, at, foot) => html): its rows are buttons with data-i, as here
//   hot: { KeyM: 'map' } a key that opens a page from the drive and leads back to it
// state: 'drive', 'menu' (time stands still)
// Only Enter, Space, a click and a controller's A pick something. Esc and B go one step back, everywhere.
import { LIST } from './keys.js';
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const footHtml = (pad, { back = true, pick = 'choose', more = '' } = {}) => `<p class="foot">${back ? `<button class="back" data-back="1">Back</button>` : ''}<span><b>${pad ? 'A' : 'Enter'}</b> ${pick}${back ? `<b>${pad ? 'B' : 'Esc'}</b> back` : ''}${more}</span></p>`;
const mark = (i, at) => ` data-i="${i}"${i === at ? ' aria-current="true"' : ''}`;
export const rowsHtml = (rows, at) => `<div class="rows" role="menu">${rows.map((r, i) =>
  `<button role="menuitem"${mark(i, at)} class="${[i === at ? 'at' : '', r.big ? 'big' : ''].filter(Boolean).join(' ')}"><span>${esc(r.label)}</span>${r.value ? `<span class="v">${r.change ? '<i data-by="-1">‹</i>' : ''}<em>${esc(r.value())}</em>${r.change ? '<i data-by="1">›</i>' : ''}</span>` : ''}</button>`).join('')}</div>`;
const noteHtml = (r) => `<p class="note">${r && r.note ? esc(r.note) : ''}</p>`;
export const listHtml = (title, rows, at, foot = '') => `<div class="panel"><h2>${esc(title)}</h2>${rowsHtml(rows, at)}${noteHtml(rows[at])}${foot}</div>`;
export const keysHtml = (foot = '') => `<div class="panel wide two"><h2>Keys and controller</h2><div class="keys">${LIST.map(([head, rows]) => `<section><h3>${esc(head)}</h3>${rows.map(([w, k, p]) => `<div><span>${esc(w)}</span><b>${esc(k)}</b><span>${esc(p)}</span></div>`).join('')}</section>`).join('')}</div>${foot}</div>`;
export const textHtml = (title, html, foot = '') => `<div class="panel wide"><h2>${esc(title)}</h2><div class="text">${html}</div>${foot}</div>`;

// free: pages with no list, where the keys go to on.free(code) and the picture is what matters (the photo stop); { name: the line of help under it, or none }
export const freeHtml = (help) => `<p class="help">${esc(help)}</p>`;

// a long list (class `long`) scrolls by itself, so that what stands under it stays in sight: it stays where it was, and the row with the cursor is always in it
export const seeRow = (list, was, room = 34) => { const a = list && list.querySelector('.at'); if (!list) return; let t = was; if (a) { if (a.offsetTop - room < t) t = a.offsetTop - room; if (a.offsetTop + a.offsetHeight + room > t + list.clientHeight) t = a.offsetTop + a.offsetHeight + room - list.clientHeight; } list.scrollTop = Math.max(0, t); };
export function createMenu({ el, free = {}, pages, titles, credits = '', looks = {}, hot = {}, on = {}, stickPress = 0.55 }) {
  let state = 'drive', page = null, at = 0, trail = [], pad = false, held = 0, wait = 0, shown = null, deaf = false, busy = false, until = 0;      // (deaf, busy, until: a page that opened by itself while the player still held a key, the stick or a button)
  const rows = () => (typeof pages[page] === 'function' ? pages[page]() : []);
  const first = () => Math.max(0, rows().findIndex((x) => x.now));      // where the cursor stands when a page opens
  function show() {
    const kind = state === 'drive' ? '' : page === 'keys' ? 'menu full' : page in free ? 'menu free' : looks[page] ? `menu own ${page}` : 'menu';
    const fresh = shown !== state + page; shown = state + page; el.className = kind + (kind && fresh ? ' in' : ''); el.style.display = state === 'drive' ? 'none' : 'block'; if (state === 'drive') return;
    const r = rows(); at = Math.max(0, Math.min(at, r.length - 1)); const foot = (o) => footHtml(pad, { back: trail.length > 0, ...o }), only = () => foot({ pick: '' }).replace(/<b>(A|Enter)<\/b> /, '');
    const long = () => (el.querySelector ? el.querySelector('.long') : null), was = !fresh && long() ? long().scrollTop : 0;
    el.innerHTML = page in free ? (free[page] ? freeHtml(free[page]) : '') : page === 'keys' ? keysHtml(only()) : page === 'credits' ? textHtml('Credits', credits, only()) : looks[page] ? looks[page](r, at, foot, pad) : listHtml(titles[page] || page, r, at, foot()); seeRow(long(), was);
  }
  const turn = (p, was) => { page = p; if (on.page) on.page(p, was); };
  const M = {
    get state() { return state; }, get page() { return page; }, get at() { return at; }, get paused() { return state === 'menu'; }, get driving() { return state === 'drive'; },
    drive() { if (state === 'drive') return; const was = state, from = page; state = 'drive'; page = null; trail = []; show(); if (on.drive) on.drive(was, from); },
    // by: 'itself' when no key asked for it: what is still held down from driving does nothing until it is let go and pressed again
    open(p = 'pause', by = '') { if (state === 'menu') return; deaf = busy = by === 'itself'; until = deaf ? performance.now() + 400 : 0; state = 'menu'; page = p; trail = []; at = first(); show(); if (on.pause) on.pause(); if (p !== 'pause' && on.page) on.page(p, null); },
    to(p) { trail.push([page, at]); turn(p, page); at = first(); show(); },
    back() { if (!trail.length) { M.drive(); return; } const was = page; let p; [p, at] = trail.pop(); turn(p, was); show(); },
    show, usePad(v) { if (pad !== v) { pad = v; if (state !== 'drive') show(); } },
    move(by) { const n = rows().length; if (n < 2) return; at = (at + by + n) % n; show(); },
    // does something that may bring or take away rows (another car has another setup, or none): the cursor stays on its row
    keep(f) { const r = rows()[at]; f(); const i = r ? rows().findIndex((x) => (r.big ? x.big : x.label === r.label)) : -1; if (i >= 0) at = i; show(); if (on.change) on.change(); },
    change(by) { const r = rows()[at]; if (r && r.change) M.keep(() => r.change(by)); },
    pick() { const r = rows()[at]; if (!r) return; if (r.page) M.to(r.page); else if (r.go) r.go(); else if (r.change) M.change(1); },
    // a key while a screen shows; true: the menu took it, the game must not see it
    key(code, repeat = false) {
      if (state === 'drive') { if (repeat) return false; if (code === 'Escape') { M.open(); return true; } if (hot[code]) { M.open(hot[code]); return true; } return false; }
      if (/^F\d/.test(code)) return false;                      // (F5, F11: the browser's own)
      if ((repeat && deaf) || performance.now() < until) return true; deaf = false;
      if (page in free) { if (code === 'Escape' || code === 'Backspace') M.back(); else if (on.free) on.free(code, repeat); return true; }
      if (hot[code]) { if (!repeat) { if (page === hot[code]) M.drive(); else if (page === 'pause') M.to(hot[code]); } return true; }
      if (code === 'ArrowUp' || code === 'KeyW') M.move(-1); else if (code === 'ArrowDown' || code === 'KeyS') M.move(1);
      else if (code === 'ArrowLeft' || code === 'KeyA') M.change(-1); else if (code === 'ArrowRight' || code === 'KeyD') M.change(1);
      else if (repeat) return true; else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') M.pick(); else if (code === 'Escape' || code === 'Backspace') M.back();
      return true;
    },
    // the controller while a screen shows: p from controls.js' read(). Its menu button drives on from anywhere; the view button is the map's (hot)
    padStep(p, dt) {
      if (state === 'drive') return; const go = () => M.drive();
      if (busy) { const n = p.nav || { x: 0, y: 0 }; if (Math.abs(n.x) > stickPress || Math.abs(n.y) > stickPress) return; busy = false; }
      if (page in free) { for (const b of p.pressed) { if (b === 1) return M.back(); if (b === 9) return go(); if (b === 0 && on.free) on.free('Enter', false); } return; }
      for (const b of p.pressed) { if (b === 12) M.move(-1); else if (b === 13) M.move(1); else if (b === 14) M.change(-1); else if (b === 15) M.change(1); else if (b === 0) M.pick(); else if (b === 1) M.back(); else if (b === 9) go(); else if (b === 8 && hot.KeyM) M.key('KeyM'); if (state === 'drive') return; }
      const n = p.nav || { x: 0, y: 0 }, dir = Math.abs(n.y) > stickPress ? (n.y > 0 ? 1 : -1) : Math.abs(n.x) > stickPress ? (n.x > 0 ? 2 : -2) : 0; wait -= dt;
      if (dir && (dir !== held || wait <= 0)) { wait = dir === held ? 0.12 : 0.4; if (Math.abs(dir) === 1) M.move(dir); else M.change(dir / 2); } held = dir;
    },
    point(i, by, click) { const r = i == null ? null : rows()[i]; if (state === 'drive' || !r) return; if (i !== at) { at = i; show(); } if (click) { if (by) M.change(by); else M.pick(); } },
  };
  const from = (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null, i = e.target && e.target.dataset ? +e.target.dataset.by || 0 : 0; return [b && b.dataset.i != null ? +b.dataset.i : null, i, !!(b && b.dataset.back)]; };
  if (el.addEventListener) {
    el.addEventListener('mousemove', (e) => { if (state !== 'drive' && (e.movementX || e.movementY)) { const [i] = from(e); if (i != null && i !== at) M.point(i, 0, false); } });
    el.addEventListener('click', (e) => { const [i, by, back] = from(e); if (back) M.back(); else M.point(i, by, true); });
  }
  show();
  return M;
}
