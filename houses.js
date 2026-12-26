// Layer 6: the city's houses. Where each Newari house stands along the city streets, which one it is, and how it
// looks (wall and roof material). Plain numbers, no three.js, so the browser (housemat.js draws them), the
// vegetation (no tree grows inside a house) and the physics bundle (test/houses.mjs) all see the same houses.
// The houses themselves are made in Blender (tools/houses/make_house_kit.py -> houses/houses.glb + houses.json).
//
// The collision line does not move: each house's front (its stone step) stands on the city's wall line, the line
// the car already hits (track.js), so driving is the same as with the old stand-in walls and what you hit is the
// house you see. Coordinates as track.js: x east, y north (ground plane), heights in metres above sea level.
import { madePlan } from './engine/made.js';
import { SECTIONS } from './track.js';
import { WORLD } from './world.js';
import { computeSigns } from './signs.js';
import { galliPlan } from './galli.js';

// Each third house has a brown roof, the other two red (his words, Dec 20: "one brown and two red").
export const ROOFS = ['roof_brown', 'roof_red', 'roof_red2'];
// Main wall of a house: mostly dark fired brick, some old crumbling brick, some 2000s plastered fronts.
export const WALLS = ['brick', 'brick_old', 'plaster', 'plaster_rough'];
const WALL_ODDS = { old: [0.58, 0.16, 0.13, 0.13], modern: [0, 0, 0.5, 0.5] };
export const TAPER = { none: 25, full: 170 };
// The temple square (T18-T19): on the inside of each of its two bends, no houses but a raised brick platform on the
// wall line (road.js draws it, edge kind 'platform', cover value 2) with a pagoda standing on it.
// The curve signboards (signs.js) stand 1.4 m past the wall line: in the city a gap of this many metres is left
// between the houses for each, with the square's low brick platform on the wall line, the sign's post on top.
export const SIGN_GAP = 2.5;
// Rows of houses behind the street's own (no collision: the car can't reach them), so the city is a town and not
// a film set: up to BACK.rows more rows, each across a narrow lane, fewer toward the city's ends.
export const BACK = { rows: 3, lane: [1.2, 3.0] };
export const SQUARE = { turns: WORLD.square, pad: 4, platform: 0.45, back: 2.2 };   // m into the city: no houses before `none`, all houses from `full` on
const MAX_ENDGAP = 0.22;     // m: most a front may stand back from the wall line at its ends on a bend (invisible wall)
const BACK_CLEAR = 1.2;      // m a house's back keeps from another street's wall line
const MIN_DEPTH = 3.5;

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function rng(seed) {             // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
// the wall line on one side (+1 left): the house fronts stand on it, past their front yards (track.js YARDS)
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

// metres into the city from its nearer end (along the centre line)
export function intoCity(track, s) {
  const sec = SECTIONS.find((x) => x.name === 'city'), L = track.length, m = (v) => ((v % L) + L) % L;
  return Math.min(m(s - sec.from), m(sec.to - s));
}

// a grid of the track's centre points, to ask "is this spot on (or too near) some road?"
function roadGrid(track, cell = 20) {
  const g = new Map();
  track.points.forEach((p, i) => {
    const k = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell);
    if (!g.has(k)) g.set(k, []); g.get(k).push(i);
  });
  return (x, y, r) => {
    const out = [];
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
      for (let j = Math.floor((y - r) / cell); j <= Math.floor((y + r) / cell); j++) for (const k of g.get(i + ',' + j) || []) out.push(k);
    return out;
  };
}

