// The cliffs of the dry north and the gorge (Dec 25), rock faces too steep for a land with a point every 4 m (worlds/<id>/roads.js CLIFFS and FALLS, from tools/world/plan.py):
//   ochre   the cave cliff at Baluwa Kholsa, after the photos of Shija Jhong at Chhoser: round buttresses with narrow gullies between, flat beds that stand out near the top, fallen earth at the foot,
//           and rows of small dark holes where people once lived, some with a ladder
//   gorge   the wall under the hanging bridge, after the view from the Kushma bridge: broken grey-tan rock with ledges
//   falls   the hill that the Jharana road goes through behind the water: an inner wall, a roof of rock over the road, the face over the drop, and the rock below the road down to the pool
// Plain maths; rockwall.js draws them in its own mesh and paint, netside.js makes the car meet them and keeps plants off them.
import { WORLD } from './world.js';
function h2(i, j) { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function n2(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b; }
const fbm = (x, y) => 0.55 * n2(x, y) + 0.29 * n2(2.1 * x + 7, 2.1 * y + 3) + 0.16 * n2(4.3 * x + 1, 4.3 * y + 9), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a line of corners as points a metre apart, its corners rounded, with the way it runs
function lineOf(L) {
  const P = []; for (let k = 0; k + 1 < L.length; k++) { const [ax, ay] = L[k], [bx, by] = L[k + 1], d = Math.hypot(bx - ax, by - ay), n = Math.round(d); for (let i = 0; i < n; i++) P.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]); } P.push(L.at(-1));
  let Q = P; for (let pass = 0; pass < 2; pass++) Q = Q.map((_, i) => { let x = 0, y = 0, c = 0; const r = Math.min(14, i, Q.length - 1 - i); for (let k = i - r; k <= i + r; k++) { x += Q[k][0]; y += Q[k][1]; c++; } return [x / c, y / c]; });
  return Q.map((q, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)]; return { x: q[0], y: q[1], hd: Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
}
const cache = new WeakMap();
// every free cliff: its line with foot and top at each metre
export function cliffs(track) {
  if (cache.has(track)) return cache.get(track); const H = track.ground && track.ground.height, out = [];
  if (H) for (const c of WORLD.cliffs || []) {
    const P = lineOf(c.line), n = P.length, raw = P.map((q) => { const at = (d) => H(q.x - Math.sin(q.hd) * d, q.y + Math.cos(q.hd) * d); return [Math.min(at(-2), at(0), at(2)), Math.max(at(13), at(17))]; }), soft = (k, r) => raw.map((_, i) => { let s = 0, m = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { s += raw[j][k]; m++; } return s / m; }), foot = soft(0, 6), top = soft(1, 5);
    P.forEach((q, i) => { q.foot = foot[i]; q.top = top[i]; q.h = Math.max(1.5, top[i] - foot[i]); }); out.push({ ...c, P, n });
  }
  cache.set(track, out); return out;
}
// where the face stands: s metres along, up metres over the foot -> metres behind the line (below 0: in front of it). seed: which cliff
function face(look, s, up, h, seed) {
  const v = Math.min(1, up / h), w = 5 * (n2(s / 41, seed) - 0.5) + 1.6 * (n2(s / 13, up / 16 + seed) - 0.5);
  if (look === 'ochre') {
    const a = (s + 3.1 * w) / 15.5, k = Math.floor(a), t = a - k, wide = 0.75 + 0.5 * h2(k, seed), rib = 1 - Math.abs(2 * t - 1) ** (2.2 * wide), a2 = (s + 1.3 * w) / 4.7, rib2 = 1 - Math.abs(2 * (a2 - Math.floor(a2)) - 1) ** 2.4, high = sm(0.58, 0.82, v + 0.12 * (n2(s / 19, seed + 5) - 0.5));
    const bed = (up + 0.9 * n2(s / 23, seed + 2)) / 1.9, b = bed - Math.floor(bed), ledge = (h2(Math.floor(bed), seed + 9) * 1.3 - 0.35) * sm(0, 0.16, b) * (1 - sm(0.80, 1, b));
    return 0.075 * up + 2.5 * (1 - rib) * (1 - 0.35 * high) + 0.75 * (1 - rib2) * (1 - 0.8 * high) - 1.25 * ledge * high - 0.35 * ledge * (1 - high) - 4.4 * Math.max(0, 1 - up / (0.17 * h)) ** 1.7 * (0.5 + 0.7 * n2(s / 11, seed + 3)) + 0.45 * fbm(s / 2.3, up / 3.1 + seed);
  }
  const bed = (up * 0.31 + 2.4 * n2(s / 47, seed + 1)) % 1, step = sm(0, 0.2, bed) * 0.9, big = fbm(s / 24, up / 19 + seed), joint = (1 - Math.abs(2 * n2(s / 5.2, up / 30 + seed + 4) - 1)) ** 9;
  return 0.085 * up + 3.1 * big + step + 1.1 * joint + 1.0 * fbm(s / 4.2, up / 3.4 + seed) - 3.6 * Math.max(0, 1 - up / (0.2 * h)) ** 1.5 * (0.4 + 0.8 * n2(s / 13, seed + 3)) - 1.4;
}
const put = (q, d, z) => [q.x - Math.sin(q.hd) * d, q.y + Math.cos(q.hd) * d, z];
const between = (P, s) => { const i = Math.max(0, Math.min(P.length - 2, Math.floor(s))), f = Math.max(0, Math.min(1, s - i)), a = P[i], b = P[i + 1], m = (k) => a[k] + (b[k] - a[k]) * f; return { x: m('x'), y: m('y'), hd: a.hd + Math.atan2(Math.sin(b.hd - a.hd), Math.cos(b.hd - a.hd)) * f, foot: m('foot'), h: m('h'), top: m('top') }; };
const crest = (c, s, h) => h * (c.look === 'ochre' ? 0.90 + 0.17 * n2(s / 17, 40) + 0.05 * n2(s / 3.7, 41) : 0.97 + 0.06 * n2(s / 9, 42));
// the holes of the old caves: rows of them in the middle third of the tallest buttresses, a few alone high up. { p: the middle [x, y, z], hd, w, t: width and height, ladder }
export function caves(track) {
  const out = []; cliffs(track).forEach((c, seed) => { if (c.look !== 'ochre') return; for (let row = 0; row < 6; row++) for (let s = 60; s < c.n - 60; s += 2.4 + 4.6 * h2(row * 91 + Math.floor(s), 3)) { const q = between(c.P, s), group = n2(s / 34, 71) + 0.22 * n2(s / 9, 72), v = 0.17 + 0.085 * row + 0.02 * h2(Math.floor(s * 7), row); if (group < 0.62 || h2(Math.floor(s * 3), row + 20) < 0.25 + 0.09 * row || q.h < 26) continue;
    const up = v * q.h, a = (s) => face(c.look, s, up, crest(c, s, q.h), seed), d = a(s); if (Math.abs(a(s + 1) - a(s - 1)) > 1.5) continue; const w = 0.55 + 0.75 * h2(Math.floor(s * 5), row + 31), t = w * (1.0 + 0.7 * h2(Math.floor(s * 5), row + 32)); out.push({ c: seed, s, up, d, p: put(q, d, q.foot + up), hd: q.hd + Math.atan2(a(s + 1) - a(s - 1), 2) * 0.8, w, t, ladder: row === 0 && h2(Math.floor(s), 77) < 0.30 }); } }); return out;
}
// the road behind the water: its points, each with how much rock hangs over it (0 at the ends, 1 in the middle)
export function gallery(track) {
  const F = WORLD.falls, R = F && track.net && track.net.byName[F.road]; if (!R) return null; const P = R.points; let m = 0, bd = 1e9; P.forEach((q, i) => { const d = Math.hypot(q.x - F.at[0], q.y - F.at[1]); if (d < bd) { bd = d; m = i; } });
  const at = (i, d, z) => { const a = Math.max(0, Math.min(P.length - 2, Math.floor(i))), f = i - a, A = P[a], B = P[a + 1], x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f, hd = A.heading + (B.heading - A.heading) * f; return [x - Math.sin(hd) * d, y + Math.cos(hd) * d, z]; };
  return { ...F, R, m, at, a: m - F.half - 26, b: m + F.half + 26, over: (i) => sm(F.half + 16, F.half - 4, Math.abs(i - m)) };
}
// ---- the meshes: columns of points [x, y, z]; each lists them from the foot up and over (seen from outside: the next column to the right)
export function cliffColumns(track, k = 1) {
  const H = track.ground.height, all = [];
  cliffs(track).forEach((c, seed) => { const ds = (c.look === 'ochre' ? 1.05 : 1.5) * k, dz = (c.look === 'ochre' ? 0.95 : 1.4) * k, tall = Math.max(...c.P.map((q) => q.h)), rows = Math.ceil(tall / dz), cols = []; for (let s = 0; s <= c.n - 1; s += ds) { const q = between(c.P, s), h = crest(c, s, q.h), col = [put(q, face(c.look, s, 0, h, seed) - 0.6, q.foot - 1.6)]; let d = 0;
      for (let r = 0; r <= rows; r++) { const up = h * r / rows; d = face(c.look, s, up, h, seed); col.push(put(q, d, q.foot + up)); }
      for (let r = 1; r <= 7; r++) { const t = r / 7, o = d + 15 * t ** 1.3, p = put(q, o, 0), g = H(p[0], p[1]); p[2] = r === 7 ? g - 1 : (q.foot + h) * (1 - t) + Math.max(g + 0.25, q.foot + h * 0.8) * t + 0.9 * Math.sin(Math.PI * t) + 0.7 * (n2(s / 2.6, r + seed) - 0.5); col.push(p); } cols.push(col); } all.push(cols); });
  const G = gallery(track); if (G) { const P = G.R.points, cols = [], low = []; const at = G.at;
    const road = (i) => P[Math.max(0, Math.min(P.length - 1, Math.round(i)))].h, rough = (i, z, a) => a * (fbm(i / 5.1, z / 4.3) - 0.5) * 2 + 0.55 * a * (fbm(i / 1.9, z / 1.7 + 30) - 0.5);
    for (let i = G.a; i <= G.b; i += 1.1 * k) { const z = road(i), c = G.over(i), end = sm(G.a, G.a + 9, i) * sm(G.b, G.b - 9, i), col = [], back = at(i, 21, 0), T = H(back[0], back[1]), roof = 6.3 + 1.1 * n2(i / 9, 5), inn = G.inn + 1.6 * (1 - end); const add = (d, up) => { const p = at(i, d, z + up); if (end < 1) p[2] = p[2] * end + (H(p[0], p[1]) - 0.7) * (1 - end); col.push(p); }, top = Math.max(7.5, T - z + 0.6);
      add(inn + 0.6, -1.2); const n1 = Math.ceil(7 / k); for (let r = 0; r <= n1; r++) { const up = roof * r / n1; add(inn - 0.1 + Math.max(-0.35, rough(i, up, 0.75)) + 0.35 * (1 - c) * up * 0.35 - c * 1.6 * (r / n1) ** 3, Math.min(up, top)); }      // the inner wall, leaning over the road at its top
      const d1 = inn - 1.7 * c, d2 = d1 + (-G.out - d1) * c, n3 = Math.ceil(9 / k); for (let r = 1; r <= n3; r++) { const t = r / n3, d = d1 + (d2 - d1) * t; add(d + 0.2 * rough(i, d + 60, 1), Math.min(roof + 0.8 * Math.sin(Math.PI * t) * c + 0.7 * rough(i, 40 + d, 0.8) * c - 0.6 * c * sm(0.75, 1, t) + (1 - c) * 0.4 * t, top)); }      // the roof
      const n4 = Math.ceil(26 / k), up1 = Math.min(roof, top - 0.2), last = d2 + over(i, top) - over(i, up1); for (let r = 1; r <= n4; r++) { const t = r / n4, up = up1 + (top - up1) * t; add(d2 + over(i, up) - over(i, up1) + rough(i, up, 1.9) * sm(0, 0.12, t) + 0.8 * sm(0.0, 0.25, ((up * 0.36 + 2 * n2(i / 31, 8)) % 1)) * sm(0, 0.1, t), up); }      // the face over it
      const dt = last; for (let r = 1; r <= 9; r++) { const t = r / 9, d = dt + (22 - dt) * t, g = at(i, d, 0), hz = H(g[0], g[1]); col.push(at(i, d, r === 9 ? hz - 1.2 : (z + top) * (1 - t) + Math.max(hz + 0.15, d > 13 ? hz + 0.15 : z + top) * t + 0.4 * rough(i, d + 90, 1))); }      // and back over the top
      cols.push(col);
      // the rock under the road's edge, down to the pool: standing out further the lower it goes, with ledges the water breaks on
      const f = at(i, -22, 0), pool = Math.min(H(f[0], f[1]), z - 2), fall = z - pool, lcol = [at(i, -(P[Math.round(Math.min(P.length - 1, i))].half + 2.3), z - 0.35)], n5 = Math.ceil(30 / k); for (let r = 0; r <= n5; r++) { const t = r / n5, up = -0.4 - (fall + 1.4) * t; lcol.push(at(i, -(under(i, t) + rough(i, up - 200, 1.1) * sm(0, 0.08, t)), z + up)); } low.push(lcol.reverse()); }
    all.push(cols, low); }
  return all;
}
// how far out the rock under the road's edge stands (m from the road's middle), a share t of the way down to the pool
const over = (i, up) => 0.12 * up + 2.9 * sm(11, 16, up + 5 * (n2(i / 13, 21) - 0.5)) + 1.6 * sm(22, 26, up + 5 * (n2(i / 17, 27) - 0.5));      // (the rock over the road: how far back it leans at a height over it, with two shelves)
const under = (i, t) => 8.4 + 9.5 * t ** 1.25 + 1.4 * sm(0, 0.25, (t * 6.3 + n2(i / 19, 3)) % 1) * sm(0, 0.1, t);
// ---- the water that falls past the road: sheets as water.js buildSheet makes them (the falling water's own paint, watermat.js), here a hundred metres high. The air holds falling water back:
// it comes to 24 m a second and no more. Under the road it breaks on the ledges and runs down over them. fx: where it lands and where its spray crosses the road (waterfx.js)
export function buildLongFall(track) {
  const G = gallery(track); if (!G) return null; const z0 = G.R.points[G.m].h, roof = 6.8, lip = G.lip, pool = G.pool - 0.3, front = (i, z) => (z > z0 + roof ? -G.out + over(i, z - z0) - over(i, roof) : z > z0 - 1 ? -G.out : -under(i, Math.min(1, (z0 - z) / (z0 - pool)))), vt = 24, g = 9.81, drop = (t) => vt * vt / g * Math.log(Math.cosh(g * t / vt)); let T = 1; while (drop(T) < lip - pool) T += 0.02;
  // one arm of the water: where on the brink it starts (m along the road from the middle), how wide there and at the pool, how fast it leaves, how far before the rock it stays
  const o = { sheet: [], veil: [] }, arm = (into, at0, w0, w1, v0, off, cols, rows, seed) => { const s = { name: `water-longfall-${into}`, pos: [], fall: [], dir: [], idx: [] }, lead = 0.8; for (let c = 0; c <= cols; c++) { let last = Infinity; const u = c / cols, e = Math.abs(u - 0.5) * 2, go = (t) => 1.6 * (1 - Math.exp(-t / 1.6)), here = (h) => G.m + at0 * (1 + 0.9 * h) + (u - 0.5) * (w0 + (w1 - w0) * h ** 0.8); let v = v0; for (let t = 0.45; t < T; t += 0.05) { const z = lip - drop(t); if (z > z0 - 1) v = Math.min(9, Math.max(v, (front(G.m, lip) - 0.3 - front(here((lip - z) / (lip - pool)), z) + 1.5 + off) / go(t))); }      // (v: how hard it must leave the brink to clear every ledge below in one clean curve)
      for (let r = 0; r <= rows; r++) { const tau = -lead + (T + lead) * (r / rows) ** 1.1, t = Math.max(0, tau), z = tau < 0 ? lip + 0.5 * (-tau / lead) ** 1.5 : lip - drop(t), h = Math.max(0, (lip - z) / (lip - pool)), wide = w0 + (w1 - w0) * h ** 0.8 * (0.8 + 0.4 * n2(h * 9, seed)), i = G.m + at0 * (1 + 0.9 * h) + (u - 0.5) * wide + 1.0 * (n2(h * 3, seed + 40) - 0.5) * sm(0, 0.2, h) * (0.4 + h);
        const d = Math.min(front(G.m, lip) - 0.3 - v * (tau < 0 ? tau * 2.5 : go(t)), tau < 0.25 ? 99 : front(i, z) - (z < z0 - 2 ? 2.2 : 1.5) - off, last), p = G.at(i, d, z), a = G.R.points[Math.round(i)].heading; s.pos.push(p[0], p[2] - WORLD.base, -p[1]); s.fall.push(tau, u, T, (1 - 0.5 * e ** 4) * sm(1, 0.86, e)); s.dir.push(Math.sin(a), Math.cos(a)); last = d; } }      // (last: once thrown out over a ledge it falls straight, never back in under it)
    const R = rows + 1; for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const a = c * R + r, b = a + R; s.idx.push(a, a + 1, b, a + 1, b + 1, b); } o[into].push(s); };
  arm('sheet', -0.5, 15, 25, 2.5, 0, 32, 84, 3); arm('sheet', 9.8, 4.2, 10, 1.7, 0.1, 10, 70, 5); arm('sheet', -10.6, 3.2, 8, 1.4, 0.1, 8, 70, 8); arm('sheet', -16.5, 1.6, 4.6, 1.0, 0.05, 6, 60, 21); arm('sheet', 16.0, 2.0, 5.4, 1.1, 0.05, 6, 60, 24); arm('veil', 0, 19, 36, 3.1, 0.6, 26, 70, 11); arm('veil', 8.5, 6, 16, 2.5, 0.4, 9, 60, 14);
  const join = (L) => { const m = { name: L[0].name, pos: [], fall: [], dir: [], idx: [] }; for (const s of L) { const b = m.pos.length / 3; for (const k of ['pos', 'fall', 'dir']) for (const v of s[k]) m[k].push(v); for (const k of s.idx) m.idx.push(b + k); } return m; }, brink = -G.out - 0.5;
  const q = G.R.points[G.m], foot = G.at(G.m, -(under(G.m, 1) + 1.5), pool), edge = G.at(G.m, brink - 1.6, z0);
  return { sheet: join(o.sheet), veil: join(o.veil),
    fx: { foot: { x: foot[0], y: foot[1], lx: Math.cos(q.heading), ly: Math.sin(q.heading), tx: Math.sin(q.heading), ty: -Math.cos(q.heading) }, base: pool, lip, edge, road: z0, width: 26, lx: Math.cos(q.heading), ly: Math.sin(q.heading), tx: Math.sin(q.heading), ty: -Math.cos(q.heading) } };
}
// how wet the road is from the spray (0 to 1)
export function sprayAt(x, y) { const F = WORLD.falls; return F ? 1 - sm(14, 30, Math.hypot(x - F.at[0], y - F.at[1])) : 0; }
// is a spot (x, y) in one of these rocks, or right before or on top of them? (no tree, bush or stone stands there)
export function cliffHolds(track) {
  const L = cliffs(track), G = gallery(track), cells = new Map(), key = (i, j) => i * 100003 + j, C = 8; const mark = (q, a, b) => { for (let d = a; d <= b; d += 4) { const p = put(q, d, 0), i = Math.floor(p[0] / C), j = Math.floor(p[1] / C); cells.set(key(i, j), 1); } };
  for (const c of L) for (let i = 0; i < c.n; i += 3) mark(c.P[i], -5, 13); if (G) for (let i = Math.max(0, G.a); i <= G.b; i += 3) { const q = G.R.points[i]; mark({ x: q.x, y: q.y, hd: q.heading }, -20, 20); }
  return (x, y) => cells.has(key(Math.floor(x / C), Math.floor(y / C)));
}
