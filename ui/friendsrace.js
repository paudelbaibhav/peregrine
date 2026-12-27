// The words of a race between friends (friends/race.js, Dec 27): its rows in the menu, the question over the road, the clock with your place, the list of who is where, and the result.
import { esc } from './menu.js';
import { fmtLap } from '../laps.js';
import { turnHtml } from './racehud.js';
import { RACE, RULES } from '../friends/race.js';
export const RACE_TITLE = 'Race each other';
export const nth = (k) => `${k}${k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th'}`;
const km = (m) => `${(m / 1000).toFixed(1)} km`, gapText = (g) => (g == null ? '' : `${g < 0 ? '\u2212' : '+'}${Math.abs(g).toFixed(1)}`);
export const lapsText = (N) => (N.laps > 1 ? `, ${N.laps} laps` : ''), lengthOf = (N) => km(N.run.len * N.laps);
// which cars, and how they are driven, in words. titleOf(car id)
export const ruleText = (N, titleOf) => `${N.rule === 'car' ? `everybody in the ${titleOf(N.car)}` : N.rule === 'class' ? `class ${N.cls} cars` : 'any car'}, ${N.easy ? 'easy driving' : 'the real physics'}`, cap = (s) => s[0].toUpperCase() + s.slice(1);
const needs = (N, titleOf) => (N.rule === 'car' ? `This race is for the ${titleOf(N.car)}` : `This race is for class ${N.cls} cars`);

// ---------- the menu. S: what is picked { run (id), laps, rule }; me: { car, cls, easy }; act: { ask, start, join, leave, garage }
// the page 'Start a race'
export function raceRows(F, S, runs, me, act, titleOf, put) {
  const at = Math.max(0, runs.findIndex((r) => r.id === S.run)), run = runs[at], turn = (list, v, by) => list[(list.indexOf(v) + by + list.length) % list.length];
  return [{ label: 'Track', value: () => run.title, change: (by) => put({ run: runs[(at + by + runs.length) % runs.length].id }), note: `${at + 1} of ${runs.length}, ${run.line}. ${run.about || 'On the roads of the lap'}` },
    ...(run.id === 'lap' ? [{ label: 'Laps', value: () => String(S.laps), change: (by) => put({ laps: turn(RACE.laps, S.laps, by) }), note: `${km(run.len * S.laps)} in all` }] : []),
    { label: 'Cars', value: () => ({ class: `Class ${me.cls}`, car: 'The same car', any: 'Any car' })[S.rule], change: (by) => put({ rule: turn(RULES, S.rule, by) }), note: { class: `Every car of class ${me.cls}, the class of yours`, car: `Everybody in the ${titleOf(me.car)}, as you`, any: 'Whatever each of you drives. The quicker car has it easier' }[S.rule] },
    { label: 'Ask everybody', go: act.ask, now: true, note: `They see it on their screen and say yes. All drive with ${me.easy ? 'easy driving' : 'the real physics'}, as you do now` }];
}
// the row that belongs to a race wherever it is offered (the pause page, the friends page)
export function raceRow(F, act, titleOf) {
  const R = F.race, N = R && R.now; if (!N || N.phase === 'over') return [];
  if (N.phase === 'ask') { const n = R.ready.length, who = F.nameOf(N.owner), what = `${N.run.title}${lapsText(N)}, ${lengthOf(N)}. ${cap(ruleText(N, titleOf))}`;
    if (R.mine) return [{ label: 'Go to the start line', value: () => `${n} of ${F.size} in`, go: act.start, now: true, note: n > 1 ? `Everybody who is in goes to the grid, then 3, 2, 1. ${what}` : `Nobody else has said yes yet. ${what}` }, { label: 'Call the race off', go: act.leave }];
    if (R.in) return [{ label: 'Not in the race after all', go: act.leave, note: `${what}. ${who} starts it` }];
    return R.can ? [{ label: 'Join the race', go: act.join, now: true, note: `${who} asks for it. ${what}` }] : [{ label: 'Change car for the race', go: act.garage, note: `${needs(N, titleOf)}. ${what}` }]; }
  return R.in ? [{ label: 'Leave the race', go: act.leave, note: 'You drive on freely from here. The others go on' }] : [{ label: 'A race is on', value: () => N.run.title, note: 'You can join the next one. The cars in it drive through you' }];
}

// what stands for racing on the pause page and on the friends page: the race there is, or the way to a new one
export function raceMenu(F, act, titleOf) { const r = raceRow(F, act, titleOf); return r.length || !F.list().length ? r : [{ label: RACE_TITLE, page: 'race', note: 'One of the 14 tracks, the same start for all, and who is where all the way' }]; }

