// Step 1 of the river's baked current: the river as a flat grid (its bed, its stones, seen from above) and how the water
// runs through it (swe.mjs). Step 2, bake_river.py, adds the waves and writes water/river.bin.
//   node tools/water/river_grid.mjs FOLDER        then: python3 tools/water/bake_river.py FOLDER
// Run both again whenever the land, the water's levels (waterway.js) or the stones in the river (edgekit.js) change;
// test/riverflow.mjs fails when the baked current no longer belongs to the river.
import fs from 'node:fs';
import { makeTrack } from '../../track.js';
import { wayOf } from '../../water.js';
import { loadGroundNode } from '../../ground.js';
import { placeKit } from '../../edgekit.js';
import { waterRocks } from '../../waterway.js';
import { makeSWE } from './swe.mjs';
import { RIVER_GRID, riverGrid, riverMark } from '../../riverflow.js';

const out = process.argv[2] || '/tmp/river'; fs.mkdirSync(out, { recursive: true });
const ROOT = new URL('../../', import.meta.url).pathname;
const track = makeTrack(), way = wayOf(track), ground = await loadGroundNode(), F = way.frame;
const G = riverGrid(way), { nx, ny, step } = RIVER_GRID, N = nx * ny;
const surf = new Float32Array(N), depth = new Float32Array(N), rock = new Float32Array(N).fill(-99), slim = new Float32Array(N).fill(-99), uu = new Float32Array(N), dd = new Float32Array(N), tx = new Float32Array(N), ty = new Float32Array(N);
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const k = j * nx + i, [x, y] = G.toWorld((i + 0.5) * step, (j + 0.5) * step), at = F.locate(x, y), a = F.at(at.u);
  uu[k] = at.u; dd[k] = at.d; surf[k] = way.surface(Math.max(at.u, way.W.fall.u + 0.01)); depth[k] = surf[k] - ground.height(x, y);
  tx[k] = a.tx * G.ex[0] + a.ty * G.ex[1]; ty[k] = a.tx * G.ey[0] + a.ty * G.ey[1];      // downstream, in the grid's own frame
}
// the stones' real shapes, seen from above: how high each stands over (or under) the river's surface
function mesh(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), bo = 20 + jl + 8, T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type], C = T[a.componentType], st = v.byteStride || n * C.BYTES_PER_ELEMENT, o = bo + (v.byteOffset || 0) + (a.byteOffset || 0), r = new C(a.count * n);
    for (let k = 0; k < a.count; k++) { const s = b.subarray(o + k * st, o + k * st + n * C.BYTES_PER_ELEMENT); r.set(new C(s.buffer.slice(s.byteOffset, s.byteOffset + s.length)), k * n); } return r; };
  const node = j.nodes.find((n) => n.name.endsWith('near')), p = j.meshes[node.mesh].primitives[0];
  return { P: acc(p.attributes.POSITION), I: acc(p.indices) };
}
const rocks = JSON.parse(fs.readFileSync(ROOT + 'edges/rocks/rocks.json')).rocks, models = {};
const height = (x, y) => ground.height(x, y);
track.ground = ground;
const pieces = [...placeKit(track, rocks, height, way.waterOver), ...waterRocks(track, rocks, height, way)];
let used = 0;
for (const p of pieces) {
  if (rocks[p.model].kind !== 'boulder') continue;
  const [gx, gy] = G.toGrid(p.x, p.y); if (gx < -4 || gy < -4 || gx > nx * step + 4 || gy > ny * step + 4) continue;
  used++;
  const m = (models[p.model] ||= mesh(`${ROOT}edges/rocks/${p.model}.glb`)), c = Math.cos(p.yaw), s = Math.sin(p.yaw), V = [];
  for (let k = 0; k < m.P.length; k += 3) {              // as edgekitmat.js: scale (sx, sz, sy), turned by yaw about the vertical (three.js y up, z = -north)
    const X = m.P[k] * p.sx, Y = m.P[k + 1] * p.sz, Z = m.P[k + 2] * p.sy, x = p.x + c * X + s * Z, z = -p.y - s * X + c * Z, [a, b] = G.toGrid(x, -z);
    V.push([a / step - 0.5, b / step - 0.5, p.z + Y]);
  }
  for (let k = 0; k < m.I.length; k += 3) {
    const A = V[m.I[k]], B = V[m.I[k + 1]], C = V[m.I[k + 2]], ar = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(ar) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); j <= Math.min(ny - 1, Math.floor(Math.max(A[1], B[1], C[1]))); j++)
      for (let i = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))); i <= Math.min(nx - 1, Math.floor(Math.max(A[0], B[0], C[0]))); i++) {
        const w1 = ((i - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (j - A[1])) / ar, w2 = ((B[0] - A[0]) * (j - A[1]) - (i - A[0]) * (B[1] - A[1])) / ar; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const q = j * nx + i, h = A[2] + w1 * (B[2] - A[2]) + w2 * (C[2] - A[2]) - surf[q]; if (h > rock[q]) rock[q] = h; if (!p.river && h > slim[q]) slim[q] = h; if (p.river && h - 0.45 > slim[q]) slim[q] = h - 0.45; } }
}
const put = (n, a) => fs.writeFileSync(`${out}/${n}.f32`, Buffer.from(Float32Array.from(a).buffer));

