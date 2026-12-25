// The environment effects' logic (envfx.js draws it): where the prayer flags hang, what the pigeons, the far birds,
// the leaves and litter and the far rock slides do each frame. Plain numbers, no three.js, so the physics bundle
// (test/envfx.mjs) runs it in Node. Effects only: nothing here is read by the physics, and nothing here writes to
// the track, the car or the wind.
//
// Coordinates as track.js: x east, y north, z up, heights in metres above sea level (absolute).
// The wind comes in as wind.js' own windAt(w, x, y, z) and its state w, passed in by the caller (this file can't
// import wind.js, which imports three.js).
import { made } from './engine/made.js';

// the wall line (house fronts) on one side of a track point, +1 left (track.js wallOf; plain track objects without
// front yards fall back to the one wall line)
const wallSide = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

export const ENVFX = {
  // 1. prayer flags (lungta) across the city streets
  flag: { w: 0.25, h: 0.3, gap: 0.06,          // m: one flag, and the gap between two on the string
    every: [25, 60],                            // m between two strings along the city streets
    attach: [5.4, 6.2],                         // m above the road where a string is tied to the house fronts
    minClear: 4.0,                              // m: no flag's lower edge ever lower than this above the road
    sag: [0.03, 0.05],                          // the string's sag, as a share of its span (plus 0.25 m)
    squareStrings: 3,                           // strings from each temple's roof down across the square
    lift: 0.12, maxLift: 1.25,                  // wind on a flag's face swings it up about its string (rad): tanh rule
    flap0: 0.012, flap1: 0.006, flapMax: 0.06,  // m: the travelling wave's height (still air, per m/s of wind, most)
    colours: [[0.16, 0.33, 0.66], [0.86, 0.85, 0.80], [0.70, 0.17, 0.13], [0.20, 0.52, 0.26], [0.88, 0.74, 0.22]],   // blue, white, red, green, yellow (sRGB)
    fade: 0.18 },                               // how far each colour is faded toward a dusty grey
  // 2. pigeons on the temple square
  pigeon: { count: 40, pad: 15, groups: 4,      // birds; m of street either side of the square's two bends they walk on; flocks on the ground
    ttc: [1.6, 2.4],                            // s: time-to-reach-me that makes a bird fly (each bird its own)
    minDist: 6,                                 // m: and closer than this it flies whatever the car's speed
    closing: 1.0,                               // m/s: slower than this toward the bird counts as not coming
    stagger: 0.3,                               // s: most a bird waits once alerted (so they don't all go on one frame)
    contagion: 3.0,                             // m: a bird taking off alerts others this close
    alt: [12, 18],                              // m above the square they climb to (rooftops are up to ~12 m)
    circleR: [16, 26],                          // m: the circle they wheel round over the square
    speed: [5, 11],                             // m/s flying
    land: [6, 20],                              // s after take-off before they try to land again ...
    landClear: 40 },                            // ... and only once the car is this far away
  // 3. far birds circling over the valley, always some of them ahead of the camera
  birds: { count: 24, dist: [60, 320], height: [30, 95], radius: [25, 70], speed: [8, 13], scale: 2.4, wander: [0.6, 2.2], heightDrift: 12,
    away: 480, back: [130, 380],                // m: past `away` from the camera a bird turns up again `back` m off, ahead of it
    clear: 22 },                                // m: never lower than this over the land under it (Dec 22: some flew inside the hills)
  // 3b. flocks that cross the view (Dec 22): white egrets, or dark mynas
  flock: { flocks: 3, birds: 16, ahead: [140, 300], side: [110, 190], clear: [28, 60], speed: [11, 15], wait: [4, 16], spread: [9, 5, 3], scale: [2.0, 1.5] },
  // 3c. small birds on the road's edge that burst up when the car comes, and birds that burst out of a tree
  flush: { groups: 20, birds: 9, keep: 45,      // groups round the lap outside the city; m kept clear of the water and of each other's end
    ttc: [0.95, 1.6], minDist: 9, up: [3, 5], away: [8, 13], gone: 7, back: 170, scale: 2.0,     // s, m, m/s, s in the air till they are gone, m the camera must be off before they sit there again
    trees: { every: [7, 18], birds: 12, dist: [35, 75], scale: 2.0 } },     // s between two bursts from a tree, m ahead of the camera
  // 4-5. leaves and litter on the road near the camera, thrown up by the car; a slow trickle from trees. (Dec 22: they used to
  // be strewn round the camera at random, nearly all in the gutter, so few were ever in the car's way. Now every 2 m of the
  // road has its own, the same ones each lap, laid far ahead: thick under trees, thin elsewhere, less where wheels run.)
  leaf: { pool: 1700, step: 2, ahead: 88, behind: 16, far: 70, recycle: 95,       // m: laid from `behind` the camera to `ahead` of it
    city: 6, tree: 1.5, most: 30, open: 1.2,    // leaves per 2 m of road: in the city, more for each leafy tree close by, at most, and out in the open
    kick: 5,                                    // m/s: a car slower than this stirs none with its nose
    lift: 4.0,                                  // m/s of wind that picks a lying leaf up
    dragH: 2.6, dragV: 6.5,                     // 1/s: air drag sideways and up/down (falls at ~1.5 m/s)
    flutter: 3.5,                               // m/s² of sideways flutter while falling
    maxH: 20, maxUp: 6, maxDown: 3,             // m/s caps, so nothing goes crazy at 200 km/h
    treeR: 22,                                  // m: how close a leafy tree must be to shed on the road
    fallEvery: 0.8,                             // s between two falling leaves from near trees (on average)
    fallNear: 60,                               // m: only trees this close to the camera drop leaves
    tiles: 6, papers: 2 },                      // the sheet: 6 leaf colours, then 2 papers
  // 5b. leaves in the air under trees: drawn and moved by the graphics card alone (envfx.js), this many at most
  air: { count: 1400, box: [66, 15, 66], ahead: 25, trees: 26 },     // m round a spot ahead of the camera; leafy trees within 45 m for the full number
  // 5c. fruit that rolls off the market's tables as the car rushes by (Dec 22)
  fruit: { pool: 620, per: [12, 20], soon: 3.8, over: 2.6, reach: 15, minSpeed: 7, out: [1.8, 5.6],    // from one stall; s before the car is there; s over which they go; m from the road's middle; m/s it must be doing; m/s they leave the table with
    bounce: 0.42, roll: 0.5, back: 120 },      // bounce off the ground, m/s² it slows by, m the camera must be off before the table is full again
  // 6. rock slides on far mountain slopes
  rock: { on: false,   // (Dec 21, his call: no boulders rolling anywhere)
    spots: [4, 6], dist: [150, 800], minSlope: 33,   // m from the track, degrees
    every: [60, 120],                           // s between two slides (one at a time, anywhere)
    viewMin: 150,                               // m: only at a spot in view and at least this far from the camera
    rocks: [6, 15], size: [0.5, 1.4],           // per slide; m
    bounce: 0.35, friction: 0.82, maxLife: 28, keepOff: 60,   // restitution, tangential keep, s, m from the road
    puff: [3, 8], puffEvery: 0.35, puffSpeed: 2.0,           // m dust cloud per impact, s between two from one rock, m/s impact
    dust: [0.52, 0.46, 0.38] },
};

// ---------------------------------------------------------------- small deterministic helpers
export function rng(seed) {             // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lerp = (a, b, f) => a + (b - a) * f;
const pick = (R, [a, b]) => a + (b - a) * R();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roadH = (q, d) => q.h - d * Math.tan(q.bank || 0);
// the drawn road (road.js): the road itself at roadH, its shoulders out to the wall 2 cm lower
const roadSurf = (q, d) => roadH(q, d) - (Math.abs(d) > q.width / 2 + 0.01 ? 0.02 : 0);

// ---------------------------------------------------------------- the road under a point
// nearest track point (within ~10 m) and the ground height there: the road's own surface (with its bank) out to the
// wall line, else the land (heightAt)
export function makeGround(track, heightAt, cell = 10) {
  const P = track.points, g = new Map();
  P.forEach((p, i) => { const k = Math.floor(p.x / cell) * 65536 + Math.floor(p.y / cell); let a = g.get(k); if (!a) g.set(k, a = []); a.push(i); });
  function nearest(x, y) {
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell);
    let best = -1, bd = Infinity;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const a = g.get(i * 65536 + j); if (!a) continue;
      for (const k of a) { const p = P[k], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = k; } }
    }
    if (best < 0) return null;
    const q = P[best], tx = Math.cos(q.heading), ty = Math.sin(q.heading), dx = x - q.x, dy = y - q.y;
    return { i: best, q, along: dx * tx + dy * ty, d: -dx * ty + dy * tx };
  }
  function at(x, y) {
    const n = nearest(x, y);
    if (n && Math.abs(n.d) <= (wallSide(n.q, Math.sign(n.d)) || n.q.width / 2) + 0.2) return { h: roadSurf(n.q, n.d) + n.along * (n.q.grade || 0), n };
    return { h: heightAt ? heightAt(x, y) : (n ? n.q.h : 0), n };
  }
  return { nearest, at };
}

