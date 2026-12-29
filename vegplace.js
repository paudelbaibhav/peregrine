// Layer 4: where trees grow. Pure logic, no graphics, so the browser and the tests share it.
//
// His rule (Dec 19): don't fill the whole world; make plants only where the player can see them, so it stays light.
// So nothing is stored for the whole map. The land is cut into square cells; each cell's trees are worked out from
// a fixed seed (the cell's own number) only when the car is near it. The same cell always gives the same trees,
// so every tree stands in the same place every lap.
//
// Rules (vegetation/PLAN.md, from Ghost Recon Wildlands' rule-based placement and rally level design):
// - nothing on the road, and a clear band beside it: no trees within CLEAR metres of the road edge, fading in to
//   full density by CLEAR + FADE (bushes may come closer);
// - only on ground that grows trees (grass, soil; a few on rock; none on gravel, river water or town ground);
// - not on slopes steeper than about 38 degrees;
// - clumps and clearings, never an even spread: a slow noise sets the density;
// - species by part of the lap: chir pine and broadleaf on the mountain, broadleaf and bushes by the river,
//   a few broadleaf trees out in the fields round the city.
import { dryAt, bedAt } from './drynorth.js';
import { makeFillPlan } from './fill.js';
import { riverPath } from './trackmesh.js';
import { makeWaterway, WATERWAY } from './waterway.js';
import { WORLD } from './world.js';
import { coverAt, hillGround } from './hills.js';

export const CELL = 48;          // m, one cell of trees
export const SPACING = 5.2;      // m, the finest grid a tree can stand on (jittered); Dec 21: 7 -> 5.2, about twice the trees (his ask: far more trees, the whole map)
export const CLEAR = 8;          // m from the road edge with no tree trunks (crowns spread 4-7 m)
export const FADE = 10;          // m over which trees thicken to full density after the clear band
export const BUSH_CLEAR = 3;     // m, bushes may stand closer
export const MAX_SLOPE = 41;     // degrees (Dec 21: 38 -> 41, the mountain's steeper new flanks keep their trees)
export const FAR_LIMIT = 900;
// Dec 21 (his drive): past the city gate the village fades out and young trees grow into a full jungle, thick enough to
// close the view and stand as the barrier, right up to the river, where it thins out again before the mountain.
// Metres round the lap: young trees from `from`, full jungle from `full`, thinning from `thin`, gone into the river's
// own woods by `to`. In the jungle the trees come right up to the line of the forest edge (edges.js SETPIECES).
// Dec 21 (more species, from the models in the repo): each tree model grows in a few forms that read as different
// species of the Nepal mid-hills, chosen by where it stands (fixed by its place, so the same every lap):
//   broadleaf: as modelled (a mixed broadleaf), tall and narrow with a dark crown (sal, in the jungle and by the
//     river), low and wide with a fresh light crown (peepal and banyan, by villages and in clearings)
//   pine: as modelled (chir pine), slender and blue-green (blue pine, higher on the mountain)
//   bush: as modelled, or a taller, darker shrub
// sy: height share, sxz: crown spread share, tint: leaf colour share (multiplied into each tree's own colour)
export const SPECIES = {
  broad: [{ name: 'broadleaf', w: 1 }, { name: 'sal', w: 1, sy: 1.32, sxz: 0.82, tint: [0.82, 0.92, 0.78], river: 2.2 }, { name: 'peepal', w: 0.6, sy: 0.88, sxz: 1.3, tint: [1.02, 1.06, 0.86], river: 1.2 }],
  pine: [{ name: 'chir', w: 1 }, { name: 'blue pine', w: 0.8, sy: 1.18, sxz: 0.78, tint: [0.8, 0.9, 1.0], mountain: 1.6 }],
  bush: [{ name: 'shrub', w: 1 }, { name: 'tall shrub', w: 0.6, sy: 1.35, sxz: 0.9, tint: [0.85, 0.9, 0.82] }],
};
export function speciesForm(kind, x, y, section, jg = 0) {
  const L = SPECIES[kind]; if (!L) return {};
  const ws = L.map((f) => f.w * (section === 'river' ? (f.river || 1) * (jg > 0.3 ? 1 : 0.8) : section === 'mountain' ? (f.mountain || 1) : 1));
  let r = (hash2(Math.floor(x * 4), Math.floor(y * 4), 77) / 4294967296) * ws.reduce((a, b) => a + b, 0), k = 0;
  while (k < L.length - 1 && r >= ws[k]) { r -= ws[k]; k++; }
  const f = L[k]; return f.sy ? { sy: f.sy, sxz: f.sxz, tint: f.tint, species: f.name } : { species: f.name };
}
export const UNDER = { spacing: 2.6, density: 0.85, clear: 1.6 };   // the jungle's undergrowth (Dec 21)
export const POND_VIEWS = WORLD.views;   // lap points on the climb that look down on the pond
export const JUNGLE = { ...(WORLD.jungle || { from: 1e6, full: 1e6 + 1, thin: 1e6 + 2, to: 1e6 + 3 }), density: 1.6, clear: 2.4, young: 0.55 };
export function jungleAt(s) {
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return sm(JUNGLE.from, JUNGLE.full, s) * (1 - sm(JUNGLE.thin, JUNGLE.to, s));
}
// the clear band by the road for a tree of `kind` at this spot (the jungle and the forest edge stand closer)
export function clearFor(road, kind) {
  if (kind === 'bush') return BUSH_CLEAR;
  const j = road.p && road.section === 'river' ? jungleAt(road.p.s) : 0;
  const edgeWood = road.p && (road.side > 0 ? road.p.edgeL : road.p.edgeR) === 'forest';
  return edgeWood ? Math.min(CLEAR, JUNGLE.clear + (1 - j) * 3) : CLEAR;
}    // m from the road beyond which nothing is placed (past the terrain's fine grid)

