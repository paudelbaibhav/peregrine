// A province as the car drives on it: the real land, streets and houses (land.js), with the road from the center of Dhangadhi to Attariya and back as the lap that everything
// which counts metres goes by (runs, the map, the signs). The lap keeps to the left: up one side of the road, round the ring at Attariya, and down the other. track.js asks here first.
import { createLand, COVER } from './land.js';
const RAD = Math.PI / 180, OPEN = 1e4;
export const RING = { x: -1041.8, y: 5321.0, r: 25.2 };

const bez = (a, b, c, d, n) => { const L = []; for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t; L.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); } return L; };
// the lane's middle on road R at row i, `side` 1 right or -1 left of the road's middle
const lane = (R, i, side) => [R.x[i] + R.ty[i] * R.g[i] * side, R.y[i] - R.tx[i] * R.g[i] * side], dir = (R, i, k) => [R.tx[i] * k, R.ty[i] * k];
const joinTo = (a, da, b, db, k = 0.45) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * k; return bez(a, [a[0] + da[0] * l, a[1] + da[1] * l], [b[0] - db[0] * l, b[1] - db[1] * l], b, Math.max(4, Math.ceil(l * 2.4))); };

function lapPoints(P) {
  const H = P.roads.find((r) => r.name === 'highway'), M = P.roads.find((r) => r.name === 'main'), out = [], run = (R, a, b, side, k) => { for (let i = a; k > 0 ? i <= b : i >= b; i += k) out.push(lane(R, i, side)); };
  // where Main Road runs into the highway
  let hx = 0, best = 1e9; const ex = M.x[M.to], ey = M.y[M.to], tx = M.tx[M.to], ty = M.ty[M.to]; for (let i = H.from; i < H.to; i++) { const u = (H.x[i] - ex) * tx + (H.y[i] - ey) * ty, v = Math.abs((H.x[i] - ex) * ty - (H.y[i] - ey) * tx); if (u > 0 && u < 90 && v < best) { best = v; hx = i; } }
  const m0 = M.from + 8, m1 = M.to - 1, up = hx + 9, down = hx + 13;
  run(M, m0, m1, -1, 1); out.push(...joinTo(lane(M, m1, -1), dir(M, m1, 1), lane(H, up, -1), dir(H, up, 1), 0.62)); const chowk = out.length; run(H, up, H.to - 34, -1, 1);
  // round the ring, clockwise: past the drop between the lanes on the left, in, and out again on its other side
  const e = H.to - 34, a = lane(H, e, -1), z = lane(H, e, 1), on = (w) => [RING.x + Math.cos(w) * RING.r, RING.y + Math.sin(w) * RING.r], at = (w) => [Math.sin(w), -Math.cos(w)], w0 = -2.30, w1 = -0.86 - 2 * Math.PI, IN = [[-1054.0, 5279], [-0.10, 0.995]], OUT = [[-1037.6, 5281], [-0.16, -0.987]];
  out.push(...joinTo(a, dir(H, e, 1), IN[0], IN[1], 0.4), IN[0], ...joinTo(IN[0], IN[1], on(w0), at(w0), 0.4)); const ring = out.length; for (let w = w0; w > w1; w -= 1 / RING.r) out.push(on(w)); out.push(on(w1)); const ringEnd = out.length; out.push(...joinTo(on(w1), at(w1), OUT[0], OUT[1], 0.4), OUT[0], ...joinTo(OUT[0], OUT[1], z, dir(H, e, -1), 0.4));
  // back, and at the end of Main Road round the tip of its middle strip
  run(H, e, down, 1, -1); out.push(...joinTo(lane(H, down, 1), dir(H, down, -1), lane(M, m1 - 6, 1), dir(M, m1 - 6, -1), 0.55)); run(M, m1 - 6, m0, 1, -1);
  { const s0 = lane(M, m0, 1), s1 = lane(M, m0, -1), t = dir(M, m0, -1), r = 6.2, mx = (s0[0] + s1[0]) / 2 + t[0] * 18.5, my = (s0[1] + s1[1]) / 2 + t[1] * 18.5, A = Math.atan2(t[1], t[0]), c = (u) => [mx + Math.cos(u) * r, my + Math.sin(u) * r], k = Math.sign((s0[0] - mx) * -t[1] + (s0[1] - my) * t[0]), a0 = A + k * Math.PI / 2, sweep = [], d = (u) => [Math.sin(u) * k, -Math.cos(u) * k]; for (let q = 0; q <= 18; q++) sweep.push(c(a0 - k * Math.PI * q / 18)); out.push(...joinTo(s0, t, sweep[0], d(a0), 0.4), ...sweep, ...joinTo(sweep.at(-1), d(a0 - k * Math.PI), s1, [-t[0], -t[1]], 0.4)); }
  // even steps of a metre
  const s = [0]; for (let i = 1; i <= out.length; i++) { const p = out[i - 1], q = out[i % out.length]; s.push(s[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); } const len = s[out.length], n = Math.round(len), pts = []; let k = 0; for (let i = 0; i < n; i++) { const d = i * len / n; while (s[k + 1] <= d) k++; const p = out[k], q = out[(k + 1) % out.length], t = (d - s[k]) / (s[k + 1] - s[k] || 1); pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  const f = n / len; return { pts, marks: { chowk: s[chowk] * f, ring: s[ring] * f, ringEnd: s[ringEnd] * f } };
}
const smoothLoop = (v, n, times = 1) => { const N = v.length, h = n >> 1; for (let t = 0; t < times; t++) { const o = new Array(N); let s = 0; for (let i = -h; i <= h; i++) s += v[(i + N) % N]; for (let i = 0; i < N; i++) { o[i] = s / (2 * h + 1); s += v[(i + h + 1) % N] - v[(i - h + N) % N]; } v = o; } return v; };

export function makeProvinceTrack({ land: P, L = createLand(P), homes, profileOf, SURFACES, VERGE, LAND }) {
  const { pts, marks } = lapPoints(P); const X = smoothLoop(pts.map((p) => p[0]), 7, 2), Y = smoothLoop(pts.map((p) => p[1]), 7, 2), n = X.length, V = X.map((x, i) => ({ x, y: Y[i] })); let s = 0; const pv = L.newPave();
  for (let i = 0; i < n; i++) { const p = V[i], q = V[(i + 1) % n], o = V[(i - 1 + n) % n]; p.s = s; p.ds = Math.hypot(q.x - p.x, q.y - p.y); s += p.ds; p.heading = Math.atan2(q.y - o.y, q.x - o.x); const cr = (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x), a = Math.hypot(p.x - o.x, p.y - o.y), c = Math.hypot(q.x - o.x, q.y - o.y); p.k = 2 * cr / (a * p.ds * c || 1); p.radius = Math.abs(p.k) < 1e-9 ? Infinity : 1 / Math.abs(p.k); p.h = L.pave(p.x, p.y, pv).h; p.surface = 'asphalt'; p.turn = null; p.ford = false;
    const R = pv.road >= 0 ? P.roads[pv.road] : null, r = R ? Math.max(0, Math.min(R.n - 1, Math.round(pv.s))) : 0; p.width = R ? (R.dual ? R.w[r] : 2 * R.w[r]) : 9; const b = R ? Math.max(R.builtL[r], R.builtR[r]) / 255 : 0; p.section = b > 0.3 ? 'city' : 'river'; }
  const length = s, S = SURFACES.asphalt, hs = smoothLoop(V.map((p) => p.h), 5), ks = smoothLoop(V.map((p) => p.k), 31); let hx = 0;
  for (let i = 0; i < n; i++) { const p = V[i], a = (i - 1 + n) % n, c = (i + 1) % n; p.h = hs[i]; Object.assign(p, { grip: S.grip, slip: S.slip, slide: S.slide, roll: S.roll, rough: S.rough, joints: 0, ruts: 0, maxBankDeg: 0, wall: p.width / 2 + 0.6, wallL: OPEN, wallR: OPEN, wallH: 3, wallHL: 3, wallHR: 3, edge: 'wall', edgeL: 'city', edgeR: 'city', yardL: 0, yardR: 0, bank: 0, dbank: 0, kSmooth: ks[i], water: 0, openL: true, openR: true }); p.grade = (hs[c] - hs[a]) / (V[a].ds + p.ds); p.vcurv = 0; }
  { const vc = smoothLoop(V.map((p, i) => (hs[(i + 1) % n] - 2 * hs[i] + hs[(i - 1 + n) % n]) / (p.ds * p.ds)), 15, 2); V.forEach((p, i) => { p.vcurv = vc[i]; }); }
  // the bends worth a sign: a run of tight metres
  const turns = []; for (let i = 0; i < n; i++) if (Math.abs(ks[i]) > 1 / 60) { let j = i; while (j < n && Math.abs(ks[j]) > 1 / 90) j++; turns.push({ name: `T${turns.length + 1}`, s: V[i].s, i }); for (let k = i; k < j; k++) V[k].turn = turns[turns.length - 1].name; i = j + 20; }

  // ---------------------------------------------------------------- finding the car
  const G = 64, grid = new Map(); V.forEach((p, i) => { if (i % 4) return; const k = Math.floor(p.x / G) * 4096 + Math.floor(p.y / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }); let lastFar = { x: 1e9, y: 0, i: 0 };
  function nearest(x, y) { let b = -1, bd = 1e18; const cx = Math.floor(x / G), cy = Math.floor(y / G); for (let r = 0; r <= 2 && (b < 0 || r < 2); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const L_ = grid.get((cx + i) * 4096 + cy + j); if (L_) for (const k of L_) { const d = (V[k].x - x) ** 2 + (V[k].y - y) ** 2; if (d < bd) { bd = d; b = k; } } }
    if (b < 0) { if (Math.hypot(lastFar.x - x, lastFar.y - y) < 12) return lastFar.i; for (let k = 0; k < n; k += 16) { const d = (V[k].x - x) ** 2 + (V[k].y - y) ** 2; if (d < bd) { bd = d; b = k; } } lastFar = { x, y, i: b }; } return b; }
  function locate(x, y, hint = -1) {
    let b = -1, bd = 1e18; const scan = (m, w) => { for (let k = m - w; k <= m + w; k++) { const i = (k + n) % n, d = (V[i].x - x) ** 2 + (V[i].y - y) ** 2; if (d < bd) { bd = d; b = i; } } }; if (hint >= 0) scan(hint, 24); if (hint < 0 || bd > 30 * 30) { bd = 1e18; b = -1; scan(nearest(x, y), 10); }
    let i = b, p = V[i], q = V[(i + 1) % n], f = ((x - p.x) * Math.cos(p.heading) + (y - p.y) * Math.sin(p.heading)) / p.ds; if (f < 0) { i = (i - 1 + n) % n; q = p; p = V[i]; f = ((x - p.x) * Math.cos(p.heading) + (y - p.y) * Math.sin(p.heading)) / p.ds; } f = Math.max(0, Math.min(1, f));
    const hx_ = Math.cos(p.heading) * (1 - f) + Math.cos(q.heading) * f, hy_ = Math.sin(p.heading) * (1 - f) + Math.sin(q.heading) * f, l = Math.hypot(hx_, hy_), cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f, tx = hx_ / l, ty = hy_ / l; return { i: b, a: i, f, s: (p.s + f * p.ds) % length, d: -(x - cx) * ty + (y - cy) * tx, tx, ty, x, y, cx, cy };
  }

  // ---------------------------------------------------------------- the ground under it
  const q0 = L.newAt(), q1 = L.newAt(), KINDS = [null, 'asphalt', 'gravel', 'dirt', 'slabs']; L.soft = true;
  function groundAt(loc) {
    const p = V[loc.a], q = V[(loc.a + 1) % n], f = loc.f, x = loc.x ?? loc.cx - loc.ty * loc.d, y = loc.y ?? loc.cy + loc.tx * loc.d, u = 1.15, v = 0.7, c = L.drive(x, y, q0), a = (i, j) => L.drive(x + loc.tx * u * i - loc.ty * v * j, y + loc.ty * u * i + loc.tx * v * j, q1).h, fl = a(1, 1), fr = a(1, -1), rl = a(-1, 1), rr = a(-1, -1), mean = (fl + fr + rl + rr) / 4, mid = c.h;
    const surf = c.what === 1 ? 'asphalt' : c.what === 2 ? (c.kind === 3 ? 'gravel' : 'slabs') : c.what === 4 ? KINDS[P.lines[c.line].kind] || 'gravel' : null, on = Math.abs(loc.d) < 25 && c.what === 1, W = surf ? SURFACES[surf] : null, g = { h: p.h + (q.h - p.h) * f, grade: p.grade, vcurv: on ? p.vcurv + (q.vcurv - p.vcurv) * f : 0, bank: 0, dbank: 0, kSmooth: on ? p.kSmooth : 0, water: 0, width: W ? 2e3 : 0.02, wall: OPEN, wallL: OPEN, wallR: OPEN, wallH: 3, wallHL: 3, wallHR: 3, section: p.section, ford: false, land: W ? 0 : 1, surface: surf || 'dirt' };
    const B = W || VERGE; g.grip = B.grip; g.slip = B.slip; g.slide = B.slide; g.roll = B.roll; g.rough = W ? (surf === 'gravel' ? 120 : W.rough) : LAND.rough; g.joints = W && surf === 'slabs' ? 0.4 : 0; g.ruts = 0; if (!W) g.bare = 1;
    g.height = mean + (mid - mean) * 0.25; g.slopeAlong = (fl + fr - rl - rr) / (4 * u); g.slopeSide = (fl + rl - fr - rr) / (4 * v); g.what = c.what; if (c.water > 0.45 && c.what === 0) { const level = L.waterAt(x, y) ?? -1e9; g.wade = Math.max(0, Math.min(0.5, level - g.height)); } return g;
  }

  // ---------------------------------------------------------------- what it can hit: houses and yard walls, the fence in the middle strip, posts
  const NONE = [], CELL = 32, cache = new Map(); const extra = [];      // (extra: whoever places something solid adds a function (i, j) -> boxes)
  function boxesIn(i, j) { const k = i * 8192 + j; let B = cache.get(k); if (B) return B; B = []; const x0 = i * CELL, y0 = j * CELL; for (const h of homes.around(x0 + CELL / 2, y0 + CELL / 2, CELL / 2 + 4)) { const r = Math.hypot(h.w, h.d) / 2; if (h.x + r < x0 || h.x - r > x0 + CELL || h.y + r < y0 || h.y - r > y0 + CELL) continue; B.push({ x: h.x, y: h.y, ax: -Math.sin(h.a), ay: Math.cos(h.a), hu: h.w / 2, hv: h.d / 2, kind: 'wall', house: h }); } for (const f of extra) B.push(...f(i, j)); if (cache.size > 900) cache.delete(cache.keys().next().value); cache.set(k, B); return B; }
  const blocks = { z: null, extra, near: (x, y, r) => { const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((y - r) / CELL), j1 = Math.floor((y + r) / CELL); let out = NONE; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const b of boxesIn(i, j)) { const e = Math.hypot(b.hu, b.hv) + r; if (Math.abs(b.x - x) < e && Math.abs(b.y - y) < e) { if (out === NONE) out = []; if (!out.includes(b) && !(b.id && out.some((o) => o.id === b.id))) out.push(b); } } return out; } };
  const inHouse = (x, y, m = 0) => blocks.near(x, y, m + 0.1).some((b) => { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * b.ax + dy * b.ay) < b.hu + m && Math.abs(-dx * b.ay + dy * b.ax) < b.hv + m; });

  // what a square of streets holds that a car can hit (street.js): it comes from the worker with the square itself
  const held = new Map(); extra.push((i, j) => held.get(i * 8192 + j) || NONE);
  function standing(si, sj, H) { const cells = new Map(); for (let k = 0; k < H.length; k += 7) { const b = { id: `${si},${sj},${k}`, x: H[k], y: H[k + 1], ax: H[k + 2], ay: H[k + 3], hu: H[k + 4], hv: H[k + 5], kind: 'wall' }, e = Math.hypot(b.hu, b.hv) + 0.2; for (let i = Math.floor((b.x - e) / CELL); i <= Math.floor((b.x + e) / CELL); i++) for (let j = Math.floor((b.y - e) / CELL); j <= Math.floor((b.y + e) / CELL); j++) { const c = i * 8192 + j; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(b); } } for (const [c, L] of cells) { held.set(c, L); cache.delete(c); } if (held.size > 6000) for (const c of held.keys()) { held.delete(c); cache.delete(c); if (held.size < 4000) break; } }

  // the streets round a spot, for the small map: squares of 512 m, each street as one path
  const tiles = new Map(); function paths(x, y, r) { const out = [], S = 512; for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) for (let j = Math.floor((y - r) / S); j <= Math.floor((y + r) / S); j++) { const k = i * 4096 + j; let T = tiles.get(k); if (!T) { T = { small: new Path2D(), wide: new Path2D(), n: 0 }; const p = P.lineP; for (const l of P.lines) { if (l.kind === 9 || l.kind === 3 && l.half < 1) continue; let pen = false; const Q = l.half > 2.4 ? T.wide : T.small; for (let q = l.at; q < l.at + l.n; q++) { const X = p[2 * q], Y = p[2 * q + 1], near = X > i * S - 90 && X < i * S + S + 90 && Y > j * S - 90 && Y < j * S + S + 90; if (near) { if (pen) Q.lineTo(X, Y); else Q.moveTo(X, Y); } pen = near; } } for (const R of P.roads) { let pen = false; for (let q = R.from; q <= R.to; q += 4) { const near = R.x[q] > i * S - 20 && R.x[q] < i * S + S + 20 && R.y[q] > j * S - 20 && R.y[q] < j * S + S + 20; if (near) { if (pen) T.wide.lineTo(R.x[q], R.y[q]); else T.wide.moveTo(R.x[q], R.y[q]); } pen = near; } } tiles.set(k, T); if (tiles.size > 60) tiles.delete(tiles.keys().next().value); } out.push({ path: T.small, wide: 3, big: false }, { path: T.wide, wide: 7, big: true }); } return out; }

  const nameAt = (x, y) => { const p = L.pave(x, y, pv); if (p.off < 12 && p.road >= 0) return P.roads[p.road].title; const q = L.lines(x, y); return q.line >= 0 && q.street < 4 ? P.lines[q.line].name : null; };
  const ground = { height: L.height, sample: (x, y) => { const e = 0.5, h = L.height(x, y); return { h, gx: (L.height(x + e, y) - L.height(x - e, y)) / (2 * e), gy: (L.height(x, y + e) - L.height(x, y - e)) / (2 * e) }; } };
  return { points: V, length, segs: [], turns, edgePlan: false, startIndex: 20, profile: profileOf(4000), river: null, home: null, net: null, wild: null, ground,
    province: { P, L, homes, locate, groundAt, blocks, inHouse, nameAt, marks, standing, paths } };
}