// ---------------------------------------------------------------- 1. prayer flags
// Strings across the city streets, tied to the house fronts on both sides at the second floor, every 25-60 m,
// plus a few from each temple's roof down across the square. Returns { strings, flags }:
//   string { a: [x, y, z], b: [x, y, z], sag, pts: [[x, y, z] ...] (the hanging curve), clear (lowest m above road) }
//   flag   { x, y, z (top edge middle), hx, hy (along the string, level), col: [r, g, b] sRGB, ci (0-4: which of the five), phase, string }
export function placeFlags(track, houses, seed = 1) {
  const F = ENVFX.flag, P = track.points, n = P.length, R = rng(seed * 7919 + 17);
  if (!houses || !houses.plan) return { strings: [], flags: [] };
  const plan = houses.plan, kitVar = {};
  for (const v of (houses.kit && houses.kit.variants) || []) kitVar[v.id] = v;
  // the house whose front stands at the wall point (x, y): its eaves height (m above sea level), or null
  const fronts = plan.houses;
  const houseAt = (x, y) => {
    for (const h of fronts) {
      const dx = x - h.x, dy = y - h.y; if (dx * dx + dy * dy > (h.width / 2 + 1) ** 2 + 4) continue;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx;
      if (Math.abs(u) <= h.width / 2 - 0.3 && t > -0.6 && t < 0.8) { const v = kitVar[h.id]; return { h, eaves: h.base + (v ? v.height : 7) }; }
    }
    return null;
  };
  const wallPt = (q, side) => ({ x: q.x - Math.sin(q.heading) * side * wallSide(q, side), y: q.y + Math.cos(q.heading) * side * wallSide(q, side) });
  const strings = [];
  // the lowest the curve comes above the road under it (m), and the road height under each curve point
  const clearance = (pts) => {
    let worst = Infinity;
    for (const [x, y, z] of pts) {
      let best = null, bd = Infinity;
      for (let k = 0; k < n; k += 1) { const p = P[k], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = k; } }
      const q = P[best], d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading);
      if (d > wallSide(q, 1) + 0.5 || d < -wallSide(q, -1) - 0.5) continue;   // not over this road
      worst = Math.min(worst, z - F.h - roadH(q, clamp(d, -wallSide(q, -1), wallSide(q, 1))));
    }
    return worst;
  };
  const hang = (a, b, sag) => {
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(2, Math.ceil(span));
    const pts = [];
    for (let k = 0; k <= m; k++) { const f = k / m; pts.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f) - 4 * sag * f * (1 - f)]); }
    return pts;
  };
  const tryString = (a, b) => {
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const sag = 0.25 + pick(R, F.sag) * span;
    const pts = hang(a, b, sag), clear = clearance(pts);
    if (!(clear >= F.minClear)) return false;
    strings.push({ a, b, sag, pts, clear });
    return true;
  };
  // across the streets: city points with a house front on both sides
  const city = [];
  for (let i = 0; i < n; i++) if (P[i].section === 'city') city.push(i);
  if (city.length) {
    // walk the city in order (it wraps past the start line)
    let i0 = city.findIndex((i) => P[(i - 1 + n) % n].section !== 'city'); if (i0 < 0) i0 = 0;
    const order = city.slice(i0).concat(city.slice(0, i0));
    let k = Math.floor(pick(R, F.every) * 0.5);
    while (k < order.length) {
      let placed = false;
      for (let tries = 0; tries < 8 && k + tries < order.length && !placed; tries++) {
        const q = P[order[k + tries]];
        if (q.turn && /Temple square/.test(q.turn)) break;
        const skew = (R() - 0.5) * 4;            // m: not every string straight across
        const j = order[Math.min(order.length - 1, Math.max(0, k + tries + Math.round(skew)))], q2 = P[j];
        const A = wallPt(q, 1), B = wallPt(q2, -1), ha = houseAt(A.x, A.y), hb = houseAt(B.x, B.y);
        if (!ha || !hb) continue;
        const za = Math.min(roadH(q, wallSide(q, 1)) + pick(R, F.attach), ha.eaves - 0.4), zb = Math.min(roadH(q2, -wallSide(q2, -1)) + pick(R, F.attach), hb.eaves - 0.4);
        // tied 5 cm into the front, so the knot sits on the wall
        const ia = [A.x + (-Math.sin(q.heading)) * 0.05, A.y + Math.cos(q.heading) * 0.05, za];
        const ib = [B.x - (-Math.sin(q2.heading)) * 0.05, B.y - Math.cos(q2.heading) * 0.05, zb];
        placed = tryString(ia, ib);
      }
      k += Math.round(pick(R, F.every));
    }
  }
  // the temple square: from each temple's roof down to the house fronts across the road
  for (const t of plan.temples || []) {
    const kind = houses.kit && houses.kit.temples ? houses.kit.temples.find((v) => v.id === t.id) : null;
    const top = t.base + (kind ? kind.height : 11) * 0.72;
    const q0 = P.reduce((best, p, i) => (Math.hypot(p.x - t.x, p.y - t.y) < Math.hypot(P[best].x - t.x, P[best].y - t.y) ? i : best), 0);
    for (let m = 0; m < F.squareStrings; m++) {
      const off = Math.round((m - (F.squareStrings - 1) / 2) * 9 + (R() - 0.5) * 3);
      const q = P[(q0 + off + n) % n], B = wallPt(q, -t.side), hb = houseAt(B.x, B.y);
      if (!hb) continue;
      const zb = Math.min(roadH(q, -t.side * wallSide(q, -t.side)) + pick(R, F.attach), hb.eaves - 0.4);
      // from the temple's upper roof edge (its middle, nudged toward the street), to the house front
      const a = [t.x - t.nx * (kind ? kind.half * 0.4 : 2), t.y - t.ny * (kind ? kind.half * 0.4 : 2), top];
      tryString(a, [B.x - t.side * -Math.sin(q.heading) * 0.05, B.y - t.side * Math.cos(q.heading) * 0.05, zb]);
    }
  }
  // the flags along each string, the Tibetan order blue, white, red, green, yellow, again and again
  const flags = [];
  strings.forEach((st, si) => {
    const pts = st.pts, L = [0];
    for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]));
    const total = L[L.length - 1], stepL = F.w + F.gap, start = (total - Math.floor((total - 0.6) / stepL) * stepL) / 2;
    const hx0 = st.b[0] - st.a[0], hy0 = st.b[1] - st.a[1], hl = Math.hypot(hx0, hy0) || 1;
    let c = Math.floor(R() * 5);
    for (let a = start; a <= total - 0.3; a += stepL) {
      let k = 0; while (k < L.length - 2 && L[k + 1] < a) k++;
      const f = (a - L[k]) / (L[k + 1] - L[k] || 1), p = pts[k], q = pts[k + 1];
      const base = F.colours[c % 5], g = 0.62, fd = F.fade * (0.6 + 0.8 * R());
      const col = base.map((v) => clamp(lerp(v, g, fd) * (0.92 + 0.12 * R()), 0, 1));
      flags.push({ x: lerp(p[0], q[0], f), y: lerp(p[1], q[1], f), z: lerp(p[2], q[2], f), hx: hx0 / hl, hy: hy0 / hl, col, ci: c % 5, phase: R(), string: si });
      c++;
    }
  });
  return { strings, flags };
}

