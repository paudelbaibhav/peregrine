// The traffic (Dec 25): light copies of our own cars on the big roads while a mission runs. "Not crowded", "cars only", none in a race against the clock. Plain logic (tested in Node, test/traffic.mjs); what is
// drawn is trafficcars.js. The same cars on every picture quality, so the drive is the same drive everywhere.
// They are laid along the way the mission shows (wayfind.js): placed at random over 57 km of road one would hardly meet any. Somebody comes towards you every so many seconds, by class, and now and then a slower
// one goes your way. They keep left, slow for bends, keep their distance, brake for you and go round you a little. One that is hit is a loose body with its own weight (crash.js carsHit) until it stands.
import { locate, groundAt, laneOf } from './track.js';
import { carsTouch, carsHit, contact, rollKick, sideways, hitHeight, restitution, isGhost, CRASH } from './crash.js';
import { hitHome } from './homestead.js';

export const TRAFFIC = {
  every: { A: 12, B: 9, C: 7 },                    // s from one that comes towards you to the next, at an ordinary pace (they are laid as your own way goes by, so your pace alone counts)
  slower: { A: 640, B: 540, C: 450 },              // m from one that goes your way to the next
  ahead: 450, behind: 150, first: 90, most: 10,    // m: how far ahead one is put; how far behind you it goes; how near one stands at the start; how many there are at once, at the most
  speed: { highway: 19, main: 15, street: 10, today: 12, lane: 8 },      // m/s
  lanes: { A: false, B: true, C: true }, few: 0.5,  // on the narrow hill lanes too, but only so many of them
  let: { near: 28, wait: 1.5, left: 0.75, slow: 4.5 },      // there one you follow lets you by: m, s behind it; m it draws to the left; m/s
  you: 21,                                         // m/s you are thought to drive, for `every`
  accel: 1.4, brake: 2.2, hard: 6.5, gap: 3, head: 1.3, bend: 2.3, creep: 3, lock: 5.2,      // following (IDM, Treiber 2000): m/s2, m, s; bend: m/s2 sideways in a bend, and m/s at the least
  rub: 1.3, soft: 6, see: 0.45,                              // s after a hit car stands until one can drive through it, and how much of it shows then
};
// weight and size from the cars' own files (test/traffic.mjs holds them to it); turn: how easily it turns about itself, as physics.js reckons it
export const MODELS = {
  kunai: { mass: 1315, half: { length: 2.223, width: 0.848, centre: 0 }, height: 1.285, cgHeight: 0.49, wheelbase: 2.525, track: 1.465, wheel: 0.316 },
  sabre: { mass: 1595, half: { length: 2.26, width: 0.913, centre: 0 }, height: 1.468, cgHeight: 0.52, wheelbase: 2.672, track: 1.566, wheel: 0.327 },
  khukuri: { mass: 1375, half: { length: 1.95, width: 0.885, centre: 0 }, height: 1.365, cgHeight: 0.53, wheelbase: 2.48, track: 1.512, wheel: 0.293 },
  kodachi: { mass: 1635, half: { length: 2.3, width: 0.893, centre: 0 }, height: 1.36, cgHeight: 0.5, wheelbase: 2.665, track: 1.485, wheel: 0.327 },
  kaiken: { mass: 1605, half: { length: 2.19, width: 0.927, centre: 0 }, height: 1.292, cgHeight: 0.47, wheelbase: 2.47, track: 1.592, wheel: 0.338 },
  tanto: { mass: 1654, half: { length: 2.255, width: 0.905, centre: 0 }, height: 1.28, cgHeight: 0.49, wheelbase: 2.55, track: 1.523, wheel: 0.318 },
  bodkin: { mass: 965, half: { length: 1.899, width: 0.864, centre: 0 }, height: 1.163, cgHeight: 0.44, wheelbase: 2.3, track: 1.482, wheel: 0.317 },
  nodachi: { mass: 1840, half: { length: 2.355, width: 0.948, centre: 0 }, height: 1.37, cgHeight: 0.5, wheelbase: 2.78, track: 1.595, wheel: 0.354 },
};
// how often each is met: the small and plain ones most
export const OFTEN = { khukuri: 4, sabre: 4, kunai: 3, kodachi: 2, kaiken: 1.5, tanto: 1.5, bodkin: 1, nodachi: 1 };
// their paint, as on the road there: white and silver first. [colour, how often, flake (a metallic paint)]
export const COLOURS = [[0xe9e8e3, 7, 0], [0xa9adb0, 5, 1], [0x54585c, 3, 1], [0x15171a, 2, 1], [0x8f1414, 3, 0], [0x1d3c78, 2, 1], [0x5b1420, 1.5, 1], [0x2b5d86, 1.5, 0], [0xb9a98a, 1.5, 1], [0x24503a, 0.7, 1], [0xc98a12, 0.6, 0]];
export const PLATES = 8;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, f) => a + (b - a) * f;
const specs = Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, { ...m, bodyHalf: m.half, clearance: 0.13 }]));

