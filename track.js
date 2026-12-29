// Track v1, the first map: one closed loop, driven anticlockwise, 4.45 km, 20 turns.
// City (stone) -> river crossing (gravel ford) -> mountain (asphalt, climbs ~90 m) -> back to the city.
// Plan and drawing: game-map/track/TRACK_PLAN.md and track_v1.png (made by track_design.py, which this file follows).
//
// Plain data and maths, no graphics, so the browser, the tests and the snapshot tool all use the same track.
// Directions match physics.js: ground plane (x, y) with y to the LEFT of east... i.e. normal maths axes,
// heading 0 = +x, turning left is positive. Height is metres above sea level.
import { contact, restitution, rollKick, sideways, stepTip, slideBody, onWheels, stepGhost, createTip, ghostSteps, hitHeight, CRASH } from './crash.js';
import { step, FLAT, createCar } from './physics.js';
import { raceStep } from './race.js';
import { makeProfile, tyreBump, createRide, rideStep } from './ride.js';
import { unpackPlan } from './edges.js';
import { WORLD } from './world.js';
import { makeHome, hitHome } from './homestead.js';
import { makeNet } from './net.js';
import { makeProvinceTrack } from './province/track.js';
const EDGE_PLAN = WORLD.plan;

const G = 9.81;
const RAD = Math.PI / 180;

// ---------------------------------------------------------------- the layout (same as track_design.py)
// ['S', length m, surface]                straight
// ['A', radius m, angle deg (+left), surface, turn name]   arc
export const LAYOUT = WORLD.layout;
const ADJUST = WORLD.adjust;   // the two straights whose lengths are solved to close the loop
const FORD_SEGMENT = WORLD.ford ?? -1;

// Height (m) by distance round the lap, from the plan: city 1,300, river ~1,270, summit ~1,360.
const ELEV_PTS = WORLD.heights;
// Gentle rolling on top of the big profile so no part of the road is ever dead flat: [height m, wavelength m, phase].
// Kept small so a crest at full speed only lightens the car a little (see test/track.mjs).
const ROLL_WAVES = [[0.45, 170, 0.0], [0.18, 85, 1.7]];

// Parts of the lap (metres from the start of the first straight). Later layers paint by these.
export const SECTIONS = WORLD.sections;
export const START_FINISH_AT = WORLD.start; // metres along the first straight

// How each surface drives. Differences kept gentle on purpose (his words: "should not disturb the driving too much").
// Research and numbers: SURFACE_NOTES.md (Wong, Bosch Automotive Handbook, ISO 8608).
//   grip   friction vs asphalt     slip   how slowly grip builds (loose = more progressive)
//   slide  sliding friction kept   roll   extra rolling drag (on top of the tyre's 0.013 on asphalt)
//   rough  road roughness Gd(n0), 1e-6 m^3 (ISO 8608: A 16, B 64, C 256)
//   joints stone slab joints (ride.js)   ruts   gravel tyre tracks (ride.js)
// The city is paved two ways: the layout says 'stone', and makeTrack makes it 'slabs' in the alley, 'brick' elsewhere.
export const SURFACES = {
  asphalt: { grip: 1.00, slip: 1.00, slide: 1.00, roll: 0.000, rough: 16, joints: 0, ruts: 0, width: 14, maxBankDeg: 7 },
  brick:   { grip: 0.95, slip: 1.05, slide: 1.00, roll: 0.002, rough: 64, joints: 0, ruts: 0, width: 10, maxBankDeg: 2 },
  slabs:   { grip: 0.90, slip: 1.00, slide: 1.00, roll: 0.003, rough: 32, joints: 1, ruts: 0, width: 10, maxBankDeg: 2 },
  gravel:  { grip: 0.78, slip: 1.40, slide: 1.06, roll: 0.012, rough: 160, joints: 0, ruts: 1, width: 12, maxBankDeg: 3 },
  // (only on the roads past the lap) the jungle's earth track, packed hard by jeeps in two wheel lines; the river's sand: soft, slow and it lets go gently
  dirt:    { grip: 0.80, slip: 1.35, slide: 1.06, roll: 0.010, rough: 130, joints: 0, ruts: 1, width: 7, maxBankDeg: 3 },
  sand:    { grip: 0.68, slip: 1.60, slide: 1.10, roll: 0.030, rough: 80, joints: 0, ruts: 1, width: 9, maxBankDeg: 3 },
};
// the narrow alley of the city: stone slabs from the first alley turn to 70 m past the start of the second
export const ALLEY = WORLD.alley || [];
// The strip between the road edge and the wall or rail: loose and slow, so leaving the road costs time.
export const VERGE = { grip: 0.62, slip: 1.4, slide: 1.06, roll: 0.03 };
// Edges per part: how far past the road edge the wall stands, and how tall it is.
//   city: house walls close by; mountain: guardrails on a 1 m shoulder; river: low barrier past a run-off.
export const EDGES = {
  city: { gap: 0.6, height: 3.0, kind: 'wall' },
  mountain: { gap: 1.0, height: 0.9, kind: 'rail' },
  river: { gap: 6.0, height: 0.7, kind: 'barrier' },
};
// Front yards in the city (his asks, Dec 20 and 21: houses set back from the road, not every house straight up at the
// road edge, room for pots and fences, and no invisible wall: what you hit is the house). Along each side of a city
// street the house fronts stand back by a depth that changes every so often (a few plots in a row share it), with a
// short step between two depths. The car can drive into a yard: the ground there carries on from the road at its
// lean (as the verge did), loose like the verge, and the wall line (wallL, wallR) is where the house fronts are.
//   every   m of street per plot depth;  depths  the depths a plot can have (m past the old wall line, 0 = none)
//   step    m over which the line moves from one depth to the next (2: one point spacing, so the step is the side
//           of a house standing further forward, not a long ramp);  ends  m at each city end with no yards
//   clear   m a yard keeps from any other street's wall line (so a yard never reaches toward another road)
//   keepOff turns with no yards (the narrow alley stays tight; the temple square keeps its platforms), pad m round them
export const YARDS = { every: 34, depths: [0, 0, 0.9, 1.7, 2.6, 3.4], step: 2, ends: 60, clear: 6,
  keepOff: WORLD.noYards, pad: 14 };
export const wallOf = (q, side) => (side > 0 ? q.wallL : q.wallR);    // the wall line on one side (+1 left)
export const wallHOf = (q, side) => (side > 0 ? q.wallHL ?? q.wallH : q.wallHR ?? q.wallH);   // how tall the edge is there
export const edgeOf = (q, side) => (side > 0 ? q.edgeL ?? q.edge : q.edgeR ?? q.edge);       // what stands there (edges.js kinds)
// what a boundary is to the crash code (crash.js hitZ: where on the body it meets the car)
const HIT_KIND = { city: 'wall', rock: 'wall', retain: 'wall', forest: 'trunk', rail: 'rail', parapet: 'barrier', gabion: 'barrier',
  terrace: 'barrier', outcrop: 'barrier', riverbank: 'barrier', boulders: 'barrier', pen: 'barrier', fence: 'barrier' };
