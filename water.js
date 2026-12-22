// The water at the river crossing, as plain geometry (no Three.js, so the tests can check it in Node). The plan of the
// whole water system (levels, flow, the land shaped for it) is waterway.js; watermat.js and waterfall.js draw it.
// Pieces, all drawn with one water material (watermat.js) except the falling sheets (waterfall.js):
// - the corridor: the water on the road and on the old bridge's deck. Its depth on the road is exactly the depth the
//   physics uses (track.js, points[i].water), so what you see is what you drive in.
// - the river: from its spring on the rock shelf, over the waterfall's lip, through the plunge pool and the reach to
//   the bridge, and from below the bridge down into the pond, out over the gravel bar and away down the old river.
// - the falls: the waterfall's sheet (and its thinner veil) and the curtain spilling off the bridge's downstream edge.
// Each water vertex carries: depth (m of water over the ground there), flow (direction east/north and speed m/s) and
// aux (white water amount, 1 = river / 0 = road sheet, 1 = still pond water).
import { BASE } from './trackmesh.js';
import { BRIDGE } from './track.js';
import { makeWaterway } from './waterway.js';
import { riverGrid, riverAt, riverShare } from './riverflow.js';

export const WATER_LOOK = {
  half: 13,               // m: the river's piece stops this far either side of the road's centre (the corridor takes over)
  relFrom: -26, relTo: 96, // m round the lap from the river: where the corridor is drawn
  step: 2.5,              // the river's grid (m)
  margin: 9,              // m of river grid past the water's edge on each side (the land clips it)
  fine: 0.45, fineTo: 78,  // m: a finer grid from the falls to here, for the standing waves (riverflow.js)
};

const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const vergeSink = (q, d) => (Math.abs(d) > q.width / 2 + 0.01 ? (q.ford ? 0.5 : 0.02) : 0);   // as road.js draws it

function piece(name) { return { name, pos: [], depth: [], flow: [], aux: [], wave: [], idx: [] }; }
const cache = new WeakMap();
export const wayOf = (track) => { if (!cache.has(track)) cache.set(track, makeWaterway(track)); return cache.get(track); };

// ---------------------------------------------------------------- water on the road and the bridge's deck
export function buildCorridor(track) {
  const P = track.points, n = P.length, R = track.river, L = WATER_LOOK, way = wayOf(track);
  const p = piece('water-road'), rows = [];
  for (let rel = L.relFrom; rel <= L.relTo; rel++) {
    const q = P[(R.i + rel + n) % n], hw = q.width / 2;
    const cols = [-q.wall, -hw - 0.6, -hw - 0.25, -hw, -hw / 2, 0, hw / 2, hw, hw + 0.25, hw + 0.6, q.wall];
    const nx = -Math.sin(q.heading), ny = Math.cos(q.heading), tx = Math.cos(q.heading), ty = Math.sin(q.heading);
    const onDeck = Math.abs(rel) <= BRIDGE.half;                 // the old bridge: its deck runs wall to wall
    const poolW = 1 - sm((Math.abs(rel) - 14) / 10);             // the river's own crossing: full within 14 m, gone by 24 m
    const down = q.grade > 0 ? -1 : 1;                           // the road's sheet runs downhill, toward the river
    const row = [];
    for (const d of cols) {
      const road = roadH(q, d), sink = onDeck ? 0 : vergeSink(q, d), ground = road - sink;
      const wet = sm(q.water / 0.004);
      // (Dec 21: the sunk verges along the ford no longer fill to the brim, which read as long blue canals; a thin film
      // on the road and verge, breaking into puddles in the shader)
      let surf = ground + (onDeck ? sink : 0) * wet + q.water * wet;
      let speed = 0.32 * wet + (sink > 0.1 ? 0.35 * wet : 0);
      let white = 0;
      if (onDeck) {
        // across the deck: the river pours over from the upstream edge (left) to the downstream edge (right), quicker
        // and whiter toward the drop (a sheet over a broad weir speeds up to its brink)
        const over = Math.max(0, way.level - road), toBrink = (q.wall - way.up * d) / (2 * q.wall);   // (way.up: which side is upstream)
        if (over > 0.0005) { speed = 0.5 + 0.9 * toBrink; white = 0.08 + 0.45 * sm((toBrink - 0.6) / 0.4) * Math.min(1, over / 0.008); }
      } else if (sink > 0.01) {                                  // off the road, the river's level wins where it is higher
        const pool = d * way.up > 0 ? way.level : way.downTop;   // upstream side: the reach's level; the other: below the bridge
        const ps = ground + Math.max(0, pool - ground) * poolW;
        if (ps > surf) { surf = ps; speed = Math.max(speed, 0.6 * poolW); }
      }
      // flow: along the road (downhill) on the sheet, across it (to the outside, downstream) at the crossing
      const cross = onDeck ? 1 : poolW;
      const fx = tx * down * (1 - cross) + (-nx * way.up) * cross, fy = ty * down * (1 - cross) + (-ny * way.up) * cross, fl = Math.hypot(fx, fy) || 1;
      row.push(p.pos.length / 3);
      p.pos.push(q.x + nx * d, surf - BASE, -(q.y + ny * d));
      p.depth.push(surf - ground);
      p.flow.push(fx / fl, fy / fl, speed);
      p.aux.push(Math.max(white, 0.25 * poolW * (sink > 0.1 ? 1 : 0)), 0, 0);
    }
    rows.push(row);
  }
  for (let r = 0; r < rows.length - 1; r++) {
    const a = rows[r], b = rows[r + 1];
    for (let c = 0; c < a.length - 1; c++) p.idx.push(a[c], b[c], a[c + 1], a[c + 1], b[c], b[c + 1]);
  }
  return p;
}

