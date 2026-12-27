// The presents in your yard (Dec 27, his yes: "Build everything", the plan's "presents in the yard"): the four empty places of the first house (homestead.js PLAN.places) fill with something from the people you helped.
//   Kancha: a bench with his tools beside the garage; Phulmaya: a table with tea and her marigolds beside the door; Pema: a young apple tree, and a crate that got here without a bruise; Bikram: the cup of the old race, in the open.
// Built from plain shapes in the farms' own material (fillmesh.js), one small mesh each, only once it is there. The car meets them like the yard's walls (home.put).
// after: the job that brings it; chapter: or this chapter is over (0 = the first), whatever you did in it.
import * as THREE from 'three';
import { Builder, LAYERS as L, builderGeometry } from './fillmesh.js';
import { PLAN } from './homestead.js';
import { SIGN } from './story/words.js';

export const PRESENTS = [
  { id: 'bench', who: 'Kancha', place: 2, turn: 180, after: 'lap', chapter: 0, words: 'Kancha has put a bench beside your garage. He says it was in his way', box: [[-1.0, 1.0, -0.72, 0.02, 0.95], [-1.12, -0.42, 0.28, 0.98, 0.5]] },
  { id: 'tea', who: 'Phulmaya', place: 3, turn: 0, after: 'marigold', chapter: 2, words: 'Phulmaya has set a table beside your door. The marigolds are for those who sit down', box: [[-0.95, 0.95, -0.95, -0.5, 0.5], [-0.42, 0.42, -0.3, 0.28, 0.6], [-1.1, -0.6, 0.35, 0.95, 0.5], [0.6, 1.1, 0.35, 0.95, 0.5]] },
  { id: 'tree', who: 'Pema', place: 0, turn: 20, after: 'appleharvest', chapter: 3, words: 'Pema has planted an apple tree in your yard. In three years you can pick from it, she says, if you are home', box: [[-0.14, 0.14, -0.44, -0.16, 2.2], [0.42, 1.02, 0.42, 0.88, 0.4]] },
  { id: 'cup', who: 'Bikram', place: 1, turn: 180, after: 'lastpage', chapter: 4, words: 'The cup of the old race stands in your yard. Bikram carried it here himself', box: [[-0.55, 0.55, -0.55, 0.55, 0.5]] },      // [x0, x1, z0, z1, height]: x along its front, z out of the front
];
// is it there? story: story.js's
export const isThere = (p, story) => story.time(p.after) != null || story.chapter > p.chapter;