// how high up each kind of thing meets the car's body (m), for what it does to it: a rail's beam, a low parapet, the whole height of a wall
const HIT_REACH = { wall: [0, 9], trunk: [0, 9], rail: [0.45, 0.80], barrier: [0, 0.70] };
function cityYards(P, L) {
  const n = P.length, out = { 1: new Array(n).fill(0), [-1]: new Array(n).fill(0) };
  const sec = SECTIONS.find((x) => x.name === 'city'), m = (v) => ((v % L) + L) % L;
  const off = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!YARDS.keepOff.includes(P[i].turn) && P[i].surface !== 'slabs') continue;
    for (let k = -YARDS.pad; k <= YARDS.pad; k++) off[(i + k + n) % n] = 1;
  }
  // the points by squares of 32 m: only those of the squares round a spot can be within 30 m of it (the whole lap was searched for each: 0.5 s at every start)
  const near = new Map(), sq = (v) => Math.floor(v / 32); for (let j = 0; j < n; j++) { const k = sq(P[j].x) * 65536 + sq(P[j].y); if (!near.has(k)) near.set(k, []); near.get(k).push(j); }
  const hash = (k, side) => { let h = Math.imul(k * 374761393 + (side > 0 ? 668265263 : 1274126177), 2246822519) >>> 0; h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; };
  for (const side of [1, -1]) {
    const raw = P.map((p, i) => {
      if (p.section !== 'city' || off[i]) return 0;
      const into = Math.min(m(p.s - sec.from), m(sec.to - p.s));
      if (into < YARDS.ends) return 0;
      const k = Math.floor(p.s / YARDS.every);
      return YARDS.depths[Math.floor(hash(k, side) * YARDS.depths.length)];
    });
    // keep clear of other streets: the yard's far line stays `clear` m from any other part of the road's own wall
    for (let i = 0; i < n; i++) {
      if (!raw[i]) continue;
      const q = P[i];
      for (let y = raw[i]; y > 0; y -= 0.25) {
        const d = side * (q.wall + y + YARDS.clear), x = q.x - Math.sin(q.heading) * d, yy = q.y + Math.cos(q.heading) * d;
        let ok = true;
        for (let a = sq(x) - 1; a <= sq(x) + 1 && ok; a++) for (let b = sq(yy) - 1; b <= sq(yy) + 1 && ok; b++) for (const j of near.get(a * 65536 + b) || []) {
          const ds = Math.abs(P[j].s - q.s), along = Math.min(ds, L - ds);
          if (along < 40) continue;
          if (Math.abs(P[j].x - x) > 30 || Math.abs(P[j].y - yy) > 30) continue;
          if (Math.hypot(P[j].x - x, P[j].y - yy) < P[j].wall) { ok = false; break; }
        }
        raw[i] = ok ? y : Math.max(0, y - 0.25);
        if (ok) break;
      }
    }
    // a short step between two depths, never a long ramp (a house front is straight)
    const st = smoothLoop(raw, Math.max(1, Math.round(YARDS.step / 2)));
    for (let i = 0; i < n; i++) out[side][i] = Math.round(st[i] * 100) / 100;
  }
  return out;
}
export const CAR_HALF = { length: 1.95, width: 0.87 }; // MX-5 body, for the walls
// each car's own body box (spec.bodyHalf: half its length and width), the MX-5's if the car file has none
export const carHalf = (car) => car.spec.bodyHalf ?? CAR_HALF;
// the body box's centre, metres ahead of the centre of gravity: halfway between the axles, moved by bodyHalf.centre
// (where the body's middle sits from there). On a nose-heavy car the box reaches further back than forward.
export const carBoxAhead = (car) => (car.a - car.b) / 2 + (car.spec.bodyHalf?.centre ?? 0);

// Water on the road at the river (his calls, Dec 20: "feel like we are on water, but it should not affect the
// driving... a bit slower is good", and about 80 m of it). Plan and research: game-map/river/PLAN.md.
// The river crosses the gravel straight at its low point; from there a thin sheet of water runs down the road
// toward it for about 100 m, like a road along a stony riverbed. Depth follows the real flow rule for a sheet of
// water on a slope (Manning: for the same flow, depth goes as slope^-0.3), a little deeper where the road is flatter.
// Across the road the depth is the same everywhere. How deep: 6 mm. The plan said 2 cm, but over 100 m the real drag
// of 2 cm of water takes about 30 km/h off a car flat out at 110 km/h (test/water.mjs measured it), which is not
// "a bit slower"; 6 mm takes off about 10.
//   from, to   metres round the lap from the river's centre line where the water starts and ends on the road
//   fadeLow, fadeHigh   metres over which it shallows to nothing at the river end and at the upstream end
// The water drag on the tyres is in physics.js (waterDragCoef).
export const WATER = WORLD.roadWater || { depth: 0, refSlope: 1, minSlope: 1, maxDepth: 0, from: 0, to: 0, fadeLow: 1, fadeHigh: 1 };
// The old wooden bridge at the crossing, half drowned (his call, Dec 21: "the old bridge is almost drowned in the
// river... water flowing above the wooden bridge from the waterfall", "splashes but no slip"). The river behind the
// bridge stands just over the deck's lowest planks, so it spills across the deck and off its downstream edge
// (waterway.js draws it). On the deck the depth is how far the river stands over each plank (the deck follows the
// road, which climbs about 20 cm along the bridge), up to `over`; where the deck is higher the road's own sheet runs.
// How deep: 12 mm at the low end. Deeper is real too, but the drag (EASA rule, physics.js) would pass the 0.2 g his
// "a bit slower" bound allows at 110 km/h (test/water.mjs). Grip stays gravel's (no aquaplaning, his call).
//   half   metres along the road either side of the river's centre line that the bridge spans
//   over   m the river stands over the deck's lowest point;  fade   m over which the depth eases in at each end
export const BRIDGE = { half: 14, over: 0.012, fade: 3 };

// ---------------------------------------------------------------- building the loop
function walk(segs, step = 1) {
  let x = 0, y = 0, h = 0;
  const pts = [{ x, y, seg: 0 }];
  segs.forEach((s, si) => {
    if (s[0] === 'S') {
      const n = Math.max(1, Math.round(s[1] / step));
      for (let k = 0; k < n; k++) { x += Math.cos(h * RAD) * s[1] / n; y += Math.sin(h * RAD) * s[1] / n; pts.push({ x, y, seg: si }); }
    } else {
      const [, R, ang] = s; const arc = R * Math.abs(ang) * RAD; const n = Math.max(2, Math.round(arc / step));
      for (let k = 0; k < n; k++) {
        const hm = h + ang / n / 2;
        x += Math.cos(hm * RAD) * arc / n; y += Math.sin(hm * RAD) * arc / n; h += ang / n;
        pts.push({ x, y, seg: si });
      }
    }
  });
  return pts;
}

function closeLayout(layout) {
  const segs = layout.map((s) => s.slice());
  const ci = segs.findIndex((s) => s[0] === 'A' && s[2] === 'CLOSE');
  segs[ci][2] = 360 - segs.reduce((t, s) => t + (s[0] === 'A' && s[2] !== 'CLOSE' ? s[2] : 0), 0);
  for (let it = 0; it < 4; it++) {   // the end point moves linearly with the two lengths: solve 2x2
    const pts = walk(segs, 1);
    const e = pts[pts.length - 1];
    const hd = {}; let h = 0;
    segs.forEach((s, i) => { if (s[0] === 'S') hd[i] = h; else h += s[2]; });
    const [a, b] = ADJUST;
    const m00 = Math.cos(hd[a] * RAD), m01 = Math.cos(hd[b] * RAD), m10 = Math.sin(hd[a] * RAD), m11 = Math.sin(hd[b] * RAD);
    const det = m00 * m11 - m01 * m10;
    segs[a][1] += (-e.x * m11 + e.y * m01) / det;
    segs[b][1] += (-m00 * e.y + m10 * e.x) / det;
  }
  for (const i of ADJUST) if (!(segs[i][1] > 5)) throw new Error(`The lap of "${WORLD.id}" does not close: straight ${i} of the layout would have to be ${segs[i][1].toFixed(0)} m long. Change the turns or the other straights`);
  return segs;
}

// box smoothing on a closed loop (applied twice = a soft triangle window)
function smoothLoop(arr, w) {
  const n = arr.length; let out = arr.slice();
  for (let pass = 0; pass < 2; pass++) {
    const src = out; const res = new Array(n); const half = Math.floor(w / 2);
    let sum = 0; for (let k = -half; k <= half; k++) sum += src[(k + n) % n];
    for (let i = 0; i < n; i++) {
      res[i] = sum / (2 * half + 1);
      sum += src[(i + half + 1) % n] - src[(i - half + n) % n];
    }
    out = res;
  }
  return out;
}

function interp(table, s) {
  for (let i = 1; i < table.length; i++) if (s <= table[i][0]) {
    const [s0, v0] = table[i - 1], [s1, v1] = table[i]; return v0 + (v1 - v0) * (s - s0) / (s1 - s0);
  }
  return table[table.length - 1][1];
}

export function sectionAt(s) {
  for (const sec of SECTIONS) {
    if (sec.from < sec.to ? (s >= sec.from && s < sec.to) : (s >= sec.from || s < sec.to)) return sec.name;
  }
  return SECTIONS[0].name;
}

