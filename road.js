// Layer 5: the road's own look. Surfaces per part of the lap, painted lines, shoulders and kerbs, and what stands
// at each edge (crash rail, stone-set retaining wall, hairpin parapet, dry-stone wall, gabions, brick wall).
// Plain arrays, no Three.js, so the browser (roadmat.js draws them) and the physics bundle (test/road.mjs) see the
// same numbers. Nothing here changes how the road drives: grip, width and the wall line all come from track.js.
// Plan and reasons: game-map/road/PLAN.md. Coordinates as trackmesh.js (x east, y up, z = -north, heights - BASE).
import { BASE } from './trackmesh.js';
import { ALLEY, verge, BRIDGE, FORD } from './track.js';
import { WORLD } from './world.js';
import { BOUNDARY_H } from './edges.js';
import { isRockWall } from './rockwall.js';
import { homePaving } from './homestead.js';
// the wall line on one side (+1 left): where the city's house fronts stand, past their front yards (track.js YARDS)
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

// what each surface is painted with (texture layers in roadmat.js) and how big one texture tile is, in metres
// The first four are the surfaces; the rest are his Dec 20 sets, each a variant of one surface, mixed in random patches
// that fade into each other (roadmat.js), so no stretch of road repeats. VARIANT_OF: layer -> the surface it belongs to.
export const ROAD_TEX = ['asphalt', 'herringbone', 'slabs', 'gravel',
  'asphalt_02', 'asphalt_04', 'worn_asphalt', 'klinkers', 'setts', 'slate', 'coral_gravel', 'gravel_floor', 'gravel_ground'];
export const VARIANT_OF = [0, 1, 2, 3, 0, 0, 0, 1, 1, 2, 3, 3, 3];
export const TEX_EXT = (name) => (ROAD_TEX.includes(name) ? 'webp' : 'png');   // (Dec 21: every road layer is a 2048 WebP)
export const TILE = { asphalt: 4.0, herringbone: 3.0, slabs: 4.0, gravel: 2.5, stones: 1.2,
  asphalt_02: 3.5, asphalt_04: 3.5, worn_asphalt: 3.0, klinkers: 2.0, setts: 1.6, slate: 2.4, coral_gravel: 2.5, gravel_floor: 1.8, gravel_ground: 2.5 };
// the narrow alley of the city (C1): stone slabs; the rest of the city: herringbone brick (C2-C4).
// track.js decides which is which (its 'slabs' and 'brick' surfaces), so the paint and the grip always agree.
export { ALLEY };
export const HAIRPINS = WORLD.hairpins;

