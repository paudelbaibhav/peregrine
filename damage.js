// Crash damage, the thinking half: how deep a hit goes, what it does to every point of the car, and what comes loose. Plain maths, no
// Three.js, tested in Node (test/damage.mjs). damageview.js draws it; which parts a car has and how strong they are is its own list
// (cars/<car>_damage.js). Notes, sources and how to give a new car its damage: DAMAGE_NOTES.md.
//
// There are no crash models. The car's own points are pushed, so the damage is where the hit was, from where it came and as deep as
// its energy goes. Only looks: the physics (crash.js) finds the hits and never reads anything of this.
//
// 1. How deep. Crash investigators work out a car's speed from its crush: per metre of width the force grows with the depth,
//      F = A + B c,   so the energy to crush it c metres deep is   E = width (A c + B c^2 / 2)
//    A and B come from crash tests: 742 N/cm and 109 N/cm^2 for the front of a saloon (JS Held, "Vehicle Frontal Crush Stiffness
//    Coefficients Trends", 75.65 kg/cm and 11.07 kg/cm^2). Checked against a real one: a 1,850 kg Outback at 56 km/h into a barrier
//    (NHTSA NCAP-KAR-15-005) ended 44 cm shorter in the middle and 20 at the corners; this gives 44 and about 20.
//    What is already crushed is harder to crush further, so a second hit goes on where the first one ended. Below about 8 km/h
//    nothing bends (the study's damage onset): the bumper gives and comes back, and only the paint and the lamps know.
// 2. Every point. Metal does not vanish at the wall: what was d metres behind the skin moves c (1 - d/L)^p, so the nose is
//    short, the wing behind it is shorter, and the door is where it was.
// 3. Folds. A sheet that got shorter by a share e has to go somewhere: it folds, and a fold of length l stands l sqrt(e) / pi high.

export const CRUSH = {
  onset: 2.2,             // m/s into the thing hit: below it nothing bends [8 km/h, as in the study above]
  power: 1.6,             // how the crush fades behind the skin
  zone: [0.30, 2.2],      // the length that crumples: this much and this many times the depth
  tall: 0.33,             // m: the height of the zone that A and B are measured over (bumper to bonnet edge) [measured on the Sabre]
  keep: 0.35,             // of the sliding speed's drag, what bends the metal along the wall
  folds: [[0.36, 0.55], [0.13, 0.30]],   // fold length (m) and its share of the shortening
  stiff: 0.09,            // a sheet takes this much shortening before it folds
};
// for a car that names none of its own. kN per metre of width, kN per square metre. Front: see above. Side, rear and roof
// [estimate, from the same kind of table: a side is soft, a rear a little softer than a front; the roof from the WRX's own test, 78 kN]
export const STIFF = { front: [74, 1086], rear: [66, 640], side: [28, 420], roof: [60, 1500] };
export const DEEPEST = { front: 0.98, rear: 0.85, side: 0.30, roof: 0.16 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// smooth noise, -1..1, the same everywhere for the same place
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const p = (hash(i, j, k) * (1 - a) + hash(i + 1, j, k) * a) * (1 - b) + (hash(i, j + 1, k) * (1 - a) + hash(i + 1, j + 1, k) * a) * b;
  const q = (hash(i, j, k + 1) * (1 - a) + hash(i + 1, j, k + 1) * a) * (1 - b) + (hash(i, j + 1, k + 1) * (1 - a) + hash(i + 1, j + 1, k + 1) * a) * b;
  return (p * (1 - c) + q * c) * 2 - 1;
}

// ---------------------------------------------------------------- the car
// list: the car's own part list. skin: { P, N, area } points of its outer skin (damageview.js takes them from the model)
export function createDamage(spec, list, skin) {
  const parts = {};
  for (const [name, p] of Object.entries(list.parts)) parts[name] = { name, ...p, hurt: 0, touched: 0, state: 'whole', points: [], push: [0, 0, 0] };
  return { spec, list, parts, hits: [], count: 0, stiff: { ...STIFF, ...list.stiff }, deepest: { ...DEEPEST, ...list.deepest }, skin: skin && { ...skin, rest: skin.P.slice(), done: new Float32Array(skin.area.length) }, worst: 0 };
}
export function mend(D) {
  D.hits.length = 0; D.count = 0; D.worst = 0; if (D.skin) { D.skin.P.set(D.skin.rest); D.skin.done.fill(0); }
  for (const p of Object.values(D.parts)) { p.hurt = p.touched = 0; p.state = 'whole'; p.push = [0, 0, 0]; }
}

