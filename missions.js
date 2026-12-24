// Missions and money (Dec 24): places on the road that you drive to. You stop in a gold box, the mission's page opens, and from GO the clock decides the pay. The mission is over when
// the work is done (a lap driven, a passenger set down, the car parked) or when the time is up. Crashes cost nothing. Plain logic (tested in Node): what is drawn is missionboxes.js,
// what is written on the screen ui/missionhud.js, where everything stands and how long it may take missions/<world>.js.
// Every mission comes in three classes, A (the start), B and C (the top): the same work with less time. A car's class is its power, by one rule for all of them.
import { createLaps, setRun, stepLaps, startLaps, cancelLaps } from './laps.js';

export const CLASSES = ['A', 'B', 'C'];
export const RULE = {
  from: { B: 350, C: 600 },                        // hp at which a class begins (A: everything below)
  pay: { A: 10000, B: 30000, C: 80000 },           // Rs, the most a mission of a class pays; a mission's own share of it stands in the world's file
  share: [1, 0.7, 0.4], round: 100,                // for its three times, the quickest first; a sum is a round one
  above: 0.1,                                      // a car above the mission's class earns this much of it
  real: 1.12,                                      // the times are for easy driving; the real physics gets this much longer
  countdown: 3, slow: 1.2, stay: 0.4, still: 0.6,  // s; standing: under this many m/s; s in a start box until its page opens; s at the end of the work
};
export const powerOf = (spec) => Math.max(...spec.torqueCurve.map(([r, t]) => t * r * 2 * Math.PI / 60)) / 745.7;
export const classOf = (spec) => { const p = powerOf(spec); return p >= RULE.from.C ? 'C' : p >= RULE.from.B ? 'B' : 'A'; };
export const rupees = (n) => `Rs ${Math.round(n).toLocaleString('en-US')}`;

// a box on the ground: { s (m round the lap), d (m left of the road's middle), long, wide, turn (degrees from the road's way, left +) } or { home: [u, v, turn], long, wide }, in the directions of the yard at the house (homestead.js) -> with its place in the world
function boxAt(track, b) {
  const P = track.points, n = P.length, p = P[((Math.round(b.s || 0) % n) + n) % n];      // (as placeOnGrid counts)
  if (b.home) { const H = track.home, [x, y] = H.toWorld(b.home[0], b.home[1]); return { ...b, s: H.s, x, y, yaw: Math.atan2(H.axes.uy, H.axes.ux) + (b.home[2] || 0) * Math.PI / 180 }; }
  return { ...b, x: p.x - Math.sin(p.heading) * b.d, y: p.y + Math.cos(p.heading) * b.d, yaw: p.heading + (b.turn || 0) * Math.PI / 180 };
}
// the world's list -> missions with their boxes in the world. to: the box where the work ends (a list of three: one for each class); none: a lap
export function makeMissions(list, track) {
  return list.filter((m) => track.home || ![].concat(m.to || []).some((b) => b.home)).map((m) => { const to = m.to && [].concat(m.to).map((b) => boxAt(track, b)); return { ...m, box: boxAt(track, m.box), to: to ? Object.fromEntries(CLASSES.map((c, i) => [c, to[i] || to[0]])) : null }; });
}
// where the middle of a car is in a box: metres along it and to its left
const inside = (b, x, y) => { const dx = x - b.x, dy = y - b.y, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [dx * c + dy * s, -dx * s + dy * c]; };
export const holds = (b, me) => { const [u, v] = inside(b, me.x, me.y); return Math.abs(u) < b.long / 2 && Math.abs(v) < b.wide / 2; };
// parked: all four corners of the car in the box. me.half: { length, width, centre (m the body's middle is ahead of the car's place) }
export function parked(b, me) {
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw), H = me.half; return [1, -1].every((f) => [1, -1].every((g) => { const a = (H.centre || 0) + f * H.length, w = g * H.width; return holds(b, { x: me.x + c * a - s * w, y: me.y + s * a + c * w }); }));
}

// what a mission pays: its three times (s) for a class, and the money for a time. carClass: of the car that is driven
export const timesOf = (m, cls, easy = true) => m.times[cls].map((t) => Math.round(t * (easy ? 1 : RULE.real)));
export const payOf = (m, cls, k, carClass = cls) => (k < 0 ? 0 : Math.round(RULE.pay[cls] * m.pay * RULE.share[k] * (CLASSES.indexOf(carClass) > CLASSES.indexOf(cls) ? RULE.above : 1) / RULE.round) * RULE.round);
export const placeOfTime = (times, t) => times.findIndex((x) => t <= x);      // 0 the best pay, 2 the least; -1 too late