// How thick each part of the lap grows (share of grid spots that hold a tree, at full density) and which kinds.
export const MOUNTAIN_ROOTS = 0.5;   // the least fertility a mountainside spot counts as (rock with soil in its cracks)
export const ZONES = {
  mountain: { density: 0.95, mix: { pine: 0.58, broad: 0.24, bush: 0.18 } },
  river:    { density: 0.55, mix: { broad: 0.55, bush: 0.35, pine: 0.1 } },
  jungle:   { density: 1.0, mix: { broad: 0.62, bush: 0.28, pine: 0.1 } },
  city:     { density: 0.08, mix: { broad: 0.8, bush: 0.2 } },
};

// ---------------------------------------------------------------- small deterministic helpers
export function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
export function rng(seed) {             // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// What came through at every place is worked out once, ahead of time (tools/bake/bake.mjs, engine/known.js): one bit for each place a thing could stand. The dice are
// thrown as ever, so nothing else changes; the places known to stay empty are passed over without asking the land, the road and the houses. No list: all are asked.
const asks = (world, what, ci, cj) => { const K = world.known; if (!K) return null; if (K.keep) return K.keep(what, ci, cj); return K.of(what, ci, cj); };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// value noise, 0..1, cells of `size` metres
export function noise(x, y, size, s) {
  const fx = x / size, fy = y / size, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const r = (a, b) => hash2(a, b, s) / 4294967296;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (r(i, j) * (1 - su) + r(i + 1, j) * su) * (1 - sv) + (r(i, j + 1) * (1 - su) + r(i + 1, j + 1) * su) * sv;
}

// The wild land south of the river (Dec 25; worlds/<id>/roads.js WILD, photos of Bardia's forest). sal: 0..1, how much sal forest stands here (straight bare stems, green to the knee between
// them); tall: 0..1, grass higher than a car; plain: the hot lowland, where no pine grows
const WL = WORLD.wild || null, JR = new Set(WL ? WL.jungle : []), SR = new Set(WL ? WL.sand : []), NOWILD = { sal: 0, tall: 0, plain: false };
export function wildAt(road, x, y) {
  if (!WL || y > WL.plain) return NOWILD; const net = road.p && road.p.net; if (!net) return { sal: 0, tall: 0, plain: true };
  const wob = 34 * (noise(x, y, 46, 71) - 0.5) + 14 * (noise(x, y, 15, 72) - 0.5); let open = 0; for (const [gx, gy, r] of WL.grass) open = Math.max(open, 1 - smooth(r - 14, r, Math.hypot(x - gx, y - gy) + wob));
  if (JR.has(net)) { const f = 1 - smooth(WL.reach - 60, WL.reach, road.edge + wob); return { sal: f * (1 - open), tall: f * open, plain: true }; }
  if (SR.has(net)) return { sal: 0, tall: smooth(0.5, 0.6, noise(x, y, 52, 73)) * smooth(5, 9, road.edge), plain: true };
  return { sal: 0, tall: 0.9 * open, plain: true };
}
export const SAL = { density: 0.40, clear: 1.9, under: { density: 0.34, clear: 0.9, to: 60 } };      // a stem about every 8 m, close beside the track; the bushes under them only near a road, where they are seen

// ---------------------------------------------------------------- the road, as a fast nearest-point lookup
export function roadIndex(track, bucket = 32) {
  const map = new Map(), P = track.points;
  const key = (i, j) => i * 100003 + j;
  P.forEach((p, k) => {
    const i = Math.floor(p.x / bucket), j = Math.floor(p.y / bucket), kk = key(i, j);
    if (!map.has(kk)) map.set(kk, []); map.get(kk).push(k);
  });
  // Which points can be the nearest to anywhere in a bucket is worked out once a bucket (Dec 22: the load asked this 1.6
  // million times and searched 25 buckets, or every 8th point of the lap, each time: 10 s). The answers are the same.
  const memo = new Map(), rad = bucket * Math.SQRT1_2 + 1e-6;
  function candidates(i0, j0) {
    let L = [], near = true;
    for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) { const q = map.get(key(i, j)); if (q) for (const k of q) L.push(k); }
    if (!L.length) { near = false; for (let k = 0; k < P.length; k += 8) L.push(k); }     // far from the road: the nearest of every 8th point is close enough for its part of the lap
    const cx = (i0 + 0.5) * bucket, cy = (j0 + 0.5) * bucket, d = L.map((k) => Math.hypot(P[k].x - cx, P[k].y - cy)); let least = Infinity; for (const v of d) if (v < least) least = v;
    L = L.filter((_, n) => d[n] <= least + 2 * rad);
    const at = new Float64Array(2 * L.length); L.forEach((k, n) => { at[2 * n] = P[k].x; at[2 * n + 1] = P[k].y; });
    return { L, at, near };
  }
  // the roads past the lap (net.js, Dec 25): the nearest of them, where one is nearer than the lap. A road up on the hills has a hill's woods round it, one low down the valley's
  const others = track.net ? netIndex(track.net, bucket) : null;
  const lap = (x, y) => {
    const i0 = Math.floor(x / bucket), j0 = Math.floor(y / bucket), kk = key(i0, j0);
    let c = memo.get(kk); if (!c) memo.set(kk, (c = candidates(i0, j0)));
    let best = -1, bd = Infinity; const at = c.at;
    for (let n = 0; n < at.length; n += 2) { const ex = at[n] - x, ey = at[n + 1] - y, d = ex * ex + ey * ey; if (d < bd) { bd = d; best = c.L[n >> 1]; } }
    if (!c.near && Math.sqrt(bd) > FAR_LIMIT) return { edge: Infinity, section: null, p: null };
    const p = P[best], side = -(x - p.x) * Math.sin(p.heading) + (y - p.y) * Math.cos(p.heading) >= 0 ? 1 : -1;
    return { edge: Math.sqrt(bd) - p.width / 2, section: p.section, p, side };
  };
  // nearest centreline point; returns metres from the road EDGE (negative = on the road)
  return others ? (x, y) => { const a = lap(x, y), b = others(x, y, a.edge); return b || a; } : lap;
}
export const HIGH = 1330;      // m above the sea: from here up it is hill country
function netIndex(net, bucket) {
  const map = new Map(), key = (i, j) => i * 100003 + j, L = [];
  for (const R of net.roads) R.points.forEach((q, i) => { if (i % 3 || (q.tunnel && R.points[i - 12] && R.points[i - 12].tunnel && R.points[i + 12] && R.points[i + 12].tunnel)) return;
    const n = L.push({ x: q.x, y: q.y, heading: q.heading, width: q.width, wall: q.width / 2 + 2.6, wallL: q.width / 2 + 2.6, wallR: q.width / 2 + 2.6, edgeL: 'none', edgeR: 'none', section: q.h > HIGH ? 'mountain' : 'river', s: 1e7, h: q.h, net: R.name, pave: R.kind === 'street' && !q.deck ? 2.6 : 0 }) - 1, k = key(Math.floor(q.x / bucket), Math.floor(q.y / bucket)); if (!map.has(k)) map.set(k, []); map.get(k).push(n); });
  const memo = new Map(), rad = bucket * Math.SQRT1_2 + 1e-6, ring = Math.ceil(FAR_LIMIT / bucket);
  const near = (i0, j0) => {      // every point that can be the nearest to anywhere in this bucket
    let out = [], least = Infinity; const cx = (i0 + 0.5) * bucket, cy = (j0 + 0.5) * bucket;
    for (let r = 0; r <= ring && (r - 1) * bucket <= least + 2 * rad; r++) for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j += Math.abs(i - i0) === r ? 1 : Math.max(1, 2 * r)) for (const n of map.get(key(i, j)) || []) { const d = Math.hypot(L[n].x - cx, L[n].y - cy); if (d < least) least = d; out.push([n, d]); }
    return out.filter((q) => q[1] <= least + 2 * rad).map((q) => q[0]);
  };
  return (x, y, less) => {
    const i0 = Math.floor(x / bucket), j0 = Math.floor(y / bucket), kk = key(i0, j0); let c = memo.get(kk); if (!c) memo.set(kk, (c = near(i0, j0)));
    let best = null, bd = Infinity; for (const n of c) { const q = L[n], d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } }
    if (!best) return null; const d = Math.sqrt(bd), edge = d - best.width / 2 - best.pave; if (edge >= less || d > FAR_LIMIT) return null;
    return { edge, section: best.section, p: best, side: -(x - best.x) * Math.sin(best.heading) + (y - best.y) * Math.cos(best.heading) >= 0 ? 1 : -1 };
  };
}

