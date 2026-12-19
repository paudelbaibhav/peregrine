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

export const CELL = 48;          // m, one cell of trees
export const SPACING = 7;        // m, the finest grid a tree can stand on (jittered); crowns are 8-14 m wide once scaled
export const CLEAR = 8;          // m from the road edge with no tree trunks (crowns spread 4-7 m)
export const FADE = 10;          // m over which trees thicken to full density after the clear band
export const BUSH_CLEAR = 3;     // m, bushes may stand closer
export const MAX_SLOPE = 38;     // degrees
export const FAR_LIMIT = 900;    // m from the road beyond which nothing is placed (past the terrain's fine grid)

// How thick each part of the lap grows (share of grid spots that hold a tree, at full density) and which kinds.
export const ZONES = {
  mountain: { density: 0.75, mix: { pine: 0.6, broad: 0.3, bush: 0.1 } },
  river:    { density: 0.5, mix: { broad: 0.55, bush: 0.35, pine: 0.1 } },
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
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// value noise, 0..1, cells of `size` metres
export function noise(x, y, size, s) {
  const fx = x / size, fy = y / size, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const r = (a, b) => hash2(a, b, s) / 4294967296;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (r(i, j) * (1 - su) + r(i + 1, j) * su) * (1 - sv) + (r(i, j + 1) * (1 - su) + r(i + 1, j + 1) * su) * sv;
}

// ---------------------------------------------------------------- the road, as a fast nearest-point lookup
export function roadIndex(track, bucket = 32) {
  const map = new Map(), P = track.points;
  const key = (i, j) => i * 100003 + j;
  P.forEach((p, k) => {
    const i = Math.floor(p.x / bucket), j = Math.floor(p.y / bucket), kk = key(i, j);
    if (!map.has(kk)) map.set(kk, []); map.get(kk).push(k);
  });
  // nearest centreline point within 2 buckets; returns metres from the road EDGE (negative = on the road)
  return (x, y) => {
    const i0 = Math.floor(x / bucket), j0 = Math.floor(y / bucket);
    let best = -1, bd = Infinity;
    for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) {
      const L = map.get(key(i, j)); if (!L) continue;
      for (const k of L) { const p = P[k], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = k; } }
    }
    if (best < 0) {                 // far from the road: the nearest of every 8th point is close enough for its part of the lap
      for (let k = 0; k < P.length; k += 8) { const p = P[k], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = k; } }
      if (Math.sqrt(bd) > FAR_LIMIT) return { edge: Infinity, section: null, p: null };
    }
    const p = P[best];
    return { edge: Math.sqrt(bd) - p.width / 2, section: p.section, p };
  };
}

// ---------------------------------------------------------------- views kept open
// Rally level design: leave room for vistas. From the top of the loop the Himalayas must stay in sight (the terrain
// layer lowered the land there for the same reason), so no tree grows in a cone looking north from the highest
// point of the road.
export function vistas(track) {
  const top = track.points.reduce((a, b) => (b.h > a.h ? b : a));
  return [{ name: 'himalaya', x: top.x, y: top.y, dir: Math.PI / 2, half: 50 * Math.PI / 180, dist: 650 }];
}
export function inVista(V, x, y) {
  for (const v of V || []) {
    const dx = x - v.x, dy = y - v.y, d = Math.hypot(dx, dy);
    if (d > v.dist) continue;
    let a = Math.atan2(dy, dx) - v.dir; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < v.half || d < 25) return true;
  }
  return false;
}

// ---------------------------------------------------------------- the ground maps (splat) from the terrain bake
// pixels: RGBA bytes, rows from the SOUTH (row 0 = minY), as decoded and flipped by the caller.
export function splatSampler(meta, pixA, pixB) {
  const S = meta.splat;
  return (x, y) => {
    const i = Math.round((x - S.minX) / S.step), j = Math.round((y - S.minY) / S.step);
    if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) return null;
    const k = (j * S.nx + i) * 4;
    return { grass: pixA[k] / 255, soil: pixA[k + 1] / 255, rock: pixA[k + 2] / 255, gravel: pixA[k + 3] / 255,
      city: pixB[k] / 255, wet: pixB[k + 1] / 255 };
  };
}

// ---------------------------------------------------------------- one cell's trees
// world: { heightAt(x,y) in m above sea level, road(x,y), ground(x,y), variants: {pine:[..], broad:[..], bush:[..]} }
// Returns [{x, y, z, yaw, scale, kind, v}] with z the ground height (m above sea level) at the trunk.
export function cellTrees(world, ci, cj, seed = 1) {
  const out = [], R = rng(hash2(ci, cj, seed));
  const n = CELL / SPACING;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const x = ci * CELL + (a + 0.15 + 0.7 * R()) * SPACING, y = cj * CELL + (b + 0.15 + 0.7 * R()) * SPACING;
    const roll = R(), pick = R(), yaw = R() * Math.PI * 2, sc = 0.7 + 0.6 * R(), vr = R();
    const road = world.road(x, y);
    if (!road.section) continue;
    if (inVista(world.vistas, x, y)) continue;                       // too far from the track to matter
    const zone = ZONES[road.section];
    const g = world.ground(x, y); if (!g) continue;
    // ground that grows trees
    let fert = g.grass + 0.8 * g.soil + 0.15 * g.rock;
    fert *= 1 - smooth(0.25, 0.6, g.gravel) ; fert *= 1 - smooth(0.2, 0.5, g.city); fert *= 1 - smooth(0.3, 0.7, g.wet);
    if (fert <= 0.02) continue;
    // slope from the land itself
    const h = world.heightAt, e = 2;
    const sx = (h(x + e, y) - h(x - e, y)) / (2 * e), sy = (h(x, y + e) - h(x, y - e)) / (2 * e);
    const slope = Math.atan(Math.hypot(sx, sy)) * 180 / Math.PI;
    if (slope > MAX_SLOPE) continue;
    // clumps and clearings
    const clump = smooth(0.46, 0.64, 0.65 * noise(x, y, 80, seed + 11) + 0.35 * noise(x, y, 25, seed + 12));   // woods with clear gaps
    // species for this spot
    let kind = 'broad', acc = 0;
    for (const [k, w] of Object.entries(zone.mix)) { acc += w; if (pick < acc) { kind = k; break; } }
    if (!world.variants[kind] || !world.variants[kind].length) continue;
    // the clear band by the road
    const clear = kind === 'bush' ? BUSH_CLEAR : CLEAR;
    if (road.edge < clear) continue;
    const band = smooth(clear, clear + FADE, road.edge);
    const p = zone.density * fert * clump * band * (1 - smooth(MAX_SLOPE - 8, MAX_SLOPE, slope) * 0.7);
    if (roll >= p) continue;
    const list = world.variants[kind];
    out.push({ x, y, z: h(x, y), yaw, scale: kind === 'bush' ? 0.7 + 0.5 * (sc - 0.7) / 0.6 : sc, kind, v: Math.floor(vr * list.length) });
  }
  return out;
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
