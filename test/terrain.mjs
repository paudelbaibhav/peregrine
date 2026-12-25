// The Blender terrain must never move the road: wherever the road owns the ground (on it, its verges and 7 m past
// its walls), the baked heights must equal the game's own ground to the centimetre, and the land must stay under
// the road surface all the way along. Skips if there is no bake (terrain/terrain.json).
import { FORD_OPEN } from '../road.js';
import fs from 'node:fs';
import { makeTrack } from '../track.js';
import { makeTerrain, BASE } from '../trackmesh.js';
import { makeWaterway } from '../waterway.js';

const dir = new URL('../terrain/', import.meta.url).pathname;
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); ok ? pass++ : fail++; };
if (!fs.existsSync(dir + 'terrain.json')) { console.log('no baked terrain: skipped'); process.exit(0); }
const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json'));
const f32 = (f) => new Float32Array(fs.readFileSync(dir + f).buffer.slice(0));
const track = makeTrack(), T = makeTerrain(track);
// (step 4 of the whole-map plan: tools/edges/shape_land.mjs raises the land behind terrace walls and rock faces; the
//  Blender bake as it came is kept as near.base, and that is what must match the game's road-owned ground)
const N = meta.near, H = f32(N.base || N.file), shaped = f32(N.file);
let worst = 0, cells = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step, f = T.fieldsAt(x, y);
  if (Number.isNaN(f.road) || f.wR > 1e-6) continue;
  worst = Math.max(worst, Math.abs(T.combine(f, 0) - BASE - H[j * N.nx + i])); cells++;
}
check('road-owned ground matches the game', worst < 0.01 && cells > 1000, `${cells} cells, worst ${(worst * 100).toFixed(2)} cm`);
// the land never rises through the road: sample the baked field along the centreline and at the road edges
const hb = (x, y) => {
  const fx = (x - N.minX) / N.step, fy = (y - N.minY) / N.step, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * N.nx + i;
  return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + N.nx] * (1 - u) * v + H[k + N.nx + 1] * u * v;
};
let over = 0;
for (const q of track.points) for (const d of [-q.width / 2, 0, q.width / 2]) {
  const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
  over = Math.max(over, hb(x, y) - (q.h - d * Math.tan(q.bank) - BASE));
}
check('land stays under the road surface', over < 0.02, `highest ${(over * 100).toFixed(1)} cm above the road`);
// shaping only ever raises land behind a boundary: never on the road, its verge or the open ground in front of it.
// The water at the crossing (waterway.js) shapes its own land too, raising and cutting it down, but only far from any
// road: every point it changes is at least 22 m past the nearest road's boundary line.
const way = makeWaterway(track);
const inWater = (x, y) => { const a = way.frame.locate(x, y, 6); return a && a.u > way.W.upper.from - 25 && a.u < way.W.outlet.u1 + 70 && Math.abs(a.d) < 170; };
{
  let near = 0, moved = 0;
  for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
    const k = j * N.nx + i, x = N.minX + i * N.step, y = N.minY + j * N.step;
    if (!inWater(x, y)) continue;
    const off = way.offRoad(x, y), a = way.frame.locate(x, y, 6);
    // (Dec 21: the plunge pool, now 40 m off the road, may come to keepPool[0] m of a boundary)
    const pool = a && way.W.keepPool && a.u > way.W.fall.u - 2 && a.u < -18, lim = pool ? way.W.keepPool[0] : 22;
    if (off < lim) { if (way.shapeLand(x, y, H[k] + BASE) !== H[k] + BASE) near++; continue; }
    if (off < 22) continue;
    if (Math.abs(shaped[k] - H[k]) > 0.05) moved++;
  }
  check('the water\'s own shaping stays at least 22 m off every road (the plunge pool 11 m)', near === 0 && moved > 1000, `${moved} land points shaped for the water, ${near} within 22 m of a road's boundary`);
}
{
  let bad = 0, up = 0;
  for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
    const k = j * N.nx + i; if (shaped[k] === H[k]) continue;
    if (inWater(N.minX + i * N.step, N.minY + j * N.step) && way.offRoad(N.minX + i * N.step, N.minY + j * N.step) >= 22) continue;   // the water's (above)
    // (Dec 21, his call: the ford under the drive line at the river crossing, road.js FORD_OPEN: shaped on purpose)
    { const xx = N.minX + i * N.step, yy = N.minY + j * N.step, R = track.points[track.river.i];
      if (Math.hypot(xx - R.x, yy - R.y) < FORD_OPEN.half + FORD_OPEN.fray + 18) continue; }   // (Dec 22: and the banks, where the road frays out onto the gravel)
    const ditch = shaped[k] < H[k] - 1e-6;   // the ditches outside the city gate (edges.js DITCH): cut, but only behind the fence
    up++;
    const x = N.minX + i * N.step, y = N.minY + j * N.step;
    if (track.net && track.net.roadGap(x, y) < 24) continue;      // (another road's own cut or bank, tools/world/make_land.py)
    let worst = Infinity;
    for (let m = 0; m < track.points.length; m += 2) { const q = track.points[m];
      const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), al = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading);
      if (Math.abs(al) > 2 || Math.abs(d) > 60) continue;
      worst = Math.min(worst, Math.abs(d) - (d >= 0 ? q.wallL : q.wallR)); }
    if (worst < (ditch ? 0.3 : 0)) { bad++; if (process.env.WHERE) console.log('out of place', track.net && track.net.roadGap(x, y).toFixed(0), x.toFixed(0), y.toFixed(0), (shaped[k] - H[k]).toFixed(2), worst.toFixed(2)); }   // (cut: the ditches and, Dec 21, the mountain road's valley drops)
  }
  check('shaped land only raised (or cut for the ditches), and only behind a boundary', bad === 0, `${up} points raised, ${bad} out of place`);
}
const sum = meta.splat;
check('ground maps cover the whole terrain', sum.minX <= meta.bounds.minX + 1e-6 && sum.minX + (sum.nx - 1) * sum.step >= meta.bounds.maxX - sum.step);
console.log(`\nterrain: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