const C = { wood: [0.72, 0.6, 0.48], dark: [0.42, 0.34, 0.28], steel: [0.42, 0.44, 0.47], rubber: [0.035, 0.035, 0.038], red: [0.62, 0.07, 0.05], pot: [0.5, 0.17, 0.08], tin: [0.85, 0.86, 0.88], glass: [0.62, 0.3, 0.1], soil: [0.42, 0.34, 0.27], bark: [0.55, 0.48, 0.42], leaf: [0.13, 0.27, 0.06], stem: [0.2, 0.33, 0.1], apple: [0.72, 0.06, 0.04], slate: [0.62, 0.64, 0.67], gold: [1.15, 0.85, 0.32] };
const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const mul = (c, f) => c.map((v) => v * f);
// a round thing: points (radius, height) turned about an upright line, smooth to the light. at(q): puts a point where it belongs, so that it may lean or lie
function turned(b, profile, seg, layer, tint, at = (q) => q) {
  const n = profile.length, P = [], N = [], nz = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  for (let i = 0; i < n; i++) { const a = profile[Math.max(0, i - 1)], c = profile[Math.min(n - 1, i + 1)], dr = c[0] - a[0], dh = c[1] - a[1], R = [], M = []; const o = at([0, 0, 0]);
    for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t), q = nz([cs * dh, -dr, sn * dh]), w = at(q); R.push(at([cs * profile[i][0], profile[i][1], sn * profile[i][0]])); M.push(nz([w[0] - o[0], w[1] - o[1], w[2] - o[2]])); } P.push(R); N.push(M); }
  const put = (i, k) => { b.pos.push(...P[i][k]); b.nrm.push(...N[i][k]); b.lay.push(layer); b.tint.push(...tint); b.free.push(0); };
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { put(i, k); put(i + 1, k); put(i + 1, k + 1); put(i, k); put(i + 1, k + 1); put(i, k + 1); }
}
const ball = (r, y = 0, flat = 1, rings = 5) => Array.from({ length: rings + 1 }, (_, i) => { const a = -Math.PI / 2 + i / rings * Math.PI; return [Math.max(0.0005, Math.cos(a) * r), y + Math.sin(a) * r * flat]; });
const move = (x, y, z, tilt = 0, dir = 0) => { const c = Math.cos(tilt), s = Math.sin(tilt), cd = Math.cos(dir), sd = Math.sin(dir); return ([a, h, d]) => { const e = a * c + h * s, g = h * c - a * s; return [x + e * cd - d * sd, y + g, z + e * sd + d * cd]; }; };
// a rod from a to c
function rod(b, a, c, r, layer, tint, seg = 7, r1 = r) { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d); turned(b, [[r, 0], [r1, l]], seg, layer, tint, move(...a, Math.acos(Math.max(-1, Math.min(1, d[1] / l))), Math.atan2(d[2], d[0]))); }
// a leaf: four corners, bent a little along its middle, seen from both sides
function leaf(b, at, dir, up, len, wide, tint) {
  const nz = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, d = nz(dir), s = nz([d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]), n = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
  const p = (f, w, h) => [0, 1, 2].map((k) => at[k] + d[k] * f * len + s[k] * w * wide + n[k] * h * len), A = p(0, 0, 0), B = p(0.45, 0.5, 0.10), M = p(0.5, 0, 0), T = p(1, 0, -0.12), D = p(0.45, -0.5, 0.10);
  for (const [x, y, z] of [[A, B, M], [B, T, M], [A, M, D], [M, T, D]]) { b.tri(x, y, z, L.plaster, tint); b.tri(z, y, x, L.plaster, mul(tint, 0.8)); }
}
const POT = [[0.001, 0], [0.11, 0], [0.15, 0.05], [0.2, 0.2], [0.21, 0.27], [0.235, 0.28], [0.235, 0.33], [0.2, 0.33], [0.19, 0.27], [0.001, 0.26]];
function marigolds(b, x, z, R, s = 1) {
  turned(b, POT.map(([r, h]) => [r * s, h * s]), 18, L.plaster, C.pot, move(x, 0, z)); const top = 0.27 * s;
  for (let i = 0; i < 26; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * 0.2 * s, h = top + 0.16 + 0.16 * R() - r * 0.35, e = [x + Math.cos(a) * r * 1.35, h, z + Math.sin(a) * r * 1.35]; rod(b, [x + Math.cos(a) * r * 0.5, top - 0.02, z + Math.sin(a) * r * 0.5], e, 0.004, L.plaster, C.stem, 4);
    for (let k = 0; k < 5; k++) { const t = 0.15 + 0.7 * R(), c = a + (R() - 0.5) * 3, q = [x + Math.cos(a) * r * (0.5 + 0.85 * t), top + (h - top) * t, z + Math.sin(a) * r * (0.5 + 0.85 * t)]; leaf(b, q, [Math.cos(c), 0.35 * R(), Math.sin(c)], [0, 1, 0], 0.075 + 0.03 * R(), 0.03, mul(C.leaf, 0.8 + 0.5 * R())); }
    const f = R() < 0.3 ? [1.15, 0.62, 0.05] : [1.1, 0.33 + 0.1 * R(), 0.03], w = 0.022 + 0.012 * R(), T = move(...e, 0.5 * R(), a); turned(b, [[w * 0.35, -w * 0.6], [w, 0], [w * 0.95, w * 0.35], [w * 0.6, w * 0.7], [0.001, w * 0.85]], 9, L.plaster, f, T); turned(b, [[w * 1.12, w * 0.02], [w * 0.8, w * 0.3]], 9, L.plaster, mul(f, 0.8), T);
  }
}
const BUILD = {
  bench(b) {
    const y = 0.86, R = rng(5); b.box(-0.98, y - 0.06, -0.7, 0.98, y, 0.0, L.planks, C.wood, { bottom: true }); b.box(-0.94, 0.2, -0.66, 0.94, 0.235, -0.06, L.planks, C.dark, { bottom: true });
    for (const x of [-0.92, 0.84]) for (const z of [-0.68, -0.1]) b.box(x, 0, z, x + 0.08, y - 0.06, z + 0.08, L.wood, C.dark); b.box(-0.9, y - 0.16, -0.07, 0.9, y - 0.06, -0.03, L.wood, C.dark);
    b.box(-0.96, y, -0.72, 0.96, y + 0.52, -0.69, L.planks, C.wood);      // the board behind it, with his spanners by size
    for (let k = 0; k < 7; k++) { const x = -0.78 + k * 0.13, l = 0.16 + 0.035 * k; b.box(x - 0.008 - k * 0.001, y + 0.44 - l, -0.69, x + 0.008 + k * 0.001, y + 0.44, -0.678, L.concrete, C.steel); turned(b, [[0.001, 0], [0.018 + k * 0.002, 0], [0.018 + k * 0.002, 0.014], [0.001, 0.014]], 10, L.concrete, C.steel, ([p, h, q]) => [x + p, y + 0.45 + q, -0.69 + h]); }
    // the vice
    b.box(0.5, y, -0.3, 0.72, y + 0.05, -0.08, L.plaster, [0.06, 0.13, 0.2]); b.box(0.53, y + 0.05, -0.27, 0.69, y + 0.17, -0.18, L.plaster, [0.06, 0.13, 0.2]); b.box(0.53, y + 0.05, -0.12, 0.69, y + 0.17, -0.04, L.plaster, [0.06, 0.13, 0.2]); rod(b, [0.61, y + 0.09, -0.2], [0.61, y + 0.09, 0.09], 0.014, L.concrete, C.steel); rod(b, [0.53, y + 0.09, 0.075], [0.69, y + 0.09, 0.075], 0.007, L.concrete, C.steel);
    // his red box, open, and a thermos
    b.box(-0.2, y, -0.52, 0.24, y + 0.16, -0.28, L.plaster, C.red); b.box(-0.18, y + 0.155, -0.5, 0.22, y + 0.162, -0.3, L.dark); b.box(-0.2, y + 0.16, -0.535, 0.24, y + 0.33, -0.515, L.plaster, mul(C.red, 0.85)); rod(b, [-0.1, y + 0.17, -0.42], [0.14, y + 0.18, -0.36], 0.009, L.concrete, C.steel); rod(b, [0, y + 0.1, -0.3], [0.05, y + 0.27, -0.44], 0.011, L.wood, [1, 0.75, 0.3]);
    turned(b, [[0.001, 0], [0.042, 0], [0.044, 0.02], [0.044, 0.19], [0.03, 0.215], [0.034, 0.22], [0.034, 0.265], [0.001, 0.27]], 14, L.plaster, [0.1, 0.32, 0.4], move(-0.42, y, -0.4));
    // under it: an engine's head and a drum of oil; before it two old tyres
    b.box(-0.6, 0.235, -0.5, 0.1, 0.4, -0.2, L.concrete, C.steel); for (let k = 0; k < 4; k++) turned(b, [[0.05, 0], [0.05, 0.03], [0.001, 0.03]], 10, L.dark, [1, 1, 1], move(-0.5 + k * 0.17, 0.4, -0.35)); turned(b, [[0.001, 0], [0.15, 0], [0.155, 0.02], [0.15, 0.04], [0.15, 0.36], [0.155, 0.38], [0.15, 0.4], [0.001, 0.395]], 16, L.plaster, [0.08, 0.2, 0.42], move(0.55, 0.235, -0.36));
    const tyre = [[0.17, 0.02], [0.2, 0.0], [0.285, 0.005], [0.31, 0.035], [0.315, 0.1], [0.31, 0.165], [0.285, 0.195], [0.2, 0.2], [0.17, 0.18], [0.165, 0.1], [0.17, 0.02]]; turned(b, tyre, 26, L.plaster, C.rubber, move(-0.77, 0, 0.62)); turned(b, tyre, 26, L.plaster, C.rubber, move(-0.75, 0.2, 0.6, 0, 1)); turned(b, [[0.001, 0], [0.12, 0], [0.13, 0.02]], 14, L.concrete, C.steel, move(-0.05 + 0.01 * R(), 0.002, 0.55));
  },
  tea(b) {
    const R = rng(11); b.box(-0.92, 0.4, -0.93, 0.92, 0.445, -0.55, L.planks, C.wood, { bottom: true }); for (const x of [-0.8, 0.72]) for (const z of [-0.9, -0.66]) b.box(x, 0, z, x + 0.08, 0.4, z + 0.08, L.wood, C.dark); b.box(-0.8, 0.12, -0.78, 0.8, 0.17, -0.74, L.wood, C.dark);
    b.box(-0.4, 0.55, -0.28, 0.4, 0.59, 0.26, L.planks, C.wood, { bottom: true }); for (const x of [-0.36, 0.29]) for (const z of [-0.24, 0.15]) b.box(x, 0, z, x + 0.07, 0.55, z + 0.07, L.wood, C.dark);
    // the kettle, black below from the fire, and two glasses of tea
    const y = 0.59; turned(b, [[0.001, 0], [0.095, 0], [0.12, 0.03], [0.122, 0.07], [0.095, 0.13], [0.055, 0.15], [0.05, 0.155], [0.058, 0.158], [0.03, 0.175], [0.01, 0.178], [0.014, 0.195], [0.001, 0.2]], 18, L.concrete, C.tin, move(-0.16, y, -0.04)); rod(b, [-0.06, y + 0.06, -0.04], [0.02, y + 0.14, -0.04], 0.018, L.concrete, C.tin, 8, 0.01);
    for (let k = 0; k < 8; k++) { const a = Math.PI * k / 8, c = Math.PI * (k + 1) / 8, p = (t) => [-0.16 + Math.cos(t) * 0.085, y + 0.13 + Math.sin(t) * 0.12, -0.04]; rod(b, p(a), p(c), 0.006, L.wood, C.dark, 5); }
    for (const [x, z] of [[0.13, 0.1], [0.25, -0.08]]) { turned(b, [[0.001, 0], [0.026, 0], [0.033, 0.085], [0.001, 0.083]], 12, L.plaster, C.glass, move(x, y, z)); turned(b, [[0.0335, 0.08], [0.0345, 0.1], [0.0325, 0.1], [0.0325, 0.08]], 12, L.plaster, C.tin, move(x, y, z)); }
    marigolds(b, -0.85, 0.65, R, 1.05); marigolds(b, 0.85, 0.65, R, 1.1);
  },
  tree(b) {
    const R = rng(23); turned(b, [[0.55, 0.012], [0.42, 0.06], [0.2, 0.09], [0.001, 0.1]], 18, L.mud, C.soil, move(0, 0, -0.3)); rod(b, [0.12, 0, -0.3], [0.1, 1.55, -0.28], 0.016, L.wood, [1.0, 0.85, 0.55], 7); b.box(-0.03, 1.2, -0.325, 0.13, 1.225, -0.27, L.reed, [1, 1, 1], { bottom: true });
    const tips = [], grow = (a, d, len, r, k) => { const steps = 3; let p = a, v = d; for (let i = 0; i < steps; i++) { v = v.map((x, j) => x + (R() - 0.5) * 0.28 + (j === 1 ? 0.06 : 0)); const l = Math.hypot(...v), q = p.map((x, j) => x + v[j] / l * len / steps); rod(b, p, q, r * (1 - 0.22 * i), L.wood, C.bark, k ? 5 : 8, r * (1 - 0.22 * (i + 1))); if (k) for (let m = 0; m < 4; m++) tips.push([p.map((x, j) => x + (q[j] - x) * R()), v]); p = q; }
      if (k < 3) { const n = k ? 3 : 6; for (let i = 0; i < n; i++) { const t = i / n * 6.283 + R(), up = k ? 0.35 : 0.75; grow(k ? p : a.map((x, j) => x + (p[j] - x) * (0.62 + 0.38 * i / n)), [Math.cos(t), up + 0.3 * R(), Math.sin(t)], len * (k ? 0.62 : 0.42), r * 0.5, k + 1); } } };
    grow([0, 0.05, -0.3], [0, 1, 0], 1.35, 0.026, 0);
    for (const [p, v] of tips) for (let i = 0; i < 2; i++) { const a = R() * 6.283; leaf(b, p, [Math.cos(a) + v[0] * 0.5, 0.45 - 0.7 * R(), Math.sin(a) + v[2] * 0.5], [0, 1, 0.01], 0.075 + 0.03 * R(), 0.042, mul(C.leaf, 0.75 + 0.7 * R())); }
    const apple = (x, y, z, r, c = C.apple) => turned(b, [[0.001, r * 0.72], [r * 0.4, r * 0.88], [r * 0.85, r * 0.6], [r, r * 0.05], [r * 0.8, -r * 0.6], [r * 0.35, -r * 0.88], [0.001, -r * 0.75]].reverse(), 8, L.plaster, c, move(x, y, z, 0.6 * R(), 6 * R()));
    for (let i = 0; i < 7; i++) { const [p] = tips[Math.floor(tips.length * (i + 0.5) / 7)]; apple(p[0], p[1] - 0.05, p[2], 0.032); }
    // the crate: slats, and what is in it
    const x0 = 0.44, z0 = 0.44, x1 = 1.0, z1 = 0.86; b.box(x0, 0.01, z0, x1, 0.03, z1, L.planks, C.wood); for (let k = 0; k < 3; k++) { const y = 0.03 + k * 0.105; for (const z of [z0, z1 - 0.015]) b.box(x0, y, z, x1, y + 0.085, z + 0.015, L.planks, C.wood, { bottom: true }); for (const x of [x0, x1 - 0.015]) b.box(x, y, z0, x + 0.015, y + 0.085, z1, L.planks, C.wood, { bottom: true }); } for (const x of [x0 + 0.015, x1 - 0.045]) for (const z of [z0 + 0.015, z1 - 0.045]) b.box(x, 0.03, z, x + 0.03, 0.33, z + 0.03, L.wood, C.dark);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) apple(x0 + 0.055 + i * 0.075 + 0.01 * R(), 0.27 + 0.025 * R() + (i > 1 && i < 5 && j > 0 && j < 4 ? 0.05 : 0), z0 + 0.055 + j * 0.078 + 0.01 * R(), 0.038, R() < 0.25 ? [0.75, 0.42, 0.06] : mul(C.apple, 0.8 + 0.5 * R()));
  },
  cup(b) {
    b.box(-0.55, 0, -0.55, 0.55, 0.16, 0.55, L.stone, C.slate); b.box(-0.34, 0.16, -0.34, 0.34, 0.98, 0.34, L.brick); b.box(-0.41, 0.98, -0.41, 0.41, 1.06, 0.41, L.stone, C.slate, { bottom: true }); b.box(-0.24, 0.5, 0.34, 0.24, 0.72, 0.352, L.gold, C.gold);
    const y = 1.06; turned(b, [[0.001, 0], [0.12, 0], [0.12, 0.05], [0.105, 0.06], [0.105, 0.1], [0.001, 0.1]], 22, L.wood, [0.3, 0.2, 0.14], move(0, y, 0)); turned(b, [[0.09, 0.1], [0.085, 0.115], [0.035, 0.14], [0.022, 0.18], [0.03, 0.2], [0.022, 0.22], [0.05, 0.25], [0.105, 0.3], [0.135, 0.38], [0.145, 0.5], [0.155, 0.54], [0.158, 0.55], [0.148, 0.55], [0.135, 0.48], [0.1, 0.34], [0.001, 0.29]], 26, L.gold, C.gold, move(0, y, 0));
    for (const s of [-1, 1]) { const p = (t) => [s * (0.13 + 0.1 * Math.sin(t)), y + 0.4 - 0.1 * Math.cos(t), 0]; for (let k = 0; k < 9; k++) rod(b, p(k / 9 * Math.PI), p((k + 1) / 9 * Math.PI), 0.0095, L.gold, C.gold, 7); }
  },
};
export const PRESENT_KINDS = Object.keys(BUILD);
// the shape of one, in the yard's own place
export function buildPresent(p, home, base) {
  const b = new Builder(); BUILD[p.id](b); const at = PLAN.places[p.place], a = p.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), { ux, uy, vx, vy } = home.axes, up = home.z0 - base + PLAN.yard.up + 0.012, go = (x, z) => { const u = x * c + z * s, v = -(z * c - x * s); return [u * ux + v * vx, -(u * uy + v * vy)]; }, O = home.toWorld(at.u, at.v);
  for (let i = 0; i < b.pos.length; i += 3) { const [x, z] = go(b.pos[i], b.pos[i + 2]), [nx, nz] = go(b.nrm[i], b.nrm[i + 2]); b.pos[i] = O[0] + x; b.pos[i + 1] += up; b.pos[i + 2] = -O[1] + z; b.nrm[i] = nx; b.nrm[i + 2] = nz; } return b;
}
// what the car meets of it: in the yard's own directions, for home.put
export const boxesOf = (p) => { const at = PLAN.places[p.place], a = p.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return p.box.map(([x0, x1, z0, z1, h]) => { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; return { what: 'present', u: at.u + x * c + z * s, v: at.v - (z * c - x * s), hu: (x1 - x0) / 2, hv: (z1 - z0) / 2, ang: a, lo: PLAN.yard.up - 0.3, hi: PLAN.yard.up + h, kind: 'barrier' }; }); };

