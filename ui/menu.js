// Every screen that is not the drive: the start screens (title, Play, a game's modes, the garage) and the pause menu (Esc). The game itself is behind them: the
// world is never covered by a picture. Works with the keys, the mouse and a controller. What the rows do is main.js' business (pages: name -> () => rows).
//   a row: { label, value?: () => text, go?: () => {}, change?: (by) => {}, page?: name, note?: text, now?: true (it has the cursor when the page opens) }
//   a card (pages named in `cards`: side by side): the same, with { art: svg, line: text, extra?: text, tag?: text, off?: true (shown, never picked) }
//   a page with a look of its own (`looks`: name -> (rows, at, foot) => html): its rows are buttons with data-i, as here
// state: 'start' (the start screens: the car waits, everything else moves), 'drive', 'menu' (time stands still)
// Only Enter, Space, a click and a controller's A pick something (Dec 23): a stray key on the start screen starts nothing. Esc and B go one step back, everywhere.
import { LIST } from './keys.js';
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const footHtml = (pad, { back = true, pick = 'choose', more = '' } = {}) => `<p class="foot">${back ? `<button class="back" data-back="1">Back</button>` : ''}<span><b>${pad ? 'A' : 'Enter'}</b> ${pick}${back ? `<b>${pad ? 'B' : 'Esc'}</b> back` : ''}${more}</span></p>`;
const mark = (i, at) => ` data-i="${i}"${i === at ? ' aria-current="true"' : ''}`;
export const rowsHtml = (rows, at) => `<div class="rows" role="menu">${rows.map((r, i) =>
  `<button role="menuitem"${mark(i, at)} class="${[i === at ? 'at' : '', r.big ? 'big' : ''].filter(Boolean).join(' ')}"><span>${esc(r.label)}</span>${r.value ? `<span class="v">${r.change ? '<i data-by="-1">‹</i>' : ''}<em>${esc(r.value())}</em>${r.change ? '<i data-by="1">›</i>' : ''}</span>` : ''}</button>`).join('')}</div>`;
const noteHtml = (r) => `<p class="note">${r && r.note ? esc(r.note) : ''}</p>`;
export const titleHtml = (rows, at, { best = '', pad = false } = {}) => `<div class="start"><h1>Peregrine</h1>${rowsHtml(rows, at)}
<p class="how">${pad ? '<b>Triggers</b> to go and stop <b>Left stick</b> to steer <b>Menu</b> to pause' : '<b>W A S D</b> or the arrows to drive <b>Esc</b> to pause'}${best ? ` <b>Best lap</b> ${esc(best)}` : ''}</p></div>`;
export const cardsHtml = (title, rows, at, foot = '') => `<div class="deck"><h2>${esc(title)}</h2><div class="cards" role="menu">${rows.map((r, i) =>
  `<button role="menuitem"${mark(i, at)} class="card${i === at ? ' at' : ''}${r.off ? ' off' : ''}"${r.off ? ' aria-disabled="true"' : ''}>${r.tag ? `<i class="tag">${esc(r.tag)}</i>` : ''}<span class="art">${r.art || ''}</span><b>${esc(r.label)}</b><span class="line">${esc(r.line || '')}</span>${r.extra ? `<em>${esc(r.extra)}</em>` : ''}</button>`).join('')}</div>${foot}</div>`;
export const listHtml = (title, rows, at, foot = '') => `<div class="panel"><h2>${esc(title)}</h2>${rowsHtml(rows, at)}${noteHtml(rows[at])}${foot}</div>`;
export const keysHtml = (foot = '') => `<div class="panel wide two"><h2>Keys and controller</h2><div class="keys">${LIST.map(([head, rows]) => `<section><h3>${esc(head)}</h3>${rows.map(([w, k, p]) => `<div><span>${esc(w)}</span><b>${esc(k)}</b><span>${esc(p)}</span></div>`).join('')}</section>`).join('')}</div>${foot}</div>`;
export const textHtml = (title, html, foot = '') => `<div class="panel wide"><h2>${esc(title)}</h2><div class="text">${html}</div>${foot}</div>`;

// free: pages with no list, where the keys go to on.free(code) and the picture is what matters (the photo stop); { name: the line of help under it }
export const freeHtml = (help) => `<p class="help">${esc(help)}</p>`;

