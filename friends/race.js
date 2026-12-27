// A race between friends (Dec 27, his "Build everything"): anybody in the room picks one of the 14 runs (runs.js) and asks the others; who wants to is in; all stand on the grid, held, until the same moment of the room's clock
// (link.js), and from there the places, the gaps and the result are the same for everybody. FRIENDS_NOTES.md says why it is done this way. Plain logic, tested in Node (test/friendsrace.mjs); the words on the screen: ui/friendsrace.js.
//   - The server knows nothing of it: it passes on, as always. What is said (text, JSON {"r": {...}}): `race`, what is driven, by the one who asked, and by everybody in it to somebody who comes in the middle; `me`, in, out, done and the time;
//     `no`, called off. How far along everybody is comes with the news of their car (wire.js `m`), so a race costs the line next to nothing.
//   - A racer is known by a number of their own (`p`) and not by their place in the room, so that a line that breaks in the middle of a race loses nobody theirs.
//   - The time is the room's: from the start's moment to the step of the physics in which the car is over the finish. A menu opened in the middle costs what it costs.
//   - Who races and who doesn't drive through each other: nobody can stand in the way of a race. Those in it touch, as always. Nothing about any car is changed, and nobody drives for anybody.
import { layWay, ROUTE } from '../routes.js';
import { groundAt, locate } from '../track.js';
export const RACE = { lead: 60, gap: 7, front: 3, side: 2.6, edge: 1.7, ready: 4.2, calm: [0.25, 4, 0.7], patience: 12, say: 3, quiet: 20, wait: [60, 120, 0.5], show: 20, laps: [1, 2, 3, 5], most: 8, swap: 0.5, settle: 0.7, mark: 5, big: 300 };
// lead: m of road behind the start line that belong to the way; gap: m from one car on the grid to the next, left and right of the middle in turn; front: m from the line to the first; side, edge: m to the middle, and at least to the road's edge;
// ready: s to GO once everybody stands on the grid and their picture runs; calm: that is, pictures not more than so many s apart, so many of them, and at least so many s; patience: s that the others are waited for; say: s between two words about yourself; quiet: s without news until somebody counts as out; wait: when the first is in, the others have this many s more: at least, at most, this share of the winner's time;
// show: s the result stays up; swap: m somebody has to be past you before the places change (side by side they would flicker), settle: s after which less will do; mark: m between two notes of the time
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const RULES = ['class', 'car', 'any'];

// ---------- the way: one of the runs as it is raced, `laps` times round if it is the whole lap. -> a route (routes.js) whose `u` counts from `lead` m before the start line
export function courseOf(track, run, laps = 1) {
  const L = track.length, near = (s) => { const m = ((s % L) + L) % L, P = track.points; let b = 0; for (let i = 0; i < P.length; i++) if (Math.abs(P[i].s - m) < Math.abs(P[b].s - m)) b = i; return b; };
  let legs; if (run.route) legs = run.route.legs.map((l) => ({ ...l })); else { const a = near(run.from), n = track.points.length, whole = run.len >= L - 1e-6, b = whole ? a : near(run.from + run.len); legs = [{ R: track, a, b, d: whole ? n * laps : ((b - a) % n + n) % n }]; }
  // the first piece begins further back, as far as its road goes
  const g = legs[0], R = g.R, n = R.points.length, closed = R === track || R.closed; let d = g.d ?? g.b - g.a; if (g.d == null && closed && Math.abs(d) > n / 2) d -= Math.sign(d) * n; const dir = Math.sign(d) || 1;
  const step = Math.abs(R.points[Math.min(n - 1, 41)].s - R.points[1].s) / 40 || 1, room = closed ? Infinity : dir > 0 ? g.a - 8 : n - 9 - g.a, back = Math.max(0, Math.min(Math.round(RACE.lead / step), room)); g.a = closed ? (((g.a - dir * back) % n) + n) % n : g.a - dir * back; g.d = d + dir * back;
  const W = layWay(track, { id: run.id, title: run.title }, legs); let lead = 0; for (let k = 0; k < back && k < W.points.length; k++) lead = W.points[k + 1].s;
  W.lead = lead; W.total = W.len - lead; W.laps = laps; W.lap = W.total / laps; return W;
}
// the places on the grid for `count` cars, the first one first: [{ x, y, yaw, hint, m (from the start line, below 0) }]. Where too little road lies behind the line they all stand further on, the same for everybody
export function gridOf(track, W, count) {
  const need = RACE.front + RACE.gap * (count - 1) + 1, on = Math.max(0, need - W.lead), out = [], at = (u) => { let i = 0; while (i < W.points.length - 1 && W.points[i].s < u) i++; return W.points[i]; };
  for (let k = 0; k < count; k++) { const p = at(W.lead + on - RACE.front - RACE.gap * k), half = p.R === track ? p.R.points[p.i].width / 2 : p.R.K.half, d = (k % 2 ? 1 : -1) * Math.max(0, Math.min(RACE.side, half - RACE.edge)); out.push({ x: p.x - Math.sin(p.yaw) * d, y: p.y + Math.cos(p.yaw) * d, yaw: p.yaw, hint: (p.R === track ? 0 : p.R.base) + p.i, m: p.s - W.lead }); }
  return out;
}