// ---------------------------------------------------------------- the river and the pond
// surface height (m above sea level) at u metres downstream of the road's centre line
export function riverSurface(track, u) { return wayOf(track).surface(u); }

// the water's own surface near the lip: it draws down as it speeds up to the brink (to about the critical depth)
export function lipDrawdown(way, u) { const W = way.W; return -0.32 * sm((u - (W.fall.u - 4)) / 4) ** 1.5; }

// river: the baked current (riverflow.js readRiver), or null: then the river is flat and flows by waterway.js alone
export function buildRiver(track, heightAt, river = null) {
  const L = WATER_LOOK, way = wayOf(track), W = way.W, F = way.frame, p = piece('water-river'), G = river ? riverGrid(way) : null;
  // half the strip's width at u: the channel, or the pond's outline, plus a margin the land clips (whole grid steps)
  const across = (u) => {
    let half = way.channel(u).half + L.margin;
    if (u > W.pond.u0 - 20 && u < W.pond.u1 + 20) half = Math.max(half, W.pond.half * 1.25 + L.margin);
    return Math.min(half, 80);
  };
  const strip = (us, surfaceOf, step = L.step, dry = null) => {
    const rows = [];
    for (const u of us) {
      const a = F.at(u), S = surfaceOf(u), cols = Math.ceil(across(u) / step);
      const still = u > W.pond.u0 + 6 && u < W.pond.u1 - 6 ? 1 : 0;
      const row = [];
      for (let c = -cols; c <= cols; c++) {
        const d = c * step, x = a.x + a.lx * d, y = a.y + a.ly * d;
        let depth = Math.max(-1, Math.min(5, S - heightAt(x, y)));
        // (Dec 22) at the lip the stream is no wider than the falls: past them the land drops away, and its sheet hung in the air
        if (u > W.fall.u - 14 && u <= W.fall.u + 0.02 && Math.abs(d) > W.fall.width / 2 + 0.6) depth = -1;
        const f = way.flow(u, d);
        // in the pond the water fans out from the inflow and gathers again toward the outlet
        let fx = a.tx, fy = a.ty;
        if (u > W.pond.u0 - 5 && u < W.pond.u1 + 5) {
          const lat = 0.35 * Math.tanh(d / 25) * (u < (W.pond.u0 + W.pond.u1) / 2 ? 1 : -1) * Math.sin(Math.PI * (u - W.pond.u0) / (W.pond.u1 - W.pond.u0));
          fx += a.lx * lat; fy += a.ly * lat; const l = Math.hypot(fx, fy); fx /= l; fy /= l;
        }
        row.push(p.pos.length / 3);
        p.pos.push(x, S - BASE, -y);
        p.depth.push(depth);
        p.flow.push(fx, fy, f.v * Math.min(1, Math.max(0, depth) / 0.4 + 0.25));
        p.aux.push(f.white, 1, still);
        // the baked river: how much of it counts here, and the height of its waves' two parts (watermat.js)
        if (G) { const [X, Y] = G.toGrid(x, y), k = riverShare(X, Y); p.wave.push(k, k && riverAt(river, 8, X, Y), k && riverAt(river, 9, X, Y)); } else p.wave.push(0, 0, 0);
      }
      rows.push(row);
    }
    for (let k = 0; k < rows.length - 1; k++) {
      const a = rows[k], b = rows[k + 1], off = (b.length - a.length) / 2;
      if (off === 0) { for (let c = 0; c < a.length - 1; c++) if (!dry || Math.max(p.depth[a[c]], p.depth[b[c]], p.depth[a[c + 1]], p.depth[b[c + 1]]) > dry) p.idx.push(a[c], b[c], a[c + 1], a[c + 1], b[c], b[c + 1]); continue; }
      // rows of different widths: join the common middle, then fan the extra columns of the wider row onto the end ones
      const [lo, hi, flip] = off > 0 ? [a, b, false] : [b, a, true], o = Math.abs(off);
      const tri = (i, j, k2) => (flip ? p.idx.push(i, k2, j) : p.idx.push(i, j, k2));
      for (let c = 0; c < lo.length - 1; c++) { tri(lo[c], hi[c + o], lo[c + 1]); tri(lo[c + 1], hi[c + o], hi[c + o + 1]); }
      for (let c = 0; c < o; c++) { tri(lo[0], hi[c], hi[c + 1]); tri(lo[lo.length - 1], hi[hi.length - 2 - c], hi[hi.length - 1 - c]); }
    }
  };
  // above the fall: the stream on its shelf, drawing down over the lip (finer rows there)
  const upper = [];
  for (let u = W.upper.from + 3; u < W.fall.u - 4; u += L.step) upper.push(u);
  for (let u = W.fall.u - 4; u <= W.fall.u + 0.01; u += 0.5) upper.push(u);
  strip(upper, (u) => way.surface(Math.min(u, W.fall.u - 0.01)) + lipDrawdown(way, u));
  // below the fall to the bridge (the sheet hides the join), and from under the bridge away to the end of the river
  // (Dec 21: no bridge and no road water any more, so one strip runs from under the fall, across the ford, to the
  // pond and the outlet: no gap where the road crossed)
  const lower = [], below = [], fine = [];
  if (G) for (let u = W.fall.u + 1.0; u < L.fineTo; u += L.fine) fine.push(u);
  if (G) fine.push(L.fineTo);
  for (let u = G ? L.fineTo : W.fall.u + 1.0; u <= Math.min(950, W.outlet.u1 + (W.dir < 0 ? 4 : 670)); u += L.step) lower.push(u);
  // (Dec 21, his call: drive straight through the river) at the ford the river runs a hand's depth over the gravel
  // bar the car rolls on, so it reads as one river flowing across the track, not a wet patch between two pools.
  // Looks only: the physics' water at the ford stays as it was (track.js BRIDGE).
  const fordRise = (u) => FORD_LOOK.rise * sm((u + 55) / 35) * (1 - sm((u - 10) / 16));
  if (G) strip(fine, (u) => way.surface(u) + fordRise(u), L.fine, -0.25);
  strip(lower, (u) => way.surface(u) + fordRise(u));
  strip(below, (u) => way.surface(u));
  // the shallow pools beside the crossing (waterway.js pools): a small grid each, its surface 14 cm over the lowest
  // land inside it, so the water's edge is wherever the land rises out of it (never a cut square)
  for (const pl of way.pools || []) {
    let lo = Infinity; for (let a = 0; a < 16; a++) { const r = pl.r * 0.4 * (a % 2 ? 1 : 0.5); lo = Math.min(lo, heightAt(pl.x + r * Math.cos(a * 0.39), pl.y + r * Math.sin(a * 0.39))); }
    // (Dec 21, his "square-cut water": a grid showed as a square wherever the land was flat) rings round the middle out
    // to a wobbling rim, the water thinning to nothing at it, so each pool is a rounded, irregular puddle
    const S = lo + 0.14, NR = 7, NA = 28, rows = [], seed = pl.x * 0.37 + pl.y * 0.71;
    const rim = (a) => pl.r * (0.78 + 0.14 * Math.sin(a * 2 + seed) + 0.09 * Math.sin(a * 3.7 - seed * 1.3) + 0.06 * Math.sin(a * 6.1 + seed * 0.4));
    const centre = p.pos.length / 3, d0 = Math.max(-1, Math.min(2, S - heightAt(pl.x, pl.y)));
    p.pos.push(pl.x, S - BASE, -pl.y); p.depth.push(Math.min(d0, 0.14)); p.flow.push(1, 0, 0.02); p.aux.push(0, 1, 1); p.wave.push(0, 0, 0);
    for (let k = 1; k <= NR; k++) { const row = [];
      for (let a = 0; a < NA; a++) { const ang = a / NA * Math.PI * 2, t = k / NR, rr = rim(ang) * t, x = pl.x + rr * Math.cos(ang), y = pl.y + rr * Math.sin(ang);
        const bowl = 0.14 * (1 - t * t) - 0.004 * t;                 // thins to nothing at the rim
        const depth = Math.max(-1, Math.min(S - heightAt(x, y), bowl));
        row.push(p.pos.length / 3); p.pos.push(x, S - BASE, -y); p.depth.push(depth); p.flow.push(1, 0, 0.02); p.aux.push(0, 1, 1); p.wave.push(0, 0, 0); }
      rows.push(row); }
    for (let a = 0; a < NA; a++) p.idx.push(centre, rows[0][(a + 1) % NA], rows[0][a]);
    for (let k = 0; k < NR - 1; k++) for (let a = 0; a < NA; a++) { const a1 = (a + 1) % NA;
      p.idx.push(rows[k][a], rows[k][a1], rows[k + 1][a], rows[k][a1], rows[k + 1][a1], rows[k + 1][a]); }
  }
  return p;
}