// The car's part of the wind at a point (m/s): the full wind there minus the valley breeze alone. Zero when no car
// is near; what whips the flags and lifts the leaves.
export function gustAt(windAt, w, x, y, z) {
  const a = windAt(w, x, y, z), b = windAt({ t: w.t, cars: [] }, x, y, z);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// How far a flag swings up about its string (rad) for the wind on its face wn (m/s): the same rule as the shader.
export function flagLift(wn) {
  const F = ENVFX.flag;
  return F.maxLift * Math.tanh(F.lift * wn * (1 + 0.12 * Math.abs(wn)));
}

// ---------------------------------------------------------------- 2. pigeons
export const IDLE = 0, ALERT = 1, TAKEOFF = 2, FLOCK = 3, LANDING = 4;

// Does a car at (car.x, car.y, car.z) moving at (car.vx, car.vy) scare a bird at b? Time-to-reach rule: the time
// it takes the car to get here at its speed toward the bird, under the bird's own limit, or just too close.
export function scares(b, car, ttcLimit) {
  if (!car) return false;
  const dx = b.x - car.x, dy = b.y - car.y, dz = (b.z - (car.z ?? b.z)), d = Math.hypot(dx, dy, dz * 0.5);
  if (d < ENVFX.pigeon.minDist) return true;
  const closing = (dx * car.vx + dy * car.vy) / Math.max(d, 1e-3);   // the car's speed toward the bird
  return closing > ENVFX.pigeon.closing && d / closing < ttcLimit;
}

function makePigeons(track, ground, R) {
  const G = ENVFX.pigeon, P = track.points, n = P.length;
  const sq = []; P.forEach((p, i) => { if (p.turn && /Temple square/.test(p.turn)) sq.push(i); });
  if (!sq.length) return { birds: [], centre: null };
  const i0 = sq[0] - G.pad, i1 = sq[sq.length - 1] + G.pad;
  let cx = 0, cy = 0, ch = 0;
  for (const i of sq) { cx += P[i].x; cy += P[i].y; ch += P[i].h; }
  const centre = { x: cx / sq.length, y: cy / sq.length, h: ch / sq.length };
  // pigeons keep together: a few groups on the paving, each bird a couple of metres from its group's middle
  const groups = [];
  for (let g = 0; g < G.groups; g++) groups.push({ i: Math.floor(lerp(i0, i1 + 1, R())), d: (R() * 2 - 1) * 0.6 });
  const birds = [];
  for (let k = 0; k < G.count; k++) {
    const gr = groups[k % groups.length], q = P[((gr.i + Math.round((R() + R() - 1) * 4)) % n + n) % n];
    const d = clamp(gr.d * q.wall + (R() + R() - 1) * 2.2, -(q.wall - 0.5), q.wall - 0.5);
    const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d, z = ground.at(x, y).h;
    birds.push({ k, state: IDLE, x, y, z, vx: 0, vy: 0, vz: 0, hx: x, hy: y, hz: z, yaw: R() * Math.PI * 2, pitch: 0, roll: 0,
      ttc: pick(R, G.ttc), alt: centre.h + pick(R, G.alt), r: pick(R, G.circleR), dir: R() < 0.8 ? 1 : -1, timer: 0, landAt: 0,
      walk: 0, walkYaw: 0, peck: R() * 10, flap: R() * 6.28, flapAmp: 0, fold: 1 });
  }
  return { birds, centre };
}

function stepPigeons(S, dt, car) {
  const G = ENVFX.pigeon, B = S.pigeons, R = S.R, c = S.pigeonCentre;
  if (!c) return;
  const toCar = (b) => (car ? Math.hypot(b.x - car.x, b.y - car.y) : Infinity);
  const homeClear = (b) => !car || Math.hypot(b.hx - car.x, b.hy - car.y) > G.landClear;
  const launch = (b) => {   // off the ground: away from the car, up
    let ax = b.x - (car ? car.x : c.x), ay = b.y - (car ? car.y : c.y); const L = Math.hypot(ax, ay) || 1; ax /= L; ay /= L;
    if (car) { const sp = Math.hypot(car.vx, car.vy); if (sp > 1) { const sx = -car.vy / sp, sy = car.vx / sp, s = Math.sign(ax * sx + ay * sy) || 1; ax = ax * 0.5 + sx * s * 0.8; ay = ay * 0.5 + sy * s * 0.8; } }
    const sp = 4 + 2 * R(); b.vx = ax * sp; b.vy = ay * sp; b.vz = 3.5 + 1.5 * R();
    b.state = TAKEOFF; b.timer = 0; b.landAt = pick(R, G.land); b.fold = 0; S.counts.takeoffs++;
  };
  for (const b of B) {
    b.timer += dt;
    if (b.state === IDLE || b.state === LANDING) {
      if (scares(b, car, b.ttc)) {
        if (b.state === IDLE) { b.state = ALERT; b.timer = 0; b.wait = R() * G.stagger; if (S.firstAlert == null) S.firstAlert = toCar(b); }
        else { b.state = FLOCK; b.timer = 0; b.landAt = pick(R, G.land); }
      }
    }
    if (b.state === IDLE) {
      // pecking and walking about on the square
      b.peck += dt * (5 + 3 * Math.sin(b.k)); b.pitch = -0.45 * Math.max(0, Math.sin(b.peck)) ** 3;
      b.walk -= dt;
      if (b.walk <= 0) { b.walk = 0.6 + 2.5 * R(); b.walkYaw = R() < 0.5 ? b.yaw + (R() - 0.5) * 2 : Math.atan2(b.hy - b.y, b.hx - b.x); b.walking = R() < 0.6; }
      if (b.walking) {
        b.yaw += clamp(((b.walkYaw - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -3 * dt, 3 * dt);
        b.x += Math.cos(b.yaw) * 0.35 * dt; b.y += Math.sin(b.yaw) * 0.35 * dt;
        if (Math.hypot(b.x - b.hx, b.y - b.hy) > 4) b.walkYaw = Math.atan2(b.hy - b.y, b.hx - b.x);
        b.z = S.ground.at(b.x, b.y).h;
      }
      b.flapAmp = 0; b.fold = 1; b.roll = 0;
      continue;
    }
    if (b.state === ALERT) {
      b.pitch = 0.25; b.wait -= dt;
      if (b.wait <= 0) {
        launch(b);
        for (const o of B) if (o.state === IDLE && Math.hypot(o.x - b.x, o.y - b.y) < G.contagion) { o.state = ALERT; o.timer = 0; o.wait = 0.05 + R() * G.stagger; }
      }
      continue;
    }
    // flying: take-off, flock (boids over the square, fleeing the car, wheeling at rooftop height), landing
    let ax = 0, ay = 0, az = 0;
    if (b.state === TAKEOFF) {
      az += 4; if (b.timer > 0.7) { b.state = FLOCK; b.timer = 0; }
    } else if (b.state === FLOCK) {
      // the three boid rules (Reynolds): keep apart, match neighbours, keep together
      let sx = 0, sy = 0, sz = 0, mx = 0, my = 0, mz = 0, gx = 0, gy = 0, gz = 0, m = 0;
      for (const o of B) {
        if (o === b || o.state < TAKEOFF) continue;
        const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 1.44) { sx -= dx; sy -= dy; sz -= dz; }
        if (d2 < 64) { mx += o.vx; my += o.vy; mz += o.vz; gx += dx; gy += dy; gz += dz; m++; }
      }
      ax += sx * 3; ay += sy * 3; az += sz * 3;
      if (m) { ax += (mx / m - b.vx) * 0.6 + gx / m * 0.25; ay += (my / m - b.vy) * 0.6 + gy / m * 0.25; az += (mz / m - b.vz) * 0.3 + gz / m * 0.1; }
      // wheel round the square at this bird's height
      const rx = b.x - c.x, ry = b.y - c.y, rd = Math.hypot(rx, ry) || 1;
      const tx = -ry / rd * b.dir, ty = rx / rd * b.dir, v = 8;
      ax += (tx * v + (b.r - rd) / rd * rx * 0.6 - b.vx) * 0.9; ay += (ty * v + (b.r - rd) / rd * ry * 0.6 - b.vy) * 0.9;
      az += clamp(b.alt - b.z, -4, 4) * 0.8 - b.vz * 0.8;
      // flee the car (an object of fear)
      if (car) { const dx = b.x - car.x, dy = b.y - car.y, d = Math.hypot(dx, dy); if (d < 20) { ax += dx / d * (20 - d) * 0.6; ay += dy / d * (20 - d) * 0.6; az += (20 - d) * 0.2; } }
      // land once the time is up and the car is well away from the bird and from the spot it lands on
      if (b.timer > b.landAt && toCar(b) > G.landClear && homeClear(b)) { b.state = LANDING; b.timer = 0; }
    } else if (b.state === LANDING) {
      if (!homeClear(b)) { b.state = FLOCK; b.timer = 0; b.landAt = pick(R, G.land); continue; }   // the car came back near its spot
      const dx = b.hx - b.x, dy = b.hy - b.y, dz = b.hz - b.z, d = Math.hypot(dx, dy);
      const want = Math.min(7, d * 0.8 + 0.4);
      ax += ((d > 0.01 ? dx / d : 0) * want - b.vx) * 2; ay += ((d > 0.01 ? dy / d : 0) * want - b.vy) * 2;
      // glide down, steeper only once near the spot; never below a few metres while far (house tops)
      const zt = d > 12 ? Math.max(b.hz + 4, b.z - 1.5 * dt * 4) : b.hz + Math.max(0, (d - 0.3) * 0.5);
      az += clamp(zt - b.z, -3, 3) * 2 - b.vz * 1.5;
      if (d < 0.4 && Math.abs(dz) < 0.35) { b.state = IDLE; b.x = b.hx; b.y = b.hy; b.z = b.hz; b.vx = b.vy = b.vz = 0; b.timer = 0; b.walk = 0; S.counts.landings++; continue; }
    }
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    const sp = Math.hypot(b.vx, b.vy, b.vz), vmax = b.state === LANDING ? 8 : G.speed[1], vmin = b.state === LANDING ? 0 : (b.state === TAKEOFF ? 0 : G.speed[0]);
    if (sp > vmax) { const f = vmax / sp; b.vx *= f; b.vy *= f; b.vz *= f; }
    else if (sp < vmin && sp > 0.01) { const f = vmin / sp; b.vx *= f; b.vy *= f; b.vz *= f; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const gz = S.ground.at(b.x, b.y).h + 0.05; if (b.z < gz) { b.z = gz; if (b.vz < 0) b.vz = 0; }
    const hs = Math.hypot(b.vx, b.vy);
    if (hs > 0.2) { const ny = Math.atan2(b.vy, b.vx), dyaw = ((ny - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; b.yaw += dyaw; b.roll = clamp(-dyaw / Math.max(dt, 1e-3) * 0.08, -0.7, 0.7) * 0.3 + b.roll * 0.7; }
    b.pitch = clamp(Math.atan2(b.vz, Math.max(hs, 0.1)), -0.6, 0.8);
    // wings: fast beats when climbing or slow, a glide now and then when wheeling
    const climbing = b.vz > 0.5 || b.state === TAKEOFF || hs < 4;
    const rate = b.state === TAKEOFF ? 13 : climbing ? 10 : 8;
    b.flap += rate * dt;
    const gliding = b.state === FLOCK && !climbing && Math.sin(b.timer * 0.7 + b.k) > 0.55;
    b.flapAmp += ((gliding ? 0.05 : b.state === LANDING && Math.hypot(b.hx - b.x, b.hy - b.y) < 3 ? 1.0 : 0.85) - b.flapAmp) * Math.min(1, dt * 6);
    b.fold = 0;
  }
}

// ---------------------------------------------------------------- 3. far birds: slow wandering circles over the valley
// where a bird turns up again: `back` m off, more or less ahead of the camera
function aheadOf(S, R, [r0, r1], wide = 1.0) {
  const c = S.cam, a = Math.atan2(c.fy ?? 0, c.fx ?? 1) + (R() * 2 - 1) * wide, r = pick(R, [r0, r1]);
  return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r];
}
function makeBirds(track, heightAt, R) {
  const D = ENVFX.birds, P = track.points, out = [];
  const valley = P.filter((p) => p.section !== 'city');
  for (let k = 0; k < D.count && valley.length; k++) {
    const q = valley[Math.floor(R() * valley.length)], side = R() < 0.5 ? 1 : -1, dist = pick(R, D.dist);
    const cx = q.x - Math.sin(q.heading) * side * dist, cy = q.y + Math.cos(q.heading) * side * dist, r = pick(R, D.radius);
    out.push({ kind: 'kite', cx, cy, up: pick(R, D.height), r, w: pick(R, D.speed) / r * (R() < 0.5 ? 1 : -1), a: R() * 6.28,
      bob: R() * 6.28, flapAt: 2 + 8 * R(), flap: R() * 6.28, flapAmp: 0, x: cx, y: cy, z: null, yaw: 0, roll: 0, pitch: 0, wx: 0, wy: 0, wt: 0, land: 0, look: k % 12 });
  }
  return out;
}
function stepBirds(S, dt) {
  const D = ENVFX.birds, H = S.heightAt || (() => 0), R = S.birdR;
  for (const b of S.birds) {
    // the circle's centre wanders: each bird drifts off across the valley at its own slow pace and heading
    b.wt -= dt; if (b.wt < 0) { const sp = pick(R, D.wander), ang = R() * 6.283; b.wx = Math.cos(ang) * sp; b.wy = Math.sin(ang) * sp; b.wt = 12 + 30 * R(); }
    b.cx += b.wx * dt; b.cy += b.wy * dt;
    if (S.cam && Math.hypot(b.cx - S.cam.x, b.cy - S.cam.y) > D.away) { [b.cx, b.cy] = aheadOf(S, R, D.back, 0.8); b.z = null; }   // gone too far: another one turns up ahead
    b.a += b.w * dt; b.bob += dt * 0.3;
    b.x = b.cx + b.r * Math.cos(b.a); b.y = b.cy + b.r * Math.sin(b.a);
    // over the land under it and ahead of it, not over the spot where it began (that let the hills swallow it)
    if (b.z == null || ++b.look > 11) { b.look = 0; let top = -Infinity; for (let k = 0; k < 4; k++) { const a = b.a + Math.sign(b.w) * k * 0.4; top = Math.max(top, H(b.cx + b.r * Math.cos(a), b.cy + b.r * Math.sin(a))); } b.land = top; }
    const want = b.land + b.up + D.heightDrift * Math.sin(b.bob * 0.17 + b.flap * 0.01) + 4 * Math.sin(b.bob), was = b.z;
    b.z = was == null ? want : was + clamp((want - was) * 0.6, -4, 7) * dt;
    const low = H(b.x, b.y) + D.clear; if (b.z < low) b.z = low;
    b.yaw = b.a + Math.sign(b.w) * Math.PI / 2; b.roll = -Math.sign(b.w) * 0.35; b.pitch = was == null ? 0 : clamp((b.z - was) / Math.max(dt, 1e-3) / 12, -0.3, 0.4);
    // mostly soaring; a few slow beats every so often, and while it has to climb
    b.flapAt -= dt;
    if (b.flapAt < 0 || b.pitch > 0.15) { b.flapAmp = Math.min(0.8, b.flapAmp + dt * 2); if (b.flapAt < -1.6) b.flapAt = 6 + 8 * R(); }
    else b.flapAmp = Math.max(0.04, b.flapAmp - dt * 1.5);
    b.flap += dt * 5;
  }
}

// ---------------------------------------------------------------- 3b. flocks crossing the view
function makeFlocks() {
  const F = ENVFX.flock, out = [];
  for (let k = 0; k < F.flocks; k++) out.push({ k, on: false, wait: 1 + 4 * k, x: 0, y: 0, z: 0, yaw: 0, sp: 12, turn: 0, left: 0, birds: Array.from({ length: F.birds }, () => ({ kind: k % 2 ? 'myna' : 'egret', x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, flap: 0, flapAmp: 0, off: [0, 0, 0], ph: 0, rate: 8, scale: 1 })) });
  return out;
}
function stepFlocks(S, dt) {
  const F = ENVFX.flock, R = S.birdR, H = S.heightAt || (() => 0), cam = S.cam;
  for (const f of S.flocks) {
    if (!f.on) {
      f.wait -= dt; if (f.wait > 0 || !cam) continue;
      // from one side of the view to the other, some way ahead, over the highest land on its way
      const fa = Math.atan2(cam.fy ?? 0, cam.fx ?? 1), s = R() < 0.5 ? 1 : -1, d = pick(R, F.ahead), o = pick(R, F.side);
      f.x = cam.x + Math.cos(fa) * d - Math.sin(fa) * s * o; f.y = cam.y + Math.sin(fa) * d + Math.cos(fa) * s * o;
      f.yaw = fa - s * (Math.PI / 2 + (R() - 0.35) * 0.9); f.sp = pick(R, F.speed); f.turn = (R() - 0.5) * 0.05; f.left = 2.6 * o / f.sp; f.up = pick(R, F.clear); f.on = true; f.z = null; f.age = 0;
      const vee = f.k % 2 === 0;      // egrets keep a loose ragged V, mynas a loose bunch
      f.birds.forEach((b, i) => { const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
        b.off = vee ? [-row * 1.5 + (R() - 0.5) * 1.4, sd * row * 1.25 + (R() - 0.5) * 1.2, (R() - 0.5) * 1.2] : [(R() + R() - 1) * F.spread[0], (R() + R() - 1) * F.spread[1], (R() + R() - 1) * F.spread[2]];
        b.ph = R() * 6.28; b.rate = (vee ? 15 : 22) * (0.92 + 0.16 * R()); b.flap = R() * 6.28; b.scale = F.scale[vee ? 0 : 1] * (0.92 + 0.16 * R()); });
    }
    f.left -= dt; f.age += dt; f.yaw += f.turn * dt;
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    f.x += c * f.sp * dt; f.y += s * f.sp * dt;
    let top = -Infinity; for (const a of [0, 25, 60]) top = Math.max(top, H(f.x + c * a, f.y + s * a));
    const want = top + f.up; f.z = f.z == null ? want : f.z + clamp((want - f.z) * 0.5, -3, 6) * dt; const low = H(f.x, f.y) + 14; if (f.z < low) f.z = low;
    f.birds.forEach((b) => {
      const w = f.age * 0.7 + b.ph, lx = b.off[0] + 0.7 * Math.sin(w), ly = b.off[1] + 0.8 * Math.sin(w * 0.83 + 2), lz = b.off[2] + 0.5 * Math.sin(w * 1.3);
      b.x = f.x + c * lx - s * ly; b.y = f.y + s * lx + c * ly; b.z = f.z + lz; b.yaw = f.yaw + 0.08 * Math.cos(w * 0.83 + 2); b.roll = 0.12 * Math.sin(w); b.pitch = 0;
      b.flap += b.rate * dt; b.flapAmp = f.k % 2 && Math.sin(w * 1.9) > 0.5 ? 0.06 : 0.75;      // mynas glide between bursts of beats
    });
    if (f.left <= 0) { f.on = false; f.wait = pick(R, F.wait); }
  }
}

// ---------------------------------------------------------------- 3c. birds at the road that burst up, and out of trees
function makeFlush(track, ground, R) {
  const F = ENVFX.flush, P = track.points, n = P.length, out = [];
  const bird = (k, kind = 'myna') => ({ kind, k, state: IDLE, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hx: 0, hy: 0, hz: 0, yaw: 0, pitch: 0, roll: 0, flap: R() * 6.28, flapAmp: 0, fold: 1, ttc: pick(R, F.ttc), peck: R() * 10, walk: 0, wait: 0, t: 0, scale: F.scale * (0.9 + 0.2 * R()) });
  for (let g = 0; g < F.groups; g++) {
    // spread round the lap, each somewhere in its own share of it; not in the city (the pigeons are there) or the water
    let i = -1; for (let t = 0; t < 12 && i < 0; t++) { const j = Math.floor((g + 0.1 + 0.8 * R()) / F.groups * n) % n; let ok = true; for (let a = -F.keep; a <= F.keep; a += 5) { const q = P[(j + a + n) % n]; if (q.section === 'city' || q.ford) ok = false; } if (ok) i = j; }
    if (i < 0) continue;
    const q = P[i], side = R() < 0.5 ? 1 : -1, birds = [];
    for (let k = 0; k < F.birds; k++) {
      const p = P[(i + Math.round((R() + R() - 1) * 4) + n) % n], d = side * clamp(p.width / 2 - 0.4 + (R() + R() - 1) * 1.8, 0.5, (wallSide(p, side) || p.width / 2 + 0.6) - 0.4), b = bird(k, ['dove', 'myna', 'egret'][g % 3]);
      b.hx = b.x = p.x - Math.sin(p.heading) * d; b.hy = b.y = p.y + Math.cos(p.heading) * d; b.hz = b.z = ground.at(b.x, b.y).h; b.yaw = R() * 6.28; birds.push(b);
    }
    out.push({ x: q.x, y: q.y, side, birds, away: false, t: 0 });
  }
  // and by the roads of the wide land: doves and mynas, egrets by the water, kept off the bridges, the tunnel and the highway's fast lanes
  for (const [ri, W] of ((track.net && track.net.roads) || []).entries()) { if (W.kind === 'highway') continue; const Q = W.points; for (let i = 130 + Math.floor(R() * 160); i < Q.length - 60; i += 260 + Math.floor(R() * 340)) {
    const q = Q[i]; let ok = true; for (let a = -30; a <= 30; a += 5) if (Q[i + a].deck || Q[i + a].tunnel) ok = false; if (!ok) continue; const side = R() < 0.5 ? 1 : -1, birds = [], wet = track.net.rivers && track.net.rivers.list.some((r) => r.P.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 130)), kind = wet ? 'egret' : (ri + i) % 3 ? 'dove' : 'myna';
    for (let k = 0; k < F.birds - (kind === 'egret' ? 4 : 0); k++) { const p = Q[i + Math.round((R() + R() - 1) * 4)], d = side * clamp(p.half - 0.3 + (R() + R() - 1) * 1.6, 0.5, p.half + 1.0), b = bird(k, kind); b.hx = b.x = p.x - Math.sin(p.heading) * d; b.hy = b.y = p.y + Math.cos(p.heading) * d; b.hz = b.z = p.h - d * Math.tan(p.bank || 0); b.yaw = R() * 6.28; birds.push(b); }
    out.push({ x: q.x, y: q.y, side, birds, away: false, t: 0, heading: q.heading }); } }
  return { road: out, tree: { birds: Array.from({ length: F.trees.birds }, (_, k) => ({ ...bird(k), state: GONE, scale: F.trees.scale * (0.9 + 0.2 * R()) })), wait: pick(R, F.trees.every) } };
}
export const GONE = 5;
function burst(S, b, dx, dy) {      // up and off, mostly along (dx, dy)
  const F = ENVFX.flush, R = S.birdR, sp = pick(R, F.away), a = (R() - 0.5) * 1.5, c = Math.cos(a), s = Math.sin(a);
  b.vx = (dx * c - dy * s) * sp; b.vy = (dx * s + dy * c) * sp; b.vz = pick(R, F.up); b.state = TAKEOFF; b.t = 0; b.fold = 0; b.jit = R() * 6.28;
}
function flyOff(S, b, dt) {
  const F = ENVFX.flush; b.t += dt;
  const w = S.wind && S.windAt ? S.windAt({ t: S.wind.t, cars: [] }, b.x, b.y, b.z) : [0, 0, 0];
  b.vz += ((b.t < 1.2 ? 3.2 : 1.3) - b.vz) * dt * 0.9; const wob = 5 * Math.sin(b.t * 2.1 + b.jit), h = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / h, uy = b.vy / h, v = Math.min(12, h + 2.2 * dt);
  const nx = ux * v - uy * wob * dt, ny = uy * v + ux * wob * dt; b.vx = nx; b.vy = ny;
  b.x += (b.vx + w[0] * 0.4) * dt; b.y += (b.vy + w[1] * 0.4) * dt; b.z += b.vz * dt;
  const low = S.ground.at(b.x, b.y).h + Math.min(6, 0.3 + b.t * 2.5); if (b.z < low) { b.z = low; if (b.vz < 1) b.vz = 1; }
  b.yaw = Math.atan2(b.vy, b.vx); b.pitch = clamp(Math.atan2(b.vz, v), -0.4, 0.7); b.roll = -0.05 * wob; b.flap += (b.t < 1 ? 32 : 24) * dt; b.flapAmp = b.t > 1.5 && Math.sin(b.t * 5 + b.jit) > 0.55 ? 0.1 : 0.95;
  if (b.t > F.gone + (b.k % 5) * 0.4) b.state = GONE;
}
function stepFlush(S, dt, car) {
  const F = ENVFX.flush, R = S.birdR, cam = S.cam;
  for (const g of S.flush.road) {
    const dc = Math.hypot(g.x - cam.x, g.y - cam.y); if (dc > 260 && !g.away) continue;
    if (g.away) { g.t += dt; if (dc > F.back && g.t > 20 && g.birds.every((b) => b.state === GONE)) { for (const b of g.birds) Object.assign(b, { state: IDLE, x: b.hx, y: b.hy, z: b.hz, vx: 0, vy: 0, vz: 0, fold: 1, flapAmp: 0, roll: 0, pitch: 0 }); g.away = false; } }
    for (const b of g.birds) {
      if (b.state === IDLE) {
        b.peck += dt * (6 + 2 * Math.sin(b.k * 2.4 + g.x)); b.pitch = -0.5 * Math.max(0, Math.sin(b.peck)) ** 3; b.walk -= dt;
        if (b.walk < 0) { b.walk = 0.4 + 2.2 * R(); b.yaw += (R() - 0.5) * 2.4; b.hop = R() < 0.4 ? 0.22 : 0; }
        if (b.hop > 0) { b.hop -= dt; b.x += Math.cos(b.yaw) * 0.8 * dt; b.y += Math.sin(b.yaw) * 0.8 * dt; if (Math.hypot(b.x - b.hx, b.y - b.hy) > 0.9) b.yaw = Math.atan2(b.hy - b.y, b.hx - b.x); b.z = (g.heading == null ? S.ground.at(b.x, b.y).h : b.hz) + 0.05 * Math.sin(Math.PI * clamp(b.hop / 0.22, 0, 1)); }
        const dx = b.x - (car ? car.x : 0), dy = b.y - (car ? car.y : 0), d = car ? Math.hypot(dx, dy) : 1e9, near = car && (d < F.minDist && Math.hypot(car.vx, car.vy) > 1.5 || d < 4 || (dx * car.vx + dy * car.vy) / Math.max(d, 1e-3) > 2 && d / ((dx * car.vx + dy * car.vy) / Math.max(d, 1e-3)) < b.ttc);
        if (near) { b.state = ALERT; b.wait = R() * 0.22; if (!g.away) { g.away = true; g.t = 0; S.counts.flushed++; S.events.push({ what: 'birds', x: b.x, y: b.y, z: b.z, n: g.birds.length }); } for (const o of g.birds) if (o.state === IDLE) { o.state = ALERT; o.wait = 0.05 + R() * 0.45; } }
      } else if (b.state === ALERT) {
        b.pitch = 0.25; b.wait -= dt;
        if (b.wait <= 0) { const q = g.heading == null && S.ground.nearest(b.x, b.y), h = q ? q.q.heading : g.heading || 0, along = car && Math.cos(h) * car.vx + Math.sin(h) * car.vy < 0 ? -1 : 1, sx = -Math.sin(h) * g.side, sy = Math.cos(h) * g.side; const k = R() * 1.1 - 0.45; let ux = Math.cos(h) * along + sx * k, uy = Math.sin(h) * along + sy * k; /* on down the road, some over it, some off it */ const l = Math.hypot(ux, uy) || 1; burst(S, b, ux / l, uy / l); }
      } else if (b.state === TAKEOFF) flyOff(S, b, dt);
    }
  }
  // out of a leafy tree ahead, now and then, when a car comes by
  const T = S.flush.tree, C = F.trees; T.wait -= dt;
  if (T.wait <= 0 && T.birds.every((b) => b.state === GONE)) {
    const fx = cam.fx ?? 1, fy = cam.fy ?? 0, ok = car && Math.hypot(car.vx, car.vy) > 5 ? S.nearTrees.filter((t) => { const dx = t.x - cam.x, dy = t.y - cam.y, d = Math.hypot(dx, dy); return d > C.dist[0] && d < C.dist[1] && (dx * fx + dy * fy) / d > 0.86; }) : [];
    if (!ok.length) T.wait = 1; else {
      const t = ok[Math.floor(R() * ok.length)], dx = t.x - cam.x, dy = t.y - cam.y, sd = Math.sign(-fy * dx + fx * dy) || 1, across = R() < 0.6 ? -sd : sd;      // more often over the road than away from it
      for (const b of T.birds) { const a = R() * 6.28, r = t.r * 0.7 * Math.sqrt(R()); b.x = t.x + r * Math.cos(a); b.y = t.y + r * Math.sin(a); b.z = t.top - t.h * (0.05 + 0.25 * R()); let ux = fx * 0.55 - fy * across, uy = fy * 0.55 + fx * across; const l = Math.hypot(ux, uy); burst(S, b, ux / l, uy / l); b.vz *= 0.7; b.t = -0.35 * R(); }
      T.wait = pick(R, C.every); S.counts.flushed++; S.events.push({ what: 'birds', x: t.x, y: t.y, z: t.top, n: T.birds.length });
    }
  }
  for (const b of T.birds) if (b.state === TAKEOFF) flyOff(S, b, dt);
}

// ---------------------------------------------------------------- 4-5. leaves and litter
function makeLeaves() {
  const out = [];
  for (let k = 0; k < ENVFX.leaf.pool; k++) out.push({ k, live: false, flying: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, gz: 0,
    yaw: 0, rx: 0, rz: 0, sx: 0, sz: 0, size: 0.1, tile: 0, t: 0, fromTree: false, section: null, kicks: 0, step: -1 });
  return out;
}
const hash2 = (a, b) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x9e37, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
// the leaves of one 2 m step of the road: the same every time, so the same drifts lie there each lap
function layStep(S, c, free) {
  const C = ENVFX.leaf, P = S.track.points, n = P.length, i0 = Math.round(c * S.stepPts) % n, q = P[i0];
  if (q.ford) return;                                                  // under water
  const city = q.section === 'city', R = rng(c * 7919 + 101);
  let trees = 0; for (const t of S.nearTrees) if (Math.abs(t.x - q.x) < 30 && Math.hypot(t.x - q.x, t.y - q.y) < C.treeR + q.width / 2) trees++;
  if (!city && !trees && !S.nearTrees.length) return;
  // drifts: thick and thin along the road, over some 10 to 30 m
  const u = c / 7, k = Math.floor(u), f = u - k, drift = 0.35 + 1.3 * lerp(hash2(k, S.seed), hash2(k + 1, S.seed), f * f * (3 - 2 * f));
  const count = Math.min(C.most, ((city ? C.city : C.open) + C.tree * trees) * drift), m = Math.floor(count + R());
  // a small heap where the wind left it
  const heapSide = R() < 0.5 ? 1 : -1, heapD = heapSide * (q.width / 2 - 0.9 + 1.2 * R()), heapA = R() * C.step;
  for (let j = 0; j < m; j++) {
    const L = free.pop(); if (!L) return;
    const heap = R() < 0.35, along = heap ? heapA + (R() + R() - 1) * 0.7 : R() * C.step, p = P[(i0 + Math.round(along / S.ds) + n) % n]; if ((p.section === 'city') !== city) { free.push(L); continue; }
    const edge = p.width / 2, wl = Math.max(edge, wallSide(p, 1) || 0) - 0.12, wr = Math.max(edge, wallSide(p, -1) || 0) - 0.12;
    let d = heap ? heapD + (R() + R() - 1) * 0.6 : R() < 0.45 ? (R() < 0.5 ? 1 : -1) * lerp(edge - 0.7, edge + 0.5, R()) : lerp(-edge, edge, R());
    if (!heap && Math.abs(Math.abs(Math.abs(d) - edge / 2) - 0.78) < 0.3 && R() < 0.7) d += (R() < 0.5 ? 1 : -1) * 0.5;      // the wheels of every car before you keep their lines clean
    d = clamp(d, -wr, wl);
    const a = (R() - 0.5) * S.ds, x = p.x - Math.sin(p.heading) * d + Math.cos(p.heading) * a, y = p.y + Math.cos(p.heading) * d + Math.sin(p.heading) * a;
    const z = roadSurf(p, d) + a * (p.grade || 0), paper = city && R() < 0.2;
    Object.assign(L, { live: true, flying: false, x, y, z, gz: z, vx: 0, vy: 0, vz: 0, yaw: R() * 6.28, rx: 0, rz: 0, sx: 0, sz: 0, step: c,
      size: paper ? 0.1 + 0.1 * R() : 0.085 + 0.1 * R() * R() + (city ? 0 : 0.02 + 0.02 * R()), tile: paper ? C.tiles + Math.floor(R() * C.papers) : Math.floor(R() * C.tiles), t: R() * 10, fromTree: false, section: p.section, kicks: 0 });
  }
}
// lay the steps that have come within reach, take up the ones left behind
function laySteps(S, cam) {
  const C = ENVFX.leaf, n = S.steps; if (S.camNear == null) return;
  const q = S.track.points[S.camNear], dir = cam.fx == null || cam.fx * Math.cos(q.heading) + cam.fy * Math.sin(q.heading) >= 0 ? 1 : -1, c0 = Math.floor(S.camNear / S.stepPts);
  const lo = -Math.ceil((dir > 0 ? C.behind : C.ahead) / C.step), hi = Math.ceil((dir > 0 ? C.ahead : C.behind) / C.step), want = (c) => { const d = ((c - c0) % n + n + (n >> 1)) % n - (n >> 1); return d >= lo && d <= hi; };
  let left = false; for (const c of S.laid) if (!want(c)) { S.laid.delete(c); left = true; }
  if (left) for (const L of S.leaves) if (L.live && L.step >= 0 && !S.laid.has(L.step)) L.live = false;
  let free = null;
  for (let k = hi; k >= lo; k--) { const c = ((c0 + (dir > 0 ? k : lo + hi - k)) % n + n) % n; if (S.laid.has(c)) continue; if (!free) free = S.leaves.filter((L) => !L.live); S.laid.add(c); layStep(S, c, free); }
}
function landLeaf(L, gz) {
  L.z = gz; L.gz = gz; L.flying = false; L.vx = L.vy = L.vz = 0; L.sx = L.sz = 0; L.rx = 0; L.rz = 0;
}
function stepLeaves(S, dt, cam, car) {
  const C = ENVFX.leaf, R = S.R, W = S.windAt, w = S.wind;
  // a new set when the camera jumped (a cut, the start of time lap mode)
  if (!S.lastCam || Math.hypot(cam.x - S.lastCam.x, cam.y - S.lastCam.y) > 80) { for (const L of S.leaves) L.live = false; S.laid.clear(); }
  S.lastCam = { x: cam.x, y: cam.y };
  laySteps(S, cam);
  const sp = car ? Math.hypot(car.vx, car.vy) : 0, hx = sp > 0.1 ? car.vx / sp : 1, hy = sp > 0.1 ? car.vy / sp : 0, half = (car && car.length || 4.5) / 2, wide = (car && car.width || 1.8) / 2;
  for (const L of S.leaves) {
    if (!L.live) continue;
    if (!L.flying) {
      if (!car || Math.abs(L.x - car.x) > 12 || Math.abs(L.y - car.y) > 12) { if (Math.abs(L.x - cam.x) + Math.abs(L.y - cam.y) > C.recycle && Math.hypot(L.x - cam.x, L.y - cam.y) > C.recycle) L.live = false; continue; }
      // the nose shoves the air aside: the leaves in front of it and beside it fly up and out, and the wake drags them after the car
      const px = L.x - car.x, py = L.y - car.y, along = px * hx + py * hy, side = -px * hy + py * hx, out = Math.max(0, Math.abs(side) - wide);
      if (sp > C.kick && along < half + 0.9 && along > -half && out < 1.3 && R() < dt * 26 * Math.exp(-out * 1.4) * Math.min(1, sp / 16)) {
        const k = Math.min(1, sp / 30), o = (1.2 + 3.2 * R()) * (0.5 + 0.5 * k) * Math.sign(side || 1), f = Math.min(C.maxH * 0.95 - Math.abs(o), sp * (0.18 + 0.3 * R()));
        L.flying = true; L.t = 0; L.vx = hx * f - hy * o; L.vy = hy * f + hx * o; L.vz = (1.6 + 3.6 * R()) * (0.45 + 0.55 * k); L.sx = (R() - 0.5) * 18; L.sz = (R() - 0.5) * 18; L.kicks++; S.counts.kicked++; continue;
      }
      if (!w) continue;
      const g = W(w, L.x, L.y, L.z + 0.05);
      if (Math.hypot(g[0], g[1]) > C.lift * (0.85 + 0.3 * ((L.k * 0.618) % 1)) || g[2] > 1.2) {
        L.flying = true; L.t = 0; L.vx = g[0] * 0.5; L.vy = g[1] * 0.5; L.vz = 1 + Math.min(4, g[2] + 0.15 * Math.hypot(g[0], g[1])) * (0.6 + 0.6 * R());
        L.sx = (R() - 0.5) * 14; L.sz = (R() - 0.5) * 14; L.kicks++; S.counts.kicked++;
      }
      continue;
    }
    // in the air: drag toward the wind, gravity, a sideways flutter, tumbling
    const g = w ? W(w, L.x, L.y, L.z) : [0, 0, 0];
    L.t += dt;
    const rx = g[0] - L.vx, ry = g[1] - L.vy, rz = g[2] - L.vz;
    const fl = C.flutter * Math.sin(L.t * 7 + L.k), fx = -L.vy, fy = L.vx, fn = Math.hypot(fx, fy) || 1;
    L.vx += (rx * C.dragH + fx / fn * fl) * dt; L.vy += (ry * C.dragH + fy / fn * fl) * dt; L.vz += (rz * C.dragV - 9.81) * dt;
    const hs = Math.hypot(L.vx, L.vy); if (hs > C.maxH) { L.vx *= C.maxH / hs; L.vy *= C.maxH / hs; }
    L.vz = clamp(L.vz, -C.maxDown, C.maxUp);
    const spin = Math.min(12, 2 + Math.hypot(rx, ry, rz));
    L.sx = clamp(L.sx + (R() - 0.5) * 30 * dt, -spin, spin); L.sz = clamp(L.sz + (R() - 0.5) * 30 * dt, -spin, spin);
    L.rx += L.sx * dt; L.rz += L.sz * dt; L.yaw += L.sx * 0.3 * dt;
    L.x += L.vx * dt; L.y += L.vy * dt; L.z += L.vz * dt;
    // the walls and house fronts of the city streets stop it (it slides down them)
    const gr = S.ground.at(L.x, L.y);
    if (gr.n && gr.n.q.section === 'city' && Math.abs(gr.n.d) > wallSide(gr.n.q, Math.sign(gr.n.d)) - 0.05) {
      const s = Math.sign(gr.n.d), q = gr.n.q, nx = -Math.sin(q.heading) * s, ny = Math.cos(q.heading) * s, over = Math.abs(gr.n.d) - (wallSide(q, s) - 0.05);
      L.x -= nx * over; L.y -= ny * over; const vn = L.vx * nx + L.vy * ny; if (vn > 0) { L.vx -= 1.3 * vn * nx; L.vy -= 1.3 * vn * ny; }
    }
    const gz = S.ground.at(L.x, L.y).h;
    if (L.z <= gz && L.vz <= 0) landLeaf(L, gz);
    if (L.z < gz - 0.5) landLeaf(L, gz);
    if (L.t > 40) landLeaf(L, gz);
  }
  // falling leaves: one now and then from a leafy tree near the camera, taking a lying leaf far from the camera
  if (S.nearTrees.length) {
    S.fallClock -= dt;
    if (S.fallClock <= 0) {
      S.fallClock = C.fallEvery * (0.4 + 1.2 * R());
      const close = S.nearTrees.filter((t) => Math.hypot(t.x - cam.x, t.y - cam.y) < C.fallNear);
      if (close.length) {
        const t = close[Math.floor(R() * close.length)];
        let best = null, bd = -1;
        for (const L of S.leaves) { if (L.flying) continue; const d = L.live ? Math.hypot(L.x - cam.x, L.y - cam.y) : 1e9; if (d > 1e8) { best = L; break; } if (d > bd) { bd = d; best = L; } }
        if (best) {
          const a = R() * 6.28, r = t.r * Math.sqrt(R()) * 0.8;
          Object.assign(best, { live: true, flying: true, step: -1, x: t.x + r * Math.cos(a), y: t.y + r * Math.sin(a), z: t.top - t.h * (0.25 + 0.4 * R()),
            vx: 0, vy: 0, vz: 0, sx: (R() - 0.5) * 6, sz: (R() - 0.5) * 6, size: 0.11 + 0.08 * R(), tile: Math.floor(R() * C.tiles), t: 0, fromTree: true, section: null, kicks: 0 });
          S.counts.fallen++;
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 5c. fruit off the market's tables
// tables: [{ x, y, yaw (the way its front looks), width, z (the table's top), cols: [[r, g, b] ...] (linear) }] (fillmesh.js fruitTables)
function makeFruit(tables) {
  return { tables: tables.map((t) => ({ ...t, full: true })), free: Array.from({ length: tables.length ? ENVFX.fruit.pool : 0 }, (_, k) => ({ k, on: false, wait: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.045, ax: 0, ay: 0, col: null, still: 0, table: null })), dropped: 0 };
}
function stepFruit(S, dt, cam, car) {
  const F = ENVFX.fruit, R = S.birdR, U = S.fruit; if (!U.tables.length) return;
  const sp = car ? Math.hypot(car.vx, car.vy) : 0, hx = sp > 0.1 ? car.vx / sp : 1, hy = sp > 0.1 ? car.vy / sp : 0;
  for (const t of U.tables) {
    const dc = Math.hypot(t.x - cam.x, t.y - cam.y);
    if (!t.full) { if (dc > F.back) { t.full = true; for (const f of U.free) if (f.table === t) f.on = false; } continue; }
    if (dc > 150 || sp < F.minSpeed) continue;
    const dx = t.x - car.x, dy = t.y - car.y, along = dx * hx + dy * hy, side = Math.abs(-dx * hy + dy * hx);
    if (side > F.reach || along < -3 || along > sp * F.soon) continue;
    t.full = false; const k = Math.min(1, sp / 28), n = Math.round(lerp(F.per[0], F.per[1], k)), fx = Math.cos(t.yaw), fy = Math.sin(t.yaw), at = (R() - 0.5) * t.width * 0.5;      // mostly from one part of the table, as if a basket slid, a few at a time until the car has gone by
    let m = 0;
    for (const f of U.free) {
      if (f.on) continue; if (m++ >= n) break;
      const lx = clamp(at + (R() + R() - 1) * 0.7, -t.width / 2 + 0.3, t.width / 2 - 0.3), lz = 0.8 + 0.18 * R(), out = lerp(F.out[0], F.out[1], R()) * (0.75 + 0.25 * k), sl = (R() - 0.5) * 1.2, tow = 0.8 * R();
      Object.assign(f, { on: true, table: t, wait: R() * F.over, still: 0, x: t.x + fx * lz - fy * lx, y: t.y + fy * lz + fx * lx, z: t.z + 0.05 + 0.1 * R(), vx: fx * out - fy * sl + hx * tow, vy: fy * out + fx * sl + hy * tow, vz: 0.2 + 0.9 * R(), r: 0.043 + 0.034 * R(), ax: R() * 6, ay: R() * 6, col: t.cols[Math.floor(R() * t.cols.length)], hit: false });
      U.dropped++;
    }
    S.events.push({ what: 'fruit', x: t.x, y: t.y, z: t.z, n });
  }
  const half = (car && car.length || 4.5) / 2, wide = (car && car.width || 1.8) / 2;
  for (const f of U.free) {
    if (!f.on) continue;
    if (f.wait > 0) { f.wait -= dt; continue; }
    // the car sends the ones in its way flying
    if (sp > 2 && Math.abs(f.x - car.x) < 6 && Math.abs(f.y - car.y) < 6) {
      const dx = f.x - car.x, dy = f.y - car.y, along = dx * hx + dy * hy, side = -dx * hy + dy * hx;
      if (Math.abs(along) < half + 0.1 && Math.abs(side) < wide + 0.05 && f.z < S.ground.at(f.x, f.y).h + 0.7 && !f.hit) { f.hit = true; const o = (1 + 3 * R()) * Math.sign(side || 1), v = sp * (0.35 + 0.35 * R()); f.vx = hx * v - hy * o; f.vy = hy * v + hx * o; f.vz = 1 + 2.5 * R(); f.still = 0; }
      else if (Math.abs(along) > half + 0.6) f.hit = false;
    }
    if (f.still > 0.5) continue;
    f.vz -= 9.81 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    const g = S.ground.at(f.x, f.y), gz = g.h + f.r, h = Math.hypot(f.vx, f.vy);
    if (f.z < gz) {
      f.z = gz;
      if (f.vz < -0.7) { f.vz *= -F.bounce; f.vx *= 0.93; f.vy *= 0.93; }
      else {                                      // rolling: slowed by the ground, drawn down the road's lean
        f.vz = 0; const q = g.n && g.n.q, lean = q ? 9.81 * Math.tan(q.bank || 0) * 0.5 : 0; if (q) { f.vx += Math.sin(q.heading) * -lean * dt; f.vy += Math.cos(q.heading) * lean * dt; }
        const v = Math.max(0, h - F.roll * dt); if (h > 1e-4) { f.vx *= v / h; f.vy *= v / h; }
      }
    }
    f.ax += f.vy / f.r * dt * 0.8; f.ay += f.vx / f.r * dt * 0.8;
    f.still = Math.hypot(f.vx, f.vy, f.vz) < 0.06 ? f.still + dt : 0;
  }
}

// ---------------------------------------------------------------- 6. rock slides on far slopes
// Spots: steep, high ground 150-800 m from the track (seen from the mountain road), whose fall line keeps well away
// from the road. Each: { x, y, z, dx, dy (downhill), slope (deg), dist (m to the track) }
export function findRockSpots(track, heightAt, seed = 1) {
  const C = ENVFX.rock, P = track.points, R = rng(seed * 104729 + 3);
  if (!heightAt) return [];
  const coarse = P.filter((p, i) => i % 10 === 0);
  const trackDist = (x, y) => { let b = Infinity; for (const p of coarse) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  const slopeAt = (x, y) => { const e = 3, sx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), sy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
    return { deg: Math.atan(Math.hypot(sx, sy)) * 180 / Math.PI, sx, sy }; };
  const cands = [];
  const mtn = P.filter((p, i) => p.section === 'mountain' && i % 60 === 0);
  for (const q of mtn) for (let a = 0; a < 8; a++) for (const dist of [180, 260, 350, 450, 560, 680]) {
    const ang = a * Math.PI / 4 + R() * 0.5, x = q.x + Math.cos(ang) * dist, y = q.y + Math.sin(ang) * dist;
    const s = slopeAt(x, y); if (s.deg < C.minSlope) continue;
    const z = heightAt(x, y); if (z < q.h + 25) continue;       // above the road: you look up at it
    const td = trackDist(x, y); if (td < C.dist[0] || td > C.dist[1]) continue;
    // the fall line: follow it down 220 m; it must stay well off the road
    let fx = x, fy = y, ok = true;
    for (let k = 0; k < 44 && ok; k++) {
      const g = slopeAt(fx, fy), L = Math.hypot(g.sx, g.sy); if (L < 0.05) break;
      fx -= g.sx / L * 5; fy -= g.sy / L * 5; if (trackDist(fx, fy) < C.keepOff + 40) ok = false;
    }
    if (!ok) continue;
    const L = Math.hypot(s.sx, s.sy);
    cands.push({ x, y, z, dx: -s.sx / L, dy: -s.sy / L, slope: s.deg, dist: td, score: s.deg + 10 * R() });
  }
  cands.sort((a, b) => b.score - a.score);
  const want = Math.round(pick(R, C.spots)), out = [];
  for (const c of cands) { if (out.every((o) => Math.hypot(o.x - c.x, o.y - c.y) > 250)) out.push(c); if (out.length >= want) break; }
  return out.map(({ score, ...c }) => c);
}
function stepRocks(S, dt, cam, inView) {
  if (!ENVFX.rock.on) return;
  const C = ENVFX.rock, R = S.R, H = S.heightAt;
  S.rockClock -= dt;
  if (S.rockClock <= 0 && S.spots.length) {
    const ok = S.spots.filter((s) => Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z) > C.viewMin && (!inView || inView(s.x, s.y, s.z)));
    if (ok.length) {
      const s = ok[Math.floor(R() * ok.length)], m = Math.round(pick(R, C.rocks));
      for (let k = 0; k < m; k++) {
        const u = (R() - 0.5) * 12, v = (R() - 0.5) * 5, x = s.x - s.dy * u + s.dx * v, y = s.y + s.dx * u + s.dy * v;
        const sp = 1 + 2 * R();
        S.rocks.push({ x, y, z: H(x, y) + 0.6, vx: s.dx * sp, vy: s.dy * sp, vz: 0.5 + R(), size: pick(R, C.size), age: -k * 0.12 * R(),
          rest: 0, cool: 0, ax: R() * 6, ay: R() * 6, spin: 0, spot: s, col: 0.85 + 0.3 * R() });
      }
      if (S.puff) S.puff(s.x, s.y, s.z + 2, { size: C.puff[1], grow: 1.5, life: 5, vx: 0, vy: 0, vz: 0.6, color: C.dust, opacity: 0.55 });
      S.counts.slides++; S.counts.lastSlide = { x: s.x, y: s.y, at: S.clock };
      S.rockClock = pick(R, C.every);
    } else S.rockClock = 0.5;            // due: try again in half a second (until a spot is in view)
  }
  if (!S.rocks.length) return;
  const sub = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / sub;
  for (let it = 0; it < sub; it++) for (const r of S.rocks) {
    r.age += h; if (r.age < 0) continue;
    r.vz -= 9.81 * h; r.x += r.vx * h; r.y += r.vy * h; r.z += r.vz * h;
    const g = H(r.x, r.y) + r.size * 0.4;
    r.cool -= h;
    if (r.z < g) {
      const e = 2, sx = (H(r.x + e, r.y) - H(r.x - e, r.y)) / (2 * e), sy = (H(r.x, r.y + e) - H(r.x, r.y - e)) / (2 * e), nl = Math.hypot(sx, sy, 1);
      const nx = -sx / nl, ny = -sy / nl, nz = 1 / nl, vn = r.vx * nx + r.vy * ny + r.vz * nz;
      r.z = g;
      if (vn < 0) {
        const tx = r.vx - vn * nx, ty = r.vy - vn * ny, tz = r.vz - vn * nz;
        r.vx = tx * C.friction - vn * C.bounce * nx; r.vy = ty * C.friction - vn * C.bounce * ny; r.vz = tz * C.friction - vn * C.bounce * nz;
        if (-vn > C.puffSpeed && r.cool <= 0 && S.puff) {
          r.cool = C.puffEvery;
          const wv = S.wind ? S.windAt({ t: S.wind.t, cars: [] }, r.x, r.y, r.z) : [0, 0, 0];
          S.puff(r.x, r.y, r.z, { size: lerp(C.puff[0], C.puff[1], Math.min(1, -vn / 12)) * (0.7 + 0.3 * r.size), grow: 1 + R(), life: 3 + 2 * R(),
            vx: wv[0] * 0.6 + r.vx * 0.15, vy: wv[1] * 0.6 + r.vy * 0.15, vz: 0.5 + R() * 0.5, color: C.dust, opacity: 0.45 + 0.2 * R() });
          S.counts.puffs++;
        }
      }
    }
    const sp = Math.hypot(r.vx, r.vy, r.vz); r.spin = sp / Math.max(0.2, r.size * 0.5); r.ax += r.spin * h; r.ay += r.spin * 0.6 * h;
    r.rest = sp < 0.5 && r.z <= g + 0.05 ? r.rest + h : 0;
  }
  // gone once still for a while, too old, or (never expected: the spots' fall lines keep off) too near the road
  S.rocks = S.rocks.filter((r) => r.age < C.maxLife && r.rest < 2.5 && Math.hypot(r.x - r.spot.x, r.y - r.spot.y) < 600 && S.trackDist(r.x, r.y) > C.keepOff);
}

// ---------------------------------------------------------------- all of it
// opts: { track, heightAt, houses ({ plan, kit } or null), treesNear ((x, y, r) -> [{ x, y, top, h, r }] or null),
//         wind (wind.js state or null), windAt (wind.js windAt), puff (callback or null), seed }
export function createEnvSim({ track, heightAt, houses = null, treesNear = null, tables = [], wind = null, windAt = null, puff = null, seed = 1 }) {
  const R = rng(seed * 2654435761 % 4294967296 + 1);
  const ground = makeGround(track, heightAt);
  const { strings, flags } = track.madeAhead ? made('env.flags', () => placeFlags(track, houses, seed)) : placeFlags(track, houses, seed);
  const pg = makePigeons(track, ground, rng(seed * 31 + 5));
  const S = { track, heightAt, ground, wind, windAt, puff, R, clock: 0, strings, flags,
    pigeons: pg.birds, pigeonCentre: pg.centre, birds: makeBirds(track, heightAt, rng(seed * 37 + 11)), birdR: rng(seed * 53 + 29),
    flocks: makeFlocks(), flush: makeFlush(track, ground, rng(seed * 61 + 7)), fruit: makeFruit(tables), events: [], seed,
    leaves: makeLeaves(), laid: new Set(), ds: track.length / track.points.length, steps: 0, stepPts: 1, trees: 0, nearTrees: [], treesAt: null, fallClock: ENVFX.leaf.fallEvery, camNear: null, lastCam: null,
    spots: findRockSpots(track, heightAt, seed), rocks: [], rockClock: pick(rng(seed * 41 + 13), ENVFX.rock.every),
    firstAlert: null, counts: { takeoffs: 0, landings: 0, kicked: 0, fallen: 0, slides: 0, puffs: 0, flushed: 0, lastSlide: null } };
  S.steps = Math.floor(track.length / ENVFX.leaf.step); S.stepPts = track.points.length / S.steps;
  // cam: { x, y, z, fx, fy (the way it looks, level; optional) } physics coords; car: { x, y, z, vx, vy, speed, yaw } or null; inView(x, y, z) -> bool or null
  const coarse = track.points.filter((p, i) => i % 10 === 0);
  S.trackDist = (x, y) => { let b = Infinity; for (const p of coarse) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  S.step = (dt, cam, car = null, inView = null) => {
    dt = clamp(dt, 0, 0.1); if (dt <= 0) return;
    S.clock += dt; S.cam = cam; S.events.length = 0;      // events: what happened this frame, for whoever wants it (sound): { what: 'birds' | 'fruit', x, y, z, n }
    // the track point nearest the camera (for leaves), from a short search near the last one, else the grid
    const nn = ground.nearest(cam.x, cam.y);
    if (nn) S.camNear = nn.i;
    else if (S.camNear == null || Math.hypot(track.points[S.camNear].x - cam.x, track.points[S.camNear].y - cam.y) > 120) {
      let b = Infinity, bi = null; track.points.forEach((p, i) => { if (i % 4) return; const d = Math.hypot(p.x - cam.x, p.y - cam.y); if (d < b) { b = d; bi = i; } });
      S.camNear = b < 150 ? bi : null;
    }
    // trees near the camera (only the leafy ones), refreshed every 10 m the camera moves
    if (treesNear && (!S.treesAt || Math.hypot(cam.x - S.treesAt.x, cam.y - S.treesAt.y) > 10)) { S.nearTrees = treesNear(cam.x, cam.y, ENVFX.leaf.ahead + 25) || []; S.treesAt = { x: cam.x, y: cam.y };
      const a = 25; let k = 0; for (const t of S.nearTrees) if (Math.hypot(t.x - cam.x - (cam.fx ?? 0) * a, t.y - cam.y - (cam.fy ?? 0) * a) < 45) k++; S.trees = k; }
    stepPigeons(S, dt, car);
    stepBirds(S, dt); stepFlocks(S, dt); stepFlush(S, dt, car);
    stepLeaves(S, dt, cam, car); stepFruit(S, dt, cam, car);
    stepRocks(S, dt, cam, inView);
  };
  S.stats = () => {
    let live = 0, flying = 0, pf = 0;
    for (const L of S.leaves) { if (L.live) live++; if (L.flying) flying++; }
    for (const b of S.pigeons) if (b.state >= TAKEOFF) pf++;
    return { flags: flags.length, strings: strings.length, pigeons: S.pigeons.length, pigeonsFlying: pf, birds: S.birds.length,
      leaves: live, leavesFlying: flying, rocks: S.rocks.length, rockSpots: S.spots.length, slides: S.counts.slides, puffs: S.counts.puffs,
      kicked: S.counts.kicked, fallen: S.counts.fallen, flushed: S.counts.flushed, flocks: S.flocks.filter((f) => f.on).length, fruit: S.fruit.dropped, treesNear: S.trees };
  };
  // the birds whose wings you hear when they go up (sound: one whose state turns to TAKEOFF): always the same list
  S.wings = [...S.pigeons, ...S.flush.road.flatMap((g) => g.birds), ...S.flush.tree.birds];
  // every bird in the world now, for other code (sound): { kind: 'pigeon' | 'dove' | 'kite' | 'egret' | 'myna', x, y, z, flying }; trees: S.nearTrees
  S.allBirds = () => {
    const out = []; for (const b of S.pigeons) out.push({ kind: 'pigeon', x: b.x, y: b.y, z: b.z, flying: b.state >= TAKEOFF }); for (const b of S.birds) out.push({ kind: b.kind, x: b.x, y: b.y, z: b.z, flying: true });
    for (const f of S.flocks) if (f.on) for (const b of f.birds) out.push({ kind: b.kind, x: b.x, y: b.y, z: b.z, flying: true });
    for (const g of [...S.flush.road, S.flush.tree]) if (g.x == null || !S.cam || Math.abs(g.x - S.cam.x) + Math.abs(g.y - S.cam.y) < 500) for (const b of g.birds) if (b.state !== GONE) out.push({ kind: b.kind, x: b.x, y: b.y, z: b.z, flying: b.state === TAKEOFF });
    return out;
  };
  return S;
}
