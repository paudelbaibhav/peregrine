// The grey shapes of track v1 (layer 1: ground and road together, real scale, no colour or texture yet).
// Plain arrays, no Three.js, so the browser (main.js) and the snapshot tool (tools/snapshot.mjs) draw the
// exact same geometry. Coordinates are Three.js style: x = east, y = up, z = -north (physics' y is -z here).
// Heights are relative to BASE so the numbers stay small.
import { EDGES, START_FINISH_AT } from './track.js';
import { WORLD } from './world.js';

export const BASE = WORLD.base; // m above sea level = 0 in the scene (the city's height)

// grey shades (0 black .. 1 white). Each surface gets its own grey so later layers know what to paint.
export const SHADE = { asphalt: 0.34, stone: 0.52, gravel: 0.64, verge: 0.46, wall: 0.78, rail: 0.72, barrier: 0.70,
  terrain: 0.58, water: 0.26, line: 0.92, peaks: 0.80 };

function part(name) { return { name, pos: [], col: [], idx: [] }; }
function vert(p, x, y, z, g) { p.pos.push(x, y, z); p.col.push(g, g, g); return p.pos.length / 3 - 1; }
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// a strip across the road at every centreline point: columns of sideways offsets (m, left +) -> height
function ribbon(track, name, cols, heightOf, shadeOf, every = 1) {
  const P = track.points, n = P.length, p = part(name);
  const rows = [];
  for (let i = 0; i < n; i += every) {
    const q = P[i], nx = -Math.sin(q.heading), ny = Math.cos(q.heading);
    rows.push(cols(q).map((d) => vert(p, q.x + nx * d, heightOf(q, d) - BASE, -(q.y + ny * d), shadeOf(q, d))));
  }
  for (let r = 0; r < rows.length; r++) {
    const a = rows[r], b = rows[(r + 1) % rows.length];
    for (let c = 0; c < a.length - 1; c++) p.idx.push(a[c], a[c + 1], b[c], a[c + 1], b[c + 1], b[c]);
  }
  return p;
}
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
// the wall line on one side (+1 left): where the city's house fronts stand, past their front yards (track.js YARDS)
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

// ---------------------------------------------------------------- the river (springs inside the loop about 200 m above the ford, crosses the road only there)
export function riverPath(track) {
  const F = track.points.filter((p) => p.ford);
  const M = F[Math.floor(F.length / 2)]; if (!M) return { pts: [], ford: null };      // (a lap without a river)
  const hx = Math.cos(M.heading), hy = Math.sin(M.heading), lx = -hy, ly = hx; // left = inside the loop
  const pts = [];
  for (let u = -200; u <= 950; u += 10) {           // u > 0 downstream (outside the loop), metres from the ford
    const wig = 35 * Math.sin(u / 140) * smooth(Math.abs(u) / 120);
    const x = M.x - lx * u + hx * wig, y = M.y - ly * u + hy * wig;
    const level = M.h - 0.15 + (u < 0 ? -u * 0.022 : -u * 0.008); // just under the road at the ford, falls toward the outside
    pts.push({ x, y, level, u });
  }
  return { pts, ford: M };
}