// ---------------------------------------------------------------- views kept open
// Rally level design: leave room for vistas. From the top of the loop the Himalayas must stay in sight (the terrain
// layer lowered the land there for the same reason), so no tree grows in a cone looking north from the highest
// point of the road.
export function vistas(track) {
  const top = track.points.reduce((a, b) => (b.h > a.h ? b : a));
  const out = [{ name: 'himalaya', x: top.x, y: top.y, dir: Math.PI / 2, half: 22 * Math.PI / 180, dist: 420 }];   // (Dec 21: narrower, the summit had no trees at all)
  // (Dec 21, his drive: "I still can't see the big pond while driving") windows from the climb above it down to the
  // pond: no tree stands in a narrow cone from the road to the water
  if (track.river) {
    const c = makeWaterway(track).frame.at((WATERWAY.pond.u0 + WATERWAY.pond.u1) / 2), P = track.points;
    for (const s of POND_VIEWS) { const q = P[s % P.length], d = Math.hypot(c.x - q.x, c.y - q.y);
      out.push({ name: 'pond', x: q.x, y: q.y, dir: Math.atan2(c.y - q.y, c.x - q.x), half: Math.atan2(WATERWAY.pond.half * 1.2, d), dist: d + 20, near: 0 }); }
  }
  return out;
}
export function inVista(V, x, y) {
  for (const v of V || []) {
    const dx = x - v.x, dy = y - v.y, d = Math.hypot(dx, dy);
    if (d > v.dist) continue;
    let a = Math.atan2(dy, dx) - v.dir; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < v.half || d < (v.near ?? 25)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- the ground maps (splat) from the terrain bake
// pixels: RGBA bytes, rows from the SOUTH (row 0 = minY), as decoded and flipped by the caller.
// ground: ground.js' land, for the carved hills (hills.js): there the cover follows the slope's own shape, metre by metre
export function splatSampler(meta, pixA, pixB, land = null) {
  const S = meta.splat;
  const H = land && land.hills;
  const map = (x, y) => {
    const i = Math.round((x - S.minX) / S.step), j = Math.round((y - S.minY) / S.step);
    if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) return null;
    const k = (j * S.nx + i) * 4;
    return { grass: pixA[k] / 255, soil: pixA[k + 1] / 255, rock: pixA[k + 2] / 255, gravel: pixA[k + 3] / 255,
      city: pixB[k] / 255, wet: pixB[k + 1] / 255, field: 1 - pixB[k + 3] / 255 };   // field: step 7's farmland
  };
  if (!H) return map;
  return (x, y) => {
    const g = map(x, y), c = g && coverAt(H, x, y); if (!c) return g;
    const s = land.sample(x, y), l = 1 / Math.hypot(s.gx, s.gy, 1), o = hillGround(c, l, Math.max(0, s.gy * l < 0 ? -s.gy * l : 0)); g.grass = o.grass; g.soil = o.soil; g.rock = o.rock; g.gravel = 0; g.hill = 1; g.gully = c.gully; g.crag = o.crag; return g;
  };
}

// ---------------------------------------------------------------- one cell's trees
// world: { heightAt(x,y) in m above sea level, road(x,y), ground(x,y), variants: {pine:[..], broad:[..], bush:[..]} }
// Returns [{x, y, z, yaw, scale, kind, v}] with z the ground height (m above sea level) at the trunk.
// Dec 21 (his drive: "no stones in front of the trees in the jungle, the trees themselves the road's edge"): a row of
// trunks right behind the forest boundary's line along the jungle, every 2.4-3.6 m, 1.1-2.0 m past the wall, so the
// trees are what you see at the edge (edgekit.js puts no stones there). Worked out once per track, kept by cell.
export const EDGE_ROW = { spacing: [2.4, 3.6], back: [1.1, 2.0] };
const rowCache = new WeakMap();
export function edgeRow(track) {
  if (rowCache.has(track)) return rowCache.get(track);
  const P = track.points, n = P.length, byCell = new Map();
  for (const side of [1, -1]) {
    let next = 0;
    for (let i = 0; i < n; i++) {
      const q = P[i], jg = q.section === 'river' ? jungleAt(q.s) : 0;
      if (jg < 0.15 || (side > 0 ? q.edgeL : q.edgeR) !== 'forest' || q.s < next) continue;
      const h1 = hash2(i, side + 7, 5) / 4294967296, h2 = hash2(i, side + 9, 5) / 4294967296;
      next = q.s + (EDGE_ROW.spacing[0] + (EDGE_ROW.spacing[1] - EDGE_ROW.spacing[0]) * h1) / Math.max(0.35, jg);   // thinner where the jungle thins
      const d = side * ((side > 0 ? q.wallL : q.wallR) + EDGE_ROW.back[0] + (EDGE_ROW.back[1] - EDGE_ROW.back[0]) * h2);
      const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d, key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
      (byCell.get(key) || byCell.set(key, []).get(key)).push({ x, y, s: q.s, h1, h2, jg });
    }
  }
  rowCache.set(track, byCell); return byCell;
}
// Dec 21: the big shade tree of each chautari (fill.js), standing through the middle of its platform, by cell
const markCache = new WeakMap();
function landmarkTrees(world) {
  if (!world.track || !world.heightAt) return new Map();
  if (markCache.has(world.track)) return markCache.get(world.track);
  const by = new Map();
  try {
    for (const p of world.pieces || makeFillPlan(world.track, world.heightAt, riverPath(world.track))) if (p.tree) {      // (world.pieces: the same plan, where it has been made already)
      const key = Math.floor(p.x / CELL) + ',' + Math.floor(p.y / CELL);
      (by.get(key) || by.set(key, []).get(key)).push(p);
    }
  } catch { /* no fill plan here (a test world without the land): no landmark trees */ }
  markCache.set(world.track, by); return by;
}
// is this spot taken: inside a house (or what else the caller keeps free, world.inHouse), or in the home's yard and its walls (homestead.js), m metres round them? (a tree, m > 3: nor where it would hide the house from the road)
const taken = (world, x, y, m = 0.4) => (world.inHouse && world.inHouse(x, y)) || (world.track && world.track.home && (m > 3 ? world.track.home.open(x, y) : world.track.home.covers(x, y, m))) || false;
export function cellTrees(world, ci, cj, seed = 1) {
  if (world.province) return world.province.cellTrees(ci, cj).filter((t) => world.variants[t.kind] && world.variants[t.kind][t.v]);      // (province/plants.js)
  const out = [], R = rng(hash2(ci, cj, seed));
  for (const p of landmarkTrees(world).get(ci + ',' + cj) || []) {
    const list = world.variants.broad; if (!list || !list.length) continue;
    out.push({ x: p.x, y: p.y, z: world.heightAt(p.x, p.y), yaw: p.yaw, scale: 1.75, kind: 'broad', v: Math.floor((p.x * 7 + p.y * 3) % list.length + list.length) % list.length, landmark: true });
  }
  if (world.track) for (const t of edgeRow(world.track).get(ci + ',' + cj) || []) {
    if (taken(world, t.x, t.y, 3.2)) continue;
    const kind = t.h1 < 0.72 ? 'broad' : t.h1 < 0.9 ? 'pine' : 'bush', list = world.variants[kind]; if (!list || !list.length) continue;
    const young = t.s < JUNGLE.full + 60 ? JUNGLE.young + (1 - JUNGLE.young) * smooth(JUNGLE.from, JUNGLE.full + 60, t.s) : 1;
    out.push({ x: t.x, y: t.y, z: world.heightAt(t.x, t.y), yaw: t.h2 * 6.283, scale: (0.8 + 0.45 * t.h2) * young, kind, v: Math.floor(t.h1 * 9973) % list.length, row: true });
  }
  const n = CELL / SPACING, K = asks(world, 'trees', ci, cj);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const x = ci * CELL + (a + 0.15 + 0.7 * R()) * SPACING, y = cj * CELL + (b + 0.15 + 0.7 * R()) * SPACING;
    const roll = R(), pick = R(), yaw = R() * Math.PI * 2, sc = 0.7 + 0.6 * R(), vr = R(); if (K && K.no()) continue;
    if (taken(world, x, y, 3.2)) continue;      // never inside a house (layer 6)
    const road = world.road(x, y);
    if (!road.section) continue;
    if (inVista(world.vistas, x, y)) continue;                       // too far from the track to matter
    const jg = road.section === 'river' && road.p ? jungleAt(road.p.s) : 0;
    const zone = jg > 0.5 ? ZONES.jungle : ZONES[road.section];
    const wild = road.p && road.p.net ? wildAt(road, x, y) : NOWILD, g = world.ground(x, y); if (!g) continue; const dk = dryAt(x, y); if (dk > 0.3 && (roll > (bedAt(x, y) < 110 ? 0.030 : 0.007) || bedAt(x, y) < 6)) continue;      // (in the rain shadow a lone tree in a hollow, none in the river's bed)
    if (wild.tall > 0.3 && roll > 0.035) continue;                         // (a lone tree in the tall grass now and then)
    // ground that grows trees
    let fert = g.grass + 0.8 * g.soil + 0.15 * g.rock;
    if (road.section === 'mountain') fert = Math.max(fert, MOUNTAIN_ROOTS);   // (Dec 21) pines and bushes hold on in the rocky slopes' cracks too
    fert *= 1 - smooth(0.25, 0.6, g.gravel) ; fert *= 1 - smooth(0.2, 0.5, g.city); fert *= 1 - smooth(0.3, 0.7, g.wet);
    fert *= 1 - 0.9 * smooth(0.4, 0.8, g.field || 0);                // farmland is cleared (a tree on a terrace bank now and then)
    if (fert <= 0.02) continue;
    // slope from the land itself
    const h = world.heightAt, e = 2;
    const sx = (h(x + e, y) - h(x - e, y)) / (2 * e), sy = (h(x, y + e) - h(x, y - e)) / (2 * e);
    let slope = Math.atan(Math.hypot(sx, sy)) * 180 / Math.PI;
    // (Dec 22) on the carved hills a tree stands on the slope at large, never on bare rock: a ledge or a rill beside it is no matter
    if (g.hill) { if (g.crag > 0.35) continue; slope = Math.max(0, Math.min(slope, Math.atan(Math.hypot(h(x + 6, y) - h(x - 6, y), h(x, y + 6) - h(x, y - 6)) / 12) * 180 / Math.PI) - 5); }
    if (slope > MAX_SLOPE) continue;
    // clumps and clearings
    let clump = smooth(0.46, 0.64, 0.65 * noise(x, y, 80, seed + 11) + 0.35 * noise(x, y, 25, seed + 12));   // woods with clear gaps
    clump = clump + (0.95 - clump) * jg;                                   // the jungle: no clearings
    if (road.p && road.p.net && road.edge < 60) clump = Math.max(clump, 0.85 * smooth(0.44, 0.60, noise(x, y, 52, seed + 53)) * (1 - 0.5 * smooth(35, 60, road.edge)));      // (more trees stand along a road than out on the slopes: photos)
    // species for this spot
    let kind = 'broad', acc = 0;
    for (const [k, w] of Object.entries(zone.mix)) { acc += w; if (pick < acc) { kind = k; break; } }
    if (wild.sal > 0.3) kind = pick < 0.80 ? 'sal' : pick < 0.93 ? 'broad' : 'bush'; else if (wild.plain && kind === 'pine') kind = 'sal';
    if (dk > 0.3 && kind !== 'bush') kind = 'broad'; if (!world.variants[kind] || !world.variants[kind].length) continue;
    // the clear band by the road
    const inSal = wild.sal > 0.3, clear = inSal ? (kind === 'broad' ? 3.4 : SAL.clear) : clearFor(road, kind);
    if (road.edge < clear || (!inSal && pastWall(road) < 1.0)) continue;   // and never between the road and its wall (a full trunk clear of it)
    const edgeWood = forestSide(road) && pastWall(road) < FOREST_EDGE.band;
    const band = edgeWood ? FOREST_EDGE.boost : smooth(clear, clear + FADE, road.edge);
    const fertJ = fert + (Math.max(fert, 0.85) - fert) * jg;            // the jungle grows on the river's grass and soil alike
    const p = inSal ? SAL.density * wild.sal * smooth(0.05, 0.4, fert) * (0.7 + 0.6 * noise(x, y, 30, seed + 13)) * smooth(clear - 0.5, clear + 3, road.edge) : zone.density * (1 + (JUNGLE.density - 1) * jg) * fertJ * (edgeWood ? Math.max(clump, 0.7) : clump) * band * (1 - smooth(MAX_SLOPE - 8, MAX_SLOPE, slope) * 0.7);
    if (roll >= p) continue;
    const list = world.variants[kind];
    // past the gate the trees are young (smaller), growing to full size as the jungle closes in
    const young = road.section === 'river' && road.p && road.p.s < JUNGLE.full + 60 ? JUNGLE.young + (1 - JUNGLE.young) * smooth(JUNGLE.from, JUNGLE.full + 60, road.p.s) : 1;
    out.push({ x, y, z: h(x, y), yaw, scale: (kind === 'bush' ? 0.7 + 0.5 * (sc - 0.7) / 0.6 : sc) * young, kind, v: Math.floor(vr * list.length), ...speciesForm(kind, x, y, road.section, jg) }); if (K) K.yes();
  }
  // Dec 21 (his drive: "many trees, not a jungle; make it hard to see through"): in the jungle a second, crowded
  // storey under and between the trees: bushes and young trees on a grid twice as fine, of mixed sizes, packed
  // closest at the road's edge where the view goes in, so the forest reads as one mass of leaves you can't see through
  {
    const cr = world.road((ci + 0.5) * CELL, (cj + 0.5) * CELL);
    const jc = cr.section === 'river' && cr.p ? jungleAt(cr.p.s) : 0;
    if (jc > 0.1 && world.variants.bush && world.variants.bush.length) {
      const R2 = rng(hash2(ci, cj, seed + 101)), m = CELL / UNDER.spacing;
      for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
        const x = ci * CELL + (a + 0.1 + 0.8 * R2()) * UNDER.spacing, y = cj * CELL + (b + 0.1 + 0.8 * R2()) * UNDER.spacing;
        const roll = R2(), pick = R2(), sc = R2(), vr = R2(), yaw = R2() * 6.283; if (K && K.no()) continue;
        if (taken(world, x, y)) continue;
        const road = world.road(x, y); if (road.section !== 'river' || !road.p) continue;
        const jg = jungleAt(road.p.s); if (jg < 0.1) continue;
        if (pastWall(road) < 0.6) continue;
        const g = world.ground(x, y); if (!g || g.wet > 0.4 || g.gravel > 0.4) continue;
        const nearEdge = pastWall(road) < 10 ? 1.25 : 1.0;
        if (roll >= UNDER.density * jg * nearEdge) continue;
        const kind = pick < 0.72 ? 'bush' : 'broad', list = world.variants[kind]; if (!list || !list.length) continue;
        if (road.edge < clearFor(road, kind)) continue;
        const scale = kind === 'bush' ? 0.75 + 0.9 * sc : 0.35 + 0.35 * sc;   // shrubs of every size, saplings under the canopy
        out.push({ x, y, z: world.heightAt(x, y), yaw, scale, kind, v: Math.floor(vr * list.length), under: true, ...speciesForm(kind, x, y, 'river', jg) }); if (K) K.yes();
      }
    }
  }
  salFloor(world, ci, cj, seed, out, K); roadBelt(world, ci, cj, seed, out, K); hillShrubs(world, ci, cj, seed, out, K);
  return out;
}
// the floor of the sal forest: bushes in groups and young trees between the stems, near the roads only
function salFloor(world, ci, cj, seed, out, K = null) {
  const list = world.variants.bush; if (!WL || !list || !list.length || (cj - 1) * CELL > WL.plain) return; const cr = world.road((ci + 0.5) * CELL, (cj + 0.5) * CELL); if (!cr.p || !JR.has(cr.p.net) || cr.edge > SAL.under.to + CELL) return;
  const R = rng(hash2(ci, cj, seed + 404)), m = Math.round(CELL / 3);
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
    const x = ci * CELL + (a + 0.05 + 0.9 * R()) * 3, y = cj * CELL + (b + 0.05 + 0.9 * R()) * 3, roll = R(), pick = R(), sc = R(), vr = R(), yaw = R() * 6.283; if (K && K.no()) continue;
    const road = world.road(x, y); if (!road.p || !road.p.net || road.edge > SAL.under.to || road.edge < SAL.under.clear || taken(world, x, y)) continue; const w = wildAt(road, x, y), some = Math.max(w.sal, 0.3 * w.tall); if (some < 0.2) continue;
    const g = world.ground(x, y); if (!g || g.wet > 0.4 || g.gravel > 0.5) continue; const group = smooth(0.34, 0.62, 0.6 * noise(x, y, 19, seed + 41) + 0.4 * noise(x, y, 7, seed + 42)); if (roll >= SAL.under.density * some * (0.15 + 1.5 * group)) continue;
    const young = pick > 0.86 && road.edge > 3, L = young ? world.variants.broad : list, bright = 0.9 + 0.35 * vr;
    out.push({ x, y, z: world.heightAt(x, y), yaw, scale: young ? 0.3 + 0.25 * sc : 0.7 + 0.85 * sc, kind: young ? 'broad' : 'bush', v: Math.floor(vr * L.length), under: true, tint: [0.72 * bright, 0.84 * bright, 0.58 * bright], species: 'undergrowth' }); if (K) K.yes();
  }
}
// The belt beside the roads past the lap (Dec 25; photos of the BP and the Prithvi Highway: thickets, saplings and weeds hang over both edges, with gaps where somebody keeps the ground open).
// Thickets of 15 to 60 m along the road, close in at the edge and thinning up the slope; between them a shrub here and there
// the dry north's own: low round thorn bushes, bare grey twigs and rust, ankle to knee high, now and then to the hip (photos of the Kali Gandaki at Kagbeni)
const thorn = (world, x, y, yaw, sc, vr, hue, pick, list) => { const t = hue < 0.42 ? [1.32, 0.80, 0.62] : hue < 0.75 ? [1.10, 0.96, 0.80] : [0.92, 0.94, 0.74], br = 0.72 + 0.4 * vr; return { x, y, z: world.heightAt(x, y), yaw, scale: 0.20 + 0.46 * sc * sc, kind: 'bush', v: Math.floor(vr * list.length), hill: true, sy: 0.62 + 0.3 * pick, sxz: 1.25, tint: t.map((v) => v * br), species: 'thorn' }; };
export const BELT = { spacing: 2.3, from: 2.9, to: 30, density: 0.62, steep: 60 };
function roadBelt(world, ci, cj, seed, out, K = null) {
  const list = world.variants.bush; if (!list || !list.length) return; const cr = world.road((ci + 0.5) * CELL, (cj + 0.5) * CELL); if (!cr.p || !cr.p.net || SR.has(cr.p.net) || cr.edge > BELT.to + CELL) return;
  const R = rng(hash2(ci, cj, seed + 505)), m = Math.floor(CELL / BELT.spacing), step = CELL / m;
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
    const x = ci * CELL + (a + 0.05 + 0.9 * R()) * step, y = cj * CELL + (b + 0.05 + 0.9 * R()) * step, roll = R(), pick = R(), sc = R(), vr = R(), yaw = R() * 6.283, hue = R(); if (K && K.no()) continue;
    const road = world.road(x, y); if (!road.p || !road.p.net || road.edge < BELT.from || road.edge > BELT.to) continue; const w = wildAt(road, x, y); if (w.sal > 0.2 || w.tall > 0.2 || taken(world, x, y, 0.8)) continue;
    const g = world.ground(x, y); if (!g || g.city > 0.2 || g.wet > 0.5 || g.gravel > 0.45 || inVista(world.vistas, x, y)) continue; const slope = slopeAt(world.heightAt, x, y); if (slope > BELT.steep) continue;
    const thick = smooth(0.50, 0.62, 0.72 * noise(x, y, 42, seed + 51) + 0.28 * noise(x, y, 9, seed + 52)), near = 1 - smooth(8, BELT.to, road.edge), kept = smooth(0.3, 0.7, g.field || 0);      // (kept: a field or a tea garden: a hedge at the road's edge, nothing in it)
    const p = BELT.density * (0.10 + 0.95 * thick) * (0.25 + 0.75 * near) * (kept > 0.5 ? (road.edge < 4.6 ? 0.45 : 0) : 1) * (1 - 0.6 * smooth(0.3, 0.75, g.gravel)); const dk = dryAt(x, y); if (roll >= p * (1 - 0.66 * dk) || (dk > 0.3 && bedAt(x, y) < 5 * vr)) continue;
    const sapling = pick > 0.90 && road.edge > 4.5 && slope < 42, L = sapling ? world.variants.broad : list, low = road.edge < 4.4 ? 0.62 : 1, green = road.section === 'river' ? 0.68 : 0.5;
    const tint = hue < 0.10 ? [1.5, 0.84, 0.62] : hue < green ? [0.86, 1.08, 0.70] : hue < 0.8 ? [1.12, 1.04, 0.74] : [0.80, 0.94, 0.74], br = 0.85 + 0.4 * vr; if (dk > 0.4) { out.push(thorn(world, x, y, yaw, sc, vr, hue, pick, list)); if (K) K.yes(); continue; }
    out.push({ x, y, z: world.heightAt(x, y), yaw, scale: sapling ? 0.24 + 0.26 * sc : (0.38 + 0.95 * sc * sc) * low, kind: sapling ? 'broad' : 'bush', v: Math.floor(vr * L.length), hill: true, sy: 0.75 + 0.6 * pick, sxz: 1.1, tint: tint.map((t) => t * br), species: 'roadside' }); if (K) K.yes();
  }
}
// Dec 22, the bare hills: the scrub of a mid-hill slope. Barberry, wormwood and thorn stand knee to chest high wherever
// the grass is not mown: thick in the gullies and at the foot of the ledges, thinning out over the open spurs, in every
// colour from November's rust to dull green. Low enough to stand in the views that are kept open, a little off the road.
export const SCRUB = { spacing: 3.2, density: 0.62, from: 5, to: 135, view: 14, steep: 57 };
function hillShrubs(world, ci, cj, seed, out, K = null) {
  const list = world.variants.bush; if (!list || !list.length) return;
  const R = rng(hash2(ci, cj, seed + 303)), m = Math.floor(CELL / SCRUB.spacing), step = CELL / m;
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
    const x = ci * CELL + (a + 0.05 + 0.9 * R()) * step, y = cj * CELL + (b + 0.05 + 0.9 * R()) * step, roll = R(), sc = R(), vr = R(), yaw = R() * 6.283, hue = R(); if (K && K.no()) continue;
    const g = world.ground(x, y); if (!g || g.crag > 0.4 || g.field > 0.3 || g.city > 0.2) continue;
    const road = world.road(x, y); if (!road.section || (!g.hill && !(road.p && road.p.net && road.edge > BELT.to - 8 && !SR.has(road.p.net) && wildAt(road, x, y).sal < 0.2)) || road.section === 'city' || road.edge > SCRUB.to || pastWall(road) < 1.5 || road.edge < SCRUB.from) continue;
    if (road.p && road.section === 'river' && jungleAt(road.p.s) > 0.3) continue;                        // (the jungle has its own undergrowth)
    if (taken(world, x, y)) continue;
    const open = inVista(world.vistas, x, y); if (open && (!g.hill || road.edge < SCRUB.view)) continue; if (!g.hill && (g.gravel > 0.45 || g.wet > 0.5)) continue;
    const slope = slopeAt(world.heightAt, x, y); if (slope > SCRUB.steep) continue;
    const patch = smooth(0.4, 0.62, 0.6 * noise(x, y, 34, seed + 33) + 0.4 * noise(x, y, 11, seed + 34));
    const p = SCRUB.density * smooth(9, 24, slope) * (0.12 + 0.88 * Math.max(patch, 0.9 * (g.gully || 0), 0.7 * smooth(0.05, 0.3, g.rock))) * (1 - smooth(SCRUB.to - 45, SCRUB.to, road.edge)); const dk = dryAt(x, y); if (roll >= p * (1 - 0.35 * dk) || (dk > 0.3 && bedAt(x, y) < 3)) continue; if (dk > 0.4) { out.push(thorn(world, x, y, yaw, sc, vr, hue, roll * 7 % 1, list)); if (K) K.yes(); continue; }
    const scale = (0.42 + 0.75 * sc * sc + 0.3 * (g.gully || 0)) * (open ? 0.65 : 1);
    const tint = hue < 0.16 ? [1.5, 0.82, 0.62] : hue < 0.5 ? [1.28, 1.05, 0.72] : hue < 0.75 ? [0.95, 1.0, 0.85] : [0.8, 0.95, 0.74];
    out.push({ x, y, z: world.heightAt(x, y), yaw, scale, kind: 'bush', v: Math.floor(vr * list.length), hill: true, sy: 0.8 + 0.5 * vr, sxz: 1.05, tint, species: 'scrub' }); if (K) K.yes();
  }
}

