// The water at the river crossing, as one system (his calls on Dec 21: "a waterfall a little behind the river... the
// old bridge almost drowned, water flowing above the wooden bridge from the waterfall... then the waterfall makes a
// river and mixes into a big pond, an open field with a big river, seen from the mountainside"; "splashes but no
// slip"; "increase the amount of water flow"; the flow runs from the waterfall toward the pond).
// Plain maths, no three.js, so the game, the land tool and the tests share it. Coordinates: x east, y north, heights
// in metres above the sea (as trackmesh.js). The river's own frame: u = metres downstream of the road's centre line
// along the river (trackmesh.js riverPath), d = metres to the river's left (inside the loop is upstream).
//
// From upstream to downstream:
//   upper river   u < fall.u: a mountain stream on a rock shelf 10 m above the valley floor (a knickpoint: the valley
//                 floor steps down where a harder rock band crosses it), 2 m/s
//   the fall      over the shelf's lip at fall.u, a free-falling sheet 15 m wide into a plunge pool (waterfall.js)
//   the reach     the pool's water backed up behind the old bridge, slow and almost flat
//   the bridge    the river stands just over the deck's lowest planks (track.js BRIDGE) and spills across the deck and
//                 off its downstream edge, dropping `spill` m into the channel below
//   down river    a quicker channel, white water off the bridge, into...
//   the pond      a big still pond in an open field (the gorge walls laid back into meadow), 130 m long
//   the outlet    out of the pond over a gravel bar, a short rapid, and back into the old river
// Flow is one discharge all the way (Q), so how fast it runs follows from each part's width and depth (v = Q / A).
import { riverPath } from './trackmesh.js';

