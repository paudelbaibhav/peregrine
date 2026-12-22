// Gives the hills a real shape (Dec 22 2026). The land's grid has a point every 4 m and was made smooth, so every slope beside
// the road was a round, bare mound. What shapes such slopes in the Nepal mid-hills, in the order it is done here:
//   1. rough ground    a slope is never even: swells of 8 to 60 m, more on steep ground
//   2. running water   rain gathers into rills, rills into gullies; between them stand spurs. The stream-power rule (cutting
//                      grows with the water that comes together and with the slope: Braun and Willett 2013), and soil that
//                      creeps downhill and rounds what is left. Harder beds of rock are cut slower
//   3. rock            on steep ground the hard beds come out as broken ledges, 1 to 4 m high, dipping one way as real beds
//                      do (Helambu's gneiss and schist), never all the way along a slope; loose stones lie under them
// It only adds to the land, metre by metre, in a file of its own (terrain/hills.png, hills.js), and only where no car, house,
// field or river is: nothing within a wall's reach of a road, in a farm, on a terrace, in or by the water, in the city.
// In the views kept open (the pond, the Himalaya) the land may only go down.
// Run after shape_land.mjs, paint_water_ground.mjs and make_fields.mjs:   node tools/edges/carve_hills.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { makeTrack, verge } from '../../track.js';
import { loadGroundNode } from '../../ground.js';
import { riverPath } from '../../trackmesh.js';
import { makeWaterway } from '../../waterway.js';
import { makeFillPlan, fillLookup } from '../../fill.js';
import { vistas, inVista, noise } from '../../vegplace.js';
import { readPNG } from '../../pngread.js';
import { HILLS_FILE } from '../../hills.js';
import { WORLD } from '../../world.js';