export function makeTrack(opts = {}) {
  if (WORLD.province) return makeProvinceTrack({ ...opts.province, profileOf: makeProfile, SURFACES, VERGE, LAND });      // (province/: a piece of the real country instead of a drawn lap)
  const segs = closeLayout(LAYOUT);
  let raw = walk(segs, 1);
  // spread the last few millimetres of closing error over the lap, then drop the repeated end point
  const end = raw[raw.length - 1], N = raw.length - 1;
  raw = raw.slice(0, N).map((p, i) => ({ ...p, x: p.x - end.x * i / N, y: p.y - end.y * i / N }));
  const n = raw.length;
  const P = raw.map((p) => ({ x: p.x, y: p.y, seg: p.seg }));
  let s = 0;
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], o = P[(i - 1 + n) % n];
    p.s = s; p.ds = Math.hypot(q.x - p.x, q.y - p.y); s += p.ds;
    p.heading = Math.atan2(q.y - o.y, q.x - o.x);
    const cross = (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
    const a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(q.x - p.x, q.y - p.y), c = Math.hypot(q.x - o.x, q.y - o.y);
    p.k = 2 * cross / (a * b * c);                 // signed curvature, 1/m, left +
    p.radius = Math.abs(p.k) < 1e-9 ? Infinity : 1 / Math.abs(p.k);
    const seg = segs[p.seg];
    p.surface = seg[0] === 'S' ? seg[2] : seg[3];
    p.turn = seg[0] === 'A' ? seg[4] : null;
    p.ford = p.seg === FORD_SEGMENT;
    p.section = sectionAt(p.s);
  }
  const length = s;
  // city paving: slabs in the alley, brick everywhere else
  const a0 = P.find((p) => p.turn === ALLEY[0]), b0 = P.find((p) => p.turn === ALLEY[1]);
  for (const p of P) if (p.surface === 'stone') p.surface = a0 && b0 && p.s >= a0.s && p.s < b0.s + 70 ? 'slabs' : 'brick';

  // --- height: the plan's profile + gentle rolling, smoothed so slopes change gradually ---
  let h = P.map((p) => interp(ELEV_PTS, p.s) + ROLL_WAVES.reduce((t, [a, wl, ph]) => t + a * Math.sin(2 * Math.PI * p.s / wl + ph), 0));
  h = smoothLoop(h, 61);
  for (let i = 0; i < n; i++) P[i].h = h[i];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], c = P[(i + 1) % n];
    P[i].grade = (c.h - a.h) / (a.ds + P[i].ds);                         // dh/ds
    P[i].vcurv = (c.h - 2 * P[i].h + a.h) / (P[i].ds * P[i].ds || 1);  // d2h/ds2: + in a dip, - over a crest
  }
  const vc = smoothLoop(P.map((p) => p.vcurv), 9); for (let i = 0; i < n; i++) P[i].vcurv = vc[i];

  // --- surface numbers, blended over ~15 m so grip never changes in one step ---
  for (const key of ['grip', 'slip', 'slide', 'roll', 'rough', 'joints', 'ruts', 'width', 'maxBankDeg']) {
    const v = smoothLoop(P.map((p) => SURFACES[p.surface][key] + (key === 'width' && p.ford ? 2 : 0)), key === 'width' ? 31 : 15);
    for (let i = 0; i < n; i++) P[i][key] = v[i];
  }
  // --- edges (wall/rail offset and height), blended over ~25 m ---
  const gap = smoothLoop(P.map((p) => EDGES[p.section].gap), 25);
  const wallH = smoothLoop(P.map((p) => EDGES[p.section].height), 25);
  for (let i = 0; i < n; i++) { P[i].wall = P[i].width / 2 + gap[i]; P[i].wallH = wallH[i]; P[i].edge = EDGES[P[i].section].kind; }
  // --- the city's front yards: each side's wall line (where the house fronts stand) moves back from the road ---
  const yard = cityYards(P, length);
  for (let i = 0; i < n; i++) { P[i].yardL = yard[1][i]; P[i].yardR = yard[-1][i]; P[i].wallL = P[i].wall + P[i].yardL; P[i].wallR = P[i].wall + P[i].yardR; }
  // --- outside the city: the boundary plan (edges.js, worked out from the baked land and saved in edges/plan.js).
  // Each side's wall line moves onto what really stands there: a rail over a drop, a rock face where the hill rises,
  // terrace walls, boulders, goat pens or the forest edge out past open ground. p.wall stays the road's own verge.
  for (let i = 0; i < n; i++) { P[i].wallHL = P[i].wallHR = P[i].wallH; P[i].edgeL = P[i].edgeR = P[i].section === 'city' ? 'city' : P[i].edge; }
  const edgePlan = !opts.noEdgePlan && EDGE_PLAN && EDGE_PLAN.n === n;
  if (edgePlan) {
    const plan = unpackPlan(EDGE_PLAN, n);
    for (let i = 0; i < n; i++) for (const side of [1, -1]) {
      const b = plan[side][i];
      if (b.kind === 'city') continue;
      if (side > 0) { P[i].wallL = b.off; P[i].wallHL = b.h; P[i].edgeL = b.kind; } else { P[i].wallR = b.off; P[i].wallHR = b.h; P[i].edgeR = b.kind; }
    }
  }

  // --- banking: the road leans into a turn, more on tighter turns, capped per surface ---
  // bank > 0 raises the RIGHT side (left turn). Height across the road: h - d * tan(bank), d = metres left of centre.
  const ks = smoothLoop(P.map((p) => p.k), 31);
  const bank = smoothLoop(ks.map((k, i) => Math.sign(k) * Math.min(P[i].maxBankDeg, 300 * Math.abs(k)) * RAD), 31);
  for (let i = 0; i < n; i++) { P[i].bank = bank[i]; P[i].kSmooth = ks[i]; }
  for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], c = P[(i + 1) % n]; P[i].dbank = (c.bank - a.bank) / (a.ds + P[i].ds); }

  // --- water on the road at the river (WATER above), blended so it never changes in one step ---
  const F = P.filter((p) => p.ford), M = F[Math.floor(F.length / 2)] || null;      // (null: a lap without a river)
  const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const wet = P.map((p) => {
    if (!M) return 0;
    let rel = p.s - M.s; if (rel > length / 2) rel -= length; if (rel < -length / 2) rel += length;
    if (rel <= WATER.from || rel >= WATER.to) return 0;
    const h = Math.min(WATER.maxDepth, WATER.depth * Math.pow(WATER.refSlope / Math.max(Math.abs(p.grade), WATER.minSlope), 0.3));
    return h * sm((rel - WATER.from) / WATER.fadeLow) * sm((WATER.to - rel) / WATER.fadeHigh);
  });
  // the bridge: the river's level is the deck's lowest point plus BRIDGE.over; each plank under it is under water
  const relOf = (p) => { let rel = p.s - M.s; if (rel > length / 2) rel -= length; if (rel < -length / 2) rel += length; return rel; };
  const deck = !M ? [] : P.filter((p) => Math.abs(relOf(p)) <= BRIDGE.half), deckLow = Math.min(...deck.map((p) => p.h));
  const riverLevel = deckLow + BRIDGE.over;
  for (let i = 0; M && i < n; i++) {
    const rel = relOf(P[i]); if (Math.abs(rel) > BRIDGE.half) continue;
    wet[i] = Math.max(wet[i], Math.max(0, Math.min(BRIDGE.over, riverLevel - P[i].h)) * sm((BRIDGE.half - Math.abs(rel)) / BRIDGE.fade));
  }
  const wetS = smoothLoop(wet, 5);
  for (let i = 0; i < n; i++) P[i].water = wetS[i] < 1e-4 ? 0 : wetS[i];

  const turns = [];
  for (let i = 0; i < n; i++) if (P[i].turn && P[(i - 1 + n) % n].turn !== P[i].turn) turns.push({ name: P[i].turn, s: P[i].s, i });
  const track = { points: P, length, segs, turns, edgePlan, startIndex: START_FINISH_AT - 20, profile: makeProfile(length), river: M ? { s: M.s, i: P.indexOf(M), level: riverLevel, deckLow } : null };
  track.home = WORLD.home && !opts.noHome ? makeHome(track, WORLD.home) : null;      // the first house, its drive and yard (homestead.js)
  track.wild = WORLD.wild || null; track.net = WORLD.roads && !opts.noNet ? makeNet(track, WORLD.roads, WORLD.called) : null; if (track.net) track.net.gates = (WORLD.routes || []).filter((r) => r.gate).map((r) => ({ road: r.gate[0], m: r.gate[1], sign: r.sign, title: r.title }));        // every other road of the land (net.js)
  return track;
}