export function createMenu({ el, free = {}, pages, titles, credits = '', cards = [], looks = {}, on = {}, best = () => '', stickPress = 0.55 }) {
  let state = 'drive', page = null, at = 0, trail = [], pad = false, held = 0, wait = 0, shown = null;
  const rows = () => (typeof pages[page] === 'function' ? pages[page]() : []), isCards = () => cards.includes(page);
  const first = () => { const r = rows(), i = r.findIndex((x) => x.now && !x.off); return i >= 0 ? i : Math.max(0, r.findIndex((x) => !x.off)); };      // where the cursor stands when a page opens
  function show() {
    const kind = state === 'drive' ? '' : page === 'title' ? 'start' : page === 'keys' ? 'menu full' : free[page] ? 'menu free' : looks[page] ? `menu own ${page}` : isCards() ? 'menu deckpage' : 'menu';
    const fresh = shown !== state + page; shown = state + page; el.className = kind + (kind && fresh ? ' in' : ''); el.style.display = state === 'drive' ? 'none' : 'block'; if (state === 'drive') return;
    const r = rows(); at = Math.max(0, Math.min(at, r.length - 1)); const foot = (o) => footHtml(pad, { back: trail.length > 0, ...o }), only = () => foot({ pick: '' }).replace(/<b>(A|Enter)<\/b> /, '');
    el.innerHTML = page === 'title' ? titleHtml(r, at, { best: best(), pad }) : free[page] ? freeHtml(free[page]) : page === 'keys' ? keysHtml(only()) : page === 'credits' ? textHtml('Credits', credits, only()) : looks[page] ? looks[page](r, at, foot) : isCards() ? cardsHtml(titles[page] || page, r, at, foot()) : listHtml(titles[page] || page, r, at, foot());
  }
  const turn = (p, was) => { page = p; if (on.page) on.page(p, was); };
  const M = {
    get state() { return state; }, get page() { return page; }, get at() { return at; }, get paused() { return state === 'menu'; }, get driving() { return state === 'drive'; }, get fronts() { return state === 'start'; },
    // the start screens; path: the pages to go through at once (['play', 'sim', 'garage'] opens the garage, and Esc leads back through them)
    start(path = []) { const was = page; state = 'start'; trail = []; page = 'title'; for (const p of path) { trail.push([page, Math.max(0, rows().findIndex((r) => r.page === p))]); page = p; } at = first(); if (on.page) on.page(page, was); show(); },
    drive() { if (state === 'drive') return; const was = state; state = 'drive'; page = null; trail = []; show(); if (on.drive) on.drive(was); },
    open(p = 'pause') { if (state === 'menu') return; state = 'menu'; page = p; trail = []; at = first(); show(); if (on.pause) on.pause(); },
    to(p) { trail.push([page, at]); turn(p, page); at = first(); show(); },
    back() { if (!trail.length) { if (state === 'menu') M.drive(); return; } const was = page; let p; [p, at] = trail.pop(); turn(p, was); show(); },
    show, usePad(v) { if (pad !== v) { pad = v; if (state !== 'drive') show(); } },
    move(by) { const r = rows(), n = r.length; if (!n || r.every((x) => x.off)) return; let i = at; do i = (i + by + n) % n; while (r[i].off); if (i !== at) { at = i; show(); } },
    change(by) { const r = rows()[at]; if (r && r.change) { r.change(by); show(); if (on.change) on.change(); } },
    pick() { const r = rows()[at]; if (!r || r.off) return; if (r.page) M.to(r.page); else if (r.go) r.go(); else if (r.change) M.change(1); },
    // left and right: along the cards, or the value of a row
    aside(by) { if (isCards()) M.move(by); else M.change(by); },
    // a key while a screen shows; true: the menu took it, the game must not see it
    key(code, repeat = false) {
      if (state === 'drive') { if (code === 'Escape' && !repeat) { M.open(); return true; } return false; }
      if (/^F\d/.test(code)) return false;                      // (F5, F11: the browser's own)
      if (free[page]) { if (code === 'Escape' || code === 'Backspace') M.back(); else if (on.free) on.free(code, repeat); return true; }
      if (code === 'ArrowUp' || code === 'KeyW') M.move(-1); else if (code === 'ArrowDown' || code === 'KeyS') M.move(1);
      else if (code === 'ArrowLeft' || code === 'KeyA') M.aside(-1); else if (code === 'ArrowRight' || code === 'KeyD') M.aside(1);
      else if (repeat) return true; else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') M.pick(); else if (code === 'Escape' || code === 'Backspace') M.back();
      return true;
    },
    // the controller while a screen shows: p from controls.js' read(). Its menu button drives on from the pause; on the start screens it does nothing
    padStep(p, dt) {
      if (state === 'drive') return; const go = () => { if (state === 'menu') M.drive(); };
      if (free[page]) { for (const b of p.pressed) { if (b === 1) return M.back(); if (b === 9) return go(); if (b === 0 && on.free) on.free('Enter', false); } return; }
      for (const b of p.pressed) { if (b === 12) M.move(-1); else if (b === 13) M.move(1); else if (b === 14) M.aside(-1); else if (b === 15) M.aside(1); else if (b === 0) M.pick(); else if (b === 1) M.back(); else if (b === 9) go(); if (state === 'drive') return; }
      const n = p.nav || { x: 0, y: 0 }, dir = Math.abs(n.y) > stickPress ? (n.y > 0 ? 1 : -1) : Math.abs(n.x) > stickPress ? (n.x > 0 ? 2 : -2) : 0; wait -= dt;
      if (dir && (dir !== held || wait <= 0)) { wait = dir === held ? 0.12 : 0.4; if (Math.abs(dir) === 1) M.move(dir); else M.aside(dir / 2); } held = dir;
    },
    point(i, by, click) { const r = i == null ? null : rows()[i]; if (state === 'drive' || !r || r.off) return; if (i !== at) { at = i; show(); } if (click) { if (by) M.change(by); else M.pick(); } },
  };
  const from = (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null, i = e.target && e.target.dataset ? +e.target.dataset.by || 0 : 0; return [b && b.dataset.i != null ? +b.dataset.i : null, i, !!(b && b.dataset.back)]; };
  if (el.addEventListener) {
    el.addEventListener('mousemove', (e) => { if (state !== 'drive' && (e.movementX || e.movementY)) { const [i] = from(e); if (i != null && i !== at) M.point(i, 0, false); } });
    el.addEventListener('click', (e) => { const [i, by, back] = from(e); if (back) M.back(); else M.point(i, by, true); });
  }
  show();
  return M;
}