// Edge kinds. Each is a cross-section swept along the side's wall line. The face toward the road always stands
// exactly on the wall line the physics uses (out = 0), so what you hit is what you see.
//   out: metres away from the road, up: metres above the road edge. Pairs of points make faces.
export const EDGE_KINDS = ['rail', 'retain', 'parapet', 'drystone', 'gabion', 'brickwall', 'banner'];
// (kind ids 6-8 are the banner's faces; the temple square's platform is kind 9)
export const PLATFORM_KIND = 9;
// the boundary plan's grey shapes (step 2): kind ids 10 and up, in this order
// the river crossing (Dec 21): no road surface drawn within `half` m of the river's line, a ragged `rag` m end on each bank
export const FORD_OPEN = { half: FORD.half, rag: FORD.rag, fray: FORD.fray };   // (track.js: the wheels stand on the gravel there)
export const GREY_KINDS = ['rock', 'outcrop', 'terrace', 'riverbank', 'boulders', 'pen', 'forest'];
// kinds drawn by the rock kit's placed boulders instead of a swept shape (edgekit.js KIT)
export const KIT_KINDS = new Set(['boulders', 'forest', 'riverbank']);
// His call (Dec 20): the plain roadside walls (retaining walls, hairpin parapets, dry-stone walls, gabions) become
// racing banners with the game's name. Same place, same wall line, so the car still can't leave the road there.
// The metal crash rails and the city's walls (stand-ins for houses) stay.
// Dec 21 (the whole-map plan, his yes to all its steps): the banners go. Every edge outside the city is now what
// really stands there (edges.js): rails over real drops, parapets, gabions, and grey shapes for the rest until the
// rock and wall kit replaces them. The banner code stays for a race-day look later.
export const BANNER_FOR = new Set();
export const BANNER = { panel: 8.0, height: 1.05 };   // m: one printed panel's length, and its height
const E = (out, up) => [out, up];
export const PROFILES = {
  // galvanised W-beam on its posts (posts drawn separately, behind the beam)
  rail: [[E(0, 0.42), E(0.05, 0.50), E(0.0, 0.58), E(0.05, 0.66), E(0.0, 0.74)], [E(0.0, 0.74), E(0.09, 0.76)], [E(0.09, 0.76), E(0.09, 0.40)], [E(0.09, 0.40), E(0, 0.42)]],
  // concrete with set-in river stones, leaning back a little, cap on top (M1)
  retain: [[E(0, -0.3), E(0.12, 1.25)], [E(0.12, 1.25), E(0.55, 1.25)], [E(0.55, 1.25), E(0.55, -0.3)]],
  // low stone parapet on the outside of the hairpins (M4)
  parapet: [[E(0, -0.3), E(0, 0.80)], [E(0, 0.80), E(0.05, 0.88)], [E(0.05, 0.88), E(0.40, 0.88)], [E(0.40, 0.88), E(0.45, 0.80)], [E(0.45, 0.80), E(0.45, -0.3)]],
  // dry-stone wall by the river, wider at the foot (R2, M4)
  drystone: [[E(0, -0.3), E(0.10, 0.70)], [E(0.10, 0.70), E(0.45, 0.70)], [E(0.45, 0.70), E(0.62, -0.3)]],
  // gabions: river stones in wire cages, on the ford banks
  gabion: [[E(0, -0.3), E(0, 1.0)], [E(0, 1.0), E(1.0, 1.0)], [E(1.0, 1.0), E(1.0, -0.3)]],
  // the city's walls stand in for houses until the buildings layer: brick on a stone plinth, stone cap
  brickwall: [[E(0, -0.3), E(0, 3.0)], [E(0, 3.0), E(-0.04, 3.06)], [E(-0.04, 3.06), E(-0.04, 3.16)], [E(-0.04, 3.16), E(0.44, 3.16)], [E(0.44, 3.16), E(0.44, -0.3)]],
  // (Dec 23: a compound wall closing a gap in a row of houses is built brick by brick in citywalls.js)
  // the temple square's raised platform (layer 6): its stone top, 45 cm up, running back under the temple; its brick face and edge stones: citywalls.js
  platform: [[E(0.3, 0.45), E(12.0, 0.45)]],
  // the boundary plan's grey shapes (heights are scaled to each spot's own height, BOUNDARY_H is the 1 here)
  rock: [[E(0, -0.6), E(0.22, 1.0)], [E(0.22, 1.0), E(6.4, 1.0)]],            // a cut face leaning back, 6 m of its top (shape_land.mjs raises the land behind)
  outcrop: [[E(0, -0.4), E(0.35, 1.0)], [E(0.35, 1.0), E(1.5, 1.0)]],         // rock showing at the foot of a bank
  terrace: [[E(0, -0.4), E(0.08, 1.0)], [E(0.08, 1.0), E(0.6, 1.0)], [E(0.6, 1.0), E(6.2, 1.0)]],   // dry-stone riser, cap stones, 6 m of the field above (then the shaped land)
  riverbank: [[E(0, -0.4), E(0.6, 1.0)], [E(0.6, 1.0), E(0.9, 1.0)], [E(0.9, 1.0), E(1.6, -0.6)]],   // a boulder bank above the water
  boulders: [[E(0, -0.4), E(0.25, 1.0)], [E(0.25, 1.0), E(1.0, 1.0)], [E(1.0, 1.0), E(1.3, -0.4)]],  // a line of big stones
  pen: [[E(0, -0.4), E(0.05, 1.0)], [E(0.05, 1.0), E(0.5, 1.0)], [E(0.5, 1.0), E(0.55, -0.4)]],     // a dry-stone goat pen wall
  forest: [[E(0, -0.4), E(0, 1.0)], [E(0, 1.0), E(1.2, 1.0)]],               // the forest edge (trunks to come)
  // printed banner on a thin board: the printed face toward the road, a plain top and back
  banner: [[E(0, -0.3), E(0, 1.05)], [E(0, 1.05), E(0.05, 1.05)], [E(0.05, 1.05), E(0.05, -0.3)]],
};
export const POST_EVERY = 2.0;          // m between rail posts
export const POST = { size: 0.16, height: 0.95, out: 0.17 };   // white concrete post with a black band (M1, M2)