export const CARVE = {
  see: 0.005,            // how far the drawn hills may be from the carved shape, for each metre from the road (5 mm: about three pixels at 1424 across)
  start: { rock: 11, retain: 11, terrace: 9, other: 3.5 }, ramp: 9,   // m behind each kind of boundary: untouched, then growing in
  soft: 3,                                                             // the old grid's own corners and combs, evened out first (x 4 m)
  rough: [[74, 4.6], [33, 2.6], [13, 0.8]],                           // m across, m high (on steep ground)
  steps: 34, cut: 0.03, area: 0.5, creep: 0.13,                      // the water: how often, how strongly; how fast soil creeps
  bulk: 0.75,                                                          // how much of the hill's lost height is given back (its broad shape stays)
  down: 7, up: 3.2,                                                    // m: the most the land may go down or up
  bed: 6.5, dip: [0.16, -0.1], ledge: 0.8,                             // the beds: m thick, their slant, how far they stand out
};
const dir = new URL('../../' + WORLD.files.land, import.meta.url).pathname, meta = JSON.parse(fs.readFileSync(dir + 'terrain.json')), N = meta.near, S = meta.splat;
const track = makeTrack(), G = await loadGroundNode(undefined, { hills: false }), way = makeWaterway(track), river = riverPath(track), P = track.points, n = P.length;
track.ground = G;
const plan = makeFillPlan(track, G.height, river), V = vistas(track);
const inflate = async (b) => new Uint8Array(zlib.inflateSync(b)), B = await readPNG(fs.readFileSync(dir + S.files[1]), inflate);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const t0 = Date.now(), say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${s}`);

// ---------------------------------------------------------------- where it may (0 nowhere .. 1 fully), on a 2 m grid
const D = 2, nx = (N.nx - 1) * (N.step / D) + 1, ny = (N.ny - 1) * (N.step / D) + 1, NN = nx * ny, X = (i) => N.minX + i * D, Y = (j) => N.minY + j * D;
const H0 = new Float32Array(NN), M = new Float32Array(NN), only = new Uint8Array(NN), steep = new Float32Array(NN);
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H0[j * nx + i] = G.height(X(i), Y(j));
const C = 24, hash = new Map(); P.forEach((q, k) => { if (k % 2) return; const key = Math.floor(q.x / C) * 100003 + Math.floor(q.y / C); (hash.get(key) || hash.set(key, []).get(key)).push(k); });
// metres past the boundary of whatever road is near, less what must stay untouched behind that kind of boundary
function room(x, y) {
  let r = 60; const cx = Math.floor(x / C), cy = Math.floor(y / C);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const k of hash.get((cx + a) * 100003 + cy + b) || []) {
    const q = P[k], dx = x - q.x, dy = y - q.y, dist = Math.hypot(dx, dy); if (dist > 75) continue;
    const d = -dx * Math.sin(q.heading) + dy * Math.cos(q.heading), L = d >= 0, kind = L ? q.edgeL : q.edgeR, wall = Math.max((L ? q.wallL : q.wallR) ?? q.wall, verge(q));
    r = Math.min(r, dist - wall - (CARVE.start[kind] ?? CARVE.start.other) - (q.section === 'city' ? 14 : 0));
  }
  return r;
}
const splatB = (x, y, c) => { const i = clamp(Math.round((x - S.minX) / S.step), 0, S.nx - 1), j = clamp(Math.round((y - S.minY) / S.step), 0, S.ny - 1); return B.px[(j * S.nx + i) * 4 + c] / 255; };
for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) {
  const k = j * nx + i, x = X(i), y = Y(j);
  let m = sm(0, 1, room(x, y) / CARVE.ramp); if (m <= 0) continue;
  m *= sm(4, 26, Math.min(i, j, nx - 1 - i, ny - 1 - j) * D);                                    // the fine grid's own rim
  m *= 1 - sm(0.05, 0.4, splatB(x, y, 0)); m *= 1 - sm(0.05, 0.5, 1 - splatB(x, y, 3));       // town ground, farm fields
  if (m <= 0) continue;
  // the river, its bed and its banks; the falls' shelf. (After a change here the river's current is worked out again: riverflow.js)
  const at = way.frame.locate(x, y); if (at) { if (way.wet(x, y, 3)) m = 0; else { const lvl = way.surface(at.u); m *= sm(0.8, 3.5, H0[k] - lvl); if (at.u > way.W.upper.from - 6 && at.u < way.W.fall.u + 8) m *= sm(20, 34, Math.abs(at.d)); } }
  for (const p of plan) { if (m <= 0) break; if (p.kind === 'gate') continue;
    for (const [px, py, pr] of p.kind === 'bridge' ? [[...p.a, 4], [...p.b, 4]] : [[p.x, p.y, p.r]]) { const d = Math.hypot(px - x, py - y) - pr; if (d < 12) m *= sm(3, 11, d); } }
  M[k] = m; only[k] = inVista(V, x, y) ? 1 : 0;
}
say(`where: ${(M.reduce((a, v) => a + (v > 0.02 ? 1 : 0), 0) * D * D / 1e4).toFixed(0)} ha of ${(NN * D * D / 1e4).toFixed(0)}`);

// ---------------------------------------------------------------- the beds of rock: how hard the ground is at a height
const wave = (x, y, s, k) => noise(x, y, s, k) * 2 - 1;
const bedAt = (x, y, z) => (z + CARVE.dip[0] * x + CARVE.dip[1] * y + 6 * wave(x, y, 52, 71) + 2.0 * wave(x, y, 14, 72)) / CARVE.bed;
const hardOf = (b) => { const i = Math.floor(b); return noise(i * 7.3, 3.1, 1.9, 73); };
// where rock is near the surface at all: in patches, on steep ground
const rocky = (x, y, st) => sm(0.5, 0.66, 0.6 * noise(x, y, 58, 81) + 0.4 * noise(x, y, 21, 82) + 0.22 * (sm(0.55, 1.1, st) - 0.35)) * sm(0.42, 0.78, st);

// ---------------------------------------------------------------- 1 and 2: rough ground, then water (2 m)
const box = (src, r) => { let a = Float32Array.from(src); for (let p = 0; p < 2; p++) for (const [st, L, W] of [[1, nx, ny], [nx, ny, nx]]) { const o = new Float32Array(NN); for (let c = 0; c < W; c++) { const s0 = st === 1 ? c * nx : c; let s = 0; for (let e = -r; e <= r; e++) s += a[s0 + clamp(e, 0, L - 1) * st]; for (let e = 0; e < L; e++) { o[s0 + e * st] = s / (2 * r + 1); s += a[s0 + clamp(e + r + 1, 0, L - 1) * st] - a[s0 + clamp(e - r, 0, L - 1) * st]; } } a = o; } return a; };
{ const b = box(M, 1); for (let k = 0; k < NN; k++) M[k] = Math.min(M[k], b[k] * b[k] * 1.15); }              // (no single points left in or out)
const soft = box(H0, CARVE.soft), HS = new Float32Array(NN); for (let k = 0; k < NN; k++) HS[k] = lerp(H0[k], soft[k], sm(0, 0.8, M[k]));
for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; steep[k] = Math.hypot(soft[k + 1] - soft[k - 1], soft[k + nx] - soft[k - nx]) / (2 * D); }
const Z = Float32Array.from(HS), live = [];
for (let k = 0; k < NN; k++) if (M[k] > 0) live.push(k);
for (const k of live) { const i = k % nx, j = (k - i) / nx, x = X(i), y = Y(j), g = 0.12 + 0.88 * sm(0.15, 0.62, steep[k]); let r = 0;
  CARVE.rough.forEach(([s, a], q) => { r += a * wave(x + 13 * wave(x, y, s * 0.8, 91 + q), y + 13 * wave(x, y, s * 0.8, 95 + q), s, 61 + q); });
  Z[k] += M[k] * g * r; }
const ord = Uint32Array.from(live), key = new Float64Array(NN), rec = new Int32Array(NN), len = new Float32Array(NN), A = new Float32Array(NN);
const NB = [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1], NL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2].map((v) => v * D);
const hard = new Float32Array(NN);
for (let it = 0; it < CARVE.steps; it++) {
  if (it % 6 === 0) { for (const k of live) { const i = k % nx, x = X(i), y = Y((k - i) / nx); hard[k] = lerp(1, 0.3, rocky(x, y, steep[k]) * sm(0.45, 0.6, hardOf(bedAt(x, y, Z[k])))) * (0.25 + 1.6 * sm(0.3, 0.75, 0.6 * noise(x, y, 70, 51) + 0.4 * noise(x, y, 17, 52))); } ord.sort((a, b) => Z[a] - Z[b]); }
  else ord.sort((a, b) => Z[a] - Z[b]);
  for (const k of live) { let best = -1, s = 0; for (let e = 0; e < 8; e++) { const v = (Z[k] - Z[k + NB[e]]) / NL[e]; if (v > s) { s = v; best = e; } } rec[k] = best < 0 ? -1 : k + NB[best]; len[k] = best < 0 ? D : NL[best]; A[k] = D * D; }
  for (let o = ord.length - 1; o >= 0; o--) { const k = ord[o]; if (rec[k] >= 0) A[rec[k]] += A[k]; }
  for (let o = 0; o < ord.length; o++) { const k = ord[o], r = rec[k]; if (r < 0) continue; const f = CARVE.cut * hard[k] * M[k] * Math.pow(A[k], CARVE.area) / len[k] * 2; Z[k] = (Z[k] + f * Z[r]) / (1 + f); }
  const was = Float32Array.from(Z); for (const k of live) Z[k] += CARVE.creep * M[k] * (was[k + 1] + was[k - 1] + was[k + nx] + was[k - nx] - 4 * was[k]);
}
say('water has run');
// the hill keeps its broad shape: what was lost over some 40 m comes back, the gullies stay
const R = new Float32Array(NN); for (let k = 0; k < NN; k++) R[k] = Z[k] - HS[k];
{ const low = box(R, 11), w = box(M, 11); for (const k of live) { let v = R[k] - CARVE.bulk * low[k] / Math.max(0.35, w[k]) * M[k]; v = v > 0 ? CARVE.up * Math.tanh(v / CARVE.up) : CARVE.down * Math.tanh(v / CARVE.down); if (only[k]) v = Math.min(0, v); Z[k] = HS[k] + v * sm(0, 0.35, M[k]); } }
// how much water a spot sees (0..1), for the bushes and the colour
const wetness = new Float32Array(NN); for (const k of live) wetness[k] = sm(4.2, 7.4, Math.log(A[k])) * sm(0.05, 0.4, M[k]);
const wetS = box(wetness, 1);

// ---------------------------------------------------------------- 3: rock, metre by metre
const K = N.step, fx = (N.nx - 1) * K + 1, fy = (N.ny - 1) * K + 1, FN = fx * fy, out = new Float32Array(FN), rock = new Float32Array(FN), scree = new Float32Array(FN), gully = new Float32Array(FN);
const bil = (a, x, y) => { const u = x / D, v = y / D, i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(v)), p = u - i, q = v - j, k = j * nx + i; return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + nx] * (1 - p) + a[k + nx + 1] * p) * q; };
// (between the 2 m points: a smooth curve, not straight facets)
const cub = (a, x, y) => { const u = x / D, v = y / D, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j; if (!p && !q) return a[j * nx + i]; if (i < 1 || j < 1 || i > nx - 3 || j > ny - 3) return bil(a, x, y);
  const w = (t) => [-0.5 * t + t * t - 0.5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, 0.5 * t + 2 * t * t - 1.5 * t ** 3, -0.5 * t * t + 0.5 * t ** 3], wx = w(p), wy = w(q); let s = 0; for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) s += a[(j + b - 1) * nx + i + c - 1] * wx[c] * wy[b]; return s; };
let ledges = 0;
const far = new Uint8Array((N.nx - 1) * (N.ny - 1)), cx = N.nx - 1;        // cells more than 95 m from any road
for (let b = 0; b < N.ny - 1; b++) for (let a = 0; a < cx; a++) { const x = N.minX + (a + 0.5) * K, y = N.minY + (b + 0.5) * K; let m = Infinity; const ci = Math.floor(x / C), cj = Math.floor(y / C);
  for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) for (const k of hash.get((ci + u) * 100003 + cj + v) || []) m = Math.min(m, Math.hypot(P[k].x - x, P[k].y - y)); far[b * cx + a] = m > 95 ? 1 : 0; }
for (let j = K; j < fy - K; j++) for (let i = K; i < fx - K; i++) {
  const m = bil(M, i, j); if (m <= 0.004) continue; const small = far[Math.floor(j / K) * cx + Math.floor(i / K)] ? 0 : 1;
  const k = j * fx + i, x = N.minX + i, y = N.minY + j, c = Math.round(j / D) * nx + Math.round(i / D), base = G.height(x, y);
  let r = (cub(Z, i, j) - base) * sm(0, 0.12, m) * sm(4, 60, Math.min(i, j, fx - 1 - i, fy - 1 - j)); const z = base + r, sx = (bil(Z, i + 2, j) - bil(Z, i - 2, j)) / 4, sy = (bil(Z, i, j + 2) - bil(Z, i, j - 2)) / 4;
  const st = Math.hypot(sx, sy), here = rocky(x, y, st) * sm(0.25, 0.8, m);
  gully[k] = clamp(bil(wetS, i, j) * 1.3, 0, 1);
  if (here > 0.02) {
    // a hard bed stands out: its foot is a small cliff, its back a ledge; joints break it along its length
    const b = bedAt(x, y, z), f = b - Math.floor(b), h = sm(0.45, 0.6, hardOf(b)), joint = sm(0.38, 0.62, 0.6 * noise(x, y, 9, 84) + 0.4 * noise(x, y, 4.1, 85));
    const step = (f < 0.45 ? 0.38 * f / 0.45 : f < 0.72 ? 0.38 + 0.52 * sm(0.45, 0.72, f) : 0.9 + 0.1 * (f - 0.72) / 0.28) - f;     // (z -> where the ledge puts it, in beds)
    const k1 = here * h * (0.35 + 0.65 * joint) * CARVE.ledge * (1 - 0.6 * gully[k]);
    r += step * CARVE.bed * k1 * (only[c] ? 0.4 : 1);
    r += here * (0.55 * wave(x, y, 5.3, 86) * Math.abs(wave(x, y, 7.7, 87)) + 0.22 * small * wave(x, y, 2.3, 88)) * m;                  // blocks and hollows
    const face = Math.exp(-(((f - 0.585) / 0.16) ** 2)), cliff = k1 * face * 1.25;
    rock[k] = clamp(cliff + 0.75 * here * sm(0.75, 1.15, st) * (0.4 + 0.6 * h) + 0.35 * here * h * sm(0.72, 0.8, f) * noise(x, y, 3.3, 89), 0, 1);
    scree[k] = clamp(here * h * sm(0.02, 0.2, f) * (1 - sm(0.3, 0.46, f)) * 0.9 * (0.4 + 0.6 * noise(x, y, 6, 90)), 0, 1); if (cliff > 0.4) ledges++;
  } else r += m * 0.16 * small * wave(x, y, 3.1, 92) * sm(0.2, 0.6, st);                                                              // tussocks and trodden steps in the grass
  if (only[c]) r = Math.min(r, 0.0);
  out[k] = clamp(r, -20, 12);
}
say(`rock: ${ledges} m2 of small cliffs`);
// nothing at all where the mask is nothing: whole cells of the 4 m grid that the car's land needs stay as they were
for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { const k = j * fx + i; if (Math.abs(out[k]) < 0.006) { out[k] = 0; } }

// ---------------------------------------------------------------- as many points as the eye can use from the road, no more
// Each 4 m cell gets the coarsest mesh (4, 2 or 1 m) that stays within CARVE.see of the carved shape, by its distance from the
// road; the points between are then put exactly on that mesh, so what is drawn is still what everything stands on (hills.js).
const cells = cx * (N.ny - 1), level = new Uint8Array(cells); { const v = Float32Array.from(out), some = P.filter((q, k) => k % 6 === 0); let count = [0, 0, 0, 0, 0];
  for (let b = 0; b < N.ny - 1; b++) for (let a = 0; a < cx; a++) { const o = b * K * fx + a * K, at = (p, q) => v[o + q * fx + p]; let most = 0, e4 = 0, e2 = 0;
    for (let q = 0; q <= K; q++) for (let p = 0; p <= K; p++) { const h = at(p, q); most = Math.max(most, Math.abs(h));
      const tri = (p0, q0, s) => { const u = (p - p0) / s, w = (q - q0) / s, A = at(p0, q0), B = at(p0 + s, q0), C = at(p0, q0 + s), E = at(p0 + s, q0 + s); return u + w <= 1 ? A + u * (B - A) + w * (C - A) : E + (1 - u) * (C - E) + (1 - w) * (B - E); };
      e4 = Math.max(e4, Math.abs(h - tri(0, 0, K))); e2 = Math.max(e2, Math.abs(h - tri(Math.min(p & ~1, K - 2), Math.min(q & ~1, K - 2), 2))); }
    if (most < 0.006) { count[0]++; continue; }
    const x = N.minX + (a + 0.5) * K, y = N.minY + (b + 0.5) * K; let d = 1e9; for (const q of some) d = Math.min(d, (q.x - x) ** 2 + (q.y - y) ** 2); const tol = clamp(CARVE.see * Math.sqrt(d), 0.03, 0.8);
    count[level[b * cx + a] = e4 < tol ? 4 : e2 < tol ? 2 : 1]++; }
  const st = (a, b) => (a < 0 || b < 0 || a >= cx || b >= N.ny - 1 ? 0 : level[b * cx + a]) || K, X = (i, j) => out[j * fx + i];
  // the sides first: a side has the points of the finer of its two cells
  for (let b = 0; b < N.ny; b++) for (let a = 0; a < N.nx; a++) { const i = a * K, j = b * K;
    if (a < cx) { const s1 = Math.min(st(a, b), st(a, b - 1)); for (let p = 1; p < K; p++) if (p % s1) { const l = p - (p % s1), f = (p % s1) / s1; out[j * fx + i + p] = X(i + l, j) * (1 - f) + X(i + l + s1, j) * f; } }
    if (b < N.ny - 1) { const s1 = Math.min(st(a, b), st(a - 1, b)); for (let p = 1; p < K; p++) if (p % s1) { const l = p - (p % s1), f = (p % s1) / s1; out[(j + p) * fx + i] = X(i, j + l) * (1 - f) + X(i, j + l + s1) * f; } } }
  // then what lies inside: on two triangles, or on the fan round the middle where a neighbour is finer
  for (let b = 0; b < N.ny - 1; b++) for (let a = 0; a < cx; a++) { const s1 = level[b * cx + a]; if (!s1 || s1 === 1) continue; const i = a * K, j = b * K;
    if (s1 === 2) for (const [p, q, h] of [[1, 2, 1], [3, 2, 1], [2, 1, 0], [2, 3, 0]]) out[(j + q) * fx + i + p] = h ? (X(i + p - 1, j + q) + X(i + p + 1, j + q)) / 2 : (X(i + p, j + q - 1) + X(i + p, j + q + 1)) / 2;
    const finer = (p, q) => (q === 0 && st(a, b - 1) < s1) || (q + s1 === K && st(a, b + 1) < s1) || (p === 0 && st(a - 1, b) < s1) || (p + s1 === K && st(a + 1, b) < s1);
    for (let q = 0; q < K; q += s1) for (let p = 0; p < K; p += s1) { const I = i + p, J = j + q, m = s1 / 2, fan = finer(p, q); if (!fan) { const A = X(I, J), B = X(I + s1, J), C = X(I, J + s1), E = X(I + s1, J + s1);
        for (let w = 1; w < s1; w++) for (let u = 1; u < s1; u++) { const U = u / s1, W = w / s1; out[(J + w) * fx + I + u] = U + W <= 1 ? A + U * (B - A) + W * (C - A) : E + (1 - U) * (C - E) + (1 - W) * (B - E); } }
      else if (s1 === K) { const c0 = X(I + m, J + m); for (let w = 1; w < K; w++) for (let u = 1; u < K; u++) if (u !== m || w !== m) out[(J + w) * fx + I + u] = (c0 + X(I + (u === m ? m : u < m ? 0 : K), J + (w === m ? m : w < m ? 0 : K))) / 2; } } }
  say(`mesh: ${count[1]} cells at 1 m, ${count[2]} at 2 m, ${count[4]} at 4 m, ${count[0]} as they were: about ${Math.round((count[1] * 32 + count[2] * 8 + (count[4] + count[0]) * 2) / 1000)},000 triangles`); }

// ---------------------------------------------------------------- write it (rows from the north)
const raw = Buffer.alloc((fx * 4 + 1) * fy); let lo = 0, hi = 0;
{ const px = new Uint8Array(FN * 4);
  for (let k = 0; k < FN; k++) { const v = Math.round(out[k] * 100) + 32768, o = k * 4; lo = Math.min(lo, out[k]); hi = Math.max(hi, out[k]); const on = out[k] !== 0; px[o] = v >> 8; px[o + 1] = v & 255; px[o + 2] = on ? Math.round(rock[k] * 255) & 0xf8 : 0; if (k % fx % K === 0 && Math.floor(k / fx) % K === 0) px[o + 2] |= level[Math.min(N.ny - 2, Math.floor(k / fx / K)) * cx + Math.min(cx - 1, (k % fx) / K)] & 7; px[o + 3] = 255 - (on ? (Math.round(gully[k] * 15) << 4) | Math.round(scree[k] * 15) : 0); }
  const st = fx * 4; for (let y = 0; y < fy; y++) { const cur = px.subarray((fy - 1 - y) * st, (fy - y) * st), pre = y ? px.subarray((fy - y) * st, (fy - y + 1) * st) : new Uint8Array(st), o = y * (st + 1); raw[o] = 4;
    for (let i = 0; i < st; i++) { const a = i >= 4 ? cur[i - 4] : 0, b = pre[i], c = i >= 4 ? pre[i - 4] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); raw[o + 1 + i] = (cur[i] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; } } }
const table = new Int32Array(256).map((_, q) => { let c = q; for (let e = 0; e < 8; e++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; }), crc = (b) => { let c = -1; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, body) => { const l = Buffer.alloc(4); l.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(type), body]), c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([l, tb, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(fx, 0); head.writeUInt32BE(fy, 4); head[8] = 8; head[9] = 6;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync(dir + HILLS_FILE, png);
say(`${WORLD.files.land}${HILLS_FILE}: ${(png.length / 1e6).toFixed(2)} MB, from ${lo.toFixed(1)} to +${hi.toFixed(1)} m`);