// Dec 21, his drive: he passed the crossing four or five times and never saw the waterfall (it stood 80 m up the left,
// behind trees). His call: the waterfall close on the RIGHT, set back a little, the pond on the LEFT, the flow from the
// waterfall to the pond, fast and high, the river over the old bridge. So the water now runs the other way along the
// old river's line (dir -1: upstream is outside the loop, to the right of the road), the fall is 40 m off the road, and
// the pond sits inside the loop, sized to the room there (the mountain road climbs past 50-80 m further in).
export const WATERWAY = {
  dir: -1,                                                 // +1: the old way (falls inside the loop); -1: flipped (falls to the right)
  Q: 52,                                                   // m^3/s: high water (his "fast, high-flowing river")
  upper: { slope: 0.016, from: -235, half: 7.5, depth: 1.4, ramp: 75 },   // the stream on its shelf; springs at `from`, the shelf rising over `ramp` m
  fall: { u: -44, drop: 10, width: 17 },                    // the lip (u), its height over the pool, the sheet's width
  pool: { u: -35, r: 12, depth: 3.4 },                     // the plunge pool: centre, radius, depth in the middle
  reach: { half: 12, depth: 1.9, rise: 0.05 },             // from the pool to the bridge; surface `rise` over the bridge
  spill: 0.45,                                             // m down from the deck's river to the channel below it
  down: { slope: 0.006, half: 9, depth: 1.5 },
  pond: { u0: 60, u1: 182, half: 31, depth: 3.0, field: 18, fade: 20, from: 46 },
  outlet: { u1: 197 },
  bank: 0.25,                                              // land rise per metre beyond a channel's edge
  keepPool: [3.5, 10],                                      // m off a road's boundary where the pool's shaping fades in (the rest: 22-40)
};

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The river's frame, from trackmesh.js riverPath (points every 10 m). at(u): the point, its downstream direction
// (tx, ty) and its left (lx, ly). locate(x, y): { u, d } of the nearest point on the river's centre line.
export function riverFrame(track) {
  const R = riverPath(track), S = WATERWAY.dir < 0 ? -1 : 1;
  // flipped: the same line walked the other way (u -> -u, left -> right)
  const pts = S > 0 ? R.pts : R.pts.slice().reverse().map((p) => ({ ...p, u: -p.u }));
  const seg = pts.slice(0, -1).map((a, k) => { const b = pts[k + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); return { a, b, dx: dx / L, dy: dy / L, L }; });
  function at(u) {
    const f = clamp((u - pts[0].u) / 10, 0, pts.length - 1.0001), k = Math.floor(f), t = f - k, s = seg[Math.min(k, seg.length - 1)];
    const x = lerp(pts[k].x, pts[k + 1].x, t), y = lerp(pts[k].y, pts[k + 1].y, t);
    // the direction eases over the last 3 m of a segment into the next one, so rows across the river never cross
    const s2 = seg[Math.min(k + 1, seg.length - 1)], w = 0.5 * sm(0.7, 1.0, t);
    const s0 = seg[Math.max(k - 1, 0)], w0 = 0.5 * (1 - sm(0, 0.3, t));
    const tx = s.dx + (s2.dx - s.dx) * w + (s0.dx - s.dx) * w0, ty = s.dy + (s2.dy - s.dy) * w + (s0.dy - s.dy) * w0, l = Math.hypot(tx, ty);
    return { x, y, u, tx: tx / l, ty: ty / l, lx: -ty / l, ly: tx / l };
  }
  const H = 20, hash = new Map();
  seg.forEach((s, k) => { for (let t = 0; t <= 1; t += 0.5) { const key = Math.floor(lerp(s.a.x, s.b.x, t) / H) + ',' + Math.floor(lerp(s.a.y, s.b.y, t) / H); (hash.get(key) || hash.set(key, []).get(key)).push(k); } });
  // the pieces of the line that can be the nearest to anywhere in a cell, worked out once a cell (Dec 22: this ran a million times at load)
  const memo = new Map(), rad = H * Math.SQRT1_2 + 1e-6;
  const away = (s, x, y) => { const px = x - s.a.x, py = y - s.a.y, t = clamp(px * s.dx + py * s.dy, 0, s.L); return Math.hypot(px - s.dx * t, py - s.dy * t); };
  function round(cx, cy, reach) {
    const L = new Set(); for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) L.add(k);
    const l = [...L], d = l.map((k) => away(seg[k], (cx + 0.5) * H, (cy + 0.5) * H)), least = Math.min(...d);
    return l.filter((_, n) => d[n] <= least + 2 * rad).map((k) => seg[k]);
  }
  function locate(x, y, reach = 4) {
    const cx = Math.floor(x / H), cy = Math.floor(y / H), kk = (cx + 50000) * 1600000 + (cy + 50000) * 16 + reach; let L = memo.get(kk); if (!L) memo.set(kk, (L = round(cx, cy, reach)));
    if (!L.length) return null;
    let near = null, bt = 0, bx = 0, by = 0, bd = Infinity;
    for (const s of L) {
      const px = x - s.a.x, py = y - s.a.y, t = clamp(px * s.dx + py * s.dy, 0, s.L);
      const ex = px - s.dx * t, ey = py - s.dy * t, d2 = ex * ex + ey * ey;
      if (d2 < bd) { bd = d2; near = s; bt = t; bx = ex; by = ey; }
    }
    const best = near && { u: near.a.u + 10 * (bt / near.L), d: -bx * near.dy + by * near.dx };
    return best;            // null: further than reach * H from the river
  }
  return { at, locate, pts, ford: R.ford };
}