// ---------------------------------------------------------------- finding the car on the track
// Nearest centreline point (searching near `hint` first), then the exact spot between it and its neighbour.
export function locate(track, x, y, hint = -1) { if (track.province) return track.province.locate(x, y, hint); return track.net ? track.net.locate(x, y, hint) : locateOn(track, x, y, hint); }
// the same on one road: the lap, or a road of net.js (T.closed === false: it has two ends; .past = metres beyond one of them). near: only round the hint, however far off
export function locateOn(track, x, y, hint = -1, near = false) {
  const P = track.points, n = P.length;
  if (track.closed === false) return locateOpen(track, x, y, hint);
  let best = -1, bestD = Infinity;
  // up in the home's yard the road is further off than 30 m, but it is still the road at its gate
  const atHome = track.home !== null && track.home !== undefined && track.home.holds(x, y); if (atHome && !(Math.abs(hint - track.home.i) < 80)) hint = track.home.i;
  const scan = (i) => { const p = P[(i + n) % n]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bestD) { bestD = d; best = (i + n) % n; } };
  if (hint >= 0) for (let i = hint - 40; i <= hint + 40; i++) scan(i);
  if (hint < 0 || (bestD > 900 && !atHome && !near)) { bestD = Infinity; for (let i = 0; i < n; i++) scan(i); }
  // The exact spot between two centreline points: the place where the car lies on the line square to the
  // road, with the road's direction blended between the two points. (A plain projection onto one point's
  // direction jumps a little on the inside of tight turns, which made the car's height twitch.)
  const solve = (k) => {
    const p = P[k], q = P[(k + 1) % n];
    const cp = Math.cos(p.heading), sp = Math.sin(p.heading), cq = Math.cos(q.heading), sq = Math.sin(q.heading);
    let f = ((x - p.x) * cp + (y - p.y) * sp) / p.ds;
    for (let it = 0; it < 4; it++) {
      const cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f, tx = cp + (cq - cp) * f, ty = sp + (sq - sp) * f;
      const g = (x - cx) * tx + (y - cy) * ty;
      const dg = -(q.x - p.x) * tx - (q.y - p.y) * ty + (x - cx) * (cq - cp) + (y - cy) * (sq - sp);
      if (Math.abs(dg) < 1e-9) break;
      f -= g / dg;
    }
    return f;
  };
  let i = best, f = solve(i);
  for (let tries = 0; tries < 3 && (f < 0 || f > 1); tries++) { i = (i + (f < 0 ? -1 : 1) + n) % n; f = solve(i); }
  f = Math.max(0, Math.min(1, f));
  const p = P[i], q = P[(i + 1) % n];
  const hx = Math.cos(p.heading) * (1 - f) + Math.cos(q.heading) * f, hy = Math.sin(p.heading) * (1 - f) + Math.sin(q.heading) * f;
  const hl = Math.hypot(hx, hy);
  const cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f;
  const d = (-(x - cx) * hy + (y - cy) * hx) / hl;   // metres LEFT of the centreline
  return { i: best, a: i, f, s: (p.s + f * p.ds) % track.length, d, tx: hx / hl, ty: hy / hl, x, y, cx, cy };
}
// (a road with two ends)
function locateOpen(R, x, y, hint) {
  const P = R.points, n = P.length; let best = 0, bestD = Infinity; const from = hint < 0 ? 0 : Math.max(0, Math.min(n - 1, hint) - 40), to = hint < 0 ? n - 1 : Math.min(n - 1, hint + 40);
  for (let i = from; i <= to; i++) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < bestD) { bestD = d; best = i; } }
  let i = Math.min(best, n - 2), f = 0, past = 0;
  for (let tries = 0; tries < 4; tries++) {
    const p = P[i], q = P[i + 1], cp = Math.cos(p.heading), sp = Math.sin(p.heading), cq = Math.cos(q.heading), sq = Math.sin(q.heading); f = ((x - p.x) * cp + (y - p.y) * sp) / p.ds;
    for (let it = 0; it < 4; it++) { const cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f, tx = cp + (cq - cp) * f, ty = sp + (sq - sp) * f, g = (x - cx) * tx + (y - cy) * ty, dg = -(q.x - p.x) * tx - (q.y - p.y) * ty + (x - cx) * (cq - cp) + (y - cy) * (sq - sp); if (Math.abs(dg) < 1e-9) break; f -= g / dg; }
    if (f < 0 && i > 0) i--; else if (f > 1 && i < n - 2) i++; else break;
  }
  if (f < 0) { past = i === 0 ? -f * P[i].ds : 0; f = 0; } else if (f > 1) { past = i === n - 2 ? (f - 1) * P[i].ds : 0; f = 1; }
  const p = P[i], q = P[i + 1], hx = Math.cos(p.heading) * (1 - f) + Math.cos(q.heading) * f, hy = Math.sin(p.heading) * (1 - f) + Math.sin(q.heading) * f, hl = Math.hypot(hx, hy), cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f;
  if (past > 0) { const e = Math.hypot(x - cx, y - cy); past = Math.min(past, e); }
  return { i: best, a: i, f, s: p.s + f * p.ds, d: (-(x - cx) * hy + (y - cy) * hx) / hl, tx: hx / hl, ty: hy / hl, x, y, cx, cy, past };
}