// ---------- the drive. phase: 'free' (boxes wait on the road), 'count' (3, 2, 1, the car held), 'run' (the clock runs)
export function createMissions({ list, L, start }) {
  return { list, L, phase: 'free', now: null, cls: 'A', times: null, easy: true, carClass: 'A', t: 0, countdown: 0, near: null, armed: false, wait: 0, still: 0, there: false, goal: null, lap: createLaps(L, start), result: null };
}
export const onMission = (P) => P.phase !== 'free';
export const held = (P) => P.phase === 'count';
// the work ends at this box (null: at the line, after a lap)
export const endOf = (P) => (P.now && P.now.to ? P.now.to[P.cls] : null);
export function startMission(P, m, { cls, easy, carClass }) {
  Object.assign(P, { now: m, cls, easy, carClass, times: timesOf(m, cls, easy), phase: 'count', countdown: RULE.countdown, t: 0, still: 0, there: false, near: null, armed: false, goal: null, result: null });
  if (!m.to) { setRun(P.lap, { id: 'lap', from: m.start.s, len: P.L }); startLaps(P.lap); P.lap.countdown = 0; P.lap.running = true; }      // (its rule for a whole lap, driven in order, is the time laps' own: laps.js)
}
export function stopMission(P) { cancelLaps(P.lap); Object.assign(P, { phase: 'free', now: null, near: null, armed: false, wait: 0, still: 0, there: false }); }
const over = (P, k) => { P.result = { mission: P.now, cls: P.cls, easy: P.easy, carClass: P.carClass, time: P.t, k, pay: payOf(P.now, P.cls, k, P.carClass), times: P.times }; stopMission(P); return P.result.pay ? 'done' : 'late'; };

// one step of the physics. me: { x, y, yaw, speed, s (m round the lap), half }
// -> 'offer' (the car stands in a start box: P.near), 'go', 'done' or 'late' (P.result), or null
export function stepMissions(P, me, dt) {
  if (P.phase === 'free') {
    P.near = P.list.find((m) => holds(m.box, me)) || null; if (!P.near) { P.armed = true; P.wait = 0; return null; }
    if (P.goal === P.near) P.goal = null; P.wait = P.armed && me.speed < RULE.slow ? P.wait + dt : 0; if (P.wait < RULE.stay) return null;
    P.armed = false; P.wait = 0; return 'offer';                       // (once: it asks again when the car has been out of the box)
  }
  if (P.phase === 'count') { P.countdown -= dt; if (P.countdown > 0) return null; P.phase = 'run'; return 'go'; }
  P.t += dt; const b = endOf(P);
  if (!b) { if (stepLaps(P.lap, me.s, dt) === 'lap') return over(P, placeOfTime(P.times, P.t)); }
  else { P.there = P.now.kind === 'park' ? parked(b, me) : holds(b, me); P.still = P.there && me.speed < RULE.slow ? P.still + dt : 0; if (P.still >= RULE.still) return over(P, placeOfTime(P.times, P.t)); }
  return P.t > P.times[2] ? over(P, -1) : null;
}
// metres round the lap to the next box, the shorter way; a lap: what is left of it
export function metresLeft(P, s) {
  const way = (to) => { const d = (((to - s) % P.L) + P.L) % P.L; return Math.min(d, P.L - d); };
  if (P.phase === 'free') return P.goal ? way(P.goal.box.s) : null; if (P.now.to) return way(endOf(P).s); return P.lap.u == null || P.lap.u > P.L - 60 ? (P.lap.next ? P.L - (P.lap.u ?? 0) : P.L) : P.L - P.lap.u;
}

// ---------- the wallet: the money and the best of every mission, kept in the browser (localStorage 'peregrine.wallet'). Two pages of the game open at once share it
export const WALLET = 'peregrine.wallet';
const whole = (x) => Number.isSafeInteger(x) && x >= 0;
export function createWallet(store = () => localStorage) {
  let W = { rs: 0, best: {} };
  const read = () => { try { const o = JSON.parse(store().getItem(WALLET)); if (o && whole(o.rs)) W = { rs: o.rs, best: Object.fromEntries(Object.entries(o.best || {}).filter(([, b]) => b && b.t > 0 && whole(b.rs))) }; } catch { /* storage blocked, or not ours: what this page knows stands */ } return W; }; read();
  const save = () => { try { store().setItem(WALLET, JSON.stringify(W)); } catch { /* storage blocked: it lasts until the page is closed */ } };
  const key = (id, cls, easy) => `${id}.${cls}${easy ? '' : '.real'}`;
  return {
    get rs() { return W.rs; }, best: (id, cls, easy) => W.best[key(id, cls, easy)] || null,
    // a mission's result: the money goes in. -> the best there was before it
    add(r) {
      read(); const k = key(r.mission.id, r.cls, r.easy), was = W.best[k] || null; W.rs += r.pay; if (r.pay) W.best[k] = { t: +Math.min(r.time, was ? was.t : Infinity).toFixed(3), rs: Math.max(r.pay, was ? was.rs : 0) };
      save(); return was;
    },
    // money for something: all of it or nothing (shop.js). -> was there enough
    pay(rs) { read(); if (!whole(rs) || W.rs < rs) return false; W.rs -= rs; save(); return true; },
  };
}