// ---------------------------------------------------------------- terrain
// Two grids: a fine one (4 m) round the track, so the ground can hug the road edges, and a coarse one (16 m)
// out to the horizon, sitting a little lower under the fine one.
export function makeTerrain(track, { spacing = 4, nearMargin = 250, margin = 900, farSpacing = 16, hills: opts_hills = null, land = true } = {}) {
  const P = track.points, n = P.length;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of P) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  minX -= margin; maxX += margin; minY -= margin; maxY += margin;
  const amp = { city: 4, river: 10, mountain: 50 };
  // 1. coarse field: smooth blend of road heights and of how hilly each part is (inverse-distance weights)
  const C = 40, cw = Math.ceil((maxX - minX) / C) + 1, ch = Math.ceil((maxY - minY) / C) + 1;
  // (and how far it is to the nearest wall, smoothly, so hills rise away from the road without steps)
  const coarseH = new Float32Array(cw * ch), coarseA = new Float32Array(cw * ch), coarseD = new Float32Array(cw * ch);
  const SECTIONS = ['city', 'river', 'mountain'], coarseS = SECTIONS.map(() => new Float32Array(cw * ch)); // how much each part of the lap owns this spot
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const x = minX + i * C, y = minY + j * C; let sw = 0, sh = 0, sa = 0, dmin = Infinity; const ss = [0, 0, 0];
    for (let k = 0; k < n; k += 4) {
      const p = P[k], d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
      dmin = Math.min(dmin, Math.sqrt(d2) - p.wall);
      if (k % 8) continue;
      const w = 1 / (d2 + 400); sw += w; sh += w * p.h; sa += w * amp[p.section];
      const w2 = 1 / (d2 * d2 + 1e6); ss[SECTIONS.indexOf(p.section)] += w2; // sharper, so each part owns its own land
    }
    const st = ss[0] + ss[1] + ss[2]; SECTIONS.forEach((_, k) => { coarseS[k][j * cw + i] = ss[k] / st; });
    coarseH[j * cw + i] = sh / sw; coarseA[j * cw + i] = sa / sw; coarseD[j * cw + i] = Math.max(0, dmin);
  }
  const bil = (arr, x, y) => {
    const fx = Math.max(0, Math.min(cw - 1.001, (x - minX) / C)), fy = Math.max(0, Math.min(ch - 1.001, (y - minY) / C));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    return arr[j * cw + i] * (1 - u) * (1 - v) + arr[j * cw + i + 1] * u * (1 - v) + arr[(j + 1) * cw + i] * (1 - u) * v + arr[(j + 1) * cw + i + 1] * u * v;
  };
  // 2. spatial hash of centreline points for the exact nearby road
  const H = 30, hash = new Map();
  P.forEach((p, k) => { const key = Math.floor(p.x / H) + ',' + Math.floor(p.y / H); (hash.get(key) || hash.set(key, []).get(key)).push(k); });
  // the nearest road point, and the nearest point on ANOTHER part of the lap (where two legs run side by side,
  // like the switchbacks, the ground has to slope from one road to the other instead of stepping)
  function nearRoad(x, y) {
    const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = -1, bd = Infinity;
    const cand = [];
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of hash.get((cx + a) + ',' + (cy + b)) || []) {
      const d = (P[k].x - x) ** 2 + (P[k].y - y) ** 2; cand.push([k, d]); if (d < bd) { bd = d; best = k; }
    }
    if (best < 0) return null;
    let other = -1, od = Infinity;
    for (const [k, d] of cand) { const gap = Math.abs(k - best); if (Math.min(gap, n - gap) > 80 && d < od) { od = d; other = k; } }
    const at = (k) => { const q = P[k]; return { q, d: -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading) }; };
    return { ...at(best), other: other >= 0 ? at(other) : null };
  }
  const groundOf = (r) => roadH(r.q, Math.max(-r.q.wall - 1, Math.min(r.q.wall + 1, r.d))) - 0.25; // a little under the road and verge
  const river = riverPath(track);
  const RH = 25, rhash = new Map();
  river.pts.forEach((p, k) => { const key = Math.floor(p.x / RH) + ',' + Math.floor(p.y / RH); (rhash.get(key) || rhash.set(key, []).get(key)).push(k); });
  function nearRiver(x, y) {
    const cx = Math.floor(x / RH), cy = Math.floor(y / RH); let best = -1, bd = Infinity;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const k of rhash.get((cx + a) + ',' + (cy + b)) || []) {
      const d = (river.pts[k].x - x) ** 2 + (river.pts[k].y - y) ** 2; if (d < bd) { bd = d; best = k; }
    }
    return best < 0 ? null : { p: river.pts[best], dist: Math.sqrt(bd) };
  }
  const noise = (x, y) => 0.5 + 0.5 * (0.55 * Math.sin(x / 97 + 1.3) * Math.cos(y / 83 - 0.4) + 0.3 * Math.sin((x - y) / 47) + 0.15 * Math.cos((x + 2 * y) / 29));

  // The ground is built in two halves so a Blender-made terrain can replace the hills while the road stays exact:
  // fieldsAt() is everything the road and the river decide (from this file, always), hills are the free land shape
  // (by default the smooth noise below, or the heights the Blender terrain add-on baked, see terrain.js).
  function fieldsAt(x, y) {
    const f = { C: bil(coarseH, x, y), A: bil(coarseA, x, y), F: smooth((bil(coarseD, x, y) - 15) / 200),
      E: smooth(Math.min(x - minX, maxX - x, y - minY, maxY - y) / 300),
      city: bil(coarseS[0], x, y), riverPart: bil(coarseS[1], x, y), mountain: bil(coarseS[2], x, y), riverDist: 999, road: NaN, wR: 1, bed: NaN, s: 1, river: 1, roadDist: 999 };
    // the river: a bed 1.6 m under the water, banks rising, fading back into the hills by 70 m away
    const r = nearRiver(x, y);
    if (r) { f.bed = r.p.level - 1.6 + 0.35 * Math.max(0, r.dist - 12); f.s = smooth((r.dist - 20) / 50); f.riverDist = r.dist; }
    const near = nearRoad(x, y);
    if (near) {
      // the road's own ground: level with the road (and its lean) out to 12 m past the wall, so no hill
      // ever pokes through the road between grid points; then it blends into the hills over 16 m
      const q = near.q, ad = Math.abs(near.d);
      let roadGround = groundOf(near);
      const o = near.other;
      if (o) { // another leg nearby: slope evenly from this road's wall to that one's
        // (each road keeps 7 m of level ground past its wall so no slope ever covers the road)
        const tA = Math.max(0, ad - q.wall - 7), tB = Math.max(0, Math.abs(o.d) - o.q.wall - 7);
        if (tB < 60) { const w = (tA / (tA + tB + 1e-6)) * (1 - smooth((tB - 30) / 30)); roadGround += (groundOf(o) - roadGround) * w; }
      }
      // (the land keeps to the one wall line the terrain was baked with: the city's front yards (track.js YARDS)
      // reach at most 3.4 m past it, inside the 7 m of level ground, and are drawn as the verge on top)
      const qw = q.wall;
      f.road = roadGround; f.wR = smooth((ad - qw - 7) / 30); f.roadDist = ad - qw;
      // the river cuts through everything except the road's own level ground;
      // at the ford it runs through the verge on both sides, right up to the road edge
      f.river = (q.ford ? ad > q.width / 2 + 0.5 : ad > qw + 7) ? 1 : 0;
    }
    return f;
  }
  // the height from the fields and the hills (metres the land rises above the road's own smooth level)
  function combine(f, hills) {
    let h = f.C + f.F * hills;
    h = BASE - 5 + (h - BASE + 5) * f.E;
    const riverBed = Number.isNaN(f.bed) ? Infinity : f.bed * (1 - f.s) + h * f.s;
    if (!Number.isNaN(f.road)) h = f.road + (h - f.road) * f.wR;
    if (f.river) h = Math.min(h, riverBed);
    return h;
  }
  const defaultHills = (x, y, f) => f.A * noise(x, y);
  let hillsAt = opts_hills || defaultHills;
  // Height of the ground at (x, y), metres above sea level.
  function heightAt(x, y) { const f = fieldsAt(x, y); return combine(f, hillsAt(x, y, f)); }

  const inner = { minX: minX + margin - nearMargin, maxX: maxX - margin + nearMargin, minY: minY + margin - nearMargin, maxY: maxY - margin + nearMargin };
  function grid(name, b, step, under) {
    const nx = Math.ceil((b.maxX - b.minX) / step) + 1, ny = Math.ceil((b.maxY - b.minY) / step) + 1;
    const p = part(name);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = b.minX + i * step, y = b.minY + j * step;
      let h = heightAt(x, y) - BASE;
      if (under && under(x, y)) h -= 3;          // tucked under the fine grid
      vert(p, x, h, -y, SHADE.terrain);
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, bb = a + 1, c = a + nx, d = c + 1;
      p.idx.push(a, c, bb, bb, c, d);
    }
    return p;
  }
  const near = land && grid('terrain', inner, spacing);              // (land: false: only the heights, no grey hills to draw)
  const far = land && grid('terrain-far', { minX, maxX, minY, maxY }, farSpacing,
    (x, y) => x > inner.minX + 20 && x < inner.maxX - 20 && y > inner.minY + 20 && y < inner.maxY - 20);
  return { terrain: near, far, heightAt, fieldsAt, combine, bounds: { minX, maxX, minY, maxY }, inner, spacing, farSpacing, river };
}