// ---------------------------------------------------------------- one hit
// what the car met, in the car's own frame (x forward, y up, z right; metres; 0 on the ground between the axles):
//   n      which way it pushes the car (unit)       at    where it touches, [x, z] matters for a post
//   kind   'wall' a flat face, 'post' a trunk or stone of radius r      low, high   the height it reaches from and to
//   energy J that went into the metal                slide  the speed along the face, a vector
// The two numbers every point needs: how far behind the thing's face it lies (t, before the crush) and how much of the crush it gets (w).
const RES = { t: 0, w: 0 };
function reach(h, x, y, z) {
  const n = h.n; let s = x * n[0] + y * n[1] + z * n[2], w = 1;
  if (h.kind === 'post') {      // round: its face falls away to both sides, and past its edge the sheet is only drawn in
    const q = x * h.l[0] + z * h.l[2] - h.q, a = Math.abs(q), r = h.r;
    if (a < r) s += r - Math.sqrt(r * r - q * q); else { s += r; const e = (a - r) / h.wide; w = e > 2.2 ? 0 : Math.exp(-e * e); }
  }
  if (y > h.high || y < h.low) { const e = (y > h.high ? y - h.high : h.low - y) / h.tall; w *= e > 2.2 ? 0 : Math.exp(-e * e); }
  RES.t = s - h.s0; RES.w = w; return RES;
}
// how stiff the car is where it is pushed from, and how deep it can go at all
function stiffness(D, n) {
  const w = { front: Math.max(0, -n[0]) ** 2, rear: Math.max(0, n[0]) ** 2, side: n[2] ** 2, roof: n[1] ** 2 }; let A = 0, B = 0, deep = 0, s = 0;
  for (const k in w) { A += w[k] * D.stiff[k][0]; B += w[k] * D.stiff[k][1]; deep += w[k] * D.deepest[k]; s += w[k]; }
  return { A: A / s * 1000, B: B / s * 1000, deep: deep / s };
}
// How deep this hit goes, and the hit as the drawing half needs it. null: nothing bent.
export function takeHit(D, q) {
  const n = unit(q.n), h = { kind: q.kind || 'wall', n, r: q.r || 0.2, low: q.low ?? -9, high: q.high ?? 9, l: null, q: 0, s0: 0, depth: 0, wide: 0.2, tall: 0.14, zone: 0.3, drag: [0, 0, 0], energy: q.energy };
  if (h.kind === 'post') { h.l = unit([-n[2], 0, n[0]]); h.q = q.at[0] * h.l[0] + q.at[2] * h.l[2]; }
  const S = D.skin, N = S.area.length, { A, B, deep } = stiffness(D, n);
  // where it first touches: the furthest point of the skin as it is now
  let s0 = Infinity; for (let i = 0; i < N; i++) { const e = reach(h, S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2]); if (e.w > 0.5 && e.t < s0) s0 = e.t; }
  if (!Number.isFinite(s0)) return null; h.s0 = s0;
  // the skin that faces it, nearest first in thought: its share of the work at every depth
  const T = [], W = [], C = []; for (let i = 0; i < N; i++) { const f = -(S.N[3 * i] * n[0] + S.N[3 * i + 1] * n[1] + S.N[3 * i + 2] * n[2]); if (f < 0.12) continue; const e = reach(h, S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2]); if (e.w < 0.05 || e.t > deep) continue; T.push(e.t); W.push(S.area[i] * f * e.w); C.push(S.done[i]); }
  const a = A / CRUSH.tall, b = B / CRUSH.tall;
  const work = (d) => { let E = 0; for (let i = 0; i < T.length; i++) { const c = d - T[i]; if (c > 0) E += W[i] * (a * c + b * (C[i] * c + c * c / 2)); } return E; };
  let lo = 0, hi = deep; if (q.energy <= 0) hi = 0; else if (work(hi) > q.energy) { for (let k = 0; k < 15; k++) { const m = (lo + hi) / 2; if (work(m) > q.energy) hi = m; else lo = m; } }
  h.depth = hi; if (h.depth < 0.004) return null;
  h.wide = 0.10 + 0.42 * h.depth; h.tall = 0.08 + 0.34 * h.depth; h.zone = CRUSH.zone[0] + CRUSH.zone[1] * h.depth;
  if (q.slide) { const v = Math.hypot(...q.slide), k = v > 0.5 ? CRUSH.keep * h.depth * Math.min(1, v / Math.max(1, q.vn || v)) / v : 0; h.drag = q.slide.map((x) => x * k); }
  // the skin itself moves with it, and remembers how far it has been crushed (it is harder there from now on)
  const p = [0, 0, 0], v = [0, 0, 0]; for (let i = 0; i < N; i++) { p[0] = S.P[3 * i]; p[1] = S.P[3 * i + 1]; p[2] = S.P[3 * i + 2]; const c = bend(h, p, v); if (c) { S.P[3 * i] = p[0]; S.P[3 * i + 1] = p[1]; S.P[3 * i + 2] = p[2]; S.done[i] += c; } }
  D.count++; D.worst = Math.max(D.worst, h.depth); return h;
}
// One point p under one hit: moves it, adds to its shortening e (a vector along the push), and returns how far it went.
export function bend(h, p, e) {
  const { t, w } = reach(h, p[0], p[1], p[2]); if (w < 0.004 || t >= h.zone) return 0;
  const n = h.n, x = 1 - (t > 0 ? t : 0) / h.zone, f = Math.pow(x, CRUSH.power - 1), c = h.depth * w * f * x, g = CRUSH.power * h.depth / h.zone * w * f, k = w * f * x;
  p[0] += n[0] * c + h.drag[0] * k; p[1] += n[1] * c + h.drag[1] * k; p[2] += n[2] * c + h.drag[2] * k;
  e[0] += n[0] * g; e[1] += n[1] * g; e[2] += n[2] * g; return c;
}
// can this hit reach a box at all? (min, max: the box in the car's frame)
export function reaches(h, lo, hi) {
  const n = h.n; let s = 0; for (let k = 0; k < 3; k++) s += n[k] > 0 ? n[k] * lo[k] : n[k] * hi[k];
  if (s - h.s0 >= h.zone) return false; if (lo[1] > h.high + 2.2 * h.tall || hi[1] < h.low - 2.2 * h.tall) return false;
  if (h.kind === 'post') { let a = 0, b = 0; for (const k of [0, 2]) { a += h.l[k] > 0 ? h.l[k] * lo[k] : h.l[k] * hi[k]; b += h.l[k] > 0 ? h.l[k] * hi[k] : h.l[k] * lo[k]; } const m = h.r + 2.2 * h.wide; if (a - h.q > m || b - h.q < -m) return false; }
  return true;
}