const roadH = (q, d) => q.h - d * Math.tan(q.bank);
function smoothLoop(arr, w) {
  const n = arr.length, half = Math.floor(w / 2); let out = arr.slice();
  for (let pass = 0; pass < 2; pass++) {
    const src = out, res = new Array(n); let sum = 0;
    for (let k = -half; k <= half; k++) sum += src[(k + n) % n];
    for (let i = 0; i < n; i++) { res[i] = sum / (2 * half + 1); sum += src[(i + half + 1) % n] - src[(i - half + n) % n]; }
    out = res;
  }
  return out;
}
// runs shorter than `min` points take the kind of the run before them (no 3 m of rail between two walls)
function cleanRuns(kinds, min, only = null) {
  const n = kinds.length; let changed = true, guard = 0;
  while (changed && guard++ < 20) {
    changed = false;
    let start = kinds.findIndex((k, i) => k !== kinds[(i - 1 + n) % n]);
    if (start < 0) return kinds;
    for (let c = 0; c < n;) {
      const i0 = (start + c) % n; let len = 1;
      while (len < n && kinds[(i0 + len) % n] === kinds[i0]) len++;
      if (len < min && (!only || only.has(kinds[i0]))) {
        const prev = kinds[(i0 - 1 + n) % n], next = kinds[(i0 + len) % n];
        const to = !only || only.has(prev) ? prev : next;
        if (!only || only.has(to)) { for (let k = 0; k < len; k++) kinds[(i0 + k) % n] = to; changed = true; }
      }
      c += len;
    }
  }
  return kinds;
}