// ---------- and the board at the ford, once the last page is full: the bridge that was promised
export const BOARD = { before: 34, w: 3.2, h: 1.6, foot: 1.35, out: 1.9 };      // m: before the gravel begins; its size; its lower edge over the ground; behind the road's edge
export function boardAt(track) {
  const P = track.points, n = P.length; let i = P.findIndex((p) => p.section === 'river' && p.surface === 'gravel'); if (i < 0) return null; const s = P[i].s - BOARD.before; while (P[(i - 1 + n) % n].s < P[i].s && P[i].s > s) i--;
  const p = P[i], d = -((p.wallR ?? p.wall) + BOARD.out), x = p.x - Math.sin(p.heading) * d, y = p.y + Math.cos(p.heading) * d, road = p.h - d * Math.tan(p.bank), land = track.ground && track.ground.height ? track.ground.height(x, y) : road; return { i, x, y, z: Math.min(road, land), top: road, heading: p.heading };
}
function boardPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), F = '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Mangal", system-ui, sans-serif', text = (t, y, px, col, bold = '700') => { g.font = `${bold} ${px}px ${F}`; g.fillStyle = col; g.fillText(t, 512, y, 940); };
  g.fillStyle = '#e9e4d3'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#1f4f7a'; g.fillRect(16, 16, 992, 480); g.strokeStyle = '#e9e4d3'; g.lineWidth = 6; g.strokeRect(30, 30, 964, 452); g.textAlign = 'center'; g.textBaseline = 'middle'; text(SIGN[0], 140, 128, '#f6f1e2'); text(SIGN[1], 270, 104, '#f6f1e2');
  g.fillStyle = '#e0a526'; g.fillRect(30, 352, 964, 130); text(SIGN[2], 418, 60, '#1c2a36', '600'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function riverBoard(track, material, base, casts) {
  const at = boardAt(track); if (!at) return null; const G = new THREE.Group(); G.name = 'present-board'; const b = new Builder(), W = BOARD.w / 2, lift = Math.max(0, at.top - at.z), foot = BOARD.foot + lift, top = foot + BOARD.h;
  for (const x of [-W + 0.35, W - 0.45]) { b.box(x, -0.8, -0.14, x + 0.1, top + 0.08, -0.04, L.wood, C.dark); b.quad([x, 0, -1.0], [x + 0.08, 0, -1.0], [x + 0.08, foot + 0.6, -0.12], [x, foot + 0.6, -0.12], L.wood, C.dark); b.quad([x + 0.08, 0, -1.0], [x, 0, -1.0], [x, foot + 0.6, -0.12], [x + 0.08, foot + 0.6, -0.12], L.wood, C.dark); } b.box(-W, foot, -0.04, W, top, -0.012, L.planks, C.wood, { bottom: true });
  // what has come already: squared stones, and timber for the frames
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) b.box(-W - 2.1 + i * 0.52 + k * 0.26, -0.5 * (k === 0) + 0.34 * k, -0.7 + 0.03 * (i % 2), -W - 1.62 + i * 0.52 + k * 0.26, 0.32 + 0.34 * k, 0.1 + 0.03 * (i % 2), L.stone, mul(C.slate, 1.1 + 0.15 * ((i + k) % 3))); for (let k = 0; k < 9; k++) b.box(W + 0.35 + 0.02 * (k % 2), -0.2 * (k < 3) + 0.13 * Math.floor(k / 3), -0.8 + 0.24 * (k % 3), W + 3.1 - 0.05 * (k % 3), 0.11 + 0.13 * Math.floor(k / 3), -0.63 + 0.24 * (k % 3), L.wood, C.wood);
  const m = new THREE.Mesh(builderGeometry(b), material), face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshStandardMaterial({ map: boardPicture(), roughness: 0.6 })); face.position.set(0, foot + BOARD.h / 2, 0.002); for (const o of [m, face]) { o.castShadow = casts; o.receiveShadow = true; G.add(o); }
  G.position.set(at.x, at.z - base, -at.y); G.rotation.y = at.heading - Math.PI / 2 - 0.16; return G;      // (turned a little toward the road)
}

