// The start screen and the pause menu (Esc). One list at the left, the game itself behind it: the world is never covered by a
// picture. Works with the keys, the mouse and a controller. What the rows do is main.js' business (pages: name -> () => rows).
//   a row: { label, value?: () => text, go?: () => {}, change?: (by) => {}, page?: name, note?: text }
// state: 'start' (the start screen: the car waits, everything else moves), 'drive', 'menu' (time stands still)
import { LIST } from './keys.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const startHtml = ({ best = '', pad = false } = {}) => `<div class="start"><h1>Peregrine</h1><p class="go">Press any key to drive</p>
<p class="how">${pad ? '<b>Triggers</b> to go and stop <b>Left stick</b> to steer <b>Menu</b> for everything else' : '<b>W A S D</b> or the arrows to drive <b>Esc</b> for everything else'}</p>${best ? `<p class="best">Your best lap ${esc(best)}</p>` : ''}</div>`;
export const listHtml = (title, rows, at, facts = null) => `<div class="panel"><h2>${esc(title)}</h2><div class="rows" role="menu">${rows.map((r, i) =>
  `<button role="menuitem" data-i="${i}" class="${i === at ? 'at' : ''}"${i === at ? ' aria-current="true"' : ''}><span>${esc(r.label)}</span>${r.value ? `<span class="v">${r.change ? '<i data-by="-1">‹</i>' : ''}<em>${esc(r.value())}</em>${r.change ? '<i data-by="1">›</i>' : ''}</span>` : ''}</button>`).join('')}</div>${rows[at] && rows[at].note ? `<p class="note">${esc(rows[at].note)}</p>` : '<p class="note"></p>'}${facts ? `<dl>${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div>`;
export const keysHtml = () => `<div class="panel wide two"><h2>Keys and controller</h2><div class="keys">${LIST.map(([head, rows]) => `<section><h3>${esc(head)}</h3>${rows.map(([w, k, p]) => `<div><span>${esc(w)}</span><b>${esc(k)}</b><span>${esc(p)}</span></div>`).join('')}</section>`).join('')}</div><p class="note">Esc to go back</p></div>`;
export const textHtml = (title, html) => `<div class="panel wide"><h2>${esc(title)}</h2><div class="text">${html}</div><p class="note">Esc to go back</p></div>`;

// free: pages with no list, where the keys go to on.free(code) and the picture is what matters (the photo stop); { name: the line of help under it }
export const freeHtml = (help) => `<p class="help">${esc(help)}</p>`;

export function createMenu({ el, free = {}, pages, titles, credits = '', on = {}, facts = {}, best = () => '', stickPress = 0.55 }) {
  let state = 'drive', page = null, at = 0, trail = [], pad = false, held = 0, wait = 0;
  const rows = () => (typeof pages[page] === 'function' ? pages[page]() : []);
  function show() {
    el.className = state === 'drive' ? '' : state === 'menu' && page === 'keys' ? 'menu full' : state === 'menu' && free[page] ? 'menu free' : state === 'menu' && facts[page] ? 'menu side' : state; el.style.display = state === 'drive' ? 'none' : 'block';
    if (state === 'start') el.innerHTML = startHtml({ best: best(), pad });
    else if (state === 'menu') { const r = rows(); at = Math.max(0, Math.min(at, r.length - 1)); el.innerHTML = free[page] ? freeHtml(free[page]) : page === 'keys' ? keysHtml() : page === 'credits' ? textHtml('Credits', credits) : listHtml(titles[page] || page, r, at, facts[page] ? facts[page]() : null); }
  }
  const M = {
    get state() { return state; }, get page() { return page; }, get at() { return at; }, get paused() { return state === 'menu'; }, get driving() { return state === 'drive'; },
    start() { state = 'start'; show(); },
    drive() { if (state === 'drive') return; const was = state; state = 'drive'; page = null; trail = []; show(); if (on.drive) on.drive(was); },
    open(p = 'pause') { if (state === 'menu') return; state = 'menu'; page = p; at = 0; trail = []; show(); if (on.pause) on.pause(); },
    to(p) { trail.push([page, at]); const was = page; page = p; at = 0; if (on.page) on.page(p, was); show(); },
    back() { if (!trail.length) return M.drive(); const was = page; [page, at] = trail.pop(); if (on.page) on.page(page, was); show(); },
    show, usePad(v) { if (pad !== v) { pad = v; if (state === 'start') show(); } },
    move(by) { const n = rows().length; if (n) { at = (at + by + n) % n; show(); } },
    change(by) { const r = rows()[at]; if (r && r.change) { r.change(by); show(); if (on.change) on.change(); } },
    pick() { const r = rows()[at]; if (!r) return; if (r.page) M.to(r.page); else if (r.go) r.go(); else if (r.change) M.change(1); },
    // a key while the menu shows; true: the menu took it, the game must not see it
    key(code, repeat = false) {
      if (state === 'drive') { if ((code === 'Escape') && !repeat) { M.open(); return true; } return false; }
      if (state === 'start') { if (repeat || /^(Meta|Alt|Control|Caps|F\d)/.test(code)) return false; if (code === 'Escape') { M.open(); return true; } M.drive(); return code === 'Enter' || code === 'NumpadEnter'; }
      if (free[page]) { if (code === 'Escape' || code === 'Backspace') M.back(); else if (on.free) on.free(code, repeat); return code !== 'KeyF' && code !== 'F11'; }
      if (code === 'ArrowUp' || code === 'KeyW') M.move(-1); else if (code === 'ArrowDown' || code === 'KeyS') M.move(1);
      else if (code === 'ArrowLeft' || code === 'KeyA') M.change(-1); else if (code === 'ArrowRight' || code === 'KeyD') M.change(1);
      else if (repeat) return true; else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') M.pick(); else if (code === 'Escape' || code === 'Backspace') M.back();
      return code !== 'KeyF' && code !== 'F11';
    },
    // the controller while the menu shows: p from controls.js' read()
    padStep(p, dt) {
      if (state === 'start') { if (p.pressed.includes(9)) M.open(); else if (p.busy) M.drive(); return; }
      if (state !== 'menu') return;
      if (free[page]) { for (const b of p.pressed) { if (b === 1) return M.back(); if (b === 9) return M.drive(); if (b === 0 && on.free) on.free('Enter', false); } return; }
      for (const b of p.pressed) { if (b === 12) M.move(-1); else if (b === 13) M.move(1); else if (b === 14) M.change(-1); else if (b === 15) M.change(1); else if (b === 0) M.pick(); else if (b === 1) M.back(); else if (b === 9) M.drive(); if (state !== 'menu') return; }
      const n = p.nav || { x: 0, y: 0 }, dir = Math.abs(n.y) > stickPress ? (n.y > 0 ? 1 : -1) : Math.abs(n.x) > stickPress ? (n.x > 0 ? 2 : -2) : 0; wait -= dt;
      if (dir && (dir !== held || wait <= 0)) { wait = dir === held ? 0.12 : 0.4; if (Math.abs(dir) === 1) M.move(dir); else M.change(dir / 2); } held = dir;
    },
    point(i, by, click) { if (state === 'start') { if (click) M.drive(); return; } if (i == null) return; if (i !== at) { at = i; show(); } if (click) { if (by) M.change(by); else M.pick(); } },
  };
  const from = (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null, i = e.target && e.target.dataset ? +e.target.dataset.by || 0 : 0; return [b ? +b.dataset.i : null, i]; };
  if (el.addEventListener) {
    el.addEventListener('mousemove', (e) => { if (state === 'menu' && (e.movementX || e.movementY)) { const [i] = from(e); if (i != null && i !== at) M.point(i, 0, false); } });
    el.addEventListener('click', (e) => { const [i, by] = from(e); M.point(i, by, true); });
  }
  show();
  return M;
}