// Everything about the water, worked out once per track.
export function makeWaterway(track) {
  const W = WATERWAY, F = riverFrame(track), M = track.points[track.river.i];
  const level = track.river.level ?? M.h;        // the river at the bridge: the deck's lowest planks + BRIDGE.over
  const reachTop = level + W.reach.rise;         // the reach and the pool (slow water barely falls)
  const lipLevel = reachTop + W.fall.drop;
  const downTop = level - W.spill;               // the channel under the bridge's downstream edge
  const pondLevel = downTop - W.down.slope * (W.pond.u0 - 14);
  // the river as it was (water.js before), from the outlet on; flipped, the pond's outlet runs out into a short gully
  const oldRiver = W.dir < 0 ? (u) => pondLevel - 0.8 - 0.012 * (u - W.outlet.u1) : (u) => M.h - 0.005 - 0.008 * (u - 13);
  const outLevel = oldRiver(W.outlet.u1);
  // metres from a spot to the nearest road's boundary line (its wall), for keeping every change well off the road
  const RH = 24, rhash = new Map();
  track.points.forEach((q, k) => { if (k % 2) return; const key = Math.floor(q.x / RH) + ',' + Math.floor(q.y / RH); (rhash.get(key) || rhash.set(key, []).get(key)).push(q); });
  function offRoad(x, y) {
    const cx = Math.floor(x / RH), cy = Math.floor(y / RH); let best = 99;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const q of rhash.get((cx + a) + ',' + (cy + b)) || [])
      best = Math.min(best, Math.hypot(q.x - x, q.y - y) - Math.max(q.wallL ?? q.wall, q.wallR ?? q.wall));
    return best;
  }

  // the water's surface (m above the sea) at u along the river's centre line
  function surface(u) {
    if (u < W.fall.u) return lipLevel + W.upper.slope * (W.fall.u - u);
    if (u <= -14) return lerp(reachTop, level, sm(-40, -14, u));
    if (u <= 10) return level;
    // (Dec 21: no bridge, no step under it) a riffle carries the river down to the channel below the ford
    if (u <= 26) return lerp(level, downTop - W.down.slope * (u - 14), sm(10, 26, u));
    if (u <= W.pond.u0) return downTop - W.down.slope * (u - 14);
    if (u <= W.pond.u1) return pondLevel;
    if (u <= W.outlet.u1) return lerp(pondLevel, outLevel, sm(W.pond.u1, W.outlet.u1, u) * 0.85 + (u - W.pond.u1) / (W.outlet.u1 - W.pond.u1) * 0.15);
    return oldRiver(u);
  }

  // the pond's outline: a rounded oblong along the river with a slow wobble (no lake is an ellipse), rho < 1 inside
  const P = W.pond, pc = (P.u0 + P.u1) / 2, pa = (P.u1 - P.u0) / 2;
  const wob = (u, d) => 1 + 0.07 * Math.sin(u / 17 + 1.3) + 0.05 * Math.sin(d / 11 - u / 29) + 0.04 * Math.sin((u + d) / 7.3);
  function pondRho(u, d) {
    const a = (u - pc) / pa, b = (d - 4 * Math.sin((u - pc) / 40)) / P.half;   // the far bank swings a little
    return Math.pow(Math.pow(Math.abs(a), 2.6) + Math.pow(Math.abs(b), 2.2), 1 / 2.4) / wob(u, d);
  }
  // metres past the pond's shore (negative inside), roughly: the outline's radius scales with the distance to it
  function pondEdge(u, d) { const r = pondRho(u, d); return (r - 1) * Math.min(pa, P.half) * 0.9; }

  // the channel's half width and depth at u (the bed is a rounded trough, the bank rises beyond it)
  function channel(u) {
    if (u < W.fall.u) return { half: W.upper.half, depth: W.upper.depth };
    if (u < -14) { const pool = 1 - sm(W.pool.r * 0.6, W.pool.r * 1.15, Math.abs(u - W.pool.u)); return { half: lerp(W.reach.half, W.pool.r, pool), depth: lerp(W.reach.depth, W.pool.depth, pool) }; }
    if (u <= 14) return { half: 13, depth: 1.6 };
    if (u < W.pond.u0) return { half: W.down.half, depth: W.down.depth };
    return { half: W.down.half, depth: W.down.depth };
  }

  // how fast the water runs (m/s) and how much white water it carries (0..1) at a spot
  function flow(u, d) {
    const c = channel(u), depthHere = Math.max(0.3, c.depth * (1 - (d / Math.max(c.half, 1)) ** 2));
    let v = W.Q / (2 * c.half * c.depth * 0.66);            // mean speed in the trough (2/3 of a box's area)
    v *= clamp(depthHere / (c.depth * 0.66), 0.35, 1.4) ** 0.67;   // Manning: faster where deeper (v ~ h^2/3)
    let white = 0;
    if (u < W.fall.u) white = 0.12 + 0.3 * sm(W.fall.u - 6, W.fall.u, u);                     // a rocky stream, frothing at the lip
    else if (u < -14) { const r = Math.hypot(u - (W.fall.u + 4.5), d); white = 0.95 * Math.exp(-r / 9) + 0.25 * Math.exp(-Math.max(0, u - W.fall.u) / 30); v *= 1 + 1.8 * Math.exp(-r / 7); }
    else if (u > 8 && u < W.pond.u0) { const r = Math.exp(-(((u - 18) / 9) ** 2)); white = Math.max(0.75 * r, 0.6 * Math.exp(-Math.max(0, u - 18) / 18)); v *= 1 + 1.3 * r + 0.5 * Math.exp(-Math.max(0, u - 18) / 20); }   // the riffle below the ford
    // Dec 21 (his drive: "the river is not flowing at all"): the reach and the channel are never glassy: a run of
    // broken water all the way, thicker in mid-stream and where it is quick, so the streaks show it moving
    if (u >= -40 && u < W.pond.u0) { const mid = Math.exp(-((d / Math.max(4, channel(u).half * 0.7)) ** 2)); white = Math.max(white, 0.16 + 0.22 * mid); v *= 1 + 0.25 * mid; }
    // (Dec 21) over the ford's gravel bar the shallow water breaks into ripples and little standing waves
    if (Math.abs(u) < 16) { const bar = 1 - sm(9, 16, Math.abs(u)); white = Math.max(white, 0.42 * bar); v *= 1 + 0.35 * bar; }
    if (u >= W.pond.u0 - 8 && u <= W.pond.u1 + 4) {          // the pond: the inflow's jet fanning out, slow everywhere else
      const jet = Math.exp(-((d / (8 + 0.25 * Math.max(0, u - W.pond.u0))) ** 2)) * Math.exp(-Math.max(0, u - W.pond.u0) / 45);
      const out = Math.exp(-((d / 10) ** 2)) * sm(W.pond.u1 - 35, W.pond.u1, u);
      v = lerp(v, 0.06 + 1.1 * jet + 0.7 * out, sm(W.pond.u0 - 8, W.pond.u0 + 6, u));
      white *= 1 - sm(W.pond.u0 - 4, W.pond.u0 + 20, u);
    }
    if (u > W.pond.u1 && u < W.outlet.u1 + 20) {           // over the gravel bar and down the rapid
      const r = sm(W.pond.u1, W.pond.u1 + 10, u) * (1 - sm(W.outlet.u1, W.outlet.u1 + 20, u));
      v = Math.max(v, 0.6 + 2.2 * r); white = Math.max(white, 0.55 * r);
    }
    return { v, white: clamp(white, 0, 1) };
  }

  // The land, shaped for the water (tools/edges/shape_land.mjs calls this on every 4 m land point after its own shaping):
  // h = the land there (m above the sea); returns the new height. It only works well away from the road: the shelf,
  // the pool and the pond are all more than 20 m off the road's edge, and the bridge's own banks stay as they were.
  function shapeLand(x, y, h) {
    const at = F.locate(x, y); if (!at) return h;
    const { u, d } = at, ad = Math.abs(d), off = offRoad(x, y), keep = sm(22, 40, off);   // 0 near any road: left as it was
    const keepPool = sm(W.keepPool[0], W.keepPool[1], off);  // the plunge pool may come nearer (the fall stands close to the road)
    if (keep <= 0 && keepPool <= 0) return h;
    let out = h, poolCut = null;
    // 1. the upper river's rock shelf: the valley floor raised to the stream's banks, ending in the cliff at the lip
    if (u < W.fall.u + 2.5 && u > W.upper.from) {
      const S = surface(Math.min(u, W.fall.u)), c = W.upper;
      const bankTop = S + 0.35 + W.bank * Math.max(0, ad - c.half);
      const shelf = Math.min(bankTop, S + 5.5);              // the shelf's own floor, then the old valley side takes over
      const w = (1 - sm(32, 58, ad)) * (1 - sm(W.fall.u - 1, W.fall.u + 2.5, u)) * sm(W.upper.from, W.upper.from + (W.upper.ramp || 18), u);
      out = Math.max(out, lerp(out, shelf, w));
      if (ad < c.half + 1 && u < W.fall.u + 0.5) {           // the stream's own trough cut into it
        const bed = S - c.depth * (1 - (ad / (c.half + 1)) ** 2) - 0.05;
        out = Math.min(out, lerp(out, bed, sm(W.upper.from, W.upper.from + 10, u)));
      }
    }
    // 2. the plunge pool and the reach down to the bridge (cut down only, never near the bridge's banks)
    if (u >= W.fall.u - 0.5 && u <= -20) {
      const c = channel(u), S = surface(u);
      const bed = S - c.depth * Math.max(0, 1 - (ad / c.half) ** 2) + W.bank * Math.max(0, ad - c.half) * 1.4;
      const w = (1 - sm(-26, -20, u));
      if (ad < c.half + 14) { const cut = Math.min(out, lerp(out, Math.max(bed, S - c.depth), w)); out = lerp(out, cut, keep > 0 ? 1 : 0); poolCut = cut; }
    }
    // 3. the channel below the bridge, down to the pond
    if (u >= 20 && u <= W.pond.u0 + 10) {
      const c = channel(u), S = surface(u), bed = S - c.depth * Math.max(0, 1 - (ad / c.half) ** 2) + W.bank * Math.max(0, ad - c.half) * 1.3;
      if (ad < c.half + 10) out = Math.min(out, lerp(out, bed, sm(20, 26, u)));
    }
    // 4. the pond, and the open field round it: the gorge's walls laid back into a gentle meadow
    if (u > P.from && u < W.outlet.u1 + 60) {
      const e = pondEdge(u, d);
      const ends = sm(P.from, P.u0 - 2, u) * (1 - sm(W.outlet.u1 + 10, W.outlet.u1 + 60, u));
      if (e < 0) {
        const depth = 0.12 + P.depth * Math.pow(clamp(-e / 26, 0, 1), 0.75);
        out = Math.min(out, pondLevel - depth);
      } else {
        const field = pondLevel + 0.3 + 0.045 * e + 0.0012 * e * e;     // a shelving shore, then a meadow rising gently
        const w = (1 - sm(P.field, P.field + P.fade, e)) * ends;
        out = Math.min(out, lerp(out, Math.min(out, field), w));
      }
    }
    // 5. the outlet: a gravel bar and the rapid back into the old channel
    if (u > W.pond.u1 - 5 && u < W.outlet.u1 + 25) {
      const S = surface(u), half = 10, bed = S - 1.1 * Math.max(0, 1 - (ad / half) ** 2) + W.bank * Math.max(0, ad - half);
      if (ad < half + 8) out = Math.min(out, bed);
    }
    if (poolCut !== null && keep < 1) return Math.min(lerp(h, out, keep), lerp(h, poolCut, keepPool));
    return lerp(h, out, keep);
  }

  // where the water stands (for the trees, the farms, the plants): true within `pad` m of open water
  function wet(x, y, pad = 0) {
    const at = F.locate(x, y); if (!at) return false;
    const { u, d } = at, ad = Math.abs(d);
    if (u > W.pond.u0 - 10 && u < W.pond.u1 + 10 && pondEdge(u, d) < pad) return true;
    if (u > W.upper.from && u < W.pond.u0) return ad < channel(u).half + pad;
    if (u >= W.pond.u1 && u < W.outlet.u1 + 20) return ad < 10 + pad;
    return false;
  }
  // the water's surface over a spot, or null where there is none (edgekit.js: the river stones must stand out of it)
  function waterOver(x, y) { return wet(x, y) ? surface(F.locate(x, y).u) : null; }
  // the open meadow round the pond (kept clear of trees so the water shows from the mountain road)
  function meadow(x, y) {
    const at = F.locate(x, y); if (!at) return false;
    // (Dec 21) and the fall itself: kept open between it and the road, so it shows as you cross
    if (at.u > W.fall.u - 10 && at.u < -10 && Math.abs(at.d) < W.fall.width / 2 + 12) return true;
    return at.u > P.u0 - 15 && at.u < W.outlet.u1 && pondEdge(at.u, at.d) < P.field * 0.8;
  }

  // Dec 21 (his "shallow pools" and "leftover puddles"): water left standing in hollows beside the crossing, off the
  // road, past its boundary. Each { u, d, r, level }: a few metres across, its edge wherever the land rises out of it
  const pools = [];
  { let k = 0; const rnd = () => { const x = Math.sin(++k * 47.31 + 3.7) * 43758.5453; return x - Math.floor(x); };
    for (let tries = 0; tries < 400 && pools.length < 9; tries++) {
      const u = -40 + 110 * rnd(), d = (rnd() < 0.5 ? -1 : 1) * (channel(u).half + 6 + 26 * rnd()), a = F.at(u), x = a.x + a.lx * d, y = a.y + a.ly * d;
      if (offRoad(x, y) < 4 || pools.some((p) => Math.hypot(p.x - x, p.y - y) < 14)) continue;
      pools.push({ u, d, x, y, r: 3.5 + 4 * rnd() });
    } }
  return { W, up: W.dir < 0 ? -1 : 1, pools, frame: F, M, offRoad, level, reachTop, lipLevel, downTop, pondLevel, outLevel, surface, channel, flow, pondRho, pondEdge, shapeLand, wet, waterOver, meadow };
}

