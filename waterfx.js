// The waterfall's spray and mist, and the spill off the old bridge (his call, Dec 21: "we have to work more on the
// splashes"). Plain maths, no three.js; spawned into the effects' particles (particles.js) while the camera is near.
// What a plunging sheet throws up (Chanson, "The Hydraulics of Open Channel Flow", 2004, plunging jets; field notes on
// waterfall spray: the impact flings drops a few metres up and out at a good share of the impact speed, the finest ones
// hang as mist, carried downstream and lifted by the air the falling water drags down and pushes out along the pool):
//   drops    flung up and out from the impact line at 2-8 m/s, falling back (layer 1, lit, stretched along their flight)
//   sheets   torn white sheets at the impact, short-lived
//   spume    the dense white cloud right at the foot
//   mist     big soft cards drifting off downstream and rising slowly, thinning out
//   rings    foam rings spreading on the pool
// Rates scale with the water falling (Q) and its impact speed; the bridge's spill throws far less (its drop is 0.4 m).
import { RIVER_GRID, riverGrid, riverAt, fromHalf } from './riverflow.js';
export const WATER_FX = { near: 450, bridgeNear: 220, drops: 110, sheets: 26, spume: 7, mist: 14, rings: 5, spill: 0,
  breakers: 26, breakNear: 90 };   // spurts a second where the river breaks on its stones (Dec 22), and from how near they are drawn   // (spill: no bridge any more, Dec 21)

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Where the river breaks hardest (Dec 22): the spots of the baked current with the most white water starting in them, below
// the pool, a few metres apart. data: riverflow.js readRiver(); share: how the spurts are dealt out among them.
export function breakerSpots(way, data, count = 26) {
  if (!data) return [];
  const G = riverGrid(way), { step, nx, ny } = RIVER_GRID, all = [];
  for (let j = 4; j < ny - 4; j += 2) for (let i = 4; i < nx - 4; i += 2) { const s = fromHalf(data.half[2][j * nx + i]); if (s > 0.6) all.push([s, i, j]); }
  all.sort((a, b) => b[0] - a[0]);
  const out = [];
  for (const [s, i, j] of all) {
    if (out.length >= count) break;
    const X = (i + 0.5) * step, Y = (j + 0.5) * step, [x, y] = G.toWorld(X, Y), at = way.frame.locate(x, y);
    if (!at || at.u < way.W.pool.u + way.W.pool.r || Math.abs(at.u) < 6 || out.some((p) => Math.hypot(p.x - x, p.y - y) < 2.5)) continue;   // (not under the falls, not on the road)
    out.push({ x, y, z: way.surface(at.u) + riverAt(data, 8, X, Y) * 0.6, vx: riverAt(data, 0, X, Y), vy: riverAt(data, 1, X, Y), share: Math.min(1, s / 1.6) });
  }
  return out;
}

// falls: water.js buildFalls(track); way: waterway.js makeWaterway(track)
export function createWaterFx(track, falls, way, data = null) {
  const W = way.W, P = falls.plunge, impact = Math.sqrt(falls.v0 ** 2 + 2 * 9.81 * (falls.lip.top - falls.lip.base));   // m/s at the pool
  const R = track.river, n = track.points.length, edge = [];
  for (let rel = -12; rel <= 12; rel += 2) {          // the bridge's downstream edge, where the deck's water drops off
    const q = track.points[(R.i + rel + n) % n], nx = -Math.sin(q.heading), ny = Math.cos(q.heading), d = -way.up * (q.wall + 0.3);
    const over = Math.max(0, way.level - q.h);
    if (over > 0.002) edge.push({ x: q.x + nx * d, y: q.y + ny * d, ox: -nx * way.up, oy: -ny * way.up, over });
  }
  return { rand: rng(77), owed: { drops: 0, sheets: 0, spume: 0, mist: 0, rings: 0, spill: 0, breakers: 0 }, plunge: P, impact, width: W.fall.width,
    base: falls.lip.base, edge, breakers: breakerSpots(way, data), downTop: way.downTop, counts: { drops: 0, mist: 0 } };
}

