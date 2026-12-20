// The river's water, as plain geometry (no Three.js, so the tests can check it in Node). Plan: game-map/river/PLAN.md.
// Two pieces, one material (watermat.js draws them):
// - the corridor: the water on the road and its verges where the river meets the gravel straight. Its depth on
//   the road is exactly the depth the physics uses (track.js, points[i].water), so what you see is what you drive in;
//   on the sunken verges beside the ford it fills them, and by the river's own crossing it lies level with the river.
// - the river: from its spring inside the loop, down through the crossing and away outside the loop, over the bed
//   that the terrain already has (trackmesh.js riverPath; the bed is baked into the land, so nothing about the land
//   changes). Its surface lies level across the road and falls up- and downstream like the bed.
// Each vertex carries: depth (m of water over the ground there), flow (direction east/north and speed m/s, for the
// moving ripples) and aux (white water amount, 1 = river / 0 = road sheet).
import { riverPath, BASE } from './trackmesh.js';

export const WATER_LOOK = {
  pool: -0.005,           // m: the river's level where it crosses the road, against the road's centre there
  half: 13,               // m: the river's piece stops this far either side of the road's centre (the corridor takes over)
  relFrom: -26, relTo: 96, // m round the lap from the river: where the corridor is drawn
  across: 22, step: 2.5,  // the river's piece: half width and grid (m)
  slopeUp: 0.022, slopeDown: 0.008,   // the river's surface fall (same as its bed, trackmesh.js)
};

const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const vergeSink = (q, d) => (Math.abs(d) > q.width / 2 + 0.01 ? (q.ford ? 0.5 : 0.02) : 0);   // as road.js draws it

function piece(name) { return { name, pos: [], depth: [], flow: [], aux: [], idx: [] }; }

// ---------------------------------------------------------------- water on the road
export function buildCorridor(track) {
  const P = track.points, n = P.length, R = track.river, M = P[R.i], L = WATER_LOOK;
  const p = piece('water-road'), rows = [];
  for (let rel = L.relFrom; rel <= L.relTo; rel++) {
    const q = P[(R.i + rel + n) % n], hw = q.width / 2;
    const cols = [-q.wall, -hw - 0.6, -hw - 0.25, -hw, -hw / 2, 0, hw / 2, hw, hw + 0.25, hw + 0.6, q.wall];
    const nx = -Math.sin(q.heading), ny = Math.cos(q.heading), tx = Math.cos(q.heading), ty = Math.sin(q.heading);
    const poolW = 1 - sm((Math.abs(rel) - 14) / 10);        // the river's own crossing: full within 14 m, gone by 24 m
    const down = q.grade > 0 ? -1 : 1;                       // the sheet runs downhill, toward the river
    const row = [];
    for (const d of cols) {
      const road = roadH(q, d), sink = vergeSink(q, d), ground = road - sink;
      // the sheet: on the road it is the physics' depth; in a sunken verge it fills the verge as the sheet arrives
      const wet = sm(q.water / 0.004);
      let surf = ground + (sink + q.water) * wet;
      let speed = 0.32 * wet + (sink > 0.1 ? 0.35 * wet : 0);
      if (sink > 0.01) {                                     // off the road, the river's level wins where it is higher
        const pool = M.h + L.pool;
        const ps = ground + Math.max(0, pool - ground) * poolW;
        if (ps > surf) { surf = ps; speed = Math.max(speed, 0.5 * poolW); }
      }
      // flow: along the road (downhill) on the sheet, across it (to the outside, downstream) at the crossing
      const fx = tx * down * (1 - poolW) + (-nx) * poolW, fy = ty * down * (1 - poolW) + (-ny) * poolW, fl = Math.hypot(fx, fy) || 1;
      row.push(p.pos.length / 3);
      p.pos.push(q.x + nx * d, surf - BASE, -(q.y + ny * d));
      p.depth.push(surf - ground);
      p.flow.push(fx / fl, fy / fl, speed);
      p.aux.push(0.25 * poolW * (sink > 0.1 ? 1 : 0), 0);
    }
    rows.push(row);
  }
  for (let r = 0; r < rows.length - 1; r++) {
    const a = rows[r], b = rows[r + 1];
    for (let c = 0; c < a.length - 1; c++) p.idx.push(a[c], b[c], a[c + 1], a[c + 1], b[c], b[c + 1]);
  }
  return p;
}

// ---------------------------------------------------------------- the river
// surface height (m above sea level) at u metres downstream of the road's centre line
export function riverSurface(track, u) {
  const M = track.points[track.river.i], L = WATER_LOOK, base = M.h + L.pool;
  if (u < -L.half) return base + L.slopeUp * (-u - L.half);
  if (u > L.half) return base - L.slopeDown * (u - L.half);
  return base;
}

export function buildRiver(track, heightAt) {
  const L = WATER_LOOK, pts = riverPath(track).pts, p = piece('water-river');
  // the path every 2.5 m (its points are 10 m apart)
  const path = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    for (let t = 0; t < 1; t += L.step / 10) path.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, u: a.u + (b.u - a.u) * t, tx: b.x - a.x, ty: b.y - a.y });
  }
  path.push({ ...pts[pts.length - 1], tx: pts.at(-1).x - pts.at(-2).x, ty: pts.at(-1).y - pts.at(-2).y });
  const strip = (part) => {
    const rows = [];
    for (const r of part) {
      const tl = Math.hypot(r.tx, r.ty), tx = r.tx / tl, ty = r.ty / tl, lx = -ty, ly = tx;
      const surf = riverSurface(track, r.u), slope = r.u < 0 ? L.slopeUp : L.slopeDown;
      // white water where the river spills off the crossing, fading over 20 m downstream
      const spill = r.u > 0 ? 0.6 * (1 - sm((r.u - L.half) / 20)) : 0;
      const row = [];
      for (let d = -L.across; d <= L.across + 1e-6; d += L.step) {
        const x = r.x + lx * d, y = r.y + ly * d;
        const depth = Math.max(-1, Math.min(3, surf - heightAt(x, y)));
        row.push(p.pos.length / 3);
        p.pos.push(x, surf - BASE, -y);
        p.depth.push(depth);
        p.flow.push(tx, ty, (0.45 + 15 * slope) * sm(depth / 0.8));
        p.aux.push(spill, 1);
      }
      rows.push(row);
    }
    for (let k = 0; k < rows.length - 1; k++) {
      const a = rows[k], b = rows[k + 1];
      for (let c = 0; c < a.length - 1; c++) p.idx.push(a[c], b[c], a[c + 1], a[c + 1], b[c], b[c + 1]);
    }
  };
  strip(path.filter((r) => r.u <= -L.half - 0.5));
  strip(path.filter((r) => r.u >= L.half + 0.5));
  return p;
}