// ---------------------------------------------------------------- what goes where
// Per point: surface weights for the painter, and the edge kind on each side.
// houses (optional): houses.js's cover, { 1: [...], -1: [...] } = 1 where a house front stands on that point's wall
// line. There the edge is the house itself ('none' here); city points with no house (the thinning-out toward the
// city's ends) take the barrier of the road beyond the city on that side. Without houses: the old brick walls.
export function roadPlan(track, heightAt, houses = null) {
  const P = track.points, n = P.length;
  const one = (f) => smoothLoop(P.map((p) => (f(p) ? 1 : 0)), 15);   // same 15 m blend as the grip in track.js
  const w = {
    asphalt: one((p) => p.surface === 'asphalt'),
    herringbone: one((p) => p.surface === 'brick'),
    slabs: one((p) => p.surface === 'slabs'),
    gravel: one((p) => p.surface === 'gravel'),
    ford: smoothLoop(P.map((p) => (p.ford ? 1 : 0)), 9),
  };
  // which side of a mountain road falls away: compare the land 25 m past the wall with the road edge
  const side = (sgn) => {
    const kinds = P.map((q) => {
      if (q.section === 'city') return houses ? 'city' : 'brickwall';
      // outside the city: the boundary plan (edges.js via track.js), when there is one
      if (track.edgePlan) return sgn > 0 ? q.edgeL : q.edgeR;
      if (q.section === 'river') return 'drystone';
      if (!heightAt) return 'rail';
      const d = sgn * (q.wall + 25), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
      return heightAt(x, y) - roadH(q, sgn * q.wall) > 2.5 ? 'retain' : 'rail';
    });
    const planned = !!track.edgePlan;
    if (!planned) cleanRuns(kinds, 40, new Set(['rail', 'retain']));   // only the mountain's own choice is tidied
    // the outside of each hairpin: a stone parapet from 10 m before to 10 m after the bend (the plan already has it)
    for (let i = 0; i < n && !planned; i++) {
      const q = P[i];
      if (!HAIRPINS.includes(q.turn)) continue;
      const outside = q.k > 0 ? -1 : 1;           // a left turn (k > 0) has its outside on the right
      if (outside !== sgn) continue;
      for (let k = -10; k <= 10; k++) kinds[(i + k + n) % n] = 'parapet';
    }
    // gabions on the ford banks: the ford and 25 m either side
    if (!planned) for (let i = 0; i < n; i++) if (P[i].ford) for (let k = -25; k <= 25; k++) kinds[(i + k + n) % n] = 'gabion';
    if (houses) {   // city: the house where there is one, else the nearest barrier beyond the city (rail or banner)
      const was = kinds.slice();
      for (let i = 0; i < n; i++) {
        if (was[i] !== 'city') continue;
        if (houses[sgn][i] === 2) { kinds[i] = 'platform'; continue; }   // the temple square's raised platform
        if (houses[sgn][i]) { kinds[i] = 'none'; continue; }
        // a gap inside a row of houses (where a front yard steps back or forward, or between two plots): a low
        // compound wall of brick with a stone cap, the way plots are closed off in the valley's towns (built in citywalls.js)
        let before = 99, after = 99;
        for (let k = 1; k < 16; k++) { if (before === 99 && houses[sgn][(i - k + n) % n] === 1) before = k; if (after === 99 && houses[sgn][(i + k) % n] === 1) after = k; }
        if (before < 99 && after < 99) { kinds[i] = 'compound'; continue; }
        // Dec 21 (his drive: an invisible wall where the houses thin out at the city's ends): a wooden fence along the
        // paving instead (built with the set pieces, fillmesh.js)
        kinds[i] = 'fence';
      }
    }
    return kinds;
  };
  // where each barrier stands is decided by the old kinds (leftWas/rightWas); the plain walls among them are drawn as banners
  const L = side(1), R = side(-1), toBanner = (k) => (BANNER_FOR.has(k) ? 'banner' : k);
  // the old wooden bridge at the river (Dec 21): its own railing stands at the barrier line there (waterbridge.js), so
  // the gabions give way to it; the barrier the car meets is the same (leftWas/rightWas, track.js)
  const left = L.map(toBanner), right = R.map(toBanner);
  // (Dec 21, his call: the bridge is gone, the car drives through the river: nothing stands at the barrier line across
  // the water, so no straight border runs along it)
  if (track.river) for (let rel = -FORD_OPEN.half - 1; rel <= FORD_OPEN.half + 1; rel++) { const i = (track.river.i + rel + n) % n; left[i] = right[i] = 'bridge'; }
  return { w, left, right, leftWas: L, rightWas: R };
}