// All trees within `radius` metres of (x, y), cell by cell.
export function treesAround(world, x, y, radius, seed = 1) {
  const out = [], c0 = Math.floor((x - radius) / CELL), c1 = Math.floor((x + radius) / CELL);
  const r0 = Math.floor((y - radius) / CELL), r1 = Math.floor((y + radius) / CELL);
  for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) {
    const cx = (i + 0.5) * CELL - x, cy = (j + 0.5) * CELL - y;
    if (Math.hypot(cx, cy) > radius + CELL * 0.71) continue;
    for (const t of cellTrees(world, i, j, seed)) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- stones (layer 4c)
// Boulders and stones: where rock shows through, at the foot of steep slopes (scree) and on the river's gravel,
// in groups with bare stretches between, mostly small with a few big ones (a few big stones and many small ones is
// how scree and riverbeds look). Never on the road or within ROCK_CLEAR m of its edge, never on town ground.
// Pebbles: small stones scattered close to the camera only, on gravel, soil and rock, kept off the road.
export const ROCK_SPACING = 5, ROCK_CLEAR = 4, PEBBLE_SPACING = 1.4, PEBBLE_CLEAR = 2;
export const ROCK_DENSITY = { mountain: 1.0, river: 0.7, city: 0.0 };

// metres past the road's wall (the verge runs from the road edge to the wall, up to 6 m out): stones and bushes stay outside it
// (Dec 21: each side's own boundary, edges.js; out past open ground the boundary can be 20 m out on one side only)
export function pastWall(road) {
  if (!road.p) return Infinity;
  const w = road.side == null ? Math.max(road.p.wallL ?? road.p.wall, road.p.wallR ?? road.p.wall) : road.side > 0 ? road.p.wallL ?? road.p.wall : road.p.wallR ?? road.p.wall;
  return road.edge + road.p.width / 2 - w;
}
// the boundary plan's forest edge (edges.js): trees stand right behind its line of stones, thicker for the first 12 m
export const FOREST_EDGE = { band: 12, boost: 1.6 };
const forestSide = (road) => road.p && (road.side > 0 ? road.p.edgeL : road.p.edgeR) === 'forest';

function slopeAt(h, x, y) {
  const e = 2, sx = (h(x + e, y) - h(x - e, y)) / (2 * e), sy = (h(x, y + e) - h(x, y - e)) / (2 * e);
  return Math.atan(Math.hypot(sx, sy)) * 180 / Math.PI;
}

// One cell's boulders and stones: [{x, y, z, yaw, tilt, scale, v}] (scale 1 = the baked rock's own size, about 2 m).
export function cellRocks(world, ci, cj, seed = 1) {
  if (world.province) return [];
  const out = [], R = rng(hash2(ci, cj, seed + 101)), n = Math.round(CELL / ROCK_SPACING);
  const nv = (world.rocks || []).length; if (!nv) return out; const K = asks(world, 'rocks', ci, cj);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const x = ci * CELL + (a + 0.1 + 0.8 * R()) * ROCK_SPACING, y = cj * CELL + (b + 0.1 + 0.8 * R()) * ROCK_SPACING;
    const roll = R(), size = R(), yaw = R() * Math.PI * 2, tilt = (R() - 0.5) * 0.5, vr = R(); if (K && K.no()) continue;
    if (taken(world, x, y)) continue;      // never inside a house (layer 6)
    const road = world.road(x, y);
    if (!road.section || road.edge < ROCK_CLEAR || pastWall(road) < 1.5) continue;
    const g = world.ground(x, y); if (!g || g.city > 0.3 || g.wet > 0.6) continue;
    const slope = slopeAt(world.heightAt, x, y);
    // where stones lie: rock outcrops, scree on and under steep earth banks, the river's gravel; a few in grass
    let w = 1.0 * g.rock + 0.5 * g.soil * smooth(10, 28, slope) + 0.7 * g.gravel + g.grass * (0.06 + 0.3 * smooth(12, 30, slope));   // hillside pasture is stony, flat fields are cleared
    w *= 1 - smooth(58, 70, slope);                      // stones lodge on steep rock, but nothing balances on a sheer face
    const clump = smooth(0.38, 0.62, 0.6 * noise(x, y, 45, seed + 21) + 0.4 * noise(x, y, 14, seed + 22));
    const p = (ROCK_DENSITY[road.section] || 0) * w * clump * smooth(ROCK_CLEAR, ROCK_CLEAR + 6, road.edge);
    if (roll >= p) continue;
    // stones of 0.5-1 m, some to 2.5 m (smaller ones vanish in the grass and from the road; pebbles cover the small end)
    const scale = 0.25 + 1.0 * size * size;
    // on a slope the downhill edge would hang in the air: sit the stone at the lowest ground under its footprint
    const r = 0.8 * scale, h = world.heightAt;
    const z = Math.max(h(x, y) - 0.5 * scale, Math.min(h(x, y), h(x + r, y), h(x - r, y), h(x, y + r), h(x, y - r)));   // (at most a third of it buried)
    out.push({ x, y, z, yaw, tilt, scale, v: Math.floor(vr * nv) }); if (K) K.yes();
  }
  return out;
}