// ---------- what somebody says about a race -> clean, or null. runs: the ids there are; cars: the ids of the cars. Everything that comes in is a stranger's word
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export function readRace(text, runs, cars) {
  try {
    if (text.length > RACE.big) return null; const r = JSON.parse(text).r; if (!r || typeof r !== 'object' || !whole(r.id, 1, 1e9)) return null; if (r.k === 'no') return { k: 'no', id: r.id }; if (!whole(r.p, 1, 1e9)) return null;
    if (r.k === 'me') return ['in', 'out', 'run', 'done'].includes(r.s) && (r.s !== 'done' || (Number.isFinite(r.t) && r.t > 1 && r.t < 36000)) ? { k: 'me', id: r.id, p: r.p, s: r.s, set: !!r.set, t: r.s === 'done' ? r.t : null } : null;
    if (r.k !== 'race' || !runs.includes(r.run) || !RACE.laps.includes(r.laps) || !RULES.includes(r.rule) || !cars.includes(r.car) || !['A', 'B', 'C'].includes(r.cls)) return null;
    const o = { k: 'race', id: r.id, p: r.p, run: r.run, laps: r.laps, rule: r.rule, car: r.car, cls: r.cls, easy: !!r.easy, at: null, grid: null };
    if (r.at != null && (!Number.isFinite(r.at) || r.grid == null)) return null; if (r.grid != null) { if (!Array.isArray(r.grid) || r.grid.length < 2 || r.grid.length > RACE.most || !r.grid.every((p) => whole(p, 1, 1e9)) || new Set(r.grid).size !== r.grid.length) return null; o.at = r.at ?? null; o.grid = r.grid.slice(); } return o;
  } catch { return null; }
}
// does a car fit a race? clsOf(id): its class
export const fits = (N, car, clsOf) => N.rule === 'any' || (N.rule === 'car' ? car === N.car : clsOf(car) === N.cls);

