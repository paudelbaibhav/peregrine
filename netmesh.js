// Draws what netside.js put beside the roads past the lap: rails, blocks, walls, poles and wires, the tunnel, the bridges, and the two kinds of roadside house. Every shape is made here from plain
// faces, in the farms' own material (fillmesh.js: his stone, concrete, plaster and wood pictures), so nothing new is loaded.
import { BASE } from './trackmesh.js';
import { SIDE, spot, tubeProfile } from './netside.js';
import { TUNNEL, DECK } from './net.js';
import { ALBEDO } from './worldmap.js';

export const LIT = 100;      // (in `free`: this face lies in the tunnel's lamp light; the material adds it by itself)
const WHITEWASH = [2.1, 2.1, 2.05];      // the tunnel's white walls: smooth concrete, painted (the old plaster looked a hundred years old)
const W3 = (p) => [p[0], p[2] - BASE, -p[1]];      // x east, y north, z above the sea -> the scene
const mul = (t, k) => [t[0] * k, t[1] * k, t[2] * k];
const C = { concrete: [1.0, 1.0, 0.97], old: [0.78, 0.76, 0.71], dark: [0.42, 0.42, 0.42], white: [1.45, 1.43, 1.38], steel: [0.72, 0.75, 0.78], orange: [1.25, 0.40, 0.05], red: [0.85, 0.09, 0.05], black: [0.05, 0.05, 0.05], yellow: [1.15, 0.72, 0.06], wood: [0.62, 0.52, 0.43] };

// a box standing on the map: middle, height from and to, heading of its length, half length, half width (at the top: times `top`)
function obox(b, x, y, z0, z1, yaw, hu, hv, layer, tint, { top = 1, cap = tint } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v, z) => W3([x + c * u - s * v, y + s * u + c * v, z]), K = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]];
  for (let k = 0; k < 4; k++) { const [a, d] = [K[k], K[(k + 1) % 4]]; b.quad(at(a[0], a[1], z0), at(d[0], d[1], z0), at(d[0] * top, d[1] * top, z1), at(a[0] * top, a[1] * top, z1), layer, tint); }
  b.quad(...K.map(([u, v]) => at(u * top, v * top, z1)), layer, cap);
}
// a square bar between two points
function bar(b, p, q, r, layer, tint) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L < 1e-6) return; const f = d.map((v) => v / L), h = Math.hypot(f[0], f[1]), s = h > 0.05 ? [-f[1] / h, f[0] / h, 0] : [1, 0, 0], u = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
  const at = (o, i, j) => W3([o[0] + (s[0] * i + u[0] * j) * r, o[1] + (s[1] * i + u[1] * j) * r, o[2] + (s[2] * i + u[2] * j) * r]), K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) { const [a, c] = [K[k], K[(k + 1) % 4]]; b.quad(at(p, ...a), at(p, ...c), at(q, ...c), at(q, ...a), layer, tint); }
}
// a face with its own way of facing at every corner (round things)
function round(b, P, N, layer, tints, free = 0) { for (const k of [0, 1, 2, 0, 2, 3]) { b.pos.push(...P[k]); b.nrm.push(...N[k]); b.lay.push(layer); b.tint.push(...(Array.isArray(tints[0]) ? tints[k] : tints)); b.free.push(free); } }
// a section [d, up] ... swept along points a..b of a road, a row every `step`: faces look to the left of the way from the first point to the last (for a road running away from you: up for points going left)
function sweep(b, R, a, z, step, prof, layer, tint, side = 1) {
  const rows = []; for (let i = a; ; i = Math.min(z, i + step)) { rows.push(prof.map(([d, up]) => W3(spot(R, i, side * (R.points[Math.min(i, R.points.length - 1)].half + d), up)))); if (i >= z) break; }
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k + 1 < prof.length; k++) { const A = rows[r], B = rows[r + 1], q = [A[k], B[k], B[k + 1], A[k + 1]]; if (side < 0) q.reverse(); b.quad(...q, layer, tint); }
}