// kit: houses/houses.json (or kit.json): { depth, variants: [{ id, width, storeys, roof, ... }] }
// Returns { houses, cover }: cover[side][i] = 1 where house i's front covers track point i's wall line.
const planned = new WeakMap();       // (worked out once a world: the drawing, the walls the car meets and the map ask for the same houses)
export function housePlan(track, kit, seed = 7) {
  if (seed !== 7 || !track.net) return makePlan(track, kit, seed); if (!planned.has(track)) planned.set(track, track.madeAhead ? madePlan('town.plan', track, () => makePlan(track, kit, seed)) : makePlan(track, kit, seed)); return planned.get(track);
}
function makePlan(track, kit, seed) {
  const P = track.points, n = P.length, near = roadGrid(track);
  const rand = rng(seed);
  const cover = { 1: new Uint8Array(n), [-1]: new Uint8Array(n) };
  const houses = [];
  const city = P.map((p) => p.section === 'city');
  let i0 = city.findIndex((c, i) => c && !city[(i - 1 + n) % n]);
  const order = [];
  for (let k = 0; k < n && city[(i0 + k) % n]; k++) order.push((i0 + k) % n);
  let roofCount = 0;
  // the square: each bend's inside, from `pad` m before to `pad` m after the bend
  const square = { 1: new Uint8Array(n), [-1]: new Uint8Array(n) }, temples = [];
  const late = new Uint8Array(n);      // a board that had to go over to the right (a road opens on the left): the house there is left out once all have their places, so no other moves
  for (const g of computeSigns(track)) {
    if (P[g.i].section !== 'city') continue;
    for (let k = -Math.ceil(SIGN_GAP); k <= Math.ceil(SIGN_GAP); k++) { square[1][(g.i + k + n) % n] = 1; if (g.side < 0) late[(g.i + k + n) % n] = 1; }
  }
  SQUARE.turns.forEach((name, ti) => {
    const idx = P.map((p, i) => i).filter((i) => P[i].turn === name);
    if (!idx.length) return;
    const inside = Math.sign(P[idx[Math.floor(idx.length / 2)]].k) || 1;
    for (let k = idx[0] - SQUARE.pad; k <= idx[idx.length - 1] + SQUARE.pad; k++) square[inside][(k + n) % n] = 1;
    const q = P[idx[Math.floor(idx.length / 2)]], d = inside * sideWall(q, inside), nx = -Math.sin(q.heading) * inside, ny = Math.cos(q.heading) * inside;
    const kind = kit.temples ? kit.temples[ti % kit.temples.length] : { id: 'p3', half: 4.6 };
    const off = SQUARE.back + kind.half;
    temples.push({ id: kind.id, side: inside, x: q.x - Math.sin(q.heading) * d + nx * off, y: q.y + Math.cos(q.heading) * d + ny * off,
      nx, ny, base: roadH(q, d) + SQUARE.platform, half: kind.half, s: q.s, from: idx[0] - SQUARE.pad, to: idx[idx.length - 1] + SQUARE.pad });
  });

  const onNet = (h) => { if (!track.net) return false; for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const t of [0, 0.5, 1]) if (track.net.roadGap(h.x - h.ny * h.width * u + h.nx * h.depth * t, h.y + h.nx * h.width * u + h.ny * h.depth * t) < 1.6) return true; return false; };
  for (const sgn of [1, -1]) {
    // the wall line on this side, its outward direction (away from the road, into the houses) and length along it
    const W = order.map((i) => { const q = P[i], d = sgn * sideWall(q, sgn); return { i, x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d,
      nx: -Math.sin(q.heading) * sgn, ny: Math.cos(q.heading) * sgn }; });
    const L = [0]; for (let k = 1; k < W.length; k++) L.push(L[k - 1] + Math.hypot(W[k].x - W[k - 1].x, W[k].y - W[k - 1].y));
    const at = (a) => {         // the wall point at arc length a (between samples)
      let k = 0; while (k < L.length - 2 && L[k + 1] < a) k++;
      const f = Math.min(1, Math.max(0, (a - L[k]) / (L[k + 1] - L[k] || 1)));
      return { k, x: W[k].x + (W[k + 1].x - W[k].x) * f, y: W[k].y + (W[k + 1].y - W[k].y) * f };
    };
    // is the point (x, y) clear of every road? own = the run of track points this house stands beside
    const clear = (x, y, own0, own1) => {
      for (const j of near(x, y, 16)) {
        const q = P[j], tx = Math.cos(q.heading), ty = Math.sin(q.heading), dx = x - q.x, dy = y - q.y;
        const along = dx * tx + dy * ty, lat = -dx * ty + dy * tx;
        if (Math.abs(along) > 0.75) continue;
        const own = ((j - own0 + n) % n) <= ((own1 - own0 + n) % n);
        if (Math.abs(lat) < sideWall(q, Math.sign(lat) || 1) - (own ? 0.05 : -BACK_CLEAR)) return false;
      }
      return true;
    };
    let a = 0;
    const end = L[L.length - 1];
    while (a < end - 3) {
      const here = at(a), q = P[W[here.k].i];
      const into = intoCity(track, q.s), taper = smooth(TAPER.none, TAPER.full, into);
      if (taper <= 0.001) { a += 2; continue; }
      if (square[sgn][W[here.k].i]) { a += 1; continue; }
      // toward the city's ends houses thin out: gaps grow, and the houses get lower ("more houses to less houses")
      if (rand() > 0.35 + 0.65 * taper) { a += 3 + rand() * 9 * (1 - taper); continue; }
      const old = kit.variants.filter((v) => v.roof !== 'flat'), modern = kit.variants.filter((v) => v.roof === 'flat');   // (old: tiled roofs, and old houses built on in concrete)
      let pool = rand() < 0.14 ? modern : old;
      if (taper < 0.7) pool = old.filter((v) => v.storeys <= (taper < 0.4 ? 2 : 3));
      pool = pool.slice().sort(() => rand() - 0.5);
      let placed = null;
      for (const v of pool.concat(old.slice().sort((x, y) => x.width - y.width))) {
        if (a + v.width > end) continue;
        const A = at(a), B = at(a + v.width);
        const cx = B.x - A.x, cy = B.y - A.y, c = Math.hypot(cx, cy);
        let nx = -cy / c, ny = cx / c;                       // perpendicular to the front
        const wn = W[A.k];
        if (nx * wn.nx + ny * wn.ny < 0) { nx = -nx; ny = -ny; }  // ... pointing away from the road
        // the front stands where it touches the wall line and nowhere crosses it toward the road
        let shift = 0, minT = 0;
        for (let k = A.k; k <= B.k + 1 && k < W.length; k++) {
          if (L[k] < a || L[k] > a + v.width) continue;
          const t = (W[k].x - A.x) * nx + (W[k].y - A.y) * ny; shift = Math.max(shift, t); minT = Math.min(minT, t);
        }
        if (shift - minT > MAX_ENDGAP) continue;            // too wide for this bend: try a narrower house
        let inSquare = false; for (let k = A.k; k <= B.k; k++) if (square[sgn][W[k].i]) inSquare = true;
        if (inSquare) continue;
        const fx = (A.x + B.x) / 2 + nx * shift, fy = (A.y + B.y) / 2 + ny * shift;
        const own0 = W[Math.max(0, A.k - 6)].i, own1 = W[Math.min(W.length - 1, B.k + 6)].i;
        let depth = kit.depth * (0.9 + 0.3 * rand());
        const ok = (D) => {
          for (let u = -0.5; u <= 0.5001; u += 0.25) for (let t = 0.2; t <= D + 0.01; t += Math.min(1, D / 4)) {
            const x = fx + (cx / c) * u * c + nx * t, y = fy + (cy / c) * u * c + ny * t;
            if (!clear(x, y, own0, own1)) return false;
          }
          return true;
        };
        while (depth >= MIN_DEPTH && !ok(depth)) depth -= 0.5;
        if (depth < MIN_DEPTH) continue;
        // floor level: the lowest road edge along the front (the stone step makes up the rest)
        let base = Infinity, top = -Infinity;
        for (let k = A.k; k <= Math.min(B.k + 1, W.length - 1); k++) { const qq = P[W[k].i], h = roadH(qq, sgn * sideWall(qq, sgn)); base = Math.min(base, h); top = Math.max(top, h); }
        const wo = WALL_ODDS[v.roof !== 'flat' ? 'old' : 'modern']; let r = rand(), wall = 0;
        while (wall < wo.length - 1 && r > wo[wall]) { r -= wo[wall]; wall++; }
        const roof = roofCount++ % 3 === 0 ? 0 : 1 + (rand() < 0.5 ? 0 : 1);
        placed = { id: v.id, side: sgn, x: fx, y: fy, nx, ny, width: c, kitWidth: v.width, depth, depthScale: depth / kit.depth,
          base, rise: top - base, s: q.s, wall: WALLS[wall], roof: ROOFS[roof], tint: rand(), from: A.k, to: B.k, endGap: shift - minT };
        break;
      }
      if (!placed) { a += 1; continue; }
      if (sgn < 0) { let board = false; for (let k = placed.from; k <= placed.to; k++) if (late[W[k].i]) board = true; if (board) { a += placed.kitWidth; continue; } }
      if (onNet(placed)) { a += placed.kitWidth; continue; }      // (another road leaves the street here: net.js)
      for (let k = placed.from; k <= placed.to; k++) cover[sgn][W[k].i] = 1;
      if (placed.roof === 'roof_brown' && houses.length && houses[houses.length - 1].roof === 'roof_brown') placed.roof = 'roof_red';      // (the one between them made room for a road)
      houses.push(placed);
      a += placed.kitWidth;
    }
  }
  for (const sgn of [1, -1]) for (let i = 0; i < n; i++) if (square[sgn][i]) cover[sgn][i] = 2;

  // the rows behind: each street house gets up to BACK.rows houses behind it, across a lane, if the ground there is
  // clear of every road (BACK_CLEAR), of the houses already placed and of the temples
  const back = [], all = houses.slice();
  const taken = (x, y) => {
    for (const h of all) { const dx = x - h.x, dy = y - h.y; if (dx * dx + dy * dy > 400) continue;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx; if (t > -0.3 && t < h.depth + 0.3 && Math.abs(u) < h.width / 2 + 0.3) return true; }
    for (const t of temples) if (Math.hypot(x - t.x, y - t.y) < t.half * 1.5 + 2) return true;
    return false;
  };
  const roadClear = (x, y) => {
    if (track.net && track.net.roadGap(x, y) < BACK_CLEAR + 1.5) return false;
    for (const j of near(x, y, 16)) {
      const q = P[j], tx = Math.cos(q.heading), ty = Math.sin(q.heading), dx = x - q.x, dy = y - q.y;
      if (Math.abs(dx * tx + dy * ty) > 0.75) continue;
      const lat = -dx * ty + dy * tx;
      if (Math.abs(lat) < sideWall(q, Math.sign(lat) || 1) + BACK_CLEAR) return false;
    }
    return true;
  };
  const gable = kit.variants.filter((v) => v.roof === 'gable');
  for (const f of houses) {
    const into = intoCity(track, f.s), rows = Math.round(BACK.rows * smooth(TAPER.none + 40, TAPER.full + 120, into) + (rand() - 0.5) * 0.8);
    let off = f.depth;
    for (let r = 1; r <= rows; r++) {
      off += BACK.lane[0] + rand() * (BACK.lane[1] - BACK.lane[0]);
      const pool = (rand() < 0.15 ? kit.variants : gable).filter((v) => v.width <= f.kitWidth + 1.0);
      const v = pool[Math.floor(rand() * pool.length)] || gable[0];
      const depth = kit.depth * (0.85 + 0.3 * rand());
      const x = f.x + f.nx * off, y = f.y + f.ny * off, tx = -f.ny, ty = f.nx, hw = v.width / 2;
      let ok = true;
      for (const u of [-hw, 0, hw]) for (const t of [0, depth / 2, depth]) {
        const px = x + tx * u + f.nx * t, py = y + ty * u + f.ny * t;
        if (!roadClear(px, py) || taken(px, py)) { ok = false; break; }
      }
      if (!ok) break;
      const wo = WALL_ODDS[v.roof !== 'flat' ? 'old' : 'modern']; let rr = rand(), wall = 0;
      while (wall < wo.length - 1 && rr > wo[wall]) { rr -= wo[wall]; wall++; }
      const roof = roofCount++ % 3 === 0 ? 0 : 1 + (rand() < 0.5 ? 0 : 1);
      // the house faces the lane (toward the street); its floor follows the land under it later (base = street's)
      const h = { id: v.id, side: f.side, x, y, nx: f.nx, ny: f.ny, width: v.width, kitWidth: v.width, depth, depthScale: depth / kit.depth,
        base: f.base, rise: 0, s: f.s, wall: WALLS[wall], roof: ROOFS[roof], tint: rand(), row: r };
      back.push(h); all.push(h);
      off += depth;
    }
  }
  const stand = track.net ? temples.filter((t) => track.net.roadGap(t.x, t.y) > t.half + 2) : temples;
  // the old city's alleys (galli.js): their fronts (`alley`), the rows behind them and the walls across what stays open between two fronts
  const lanes = galliPlan(track, kit, [...houses, ...back, ...stand.map((t) => ({ x: t.x - t.nx * (t.half + 1), y: t.y - t.ny * (t.half + 1), nx: t.nx, ny: t.ny, width: 2 * t.half + 2, depth: 2 * t.half + 2 }))]);
  return { houses, cover, temples: stand, back, alley: lanes.fronts, behind: lanes.back, gaps: lanes.open };
}
// every house of the plan, wherever it stands
export const allHouses = (plan) => [...plan.houses, ...plan.back, ...(plan.alley || []), ...(plan.behind || [])];

