// The missions in words: what stands at the top of the screen while one runs and when it is over, and the page that opens when the car stops in a gold box. All numbers come from
// missions.js; this only sets them out. The places' own words (what to do, what is said at the end) stand with them in missions/<world>.js.
import { esc, rowsHtml } from './menu.js';
import { fmtLap } from '../laps.js';
import { fmtTarget, MEDALS } from '../runs.js';
import { turnHtml } from './racehud.js';
import { place } from './story.js';
import { logoHtml } from './missionlogos.js';
import { CLASSES, inClass, rupees, timesOf, payOf, metresLeft, held, onMission, endOf } from '../missions.js';

export const RESULT_FOR = 9, NEAR = 70;      // s the result stays up; m from a gold box at which its name shows
const dot = (k, more = '') => `<i class="medal ${MEDALS[2 - k]}${more}"></i>`;      // (gold for the best pay)
export const far = (m) => (m == null ? '' : m >= 995 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
const gap = (s) => Math.abs(s).toFixed(1);
const name = (m, cls, plain = false) => `${esc(m.title)}${plain ? '' : `, class ${cls}`}`;      // (plain: the story asks for it, and there are no classes in it)

// can: a car the money reaches now ('Bodkin S'), under a result
// turn: the next turn of the way that is shown (routes.js next()) or null; sign: 'Wrong way' or 'Back to the way', on a lap over other roads
// P: the missions; s: metres round the lap; go: s since GO still to show; result: P.result while it stands; money: what is in the wallet
export function missionWords(P, { s = 0, me = null, go = 0, result = null, was = null, money = 0, again = '', bye = '', can = '', turn = null, sign = '', aim = '' } = {}) {
  if (held(P)) return `<div class="count">${Math.ceil(P.countdown)}</div><div class="what">${logoHtml(P.now.id)}${name(P.now, P.cls, P.patient)}<div class="aim">${esc(P.now.said || P.now.line)}</div></div>`;
  if (onMission(P)) {
    const late = P.times.findIndex((x) => P.t <= x), k = late < 0 && P.patient ? 2 : late, left = P.patient ? Infinity : P.times[2] - P.t, end = endOf(P), close = end && Math.hypot(end.x - me.x, end.y - me.y) < 40;
    const R = P.race, F = P.felt;      // (the story: your place in a race day, or how whoever sits beside you feels)
    return (sign ? `<div class="wrong">${sign}</div>` : go > 0 ? '<div class="count">Go</div>' : '') + `<div class="clock"><div class="cur">${R ? `${place(R.place)}<small>of ${R.of}</small>` : P.now.auto ? '' : fmtLap(P.t)}</div>`
      + `<div class="row">${R ? `${fmtLap(P.t)}${P.t > 4 ? `<b class="${R.gap > 0 && R.place === 1 ? 'ahead' : 'behind'}">${R.place === 1 ? `${gap(R.gap)} s ahead` : `${gap(R.gap)} s behind ${esc(R.who)}`}</b>` : ''}` : F ? `${dot(F.k)}${rupees(payOf(P.now, P.cls, F.k, P.carClass))}<b${F.n ? ' class="behind"' : ''}>${F.n ? `Gently. Frightened ${F.n === 1 ? 'once' : `${F.n} times`}` : 'Gently'}</b>` : P.now.auto ? '' : k < 0 ? '' : `${dot(k)}${rupees(payOf(P.now, P.cls, k, P.carClass))}${left < 10 ? `<b class="behind">${Math.ceil(left)} s left</b>` : P.patient && k === 2 ? '' : `<b>until ${fmtTarget(P.times[k])}</b>`}`}</div>`
      + (turn && !close ? turnHtml(turn) : '') + `${P.now.kind === 'round' ? `<div class="stops">Stop ${P.k + 1} of ${P.now.stops.length + 1}</div>` : ''}<div class="aim">${close ? (P.there ? 'Stand still' : esc(end.near || P.now.near)) : `${esc((end && end.where) || P.now.where)}<b>${far(metresLeft(P, s))}</b>`}</div></div>`;
  }
  if (result) {
    const r = result, m = r.mission, next = r.k > 0 ? r.k - 1 : r.k < 0 ? 2 : -1, less = CLASSES.indexOf(r.carClass) > CLASSES.indexOf(r.cls);
    return `<div class="result">${logoHtml(m.id)}<div class="name">${esc(m.title)}</div><div class="head">${r.place ? `${place(r.place)} of ${r.of}${r.pay ? `. ${esc(m.done)}` : ''}` : r.pay ? `${esc(m.done)}${r.patient ? '' : `, class ${r.cls}`}` : 'Out of time'}</div><div class="cur">${r.pay ? `+ ${rupees(r.pay)}` : 'No pay'}</div>`
      + (r.bonus ? `<div class="part"><span>First time, half as much again</span><b class="ahead">+ ${rupees(r.bonus)}</b></div>` : '')
      + (r.pay ? `<div class="part"><span>Time</span><b>${fmtLap(r.time)}</b><span>${was && r.time < was.t ? '<span class="ahead">best</span>' : ''}</span></div>` : '')
      + (r.place && !r.pay ? `<div class="aim">${r.pass === 1 ? 'Only the first place counts' : `${place(r.pass)} place is enough`}</div>` : '') + (r.felt ? `<div class="part"><span>For ${esc(r.felt)}</span><b></b><span></span></div>` : '')
      + (next >= 0 && !r.felt && !r.place ? `<div class="part"><span>For ${rupees(payOf(m, r.cls, next, r.carClass))}</span><b>${fmtTarget(r.times[next])}</b><span></span></div>` : '')
      + `<div class="part"><span>Your money</span><b class="sum">${rupees(money)}</b></div>${bye}${less && r.pay ? `<div class="aim">A class ${r.carClass} car earns a tenth in class ${r.cls}</div>` : ''}${can ? `<div class="aim can">You can buy the ${esc(can)} now</div>` : ''}${again ? `<button class="again">${again}: start again</button>` : ''}</div>`;
  }
  if (P.near) return P.armed ? `<div class="best">${name(P.near, P.cls, P.asks(P.near))}<b>Stop in the box</b></div>` : '';      // (after 'Not now': quiet until the car has been out of it)
  const close = (m) => Math.hypot(m.box.x - me.x, m.box.y - me.y) < NEAR, by = me && (P.goal ? close(P.goal) && P.goal : P.list.find((m) => P.shows(m) && close(m))); if (by) return `<div class="best">${name(by, P.cls, P.asks(by))}<b>Stop in the gold box</b></div>`;
  if (!P.goal) { const [a, b] = aim.split('|'); return aim ? `<div class="best">${esc(a)}<b>${esc(b || '')}</b></div>` : ''; } const m = metresLeft(P, s); return `<div class="best">${name(P.goal, P.cls, P.asks(P.goal))}<b>${far(m)}</b></div>${turn ? turnHtml(turn) : ''}`;
}

// the three times of a mission and what each pays, as lines. best: { t, rs } or null
export const payHtml = (m, cls, { easy = true, carClass = 'A', best = null } = {}) => timesOf(m, cls, easy).map((t, k) => `<p class="pay">${dot(k, best && best.t <= t ? '' : ' open')}<span>${k ? 'up to' : 'within'} ${fmtTarget(t)}</span><b>${rupees(payOf(m, cls, k, carClass))}</b></p>`).join('');
export const against = (cls, carClass) => { const d = CLASSES.indexOf(carClass) - CLASSES.indexOf(cls); return d > 0 ? 'That earns a tenth here.' : d < 0 ? `These times are made for class ${cls} cars.` : ''; };
export const firstHtml = '<p class="first">The first time you do it in this class it pays half as much again.</p>';
// a class that is not open yet: what opens it, and what the first car for it costs ('Rs 90,000')
export const lockHtml = (cls, from) => `<p class="lock">Opens when you own a class ${cls} car.${from ? ` The first one costs ${from}.` : ''}</p>`;
// the page over the road, when the car has stopped in a start box. lock: lockHtml for a class that is not open yet
export function missionHtml(m, cls, rows, at, { easy = true, car = '', carClass = 'A', best = null, money = 0, foot = '', lock = '', first = false } = {}) {
  const r = rows[at];
  return `<div class="side"><div class="named">${logoHtml(m.id)}<h2>${esc(m.title)}</h2></div><p class="where">${esc(m.line)}</p><h3${lock ? ' class="shut"' : ''}>Class ${cls}</h3><div class="pays">${payHtml(m, cls, { easy, carClass, best })}</div>
<div class="about">${lock || `${first ? firstHtml : ''}<p>${best ? `Your best is ${fmtLap(best.t)}. ` : ''}You drive the ${esc(car)}, class ${carClass}. ${against(cls, carClass)}</p>`}</div>${rowsHtml(rows, at)}<p class="note">${r && r.note ? esc(r.note) : ''}</p><p class="purse">Your money <b>${rupees(money)}</b></p>${foot}</div>`;
}