// ---------- over the road. key: what joins or starts, in words ('Enter', or 'Menu, then A')
export function raceWords(F, { go = 0, wrong = false, titleOf, key = 'Enter' } = {}) {
  const R = F.race, N = R && R.now; if (!N || !R.showing) return '';
  if (N.phase === 'ask') {
    if (R.hidden && !R.in) return ''; const n = R.ready.length, who = esc(F.nameOf(N.owner)), names = R.list().filter((q) => !q.you).map((q) => esc(q.name)), them = names.length ? `${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} in` : 'Nobody else has said yes yet';
    return `<div class="clock ask"><div class="head">${R.mine ? 'Your race' : `${who} asks for a race`}</div><div class="name">${esc(N.run.title)}${lapsText(N)}</div><div class="stops">${lengthOf(N)}, ${esc(ruleText(N, titleOf))}</div>`
      + (R.mine ? `<div class="stops">${them}</div>${n > 1 ? `<button class="again" data-race="start">${key}: go to the start line</button>` : ''}` : R.in ? `<div class="aim">You are in. ${who} starts it</div>` : R.can ? `<button class="again" data-race="join">${key}: join</button>` : `<div class="aim">${esc(needs(N, titleOf))}</div>`) + '</div>';
  }
  const L = R.list(), at = L.findIndex((q) => q.you), me = L[at], many = L.filter((q) => q.s !== 'out').length;
  if (N.phase === 'over') return `<div class="result race"><div class="head">${esc(N.run.title)}${lapsText(N)}</div>${me && me.s === 'done' ? `<div class="cur">${nth(at + 1)}</div>` : ''}${L.map((q, i) => { const first = L[0].time; return `<div class="part${q.you ? ' you' : ''}"><span>${q.s === 'done' ? `${i + 1}. ` : ''}${esc(q.name)}</span><b>${q.s === 'done' ? fmtLap(q.time) : ''}</b><span>${q.s !== 'done' ? (q.s === 'out' ? 'left' : 'not finished') : i ? `+${(q.time - first).toFixed(1)}` : ''}</span></div>`; }).join('')}</div>`;
  if (!R.in || !me) return '';
  if (N.phase === 'grid') { const t = R.togo, slow = t == null ? L.filter((q) => !q.set && !q.you && q.s === 'run').map((q) => esc(q.name)) : []; return t == null || t > 3 ? `<div class="what">${esc(N.run.title)}${lapsText(N)}<div class="aim">You start ${nth(N.grid.indexOf(R.pid) + 1)} of ${N.grid.length}</div>${slow.length && me.set ? `<div class="aim">Waiting for ${slow.join(', ')}</div>` : ''}</div>` : `<div class="count">${Math.max(1, Math.ceil(t))}</div>`; }
  if (me.s === 'done') { const e = R.ends; return `<div class="result race"><div class="head">You finished ${nth(at + 1)} of ${L.length}</div><div class="cur">${fmtLap(me.time)}</div><div class="row">${L.some((q) => q.s === 'run') ? `Still on the way: ${L.filter((q) => q.s === 'run').map((q) => esc(q.name)).join(', ')}` : ''}</div>${e != null && e < 60 ? `<div class="aim">The race closes in<b>${Math.max(0, Math.ceil(e))} s</b></div>` : ''}</div>`; }
  const W = N.W, turn = !R.lost && W.next(), left = R.metres, e = R.ends, lap = N.laps > 1 ? `<div class="aim">Lap<b>${me.lap} of ${N.laps}</b></div>` : '';
  return (R.lost ? '<div class="wrong">Back to the track</div>' : wrong ? '<div class="wrong">Wrong way</div>' : go > 0 ? '<div class="count">Go</div>' : '') + `<div class="clock"><div class="cur">${fmtLap(R.time).slice(0, -2)}</div><div class="row"><b>${nth(at + 1)}</b>of ${many}</div>${lap}${turn && turn.side ? turnHtml(turn) : ''}`
    + (left < 300 ? `<div class="aim">Finish<b>${Math.ceil(left / 10) * 10} m</b></div>` : '') + (e != null ? `<div class="aim">The race closes in<b>${Math.max(0, Math.ceil(e))} s</b></div>` : '') + '</div>';
}
// the list at the side while the race runs: place, name, how far ahead (a minus) or behind, in seconds
export function placesWords(F) {
  const R = F.race, N = R && R.now; if (!N || !R.in || N.phase !== 'run') return '';
  return R.list().map((q, i) => `<div class="${[q.you ? 'you' : '', q.s === 'out' ? 'out' : ''].filter(Boolean).join(' ')}"><i>${q.s === 'out' ? '' : i + 1}</i><span>${esc(q.name)}</span><b>${q.s === 'done' ? 'finished' : q.s === 'out' ? 'left' : q.you ? '' : gapText(q.gap)}</b></div>`).join('');
}