const lerp = (a, b, f) => a + (b - a) * f;
// Everything about the ground at a located spot.
export function groundAt(track, loc) {
  if (track.province) return track.province.groundAt(loc);      // (a province: the real land and streets, province/track.js)
  const T = loc.road || track, P = T.points, p = P[loc.a], q = P[(loc.a + 1) % P.length], f = loc.f;
  const g = {};
  for (const k of ['h', 'grade', 'vcurv', 'bank', 'dbank', 'grip', 'slip', 'slide', 'roll', 'rough', 'joints', 'ruts', 'width', 'wall', 'wallL', 'wallR', 'wallH', 'wallHL', 'wallHR', 'kSmooth', 'water']) g[k] = lerp(p[k], q[k], f);
  g.surface = f < 0.5 ? p.surface : q.surface;
  g.section = f < 0.5 ? p.section : q.section;
  g.ford = p.ford;
  const tb = Math.tan(g.bank);
  g.height = g.h - loc.d * tb;              // the road surface right here (it carries on at the same lean to the wall)
  g.slopeAlong = g.grade - loc.d * g.dbank / (Math.cos(g.bank) ** 2); // dh/ds at this offset
  g.slopeSide = -tb;                        // dh/d(left)
  if (p.openL || q.openL) g.wallL = OPEN; if (p.openR || q.openR) g.wallR = OPEN;      // (a road leaves the lap here: net.js)
  const beyond = Math.abs(loc.d) > (loc.d > 0 ? g.wallL : g.wallR) + 0.4;                 // a car on the far side of the edge line (it came round by another road)
  // past the road's verge, outside the city: the real land (track.ground, the baked terrain, ground.js), read on the
  // same triangles it is drawn with. From the verge's outer edge back to 0.6 m past the road edge the drawn shoulder
  // slopes from the road down onto the land, and so does this. (The city's yards carry on at the road's lean.)
  g.land = 0;
  if (loc.off && track.ground) onLand(track, g, loc);                                      // on the hill over a tunnel, on the ground under a bridge
  else if (track.ground && beyond && !p.tunnel && !loc.flat) onLand(track, g, loc);
  else if (track.ground && g.section !== 'city' && !p.tunnel && !p.deck && !loc.flat) {
    const ad = Math.abs(loc.d), in0 = g.width / 2 + 0.6, bare = g.ford ? 1 - fordRoad(track, loc.s, ad, g.width / 2) : 0;
    if (ad > in0 || bare > 0) {
      const hx = Math.cos(p.heading) * (1 - f) + Math.cos(q.heading) * f, hy = Math.sin(p.heading) * (1 - f) + Math.sin(q.heading) * f, hl = Math.hypot(hx, hy);
      const tx = hx / hl, ty = hy / hl, x = loc.x ?? p.x + (q.x - p.x) * f - ty * loc.d, y = loc.y ?? p.y + (q.y - p.y) * f + tx * loc.d;
      const L = track.ground.sample(x, y);
      // the shoulder: a straight slope from the road edge's shoulder (2 cm under the road) to the land at the verge's edge
      const sg = Math.sign(loc.d) || 1, out = verge(g);
      let t = 1, hS = L.h, along = L.gx * tx + L.gy * ty, left = -L.gx * ty + L.gy * tx;
      if (ad < out) {
        t = Math.max(0, (ad - in0) / (out - in0));
        const xo = p.x + (q.x - p.x) * f - ty * sg * out, yo = p.y + (q.y - p.y) * f + tx * sg * out;
        const hi = g.h - sg * in0 * tb - 0.02, ho = track.ground.height(xo, yo);
        hS = hi + (ho - hi) * t;
        left = sg * (ho - hi) / (out - in0); along = g.slopeAlong;
        if (ad <= in0) { hS = g.height; left = g.slopeSide; }
        // the river crossing (Dec 22): no road is drawn in the river and only its frayed middle on the banks (roadmat.js),
        // so there the wheels stand on the gravel itself; past the bar the bed falls away and the car wades, never deeper
        // than FORD.wade under the river's level
        if (bare > 0) {
          const floor = track.river.level - FORD.wade, deep = L.h < floor;
          hS += (Math.max(L.h, floor) - hS) * bare;
          along += ((deep ? 0 : L.gx * tx + L.gy * ty) - along) * bare; left += ((deep ? 0 : -L.gx * ty + L.gy * tx) - left) * bare;
          t = Math.max(t, bare);
        }
      }
      g.height = hS; g.slopeAlong = along; g.slopeSide = left; g.land = t;
      g.vcurv *= 1 - t; g.joints *= ad > in0 ? 0 : 1 - bare; g.ruts *= 1 - t; g.rough = g.rough + (LAND.rough - g.rough) * (ad > in0 ? t : 0);
    }
  }
  // in the city, past the edge line where another road leaves: the street's own lean runs out into the land over a few metres (Dec 25: a car far out on a hill there stood on the street's level under it)
  if (g.section === 'city' && track.ground && !loc.off && !beyond && (loc.d > 0 ? g.wallL : g.wallR) === OPEN) { const from = g.width / 2 + SHOULDER_OPEN, w = Math.max(0, Math.min(1, (Math.abs(loc.d) - from) / 6));
    if (w > 0) { const o = {}; onLand(track, o, { ...loc, x: loc.x, y: loc.y }); g.height += (o.height - g.height) * w; g.slopeAlong += (o.slopeAlong - g.slopeAlong) * w; g.slopeSide += (o.slopeSide - g.slopeSide) * w; g.land = w; g.vcurv *= 1 - w; g.joints *= 1 - w; g.ruts *= 1 - w; g.rough += (LAND.rough - g.rough) * w; } }
  // the new city's footpaths (naya.js): twelve centimetres over the paving, up its kerb over a hand's breadth or two
  if (loc.road && !loc.off && (loc.d > 0 ? p.walkL || q.walkL : p.walkR || q.walkR)) { const e = Math.abs(loc.d) - g.width / 2, on = lerp((loc.d > 0 ? p.walkL : p.walkR) || 0, (loc.d > 0 ? q.walkL : q.walkR) || 0, f), u = Math.max(0, Math.min(1, e / 0.4)), v = Math.max(0, Math.min(1, (e - 2.9) / 0.4)), w = on * u * u * (3 - 2 * u) * (1 - v), top = g.h - loc.d * tb + 0.12;
    if (w > 0) { g.height += (top - g.height) * w; g.slopeSide += (-tb + Math.sign(loc.d) * (u < 1 ? 0.12 * 6 * u * (1 - u) / 0.4 : 0) - g.slopeSide) * w; g.slopeAlong += (g.grade - g.slopeAlong) * w; g.rough += (SURFACES.slabs.rough - g.rough) * w; g.bare = 0; } }
  if (loc.join) { const w = loc.join.w, l = loc.join.l, o = groundAt(track, l.join ? { ...l, join: null } : l), F = loc.join.flat; if (F > 0) { const e = groundAt(track, { ...l, join: null, flat: true }); o.height += (e.height - o.height) * F; o.slopeAlong += (e.slopeAlong - o.slopeAlong) * F; o.slopeSide += (e.slopeSide - o.slopeSide) * F; } const gx = o.slopeAlong * l.tx - o.slopeSide * l.ty, gy = o.slopeAlong * l.ty + o.slopeSide * l.tx;      // (in a mouth: net.js)
    g.height += (o.height - g.height) * w; g.slopeAlong += (gx * loc.tx + gy * loc.ty - g.slopeAlong) * w; g.slopeSide += (-gx * loc.ty + gy * loc.tx - g.slopeSide) * w; }
  // the home's drive and yard (homestead.js): its own brick paving, and the road's edge line stands open there
  if (track.home && !loc.road && loc.d * track.home.side > g.width / 2) {
    const X = loc.x ?? p.x + (q.x - p.x) * f - Math.sin(p.heading) * loc.d, Y = loc.y ?? p.y + (q.y - p.y) * f + Math.cos(p.heading) * loc.d;
    if (track.home.holds(X, Y)) {
      const hx = Math.cos(p.heading) * (1 - f) + Math.cos(q.heading) * f, hy = Math.sin(p.heading) * (1 - f) + Math.sin(q.heading) * f, hl = Math.hypot(hx, hy), tx = hx / hl, ty = hy / hl;
      const was = g.height, r = track.home.ground(X, Y, () => was), w = r.paved, b = SURFACES.brick;
      g.height = r.h; g.slopeAlong = lerp(g.slopeAlong, r.gx * tx + r.gy * ty, w); g.slopeSide = lerp(g.slopeSide, -r.gx * ty + r.gy * tx, w);
      g.home = w; g.land = 1; g.vcurv = 0; g.joints = 0; g.ruts = 0; g.water = 0; g.rough = lerp(g.rough, b.rough, w);
      if (track.home.side > 0) g.wallL = OPEN; else g.wallR = OPEN;
    }
  }
  return g;
}
// the bare land under a car that is on no road at all
function onLand(track, g, loc) {
  const L = track.ground.sample(loc.x, loc.y); g.height = L.h; g.slopeAlong = L.gx * loc.tx + L.gy * loc.ty; g.slopeSide = -L.gx * loc.ty + L.gy * loc.tx;
  g.land = 1; g.vcurv = 0; g.joints = 0; g.ruts = 0; g.water = 0; g.bare = 1; g.rough = LAND.rough; g.wallL = g.wallR = OPEN;
}
const SHOULDER_OPEN = 2.6;
export const OPEN = 1e4;      // m: no edge line there (what stands in the home is hit as itself, homestead.js hitHome)
// the edge line the car meets on one side of a point of the road
const lineOf = (q, side) => ((side > 0 ? q.openL : q.openR) ? OPEN : wallOf(q, side));
// the open land past the verge: as rough as a farm track or a grassy field (ISO 8608 class C to D)
export const LAND = { rough: 400, shoulder: 2.6 };
// where the drawn shoulder meets the land, metres from the centre line (road.js draws the same): the old verge's edge,
// or 2.6 m past the road edge where that was closer, so the 25 cm step down onto the land is a gentle slope
export const verge = (q) => Math.max(q.wall, q.width / 2 + LAND.shoulder);
// the river crossing: no road is drawn within `half` m of the river's line (`rag` m ragged), and over `fray` m on each bank
// it narrows into the gravel bar (roadmat.js draws the same). wade: the deepest a wheel stands under the river's level.
export const FORD = { half: 17, rag: 4, fray: 24, wade: 0.12 };
// how much of the road is there (0 bare gravel or river, 1 road) at s, ad metres off the centre line
export function fordRoad(track, s, ad, hw) {
  let r = Math.abs(s - track.points[track.river.i].s); r = Math.min(r, track.length - r);
  if (r >= FORD.half + FORD.fray) return 1;
  const k = Math.max(0, Math.min(1, (r - FORD.half + 3) / (FORD.fray + 3))), keep = 0.4 + (hw + 2.8) * k * k * (3 - 2 * k);
  const e = Math.max(0, Math.min(1, (keep + 1 - ad) / 2)) * Math.max(0, Math.min(1, (r - FORD.half + FORD.rag) / FORD.rag)), b = (r - FORD.half - FORD.fray + 4) / 4;
  return Math.max(e, b);   // (the last 4 m fade into the whole road)
}