// ---------------------------------------------------------------- the road and its shoulders, as one painted ribbon
// Columns across (m, left +): wall .. shoulder .. road edge .. centre .. road edge .. shoulder .. wall.
// Attributes per vertex: uv = (across d, along s) in metres; road = (half width, wall distance, alley/ford flags);
// surf = weights (asphalt, herringbone, slabs, gravel); tan = the along-road direction (for the normal maps).
export function buildRoadSurface(track, plan, heightAt = null) {
  // outside the city the ribbon ends where the shoulder meets the land (track.js verge), its edge on the land itself
  const land = track.ground ? track.ground.height : heightAt;
  const P = track.points, n = P.length;
  const pos = [], uv = [], road = [], surf = [], tan = [], idx = [];
  const rows = [];
  for (let i = 0; i <= n; i++) {           // one extra row closes the loop with s = length (no texture seam jump)
    const q = P[i % n], s = i < n ? q.s : track.length, hw = q.width / 2;
    const open = land && q.section !== 'city', V = open ? verge(q) : 0;
    const cols = [open ? V : sideWall(q, 1), hw + 0.6, hw + 0.25, hw, hw - 0.5, hw / 2, 0, -hw / 2, -hw + 0.5, -hw, -hw - 0.25, -hw - 0.6, open ? -V : -sideWall(q, -1)];
    const nx = -Math.sin(q.heading), ny = Math.cos(q.heading), tx = Math.cos(q.heading), ty = Math.sin(q.heading);
    const r = [];
    for (const d of cols) {
      // the shoulders sit 2 cm under the road and run out onto the land (Dec 22: at the ford too)
      const off = Math.abs(d) > hw + 0.01 ? 0.02 : 0;
      const onLand = open && Math.abs(d) > hw + 0.61;
      pos.push(q.x + nx * d, (onLand ? land(q.x + nx * d, q.y + ny * d) : roadH(q, d) - off) - BASE, -(q.y + ny * d));
      uv.push(d, s);
      road.push(hw, sideWall(q, d >= 0 ? 1 : -1), plan.w.ford[i % n], 0);
      surf.push(plan.w.asphalt[i % n], plan.w.herringbone[i % n], plan.w.slabs[i % n], plan.w.gravel[i % n]);
      tan.push(tx, 0, -ty);
      r.push(pos.length / 3 - 1);
    }
    rows.push(r);
  }
  for (let k = 0; k < n; k++) {
    const a = rows[k], b = rows[k + 1];
    // (no shoulder where the home's drive begins: its own paving lies there)
    const u = track.home ? track.home.toLocal(P[k].x, P[k].y) : null, mouth = u && Math.abs(u[1]) < 1 && Math.abs(u[0]) < 4 ? track.home.side : 0;
    for (let c = 0; c < a.length - 1; c++) if (!(mouth > 0 && c < 3) && !(mouth < 0 && c > 8)) idx.push(a[c], a[c + 1], b[c], a[c + 1], b[c + 1], b[c]);   // facing up
  }
  // the home's drive and yard (homestead.js): brick, in this same mesh. road.x: no edge, no line and no kerb is near
  if (track.home) { const h = track.home, along = [h.axes.ux * h.side, 0, -h.axes.uy * h.side], S = { brick: [0, 1, 0, 0], slab: [0, 0, 1, 0] };
    for (const q of homePaving(h)) { const b0 = pos.length / 3;
      for (const p of q.pts) { const [x, y] = h.toWorld(p.u, p.v), low = q.side ? h.heightAt(p.u, p.v) - p.h : 0; pos.push(x, p.h - BASE, -y); uv.push(h.side * (p.v + low), h.s + h.side * p.u); road.push(1000, 1e4, 0, 0); surf.push(...S[q.kind]); tan.push(...along); }
      idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); } }
  return { pos, uv, road, surf, tan, idx, cols: rows[0].length };      // (cols: points across; the lap's rows come first, then the home's paving)
}

