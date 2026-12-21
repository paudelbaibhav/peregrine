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

export const WATERWAY = {
  Q: 25,                                                   // m^3/s, a mountain river in the dry season's high days
  upper: { slope: 0.022, from: -178, half: 7, depth: 1.3 },// its old fall per metre (trackmesh.js), channel half width; springs at `from`
  fall: { u: -80, drop: 10, width: 15 },                   // the lip (u), its height over the pool, the sheet's width
  pool: { u: -70, r: 16, depth: 3.6 },                     // the plunge pool: centre, radius, depth in the middle
  reach: { half: 11, depth: 1.8, rise: 0.03 },             // from the pool to the bridge; surface `rise` over the bridge
  spill: 0.40,                                             // m down from the deck's river to the channel below it
  down: { slope: 0.006, half: 9, depth: 1.5 },
  pond: { u0: 115, u1: 245, half: 52, depth: 3.2, field: 36, fade: 42, from: 92 },
  outlet: { u1: 280 },
  bank: 0.25,                                              // land rise per metre beyond a channel's edge
};

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The river's frame, from trackmesh.js riverPath (points every 10 m). at(u): the point, its downstream direction
// (tx, ty) and its left (lx, ly). locate(x, y): { u, d } of the nearest point on the river's centre line.
export function riverFrame(track) {
  const R = riverPath(track), pts = R.pts;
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
  function locate(x, y, reach = 4) {
    const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = null, bd = Infinity;
    const seen = new Set();
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
      if (seen.has(k)) continue; seen.add(k);
      const s = seg[k], px = x - s.a.x, py = y - s.a.y, t = clamp(px * s.dx + py * s.dy, 0, s.L);
      const ex = px - s.dx * t, ey = py - s.dy * t, d2 = ex * ex + ey * ey;
      if (d2 < bd) { bd = d2; best = { u: s.a.u + 10 * (t / s.L), d: -ex * s.dy + ey * s.dx }; }
    }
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
  const oldRiver = (u) => M.h - 0.005 - 0.008 * (u - 13);   // the river as it was (water.js before), from the outlet on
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
    if (u <= 14) return level;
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
    else if (u > 14 && u < W.pond.u0) { white = 0.8 * Math.exp(-(u - 14) / 16); v *= 1 + 1.2 * Math.exp(-(u - 14) / 20); }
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
    const { u, d } = at, ad = Math.abs(d), keep = sm(22, 40, offRoad(x, y));   // 0 near any road: left as it was
    if (keep <= 0) return h;
    let out = h;
    // 1. the upper river's rock shelf: the valley floor raised to the stream's banks, ending in the cliff at the lip
    if (u < W.fall.u + 2.5 && u > W.upper.from) {
      const S = surface(Math.min(u, W.fall.u)), c = W.upper;
      const bankTop = S + 0.35 + W.bank * Math.max(0, ad - c.half);
      const shelf = Math.min(bankTop, S + 5.5);              // the shelf's own floor, then the old valley side takes over
      const w = (1 - sm(32, 58, ad)) * (1 - sm(W.fall.u - 1, W.fall.u + 2.5, u)) * sm(W.upper.from, W.upper.from + 18, u);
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
      if (ad < c.half + 14) out = Math.min(out, lerp(out, Math.max(bed, S - c.depth), w));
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
  // the open meadow round the pond (kept clear of trees so the water shows from the mountain road)
  function meadow(x, y) {
    const at = F.locate(x, y); if (!at) return false;
    return at.u > P.u0 - 15 && at.u < W.outlet.u1 && pondEdge(at.u, at.d) < P.field * 0.8;
  }

  return { W, frame: F, M, offRoad, level, reachTop, lipLevel, downTop, pondLevel, outLevel, surface, channel, flow, pondRho, pondEdge, shapeLand, wet, meadow };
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
  return out;
}