// scene, home, material: the farms' (fill.material); story; note(words, s). -> { update(quiet): looks whether there is a new one, count }
export function createPresents({ scene, track, home = track.home, material, base, story, note = () => {}, casts = true }) {
  const there = new Map(), NEAR = 420; let turn = -1, board = null, say = '';      // (m: past it they are not drawn)
  const seen = (o, x, y, eye) => { o.visible = (eye.x - x) ** 2 + (eye.z + y) ** 2 < NEAR * NEAR; };
  const put = (p) => { const mesh = new THREE.Mesh(builderGeometry(buildPresent(p, home, base)), material); mesh.name = `present-${p.id}`; mesh.castShadow = casts; mesh.receiveShadow = true; mesh.userData.solid = true; mesh.matrixAutoUpdate = false; scene.add(mesh); there.set(p.id, mesh); home.put(p.id, boxesOf(p)); };
  return { get count() { return there.size; }, meshes: there,
    update(eye = null) { if (eye) { for (const m of there.values()) seen(m, home.x, home.y, eye); if (board) seen(board, board.position.x, -board.position.z, eye); } if (say && !story.ringing) { note(say, 9); say = ''; } if (turn === story.turn) return; const first = turn < 0; turn = story.turn; const L = PRESENTS.filter((p) => !there.has(p.id) && isThere(p, story)); L.forEach(put); if (!board && story.ended && track) { board = riverBoard(track, material, base, casts); if (board) scene.add(board); } if (!first && L.length === 1) say = L[0].words; } };
}