// The ground as physics.js wants it (see FLAT in physics.js), for a car at a located spot.
export function envFor(track, car, loc) {
  const g = groundAt(track, loc);
  // on the road, or on the loose verge past its edge (blended over half a metre)
  const T = loc.road || track, strip = loc.road && loc.road.K.median && Math.abs(loc.d) < 1.2 ? loc.road.points[loc.a].median * Math.max(0, Math.min(1, (1 - Math.abs(loc.d)) / 0.4)) : 0;      // (strip: the grass in the middle of the highway)
  const off = g.bare ? 1 : Math.max(strip, Math.max(0, Math.min(1, (Math.abs(loc.d) - g.width / 2) / 0.5 + 0.5)));
  let grip = lerp(g.grip, VERGE.grip, off);
  let slip = lerp(g.slip, VERGE.slip, off), slide = lerp(g.slide, VERGE.slide, off), roll = lerp(g.roll, VERGE.roll, off);
  if (g.home) { const b = SURFACES.brick, w = g.home; grip = lerp(grip, b.grip, w); slip = lerp(slip, b.slip, w); slide = lerp(slide, b.slide, w); roll = lerp(roll, b.roll, w); }
  // gravity along the ground (world frame), from the slope under the car
  const gxw = -(g.slopeAlong * loc.tx - g.slopeSide * loc.ty), gyw = -(g.slopeAlong * loc.ty + g.slopeSide * loc.tx);
  const sl = Math.hypot(g.slopeAlong, g.slopeSide);
  const k = G / Math.sqrt(1 + sl * sl);
  const ax = gxw * k, ay = gyw * k;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  // how hard the ground presses: tilt, crests and dips (speed along the road squared x vertical curvature),
  // and a banked turn pressing the car into the road
  const vwx = car.vx * c - car.vy * s, vwy = car.vx * s + car.vy * c;
  const vt = vwx * loc.tx + vwy * loc.ty;
  let load = (1 + vt * vt * g.vcurv / G + vt * vt * g.kSmooth * Math.sin(g.bank) * (1 - (g.land || 0)) / G) / Math.sqrt(1 + sl * sl);
  load = Math.max(0.3, Math.min(1.7, load));
  const env = { grip, slip, slide, roll, load, gx: ax * c + ay * s, gy: -ax * s + ay * c, ground: g, off };
  if (g.wade > 0) env.water = [g.wade, g.wade, g.wade, g.wade];
  // water under each tyre (FL, FR, RL, RR), m; left out when the car is nowhere near the water
  if (!loc.road && (g.water > 0 || track.points[(loc.a + 12) % track.points.length].water > 0 || track.points[(loc.a - 12 + track.points.length) % track.points.length].water > 0)) {
    env.water = wheelPos(car).map(([fx, fy]) => {
      const dx = fx * c - fy * s, dy = fx * s + fy * c;
      return waterAt(track, loc, dx * loc.tx + dy * loc.ty);
    });
  } else if (track.net && track.net.rivers) {      // a river of the wide land (rivers.js): how far it stands over the ground under the car (a bridge stands over it)
    const w = track.net.rivers.at(car.x, car.y), deep = w ? w.level - car.z : 0; if (deep > 0) env.water = [deep, deep, deep, deep].map((q) => Math.min(0.5, q));
  }
  return env;
}

// Water depth on the road (m) at `along` metres ahead of a located spot (the same everywhere across the road).
export function waterAt(track, loc, along = 0) {
  const P = track.points, n = P.length;
  const x = loc.a + loc.f + along / (P[loc.a].ds || 1);
  const i = ((Math.floor(x) % n) + n) % n, f = x - Math.floor(x);
  return P[i].water * (1 - f) + P[(i + 1) % n].water * f;
}

// ---------------------------------------------------------------- one step of the car on the track
// state: { hint, s, d, z, load, surface, section, hitWall } kept between steps (start with {}).
export function trackStep(track, car, input, dt, state) {
  const loc = locate(track, car.x, car.y, state.hint ?? -1);
  const env = envFor(track, car, loc);
  if (track.profile && car.spec.ride) rideOn(track, car, loc, env, dt);
  // tipped up on one side's tyres: those two carry the whole car, twice their usual load, so by the tyres' own load
  // sensitivity they grip less (the same rule the tyre model uses, physics.js grip())
  if (car.tip && car.tip.phi !== 0 && onWheels(car)) env.grip *= Math.max(0.8, 1 - (car.spec.loadSensitivity ?? 0.1));
  if (onWheels(car)) (car.spec.race ? raceStep : step)(car, input, dt, env);      // (Race's own driving: race.js)
  else slideBody(car, env, dt);                         // on its side or roof: the body slides (crash.js)
  // what the body touched in this step, as it was: only written down, for the car's looks (damage.js). The physics never reads it
  if (state.hits && state.hits.length) state.hits.length = 0; else state.hits ??= [];
  // the roll: tipping onto two wheels, over onto the side or roof, rolling on (crash.js)
  const shift = stepTip(car, dt); if (car.tip.land) { state.hits.push({ kind: 'ground', ...car.tip.land }); car.tip.land = null; }
  if (shift) { car.x -= Math.sin(car.yaw) * shift; car.y += Math.cos(car.yaw) * shift; }
  if (car.ghost) stepGhost(car, track.cars || []);
  // walls and rails: each corner of the body box that is past the wall line is pushed back, and the corner's
  // motion into the wall is stopped by an impulse at that corner (crash.js contact): a square hit stops the car,
  // a corner hit turns it, a glancing hit slides along with friction. Hits below the centre of gravity start a roll.
  const ahead = carBoxAhead(car), H = carHalf(car);
  let loc2 = locate(track, car.x + Math.cos(car.yaw) * ahead, car.y + Math.sin(car.yaw) * ahead, loc.i);
  let g = groundAt(track, loc2);
  const over = wallContacts(track, car, loc2, g, ahead, H, state);
  if (over) { loc2 = locate(track, car.x + Math.cos(car.yaw) * ahead, car.y + Math.sin(car.yaw) * ahead, loc2.i); g = groundAt(track, loc2); }
  // the home's walls, gate, house and garage (homestead.js): only near them
  if (track.home && !loc2.road && loc2.d * track.home.side > g.width / 2 - 4 && Math.abs(loc2.a - track.home.i) < 60) state.hitWall = Math.max(state.hitWall, hitHome(car, track.home, H, ahead, state.hits));
  if (track.province) state.hitWall = Math.max(state.hitWall, hitHome(car, track.province.blocks, H, ahead, state.hits));
  // houses, walls and barriers past the lap's own edge line (net.js, blocks.js)
  if (track.net && track.net.blocks) { track.net.blocks.z = car.z; state.hitWall = Math.max(state.hitWall, hitHome(car, track.net.blocks, H, ahead, state.hits)); }
  // tree trunks and big stones (track.solids, set by the game once the trees are loaded; see solids.js)
  // (in a tunnel they stand on the hill overhead)
  state.hitSolid = track.solids && !underHill(state.at) ? hitSolids(car, track.solids, state.hits) : 0;
  // pots, baskets, crates, firewood and fences in the city's front yards: they break, and take a little speed (props.js)
  state.hitProp = track.props ? track.props.hit(car, carHalf(car), carBoxAhead(car)) : null;
  // through the tea hedges: they give way, but they hold the car (track.tea, set by the game: tea.js)
  if (track.tea && Math.abs(loc2.d) > g.width / 2 + 2.5 && track.tea.in(car.x, car.y) > 0.4) { const k = Math.exp(-track.tea.drag * dt); car.vx *= k; car.vy *= k; car.r *= k; }
  const moved = true;   // (a push off a trunk moves the car too; the walls were found from the box's centre)
  const loc3 = moved ? locate(track, car.x, car.y, loc2.i) : loc2;
  const g3 = moved ? groundAt(track, loc3) : g;
  settle(track, state, loc3);
  state.z = g3.height; state.load = env.load; state.surface = Math.abs(loc3.d) > g3.width / 2 ? (g3.home > 0.5 ? 'brick' : 'verge') : g3.surface;
  state.section = g3.section; state.ground = g3;
  car.z = g3.height;
  return state;
}