// the long fall past the Jharana road (cliffs.js buildLongFall): the white cloud where it lands, deep in the gorge, and at the road its spray, blown in under the rock
export function createLongFx(fx) { return { ...fx, rand: rng(191), owed: { cloud: 0, puff: 0, haze: 0, drift: 0, drops: 0, beads: 0 } }; }
export function stepLongFx(st, dt, cam, spawn) {
  const r = st.rand, far = Math.hypot(cam.x - st.foot.x, cam.y - st.foot.y); if (far > 700) return; const owe = (k, rate) => { st.owed[k] += rate * dt; const c = Math.floor(st.owed[k]); st.owed[k] -= c; return c; }, P = st.foot, w = () => (r() - 0.5) * st.width;
  for (let k = owe('cloud', 9); k > 0; k--) { const d = w() * 1.5, o = 1 + 7 * r(); spawn({ layer: 0, tex: 7, x: P.x + P.lx * d + P.tx * o, y: P.y + P.ly * d + P.ty * o, z: st.base + 1 + 3 * r(), vx: P.tx * (1.5 + 2.5 * r()), vy: P.ty * (1.5 + 2.5 * r()), vz: 1 + 1.6 * r(), size: 6 + 5 * r(), grow: 1.5, life: 7 + 4 * r(), col: [0.92, 0.94, 0.96], alpha: 0.16, drag: 0.22, buoy: 0.08, wind: 1 }); }
  for (let k = owe('puff', 10); k > 0; k--) { const d = w(); spawn({ layer: 0, tex: 0, x: P.x + P.lx * d + P.tx * r() * 3, y: P.y + P.ly * d + P.ty * r() * 3, z: st.base + 0.6 + r(), vx: P.tx * 2, vy: P.ty * 2, vz: 2 + 3 * r(), size: 2 + 2.5 * r(), grow: 2, life: 1.6 + r(), col: [0.95, 0.97, 1.0], alpha: 0.35, drag: 0.8, buoy: 0.1, wind: 1 }); }
  // the haze that hangs about the whole height of it, torn off the water by its own wind and leaning out over the road: what you see of a big fall first, from far down the valley
  const E = st.edge, near = Math.hypot(cam.x - E[0], cam.y - E[1]); if (near < 420) for (let k = owe('haze', 20); k > 0; k--) { const u = r(), d = w() * (0.8 + 0.7 * (1 - u)), z = st.road - 4 + (st.lip - st.road + 2) * u * u; spawn({ layer: 0, tex: 7, x: E[0] + st.lx * d + st.tx * 2, y: E[1] + st.ly * d + st.ty * 2, z, vx: st.tx * (0.4 + 1.6 * r()), vy: st.ty * (0.4 + 1.6 * r()), vz: -2.4 + 1.6 * r(), size: 6 + 7 * r(), grow: 1.8, life: 4 + 3 * r(), col: [0.95, 0.97, 0.99], alpha: 0.30, drag: 0.35, buoy: 0.04, wind: 0.35 }); }
  if (near > 160) return;
  for (let k = owe('drift', 9); k > 0; k--) { const d = w() * 1.4; spawn({ layer: 0, tex: 7, x: E[0] + st.lx * d, y: E[1] + st.ly * d, z: st.road - 2 + 9 * r(), vx: -st.tx * (0.8 + 1.8 * r()), vy: -st.ty * (0.8 + 1.8 * r()), vz: -1.2 + r(), size: 2.4 + 2.6 * r(), grow: 1.1, life: 3 + 2 * r(), col: [0.94, 0.96, 0.98], alpha: 0.17, drag: 0.3, wind: 1 }); }
  if (near < 60) for (let k = owe('drops', 150); k > 0; k--) { const d = w() * 1.3, s = 0.6 + 2.4 * r(); spawn({ layer: 1, tex: 2, x: E[0] + st.lx * d, y: E[1] + st.ly * d, z: st.road + 5 + 5 * r(), vx: -st.tx * s, vy: -st.ty * s, vz: -9 - 5 * r(), size: 0.012 + 0.018 * r(), life: 1.1, col: [0.92, 0.95, 1.0], alpha: 0.7, gravity: 1, killBelow: st.road - 6, stretch: 1, floor: st.road - 9 }); }
}
// cam: { x, y } (east, north); spawn(p): particles.js spawn (physics-style coordinates, absolute heights)
export function stepWaterFx(st, dt, cam, spawn) {
  const F = WATER_FX, r = st.rand, P = st.plunge, g = st.impact / 15;   // g: 1 for this fall's ~15 m/s impact
  const nearFall = Math.hypot(cam.x - P.x, cam.y - P.y) < F.near;
  const along = () => (r() - 0.5) * st.width * 0.95;
  const at = (d) => ({ x: P.x + P.lx * d, y: P.y + P.ly * d });
  const owe = (k, rate) => { st.owed[k] += rate * dt; const c = Math.floor(st.owed[k]); st.owed[k] -= c; return c; };
  if (nearFall) {
    for (let k = owe('drops', F.drops * g); k > 0; k--) {
      const a = at(along()), up = (2 + 6 * r()) * g, out = (r() - 0.35) * 4, side = (r() - 0.5) * 3;
      spawn({ layer: 1, tex: 2, x: a.x, y: a.y, z: st.base + 0.2, vx: P.tx * out + P.lx * side, vy: P.ty * out + P.ly * side, vz: up,
        size: 0.025 + r() * 0.04, life: 1.6, col: [0.92, 0.95, 1.0], alpha: 0.85, gravity: 1, killBelow: st.base - 0.05, stretch: 1, floor: st.base - 1 });
      st.counts.drops++;
    }
    for (let k = owe('sheets', F.sheets * g); k > 0; k--) {
      const a = at(along()), out = (r() - 0.3) * 3;
      spawn({ layer: 0, tex: 6, x: a.x, y: a.y, z: st.base + 0.3, vx: P.tx * out, vy: P.ty * out, vz: (1.5 + 3 * r()) * g,
        size: 0.6 + r() * 0.8, grow: 1.4, life: 0.5 + 0.5 * r(), col: [0.95, 0.97, 1.0], alpha: 0.7, drag: 1.0, gravity: 0.6, stretch: 1, water: 1 });
    }
    for (let k = owe('spume', F.spume); k > 0; k--) {
      const a = at(along() * 1.05);
      spawn({ layer: 0, tex: 0, x: a.x + P.tx * (r() * 3 - 0.5), y: a.y + P.ty * (r() * 3 - 0.5), z: st.base + 0.4 + r(), vx: P.tx * 1.2, vy: P.ty * 1.2, vz: 0.9 + r(),
        size: 3 + 3 * r(), grow: 1.2, life: 3 + 2 * r(), col: [0.93, 0.95, 0.97], alpha: 0.2, drag: 0.5, buoy: 0.15, wind: 1 });
    }
    for (let k = owe('mist', F.mist); k > 0; k--) {
      const a = at(along() * 1.3), down = 1 + 2 * r();
      spawn({ layer: 0, tex: 7, x: a.x + P.tx * r() * 4, y: a.y + P.ty * r() * 4, z: st.base + 0.8 + 2 * r(), vx: P.tx * down, vy: P.ty * down, vz: 0.5 + r(),
        size: 4 + 4 * r(), grow: 0.9, life: 7 + 5 * r(), col: [0.9, 0.93, 0.96], alpha: 0.12, drag: 0.25, buoy: 0.06, wind: 1 });
      st.counts.mist++;
    }
    for (let k = owe('rings', F.rings); k > 0; k--) {
      const a = at(along()), out = 1 + 6 * r();
      spawn({ layer: 0, tex: 3, flat: 1, x: a.x + P.tx * out, y: a.y + P.ty * out, z: st.base + 0.02, size: 0.8 + r(), grow: 1.4, life: 3, col: [0.95, 0.97, 1.0], alpha: 0.3, drag: 0 });
    }
  }
  // the river breaking on its stones: a spurt now and then, low, flung on with the current, never two in step
  if (st.breakers.length && Math.hypot(cam.x - st.breakers[0].x, cam.y - st.breakers[0].y) < F.breakNear) for (let k = owe('breakers', F.breakers); k > 0; k--) {
    const b = st.breakers[Math.floor(r() * st.breakers.length)]; if (r() > b.share) continue;
    const up = 0.7 + 1.5 * r() * r(), side = () => (r() - 0.5) * 1.1;
    for (let n = 0; n < 3; n++) spawn({ layer: 1, tex: 2, x: b.x + side() * 0.5, y: b.y + side() * 0.5, z: b.z + 0.05, vx: b.vx * 0.5 + side(), vy: b.vy * 0.5 + side(), vz: up * (0.7 + 0.6 * r()),
      size: 0.014 + 0.018 * r(), life: 0.7, col: [0.92, 0.95, 1.0], alpha: 0.75, gravity: 1, killBelow: b.z - 0.05, stretch: 1, floor: b.z - 1 });
    if (r() < 0.45) spawn({ layer: 0, tex: 6, x: b.x, y: b.y, z: b.z + 0.08, vx: b.vx * 0.4 + side() * 0.4, vy: b.vy * 0.4 + side() * 0.4, vz: up * 0.8,
      size: 0.22 + 0.25 * r(), grow: 0.8, life: 0.4 + 0.25 * r(), col: [0.95, 0.97, 1.0], alpha: 0.45, drag: 1.0, gravity: 0.6, stretch: 1, water: 1 });
  }
  // the spill off the bridge's downstream edge: drops where the sheet hits the channel, a little mist
  if (st.edge.length && Math.hypot(cam.x - st.edge[0].x, cam.y - st.edge[0].y) < F.bridgeNear) {
    for (let k = owe('spill', F.spill); k > 0; k--) {
      const e = st.edge[Math.floor(r() * st.edge.length)], s = Math.min(1, e.over / 0.008);
      if (r() > s) continue;
      spawn({ layer: 1, tex: 2, x: e.x + e.ox * 0.5, y: e.y + e.oy * 0.5, z: st.downTop + 0.05, vx: e.ox * (0.5 + r()), vy: e.oy * (0.5 + r()), vz: 1 + 1.5 * r(),
        size: 0.02 + 0.02 * r(), life: 0.8, col: [0.92, 0.95, 1.0], alpha: 0.8, gravity: 1, killBelow: st.downTop - 0.05, stretch: 1, floor: st.downTop - 1 });
      if (r() < 0.15) spawn({ layer: 0, tex: 7, x: e.x + e.ox, y: e.y + e.oy, z: st.downTop + 0.3, vx: e.ox * 0.4, vy: e.oy * 0.4, vz: 0.3,
        size: 1.2 + r(), grow: 0.8, life: 3, col: [0.92, 0.94, 0.96], alpha: 0.1, drag: 0.4, wind: 1 });
    }
  }
}