// ---------------------------------------------------------------- the falling sheets
// A sheet of water leaving a brink: each vertex carries its time of flight (s), so the shader can move the water's
// streaks with the water itself (a streak released at time T is at flight time t - T), stretched as it speeds up.
// f: { name, line(c) -> { x, y, top, base, ox, oy, ax, ay, strength } along the brink (c from 0 to 1; o = out over
//      the brink, a = along it), v0 (m/s off the brink), lead (s on the surface before the brink), dip (m the surface
//      has drawn down by the brink), cols, rows, spread (extra width by the foot, share), width (m) }
// Attributes: position, wFall = (flight time s, across 0..1, total fall time s, strength 0..1), wDir = outward (x, z)
export function buildSheet(f) {
  const out = { name: f.name, pos: [], fall: [], dir: [], idx: [] }, G = 9.81;
  for (let i = 0; i <= f.cols; i++) {
    const c = i / f.cols, L = f.line(c), drop = Math.max(0.05, L.top + f.dip - L.base);
    const T = Math.sqrt(2 * (drop + 0.3) / G);               // ends a little under the water it falls into
    for (let r = 0; r <= f.rows; r++) {
      const tau = -f.lead + (T + f.lead) * (r / f.rows) ** 1.15;   // more rows near the brink, where it bends
      const t = Math.max(0, tau), fwd = f.v0 * tau;
      const lat = (c - 0.5) * f.spread * (t / T) * f.width;    // aerated jets fan out a little as they fall
      const z = tau < 0 ? L.top + f.dip * Math.pow(1 + tau / f.lead, 1.5) : L.top + f.dip - 0.5 * G * t * t;
      out.pos.push(L.x + L.ox * fwd + L.ax * lat, z - BASE, -(L.y + L.oy * fwd + L.ay * lat));
      out.fall.push(tau, c, T, L.strength ?? 1);
      out.dir.push(L.ox, -L.oy);
    }
  }
  const R = f.rows + 1;
  for (let i = 0; i < f.cols; i++) for (let r = 0; r < f.rows; r++) {
    const a = i * R + r, b = a + 1, c = a + R, d = c + 1;
    out.idx.push(a, b, c, b, d, c);
  }
  return out;
}