// Where the car is, for everything that counts metres round the lap (times, missions, signs, sounds): on the lap its own place; on another road the last place
// it had on the lap, with the way that road runs. state.at is the true place on whatever road it is on, state.road that road (null on the lap)
function settle(track, state, loc) {
  state.hint = loc.i; state.d = loc.d; state.at = loc; state.road = loc.road || null;
  if (!loc.road) { state.s = loc.s; state.loc = loc; return state; }
  const was = state.loc && !state.loc.road ? state.loc : (state.loc = locateOn(track, track.points[0].x, track.points[0].y, 0));
  state.s = was.s; state.loc = { ...was, d: loc.d, tx: loc.tx, ty: loc.ty, x: loc.x, y: loc.y, away: true }; return state;
}

// Walls, rails and barriers. The body box's four corners, measured across the road from the box's centre spot
// (the wall line is the same over the box's length). Per side, the deepest corner past the wall gets the contact;
// twice, so a car flat against the wall (front and rear corners both in) settles. Returns true if anything touched.
export function wallContacts(track, car, loc2, g, ahead, H, state) {
  state.hitWall = 0;
  let touched = false;
  const lx = -loc2.ty, ly = loc2.tx;                              // the road's left, world
  const T = loc2.road || track, P = T.points, n = P.length; if (loc2.off) return false;
  const kindOf = (side) => HIT_KIND[edgeOf(P[loc2.a], side)] || EDGES[g.section]?.kind || 'wall';
  // the nearest the wall line comes within 4 m along the road (a front yard's end may be just ahead of the box)
  const wmin = { 1: Infinity, [-1]: Infinity }, go = T.closed === false ? (i) => Math.max(0, Math.min(n - 1, i)) : (i) => (i + n) % n;
  for (let k = -4; k <= 4; k++) { const q = P[go(loc2.a + k)]; wmin[1] = Math.min(wmin[1], lineOf(q, 1)); wmin[-1] = Math.min(wmin[-1], lineOf(q, -1)); }
  let deep = 3; for (const k of [-12, -8, -4, 0, 4, 8, 12]) { const q = P[go(loc2.a + k)]; if (q.openL || q.openR) deep = 0.7; }
  // a car whose middle is past the line came round by another road: what stands there is hit from its own side (track.net.blocks)
  // (where the edge stands open for a road, past the line it would have)
  const line = (side, w) => (w < OPEN || loc2.road ? w : wallOf(P[loc2.a], side)) + 0.3, out = { 1: loc2.d > line(1, g.wallL ?? 0), [-1]: -loc2.d > line(-1, g.wallR ?? 0) };
  for (let pass = 0; pass < 2; pass++) {
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    const bx = car.x + c * ahead, by = car.y + s * ahead;
    for (const side of [1, -1]) {                                 // +1: the wall on the left
      if (out[side] || wmin[side] >= OPEN) continue;
      // every corner past the wall; the contact lands at their middle, weighted by how deep each is: one corner in
      // is a corner hit, a whole side flat against the wall is a hit at the side's middle (no false spin)
      let best = 0, sum = 0, ax = 0, ay = 0, nx = 0, ny = 0;
      for (const [fx, fy] of [[H.length, H.width], [H.length, -H.width], [-H.length, H.width], [-H.length, -H.width]]) {
        const wx = fx * c - fy * s, wy = fx * s + fy * c;         // the corner from the box's centre, world
        if (side * (loc2.d + wx * lx + wy * ly) - wmin[side] < -0.5) continue;   // far from the wall (rough, from the box's centre)
        // near it: measured at the corner itself, so the wall line is right on a bend too
        const lc = locateOn(T, bx + wx, by + wy, loc2.i - (T.base || 0), true), gc = !loc2.road && track.home && side === track.home.side && Math.abs(loc2.a - track.home.i) < 60 ? groundAt(track, lc) : wallsAt(P, lc);      // (at the home its gate stands open: groundAt knows)
        // the wall line's slope along the road (d wall / ds): where a front yard starts or ends the line steps back
        // or forward, and that step is the side of a house, met at its own angle (no slope: straight across)
        const pa = P[lc.a], pb = P[go(lc.a + 1)]; if (lineOf(pa, side) >= OPEN || lineOf(pb, side) >= OPEN) continue;
        const slope = (wallOf(pb, side) - wallOf(pa, side)) / (pa.ds || 1), sn = Math.sqrt(1 + slope * slope);
        const over = (side * lc.d - wallOf(gc, side)) / sn;          // how far in, square to the wall's face
        if (over <= 0 || over > deep) continue;                     // (deeper than this it is another part of the road, or it came round the wall's end)
        best = Math.max(best, over); sum += over; ax += over * (bx + wx - car.x); ay += over * (by + wy - car.y);
        nx += over * (side * lc.ty + slope * lc.tx) / sn; ny += over * (slope * lc.ty - side * lc.tx) / sn;   // out of the wall, at that corner
      }
      if (best <= 0) continue;
      ax /= sum; ay /= sum;
      const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
      car.x += nx * best; car.y += ny * best;
      const r = contact(car, ax, ay, nx, ny, restitution, CRASH.wallFriction);
      if (r.vn > 0) {
        rollKick(car, sideways(car, r.jx, r.jy), hitHeight(car.spec, kindOf(side)));
        state.hitWall = Math.max(state.hitWall, r.vn);
        if (state.hits) { const [low, high] = HIT_REACH[kindOf(side)]; state.hits.push({ kind: 'wall', ax, ay, nx, ny, vn: r.vn, jx: r.jx, jy: r.jy, vt: r.vt, e: restitution(r.vn), low, high }); }
      }
    }
  }
  return touched;
}

// The suspension rides the road's fine shape under the four tyres (ride.js): each axle's load goes up and down,
// and a tyre on a sideways slope (a rut's wall) is pushed down it. The body's motion is kept in car.ride.
const RIDE_DY = 0.03;
const wheelPos = (car) => { const a = car.a, b = car.b, t = car.spec.track / 2; return [[a, t], [a, -t], [-b, t], [-b, -t]]; };
const wallsAt = (P, l) => { const p = P[l.a], q = P[Math.min(l.a + 1, P.length - 1) === l.a ? l.a : (l.a + 1) % P.length]; return { wallL: lerp(p.wallL, q.wallL, l.f), wallR: lerp(p.wallR, q.wallR, l.f) }; };
export function rideOn(track, car, loc, env, dt) {
  car.ride ??= createRide(car.spec);
  const g = env.ground, R = loc.road, prof = R ? R.profile : track.profile, strip = R && R.K.median && !loc.off && Math.abs(loc.d) < 4 ? R.points[loc.a] : null;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const road = [], slope = [], v = Math.hypot(car.vx, car.vy);
  for (const [fx, fy] of wheelPos(car)) {
    const dx = fx * c - fy * s, dy = fx * s + fy * c;             // the tyre from the car's centre, world
    const ws = loc.s + dx * loc.tx + dy * loc.ty, wd = loc.d - dx * loc.ty + dy * loc.tx;
    road.push(tyreBump(prof, g, ws, wd, v) + (strip ? track.net.strip(strip, wd) : 0));
    slope.push((tyreBump(prof, g, ws, wd + RIDE_DY, v) - tyreBump(prof, g, ws, wd - RIDE_DY, v)) / (2 * RIDE_DY));
  }
  const r = rideStep(car, car.ride, road, slope, dt);
  env.loadF = r.front; env.loadR = r.rear;
  // the sideways push is along the road's left (-ty, tx); into the car's frame
  const nx = -loc.ty, ny = loc.tx;
  env.gx += r.lat * (nx * c + ny * s); env.gy += r.lat * (-nx * s + ny * c);
}