// ---------- a way as the cars drive it: both sides of it, how fast one may go, and which parts have traffic at all. way: { points } (routes.js)
export function makeLanes(track, way, cls, more = 420) {
  const P = way.points.slice(), kindOf = (p) => (p.R === track ? 'today' : p.R.kind), closed = (R) => R === track || R.closed;
  { // past its end the road goes on, so that those who come towards you come from somewhere
    const e = P.at(-1), n = e.R.points.length; let s = e.s; for (let k = 1; k <= more; k++) { let i = e.i + e.dir * k; if (closed(e.R)) i = ((i % n) + n) % n; else if (i < 0 || i >= n) break; const q = e.R.points[i], o = P.at(-1); s += Math.hypot(q.x - o.x, q.y - o.y); P.push({ x: q.x, y: q.y, h: q.h, yaw: q.heading + (e.dir > 0 ? 0 : Math.PI), R: e.R, i, dir: e.dir, s }); } }
  const n = P.length, S = Float64Array.from(P, (p) => p.s), ok = new Uint8Array(n), top = new Float32Array(n), side = new Float32Array(n), far = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = P[i], k = kindOf(p), q = p.R.points[p.i], fine = /asphalt|concrete|brick|patched/.test(q.surface || 'asphalt'); top[i] = TRAFFIC.speed[k] || 0;
    ok[i] = TRAFFIC.speed[k] && (k !== 'lane' || TRAFFIC.lanes[cls]) && !q.ford && !q.thin && (k === 'lane' || fine || k === 'today') && !(k === 'today' && track.ford && inFord(track, p.i)) ? 1 : 0;
    side[i] = k === 'today' ? Math.min(2, q.width / 2 - 1.5) : k === 'highway' ? 2.75 : k === 'lane' ? 1.6 : laneOf(p.R); far[i] = k === 'highway' ? 6.4 : side[i];
  }
  // round a join: the line cuts the corner as a car does, not the way's own kink
  const lane = (dir, D) => { // dir 1: your way, -1: towards you. Left of where it goes
    const O = Float32Array.from(D), X = new Float64Array(n), Y = new Float64Array(n); for (let k = 0; k < 14; k++) for (let i = 1; i < n - 1; i++) O[i] = (O[i - 1] + 2 * O[i] + O[i + 1]) / 4;
    for (let i = 0; i < n; i++) { const p = P[i]; X[i] = p.x - Math.sin(p.yaw) * O[i] * dir; Y[i] = p.y + Math.cos(p.yaw) * O[i] * dir; }
    const near = new Uint8Array(n); for (const t of way.turns || []) for (let i = Math.max(1, t.p - 34); i < Math.min(n - 1, t.p + 34); i++) near[i] = 1;
    for (let k = 0; k < 110; k++) { let ax = X[0], ay = Y[0]; for (let i = 1; i < n - 1; i++) { const x = X[i], y = Y[i]; if (near[i]) { X[i] = (ax + 2 * x + X[i + 1]) / 4; Y[i] = (ay + 2 * y + Y[i + 1]) / 4; } ax = x; ay = y; } }
    roundIt(X, Y, n, dir);
    // how fast: the road's own pace, slower in a bend, and in time before it
    const V = Float32Array.from(top), at = (i) => Math.max(0, Math.min(n - 1, i)); for (let i = 0; i < n; i++) { const a = at(i - 5), b = at(i + 5), d = Math.hypot(X[b] - X[a], Y[b] - Y[a]) || 1, k = Math.abs(wrap(Math.atan2(Y[b] - Y[i], X[b] - X[i]) - Math.atan2(Y[i] - Y[a], X[i] - X[a]))) / (d / 2); if (i > 4 && i < n - 5) V[i] = Math.min(V[i], Math.max(TRAFFIC.creep, Math.sqrt(TRAFFIC.bend / Math.max(1e-4, k)))); }
    if (dir > 0) for (let i = n - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 3 * (S[i + 1] - S[i]))); else for (let i = 1; i < n; i++) V[i] = Math.min(V[i], Math.sqrt(V[i - 1] ** 2 + 3 * (S[i] - S[i - 1])));
    return { X, Y, V }; };
  const on = lane(1, far), come = [lane(-1, side), lane(-1, far)], tight = [];      // tight: where two that meet would touch, on the inside of a sharp turn: one waits for the other there
  for (let i = 0; i < n; i++) { let d = Infinity; for (let k = Math.max(0, i - 6); k <= Math.min(n - 1, i + 6); k++) d = Math.min(d, Math.hypot(on.X[i] - come[0].X[k], on.Y[i] - come[0].Y[k])); if (d < 2.5) { const t = tight.at(-1); if (t && i - t[1] < 12) t[1] = i; else tight.push([i, i]); } } for (const t of tight) { t[0] -= 5; t[1] += 5; }
  return { way, P, S, n, ok, len: S[n - 1], on, come, tight, hint: (i) => (P[i].R === track ? 0 : P[i].R.base) + P[i].i };
}
// where a line folds back on itself (a side road that meets a big one at a sharp angle) no car could follow it: there it is what a car draws that is steered at the line some way ahead and turns no tighter than TRAFFIC.lock m
function roundIt(X, Y, n, dir) {
  const at = (j) => (dir > 0 ? j : n - 1 - j), R = TRAFFIC.lock, tight = (j) => { const a = at(j - 3), b = at(j), c = at(j + 3), ux = X[b] - X[a], uy = Y[b] - Y[a], vx = X[c] - X[b], vy = Y[c] - Y[b]; return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) / Math.max(0.05, (Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2) > 1.05 / R; };
  for (let j = 24; j < n - 24; j++) { if (!tight(j)) continue; let e0 = j; while (e0 < n - 24 && (tight(e0) || tight(e0 + 1) || tight(e0 + 2))) e0++; const a = j - 14; let x = X[at(a)], y = Y[at(a)], h = Math.atan2(Y[at(a + 2)] - Y[at(a - 1)], X[at(a + 2)] - X[at(a - 1)]), k = a, end = n - 2; const path = [[x, y]], ds = 0.2;
    for (let q = 0; q < 400; q++) { let g = k, d = Infinity; for (let i = k; i < Math.min(n, k + 14); i++) { const w = Math.hypot(X[at(i)] - x, Y[at(i)] - y); if (w < d) { d = w; g = i; } } if (g > k && (g < j || q * ds > g - a - 12)) k = g; let i = k; while (i < n - 1 && (i - k < 7 || Math.hypot(X[at(i)] - x, Y[at(i)] - y) < 5)) i++; const w = Math.atan2(Y[at(i)] - y, X[at(i)] - x) - h, al = Math.atan2(Math.sin(w), Math.cos(w)); h += ds * clamp(2 * Math.sin(al) / 5, -1 / R, 1 / R) * (Math.abs(al) > Math.PI / 2 ? 1 / R / Math.max(0.02, Math.abs(clamp(2 * Math.sin(al) / 5, -1 / R, 1 / R))) : 1);
      x += Math.cos(h) * ds; y += Math.sin(h) * ds; path.push([x, y]); const m = Math.atan2(Y[at(k + 1)] - Y[at(k - 1)], X[at(k + 1)] - X[at(k - 1)]) - h; if (k > e0 + 3 && d < 0.3 && Math.abs(Math.atan2(Math.sin(m), Math.cos(m))) < 0.12) { end = k; break; } }
    if (end === n - 2) { j = e0 + 1; continue; } for (let i = a; i <= end; i++) { const f = (i - a) / (end - a) * (path.length - 1), u = Math.min(path.length - 2, Math.floor(f)); X[at(i)] = lerp(path[u][0], path[u + 1][0], f - u); Y[at(i)] = lerp(path[u][1], path[u + 1][1], f - u); } j = end; }
}
const narrow = (L, i) => L.P[i].R.kind === 'lane';
const inFord = (track, i) => { const p = track.points[i]; return p.ford || (p.water > 0); };
// the place on it nearest to (x, y), looked for round `from`
export function placeOn(L, x, y, from, r = 60) { let b = from, d = Infinity; for (let i = Math.max(0, from - r); i <= Math.min(L.n - 1, from + r); i++) { const q = (L.P[i].x - x) ** 2 + (L.P[i].y - y) ** 2; if (q < d) { d = q; b = i; } } const p = L.P[b]; return { i: b, off: Math.sqrt(d), s: p.s + (x - p.x) * Math.cos(p.yaw) + (y - p.y) * Math.sin(p.yaw) }; }