// ---------------------------------------------------------------- up to the wall
// The physics' box keeps its full size, so a car whose nose is 60 cm shorter used to stand 60 cm off the wall it had hit. A real one goes on into the wall while its
// nose folds. So the drawn car (only the drawn one) goes on by what the skin lost on the side that touches, and gives it back over the next metres it rolls.
// How much shorter the car is, seen along n (the car's frame, away from the thing): 0 for a whole one. q: as contactOf gives it.
export function shorter(D, q) {
  const S = D.skin; if (!S || !D.count) return 0; const n = q.n, post = q.kind === 'post', l = post ? unit([-n[2], 0, n[0]]) : null, c = post ? q.at[0] * l[0] + q.at[2] * l[2] : 0, wide = (q.r || 0.2) + 0.12, lo = Math.max(q.low ?? -9, 0.25), hi = Math.min(q.high ?? 9, 1.1);
  let a = Infinity, b = Infinity; const R = S.rest, P = S.P;
  for (let i = 0; i < S.area.length; i++) {
    const o = 3 * i; if (R[o + 1] < lo || R[o + 1] > hi) continue; if (post && Math.abs(R[o] * l[0] + R[o + 2] * l[2] - c) > wide) continue;
    const r = R[o] * n[0] + R[o + 2] * n[2], p = P[o] * n[0] + P[o + 2] * n[2]; if (r < a) a = r; if (p < b) b = p;
  }
  return Number.isFinite(a) ? clamp(b - a, 0, 1) : 0;
}
export const LEAN = { hold: 0.12, back: 1.3, least: 1.2, share: 1 };      // s a touch counts on (a real one lasts a tenth of a second; the physics' is over at once and the car already on its way back); m rolled until about two thirds is given back; m/s, and the share of the hit's speed, that the car goes on at
export const createLean = () => ({ x: 0, y: 0, nx: 0, ny: 0, gap: 0, px: 0, py: 0, since: 9, v: 0 });
// a touch: n (world, away from the thing), how much shorter the car is there (m), how fast it came (m/s), where the physics has the car (x, y)
export function touchLean(L, nx, ny, gap, vn, x, y) { L.nx = nx; L.ny = ny; L.gap = gap; L.px = x; L.py = y; L.since = 0; L.v = Math.max(L.v, vn); }
export function stepLean(L, moved, dt, x, y) {
  L.since += dt; if (L.since <= LEAN.hold && L.gap > 0) { const far = L.gap + clamp((x - L.px) * L.nx + (y - L.py) * L.ny, 0, L.gap), dx = -L.nx * far - L.x, dy = -L.ny * far - L.y, d = Math.hypot(dx, dy), k = d > 1e-5 ? Math.min(1, Math.max(LEAN.least, LEAN.share * L.v) * dt / d) : 0; L.x += dx * k; L.y += dy * k; }
  else { const k = Math.exp(-moved / LEAN.back); L.x *= k; L.y *= k; } L.v *= Math.exp(-dt / 0.4); return L;
}