// ---------------------------------------------------------------- solid things: tree trunks and big stones
// track.solids, when set, is a function (x, y, reach) -> [{x, y, r}]: the circles of every trunk and big stone within
// `reach` metres (solids.js works them out from the same placement the trees and stones are drawn from).
// The car is its body box (CAR_HALF). Where the box overlaps a circle, the car is pushed back out, and the motion of
// the touching corner into the obstacle is stopped by an impulse on the car as a rigid body: a hit square on stops
// the car (a tree doesn't give), a hit on one corner also turns it, and scraping past costs speed (friction).
// is this place (locate's) in a tunnel, with the hill over it?
export const underHill = (loc) => !!(loc && loc.road && !loc.off && loc.road.points[loc.a] && loc.road.points[loc.a].tunnel);
export const SOLID_HIT = { bounce: 0.1, friction: 0.5 };
export function hitSolids(car, solids, hits = null) {
  const L = carHalf(car).length, W = carHalf(car).width, m = car.spec.mass, Iz = car.Iz, ahead = carBoxAhead(car);
  let worst = 0;
  for (const o of solids(car.x, car.y, L + Math.abs(ahead) + 1.5)) {
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    const dx = o.x - car.x, dy = o.y - car.y;
    const lx = dx * c + dy * s - ahead, ly = -dx * s + dy * c;    // the obstacle's centre in the body box's frame (forward, left)
    const qbx = Math.max(-L, Math.min(L, lx)), qy = Math.max(-W, Math.min(W, ly));   // nearest point of the body
    const qx = qbx + ahead;                                        // (the same point, from the centre of gravity)
    let nx, ny, pen;                                               // normal (car frame) from the obstacle to the car
    const ex = qbx - lx, ey = qy - ly, d = Math.hypot(ex, ey);
    if (d > 1e-6) { if (d >= o.r) continue; nx = ex / d; ny = ey / d; pen = o.r - d; }
    else {                                                         // centre inside the body: out the nearest side
      const px = L - Math.abs(lx), py = W - Math.abs(ly);
      if (px < py) { nx = -Math.sign(lx) || -1; ny = 0; pen = px + o.r; } else { nx = 0; ny = -Math.sign(ly) || -1; pen = py + o.r; }
    }
    const wx = nx * c - ny * s, wy = nx * s + ny * c;             // the normal in the world
    car.x += wx * pen; car.y += wy * pen;
    const ax = qx * c - qy * s, ay = qx * s + qy * c;             // arm from the centre of the car to the touching point
    const hit = contact(car, ax, ay, wx, wy, SOLID_HIT.bounce, SOLID_HIT.friction);
    if (!hit.vn) continue;                                         // already moving apart
    // a trunk meets the car at bumper height; a stone lower down, by how tall it stands (crash.js)
    rollKick(car, sideways(car, hit.jx, hit.jy), o.top != null ? Math.min(hitHeight(car.spec, 'trunk'), 0.7 * o.top) : hitHeight(car.spec, 'trunk'));
    const vn = -hit.vn;
    worst = Math.max(worst, -vn);
    if (hits) hits.push({ kind: 'post', ax, ay, nx: wx, ny: wy, vn: hit.vn, jx: hit.jx, jy: hit.jy, vt: hit.vt, e: SOLID_HIT.bounce, r: o.r, low: 0, high: o.top ?? 9 });
  }
  return worst;
}

// Place a car on the grid: `back` metres behind the start/finish line, `side` metres left of centre.
export function placeOnGrid(track, car, back = 20, side = 0) {
  const P = track.points, n = P.length;
  const i = ((START_FINISH_AT - back) % n + n) % n, p = P[i];
  car.x = p.x - Math.sin(p.heading) * side; car.y = p.y + Math.cos(p.heading) * side; car.yaw = p.heading;
  const loc = locate(track, car.x, car.y, i), g = groundAt(track, loc);
  car.z = g.height; car.ride = null; car.tip = createTip(); car.ghost = 0;   // (on its wheels, whatever it did before; the suspension settles again where the car is put)
  return settle(track, { z: g.height, load: 1, surface: g.surface, section: g.section, ground: g, hitWall: 0, hitSolid: 0 }, loc);
}

export const PAST_GATE = 14;      // m off the road's middle: from here on R stays in the home
// Stands a car still at a spot of its own { x, y, yaw } (the home's yard), as placeOnGrid does on the road.
export function standAt(track, car, at) {
  car.x = at.x; car.y = at.y; car.yaw = at.yaw;
  const loc = locate(track, car.x, car.y, at.hint ?? (track.home ? track.home.i : -1)), g = groundAt(track, loc);
  car.z = g.height; car.ride = null; car.tip = createTip(); car.ghost = 0;
  return settle(track, { z: g.height, load: 1, surface: g.home ? 'brick' : g.surface, section: g.section, ground: g, hitWall: 0, hitSolid: 0 }, loc);
}
// R: the car back on the road. CRASH.resetBack (10 m) behind where it is along the lap (or at sTarget if given:
// the game keeps it from going back over the start line during a timed lap), in the middle of the road, facing
// along it, upright, standing still, in 1st. Drive at once. For CRASH.ghostSeconds it is a ghost: other cars pass
// through it (crash.js carsCollide), walls, trees and stones still stop it. Same inputs, same result on every
// machine: it depends only on the car's own place on the lap.
export function resetCar(track, car, state, dt = 1 / 240, sTarget = null) {
  if (track.net && sTarget == null && state.road) return resetOnRoad(track, car, state, dt);
  const P = track.points, n = P.length, L = track.length;
  const s = (((sTarget ?? (state.s ?? 0) - CRASH.resetBack) % L) + L) % L;
  let i = Math.min(n - 1, Math.max(0, Math.round(s / L * n)));
  while (i > 0 && P[i].s > s) i--;
  while (i < n - 1 && P[i + 1].s <= s) i++;
  const p = P[i], keep = { mode: car.mode, dscOff: car.dscOff }, home = sTarget == null && track.home && track.home.holds(car.x, car.y) && Math.abs(state.d ?? 0) > PAST_GATE ? track.home.reset(car.x, car.y, car.yaw) : null;
  Object.assign(car, createCar(car.spec), keep);
  // (in the home's yard or on its drive: back on its feet there, not down on the road)
  const at = home ?? { x: p.x, y: p.y, yaw: p.heading };
  car.x = at.x; car.y = at.y; car.yaw = at.yaw;
  const loc = locate(track, car.x, car.y, i), g = groundAt(track, loc);
  car.z = g.height; car.ride = null; car.tip = createTip(); car.ghost = ghostSteps(dt);
  return settle(track, Object.assign(state, { z: g.height, load: 1, surface: g.surface, section: g.section, ground: g, hitWall: 0, hitSolid: 0 }), loc);
}
// R away from the lap: back on the nearest road, on its left-hand side as Nepal drives, 10 m behind, facing the way the car was going
export const laneOf = (R) => (R.K.median ? R.K.half * 0.5 : R.K.half * 0.45);
function resetOnRoad(track, car, state, dt) {
  const at = state.at, R = at.road, P = R.points, n = P.length, way = Math.cos(car.yaw - P[at.a].heading) >= 0 ? 1 : -1, back = Math.round(CRASH.resetBack);
  let i = at.a - way * back; i = R.closed ? ((i % n) + n) % n : Math.max(8, Math.min(n - 9, i)); const p = P[i], keep = { mode: car.mode, dscOff: car.dscOff }, d = way * laneOf(R);
  Object.assign(car, createCar(car.spec), keep); car.x = p.x - Math.sin(p.heading) * d; car.y = p.y + Math.cos(p.heading) * d; car.yaw = p.heading + (way > 0 ? 0 : Math.PI);
  const loc = locate(track, car.x, car.y, R.base + i), g = groundAt(track, loc);
  car.z = g.height; car.ride = null; car.tip = createTip(); car.ghost = ghostSteps(dt);
  return settle(track, Object.assign(state, { z: g.height, load: 1, surface: g.surface, section: g.section, ground: g, hitWall: 0, hitSolid: 0 }), loc);
}