// ---------------------------------------------------------------- everything
export function buildTrackMesh(track, opts = {}) {
  const parts = [];
  // the road itself, five columns across so the banking shows
  parts.push(ribbon(track, 'road', (q) => [-q.width / 2, -q.width / 4, 0, q.width / 4, q.width / 2], roadH,
    (q) => SHADE[q.surface]));
  // the verge between the road edge and the wall, both sides
  // (at the ford the verge sinks under the water, so the river reaches the road edge)
  const vergeH = (q, d) => roadH(q, d) - (q.ford && Math.abs(d) > q.width / 2 + 0.1 ? 0.5 : 0.02);
  parts.push(ribbon(track, 'verge-left', (q) => [q.width / 2, q.width / 2 + 0.3, sideWall(q, 1)], vergeH, () => SHADE.verge));
  parts.push(ribbon(track, 'verge-right', (q) => [-sideWall(q, -1), -q.width / 2 - 0.3, -q.width / 2], vergeH, () => SHADE.verge));
  // walls and rails: a vertical face at the wall line (two-sided)
  for (const side of [1, -1]) {
    const P = track.points, n = P.length, p = part(side > 0 ? 'wall-left' : 'wall-right'), rows = [];
    for (let i = 0; i < n; i++) {
      const q = P[i], d = side * sideWall(q, side), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d, hb = roadH(q, d) - BASE - 0.3;
      const g = SHADE[EDGES[q.section].kind];
      rows.push([vert(p, x, hb, -y, g), vert(p, x, hb + 0.3 + q.wallH, -y, g)]);
    }
    for (let r = 0; r < n; r++) { const a = rows[r], b = rows[(r + 1) % n]; p.idx.push(a[0], b[0], a[1], a[1], b[0], b[1]); }
    p.doubleSided = true;
    parts.push(p);
  }
  // start/finish line
  {
    const sf = part('start-line'), q = track.points[START_FINISH_AT], w = q.width / 2;
    const c = Math.cos(q.heading), s = Math.sin(q.heading), nx = -s, ny = c;
    const corner = (a, d) => vert(sf, q.x + c * a + nx * d, roadH(q, d) - BASE + 0.03, -(q.y + s * a + ny * d), SHADE.line);
    const A = corner(-0.4, -w), B = corner(-0.4, w), Cc = corner(0.4, w), D = corner(0.4, -w);
    sf.idx.push(A, D, B, B, D, Cc);
    sf.doubleSided = true;
    parts.push(sf);
  }
  const T = makeTerrain(track, opts);
  if (T.terrain) parts.push(T.terrain, T.far);
  // water: a flat grey ribbon along the river, just under the road at the ford
  {
    const R = T.river.pts, w = part('water');
    const rows = R.map((r, k) => {
      const a = R[Math.max(0, k - 1)], b = R[Math.min(R.length - 1, k + 1)];
      const hx = b.x - a.x, hy = b.y - a.y, hl = Math.hypot(hx, hy), lx = -hy / hl, ly = hx / hl;
      return [-9, 9].map((d) => vert(w, r.x + lx * d, r.level - BASE, -(r.y + ly * d), SHADE.water));
    });
    for (let k = 0; k < rows.length - 1; k++) { const a = rows[k], b = rows[k + 1]; w.idx.push(a[0], a[1], b[0], a[1], b[1], b[0]); }
    w.doubleSided = true;
    parts.push(w);
  }
  // the Himalayas: a far ridge to the north (about 40 km), seen over everything, never reachable
  {
    const m = part('himalayas'), cx = (T.bounds.minX + T.bounds.maxX) / 2;
    const ridge = [], front = [], back = [];
    for (let k = 0; k <= 120; k++) {
      const x = cx - 60000 + k * 1000;
      const peak = 2600 + 1300 * Math.abs(Math.sin(k * 0.37) * Math.sin(k * 0.113 + 1)) + 500 * Math.abs(Math.sin(k * 1.7));
      front.push(vert(m, x, -300, -(38000), SHADE.peaks * 0.85));
      ridge.push(vert(m, x + 300 * Math.sin(k * 2.3), peak, -(41000 + 900 * Math.sin(k * 0.9)), SHADE.peaks));
      back.push(vert(m, x, -300, -(45000), SHADE.peaks * 0.85));
    }
    for (let k = 0; k < 120; k++) {
      m.idx.push(front[k], front[k + 1], ridge[k], ridge[k], front[k + 1], ridge[k + 1]);
      m.idx.push(ridge[k], ridge[k + 1], back[k], back[k], ridge[k + 1], back[k + 1]);
    }
    m.doubleSided = true; m.noFog = true;
    parts.push(m);
  }
  return { parts, terrain: T };
}