// ---------------------------------------------------------------- the folds
// How far a sheet stands out of its smooth, crushed shape at p (its place on the whole car), along its own normal N. e: its
// shortening. Folds run across the push; where the push meets the sheet head on it only gets dents. crisp: 1 metal, less for plastic.
const tri = (x) => { x -= Math.floor(x); return Math.abs(2 * x - 1) * 2 - 1; };     // a fold: flat sides, a sharp ridge
// w1, w2: the two slow noises at p (foldNoise), worked out once while loading
export const foldNoise = (x, y, z) => [noise(x * 2.3 + 11, y * 2.3, z * 2.3), noise(x * 6.1, y * 6.1 + 5, z * 6.1)];
export function fold(p, N, e, crisp, w1, w2) {
  const el = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]); if (el < CRUSH.stiff) return 0;
  const u = e[0] / el, v = e[1] / el, w = e[2] / el, f = u * N[0] + v * N[1] + w * N[2], along = Math.sqrt(Math.max(0, 1 - f * f)), s = Math.min(0.85, (el - CRUSH.stiff) * 1.12);
  const d = p[0] * u + p[1] * v + p[2] * w; let o = 0;
  if (along > 0.05) {      // across: the line in the sheet that the fold runs along. Sheet metal crumples in flat pieces between straight ridges
    const ax = (N[1] * w - N[2] * v) / along, ay = (N[2] * u - N[0] * w) / along, az = (N[0] * v - N[1] * u) / along, c = p[0] * ax + p[1] * ay + p[2] * az, [l1, s1] = CRUSH.folds[0], [l2, s2] = CRUSH.folds[1], k = Math.sqrt(s) / Math.PI * along;
    o += l1 * Math.sqrt(s1) * k * (tri(d / l1 + 0.42 * w1 + 0.10 * c) * (0.75 + 0.35 * w1) + 0.30);
    o += l2 * Math.sqrt(s2) * k * 0.42 * (tri((d * 0.82 + c * 0.57) / l2 + 0.55 * w1) + tri((d * 0.86 - c * 0.51) / (l2 * 1.37) + 0.45 * w2)) * (0.7 + 0.5 * w2);
  }
  // struck head on it only gets dents, flat ones with corners
  const h = 1 - 0.75 * along; if (h > 0.05) o += Math.min(0.045, 0.10 * s) * h * (0.8 * w1 + 0.45 * tri(p[0] * 1.1 + p[1] * 1.7 + p[2] * 1.3 + 0.35 * w1) + 0.22 * tri(p[1] * 3.1 - p[2] * 2.4 + p[0] * 2.0 + 0.4 * w1));
  return o * crisp;
}
// A bonnet (or a boot lid) is held at both ends: made shorter it folds up in the middle like a tent, along the line it was made to fold at.
// long: its length, short: how much shorter it got, x: 0 at one end, 1 at the other, at: where the line is
export function tent(long, short, x, at = 0.5, most = 0.24) {
  if (short < 0.004 || x <= 0 || x >= 1) return 0; const now = Math.max(0.2, long - short), H = Math.min(most, 0.5 * Math.sqrt(Math.max(0, long * long - now * now)) * 0.72);
  const k = x < at ? x / at : (1 - x) / (1 - at); return H * (k * (1.18 - 0.18 * k * k));
}

