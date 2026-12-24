// Paint, in the garage (Dec 24: "Start the paint"): the page beside the car on the ring, and the row that leads to it. Every colour shows on the car at once and is kept
// for that car alone; there is nothing to confirm. The colours and how they get on the car: paint.js. main.js says which car it is and paints it. test/paint.mjs
//   the ready colours as swatches (a click), or the arrows on "Colour"; Tone, Strength and Brightness mix one of your own out of whatever is on the car
import { esc } from './menu.js';
import { COLOURS, paintLook, paintOf, mixOf, ownOf, own, unmixed, mixed, rgbOf, hexOf, cardColour, FIRST } from '../paint.js';

// what the arrows go through: the first colour, the ready ones, and the one mixed for this car if there is one
export const paints = (car) => [null, ...COLOURS.map((c) => c.id), ...(mixOf(car) ? [mixOf(car)] : [])];
export const paintName = (car) => { const l = paintLook(paintOf(car)); return l ? l.title : 'Its first colour'; };
// the colour as it is mixed: [tone, strength, brightness]. first: the first colour of a car that is not in the list ('#rrggbb')
export const mixNow = (car, first = '') => ownOf(paintOf(car)) || unmixed(rgbOf(cardColour(car) || first || '#808080')).map(Math.round);
const PART = { tone: [0, 360, 5], strength: [1, 100, 5], bright: [2, 100, 5] };      // which number, up to, a press of an arrow
// share: 0 to 1 along the bar. (A grey has no tone: turning the tone gives it some strength, or nothing would be seen)
export function mixTo(car, part, share, first) { const m = mixNow(car, first), [i, most] = PART[part]; m[i] = part === 'tone' ? Math.min(359, share * most) : share * most; if (part === 'tone' && m[1] < 15) m[1] = 60; if (part !== 'bright' && m[2] < 12) m[2] = 35; return own(...m); }
export function mixBy(car, part, by, first) { const m = mixNow(car, first), [i, most, step] = PART[part], at = Math.round(m[i] / step) * step + by * step; return mixTo(car, part, (part === 'tone' ? (at + 360) % 360 : Math.max(0, Math.min(most, at))) / most, first); }

// put(paint): on the car and kept. first: as above. The row in the garage, and the rows of the page
export const paintRow = (car, put) => ({ label: 'Paint', value: () => paintName(car), change: (by) => put(turn(car, by)), page: 'paint', note: 'Another colour for this car, or one you mix yourself' });
const turn = (car, by) => { const l = paints(car), n = l.length; return l[(Math.max(0, l.indexOf(paintOf(car))) + by + n) % n]; };
export function paintRows(car, put, back, first = '') {
  const bar = (label, part, note) => ({ label, mix: part, change: (by) => put(mixBy(car, part, by, first)), go() {}, note });      // (Enter does nothing on a bar)
  return [{ label: 'Colour', value: () => paintName(car), change: (by) => put(turn(car, by)), note: 'Kept for this car' },
    bar('Tone', 'tone', 'Your own colour: from red through yellow, green and blue'), bar('Strength', 'strength', 'Your own colour: from grey to full'), bar('Brightness', 'bright', 'Your own colour: from black to bright'),
    { label: 'Back to its first colour', go: () => put(null), note: 'As the car came' }, { label: 'Done', go: back, now: true, big: true }];
}
// along each bar: what the colour would be there
function run(car, part, first) { const m = mixNow(car, first), [i, most] = PART[part], n = part === 'tone' ? 12 : 4; return Array.from({ length: n + 1 }, (_, k) => { const q = m.slice(); q[i] = Math.min(part === 'tone' ? 359.9 : 100, most * k / n); if (part === 'tone') { q[1] = 85; q[2] = 85; } return hexOf(mixed(...q)); }).join(','); }
export function paintHtml(car, title, rows, at, { foot = '', ring = '', first = '' } = {}) {
  const now = paintOf(car), m = mixNow(car, first), r = rows[at], cell = (p, hex, name) => `<button data-paint="${esc(p || '')}" title="${esc(name)}"${p === now ? ' class="at"' : ''} style="background:${esc(hex)}"></button>`, mix = mixOf(car);
  const part = (x) => `<span class="mix" data-mix="${x}" style="background:linear-gradient(90deg,${run(car, x, first)})"><i style="left:${(100 * m[PART[x][0]] / PART[x][1]).toFixed(1)}%"></i></span>`;
  return `<div class="spec"><h2>Paint</h2><p class="line">${esc(title)}</p><div class="swatches">${cell(null, FIRST[car] || first || '#808080', 'Its first colour')}${COLOURS.map((c) => cell(c.id, c.hex, c.title)).join('')}${mix ? cell(mix, paintLook(mix).hex, 'Your own') : ''}</div>
<div class="rows" role="menu">${rows.map((x, i) => `<button role="menuitem" data-i="${i}"${i === at ? ' aria-current="true"' : ''} class="${[i === at ? 'at' : '', x.big ? 'big' : ''].filter(Boolean).join(' ')}"><span>${esc(x.label)}</span>${x.mix ? part(x.mix) : x.value ? `<span class="v"><i data-by="-1">‹</i><em>${esc(x.value())}</em><i data-by="1">›</i></span>` : ''}</button>`).join('')}</div><p class="note">${r && r.note ? esc(r.note) : ''}</p>${foot}</div>${ring ? `<p class="ring">${esc(ring)}</p>` : ''}`;
}
// the mouse on the page: a click on a swatch, and a pull along a bar. on(): is the page there; put as above; mix(part, share)
export function wirePaint(el, { on, put, mix }) {
  let held = null; const near = (e, q) => (e.target && e.target.closest ? e.target.closest(q) : null);
  const pull = (e) => { const b = el.querySelector(`[data-mix="${held}"]`); if (!b) return; const r = b.getBoundingClientRect(); if (r.width) mix(held, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
  el.addEventListener('pointerdown', (e) => { if (!on()) return; const b = near(e, '[data-mix]'); if (b) { held = b.dataset.mix; pull(e); e.preventDefault(); } });
  addEventListener('pointermove', (e) => { if (held && on()) pull(e); }); addEventListener('pointerup', () => { held = null; });
  el.addEventListener('click', (e) => { const b = on() && near(e, '[data-paint]'); if (b) put(b.dataset.paint || null); });
}
