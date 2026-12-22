// Step 4 of the whole-map plan: shapes the land behind the boundaries so every wall holds something.
//   terrace walls  -> the field behind each terrace wall is raised to the wall's top, flat for 25 m, then back to the land
//   rock faces and retaining walls -> the land right behind the face rises to meet its top (no face standing alone)
// Only ever raises the land, and only behind a boundary (never on the road, its verge or the open ground in front).
// Keeps the Blender bake as it came in terrain/height_near_base.f32 (the boundary plan is worked out from that) and
// writes the shaped land to terrain/height_near.f32, which the game draws and the car drives on.
// Run after any terrain bake and after tools/edges/make_edge_plan.mjs:   node tools/edges/shape_land.mjs
import fs from 'node:fs';
import { WORLD } from '../../world.js';
import { makeTrack, verge } from '../../track.js';
import { FORD_OPEN } from '../../road.js';
import { BASE } from '../../trackmesh.js';
import { makeGround } from '../../ground.js';
import { makeWaterway, WATERWAY } from '../../waterway.js';
import { ditchDepth, MOUNTAIN } from '../../edges.js';

const dir = new URL('../../' + WORLD.files.land, import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json'));
const N = meta.near;
// a terrain.json with no `base` is a new bake from Blender: keep it as it came, heights and ground maps together (Dec 22:
// the maps kept from the old bake used to stay, and paint_water_ground.mjs then painted them over the new one)
if (!N.base) {
  fs.copyFileSync(dir + N.file, dir + 'height_near_base.f32'); N.base = 'height_near_base.f32';
  for (const f of meta.splat.files) fs.copyFileSync(dir + f, dir + f.replace('.png', '_base.png'));
  console.log('a new bake: its heights and ground maps are kept in *_base');
}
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
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// (Dec 22) how far off square to the road's nearest point a spot may lie and still be beside it: round the outside of a bend the
// points fan out, and a fixed 2 m left out every other spot far out: a field of 20 m spikes above the switchbacks
// (Dec 22) and how far the nearest road is looked for, in cells of H m: two cells ended the raised hillsides and the valley drops at the
// cells' own sides, in square cliffs up to 40 m high
const REACH = 5;
const beside = (d) => 2 + 0.12 * Math.max(0, Math.abs(d) - 14);
let raised = 0, most = 0;
// Dec 21 (his "random triangle" mounds): a raised field or cliff top used to stop dead where its wall's run ended, so
// on the 4 m land grid it fell in one cell: a hard wedge beside the road, flat-topped, with straight sharp edges. Now
//  - past each end of a run the raise carries on and dies away over RUN_TAPER m (never in front of the local boundary),
//  - the raised top rolls with a slow noise and its back edge wanders, so it reads as a hillside, not a plinth,
//  - and the raise is softened by a blur everywhere except the band right behind the wall (which must meet its top).
const RUN_TAPER = 38, RAISE = new Set(['terrace', 'rock', 'retain']);
const vhash = (a, b) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const vnoise = (x, y, sz) => { const fx = x / sz, fy = y / sz, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (vhash(i, j) * (1 - su) + vhash(i + 1, j) * su) * (1 - sv) + (vhash(i, j + 1) * (1 - su) + vhash(i + 1, j + 1) * su) * sv; };
const fbm = (x, y) => 0.55 * vnoise(x, y, 37) + 0.3 * vnoise(x + 91, y - 17, 15) + 0.15 * vnoise(x - 41, y + 77, 7);
// for each side and point: the nearest point of a raising run within RUN_TAPER (itself when it is in one), and how far
const nearRaise = { 1: new Int32Array(n).fill(-1), [-1]: new Int32Array(n).fill(-1) }, raiseDist = { 1: new Float32Array(n), [-1]: new Float32Array(n) };
for (const side of [1, -1]) for (let i = 0; i < n; i++) {
  const own = side > 0 ? P[i].edgeL : P[i].edgeR;
  if (RAISE.has(own)) { nearRaise[side][i] = i; continue; }
  for (let dd = 1; dd <= RUN_TAPER; dd++) {
    let hit = -1;
    for (const j of [(i + dd) % n, (i - dd + n) % n]) if (RAISE.has(side > 0 ? P[j].edgeL : P[j].edgeR)) { hit = j; break; }
    if (hit >= 0) { nearRaise[side][i] = hit; raiseDist[side][i] = dd; break; }
  }
}
const keep = new Uint8Array(base.length);   // the band right behind a wall, kept exact through the blur
// metres from (x, y) to the boundary of any part of the road more than 50 m round the lap from point `best` (the
// switchbacks: a mountain's wall or drop shaped for one leg must never reach the next leg)
const L = track.length;
function otherRoad(x, y, best) {
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let m = Infinity;
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const ds = Math.abs(P[k].s - P[best].s); if (Math.min(ds, L - ds) < 50) continue;
    m = Math.min(m, Math.hypot(P[k].x - x, P[k].y - y) - Math.max(P[k].wallL ?? P[k].wall, P[k].wallR ?? P[k].wall));
  }
  return m;
}
const onMountain = (q) => q.section === 'mountain' && q.s >= MOUNTAIN.from && q.s < MOUNTAIN.to;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step;
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; best = k; }
  }
  if (best < 0) continue;
  const q = P[best]; if (q.section === 'city') continue;
  const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), side = d >= 0 ? 1 : -1;
  // (a point beside the road, not past either end of its nearest stretch)
  const along = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading); if (Math.abs(along) > beside(d)) continue;
  const src = nearRaise[side][best]; if (src < 0) continue;
  const r = P[src], kind = side > 0 ? r.edgeL : r.edgeR, off = side > 0 ? r.wallL : r.wallR, h = side > 0 ? r.wallHL : r.wallHR;
  const localOff = side > 0 ? q.wallL : q.wallR, t = Math.abs(d) - off, tLocal = Math.abs(d) - localOff;
  if (tLocal < (src === best ? 0 : 3)) continue;            // never in front of this spot's own boundary
  const wobble = fbm(x, y);
  let w = 0;
  if (kind === 'terrace' && t > SHAPE.start) w = 1 - smooth(SHAPE.terraceFlat + 10 * (wobble - 0.5), SHAPE.terraceFlat + SHAPE.terraceFade + 14 * wobble, t);
  else if ((kind === 'rock' || kind === 'retain') && t > SHAPE.start) w = 1 - smooth(SHAPE.faceBack + 6 * (wobble - 0.5), SHAPE.faceBack + SHAPE.faceFade + 10 * wobble, t);
  // Dec 21, the mountain road: behind its rock walls the mountain goes on climbing (no ridge standing alone), steep,
  // with buttresses and gullies along it, until the hill's own slope takes over
  const flank = kind === 'rock' && onMountain(r);
  if (flank && t > SHAPE.start) w = 1 - smooth(26 + 22 * wobble, 62 + 26 * wobble, t);
  if (src !== best) w *= 1 - smooth(0, RUN_TAPER, raiseDist[side][best]) ;   // dies away past the run's end
  if (flank) w *= smooth(8, 22, otherRoad(x, y, best));
  if (w <= 0) continue;
  const fx = r.x - Math.sin(r.heading) * side * off, fy = r.y + Math.cos(r.heading) * side * off;
  // the top rolls: up to 1.2 m either way away from the wall, none right behind it
  const roll = (wobble - 0.5) * 2.4 * smooth(SHAPE.start + 2, SHAPE.start + 12, t);
  const gully = flank ? (fbm(x * 0.6 + 300, y * 0.6) - 0.5) * 9 * smooth(SHAPE.start, SHAPE.start + 10, t) : 0;
  const tc = Math.max(0, t - SHAPE.start - 2), climb = flank ? (0.7 + 0.45 * wobble) * Math.min(tc, 16) + 0.3 * Math.max(0, tc - 16) : 0;
  const top = G.height(fx, fy) + h - BASE + roll + gully + climb, k = j * N.nx + i, was = base[k];
  const now = Math.min(Math.max(was, was + (top - was) * w), was + 38);   // (never more than 38 m over the land as it was)
  if (src === best && t < SHAPE.start + 4) keep[k] = 1;
  if (now > was + 1e-3) { raised++; most = Math.max(most, now - was); }
  out[k] = now;
}
// soften the raise: three passes of a 3x3 blur of how much each point was raised (only ever raised: blurred amounts
// stay >= 0, and a point that was never raised stays unraised, so nothing moves in front of a boundary)
{
  let dlt = new Float32Array(base.length); for (let k = 0; k < base.length; k++) dlt[k] = out[k] - base[k];
  for (let pass = 0; pass < 3; pass++) {
    const nx = new Float32Array(dlt.length);
    for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
      const k = j * N.nx + i; if (dlt[k] <= 0 || keep[k]) { nx[k] = dlt[k]; continue; }
      let sum = 0, wsum = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N.nx || jj >= N.ny) continue;
        const ww = (a === 0 ? 2 : 1) * (b === 0 ? 2 : 1); sum += dlt[jj * N.nx + ii] * ww; wsum += ww; }
      nx[k] = sum / wsum;
    }
    dlt = nx;
  }
  for (let k = 0; k < base.length; k++) out[k] = base[k] + Math.max(0, dlt[k]);
}
// the ditches (khalto) behind the fences outside the city gate (edges.js SETPIECES, Dec 21): cut down behind the fence
let ditched = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step;
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; best = k; }
  }
  if (best < 0) continue;
  const q = P[best]; if (q.section === 'city') continue;
  const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), side = d >= 0 ? 1 : -1;
  const along = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading); if (Math.abs(along) > beside(d)) continue;
  const t = Math.abs(d) - (side > 0 ? q.wallL : q.wallR);
  // (never under the drawn shoulder: the road edge slopes onto the land at the verge's edge, so the ditch starts past it)
  const cut = ditchDepth(q.s, t, fbm(x * 1.7, y * 1.7)) * smooth(verge(q) + 2.2, verge(q) + 5, Math.abs(d));
  if (cut <= 0.01) continue;
  out[j * N.nx + i] -= cut; ditched++;
}
// Dec 21, the mountain road's valley side: behind its rails and parapets the land falls away steeply (no gentle
// slope out to a far boundary): down at about 40 degrees from 2 m behind the barrier, easing out 50-90 m down the hill
const POND = track.river ? makeWaterway(track).frame.at((WATERWAY.pond.u0 + WATERWAY.pond.u1) / 2) : { x: 1e9, y: 1e9 };
let dropped = 0;
// (Dec 22) past the ends of a rail or parapet the drop dies away along the slope, the further down the longer: it used to stop
// dead there, which left fins of land 20 to 40 m high standing square to the road
const isDrop = (k) => k === 'rail' || k === 'parapet', FALL = 110;
const nearDrop = { 1: new Int32Array(n).fill(-1), [-1]: new Int32Array(n).fill(-1) }, dropDist = { 1: new Float32Array(n), [-1]: new Float32Array(n) };
for (const side of [1, -1]) for (let i = 0; i < n; i++) for (let dd = 0; dd <= FALL; dd++) {
  const hit = [(i + dd) % n, (i - dd + n) % n].find((j) => onMountain(P[j]) && isDrop(side > 0 ? P[j].edgeL : P[j].edgeR)); if (hit !== undefined) { nearDrop[side][i] = hit; dropDist[side][i] = dd; break; }
}
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step;
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; best = k; }
  }
  if (best < 0) continue;
  const q = P[best];
  const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), side = d >= 0 ? 1 : -1;
  const along = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading); if (Math.abs(along) > beside(d)) continue;
  const kind = side > 0 ? q.edgeL : q.edgeR, own = onMountain(q) && isDrop(kind), past = dropDist[side][best]; if (nearDrop[side][best] < 0 || q.section === 'city') continue;
  // (measured from the deepest boundary within 10 m along: where a rail meets open ground the cut never eats into it)
  let wMax = 0; for (let o = -10; o <= 10; o++) { const p = P[(best + o + n) % n]; wMax = Math.max(wMax, side > 0 ? p.wallL : p.wallR); }
  // (Dec 21) above the pond the brow is taken off right behind the rail, steeper, so the water shows from the seat
  const pondView = side > 0 && q.s >= MOUNTAIN.openLeft[0][0] && q.s <= MOUNTAIN.openLeft[0][1], t0 = own ? (pondView ? 0.5 : 3.5) : RAISE.has(kind) ? 15 : 7, sl = pondView ? 1.9 : 0.8;
  const t = Math.abs(d) - Math.max(wMax, verge(q) - 1); if (t < t0) continue;   // (and clear of the drawn shoulder)
  const wob = fbm(x * 0.8, y * 0.8), edgeH = q.h - (side * (q.width / 2)) * Math.tan(q.bank) - BASE;
  const target = edgeH - (pondView ? 0.5 : 1.0) - (sl + 0.3 * wob) * (t - t0);
  const w = smooth(t0, t0 + (own ? (pondView ? 1.5 : 3.5) : 9), t) * (own ? 1 : 1 - smooth(0, 9 + 0.95 * t, past)) * (1 - smooth(40 + 16 * wob, 118 + 14 * wob, t)) * smooth(8, 22, otherRoad(x, y, best));
  // (Dec 21) round the pond the drop never goes far below the land as it was: the pond's basin (waterway.js) is the
  // low ground there, and a deeper cut left the water standing above a gorge, out of sight from the road
  const pk = j * N.nx + i, nearPond = Math.hypot(x - POND.x, y - POND.y) < 170 ? 1 - smooth(120, 170, Math.hypot(x - POND.x, y - POND.y)) : 0;
    // (Dec 22) and nowhere more than some 28 m under the land as it was: cut on and on at 40 degrees it became a trench up to 150 m
  // deep whose far side stood facing the road, a bare round wall. Now it is a hillside that runs out into the valley
  const deep = base[pk] - 24 - 8 * wob, soft = 7, hh = Math.max(0, soft - Math.abs(target - deep)) / soft, eased = Math.max(target, deep) + hh * hh * soft * 0.25;
  const tgt = nearPond > 0 ? Math.max(eased, base[pk] - 4 - 14 * (1 - nearPond)) : eased;
  const k = pk, now = Math.min(out[k], out[k] + (tgt - out[k]) * w);
  if (now < out[k] - 0.05) dropped++;
  out[k] = now;
}
// a last guard (Dec 21): any land point changed so far that stands in front of some road's boundary (where a bend
// or a switchback brings another stretch near) goes back to the land as it was
let guarded = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const k = j * N.nx + i; if (Math.abs(out[k] - base[k]) < 1e-6) continue;
  const x = N.minX + i * N.step, y = N.minY + j * N.step, cx = Math.floor(x / H), cy = Math.floor(y / H);
  let worst = Infinity;
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const m of hash.get((cx + a) + ',' + (cy + b)) || []) {
    const q = P[m], d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), al = (x - q.x) * Math.cos(q.heading) + (y - q.y) * Math.sin(q.heading);
    if (Math.abs(al) > 2.5 || Math.abs(d) > 60) continue;
    worst = Math.min(worst, Math.abs(d) - (d >= 0 ? q.wallL : q.wallR));
  }
  if (worst < 0.5) { out[k] = base[k]; guarded++; }
}
// (Dec 22) what is too steep to stand slides: wherever the shaping left a face steeper than about 50 degrees behind the boundaries
// (never the band right behind a wall, the road's own ground, a ditch or the city), its upper edge crumbles and lies as a fan at
// its foot, as real slopes do. No cliff is left that a wall doesn't hold; the rock in the slopes is carved later (carve_hills.mjs)
let slid = 0;
function slide(LIM, may = () => true) {
  const free = new Uint8Array(out.length), hold = { rock: 12, retain: 12, terrace: 12 };
  for (let j = 1; j < N.ny - 1; j++) for (let i = 1; i < N.nx - 1; i++) {
    const x = N.minX + i * N.step, y = N.minY + j * N.step, cx = Math.floor(x / H), cy = Math.floor(y / H); let room = Infinity, near = Infinity;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
      const q = P[k], dx = x - q.x, dy = y - q.y, dist = Math.hypot(dx, dy); near = Math.min(near, dist); if (dist > 60) continue;
      const left = -dx * Math.sin(q.heading) + dy * Math.cos(q.heading) >= 0; room = Math.min(room, dist - Math.max(left ? q.wallL : q.wallR, verge(q)) - (hold[left ? q.edgeL : q.edgeR] ?? 5) - (q.section === 'city' ? 40 : q.section === 'river' ? 14 : 0));
    }
    free[j * N.nx + i] = room > 0 && near < 160 && may(x, y, out[j * N.nx + i] + BASE) ? 1 : 0;
  }
  const from = out.slice(), nb = [[1, 1], [-1, 1], [N.nx, 1], [-N.nx, 1], [N.nx + 1, 1.414], [N.nx - 1, 1.414], [-N.nx + 1, 1.414], [-N.nx - 1, 1.414]];
  for (let pass = 0; pass < 400; pass++) { let most = 0; const move = new Float32Array(out.length);
    for (let k = N.nx; k < out.length - N.nx; k++) { if (!free[k]) continue;
      for (const [e, l] of nb) { const o = k + e, over = Math.abs(out[k] - out[o]) - LIM * N.step * l; if (over <= 0) continue; most = Math.max(most, over);
        const s = Math.sign(out[k] - out[o]), v = 0.11 * over; move[k] -= s * v; } }
    for (let k = 0; k < out.length; k++) out[k] += move[k]; if (most < 0.4) break; }
  for (let k = 0; k < out.length; k++) if (Math.abs(out[k] - from[k]) > 0.05) slid++;
}
slide(1.2);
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
// (Dec 22) the valley sides over the pond stood as walls 35 m high after its basin was cut: they lie back like the rest, down to a
// few metres over the water. The falls' own cliff stays
slide(0.86, (x, y, h) => { const a = way.frame.locate(x, y); return !!a && a.u > 30 && a.u < way.W.outlet.u1 + 90 && !way.wet(x, y, 9) && h > way.surface(a.u) + 1.5; });
// the ford (Dec 21, his call: no road or bridge at the river; the car drives through the river over its bed): a bar of
// gravel and stones under the drive line, a few centimetres under the road's own surface (the car's wheels ride on the
// physics road there, track.js, so they sit on the bar), its edges wandering, falling off on both sides into the bed,
// and the banks cut down within the river's reach so the water runs on across where the road was, one river
let forded = 0;
if (track.river) {
  const RI = track.river.i, open = FORD_OPEN.half;
  for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
    const x = N.minX + i * N.step, y = N.minY + j * N.step;
    const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
      const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; best = k; }
    }
    if (best < 0) continue;
    let rel = best - RI; if (rel > n / 2) rel -= n; if (rel < -n / 2) rel += n;
    const far = Math.abs(rel); if (far > open + FORD_OPEN.fray + 14) continue;
    const q = P[best], d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading), ad = Math.abs(d), hw = q.width / 2;
    if (ad > hw + 12) continue;
    const wob = fbm(x * 0.3, y * 0.3), edgeH = q.h - d * Math.tan(q.bank) - BASE, barHalf = hw + 0.8 + 1.6 * wob;
    // (Dec 21, his "shallow, not straight on the road") a riffled bar, not a slab: low gravel swells and hollows,
    // a few centimetres up and down, so the shallow water breaks over it and its edges wander
    // (and from the top: the bar sits a hand under the river's own level across the whole ford, so the water runs over
    // all of it, rising to the road's own height only as the banks climb out of the river)
    const lvl = way.level - BASE, under = Math.min(edgeH - 0.06, lerp(lvl - 0.07, edgeH - 0.06, smooth(9, 17, Math.abs(rel))));
    const bar = under + (fbm(x * 0.9 + 11, y * 0.9 - 7) - 0.5) * 0.08, k = j * N.nx + i;
    const target = ad < barHalf ? bar : Math.min(out[k], bar - 0.5 * (ad - barHalf));
    const w = 1 - smooth(open - 2, open + 7, Math.abs(rel));
    let now = out[k] + (target - out[k]) * w;
    // (Dec 22) the banks: where the road frays out (track.js FORD.fray) the gravel lies just under it, not 25 cm down, so
    // no kerb of road stands over it and the car drives from one onto the other
    const wa = smooth(open - 2, open + 7, far) * (1 - smooth(open + FORD_OPEN.fray + 2, open + FORD_OPEN.fray + 13, far));
    if (wa > 0) { const lie = edgeH - 0.08 + (fbm(x * 0.9 + 11, y * 0.9 - 7) - 0.5) * 0.04; now += (lerp(lie, Math.min(now, lie), smooth(hw + 0.8, verge(q), ad)) - now) * wa; }
    if (Math.abs(now - out[k]) > 0.01) forded++;
    out[k] = now;
  }
}
// the river's own channel across where the road was (Dec 21: the reach and the channel below stopped 20 m short of
// the road, leaving a straight bank along it): the bed carried right up to the bar, its banks wandering
let channelled = 0;
if (track.river) for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const x = N.minX + i * N.step, y = N.minY + j * N.step, loc = way.frame.locate(x, y); if (!loc || Math.abs(loc.u) > 36) continue;
  const c = way.channel(loc.u), wob = fbm(x * 0.25 + 40, y * 0.25), half = c.half + 3 + 5 * wob, ad = Math.abs(loc.d);
  if (ad > half + 6) continue;
  // not under the bar: the road's own line, out to its gravel
  const cx = Math.floor(x / H), cy = Math.floor(y / H); let bd = Infinity, bq = null;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) { const d2 = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; if (d2 < bd) { bd = d2; bq = P[k]; } }
  const off = bq ? Math.sqrt(bd) - bq.width / 2 : 99; if (off < 1.5 + 1.5 * wob) continue;
  const S = way.surface(loc.u) - BASE, deep = 0.25 + 0.75 * Math.max(0, 1 - (ad / half) ** 2), bank = S - deep + 0.35 * Math.max(0, ad - half);
  const w = smooth(1.5, 6, off) * (1 - smooth(28, 36, Math.abs(loc.u))), k = j * N.nx + i;
  const now = Math.min(out[k], out[k] + (bank - out[k]) * w);
  if (now < out[k] - 0.02) channelled++;
  out[k] = now;
}
console.log(`ford channel: ${channelled} points cut`);
// (Dec 22) the fine land's own rim eases onto the coarse far land over 60 m, so the two meet without a step (it was up to
// 5 m, hidden only by the far land running on underneath, which then came up through the valleys as smooth grey mounds)
{ const F = meta.far, inn = 15; for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) {
  const e = Math.min(i, j, N.nx - 1 - i, N.ny - 1 - j); if (e >= inn) continue;
  const fx = (N.minX + i * N.step - F.minX) / F.step, fy = (N.minY + j * N.step - F.minY) / F.step, a = Math.floor(fx), b = Math.floor(fy), u = fx - a, v = fy - b, k = b * F.nx + a;
  const h = u + v <= 1 ? far[k] + u * (far[k + 1] - far[k]) + v * (far[k + F.nx] - far[k]) : far[k + F.nx + 1] + (1 - u) * (far[k + F.nx] - far[k + F.nx + 1]) + (1 - v) * (far[k + 1] - far[k + F.nx + 1]);
  out[j * N.nx + i] = lerp(h, out[j * N.nx + i], smooth(0, inn, e));
} }
fs.writeFileSync(dir + N.file, Buffer.from(out.buffer));
fs.writeFileSync(dir + 'terrain.json', JSON.stringify(meta, null, 1));
console.log(`slid: ${slid}; ford: ${forded} points shaped; guard: ${guarded} put back; valley drops: ${dropped} points cut; ditches: ${ditched} points cut; raised ${raised} land points (4 m grid), most ${most.toFixed(2)} m; water: ${wUp} raised, ${wDown} cut down; base kept in ${N.base}`);