// ---------------------------------------------------------------- what comes loose
// p.loose, p.off, p.breaks: the crush in metres at which a part hangs, falls off, or (lamps and glass) breaks. More hits add up.
// Returns the parts whose state changed: [{ part, from, to }]
const ORDER_ = { whole: 0, broken: 1, loose: 2, off: 3 };
export function hurtParts(D, h, shock = 0) {
  const out = [];
  for (const p of Object.values(D.parts)) {
    let most = 0, sum = 0; const q = [0, 0, 0], e = [0, 0, 0]; for (const o of p.points) { q[0] = o[0]; q[1] = o[1]; q[2] = o[2]; const c = bend(h, q, e); most = Math.max(most, c); sum += c; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; }
    if (most > 0.004) { p.hurt += 0.6 * most + 0.4 * sum / p.points.length; p.touched++; for (let k = 0; k < 3; k++) p.push[k] += h.n[k] * most; }
    const was = p.state, H = p.hurt + (was === 'loose' ? shock : 0); let to = was;      // (what hangs already is shaken off by a jolt it is not even near)
    if (p.breaks != null && H > p.breaks && ORDER_[to] < 1) to = 'broken';
    if (p.loose != null && H > p.loose && ORDER_[to] < 2) to = 'loose';
    if (p.off != null && H > p.off) to = 'off';
    if (to !== was) { p.state = to; out.push({ part: p, from: was, to }); }
  }
  return out;
}

// ---------------------------------------------------------------- from the physics to the car's frame
// r: what crash.js and track.js wrote down: { kind, ax, ay (from the centre of gravity, world), nx, ny, vn, jx, jy, e, r, low, high }
// car: its yaw and its a, b. Returns what takeHit wants, or null for a touch too soft to bend anything.
export function fromPhysics(car, r) {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw), turn = (x, y) => [x * c + y * s, 0, x * s - y * c], mid = (car.a - car.b) / 2, at = turn(r.ax, r.ay); at[0] -= mid;
  const n = turn(r.nx, r.ny), J = r.jx * r.nx + r.jy * r.ny, on = CRUSH.onset, hard = r.vn > on ? 1 - (on / r.vn) ** 2 : 0;
  return { kind: r.r ? 'post' : 'wall', n, at, r: r.r, low: r.low, high: r.high, vn: r.vn, energy: 0.5 * (1 - r.e) * r.vn * J * hard, slide: r.vt ? turn(r.vt[0], r.vt[1]) : null };
}
// what one contact of the physics is in the car's own frame, rolled over or not (damage.js wants x forward, y up, z right)
export function contactOf(car, r) {
  const phi = (car.tip && car.tip.phi) || 0, C = Math.cos(phi), S = Math.sin(phi), roll = ([x, y, z]) => [x, y * C + z * S, -y * S + z * C];
  if (r.kind === 'ground') { const v = car.vx, w = car.vy; return { kind: 'wall', n: roll([0, 1, 0]), at: [0, 0.7, 0], vn: r.vn, energy: r.vn > 1.2 ? r.energy * (1 - (1.2 / r.vn) ** 2) : 0, slide: roll([v, 0, -w]) }; }
  const q = fromPhysics(car, r); if (Math.abs(phi) > 0.2) { q.n = roll(q.n); q.at = [q.at[0], 0.7, q.at[2]]; q.low = -9; q.high = 9; if (q.slide) q.slide = roll(q.slide); if (q.kind === 'post' && Math.abs(q.n[1]) > 0.3) q.kind = 'wall'; }
  return q;
}