// ---- the bed the current runs on: the game's own land and stones, its depth evened out (the drawn river is centimetres
// deep on the ford and metres deep in the trenches beside it, which no real river that fast would be)
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, g = (x) => Math.exp(-x * x);
const solid = new Uint8Array(N); for (let k = 0; k < N; k++) solid[k] = depth[k] <= 0 || slim[k] > -0.03 ? 1 : 0;
// (slim: the two lines of stones beside the road stand shoulder to shoulder; only their upper parts stop the water, so the
// river runs through the gaps between them and across the road, as it does to the eye, not round the lines' ends)
{ // the river itself only: no puddle cut off from it
  const seen = new Uint8Array(N), q = [G.toGrid(F.at(-25).x, F.at(-25).y)].map(([X, Y]) => Math.floor(Y / step) * nx + Math.floor(X / step)); seen[q[0]] = 1;
  while (q.length) { const k = q.pop(), i = k % nx; for (const e of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (e >= 0 && e < N && !seen[e] && !solid[e]) { seen[e] = 1; q.push(e); } }
  for (let k = 0; k < N; k++) if (!seen[k]) solid[k] = 1;
}
const toShore = new Float32Array(N).fill(99);          // metres to the nearest dry spot (two sweeps)
{ const D2 = Math.SQRT2 * step; for (let k = 0; k < N; k++) if (solid[k]) toShore[k] = 0;
  const upd = (k, e, d) => { if (e >= 0 && e < N && toShore[e] + d < toShore[k]) toShore[k] = toShore[e] + d; };
  for (let k = 0; k < N; k++) { upd(k, k - 1, step); upd(k, k - nx, step); upd(k, k - nx - 1, D2); upd(k, k - nx + 1, D2); }
  for (let k = N - 1; k >= 0; k--) { upd(k, k + 1, step); upd(k, k + nx, step); upd(k, k + nx + 1, D2); upd(k, k + nx - 1, D2); } }
const blur = (a, r) => { const t = new Float32Array(N); for (let p = 0; p < 3; p++) for (const [st, len, count] of [[1, nx, ny], [nx, ny, nx]]) { for (let c = 0; c < count; c++) { const o = st === 1 ? c * nx : c; for (let i = 0; i < len; i++) { let s = 0, w = 0; for (let e = Math.max(0, i - r); e <= Math.min(len - 1, i + r); e++) { s += a[o + e * st]; w++; } t[o + i * st] = s / w; } } a.set(t); } return a; };
const D = blur(depth.map((d) => Math.max(0, Math.min(2, d))), 3), land = new Float32Array(N), last = new Uint8Array(N); let landed = 0;
for (let k = 0; k < N; k++) {
  const u = uu[k];
  D[k] = Math.min(D[k], 0.85 - 0.35 * g(u / 7) + 0.9 * sm(56, 74, u)) * (1 - 0.7 * sm(11, 19, Math.abs(dd[k])) * (1 - sm(12, 24, Math.abs(u))));   // the ford: the shallowest and quickest part
  D[k] = Math.max(D[k], 0.1 + 0.12 * sm(0, 1.5, toShore[k]));
  if (slim[k] > -1 && !solid[k]) D[k] = Math.min(D[k], Math.max(0.15, -slim[k]));               // over a drowned stone
  land[k] = solid[k] || Math.abs(dd[k]) > way.W.fall.width / 2 ? 0 : g((u - (way.W.fall.u + 4.8)) / 1.4); landed += land[k] * step * step;
  last[k] = u > RIVER_GRID.u1 - 5 && !solid[k] ? 1 : 0;
}
const Q = 30; for (let k = 0; k < N; k++) land[k] *= Q / landed;                              // m^3/s, where the falls come down
// first on every second cell until it has settled, then on the full grid from there
const t0 = performance.now(), cx = nx / 2, cy = ny / 2, cN = cx * cy, half = (a, max = false) => Float32Array.from({ length: cN }, (_, k) => { const o = 2 * (k % cx) + 2 * Math.floor(k / cx) * nx, q = [a[o], a[o + 1], a[o + nx], a[o + nx + 1]]; return max ? Math.max(...q) : (q[0] + q[1] + q[2] + q[3]) / 4; });
const cSolid = Uint8Array.from(half(solid), (v) => (v > 0.4 ? 1 : 0)), coarse = makeSWE({ nx: cx, ny: cy, dx: step * 2, S: half(surf), D: half(D, true), solid: cSolid, tx: half(tx), ty: half(ty), src: half(land), out: Uint8Array.from(half(last), (v) => (v > 0 ? 1 : 0)) });
coarse.run(+(process.env.SETTLE || 60));
const sim = makeSWE({ nx, ny, dx: step, S: surf, D, solid, tx, ty, src: land, out: last });
for (let k = 0; k < N; k++) { const c = ((k % nx) >> 1) + (Math.floor(k / nx) >> 1) * cx; if (!solid[k] && !cSolid[c] && coarse.h[c] > 0.03) { sim.h[k] = coarse.h[c]; sim.hu[k] = coarse.hu[c]; sim.hv[k] = coarse.hv[c]; } }
const m = sim.run(+(process.env.T || 12), +(process.env.FROM || 5)), stir = new Float32Array(N); let top = 0;
for (let k = 0; k < N; k++) { stir[k] = Math.sqrt(Math.max(0, m.q[k] - m.u[k] ** 2 - m.v[k] ** 2)); top = Math.max(top, Math.hypot(m.u[k], m.v[k])); }
for (const [n, a] of Object.entries({ surf, depth, rock, u: uu, d: dd, tx, ty, D, solid, shore: toShore, land, h: m.h, vx: m.u, vy: m.v, stir })) put(n, a);
fs.writeFileSync(`${out}/grid.json`, JSON.stringify({ nx, ny, step, ex: G.ex, ey: G.ey, o: G.o, fallU: way.W.fall.u, fallWidth: way.W.fall.width, pondU: way.W.pond.u0, mark: riverMark(way, height, pieces) }));
console.log(`river grid ${nx} x ${ny}, ${used} stones in it; the current: ${m.steps} steps in ${((performance.now() - t0) / 1000).toFixed(0)} s, fastest ${top.toFixed(1)} m/s`);