// where the parked ones stand: box: the marked space (missions.js), cars: as missions/<world>.js has them. (a car's length is reckoned as 4.5 m: they stand nose to tail)
export const parkedAt = (box, cars) => cars.map(([m, turn = 0, left = 0]) => { const u = Math.sign(m) * (box.long / 2 + Math.abs(m) + 2.3), c = Math.cos(box.yaw), s = Math.sin(box.yaw); return { x: box.x + c * u - s * left, y: box.y + s * u + c * left, yaw: box.yaw + turn * Math.PI / 180, h: box.R.points[box.i].h, hint: box.hint }; });
export function createTraffic({ track, models = Object.keys(MODELS) }) {
  let seed = 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, pick = (list, w) => { let t = rnd() * list.reduce((s, x) => s + w(x), 0); for (const x of list) if ((t -= w(x)) <= 0) return x; return list.at(-1); };
  let L = null, at = 0, cls = 'A', nextCome = 0, nextOn = 0, ids = 0, tick = 0, use = models, live = false; const you = { x: 0, y: 0, yaw: 0, v: 0, s: 0, on: false };
  const T = { cars: [], touched: 0, get on() { return live; }, get lanes() { return L; } };
  function put(s, dir) {
    let i = 0; { let a = 0, b = L.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L.S[m] <= s) a = m; else b = m; } i = a; } if (!L.ok[i] || T.cars.reduce((k, c) => k + (c.road !== 'parked'), 0) >= TRAFFIC.most || (narrow(L, i) && rnd() > TRAFFIC.few)) return false;
    const line = dir > 0 ? L.on : L.come[rnd() < 0.5 ? 0 : 1], id = pick(use, (m) => OFTEN[m] || 1), spec = specs[id], [colour, , flake] = pick(COLOURS, (c) => c[1]);
    for (const o of T.cars) if (o.road === 'on' && Math.abs(o.s - s) < 26 && o.dir === dir) return false;
    const c = { id: ++ids, model: id, spec, Iz: spec.mass * (0.42 * spec.wheelbase) ** 2 * 1.05, a: 0, b: 0, colour, flake, plate: Math.floor(rnd() * PLATES), dir, line, L, s, i, pace: (dir > 0 ? 0.78 : 0.92) + 0.16 * rnd(), shift: 0, want: 0, road: 'on',      // road: 'on' its line; 'loose' hit; 'soft' one can drive through
      x: 0, y: 0, z: null, h: L.P[i].h, yaw: 0, v: line.V[i], vx: 0, vy: 0, r: 0, steer: 0, brake: 0, spin: 0, blink: 0, hint: L.hint(i), still: 0, beep: 0, hitAt: 0, parked: false, room: 0, show: 1, up: [0, 0, 1], roll: 0, pitch: 0, acc: 0 };
    c.v *= c.pace; place(c, 0); c.seen = c.hint; T.cars.push(c); return true;
  }
  // one that is parked: by the space of a parking mission. q: its middle and which way it looks; hint: of its road's points
  function stand(q, k) { const id = use[(k * 3 + 1) % use.length], spec = specs[id], [colour, , flake] = COLOURS[(k * 5 + 2) % COLOURS.length]; T.cars.push({ id: ++ids, model: id, spec, Iz: spec.mass * (0.42 * spec.wheelbase) ** 2 * 1.05, a: 0, b: 0, colour, flake, plate: k % PLATES, dir: 1, line: L.on, L, s: -1e6, i: 0, pace: 1, shift: 0, want: 0, road: 'parked', x: q.x, y: q.y, z: null, h: q.h, yaw: q.yaw, v: 0, vx: 0, vy: 0, r: 0, steer: 0, brake: 0, spin: k, blink: 0, hint: q.hint, seen: q.hint, still: 0, beep: 0, hitAt: 0, parked: true, show: 1, up: [0, 0, 1], pitch: 0, acc: 0 }); }
  // on its line: where it is and which way it looks
  function place(c, dt) {
    const S = c.L.S, n = c.L.n; c.s += c.v * c.dir * dt; while (c.i < n - 2 && S[c.i + 1] <= c.s) c.i++; while (c.i > 0 && S[c.i] > c.s) c.i--; const i = c.i, f = clamp((c.s - S[i]) / ((S[i + 1] - S[i]) || 1), 0, 1), { X, Y } = c.line, x = lerp(X[i], X[i + 1], f), y = lerp(Y[i], Y[i + 1], f);
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 3), yaw = Math.atan2(Y[b] - Y[a], X[b] - X[a]) + (c.dir > 0 ? 0 : Math.PI); if (dt && c.v > 0.3) { const turn = wrap(yaw - c.yaw); c.steer += (clamp(turn / (c.v * dt) * c.spec.wheelbase, -0.5, 0.5) - c.steer) * Math.min(1, dt * 5); }
    c.shift += clamp(c.want - c.shift, -1.4 * dt, 1.4 * dt) * Math.min(1, c.v / 4); c.yaw = yaw; c.x = x - Math.sin(yaw) * c.shift; c.y = y + Math.cos(yaw) * c.shift; c.vx = c.v; c.vy = 0; c.r = 0; c.spin += c.v * dt / c.spec.wheel; c.hint = c.L.hint(i);
  }
  // twenty times a second: how it drives on
  function think(c, dt) {
    const line = c.line, i = c.i, D = TRAFFIC; let v0 = Math.max(0.1, line.V[i] * c.pace); { const u = c.s - you.s, by = c.dir > 0 && c.L === L && you.on && narrow(L, i) && you.v > 1; c.room = by && u > -9 && u < D.let.near ? Math.min(3, c.room + (u > 0 ? dt : 0)) : 0; } const lets = c.room > D.let.wait; if (lets) v0 = Math.min(v0, D.let.slow); let acc = D.accel * (1 - (c.v / v0) ** 4); if (c.v > v0) acc = Math.max(-D.brake, -(c.v - v0) * 1.5);
    const lead = (gap, dv) => { const s = D.gap + Math.max(0, c.v * D.head + c.v * dv / (2 * Math.sqrt(D.accel * D.brake))); return D.accel * (1 - (c.v / v0) ** 4 - (s / Math.max(0.3, gap)) ** 2); };
    c.want = lets ? D.let.left : 0; for (const o of T.cars) { if (o === c || o.road === 'soft') continue; const dx = o.x - c.x, dy = o.y - c.y, along = o.road === 'on' && o.L === c.L; if (Math.abs(dx) + Math.abs(dy) > 180) continue; const u = dx * Math.cos(c.yaw) + dy * Math.sin(c.yaw), w = -dx * Math.sin(c.yaw) + dy * Math.cos(c.yaw), ds = (o.s - c.s) * c.dir, far = !along ? u : ds <= 0 ? ds : Math.min(ds, Math.hypot(dx, dy)), rel = o.road === 'on' ? o.v * Math.cos(o.yaw - c.yaw) : 0; if (o.road === 'parked' || (o.road === 'loose' && o.v < 0.3)) { const wl = w + c.shift; if (u > -6 && u < 32 && wl > 0.3 && wl < 2.6) { c.want = Math.min(c.want, wl - 2.05); if (u < 0 || u > 10 || w > 1.85) continue; } }      // (what stands at the kerb: round it)
      if (far <= 0 || far > 90 || (along ? o.dir !== c.dir || (o.line !== c.line && Math.hypot(c.line.X[o.i] - o.line.X[o.i], c.line.Y[o.i] - o.line.Y[o.i]) > 2.6 && Math.hypot(c.line.X[c.i] - o.line.X[c.i], c.line.Y[c.i] - o.line.Y[c.i]) > 2.6) : Math.abs(w) > 1.9 || rel < -2)) continue; acc = Math.min(acc, lead(far - o.spec.half.length - c.spec.half.length, c.v - rel)); }
    // you, in front of it
    let horn = false; { const dx = you.x - c.x, dy = you.y - c.y, co = Math.cos(c.yaw), si = Math.sin(c.yaw), u = dx * co + dy * si, w = -dx * si + dy * co, rel = you.v * Math.cos(you.yaw - c.yaw); if (u > 0 && u < 110 && !(c.L === L && you.on && (you.s - c.s) * c.dir < -1 && u < 14)) { const wl = w + c.shift; if (you.v < 1 && u < 32 && wl > 0.5 && wl < 2.6) c.want = Math.min(c.want, wl - 2.1); const side = Math.abs(w), here = side < 2.05, meet = rel < -2, t = u / Math.max(1, c.v - rel);
      if (here && !(meet && t > 4.5)) { acc = Math.min(acc, lead(u - c.spec.half.length - 2.4, c.v - rel)); if (meet && t < 2.6 && side < 1.7) { acc = Math.min(acc, -D.hard); horn = true; } if (rel < 1 && u < 18 && c.v < 1) horn = c.still > 4 && c.still % 9 < 0.8; }
      if (meet && side < 2.6 && u < 80 && !c.want) c.want = 0.7; } }      // (it makes room on its own side)
    for (const [a, b] of c.L.tight) { const d = c.dir > 0 ? a - i : i - b; if (d < 0 || d > 45) continue; for (const o of T.cars) if (o.road === 'on' && o.L === c.L && o.dir !== c.dir && o.v > 0.05) { const e = o.dir > 0 ? a - o.i : o.i - b, past = o.dir > 0 ? o.i > b : o.i < a; if (!past && (e < d || (e === d && o.id < c.id)) && e < 45) { acc = Math.min(acc, lead(d + 1, c.v)); break; } } }
    // the part with traffic ends: it draws in to the side and stops there
    { let end = Infinity; for (let k = 2; k < 90; k += 4) { const j = i + c.dir * k; if (j < 1 || j >= c.L.n - 1 || !c.L.ok[j]) { end = k; break; } } if (end < 80) { c.want = 0.9; c.blink = 1; acc = Math.min(acc, c.v > 0.4 ? -(c.v * c.v) / (2 * Math.max(1.5, end - 14)) : -1); c.parked = end < 22; } else { c.parked = false; const j = clamp(i + c.dir * 40, 0, c.L.n - 1), P = c.L.P, turn = P[j].R !== P[i].R ? wrap(P[j].yaw - P[i].yaw) * (c.dir > 0 ? 1 : 1) : 0; c.blink = Math.abs(turn) > 0.5 ? Math.sign(turn) : lets ? 1 : 0; } }
    acc = clamp(acc, -D.hard, D.accel); c.acc = acc; c.brake = acc < -0.5 || c.v < 0.2 ? 1 : 0; if (horn && c.honkAt !== undefined ? tick - c.honkAt > 480 : horn) { c.honkAt = tick; c.beep = 0.5 + 0.3 * (c.id % 3); }
  }
  // loose: brakes on, tyres scrubbing, walls and the road's edges
  function slide(c, dt) {
    const v = Math.hypot(c.vx, c.vy); c.vx -= Math.sign(c.vx) * Math.min(Math.abs(c.vx), 5.2 * dt); c.vy -= Math.sign(c.vy) * Math.min(Math.abs(c.vy), 7.6 * dt); c.r -= Math.sign(c.r) * Math.min(Math.abs(c.r), (2.2 + 1.2 * Math.abs(c.r)) * dt); const co = Math.cos(c.yaw), s = Math.sin(c.yaw), wx = c.vx * co - c.vy * s, wy = c.vx * s + c.vy * co; c.x += wx * dt; c.y += wy * dt; c.yaw += c.r * dt; { const k = Math.cos(c.yaw), q = Math.sin(c.yaw); c.vx = wx * k + wy * q; c.vy = -wx * q + wy * k; }
    c.v = v; c.brake = 1; c.spin += c.vx * dt / c.spec.wheel * 0.3; c.hitAt += dt; c.still = v < 0.25 && Math.abs(c.r) < 0.1 ? c.still + dt : 0;
    if (v > 0.05) { if (track.net && track.net.blocks) { track.net.blocks.z = c.h; hitHome(c, track.net.blocks, c.spec.half, 0); }
      const l = locate(track, c.x, c.y, c.hint), g = groundAt(track, l), lim = (l.d > 0 ? g.wallL : g.wallR) - c.spec.half.width; c.hint = l.i; if (Math.abs(l.d) > lim && lim > 2) { const k = -Math.sign(l.d), nx = -l.ty * k, ny = l.tx * k; c.x += nx * (Math.abs(l.d) - lim); c.y += ny * (Math.abs(l.d) - lim); contact(c, -nx * c.spec.half.width, -ny * c.spec.half.width, nx, ny, restitution, CRASH.wallFriction); } }
    // a touch, and it still stands on its line: it goes on; else it stays, and after a while one can drive through it
    if (c.still > 2.5 && c.soft_ && Math.abs(offLine(c)) < 0.8) { c.road = 'on'; c.v = 0; c.still = 0; c.blink = 0; } else if (c.still > TRAFFIC.soft) c.road = 'soft'; else c.blink = 2;
  }
  const offLine = (c) => { const { X, Y } = c.line; let b = c.i, d = Infinity; for (let i = Math.max(0, c.i - 25); i <= Math.min(c.L.n - 1, c.i + 25); i++) { const q = (X[i] - c.x) ** 2 + (Y[i] - c.y) ** 2; if (q < d) { d = q; b = i; } } const a = Math.max(0, b - 2), e = Math.min(c.L.n - 1, b + 2), h = Math.atan2(Y[e] - Y[a], X[e] - X[a]) + (c.dir > 0 ? 0 : Math.PI); if (Math.abs(wrap(h - c.yaw)) > 0.1) return 9; c.i = b; c.s = c.L.S[b] + (c.x - X[b]) * Math.cos(h) * c.dir + (c.y - Y[b]) * Math.sin(h) * c.dir; c.shift = -(c.x - X[b]) * Math.sin(h) + (c.y - Y[b]) * Math.cos(h); return c.shift; };
  Object.assign(T, {
    // way: the one the mission shows (null: nobody new comes; those there drive on until you are past). use_: the models whose files are here; me: your car
    start(way, klass, me, { salt = 1, models: m = null, not = null, parked = null } = {}) {
      cls = klass; seed = 1 + (Math.abs(Math.round(salt * 7919)) % 2147483000); use = (m || models).filter((x) => x !== not); if (!use.length) use = m || models; T.cars.length = 0; L = way ? makeLanes(track, way, cls) : null; live = !!L; if (!L) return;
      at = placeOn(L, me.x, me.y, 0, 400).i; const s = L.S[at]; nextCome = s + TRAFFIC.first + 160 * rnd(); nextOn = s + TRAFFIC.first + 140 + 260 * rnd(); if (parked) parkedAt(parked.box, parked.cars).forEach(stand); T.lay(me);
    },
    // another way (you left the first one): those who are there keep theirs
    reroute(way, me) { if (!live || !way) return; L = makeLanes(track, way, cls); at = placeOn(L, me.x, me.y, 0, 400).i; const s = L.S[at]; nextCome = s + TRAFFIC.ahead * 0.8; nextOn = s + TRAFFIC.ahead; },
    stop() { live = false; }, clear() { live = false; L = null; T.cars.length = 0; },
    lay(me) {
      if (!live) return; const q = placeOn(L, me.x, me.y, at); you.on = q.off < 14; if (q.off < 40) { at = q.i; you.s = q.s; } const s = you.s, D = TRAFFIC, step = D.every[cls] * D.you;
      while (nextCome < s + D.ahead && nextCome < L.len - 20) { if (nextCome > s + 60) put(nextCome, -1); nextCome += step * (0.6 + 0.8 * rnd()); } while (nextOn < s + D.ahead && nextOn < L.way.len - 120) { if (nextOn > s + 60) put(nextOn, 1); nextOn += D.slower[cls] * (0.6 + 0.8 * rnd()); }
    },
    // one step of the physics, after your car's own. st: its state (track.js): what it hit goes in there as if it were a wall that gives way
    step(car, st, dt) {
      if (!T.cars.length && !live) return 0; tick++; const co = Math.cos(car.yaw), si = Math.sin(car.yaw); Object.assign(you, { x: car.x, y: car.y, yaw: car.yaw, v: Math.hypot(car.vx, car.vy) * Math.sign(car.vx || 1) }); if (tick % 12 === 0) T.lay(car);
      let worst = 0; for (let k = T.cars.length - 1; k >= 0; k--) {
        const c = T.cars[k]; if (c.beep > 0) c.beep -= dt; if (c.road === 'on') { if ((tick + 3 * c.id) % 12 === 0) { think(c, 12 * dt); c.h = c.L.P[c.i].h; } c.v = Math.max(0, c.v + c.acc * dt); c.still = c.v < 0.2 ? c.still + dt : 0; place(c, dt); } else if (c.road === 'loose') slide(c, dt); else if (c.road === 'soft') c.show += (TRAFFIC.see - c.show) * Math.min(1, dt * 3);
        const dx = car.x - c.x, dy = car.y - c.y, d2 = dx * dx + dy * dy; if (tick % 24 === k % 24) { const back = dx * co + dy * si; if (d2 > TRAFFIC.behind ** 2 && (c.road !== 'parked' || !live) && (back > 0 || !live || d2 > 700 ** 2)) { T.cars.splice(k, 1); continue; } }
        if (d2 > 49 || c.road === 'soft' || isGhost(car) || Math.abs(c.h - car.z) > 1.8) continue; const t = carsTouch(car, c); if (!t) continue;
        const at = c.v, h = carsHit(car, c, t), rub = c.road === 'on' && h.vn < TRAFFIC.rub, a = rub ? 1 : c.spec.mass / (car.spec.mass + c.spec.mass); if (rub) c.v = at;      // (leaning on one that drives: it holds its line, you give way)
        car.x += t.nx * t.depth * a; car.y += t.ny * t.depth * a; c.x -= t.nx * t.depth * (1 - a); c.y -= t.ny * t.depth * (1 - a); if (c.road === 'on' && !rub) { c.soft_ = h.vn < 2.2; c.road = 'loose'; c.hitAt = 0; c.still = 0; } else if (h.vn > 2.2) c.soft_ = false;
        if (h.vn > 0) { rollKick(car, sideways(car, h.jx, h.jy), hitHeight(car.spec, 'wall')); worst = Math.max(worst, h.vn); if (st) { st.hitSolid = Math.max(st.hitSolid || 0, h.vn); if (st.hits) st.hits.push({ kind: 'car', ax: t.x - car.x, ay: t.y - car.y, nx: t.nx, ny: t.ny, vn: h.vn, jx: h.jx, jy: h.jy, vt: h.vt, e: restitution(h.vn), low: 0.25, high: 0.95 }); } }
      }
      T.touched = worst; return worst;
    },
    // the replay's tape keeps it with your car (replay.js): the same steps give the same traffic
    save: () => ({ live, L, at, cls, nextCome, nextOn, ids, tick, seed, use, you: { ...you }, cars: T.cars.map((c) => ({ ...c, up: c.up.slice() })) }),
    load(s) { ({ live, L, at, cls, nextCome, nextOn, ids, tick, seed, use } = s); Object.assign(you, s.you); T.cars.length = 0; for (const c of s.cars) T.cars.push({ ...c, up: c.up.slice() }); },
    // once a picture: how high each stands and how the road leans under it
    settle(dt) {
      for (const c of T.cars) { const l = locate(track, c.x, c.y, c.road === 'on' ? c.hint : c.seen), g = groundAt(track, l); c.seen = l.i; c.up[0] = -(g.slopeAlong * l.tx - g.slopeSide * l.ty); c.up[1] = -(g.slopeAlong * l.ty + g.slopeSide * l.tx); c.z = c.z == null || g.height > c.z ? g.height : Math.max(g.height, c.z - 9 * dt); const want = c.road === 'on' ? c.acc : c.v > 0.3 ? -5 : 0; c.pitch += (clamp(want * 0.0055, -0.03, 0.03) - c.pitch) * Math.min(1, dt * 6);  }
    },
  });
  return T;
}
