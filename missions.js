// Missions and money (Dec 24): places on the road that you drive to. You stop in a gold box, the mission's page opens, and from GO the clock decides the pay. The mission is over when
// the work is done (a lap driven, a passenger set down, the car parked) or when the time is up. Crashes cost nothing. Plain logic (tested in Node): what is drawn is missionboxes.js,
// what is written on the screen ui/missionhud.js, where everything stands and how long it may take missions/<world>.js.
// Every mission comes in three classes, A (the start), B and C (the top): the same work with less time. A car's class is its power, by one rule for all of them.
import { createLaps, setRun, stepLaps, startLaps, cancelLaps } from './laps.js';
import { makeRoute } from './routes.js';
import { createWayfinder } from './wayfind.js';
import { laneOf } from './track.js';

export const CLASSES = ['A', 'B', 'C'];
// is a mission there in a class? (from: the class it comes with; a later class has all of the ones before; tale: a drive that only the story has, story/drives.js, in none)
export const inClass = (m, cls) => !m.tale && CLASSES.indexOf(cls) >= CLASSES.indexOf(m.from || 'A');
export const RULE = {
  from: { B: 350, C: 600 },                        // hp at which a class begins (A: everything below)
  pay: { A: 10000, B: 30000, C: 80000 },           // Rs, the most a mission of a class pays; a mission's own share of it stands in the world's file
  share: [1, 0.7, 0.4], round: 100,                // for its three times, the quickest first; a sum is a round one
  above: 0.1,                                      // a car above the mission's class earns this much of it
  first: 0.5,                                      // more, once, the first time a mission is done in a class
  real: 1.12,                                      // the times are for easy driving; the real physics gets this much longer
  countdown: 3, slow: 1.2, stay: 0.4, still: 0.6,  // s; standing: under this many m/s; s in a start box until its page opens; s at the end of the work
};
export const powerOf = (spec) => Math.max(...spec.torqueCurve.map(([r, t]) => t * r * 2 * Math.PI / 60)) / 745.7;
export const classOf = (spec) => { const p = powerOf(spec); return p >= RULE.from.C ? 'C' : p >= RULE.from.B ? 'B' : 'A'; };
export const rupees = (n) => `Rs ${Math.round(n).toLocaleString('en-US')}`;

