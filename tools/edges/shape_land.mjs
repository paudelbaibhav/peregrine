// Step 4 of the whole-map plan: shapes the land behind the boundaries so every wall holds something.
//   terrace walls  -> the field behind each terrace wall is raised to the wall's top, flat for 25 m, then back to the land
//   rock faces and retaining walls -> the land right behind the face rises to meet its top (no face standing alone)
// Only ever raises the land, and only behind a boundary (never on the road, its verge or the open ground in front).
// Keeps the Blender bake as it came in terrain/height_near_base.f32 (the boundary plan is worked out from that) and
// writes the shaped land to terrain/height_near.f32, which the game draws and the car drives on.
// Run after any terrain bake and after tools/edges/make_edge_plan.mjs:   node tools/edges/shape_land.mjs
import fs from 'node:fs';
import { makeTrack } from '../../track.js';
import { BASE } from '../../trackmesh.js';
import { makeGround } from '../../ground.js';
import { makeWaterway } from '../../waterway.js';

const dir = new URL('../../terrain/', import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json'));
const N = meta.near;
if (!N.base) { fs.copyFileSync(dir + N.file, dir + 'height_near_base.f32'); N.base = 'height_near_base.f32'; }
const f32 = (f) => new Float32Array(fs.readFileSync(dir + f).buffer.slice(0));
const base = f32(N.base), far = f32(meta.far.file), out = base.slice();
const G = makeGround(meta, base, far);
// start: the land is raised only from one grid cell's diagonal (5.7 m) behind the line, so no land triangle that leans
// up toward a raised point ever reaches in front of the boundary; the shape's own top (road.js: 6 m of field behind a
// terrace wall, 6 m of cliff top behind a rock face) covers the climb in between
export const SHAPE = { start: 5.7, terraceFlat: 25, terraceFade: 15, faceBack: 9, faceFade: 4 };

const track = makeTrack(), P = track.points, n = P.length;
const H = 30, hash = new Map();
P.forEach((p, k) => { const key = Math.floor(p.x / H) + ',' + Math.floor(p.y / H); (hash.get(key) || hash.set(key, []).get(key)).push(k); });
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let raised = 0, most = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step;
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; best = k; }
  }
  if (best < 0) continue;
  const q = P[best]; if (q.section === 'city') continue;
  const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), side = d >= 0 ? 1 : -1;
  // (a point beside the road, not past either end of its nearest stretch)
  const along = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading); if (Math.abs(along) > 2) continue;
  const kind = side > 0 ? q.edgeL : q.edgeR, off = side > 0 ? q.wallL : q.wallR, h = side > 0 ? q.wallHL : q.wallHR, t = Math.abs(d) - off;
  let w = 0;
  if (kind === 'terrace' && t > SHAPE.start) w = 1 - smooth(SHAPE.terraceFlat, SHAPE.terraceFlat + SHAPE.terraceFade, t);
  else if ((kind === 'rock' || kind === 'retain') && t > SHAPE.start) w = 1 - smooth(SHAPE.faceBack, SHAPE.faceBack + SHAPE.faceFade, t);
  if (w <= 0) continue;
  const fx = q.x - Math.sin(q.heading) * side * off, fy = q.y + Math.cos(q.heading) * side * off;
  const top = G.height(fx, fy) + h - BASE, k = j * N.nx + i, was = base[k];
  const now = Math.max(was, was + (top - was) * w);
  if (now > was + 1e-3) { raised++; most = Math.max(most, now - was); }
  out[k] = now;
}
// the water at the river crossing (waterway.js, Dec 21): the upper river's rock shelf and the waterfall's cliff, the plunge
// pool, the channel down to the pond, the pond and the open meadow round it. This one also cuts land down (the pool, the
// pond and the meadow), always more than 20 m from any road edge.
const way = makeWaterway(track);
let wUp = 0, wDown = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step, k = j * N.nx + i;
  const now = way.shapeLand(x, y, out[k] + BASE) - BASE;
  if (now > out[k] + 1e-3) wUp++; else if (now < out[k] - 1e-3) wDown++;
  out[k] = now;
}
fs.writeFileSync(dir + N.file, Buffer.from(out.buffer));
fs.writeFileSync(dir + 'terrain.json', JSON.stringify(meta, null, 1));
console.log(`raised ${raised} land points (4 m grid), most ${most.toFixed(2)} m; water: ${wUp} raised, ${wDown} cut down; base kept in ${N.base}`);