const DRAW = {
  // galvanised W-beam on steel posts
  rail(b, p, L) { const { R, a, b: z, side } = p, o = SIDE.rail.out, lo = SIDE.rail.low, hi = SIDE.rail.high, m = (lo + hi) / 2, face = [[o + 0.07, lo], [o, lo + 0.08], [o + 0.05, m], [o, hi - 0.08], [o + 0.07, hi]];
    sweep(b, R, a, z, 4, face.slice().reverse(), L.plaster, C.steel, side); sweep(b, R, a, z, 4, face.map(([d, u]) => [d + 0.02, u]), L.plaster, mul(C.steel, 0.8), side);
    for (let i = a; i < z; i += SIDE.rail.every) { const s = spot(R, i, side * (R.points[i].half + o + 0.16)); obox(b, s[0], s[1], s[2] - 0.5, s[2] + hi, R.points[i].heading, 0.05, 0.07, L.plaster, mul(C.steel, 0.7)); } },
  blocks(b, p, L) { p.list.forEach(([x, y, z, yaw, h], k) => obox(b, x, y, z - 0.95, z + SIDE.block.h * (0.94 + 0.08 * h), yaw, SIDE.block.hu, SIDE.block.hv, L.concrete, p.painted ? (k % 2 ? C.white : [0.09, 0.09, 0.09]) : mul(C.concrete, 0.95 + 0.35 * h), { top: 0.9, cap: mul(C.concrete, 1.25) })); },
  // the wall at the foot of a cut: stone set in mortar with a concrete cap, or gabions in two steps
  cutwall(b, p, L) { const { R, a, b: z, side, h } = p, o = SIDE.wall.out, v = SIDE.wall.hv;
    if (p.gabion) { const g = [0.95, 0.94, 0.9]; sweep(b, R, a, z, 5, [[o - v, -0.7], [o - v, h * 0.5], [o - v + 0.35, h * 0.5], [o - v + 0.35, h], [o + 1.2, h]], L.drystone, g, side); for (let i = a; i <= z; i += 2) { const q = spot(R, i, side * (R.points[Math.min(i, R.points.length - 1)].half + o - v - 0.012), -0.3), t = [q[0], q[1], q[2] + h * 0.5 + 0.3]; bar(b, q, t, 0.012, L.plaster, C.steel); } }
    else sweep(b, R, a, z, 5, [[o - v, -0.7], [o - v + 0.16, h], [o + v, h]], L.rustic, C.white.map((c) => c * 0.62), side), sweep(b, R, a, z, 5, [[o - v + 0.10, h], [o - v + 0.10, h + 0.11], [o + v, h + 0.11], [o + v, h - 0.6]], L.concrete, C.concrete, side);
    for (const i of [a, z]) { const s = spot(R, i, side * (R.points[Math.min(i, R.points.length - 1)].half + o + 0.35)); obox(b, s[0], s[1], s[2] - 0.7, s[2] + h + (p.gabion ? 0 : 0.11), R.points[Math.min(i, R.points.length - 1)].heading, 0.05, v + 0.3, p.gabion ? L.drystone : L.concrete, C.old); } },
  pole(b, p, L) { const top = p.z + SIDE.pole.h, c = Math.cos(p.yaw), s = Math.sin(p.yaw), arm = (z, w) => obox(b, p.x, p.y, z, z + 0.1, p.yaw + Math.PI / 2, w, 0.05, L.wood, C.wood), at = (q, d, z) => [q.x - Math.sin(q.yaw) * d, q.y + Math.cos(q.yaw) * d, z];
    obox(b, p.x, p.y, p.z - 1, top, p.yaw, SIDE.pole.r, SIDE.pole.r, L.concrete, C.old, { top: 0.62 }); arm(top - 0.55, 1.05); arm(top - 1.35, 0.75);
    const pins = [[-0.95, top - 0.45], [0.95, top - 0.45], [0, top], [-0.65, top - 1.25], [0.65, top - 1.25]]; for (const [d, z] of pins) { const q = at(p, d, z); obox(b, q[0], q[1], z, z + 0.16, 0, 0.045, 0.045, L.plaster, C.white); }
    if (p.to) { const q = p.to, zt = q.z + SIDE.pole.h; for (const [d, z] of pins) { const A = at(p, d, z + 0.14), B = at(q, d, z - top + zt + 0.14), K = 7; let was = A; for (let k = 1; k <= K; k++) { const t = k / K, w = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t - 4 * 0.85 * t * (1 - t)]; wire(b, was, w, L); was = w; } } } },
  kmstone(b, p, L) { obox(b, p.x, p.y, p.z - 0.4, p.z + 0.52, p.yaw, 0.11, 0.2, L.plaster, C.white); obox(b, p.x, p.y, p.z + 0.52, p.z + 0.78, p.yaw, 0.11, 0.2, L.plaster, C.yellow, { top: 0.55 }); },
  post(b, p, L) { for (let k = 0; k < 4; k++) obox(b, p.x, p.y, p.z + k * 0.24 - (k ? 0 : 0.3), p.z + (k + 1) * 0.24, p.yaw, 0.055, 0.055, L.plaster, k % 2 ? C.white : C.red); },
  // the tunnel inside: white walls, a dark vault with a joint every 10 m, a raised walk with a railing on the left, red boxes on the right
  tube(b, p, L) { const { R, a, b: z } = p, prof = tubeProfile(), n = prof.length, T = SIDE.tube, rows = []; let i0 = a; const first = R.points[a - 1] && !R.points[a - 1].tunnel, last = R.points[z + 1] && !R.points[z + 1].tunnel;
    for (let i = a; ; i = Math.min(z, i + T.step)) { rows.push(i); if (i >= z) break; }
    const nor = (R, i, k) => { const A = prof[Math.max(0, k - 1)], B = prof[Math.min(n - 1, k + 1)], h = R.points[i].heading, dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), nd = k <= 0 ? -1 : k >= n - 1 ? 1 : dy / -l, nu = k <= 0 || k >= n - 1 ? 0 : dx / l; return [-Math.sin(h) * nd, nu, -Math.cos(h) * nd]; };
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k + 1 < n; k++) { const i = rows[r], j = rows[r + 1], wall = k === 0 || k === n - 2, lamp = (q, kk) => { const u = Math.abs(((q - 2) % T.lamp + T.lamp) % T.lamp - T.lamp / 2) / (T.lamp / 2), up = prof[kk][1] / TUNNEL.rise; return (wall ? 1.0 : 0.66) * (0.62 + 0.38 * u) * (wall ? 0.75 + 0.3 * up : 1.1 - 0.35 * Math.abs(up - 0.75)); }, base = wall ? WHITEWASH : [0.44, 0.44, 0.43];
      const P = [[i, k], [i, k + 1], [j, k + 1], [j, k]]; round(b, P.map(([q, kk]) => W3(spot(R, q, prof[kk][0], prof[kk][1]))).reverse(), P.map(([q, kk]) => (wall ? nor(R, q, k === 0 ? 0 : n - 1) : nor(R, q, kk))).reverse(), L.concrete, P.map(([q, kk]) => mul(base, lamp(q, kk))).reverse(), LIT); }
    for (let i = Math.ceil(a / 10) * 10; i < z; i += 10) for (let k = 1; k + 2 < n; k++) { const q = (o, kk, g) => W3(spot(R, i + o, prof[kk][0] * (1 - g / TUNNEL.half), prof[kk][1] - g * 0.8)); b.quad(q(-0.2, k, 0.05), q(0.2, k, 0.05), q(0.2, k + 1, 0.05), q(-0.2, k + 1, 0.05), L.concrete, [0.2, 0.2, 0.2]); }
    // the lamps: two lines of long white boxes under the vault
    for (let i = a + ((2 - a) % T.lamp + T.lamp) % T.lamp; i < z; i += T.lamp) for (const d of [4.6, -4.6]) { const up = TUNNEL.side + (TUNNEL.rise - TUNNEL.side) * Math.sqrt(1 - (d / TUNNEL.half) ** 2) - 0.3, s = spot(R, i, d, up), k = b.free.length; obox(b, s[0], s[1], s[2], s[2] + 0.12, R.points[i].heading, 0.75, 0.13, L.plaster, [0.9, 0.9, 0.86]); const q = (du, dv) => W3([s[0] + Math.cos(R.points[i].heading) * du - Math.sin(R.points[i].heading) * dv, s[1] + Math.sin(R.points[i].heading) * du + Math.cos(R.points[i].heading) * dv, s[2]]); b.quad(q(-0.75, 0.13), q(0.75, 0.13), q(0.75, -0.13), q(-0.75, -0.13), L.plaster, [0.9, 0.9, 0.86]); for (let t = k; t < b.free.length; t++) b.free[t] = 2 * LIT; }
    const w = TUNNEL.walk, h = R.K.half, lit = (f) => { const k = b.free.length; f(); for (let t = k; t < b.free.length; t++) b.free[t] = LIT; };
    lit(() => { sweep(b, R, a, z, 4, [[TUNNEL.half - h, w.h], [w.d - h, w.h], [w.d - h, -0.1]], L.concrete, [0.75, 0.75, 0.72]); sweep(b, R, a, z, 4, [[TUNNEL.half - h, 0.22], [TUNNEL.half - 0.35 - h, 0.22], [TUNNEL.half - 0.35 - h, -0.1]], L.concrete, C.yellow, -1);
      for (let i = a; i < z; i += 4) { const j = Math.min(z, i + 4), d = w.d + 0.12; for (const u of [0.55, 1.0]) bar(b, spot(R, i, d, w.h + u), spot(R, j, d, w.h + u), 0.025, L.plaster, C.steel); bar(b, spot(R, i, d, w.h), spot(R, i, d, w.h + 1.02), 0.03, L.plaster, C.steel); }
      for (let i = Math.ceil(a / 50) * 50; i < z; i += 50) { const s = spot(R, i, -TUNNEL.half + 0.12, 0.95); obox(b, s[0], s[1], s[2], s[2] + 0.95, R.points[i].heading, 0.42, 0.14, L.plaster, [1.3, 0.05, 0.03]); const t = spot(R, i + 2, -TUNNEL.half + 0.1, 2.1); obox(b, t[0], t[1], t[2], t[2] + 0.34, R.points[i].heading, 0.42, 0.06, L.plaster, [0.05, 0.95, 0.3]); } }); },
  // its mouth: the tube cut on a slant, a white rim, the outside going back into the slope
  portal(b, p, L) { const { R, i, dir } = p, T = SIDE.tube, inn = tubeProfile(), out = tubeProfile(T.t), n = inn.length, q = R.points[i], c = Math.cos(q.heading), s = Math.sin(q.heading), top = inn[n >> 1][1];
    const at = (o, d, up) => { const k = Math.min(R.points.length - 1, Math.max(0, i + Math.trunc(o * dir))), e = o * dir - Math.trunc(o * dir), t = spot(R, k, d, up); return W3([t[0] + c * e, t[1] + s * e, t[2]]); }, slant = (up) => T.out * (1 - Math.max(0, up) / (top + T.t)) ** 1.15, face = (...v) => (dir > 0 ? v.reverse() : v);
    for (let k = 0; k + 1 < n; k++) { const A = inn[k], B = inn[k + 1], E = out[k], F = out[k + 1], sA = slant(A[1]), sB = slant(B[1]), sE = slant(E[1]), sF = slant(F[1]), lit = (u) => 0.75 + 0.25 * Math.min(1, u / T.out);
      b.quad(...face(at(0, ...A), at(0, ...B), at(sB, ...B), at(sA, ...A)), L.concrete, k === 0 || k === n - 2 ? WHITEWASH : mul(C.concrete, 0.8));      // inside, before the lamps begin
      b.quad(...face(at(sA, ...A), at(sB, ...B), at(sF, ...F), at(sE, ...E)), L.plaster, mul(C.white, 1.25));                                                   // the rim
      const back = -T.back, steps = 4; for (let t = 0; t < steps; t++) { const u0 = t / steps, u1 = (t + 1) / steps, e0 = sE + (back - sE) * u0, e1 = sE + (back - sE) * u1, f0 = sF + (back - sF) * u0, f1 = sF + (back - sF) * u1; b.quad(...face(at(e0, ...E), at(f0, ...F), at(f1, ...F), at(e1, ...E)), L.concrete, mul(C.concrete, 0.9)); } } },
  // a stretch of a bridge: what lies under and beside its paving
  deck(b, p, L) { const { R, a, b: z, arch } = p, h = 0, w = DECK.wall; for (const side of [1, -1]) {
      if (!arch) { sweep(b, R, a, z, 8, [[w + 0.45, -0.35], [w + 0.45, 0.42], [w + 0.28, 0.95], [w + 0.18, 0.95], [w + 0.12, 0.42], [w, 0.1], [w - 0.15, -0.02]].reverse(), L.concrete, C.concrete, side); for (let i = a; i < z; i += 4) { const s = spot(R, i, side * (R.points[i].half + w + 0.23)); obox(b, s[0], s[1], s[2] + 0.95, s[2] + 1.28, R.points[i].heading, 0.05, 0.05, L.plaster, C.steel); } for (let i = a; i < z; i += 8) bar(b, spot(R, i, side * (R.points[i].half + w + 0.23), 1.3), spot(R, Math.min(z, i + 8), side * (R.points[Math.min(z, i + 8)].half + w + 0.23), 1.3), 0.05, L.plaster, C.steel); }
      else { sweep(b, R, a, z, 8, [[w + 0.25, -0.9], [w + 0.25, 0.12], [w - 0.1, 0.12], [w - 0.15, -0.02]].reverse(), L.concrete, C.old, side); for (const u of [0.5, 0.95]) for (let i = a; i < z; i += 8) bar(b, spot(R, i, side * (R.points[i].half + w + 0.06), u), spot(R, Math.min(z, i + 8), side * (R.points[i].half + w + 0.06), u), 0.045, L.plaster, C.steel); for (let i = a; i < z; i += 4) bar(b, spot(R, i, side * (R.points[i].half + w + 0.06), 0.1), spot(R, i, side * (R.points[i].half + w + 0.06), 0.98), 0.04, L.plaster, C.steel); } }
    const half = R.K.half; sweep(b, R, a, z, 8, arch ? [[w + 0.25, -0.9], [w + 0.25 - 2 * (half + w + 0.25), -0.9]].reverse().reverse() : [[w + 0.45, -0.35], [-2.2, -0.65], [-3.2, -2.3], [-2 * half + 3.2, -2.3], [-2 * half + 2.2, -0.65], [-2 * half - w - 0.45, -0.35]], L.concrete, mul(C.concrete, 0.82)); },
  pier(b, p, L) { const { R, i, d, foot, other } = p, q = R.points[i], s = spot(R, i, d, -2.3), m = spot(R, i, 0, -2.3); obox(b, s[0], s[1], foot, s[2] - 1.1, q.heading, 0.75, 1.15, L.concrete, mul(C.concrete, 0.92)); obox(b, s[0], s[1], foot - 0.5, foot + 2.2, q.heading, 1.7, 1.9, L.concrete, C.old); if (other) obox(b, m[0], m[1], s[2] - 1.35, m[2] + 0.02, q.heading, 0.95, 6.2, L.concrete, mul(C.concrete, 0.95)); },
  abutment(b, p, L) { const { R, i, dir } = p, q = R.points[i], s = spot(R, i - Math.round(dir * -1.5), 0, 0), w = q.half + 1.2; obox(b, s[0], s[1], s[2] - 15, s[2] - 0.28, q.heading, 1.6, w, L.rustic, [0.9, 0.88, 0.84]);
    for (const side of [1, -1]) { const t = spot(R, i + dir * 5, side * (w - 0.3), 0); obox(b, t[0], t[1], t[2] - 9, t[2] + 0.5, q.heading, 4.6, 0.3, L.rustic, [0.9, 0.88, 0.84], { cap: C.concrete }); } },
  // the bowstring arch at Mugling: two steel ribs, hangers, cross bracing over the road, all orange
  arch(b, p, L) { const { R, a, b: z } = p, n = 16, d = R.points[a].half + DECK.wall + 0.75, rise = 17, up = (t) => 0.2 + rise * 4 * t * (1 - t), at = (t, side, u) => { const f = a + (z - a) * t, i = Math.floor(f), e = f - i, A = spot(R, i, side * d, u), B = spot(R, Math.min(R.points.length - 1, i + 1), side * d, u); return [A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e]; }, O = C.orange;
    for (const side of [1, -1]) { for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n; bar(b, at(t0, side, up(t0)), at(t1, side, up(t1)), 0.42, L.plaster, O); if (k) bar(b, at(t0, side, 0), at(t0, side, up(t0)), 0.07, L.plaster, O); bar(b, at(t0, side, -0.35), at(t1, side, -0.35), 0.34, L.plaster, O); } }
    for (let k = 3; k <= n - 3; k++) { const t = k / n, u = up(t); if (u < 6.6) continue; bar(b, at(t, 1, u), at(t, -1, u), 0.2, L.plaster, O); if (k < n - 3) { const t1 = (k + 1) / n, u1 = up(t1); if (u1 > 6.6) { bar(b, at(t, 1, u), at(t1, -1, u1), 0.13, L.plaster, O); bar(b, at(t, -1, u), at(t1, 1, u1), 0.13, L.plaster, O); } } } },
};
// a wire: two thin faces that cross, so it shows from everywhere
function wire(b, p, q, L) { const r = 0.016, d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, s = [-d[1] / l * r, d[0] / l * r]; const A = W3([p[0], p[1], p[2] - r]), B = W3([q[0], q[1], q[2] - r]), E = W3([q[0], q[1], q[2] + r]), F = W3([p[0], p[1], p[2] + r]); b.quad(A, B, E, F, L.plaster, C.black); b.quad(F, E, B, A, L.plaster, C.black); b.quad(W3([p[0] + s[0], p[1] + s[1], p[2]]), W3([q[0] + s[0], q[1] + s[1], q[2]]), W3([q[0] - s[0], q[1] - s[1], q[2]]), W3([p[0] - s[0], p[1] - s[1], p[2]]), L.plaster, C.black); }
export const drawSide = (b, item, L) => { const f = DRAW[item.kind]; if (f) f(b, item, L); return !!f; };

