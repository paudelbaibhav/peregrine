// What the car can hit beside the road: tree trunks and big stones, as circles on the ground. Pure logic (no
// graphics), so the game and the physics tests share it. It works from the same cell-by-cell placement the trees and
// stones are drawn from (vegplace.js), so every trunk you see is a trunk you hit, and nothing invisible is solid.
//   solid:    tree trunks (radius of the stem's foot, from the model: tools/vegetation/solid_sizes.mjs) and stones
//             standing BIG_ROCK m or more out of the ground (their body's footprint, same tool).
//   passable: bushes (they bend), leaves and branches, smaller stones, pebbles and grass.
import { CELL, cellTrees, cellRocks } from './vegplace.js';

export const BIG_ROCK = 0.4;     // m above the ground: a stone this tall meets the bumper; smaller ones the car rolls over

// a point (dx, dz) of a model, in three.js axes, turned by yaw and scaled, as metres east and north of its spot
function place(t, ox, oz, sc) {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  const x = (ox * c + oz * s) * sc, z = (-ox * s + oz * c) * sc;
  return [t.x + x, t.y - z];
}

export function treeSolid(t, kind) {
  if (!kind || !kind.trunk || t.kind === 'bush') return null;
  const sc = t.scale * (kind.scale || 1), [x, y] = place(t, kind.trunk.cx, kind.trunk.cz, sc);
  return { x, y, r: kind.trunk.r * sc, what: 'trunk' };
}
export function rockSolid(t, kind) {
  if (!kind || !kind.foot) return null;
  const sink = 0.12 * (kind.size ? kind.size[2] : 1.5);          // as vegetation.js buries the stone's foot
  const top = (kind.foot.height - sink) * t.scale;                // how tall it stands out of the ground (m)
  if (top < BIG_ROCK) return null;
  const [x, y] = place(t, kind.foot.cx, kind.foot.cz, t.scale);
  return { x, y, r: kind.foot.r * t.scale, what: 'stone', top };
}

const RINGS = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) RINGS.push([i, j]); RINGS.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
// world: as for vegplace.js (heightAt, road, ground, vistas, variants with .trunk, rocks with .foot).
// Returns solids(x, y, reach) -> the circles whose edge comes within `reach` m of (x, y). Cells are worked out once
// and kept (a few hundred at most), so asking 240 times a second costs a lookup.
export function makeSolids(world, seed = 1) {
  const cache = new Map();
  function cell(i, j) {
    const k = i + ',' + j;
    let L = cache.get(k);
    if (L) return L;
    L = [];
    for (const t of cellTrees(world, i, j, seed)) { const o = treeSolid(t, world.variants[t.kind]?.[t.v]); if (o) L.push(o); }
    for (const t of cellRocks(world, i, j, seed)) { const o = rockSolid(t, world.rocks?.[t.v]); if (o) L.push(o); }
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    cache.set(k, L);
    return L;
  }
  function solids(x, y, reach = 4) {
    const out = [], R = reach + 3;                                 // (no trunk or stone is wider than 3 m)
    for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++)
      for (let j = Math.floor((y - R) / CELL); j <= Math.floor((y + R) / CELL); j++)
        for (const o of cell(i, j)) if (Math.hypot(o.x - x, o.y - y) < reach + o.r) out.push(o);
    return out;
  }
  // Works out the cells round (x, y) before anything asks for them, nearest first, `most` a call (Dec 23: a slide or a quick look
  // round reached into new cells, up to four at once, 10 to 20 ms each: a freeze just when the camera moved fast)
  solids.ahead = (x, y, most = 1) => {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    for (const [i, j] of RINGS) if (!cache.has((ci + i) + ',' + (cj + j))) { cell(ci + i, cj + j); if (--most <= 0) return; }
  };
  return solids;
}