// the waterfall's sheet and veil over the shelf's lip, and the curtain off the old bridge's downstream edge
export function buildFalls(track) {
  const way = wayOf(track), W = way.W, F = way.frame;
  const lip = F.at(W.fall.u), top = way.lipLevel, base = way.reachTop, dip = lipDrawdown(way, W.fall.u);
  // the speed off the brink: the water reaches about its critical depth there, so v0 = (g q)^(1/3), q = Q / width
  const q = W.Q / W.fall.width, v0 = Math.cbrt(9.81 * q);
  const line = (offset, wid) => (c) => {
    const d = (c - 0.5) * wid, edge = Math.abs(c - 0.5) * 2;
    return { x: lip.x + lip.lx * d + lip.tx * offset, y: lip.y + lip.ly * d + lip.ty * offset, top: top - 0.12 * edge * edge, base,
      ox: lip.tx, oy: lip.ty, ax: lip.lx, ay: lip.ly, strength: 1 - 0.55 * edge ** 4 };
  };
  const sheet = buildSheet({ name: 'water-fall', line: line(0, W.fall.width), v0, lead: 0.45, dip, cols: 40, rows: 46, spread: 0.08, width: W.fall.width });
  const veil = buildSheet({ name: 'water-fall-veil', line: line(0.3, W.fall.width * 1.06), v0: v0 * 1.12, lead: 0.05, dip: dip + 0.04, cols: 30, rows: 36, spread: 0.2, width: W.fall.width * 1.06 });
  // the curtain off the old bridge's downstream edge (right of the road): the deck's water drops to the channel below
  const P = track.points, n = P.length, R = track.river, qs = [];
  for (let rel = -BRIDGE.half; rel <= BRIDGE.half; rel++) qs.push(P[(R.i + rel + n) % n]);
  const curtain = buildSheet({ name: 'water-curtain', cols: qs.length - 1, rows: 10, lead: 0.15, spread: 0, width: 1, dip: 0, v0: 1.3,
    line: (c) => {
      const q = qs[Math.round(c * (qs.length - 1))], nx = -Math.sin(q.heading), ny = Math.cos(q.heading), d = -way.up * (q.wall + 0.15);
      const deck = roadH(q, d), over = Math.max(0, way.level - deck);
      return { x: q.x + nx * d, y: q.y + ny * d, top: deck + over + 0.015, base: way.downTop, ox: -nx * way.up, oy: -ny * way.up, ax: Math.cos(q.heading) * way.up, ay: Math.sin(q.heading) * way.up,
        strength: Math.min(1, over / 0.006) * sm(Math.min(c, 1 - c) / 0.04) };
    } });
  const fallT = Math.sqrt(2 * (top + dip - base) / 9.81);
  return { sheet, veil, curtain, v0, fallT, lip: { x: lip.x, y: lip.y, top, base, tx: lip.tx, ty: lip.ty, lx: lip.lx, ly: lip.ly },
    plunge: F.at(W.fall.u + v0 * fallT) };
}