// ---------------------------------------------------------------- the edges
// One mesh for all kinds: kind is a vertex attribute, uv = (along s, up or out) in metres, faces have their own
// vertices so each keeps its own normal. Returns also the posts (one transform each) for an instanced mesh.
export function buildEdges(track, plan, heightAt = null) {
  const P = track.points, n = P.length;
  const land = track.ground ? track.ground.height : heightAt;
  const GREY = new Set(GREY_KINDS);
  const pos = [], nrm = [], uv = [], kind = [], idx = [];
  const posts = [];
  const cover = { 1: new Uint8Array(n), [-1]: new Uint8Array(n) };   // which points each side's edge reaches (for the tests)
  for (const sgn of [1, -1]) {
    const kinds = sgn > 0 ? plan.left : plan.right;
    const at = (i, out, up, k) => {  // a point of the cross-section at track point i
      const q = P[i % n], w = sideWall(q, sgn), nx = -Math.sin(q.heading), ny = Math.cos(q.heading);
      // the boundary plan's shapes stand on the land at their own foot, as tall as that spot asks
      if (land && (GREY.has(k) || (q.section !== 'city' && w > verge(q) + 0.05))) {
        const sc = GREY.has(k) ? (sgn > 0 ? q.wallHL : q.wallHR) ?? BOUNDARY_H[k] : 1;
        const lean = GREY.has(k) && out < 1 ? Math.max(1, sc / 4) : 1;   // the face leans with its height; tops keep their depth
        const fx = q.x + nx * sgn * w, fy = q.y + ny * sgn * w, d = sgn * (w + out * lean);
        return [q.x + nx * d, land(fx, fy) + up * (up > 0 ? sc : 1) - BASE, -(q.y + ny * d)];
      }
      const d = sgn * (w + out);
      return [q.x + nx * d, roadH(q, sgn * w) + up - BASE, -(q.y + ny * d)];
    };
    // runs of the same kind, each swept as its own strip so the cross-section changes cleanly between kinds
    let start = kinds.findIndex((k, i) => k !== kinds[(i - 1 + n) % n]); if (start < 0) start = 0;
    for (let c = 0; c < n;) {
      const i0 = (start + c) % n; let len = 1;
      while (len < n && kinds[(i0 + len) % n] === kinds[i0]) len++;
      const k = kinds[i0], prof = PROFILES[k], kid = GREY.has(k) ? 10 + GREY_KINDS.indexOf(k) : EDGE_KINDS.indexOf(k);
      if (k === 'none') { c += len; continue; }      // a house stands here: it is the edge
      if (k === 'rock' && isRockWall(P[i0], sgn)) {   // Dec 21: the mountain road's rock walls are their own mesh (rockwall.js)
        for (let r = 0; r <= len; r++) cover[sgn][(i0 + r) % n] = 1;
        c += len; continue;
      }
      if (KIT_KINDS.has(k) || k === 'bridge' || k === 'fence' || k === 'compound') {   // (fence: the wooden fences are built with the set pieces, fillmesh.js; compound: citywalls.js)       // the rock kit's boulders (edgekit.js) or the bridge's railing stand here: no swept shape
        for (let r = 0; r <= len; r++) cover[sgn][(i0 + r) % n] = 1;
        c += len; continue;
      }
      const last = len === n ? len : len + 1 > n ? n : len;   // reach into the next run's first point: no gap
      for (let r = 0; r <= last; r++) cover[sgn][(i0 + r) % n] = 1;
      const segs = prof.flatMap((line, li) => line.slice(1).map((b, j) => [line[j], b, li]));
      for (const [a, b, li] of segs) {
        // banners: 6 printed face on the left, 8 printed face on the right (its print runs the other way), 7 top and back
        const kidSeg = k === 'platform' ? PLATFORM_KIND : k !== 'banner' ? kid : li > 0 ? 7 : sgn > 0 ? 6 : 8;
        // the face's normal in the cross-section: the profile runs clockwise (up the road face, over, down the back)
        const dO = b[0] - a[0], dU = b[1] - a[1], L = Math.hypot(dO, dU) || 1;
        const nOut = -dU / L, nUp = dO / L;
        const isTop = Math.abs(dU) < 1e-6;
        const rowIdx = [];
        for (let r = 0; r <= last; r++) {
          const i = i0 + r, q = P[i % n], s = q.s + (i >= n ? track.length : 0);
          const ax = -Math.sin(q.heading) * sgn, ay = Math.cos(q.heading) * sgn;   // world direction "away from the road"
          const wn = [ax * nOut, nUp, -ay * nOut];
          for (const p of [a, b]) {
            pos.push(...at(i, p[0], p[1], k));
            nrm.push(...wn);
            uv.push(s, isTop ? p[0] + 5 : p[1]);           // tops get v > 5 so the painter can tell a cap from a face
            kind.push(kidSeg);
          }
          rowIdx.push(pos.length / 3 - 2);
        }
        for (let r = 0; r < rowIdx.length - 1; r++) {
          const A = rowIdx[r], B = rowIdx[r + 1];
          // wind each quad so its front faces the way its normal points
          const v = (j) => [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2]];
          const pa = v(A), pb = v(B), pc = v(A + 1);
          const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
          const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
          const fwd = cx * nrm[3 * A] + cy * nrm[3 * A + 1] + cz * nrm[3 * A + 2] > 0;
          if (fwd) idx.push(A, B, A + 1, A + 1, B, B + 1); else idx.push(A, A + 1, B, A + 1, B + 1, B);
        }
      }
      if (k === 'rail') {
        for (let r = 0; r < len; r++) {
          const i = (i0 + r) % n, q = P[i];
          if (Math.floor(q.s / POST_EVERY) === Math.floor((q.s - q.ds) / POST_EVERY)) continue;   // one post every 2 m
          const p = at(i, POST.out + POST.size / 2, -0.3, k);
          posts.push({ x: p[0], y: p[1], z: p[2], yaw: q.heading, side: sgn });
        }
      }
      c += len;
    }
  }
  return { pos, nrm, uv, kind, idx, posts, cover };
}

// The world-space point where side sgn's barrier face meets the road at track point i (for tests and eyes).
export function wallFacePoint(track, i, sgn) {
  const q = track.points[i], d = sgn * sideWall(q, sgn);
  return { x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d };
}