// Boulders that dress the water, from his scanned stones (edges/rocks, drawn by the rock kit, edgekitmat.js): the lip
// either side of the fall and along the shelf's rim, blocks fallen at the cliff's foot, the plunge pool's rim, the
// stream's banks and a few stones in it, a flood's driftwood against the bridge's upstream side, the gravel bar at the
// pond's outlet and a few on the pond's shore. rocks: edges/rocks/rocks.json .rocks; height(x, y): the land.
// Returns pieces as edgekit.js placeKit does: { model, x, y, z (foot, sunk), yaw, sx, sy, sz }.
export function waterRocks(track, rocks, height, way = makeWaterway(track)) {
  const W = way.W, F = way.frame, out = [], SINK = 0.25;
  const boulders = Object.entries(rocks).filter(([, r]) => r.kind === 'boulder'), logs = Object.entries(rocks).filter(([, r]) => r.kind === 'log');
  if (!boulders.length) return out;
  let k = 0;
  const rnd = (a, b) => { const x = Math.sin(++k * 12.9898 + 78.233) * 43758.5453; return a + (b - a) * (x - Math.floor(x)); };
  const put = (u, d, H, list = boulders, sink = SINK) => {
    const a = F.at(u), x = a.x + a.lx * d, y = a.y + a.ly * d;
    if (way.offRoad(x, y) < 1.5) return;                       // never inside or on a road's boundary
    const [name, r] = list[Math.floor(rnd(0, list.length - 1e-9))];
    const sz = H / (r.size[2] * (1 - sink)), sc = sz * rnd(0.85, 1.2);
    out.push({ model: name, x, y, z: height(x, y) - sink * r.size[2] * sz, yaw: rnd(0, Math.PI * 2), sx: sc, sy: sc, sz });
  };
  const half = W.fall.width / 2, lip = W.fall.u;
  for (const s of [1, -1]) {
    for (let j = 0; j < 4; j++) put(lip + rnd(-3.2, -1.2), s * (half + 0.6 + j * 1.8 + rnd(0, 0.8)), rnd(1.4, 2.6));          // framing the fall
    for (let d = half + 8; d < 34; d += rnd(3.5, 6)) put(lip + rnd(-2.4, -1.0), s * d, rnd(0.9, 1.8));                        // along the rim
    for (let d = half - 1; d < 28; d += rnd(3, 5.5)) put(lip + rnd(2.0, 4.5), s * d, rnd(1.8, 3.6));                         // fallen blocks at the foot
    for (let j = 0; j < 5; j++) { const ang = rnd(0.25, 1.35) * s, r0 = W.pool.r + rnd(-1, 2.5); put(W.pool.u + Math.cos(ang) * r0 * 0.9, Math.sin(ang) * r0, rnd(0.9, 2.2)); }
    for (let u = W.upper.from + 6; u < lip - 6; u += rnd(6, 11)) put(u, s * (W.upper.half + rnd(0.2, 2.2)), rnd(0.6, 1.5));  // the stream's banks
    for (let j = 0; j < 4; j++) put(W.pond.u1 + rnd(-1, 16), s * rnd(2, 10), rnd(0.35, 0.9), boulders, 0.35);               // the outlet's gravel bar
  }
  for (let u = W.upper.from + 9; u < lip - 8; u += rnd(9, 16)) put(u, rnd(-4, 4), rnd(0.35, 0.8), boulders, 0.4);             // stones in the stream
  for (let j = 0; j < 9; j++) {                                                                                               // the pond's shore
    const u = rnd(W.pond.u0 + 10, W.pond.u1 - 10), s = rnd(0, 1) < 0.5 ? 1 : -1;
    let d = s * W.pond.half * 0.5; for (let t = 0; t < 30 && way.pondEdge(u, d) < 0.5; t++) d += s * 1.5;
    put(u, d, rnd(0.5, 1.3));
  }
  if (logs.length) for (let j = 0; j < 3; j++) put(-14.8 - rnd(0, 1.5), rnd(-11, 11), rnd(0.25, 0.4), logs, 0.3);             // driftwood on the bridge
  // Dec 21 (his "more stones" at the crossing): stones breaking the water in the reach and below the bridge, and
  // along both banks right by the road, wet to their tops
  for (let u = -30; u < -16; u += rnd(2.5, 4.5)) put(u, rnd(-9, 9), rnd(0.35, 0.9), boulders, 0.45);
  for (let u = 16; u < 60; u += rnd(2.5, 4.5)) put(u, rnd(-7, 7), rnd(0.35, 1.1), boulders, 0.45);
  for (const s of [1, -1]) for (let u = -34; u < 50; u += rnd(3, 6)) if (Math.abs(u) > 15) put(u, s * (way.channel(u).half + rnd(0.3, 3.5)), rnd(0.5, 1.4));
  return out;
}