// ---------- the race of this room, as one player's game knows it. F: friends.js; mine(): { car, cls, easy }; clsOf(car id); put(spot, easy): the car onto the grid, in this way of driving; back(): the race is over for you: your own way of driving again
export function createRace({ F, track, runs, cars, car, mine, clsOf, put = () => {}, back = () => {}, say = () => {}, changed = () => {}, rnd = Math.random }) {
  const pid = 1 + Math.floor(rnd() * 999999998), ids = runs.map((r) => r.id); let N = null, meIn = false, was = null, saidAt = -Infinity, order = [], shown = 0, hid = false, early = [], close = new Map(), since = 0, seen = 0, calm = 0;      // (early: said before this computer knows the room's clock)
  // N: { id, p (who asked), owner (their place in the room), run, laps, rule, car, cls, easy, at (s, the room's clock) or null, grid, phase: 'ask' | 'grid' | 'run' | 'over', W (the way), R: Map p -> racer }
  // a racer: { p, n (place in the room), name, s: 'in' | 'run' | 'done' | 'out', time, m, v, t (what m and v are of), marks: [m, t, ...], heard }
  const tell = (o) => F.tell(JSON.stringify({ r: o })), now = () => F.link.now(), racer = (p) => { let q = N.R.get(p); if (!q) { q = { p, n: -1, name: '', s: 'in', time: null, m: NaN, v: 0, t: 0, marks: [], heard: F.link.now() }; N.R.set(p, q); } return q; };
  const nameOf = (q) => (q.p === pid ? F.nameNow : (q.name = F.nameOf(q.n) || q.name) || 'Somebody'), whole_ = () => { const { id, p, run, laps, rule, car: c, cls, easy, at, grid } = N; return { k: 'race', id, p, run: run.id, laps, rule, car: c, cls, easy, ...(grid ? { grid } : {}), ...(at != null ? { at } : {}) }; };
  const word = () => { const q = N.R.get(pid); tell({ k: 'me', id: N.id, p: pid, s: q ? q.s : 'out', ...(q && q.set ? { set: 1 } : {}), ...(q && q.s === 'done' ? { t: q.time } : {}) }); saidAt = F.link.now(); };
  const mark = (q, m, t) => { const M = q.marks; if (!M.length || m > M.at(-2) + RACE.mark) M.push(m, t); };
  // when was somebody at m? s on the room's clock, or null
  const whenAt = (q, m) => { const M = q.marks; if (!M.length || m < M[0]) return null; if (m >= M.at(-2)) { const by = q.m - M.at(-2); return by > 0.01 ? M.at(-1) + (Math.min(m, q.m) - M.at(-2)) / by * (q.t - M.at(-1)) : M.at(-1); } let a = 0, b = M.length / 2 - 1; while (b - a > 1) { const c = (a + b) >> 1; if (M[2 * c] <= m) a = c; else b = c; } const f = (m - M[2 * a]) / (M[2 * b] - M[2 * a] || 1); return M[2 * a + 1] + f * (M[2 * b + 1] - M[2 * a + 1]); };
  function begin(r, n) { N = { id: r.id, p: r.p, owner: n, run: runs.find((x) => x.id === r.run), laps: r.run === 'lap' ? r.laps : 1, rule: r.rule, car: r.car, cls: r.cls, easy: r.easy, at: null, grid: null, phase: 'ask', W: null, R: new Map(), first: null }; meIn = false; was = null; order = []; hid = false; close.clear(); }
  function drop(words = '') { if (!N) return; const had = meIn && N.phase !== 'ask' && N.phase !== 'over'; N = null; meIn = false; if (words) say(words); if (had) back(); changed(); }
  // whoever asked (or, if they are out, the first on the grid) says when it goes: as soon as everybody's picture runs, for a new place takes some computers seconds to load
  function setOff() { if (!N || !meIn || N.phase !== 'grid' || N.at != null) return; const L = N.grid.map((p) => N.R.get(p)).filter((q) => q.s === 'run' && (q.p === pid || q.n >= 0)), who = L.find((q) => q.p === N.p) || L[0]; if (!who || who.p !== pid || !(L.every((q) => q.set) || now() - since > RACE.patience)) return; N.at = Math.round((now() + RACE.ready) * 1e4) / 1e4; tell(whole_()); changed(); }
  function line(r) {      // the start is said: everybody in it onto their place
    N.at = r.at; N.grid = r.grid; N.phase = 'grid'; for (const p of r.grid) { const q = racer(p); if (q.s === 'in') q.s = 'run'; } for (const q of [...N.R.values()]) if (!r.grid.includes(q.p)) N.R.delete(q.p); N.W = courseOf(track, N.run, N.laps);
    const S = gridOf(track, N.W, r.grid.length); r.grid.forEach((p, i) => { const q = racer(p); if (Number.isNaN(q.m)) { q.m = S[i].m; q.t = r.at ?? now(); q.v = 0; } }); order = r.grid.slice();
    const k = r.grid.indexOf(pid); since = now(); seen = calm = 0; if (meIn && k >= 0 && (r.at == null || now() < r.at + 5)) { was = mine(); put(S[k], N.easy); N.W.hint = Math.max(0, N.W.points.findIndex((p) => p.s - N.W.lead >= S[k].m)); N.W.u = S[k].m + N.W.lead; N.W.off = 0; racer(pid).m = S[k].m; saidAt = -Infinity; } else if (meIn) { meIn = false; say('The race started without you'); } if (N.phase === 'grid' && r.at != null && now() > r.at) N.phase = 'run'; changed();
  }
  function over() { if (!N || N.phase === 'over') return; const in_ = meIn; N.phase = 'over'; shown = RACE.show; if (in_) back(); changed(); }
  // is a, who is listed behind b, past b? By more than `swap` m at once, by less after a moment: so side by side the places don't flicker, and still every screen comes to the same ones
  function past(a, b, t) { const k = `${a.q.p}.${b.q.p}`, by = a.m - b.m; if (by > RACE.swap) return true; if (by < 0.05) { close.delete(k); return false; } if (!close.has(k)) close.set(k, t); return t - close.get(k) > RACE.settle; }
  const active = (q) => q && q.s === 'run' && N.phase !== 'ask' && N.phase !== 'over', R = {
    pid, get now() { return N; }, get phase() { return N ? N.phase : ''; }, get in() { return meIn; }, get mine() { return !!N && N.p === pid; }, get way() { return N && N.W && meIn && N.phase !== 'over' && N.R.get(pid).s === 'run' ? N.W : null; },
    // the car must not move yet
    get held() { return !!N && N.phase === 'grid' && meIn && N.R.get(pid).s === 'run'; }, get togo() { return N && N.at != null ? N.at - now() : null; }, get time() { return N && N.at != null ? Math.max(0, (R.way ? N.R.get(pid).t : now()) - N.at) : 0; }, get hidden() { return hid; }, get showing() { return !!N && (N.phase !== 'over' || shown > 0); },
    // m on, for the news of your car (NaN: not in a race)
    get m() { const q = meIn && N && N.phase !== 'ask' && N.R.get(pid); return q ? q.m : NaN; },
    get can() { return !!N && N.phase === 'ask' && fits(N, mine().car, clsOf); }, fits: (id) => fits(N, id, clsOf),
    // everybody asked again: { run, laps, rule }
    ask({ run, laps = 1, rule = 'class' }) { if (N && N.phase !== 'over') return false; const M = mine(); begin({ id: 1 + Math.floor(rnd() * 999999998), p: pid, run: run.id, laps, rule, car: M.car, cls: M.cls, easy: M.easy }, F.me); meIn = true; racer(pid).n = F.me; tell(whole_()); word(); changed(); return true; },
    join() { if (!N || N.phase !== 'ask' || meIn || !R.can) return false; meIn = true; const q = racer(pid); q.s = 'in'; q.n = F.me; word(); changed(); return true; },
    // out of it, at any time; whoever asked calls it off
    leave(why = '') { if (!N) return; if (N.phase === 'ask' && N.p === pid) { tell({ k: 'no', id: N.id }); return drop(why); } if (!meIn) return; const q = N.R.get(pid), ran = N.phase === 'grid' || N.phase === 'run'; if (q.s !== 'done') q.s = 'out'; meIn = false; word(); if (why) say(why); if (N.phase === 'ask') N.R.delete(pid); else if (ran) back(); check(); changed(); },
    // the question, or the result, goes from the screen
    hide() { shown = 0; hid = true; }, get ready() { return N && N.phase === 'ask' ? [...N.R.values()].filter((q) => q.s === 'in' && (q.p === pid ? meIn && fits(N, mine().car, clsOf) : q.n >= 0 && F.carOf(q.n) && fits(N, F.carOf(q.n), clsOf))) : []; },
    // who asked says go: the places are drawn by lot
    start() { if (!N || N.phase !== 'ask' || N.p !== pid) return false; const L = R.ready.map((q) => q.p).slice(0, RACE.most); if (L.length < 2 || !L.includes(pid)) return false; for (let i = L.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [L[i], L[k]] = [L[k], L[i]]; } N.grid = L; tell(whole_()); line({ at: null, grid: L }); return true; },
    // a picture is drawn, at `at` ms: does this computer's picture run?
    picture(at) { if (!N || !meIn || N.phase !== 'grid' || N.at != null) return; const q = N.R.get(pid), s = (at - seen) / 1000, [apart, many, least] = RACE.calm; seen = at; calm = s < apart ? calm + 1 : 0; if (!q.set && calm >= many && now() - since > least) { q.set = true; word(); } setOff(); },
    // a car that is in the race and one that isn't drive through each other
    apart(n) { if (!N || N.phase === 'ask' || N.phase === 'over') return false; let q = null; for (const x of N.R.values()) if (x.n === n) q = x; return !!active(q) !== !!(meIn && active(N.R.get(pid))); },
    // ---------- what comes in. n: whose word
    heard(n, text) {
      if (!text.startsWith('{"r"')) return false; if (!F.link.ready) { if (early.length < 40) early.push([n, text]); return true; } const r = readRace(text, ids, cars); if (!r) { F.S.bad++; return true; }
      if (r.k === 'race') {
        if (N && N.phase !== 'over' && N.id !== r.id) { if (N.phase !== 'ask' || (!r.grid && r.id > N.id)) return true; const mineToo = N.p === pid; if (mineToo) tell({ k: 'no', id: N.id }); N = null; meIn = false; }      // (two asked at the same moment: everybody keeps the same one)
        if (N && N.phase === 'over' && N.id === r.id) return true; const fresh = !N || N.id !== r.id; if (fresh) { if (r.at != null && F.link.now() > r.at + 7200) return true; begin(r, n); if (!r.grid) R.onask(); } if (!r.grid && r.p === N.p) { racer(r.p).n = n; N.owner = n; } if (r.grid && N.phase === 'ask' && (fresh || n === N.owner)) line(r); else if (r.at != null && N.phase === 'grid' && N.at == null) N.at = r.at; changed(); return true;
      }
      if (!N || r.id !== N.id) return true; if (r.k === 'no') { if (n === N.owner && N.phase === 'ask' && N.p !== pid) drop(`${F.nameOf(n) || 'Somebody'} called the race off`); return true; }
      if (r.p === pid) return true; if (N.phase !== 'ask' && !N.R.has(r.p)) return true; const q = racer(r.p); q.n = n; q.name = F.nameOf(n) || q.name; q.heard = F.link.now(); for (const x of N.R.values()) if (x !== q && x.n === n) x.n = -1; const before = q.s; if (r.set) q.set = true;
      if (r.s === 'done') { if (q.s !== 'done') { q.s = 'done'; q.time = r.t; if (N.first == null || r.t < N.first) N.first = r.t; } } else if (q.s !== 'done') q.s = N.phase === 'ask' ? r.s : r.s === 'in' ? 'run' : r.s; if (N.phase === 'ask' && q.s === 'out') N.R.delete(q.p);
      if (before !== q.s) { check(); changed(); } return true;
    },
    onask() {},
    // the news of somebody's car: how far along they are, at t
    news(n, m, v, t) { if (!N || N.phase === 'ask' || !Number.isFinite(m)) return; for (const q of N.R.values()) if (q.n === n && q.p !== pid) { if (t <= q.t && q.marks.length) return; q.m = m; q.v = v; q.t = t; q.heard = F.link.now(); if (q.s === 'out' && q.lost) { q.s = 'run'; q.lost = false; } if (N.at != null && t >= N.at) { if (!q.marks.length && t < N.at + 2) mark(q, m - v * (t - N.at) * 0.5, N.at); mark(q, m, t); } } },
    came() { if (!N || (!meIn && N.p !== pid) || N.phase === 'over') return; if (N.p === pid || N.phase !== 'ask') tell(whole_()); if (meIn) word(); },
    left(n) { if (!N) return; for (const q of N.R.values()) if (q.n === n && q.p !== pid) { if (N.phase === 'ask') { N.R.delete(q.p); } else { q.n = -1; q.heard = F.link.now(); } } if (N.phase === 'ask' && n === N.owner && N.p !== pid) drop('Whoever asked for the race has left'); changed(); },
    // the line is there again, perhaps with another place in the room
    cut() { early.length = 0; if (N) for (const q of N.R.values()) if (q.p !== pid) { q.n = -1; q.heard = F.link.now(); } }, again() { for (const [n, text] of early.splice(0)) R.heard(n, text); if (!N) return; if (N.R.has(pid)) N.R.get(pid).n = F.me; R.came(); }, clear() { drop(); },
    // once a second
    tick(dt = 1) {
      if (!N) return; const t = F.link.now(); if (N.phase === 'over') { shown -= dt; return; } if (meIn && F.link.ready && t - saidAt > RACE.say) { if (N.p === pid && (N.phase === 'ask' || N.at == null || t < N.at + 10)) tell(whole_()); word(); }
      if (meIn && N.phase === 'ask' && !fits(N, mine().car, clsOf)) { if (N.p === pid) R.leave('Another car: the race is called off. Ask again with this one'); else R.leave('This car does not fit the race'); return; }
      setOff(); if (N.phase === 'grid' && N.at != null && t >= N.at + 0.5) N.phase = 'run'; if (N.phase === 'run') { for (const q of N.R.values()) if (q.p !== pid && q.s === 'run' && t - q.heard > RACE.quiet) { q.s = 'out'; q.lost = true; changed(); } check(); }
      if (meIn && was && N && N.phase !== 'ask' && N.phase !== 'over' && N.R.get(pid).s === 'run') { const M = mine(); if (M.car !== was.car) R.leave('Another car: you are out of the race'); else if (M.easy !== N.easy) R.leave('Another way of driving: you are out of the race'); }
    },
    // after each step of your car. -> 'go', 'done' or null
    step(dt) {
      if (!N || !meIn || N.phase === 'ask' || N.phase === 'over') return null; const q = N.R.get(pid), t = F.now; if (N.phase === 'grid') { q.t = t; if (N.at == null || t < N.at) return null; N.phase = 'run'; mark(q, q.m, t); if (q.s === 'run') { changed(); return 'go'; } }
      if (q.s !== 'run') return null; const W = N.W, before = W.u, u = W.at(car.x, car.y, car.z), m = u - W.lead; q.v = dt ? (u - before) / dt : 0; q.m = m; q.t = t; mark(q, m, t);
      if (before < W.len && u >= W.len) { q.s = 'done'; q.time = Math.round((t - N.at - dt * (u - W.len) / (u - before || 1)) * 1000) / 1000; if (N.first == null || q.time < N.first) N.first = q.time; word(); check(); changed(); return 'done'; } return null;
    },
    // the race now: [{ p, n, name, you, s, time, m, gap (s to you: below 0 ahead of you), lap }], the first one first. Side by side nobody changes places. All are held against each other at the moment of your car's last step: a moment later the others would seem to be further on
    list() {
      if (!N) return []; if (N.phase === 'ask') return [...N.R.values()].filter((q) => q.s === 'in').map((q) => ({ p: q.p, n: q.n, name: nameOf(q), you: q.p === pid, s: q.s }));
      const own = N.R.get(pid), t = meIn && own.s === 'run' && now() - own.t < 0.5 ? own.t : now(), on = (q) => (q.p === pid || q.s !== 'run' ? q.m : q.m + q.v * clamp(t - q.t, 0, 1)), A = [...N.R.values()].map((q) => ({ q, m: on(q) })), rank = (a) => (a.q.s === 'done' ? 0 : a.q.s === 'out' ? 2 : 1);
      A.sort((a, b) => order.indexOf(a.q.p) - order.indexOf(b.q.p)); const less = (a, b) => (rank(a) !== rank(b) ? rank(a) < rank(b) : rank(a) === 0 ? a.q.time < b.q.time : past(a, b, t)); for (let k = 0; k < A.length; k++) for (let i = A.length - 1; i > 0; i--) if (less(A[i], A[i - 1])) [A[i], A[i - 1]] = [A[i - 1], A[i]];
      order = A.map((a) => a.q.p); const me = A.find((a) => a.q.p === pid); return A.map(({ q, m }) => { let gap = null; if (me && q !== me.q && q.s !== 'out') { if (q.s === 'done' && me.q.s === 'done') gap = q.time - me.q.time; else if (q.s === 'run' && me.q.s === 'run') { const at = m > me.m ? whenAt(q, me.m) : whenAt(me.q, m); if (at != null) gap = m > me.m ? at - t : t - at; } } return { p: q.p, n: q.n, name: nameOf(q), you: q.p === pid, s: q.s, set: !!q.set, time: q.time, m, gap, lap: N.W ? clamp(Math.floor(m / N.W.lap) + 1, 1, N.laps) : 1 }; });
    },
    // s until the race is closed, once somebody is in; null before
    // the place of somebody, 1 the first; 0: not in it
    placeOf(n) { if (!N || (N.phase !== 'run' && N.phase !== 'grid')) return 0; for (let i = 0; i < order.length; i++) { const q = N.R.get(order[i]); if (q && q.n === n && q.s !== 'out') return i + 1; } return 0; },
    get ends() { return N && N.phase === 'run' && N.first != null ? N.at + N.first + clamp(N.first * RACE.wait[2], RACE.wait[0], RACE.wait[1]) - now() : null; }, get lost() { return !!R.way && N.W.off > ROUTE.lost; }, get metres() { return R.way ? Math.max(0, N.W.len - N.W.u) : null; },
  };
  function check() { if (!N || N.phase === 'ask' || N.phase === 'over') return; const Q = [...N.R.values()]; if (Q.every((q) => q.s === 'done' || q.s === 'out') || (N.first != null && F.link.now() > N.at + N.first + clamp(N.first * RACE.wait[2], RACE.wait[0], RACE.wait[1]) + 1)) over(); }
  return R;
}