// a box on a road past the lap: { on: the road's name, m (along it), d (m left of the way it is driven; none: the left lane, as in Nepal), long, wide, turn } (the way it is driven comes with it: yaw)
// a box on the ground: { s (m round the lap), d (m left of the road's middle), long, wide, turn (degrees from the road's way, left +) } or { home: [u, v, turn], long, wide }, in the directions of the yard at the house (homestead.js) -> with its place in the world
function boxAt(track, b, finder = null, yaw = null) {
  if (b.on) {
    const q = finder.spot(b.on, b.m), p = q.R.points[q.i], lap = q.R === track, long = b.long || 9, wide = b.wide || Math.min(4.4, 2 * (lap ? 4 : q.R.K.half) - 0.4), d = b.d ?? (lap ? 2.4 : Math.min(laneOf(q.R), q.R.K.half - wide / 2 - 0.1)), back = yaw != null && Math.cos(yaw - p.heading) < 0, h = p.heading + (back ? Math.PI : 0);
    return { ...b, ...q, s: lap ? p.s : null, d, hint: (lap ? 0 : q.R.base) + q.i, x: p.x - Math.sin(h) * d, y: p.y + Math.cos(h) * d, yaw: h + (b.turn || 0) * Math.PI / 180, long, wide };
  }
  const P = track.points, n = P.length, p = P[((Math.round(b.s || 0) % n) + n) % n];      // (as placeOnGrid counts)
  if (b.home) { const H = track.home, [x, y] = H.toWorld(b.home[0], b.home[1]); return { ...b, hint: H.i, s: H.s, R: track, i: nearest(track, H.s), x, y, yaw: Math.atan2(H.axes.uy, H.axes.ux) + (b.home[2] || 0) * Math.PI / 180 }; }
  return { ...b, R: track, i: ((Math.round(b.s || 0) % n) + n) % n, x: p.x - Math.sin(p.heading) * b.d, y: p.y + Math.cos(p.heading) * b.d, yaw: p.heading + (b.turn || 0) * Math.PI / 180 };
}
const nearest = (track, s) => { let b = 0; track.points.forEach((p, i) => { if (Math.abs(p.s - s) < Math.abs(track.points[b].s - s)) b = i; }); return b; };
// the world's list -> missions with their boxes in the world. to: the box where the work ends (a list of three: one for each class); stops: boxes on the way there, in their order (pass: driving through is
// enough; none pass: a round); loop: a lap over other roads, a way like a track's (routes.js: via, to; or places: spots it goes through) -> route; none of them: a lap of the world's own. way: the road from box to box as it is shown (wayfind.js)
export function makeMissions(list, track, finder = createWayfinder(track)) {
  const here = (b) => !b || (b.on ? b.on === 'today' || !!(track.net && track.net.byName[b.on]) : !b.home || !!track.home), spot = (b) => (b.on ? finder.spot(b.on, b.m) : (({ R, i }) => ({ R, i }))(boxAt(track, b)));
  return list.filter((m) => [m.box, ...(m.stops || []), ...[].concat(m.to || [])].every(here)).map((m) => {
    if (m.loop) { const route = m.loop.places ? finder.way(m.loop.places.map(([on, q]) => finder.spot(on, q)), { id: `m.${m.id}`, title: m.title }) : makeRoute(track, { id: `m.${m.id}`, title: m.title, from: [m.box.on, m.box.m], via: m.loop.via, to: m.loop.to, whole: m.loop.whole }), box = boxAt(track, m.box, finder, route.points[0].yaw); return { ...m, box, route, way: route, stops: [], to: null }; }
    const ends = [].concat(m.to || []), places = ends.length ? [m.box, ...(m.stops || []), ends[0]].map(spot) : null, way = places && finder.way(places), at = [];      // (at: which point of the way each place is)
    if (way) for (const [k, q] of places.entries()) { let d = Infinity; at[k] = at[k - 1] || 0; for (let i = at[k]; i < way.points.length; i++) { const p = way.points[i], e = p.R === q.R ? Math.abs(p.i - q.i) : Infinity; if (e < d) { d = e; at[k] = i; if (!e) break; } } }
    const yawAt = (k) => (way ? way.points[at[k]].yaw : null);
    const E = places && ends.map((b) => boxAt(track, b, finder, yawAt(places.length - 1)));
    return { ...m, way, box: boxAt(track, m.box, finder, yawAt(0)), to: E && Object.fromEntries(CLASSES.map((c, i) => [c, E[i] || E[0]])), stops: (m.stops || []).map((b, k) => ({ ...boxAt(track, b, finder, yawAt(k + 1)), at: at[k + 1] })) };
  });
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
// shows(m): is its gold box there now (the story opens a few at a time, story/play.js); asks(m): does the story ask for it, so that it is no matter of classes
export function createMissions({ list, L, start }) {
  const P = { list, L, shows: (m) => inClass(m, P.cls), asks: () => false, patient: false, back: null, phase: 'free', now: null, cls: 'A', times: null, easy: true, carClass: 'A', t: 0, countdown: 0, k: 0, left: null, near: null, armed: false, wait: 0, still: 0, there: false, goal: null, lap: createLaps(L, start), result: null }; return P;
}
export const onMission = (P) => P.phase !== 'free';
export const held = (P) => P.phase === 'count';
// the gold box to drive to now: the next stop, then the one where the work ends (null: at the line, after a lap)
export const endOf = (P) => (P.now ? P.now.stops[P.k] || (P.now.to ? P.now.to[P.cls] : null) : null);
// patient: it is never too late (the story); back: the class that is played again after it; the story's own: times: other ones than the mission's, judged: they are only asked at the end, and may be too few then (a race day),
// grade(k): what it is worth instead of its time (somebody who wants to be driven gently)
export function startMission(P, m, { cls, easy, carClass, patient = false, back = null, times = null, judged = false, grade = null }) {
  Object.assign(P, { now: m, patient, back, cls, easy, carClass, judged, grade, race: null, felt: null, times: times || timesOf(m, cls, easy), phase: 'count', countdown: RULE.countdown, t: 0, k: 0, left: null, still: 0, there: false, near: null, armed: false, goal: null, result: null, runs: (P.runs || 0) + 1 });
  if (m.route) m.route.reset(); else if (!m.to) { setRun(P.lap, { id: 'lap', from: m.start.s, len: P.L }); startLaps(P.lap); P.lap.countdown = 0; P.lap.running = true; }      // (its rule for a whole lap, driven in order, is the time laps' own: laps.js)
}
export function stopMission(P) { cancelLaps(P.lap); Object.assign(P, { phase: 'free', now: null, near: null, armed: false, wait: 0, still: 0, there: false, k: 0, left: null, patient: false }); if (P.back) { P.cls = P.back; P.back = null; } }
const over = (P, k) => { if (P.patient && !P.judged && k < 0) k = 2; if (P.grade) k = P.grade(k); P.result = { patient: P.patient, mission: P.now, cls: P.cls, easy: P.easy, carClass: P.carClass, time: P.t, k, pay: payOf(P.now, P.cls, k, P.carClass), times: P.times }; stopMission(P); return P.result.pay ? 'done' : 'late'; };

// one step of the physics. me: { x, y, z, yaw, speed, s (m round the lap), half }
// -> 'offer' (the car stands in a start box: P.near), 'go', 'stop' (at a stop on the way: P.k counts them), 'done' or 'late' (P.result), or null
export function stepMissions(P, me, dt) {
  if (P.phase === 'free') {
    P.near = null; for (const m of P.list) if (holds(m.box, me) && P.shows(m) && (!P.near || m === P.goal || (P.near !== P.goal && P.asks(m) && !P.asks(P.near)))) P.near = m;      // (two boxes on one spot: the one you are led to, then the one that the story asks for)
    if (!P.near) { P.armed = true; P.wait = 0; return null; }
    if (P.goal === P.near) P.goal = null; P.wait = P.armed && me.speed < RULE.slow ? P.wait + dt : 0; if (P.wait < RULE.stay) return null;
    P.armed = false; P.wait = 0; return 'offer';                       // (once: it asks again when the car has been out of the box)
  }
  if (P.phase === 'count') { P.countdown -= dt; if (P.countdown > 0) return null; P.phase = 'run'; return 'go'; }
  P.t += dt; const b = endOf(P);
  if (P.now.route) { if (P.now.route.at(me.x, me.y, me.z ?? null) >= P.now.route.len) return over(P, placeOfTime(P.times, P.t)); }
  else if (!b) { if (stepLaps(P.lap, me.s, dt) === 'lap') return over(P, placeOfTime(P.times, P.t)); }
  else {
    const last = b === (P.now.to && P.now.to[P.cls]); P.there = last && P.now.kind === 'park' ? parked(b, me) : holds(b, me); P.still = P.there && (b.pass || me.speed < RULE.slow) ? P.still + dt : 0;
    if (!last && P.still >= (b.pass ? dt / 2 : RULE.still)) { P.k++; P.still = 0; P.there = false; P.left = null; return 'stop'; }
    if (P.still >= RULE.still) return over(P, placeOfTime(P.times, P.t));
  }
  return P.t > P.times[2] && !P.patient ? over(P, -1) : null;
}
// metres to the next box by the way that is shown (P.left: main.js writes it, wayfind.js finds it), or round the lap, the shorter way; a lap: what is left of it
export function metresLeft(P, s) {
  if (P.now && P.now.route) return Math.max(0, P.now.route.len - P.now.route.u); if (P.left != null) return P.left;
  const way = (to) => { const d = (((to - s) % P.L) + P.L) % P.L; return Math.min(d, P.L - d); };
  if (P.phase === 'free') return P.goal && P.goal.box.s != null ? way(P.goal.box.s) : null; if (P.now.to) return endOf(P).s != null ? way(endOf(P).s) : null; return P.lap.u == null || P.lap.u > P.L - 60 ? (P.lap.next ? P.L - (P.lap.u ?? 0) : P.L) : P.L - P.lap.u;
}

// ---------- the wallet: the money and the best of every mission, kept in the browser (localStorage 'peregrine.wallet'). Two pages of the game open at once share it
export const WALLET = 'peregrine.wallet';
const whole = (x) => Number.isSafeInteger(x) && x >= 0;
export function createWallet(store = () => localStorage) {
  let W = { rs: 0, best: {} };
  const read = () => { try { const o = JSON.parse(store().getItem(WALLET)); if (o && whole(o.rs)) W = { rs: o.rs, best: Object.fromEntries(Object.entries(o.best || {}).filter(([, b]) => b && b.t > 0 && whole(b.rs))) }; } catch { /* storage blocked, or not ours: what this page knows stands */ } return W; }; read();
  const save = () => { try { store().setItem(WALLET, JSON.stringify(W)); } catch { /* storage blocked: it lasts until the page is closed */ } };
  const never = (id, cls) => !W.best[key(id, cls, true)] && !W.best[key(id, cls, false)];
  const key = (id, cls, easy) => `${id}.${cls}${easy ? '' : '.real'}`;
  return {
    get rs() { return W.rs; }, best: (id, cls, easy) => W.best[key(id, cls, easy)] || null, never,
    // a mission's result: the money goes in, and half as much again the first time it is done in this class (r.bonus). -> the best there was before it
    add(r) {
      read(); const k = key(r.mission.id, r.cls, r.easy), was = W.best[k] || null; r.bonus = r.pay && never(r.mission.id, r.cls) ? Math.round(r.pay * RULE.first / RULE.round) * RULE.round : 0; W.rs += r.pay + r.bonus; if (r.pay) W.best[k] = { t: +Math.min(r.time, was ? was.t : Infinity).toFixed(3), rs: Math.max(r.pay, was ? was.rs : 0) };
      save(); return was;
    },
    // money that is given (the story: a car you have already)
    give(rs) { read(); if (!whole(rs)) return; W.rs += rs; save(); },
    // money for something: all of it or nothing (shop.js). -> was there enough
    pay(rs) { read(); if (!whole(rs) || W.rs < rs) return false; W.rs -= rs; save(); return true; },
  };
}