// ---------------------------------------------------------------- the two roadside buildings (local: x along the front, z out of the front, y up from the floor; fillmesh.js buildPiece)
const PAINT = [[0.35, 0.62, 0.95], [1.15, 0.62, 0.5], [0.45, 0.85, 0.72], [1.25, 1.02, 0.5], [1.3, 1.25, 1.15], [0.95, 0.5, 0.62], [0.7, 0.9, 0.55]], BAND = [[0.75, 0.13, 0.09], [1.35, 1.32, 1.25], [0.18, 0.32, 0.7], [0.12, 0.5, 0.42]], TIN = [[0.16, 0.3, 0.72], [0.62, 0.12, 0.08], [0.62, 0.65, 0.68]];
const rnd = (v, k) => { const x = Math.sin(v * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
export const rcHalf = (p) => 3.6 + 1.6 * rnd(p.variant || 0, 1);      // half the front of a concrete house
// the concrete houses as the light's height map wants them (worldmap.js)
export const rcFloors = (p) => { const r = rnd(p.variant || 0, 2); return r < 0.25 ? 1 : r < 0.75 ? 2 : 3; };
export const rcBlocks = (items, BASE) => items.filter((p) => p.kind === 'rchouse').map((p) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return { x: p.x + c * 2.6, y: p.y + s * 2.6, nx: -c, ny: -s, width: 2 * rcHalf(p), depth: 6.8, pad: 0.2, top: p.top - BASE + 0.9 + 3.05 * rcFloors(p), albedo: ALBEDO.wall.brick }; });
export function rchouse(b, p, down, L, openingAt) {
  const v = p.variant || 0, r = (k) => rnd(v, k), W = rcHalf(p), zb = -4.2, zf = 2.6, H = 3.05, n = rcFloors(p), front = PAINT[Math.floor(r(3) * PAINT.length)], band = BAND[Math.floor(r(4) * BAND.length)], bare = [0.72, 0.70, 0.66].map((c) => c * (0.9 + 0.25 * r(5)));
  b.box(-W - 0.1, -down - 0.3, zb - 0.1, W + 0.1, 0.32, zf + 1.5, L.concrete, C.old); b.box(-W + 0.4, -0.1, zf + 1.5, W - 0.4, 0.14, zf + 1.95, L.concrete, C.old);      // the raised step in front
  for (let f = 0; f < n; f++) { const y = 0.32 + f * H, t = y + H;
    b.box(-W, y, zb, W, t, zf - 0.12, L.rough, bare); b.box(-W, y, zf - 0.12, W, t, zf, L.plaster, f || r(6) < 0.6 ? front : bare);
    b.box(-W - 0.08, t - 0.3, zb - 0.08, W + 0.08, t, zf + 0.06, L.concrete, bare);      // the floor's edge
    for (const x of [-W + 0.02, W - 0.3]) b.box(x, y, zf - 0.02, x + 0.28, t, zf + 0.05, L.plaster, band);
    if (!f) { const bays = W > 4.4 ? 3 : 2, w = (2 * W - 0.7) / bays; for (let k = 0; k < bays; k++) { const x0 = -W + 0.35 + k * w + 0.14, x1 = x0 + w - 0.28, open = r(10 + k) < 0.36; if (open) openingAt(b, 'tea', (x0 + x1) / 2, y, zf, 'z', Math.min(2.6, x1 - x0), 2.35); else { b.box(x0, y, zf, x1, y + 2.35, zf + 0.05, L.plaster, C.steel.map((c) => c * 0.75)); for (let q = 1; q < 8; q++) b.box(x0, y + q * 0.29, zf + 0.05, x1, y + q * 0.29 + 0.05, zf + 0.075, L.plaster, C.steel.map((c) => c * 0.55)); } }
      b.box(-W, y + 2.45, zf, W, y + 2.72, zf + 0.1, L.plaster, [[1.3, 1.25, 1.1], [0.15, 0.4, 0.95], [1.2, 0.85, 0.1], [0.85, 0.1, 0.08]][Math.floor(r(14) * 4)]); b.shed(-W - 0.1, zf, W + 0.1, zf + 1.25, y + 2.98, y + 2.72, L.concrete, TIN[Math.floor(r(15) * 3)]); }
    else { // a balcony with white balusters between two bands
      b.box(-W, y - 0.12, zf, W, y + 0.02, zf + 1.05, L.concrete, bare); b.box(-W, y - 0.14, zf + 1.05, W, y + 0.12, zf + 1.13, L.plaster, band); b.box(-W, y + 0.86, zf + 0.97, W, y + 0.98, zf + 1.13, L.plaster, band); for (let x = -W + 0.12; x < W; x += 0.42) b.box(x, y + 0.12, zf + 1.02, x + 0.13, y + 0.86, zf + 1.09, L.plaster, C.white);
      for (const s of [-1, 1]) b.box(s > 0 ? W - 0.08 : -W, y + 0.02, zf, s > 0 ? W : -W + 0.08, y + 0.98, zf + 1.1, L.plaster, band);
      openingAt(b, 'door', 0, y + 0.02, zf, 'z', 1.0, 2.05); for (const x of [-W * 0.58, W * 0.58]) openingAt(b, 'win', x, y + 0.95, zf, 'z', 1.15, 1.2); openingAt(b, 'win', -0.6, y + 1.0, W, 'x', 0.9, 1.1); } }
  const top = 0.32 + n * H; if (r(20) < 0.42) { for (const x of [-W + 0.2, W - 0.2]) for (const z of [zb + 0.2, zf - 0.2]) b.box(x - 0.06, top, z - 0.06, x + 0.06, top + 2.2, z + 0.06, L.plaster, C.steel); b.gable(-W, zb - 0.3, W, zf + 1.0, top + 2.15, 0.9, L.concrete, TIN[Math.floor(r(21) * 3)], L.concrete, TIN[2], 0.35); b.box(-W, top, zf - 0.08, W, top + 0.8, zf, L.plaster, band); }
  else { for (const [x0, z0, x1, z1] of [[-W, zf - 0.12, W, zf], [-W, zb, W, zb + 0.12], [-W, zb, -W + 0.12, zf], [W - 0.12, zb, W, zf]]) b.box(x0, top, z0, x1, top + 0.75, z1, L.plaster, band); b.box(-W + 0.3, top, zb + 0.2, -W + 2.6, top + 2.3, zb + 2.9, L.rough, bare); b.cyl(W - 1.1, zb + 1.2, top + 0.9, 0.55, 1.15, 10, L.plaster, C.black); b.box(W - 1.7, top, zb + 0.6, W - 0.5, top + 0.9, zb + 1.8, L.concrete, bare);
    if (r(22) < 0.5) for (const x of [-W + 0.15, 0, W - 0.15]) for (const z of [zb + 0.15, zf - 0.15]) { b.box(x - 0.13, top, z - 0.13, x + 0.13, top + 1.0, z + 0.13, L.concrete, bare); for (const [i, j] of [[-0.08, -0.08], [0.08, 0.08], [0.08, -0.08]]) b.box(x + i - 0.012, top + 1, z + j - 0.012, x + i + 0.012, top + 1.75, z + j + 0.012, L.wood, [0.4, 0.2, 0.12]); } }
}
export function kiosk(b, p, down, L) {
  const v = p.variant || 0, W = 1.15, zb = -0.8, zf = 0.7, H = 2.25, blue = v % 3 === 0, wood = blue ? [0.12, 0.35, 0.75] : C.wood, GOODS = [[1.2, 0.75, 0.05], [0.85, 0.1, 0.06], [0.15, 0.55, 0.12], [1.2, 0.4, 0.05], [0.5, 0.15, 0.6], [1.2, 1.1, 0.9]];
  b.box(-W - 0.15, -down - 0.3, zb - 0.1, W + 0.15, 0.16, zf + 0.25, L.drystone, [0.9, 0.86, 0.78]); b.box(-W, 0.16, zb, W, H, zb + 0.05, L.planks, wood); for (const s of [-1, 1]) b.box(s > 0 ? W - 0.05 : -W, 0.16, zb, s > 0 ? W : -W + 0.05, H, zf, L.planks, wood);
  for (const x of [-W, -0.03, W - 0.07]) b.box(x, 0.16, zf - 0.07, x + 0.07, H, zf, L.wood, C.wood); b.box(-W, 0.16, zf - 0.1, W, 0.95, zf - 0.04, L.planks, wood); b.box(-W + 0.05, 0.95, zb + 0.05, W - 0.05, 0.99, zf, L.planks, C.wood);
  for (let row = 0; row < 3; row++) { const y = 1.02 + row * 0.38; b.box(-W + 0.06, y - 0.03, zb + 0.05, W - 0.06, y, zb + 0.45, L.planks, C.wood); for (let k = 0; k < 7; k++) b.box(-W + 0.12 + k * 0.31, y, zb + 0.1, -W + 0.36 + k * 0.31, y + 0.24, zb + 0.4, L.plaster, GOODS[(k * 3 + row * 2 + v) % 6]); }
  b.shed(-W - 0.3, zb - 0.25, W + 0.3, zf + 0.75, H + 0.08, H + 0.3, L.concrete, TIN[(v * 7) % 3]); for (const [x, z] of [[-0.8, -0.3], [0.5, 0.2], [0.95, -0.5]]) b.box(x, H + 0.15, z, x + 0.22, H + 0.36, z + 0.18, L.drystone, [0.9, 0.9, 0.9]);
  for (const s of [-1, 1]) { b.box(s > 0 ? W : -W - 0.85, 0.5, zf - 0.02, s > 0 ? W + 0.85 : -W, H - 0.15, zf + 0.03, L.planks, wood); for (let k = 0; k < 4; k++) for (let q = 0; q < 6; q++) { const x = s * (W + 0.14 + k * 0.19), y = H - 0.36 - q * 0.23; b.box(x - 0.075, y, zf + 0.03, x + 0.075, y + 0.2, zf + 0.075, L.plaster, GOODS[(k + v) % 6].map((c) => c * (q % 2 ? 0.85 : 1.1))); } }
}
