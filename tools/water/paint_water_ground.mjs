// The ground maps (terrain/splat_a.png, splat_b.png) round the water at the river crossing (waterway.js, Dec 21):
//   under the water    river pebbles (gravel), wet; the pond's deep middle silty (gravel and soil)
//   the shore          a band of wet pebbles where the water laps
//   the cliff          bare wet rock on the waterfall's face and every steep cut the water shaping made
//   the meadow         grass round the pond (no farm plots, no town ground)
// The maps as they came from Blender are in splat_a_base.png / splat_b_base.png (shape_land.mjs refreshes them when there is
// a new bake) and it always paints from those, so it can be run
// again after any change. Run after tools/edges/shape_land.mjs:   node tools/water/paint_water_ground.mjs
// Channels: A = grass, soil, rock, gravel; B = city, wet, cavity (0.5 = none), field (255 = no field). Rows of the PNG
// run from the north; readPNG gives them from the south, as the world grids are.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { makeTrack, FORD } from '../../track.js';
import { loadGroundNode } from '../../ground.js';
import { makeWaterway } from '../../waterway.js';
import { readPNG } from '../../pngread.js';
import { writePNG } from '../pngwrite.mjs';
import { WORLD } from '../../world.js';

const dir = new URL('../../' + WORLD.files.land, import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json')), S = meta.splat;
for (const f of S.files) { const b = f.replace('.png', '_base.png'); if (!fs.existsSync(dir + b)) fs.copyFileSync(dir + f, dir + b); }
const inflate = async (b) => new Uint8Array(zlib.inflateSync(b));
const A = await readPNG(fs.readFileSync(dir + S.files[0].replace('.png', '_base.png')), inflate);
const B = await readPNG(fs.readFileSync(dir + S.files[1].replace('.png', '_base.png')), inflate);

const track = makeTrack(), way = makeWaterway(track), G = await loadGroundNode(undefined, { hills: false });
const W = way.W, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let painted = 0;
for (let j = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++) {
  const x = S.minX + i * S.step, y = S.minY + j * S.step;
  const at = way.frame.locate(x, y, 6); if (!at || at.u < W.upper.from || at.u > W.outlet.u1 + 70) continue;
  const { u, d } = at, ad = Math.abs(d), g = G.sample(x, y), level = way.surface(u), above = g.h - level;
  const slope = Math.hypot(g.gx, g.gy);                       // rise per metre
  const inPond = u > W.pond.u0 - 10 && u < W.pond.u1 + 10 ? way.pondEdge(u, d) : 99;
  const water = Math.min(inPond, ad - way.channel(u).half);  // metres past the nearest water's edge (negative: in it)
  const meadow = way.meadow(x, y);
  // how much this pixel takes of each look (0 = leave the map as it was)
  const under = above < -0.05 && water < 2 ? 1 : 0;
  const shore = !under && water < 5 && above < 1.2 ? 1 - sm(0.3, 1.2, above) : 0;
  const cliff = sm(0.75, 1.3, slope) * (u < W.fall.u + 12 && u > W.upper.from + 10 ? 1 : 0.6) * (ad < 70 ? 1 : 0);
  const grass = meadow && !under ? 1 - shore : 0;
  if (!under && !shore && cliff < 0.05 && !grass) continue;
  const k = (j * S.nx + i) * 4;
  // target weights: grass, soil, rock, gravel | wet
  let t = [A.px[k], A.px[k + 1], A.px[k + 2], A.px[k + 3]].map((v) => v / 255), wet = B.px[k + 1] / 255;
  const mix = (to, w) => { t = t.map((v, c) => v + (to[c] - v) * w); };
  if (grass) { mix([1, 0.08, 0, 0], grass * 0.9); wet = Math.max(wet * 0.6, 0.12); }
  if (under) { const deep = inPond < 0 ? sm(1, 2.5, -above) : 0; mix([0, 0.45 * deep, 0.05, 1 - 0.4 * deep], 1); wet = 1; }
  if (shore) { mix([0.12, 0.05, 0.05, 0.9], shore); wet = Math.max(wet, 0.55 + 0.4 * shore); }
  if (cliff > 0.05) { mix([0, 0.12, 1, 0.08], cliff); const spray = Math.exp(-Math.hypot(u - (W.fall.u + 6), d) / 26); wet = Math.max(wet, 0.25 + 0.7 * spray); }
  const sum = t.reduce((a, b) => a + b, 0) || 1;
  for (let c = 0; c < 4; c++) A.px[k + c] = Math.round(255 * t[c] / sum);
  B.px[k + 1] = Math.round(255 * Math.min(1, wet));
  if (under || shore || grass) { B.px[k] = 0; B.px[k + 3] = 255; }      // no town ground, no farm plots in or by the water
  painted++;
}

// the banks at the ford (Dec 22): the road frays out into the river's gravel (track.js FORD), so the ground beside it is
// gravel and earth there, not lawn, out to a wandering line near the wall
if (track.river) {
  const P = track.points, n = P.length, R = P[track.river.i], hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let j = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++) {
    const x = S.minX + i * S.step, y = S.minY + j * S.step; if (Math.hypot(x - R.x, y - R.y) > 80) continue;
    let bd = Infinity, rel = 0; for (let r = -75; r <= 75; r++) { const q = P[(track.river.i + r + n) % n], d2 = (q.x - x) ** 2 + (q.y - y) ** 2; if (d2 < bd) { bd = d2; rel = r; } }
    const q = P[(track.river.i + rel + n) % n], ad = Math.sqrt(bd), hw = q.width / 2, h = 0.5 * hash(i, j) + 0.5 * hash(i >> 1, j >> 1), k = (j * S.nx + i) * 4;
    const w = (1 - sm(hw + 2 + 3 * h, hw + 4.5 + 3 * h, ad)) * (1 - sm(FORD.half + FORD.fray - 2 + 10 * h, FORD.half + FORD.fray + 12 + 10 * h, Math.abs(rel))) * (A.px[k + 3] > 200 ? 0 : 1);
    if (w < 0.02) continue;
    const to = [0.04, 0.16 + 0.2 * h, 0.05, 0.75 - 0.2 * h]; for (let c = 0; c < 4; c++) A.px[k + c] = Math.round(A.px[k + c] + (255 * to[c] - A.px[k + c]) * w);
    B.px[k + 1] = Math.max(B.px[k + 1], Math.round(255 * 0.35 * w * (1 - sm(20, 45, Math.abs(rel))))); painted++;
  }
}

writePNG(dir + S.files[0], A); writePNG(dir + S.files[1], B);
console.log(`painted ${painted} ground-map pixels (2 m) round the water; the maps as they came are kept in *_base.png`);