// solid(x, y, z): is this point (physics axes, z = metres above sea level) inside a house or a temple? For the chase
// camera (camera.js addCameraBlocker). Roofs count up to their ridge, 2.5 m over the top of the walls.
export function houseSolid(plan, kit) {
  const H = Object.fromEntries([...kit.variants, ...(kit.temples || [])].map((v) => [v.id, v.height]));
  const items = [...allHouses(plan), ...plan.temples.map((t) => ({ ...t, x: t.x - t.nx * t.half, y: t.y - t.ny * t.half, width: 2 * t.half, depth: 2 * t.half }))];
  const look = houseLookup(items, 0);
  return (x, y, z) => {
    if (!look(x, y)) return false;
    for (const h of items) {
      const dx = x - h.x, dy = y - h.y; if (dx * dx + dy * dy > 900) continue;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx;
      if (t > -0.2 && t < h.depth && Math.abs(u) < h.width / 2 && z < h.base + (H[h.id] || 8) + 2.5) return true;
    }
    return false;
  };
}

// world (track ground plane) corners of a house's footprint, front left, front right, back right, back left
export function footprint(h) {
  const tx = -h.ny, ty = h.nx, hw = h.width / 2;
  return [[h.x - tx * hw, h.y - ty * hw], [h.x + tx * hw, h.y + ty * hw],
    [h.x + tx * hw + h.nx * h.depth, h.y + ty * hw + h.ny * h.depth], [h.x - tx * hw + h.nx * h.depth, h.y - ty * hw + h.ny * h.depth]];
}

// inHouse(x, y): is this spot inside a house (plus `pad` metres)? For the trees, stones and grass.
export function houseLookup(houses, pad = 1.0, cell = 16) {
  const g = new Map();
  houses.forEach((h, k) => {
    const f = footprint(h), xs = f.map((p) => p[0]), ys = f.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - pad) / cell); i <= Math.floor((Math.max(...xs) + pad) / cell); i++)
      for (let j = Math.floor((Math.min(...ys) - pad) / cell); j <= Math.floor((Math.max(...ys) + pad) / cell); j++) {
        const key = i + ',' + j; if (!g.has(key)) g.set(key, []); g.get(key).push(k);
      }
  });
  return (x, y) => {
    for (const k of g.get(Math.floor(x / cell) + ',' + Math.floor(y / cell)) || []) {
      const h = houses[k], dx = x - h.x, dy = y - h.y;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx;
      if (t > -pad - 1.0 && t < h.depth + pad && Math.abs(u) < h.width / 2 + pad) return true;   // (-1: the eaves)
    }
    return false;
  };
}