// ---------------------------------------------------------------- the old wooden bridge (drawn by waterbridge.js)
export const FORD_LOOK = { rise: 0.0 };   // (Dec 21, his "it should be shallow": no raised water over the ford)
export const BRIDGE_LOOK = { plank: 0.24, gap: 0.014, thick: 0.07, seg: 4.4, overhang: 0.35, post: 0.2, postEvery: 2.3, postH: 1.0, railH: 0.82,
  pierEvery: 3.6, pierDown: 2.4, tile: 1.6 };

const hash = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 2246822519) >>> 0; h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Plain geometry (positions in three.js world space): { pos, nrm, uv, tint, idx }; tint = (shade, wetness bias, plank id)
export function buildBridge(track) {
  const L = BRIDGE_LOOK, P = track.points, n = P.length, R = track.river;
  const out = { pos: [], nrm: [], uv: [], tint: [], idx: [] };
  // a box from its centre (world x east, y north, z up), its three axes (unit, world) and half sizes; uv in metres
  function box(c, ax, ay, az, hx, hy, hz, shade, id, faces = 'all') {
    const corner = (sx, sy, sz) => [c[0] + ax[0] * sx * hx + ay[0] * sy * hy + az[0] * sz * hz, c[1] + ax[1] * sx * hx + ay[1] * sy * hy + az[1] * sz * hz, c[2] + ax[2] * sx * hx + ay[2] * sy * hy + az[2] * sz * hz];
    const quads = [
      [az, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [hx, hy]],      // top
      [ay.map((v) => -v), [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [hx, hz]],
      [ay, [[1, 1, -1], [-1, 1, -1], [-1, 1, 1], [1, 1, 1]], [hx, hz]],
      [ax.map((v) => -v), [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]], [hy, hz]],
      [ax, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [hy, hz]],
    ];
    if (faces === 'all') quads.push([az.map((v) => -v), [[-1, 1, -1], [1, 1, -1], [1, -1, -1], [-1, -1, -1]], [hx, hy]]);
    const off = [hash(id, 3) * 7, hash(id, 5) * 7];
    for (const [nw, cs, [su, sv]] of quads) {
      const k = out.pos.length / 3;
      cs.forEach(([sx, sy, sz], j) => {
        const p = corner(sx, sy, sz);
        out.pos.push(p[0], p[2] - BASE, -p[1]);
        out.nrm.push(nw[0], nw[2], -nw[1]);
        out.uv.push(off[0] + (j === 1 || j === 2 ? 2 * su : 0), off[1] + (j >= 2 ? 2 * sv : 0));
        out.tint.push(shade, 0, id);
      });
      out.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  const at = (rel) => {   // the road's frame at rel metres along it from the river's centre line (between points)
    const f = rel - Math.floor(rel), a = P[(R.i + Math.floor(rel) + n) % n], b = P[(R.i + Math.floor(rel) + 1 + n) % n];
    const hd = a.heading + (b.heading - a.heading) * f;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, h: a.h + (b.h - a.h) * f, wall: a.wall, tx: Math.cos(hd), ty: Math.sin(hd), nx: -Math.sin(hd), ny: Math.cos(hd), grade: a.grade };
  };
  const span = BRIDGE.half + 0.4;
  // the deck: planks across the road, laid along it every plank + gap
  let id = 0;
  for (let rel = -span; rel <= span; rel += L.plank + L.gap) {
    const q = at(rel), half = q.wall + L.overhang, dz = Math.atan(q.grade);
    const ax = [q.nx, q.ny, 0], ay = [q.tx * Math.cos(dz), q.ty * Math.cos(dz), Math.sin(dz)], az = [0, 0, 1];
    // joints staggered: each plank's boards break over a different stringer
    const shift = (id % 3) * L.seg / 3;
    for (let d0 = -half - shift; d0 < half; d0 += L.seg) {
      const a = Math.max(-half, d0), b = Math.min(half, d0 + L.seg); if (b - a < 0.3) continue;
      id++;
      const r1 = hash(id, 1), r2 = hash(id, 2), mid = (a + b) / 2;
      const lift = 0.004 + 0.007 * r1 - (r2 < 0.06 ? 0.02 : 0);                      // a few boards sagged low
      const c = [q.x + q.nx * mid, q.y + q.ny * mid, q.h + lift - L.thick / 2];
      box(c, ax, ay, az, (b - a) / 2 - 0.01, L.plank / 2, L.thick / 2, 0.75 + 0.45 * r2, id, 'open');
    }
  }
  // underneath: edge beams just inside each end of the planks, and piers standing down into the river
  for (const side of [1, -1]) {
    for (let rel = -span; rel < span; rel += 4) {
      const q0 = at(rel), q1 = at(Math.min(span, rel + 4)), d = side * (q0.wall - 0.2);
      const x0 = q0.x + q0.nx * d, y0 = q0.y + q0.ny * d, x1 = q1.x + q1.nx * d, y1 = q1.y + q1.ny * d, len = Math.hypot(x1 - x0, y1 - y0);
      const ax = [(x1 - x0) / len, (y1 - y0) / len, (q1.h - q0.h) / len], ay = [q0.nx, q0.ny, 0];
      box([(x0 + x1) / 2, (y0 + y1) / 2, (q0.h + q1.h) / 2 - L.thick - 0.17], ax, ay, [0, 0, 1], len / 2, 0.17, 0.17, 0.6, ++id);
    }
    for (let rel = -span + 1; rel < span; rel += L.pierEvery) {
      const q = at(rel), d = side * (q.wall - 0.2), x = q.x + q.nx * d, y = q.y + q.ny * d, lean = (hash(++id, 9) - 0.5) * 0.06;
      box([x, y, q.h - L.thick - L.pierDown / 2], [q.tx, q.ty, 0], [q.nx, q.ny, lean], [0, 0, 1], 0.14, 0.14, L.pierDown / 2, 0.55, id);
    }
  }
  // the wheel guard: a low timber kerb on blocks along both edges, just outside the barrier line (where the car meets
  // the barrier, track.js), with gaps between the blocks where the river pours through
  for (const side of [1, -1]) {
    for (let rel = -span; rel < span - 0.5; rel += 1.3) {
      const q = at(rel + 0.45), d = side * (q.wall + 0.13);
      box([q.x + q.nx * d, q.y + q.ny * d, q.h + 0.11], [q.tx, q.ty, 0], [q.nx, q.ny, 0], [0, 0, 1], 0.45, 0.11, 0.11, 0.65 + 0.2 * hash(++id, 31), id);
    }
  }
  // the railing: posts just outside the barrier line, some leaning or snapped; rails between with gaps
  for (const side of [1, -1]) {
    const posts = [];
    for (let rel = -span + 0.3; rel <= span; rel += L.postEvery) {
      const q = at(rel), d = side * (q.wall + 0.25), r1 = hash(++id, 11), r2 = hash(id, 13), r3 = hash(id, 17);
      const broken = r1 < 0.22, H = broken ? 0.25 + 0.35 * r2 : L.postH + 0.08 * r2;
      const lean = (r3 - 0.5) * (broken ? 0.1 : 0.16) + side * 0.03;              // most lean a little outward, pushed by floods
      const az = [q.nx * lean * side, q.ny * lean * side, 1], l = Math.hypot(...az); az.forEach((v, k) => (az[k] = v / l));
      const base = q.h - 0.05;
      box([q.x + q.nx * d + az[0] * H / 2, q.y + q.ny * d + az[1] * H / 2, base + az[2] * H / 2], [q.tx, q.ty, 0], [q.nx, q.ny, 0], az, L.post / 2, L.post / 2, H / 2, 0.7 + 0.3 * r2, id);
      posts.push({ x: q.x + q.nx * d + az[0] * L.railH, y: q.y + q.ny * d + az[1] * L.railH, z: base + az[2] * L.railH, ok: !broken || H > L.railH, nx: q.nx, ny: q.ny });
    }
    for (let k = 0; k < posts.length - 1; k++) {
      const a = posts[k], b = posts[k + 1]; if (!a.ok || !b.ok || hash(++id, 21) < 0.25) continue;   // a rail gone here
      const sag = hash(id, 23) < 0.2 ? 0.12 : 0, len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const ax = [(b.x - a.x) / len, (b.y - a.y) / len, (b.z - a.z) / len];
      box([(a.x + b.x) / 2 + a.nx * side * 0.12, (a.y + b.y) / 2 + a.ny * side * 0.12, (a.z + b.z) / 2 - sag], ax, [a.nx, a.ny, 0], [0, 0, 1], len / 2 + 0.08, 0.05, 0.07, 0.8, id);
    }
  }
  return out;
}