// One cell's pebbles (small stones, 6-24 cm): the caller keeps only those near the camera.
export function cellPebbles(world, ci, cj, seed = 1) {
  if (world.province) return [];
  const out = [], R = rng(hash2(ci, cj, seed + 202)), n = Math.round(CELL / PEBBLE_SPACING);
  const nv = (world.rocks || []).length; if (!nv) return out; const K = asks(world, 'pebbles', ci, cj);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const x = ci * CELL + (a + R()) * PEBBLE_SPACING, y = cj * CELL + (b + R()) * PEBBLE_SPACING;
    const roll = R(), size = R(), yaw = R() * Math.PI * 2, vr = R(); if (K && K.no()) continue;
    const g = world.ground(x, y); if (!g || g.city > 0.3 || g.wet > 0.7) continue;
    const w = 0.9 * g.gravel + 0.45 * g.soil + 0.6 * g.rock + 0.05 * g.grass;
    const p = 0.5 * w * (0.4 + 0.6 * noise(x, y, 9, seed + 31));
    if (roll >= p) continue;
    if (taken(world, x, y)) continue;      // never inside a house (layer 6)
    const road = world.road(x, y);
    if (!road.section || road.edge < PEBBLE_CLEAR || pastWall(road) < 0.3) continue;
    out.push({ x, y, z: world.heightAt(x, y), yaw, tilt: (R() - 0.5) * 1.2, scale: 0.03 + 0.09 * size, v: Math.floor(vr * nv) }); if (K) K.yes();
  }
  return out;
}

export function rocksAround(world, x, y, radius, seed = 1) {
  const out = [], c0 = Math.floor((x - radius) / CELL), c1 = Math.floor((x + radius) / CELL);
  const r0 = Math.floor((y - radius) / CELL), r1 = Math.floor((y + radius) / CELL);
  for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) for (const t of cellRocks(world, i, j, seed)) out.push(t);
  return out;
}
