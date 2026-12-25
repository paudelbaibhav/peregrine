// What the sound hears: once a frame the car, the ground and the place become the few numbers the sound is made from.
// Plain maths, no browser and no three.js, so the tests drive the same code. The tyres come from vfxsignals.js, the one
// place every effect reads them. Nothing here is ever written back into the physics.
import { wideAt } from './wide.js';
import { makeSignals, readSignals } from '../vfxsignals.js';
import { edgeOf, wallOf } from '../track.js';
import { jungleAt } from '../vegplace.js';
import { clamp, smooth } from './kit.js';
import { soundOf } from './ground.js';
import { readControls } from './controls.js';
import { lookAround, makeAround } from './around.js';

// how hard each kind of road edge throws sound back, and what a hit on it sounds like (HIT_KINDS in crash.js)
export const EDGE_SOUND = {
  city: [1.0, 'wall'], rock: [0.95, 'wall'], retain: [0.95, 'wall'], terrace: [0.4, 'barrier'], outcrop: [0.4, 'barrier'], parapet: [0.3, 'barrier'],
  gabion: [0.25, 'barrier'], barrier: [0.15, 'barrier'], boulders: [0.25, 'barrier'], pen: [0.15, 'barrier'], fence: [0.05, 'fence'], riverbank: [0.1, 'barrier'],
  rail: [0.12, 'rail'], forest: [0.3, 'trunk'], wall: [1.0, 'wall'],
};
const PROP_SOUND = { pot: 'pot', potS: 'pot', potL: 'pot', doko: 'basket', crate: 'wood', wood: 'wood', fence: 'wood' };
const FULL_HIT = 15;      // m/s straight into a wall: the loudest crash
const ROLL_HIT = 3.6;       // m/s that a corner of the body comes down with as the car rolls over

// what the land along the lap is like, worked out once: how wooded, how high and open, at every point of the track
export function makePlaces(track, way = null) {
  const P = track.points, n = P.length, trees = new Float32Array(n), high = new Float32Array(n), room = new Float32Array(n);
  const wood = P.map((p) => (edgeOf(p, 1) === 'forest' ? 0.5 : 0) + (edgeOf(p, -1) === 'forest' ? 0.5 : 0));
  const wall = P.map((p) => ((EDGE_SOUND[edgeOf(p, 1)] || [0])[0] + (EDGE_SOUND[edgeOf(p, -1)] || [0])[0]) / 2);
  for (let i = 0; i < n; i++) {
    let t = 0, w = 0, m = 0; for (let k = -60; k <= 60; k += 5) { const j = (i + k + n) % n; t += wood[j]; if (Math.abs(k) <= 20) { w += wall[j]; m++; } }
    trees[i] = Math.min(1, 0.15 * (P[i].section === 'city' ? 0.4 : 1) + 0.9 * Math.max(t / 25, jungleAt(P[i].s ?? i))); room[i] = w / m;
    high[i] = P[i].section === 'mountain' ? smooth(1312, 1356, P[i].h) : 0;
  }
  const temple = P.find((p) => p.turn && /Temple/.test(p.turn)) || null;
  const fall = way ? way.frame.at(way.W.fall.u) : null;
  return { trees, high, room, temple, fall, way };
}

export function makeHearing(spec) {
  return { spec, sig: makeSignals(), gear: 1, sinceHit: 9, lastHit: 0, hit: 0, hitKind: 'wall', hitPan: 0, touch: 0, steps: 0, bump: 0, zu: null, water: 0, body: false,
    stalled: false, props: [], rpm: spec.idleRpm, scrape: 0, pigeon: [], birdT: 2, slide: [0, 0], rolled: 0, hitGap: 9, lastRoll: 0 };
}

// after every physics step (240 a second): what hit what, so no knock is missed between two pictures
export function hearStep(h, car, st, dt) {
  h.steps++;
  if (st.hitProp) h.props.push(st.hitProp);
  const vw = st.hitWall || 0, vs = st.hitSolid || 0, v = Math.max(vw, vs);
  if (v > 0) {
    h.touch++;
    if (v > h.hit) {
      h.hit = v;
      const side = Math.sign(st.loc ? st.loc.d : 0) || 1, p = st.ground || {};
      h.hitKind = vs > vw ? (st.hits && st.hits.some((t) => t.kind === 'car') ? 'car' : 'trunk') : (EDGE_SOUND[h.edge ? h.edge[side > 0 ? 0 : 1] : p.section === 'city' ? 'city' : 'rail'] || EDGE_SOUND.wall)[1];
      // which side of the car: the wall is on the road's side, the car may point either way
      const along = st.loc ? Math.cos(car.yaw - Math.atan2(st.loc.ty, st.loc.tx)) : 1;
      h.hitPan = vs > vw ? 0 : -side * Math.sign(along || 1) * 0.55;
    }
  }
  // the wheels dropping and jumping over the road's shape (ride.js), and the car landing on its side or roof (crash.js)
  const r = car.ride && car.ride.zu;
  if (r) { if (h.zu) for (let i = 0; i < 4; i++) h.bump = Math.max(h.bump, Math.abs(r[i] - h.zu[i]) / dt); h.zu = h.zu || [0, 0, 0, 0]; for (let i = 0; i < 4; i++) h.zu[i] = r[i]; }
  // (how fast that corner came down. It used to be a hit each time the car changed the corner it lies on, and a car at rest on its roof changes it every step: a machine gun)
  if (st.hits) for (const t of st.hits) if (t.kind === 'ground') h.rolled = Math.max(h.rolled, t.vn);
}

// the pedal as the engine feels it: the physics' own rules (physics.js step 1), read from outside
export function loadOf(car, input) {
  if (car.stalled) return 0;
  let gas = input.throttle || 0, brake = input.brake || 0;
  if (car.mode === 'auto' && car.gear === -1) [gas, brake] = [brake, gas];
  if (brake > 0 && gas > 0 && Math.abs(car.vx) > 2) gas = 0;
  if (car.dscActive) gas *= 0.3;
  if (car.tcsActive) gas *= 0.65;
  return gas;
}
const ratioOf = (spec, gear) => (gear === -1 ? spec.reverse : spec.gears[Math.max(0, gear - 1)]) * spec.finalDrive;

// one picture's worth. env: { cam: { x, y, z, yaw }, inside, places, wind m/s (the shared wind at the camera), birds, pigeons, strings, planes, onRails, cabin (carlive.js),
// broke, steam: what the crash damage did since the last picture (cardamage.js `heard`), around: around.js' makeAround(), fx: { birds: list or () => list, events, fruit, kicked, trees, devils } from the living world }
export function hear(h, car, st, input, env, dt) {
  const spec = h.spec, ev = [], g = st.ground || {}, track = env.track, P = track.points, i = st.loc ? st.loc.i : 0, q = P[i] || P[0];
  const sig = readSignals(h.sig, car, spec, input, g.grip ?? 1), v = Math.abs(car.vx), speed = sig.speed, L = env.places;
  // on another road than the lap (net.js): what stands there is concrete and brick; tube: how deep in a tunnel (0..1)
  const off = st.loc && st.loc.away && st.road && st.at ? st.road.points[st.at.a] : null, deep = (d) => { const o = st.road.points[st.at.a + d]; return o && o.tunnel ? 1 : 0; }, tube = off && !st.at.off && off.tunnel ? (deep(-15) + deep(-7) + 1 + deep(7) + deep(15)) / 5 : 0;
  h.edge = off ? ['wall', 'wall'] : [edgeOf(q, 1), edgeOf(q, -1)];
  // --- the engine
  let load = loadOf(car, input), rpm = car.rpm;
  const shaft = v / spec.wheelRadius / (2 * Math.PI) * spec.finalDrive, road = v / spec.wheelRadius * ratioOf(spec, car.gear || 1) * 60 / (2 * Math.PI);
  if (env.onRails) {                                   // the benchmark lap moves the car without its engine: the gear that suits the speed
    let k = 1; while (k < spec.gears.length && v / spec.wheelRadius * ratioOf(spec, k) * 9.549 > 4200) k++;
    rpm = Math.max(spec.idleRpm, v / spec.wheelRadius * ratioOf(spec, k) * 9.549); load = 0.5;
  } else if (car.shiftTimer > 0 && car.gear !== 0) {   // a gear change: the driver lifts, and the revs go to where the next gear has them
    const up = car.gear > h.gear || h.up; h.up = up; load = up ? 0 : 0.35;
    rpm = clamp(road, spec.idleRpm, spec.redline);
  } else h.up = false;
  h.rpm += (rpm - h.rpm) * (1 - Math.exp(-dt / (car.shiftTimer > 0 ? 0.075 : 0.012)));
  if (car.gear !== h.gear) { ev.push({ type: 'shift', power: car.gear === 0 ? 0.6 : 1 }); h.gear = car.gear; }
  if (car.stalled !== h.stalled) { ev.push({ type: car.stalled ? 'stop' : 'start' }); h.stalled = car.stalled; }
  // --- the tyres: how fast each axle's rubber slides, how hard it is pressed, from the same signals as the smoke
  const F = spec.mass * 9.81 / 4, on = car.tip && car.tip.onBody ? 0 : 1; let press = 0, sv = 0;
  for (let a = 0; a < 2; a++) {
    let s = 0; for (const w of sig.wheels) if (w.front === (a === 0)) { s = Math.max(s, smooth(0.25, 4.5, w.slide) * clamp(w.load / F, 0, 1.3)); if (w.slide > sv) { sv = w.slide; press = w.load / F; } }
    h.slide[a] = Math.min(1, s) * on;
  }
  const water = g.water || 0;
  if (water > 0.0015 && h.water <= 0.0015 && v > 3) ev.push({ type: 'splash', power: clamp(v / 16, 0.15, 1.2) });
  h.water = water;
  // --- hits, once each: leaning on a wall is a scrape, not a hundred crashes
  h.hitGap += dt;
  const broke = env.broke, seen = !!broke; let crush = seen ? 0 : null; if (seen) for (const b of broke) if (b.what === 'crush') crush = Math.max(crush, b.depth);      // (seen: the damage says what breaks, so the crash doesn't guess)
  if (h.hit > 0.7 && (h.hitGap > 0.16 || h.hit > h.lastHit * 1.4)) { ev.push({ type: 'hit', kind: h.hitKind, power: Math.pow(h.hit / FULL_HIT, 0.85), pan: h.hitPan, crush, seen }); h.hitGap = 0; h.lastHit = h.hit; }
  h.rollGap = (h.rollGap ?? 9) + dt; if (h.rolled > 0.6 && (h.rollGap > 0.16 || h.rolled > h.lastRoll * 1.4)) { ev.push({ type: 'hit', kind: 'ground', power: Math.min(1.2, Math.pow(h.rolled / ROLL_HIT, 0.85)), pan: 0, crush, seen }); h.rollGap = 0; h.lastRoll = h.rolled; }
  if (seen) { let tear = 0; for (const b of broke) if (b.what !== 'crush' && ev.length < 24) { const d = Math.hypot(b.x - env.cam.x, b.y - env.cam.y); if (d < 70) ev.push({ type: 'broke', what: b.what, size: b.size, v: b.v, metal: b.metal, pan: panTo(env.cam, b.x, b.y) * 0.8, far: 1 / (1 + Math.max(0, d - 6) / 9), after: /land|knock/.test(b.what) ? 0 : tear += 0.006 + 0.022 * hash(tear * 977 + b.x) }); } broke.length = 0; }
  // (a whole row of pots in one go: the first ones loud, the rest a clatter behind them)
  h.many = (h.many || 0) * Math.exp(-dt / 0.35); for (const p of h.props) { ev.push({ type: 'hit', kind: PROP_SOUND[p.kind] || 'wood', power: clamp(0.25 + p.speed / 20, 0.2, 1) / (1 + 0.9 * h.many), pan: panTo(env.cam, p.x, p.y) * 0.6 }); h.many++; }
  const share = h.steps ? h.touch / h.steps : 0, rub = Math.max(car.tip && car.tip.onBody ? 1 : 0, Math.min(1, share * 1.6));
  h.scrape += (rub - h.scrape) * (1 - Math.exp(-dt / (rub > h.scrape ? 0.03 : 0.09)));
  const bump = h.bump; h.hit = 0; h.touch = 0; h.steps = 0; h.bump = 0; h.rolled = 0; h.props.length = 0;
  // --- the place
  const cam = env.cam, city = !off && st.section === 'city', W = L.way, pans = {};
  let fall = 0, stream = 0;
  if (L.fall) { const d = Math.hypot(L.fall.x - cam.x, L.fall.y - cam.y); fall = 1.35 / (1 + Math.pow(d / 45, 1.45)); if (fall < 0.012) fall = 0; pans.fall = panTo(cam, L.fall.x, L.fall.y) * Math.min(1, d / 12); }
  if (W) {
    const at = W.frame.locate(cam.x, cam.y);
    if (at) {                                              // (the real way there: the mountain road passes high above the outlet; and the pond is still)
      const p = W.frame.at(at.u), D = W.W.pond, d = Math.max(0, Math.hypot(p.x - cam.x, p.y - cam.y, Math.max(0, cam.z - W.surface(at.u) - 3)) - 8), run = 1 - 0.75 * smooth(D.u0, D.u0 + 30, at.u) * (1 - smooth(D.u1 - 15, D.u1 + 5, at.u));
      stream = run * Math.max(0, 0.83 / (1 + Math.pow(d / 14, 1.5)) - 0.08); pans.stream = panTo(cam, p.x, p.y) * Math.min(1, d / 10); }
  }
  let flag = 0; for (const s of env.strings || []) { const m = s.mid || (s.mid = s.pts[s.pts.length >> 1]), d = Math.hypot(m[0] - cam.x, m[1] - cam.y, (m[2] - cam.z) || 0), f = 0.5 / (1 + (d / 9) ** 2); if (f > flag) { flag = f; pans.flag = panTo(cam, m[0], m[1]); } }
  let temple = 0, templePan = 0; if (L.temple) { const d = Math.hypot(L.temple.x - cam.x, L.temple.y - cam.y); temple = 0.8 / (1 + d / 30); if (d > 260) temple = 0; templePan = panTo(cam, L.temple.x, L.temple.y); }
  // past the lap: that land's own rivers, its long fall and who lives there (wide.js), looked up a few times a second
  let wide = null; if (off) { h.wideT = (h.wideT ?? 0) - dt; if (!h.wide || h.wideT <= 0) { h.wideT = 0.2; h.wide = wideAt(track, cam, st.road); } wide = h.wide; const leafy = env.fx && env.fx.trees ? Math.min(1, env.fx.trees.length / 26) * 0.8 : 0;
    if (wide.stream > stream) { stream = wide.stream; pans.stream = panTo(cam, wide.sx, wide.sy) * Math.min(1, Math.hypot(wide.sx - cam.x, wide.sy - cam.y) / 10); } if (wide.fall > fall) { fall = wide.fall; pans.fall = panTo(cam, wide.fx, wide.fy) * Math.min(1, Math.hypot(wide.fx - cam.x, wide.fy - cam.y) / 14); } wide.leafy = Math.max(wide.trees, leafy); }
  const open = 1 - tube, trees = off ? wide.leafy * open : L.trees[i], high = off ? wide.high * open : L.high[i]; fall *= open; stream *= open; flag *= open;
  const place = wide ? wide.place : city ? 'city' : stream > 0.12 || fall > 0.16 ? 'river' : trees > 0.45 ? 'forest' : st.section === 'river' ? (W ? 'river' : 'forest') : 'mountain';
  (env.pigeons || []).forEach((b, k) => {
    if (b.state === 2 && h.pigeon[k] !== 2 && ev.length < 24) { const d = Math.hypot(b.x - cam.x, b.y - cam.y); if (d < 90) ev.push({ type: 'flap', near: 0.8 / (1 + d / 9), pan: panTo(cam, b.x, b.y), kind: b.kind }); }
    h.pigeon[k] = b.state;
  });
  const controls = readControls(h.controls ||= {}, env.cabin, input, dt, ev);
  const wl = Math.max(1, off ? 9.7 - st.d : wallOf(q, 1) - (st.d || 0)), wr = Math.max(1, off ? 9.7 + st.d : wallOf(q, -1) + (st.d || 0)), [el, er] = off ? [0.08 + 0.87 * tube, 0.08 + 0.87 * tube] : h.edge.map((k) => (EDGE_SOUND[k] || [0.1])[0]);
  const back = st.loc && Math.cos(cam.yaw - Math.atan2(st.loc.ty, st.loc.tx)) < 0;   // looking back along the lap: left and right change places
  const world = { place, wide, off: !!off, wind: env.wind * (1 - 0.85 * tube), trees, high, stream, fall, flag, plane: 0, planeRate: 1, pans, temple, templePan, speed };
  const life = lookAround(env.around || NOWHERE(track), h, car, i, input, env, dt, ev, world, panTo);
  return {
    rpm: h.rpm, load, shaft, reverse: car.gear === -1 ? 1 : 0, inside: env.inside ? 1 : 0,
    ground: { v: speed * on, surface: soundOf(st.surface), slide: [h.slide[0], h.slide[1]], slideV: sv, press, water, scrape: h.scrape, scrapeV: speed, scrapeOn: car.tip && car.tip.onBody ? 'ground' : h.hitKind, bump: bump * on,
      abs: input.brake > 0.7 && car.gear !== -1 && v > 3 && !car.rearLocked ? 0.6 : 0, gust: env.wind },
    world, life, controls,
    echo: { left: back ? er : el, right: back ? el : er, wallL: back ? wr : wl, wallR: back ? wl : wr, room: city ? 0.22 : off ? 0.06 + 0.5 * tube : 0.05 + 0.22 * L.room[i] + 0.10 * trees, valley: high * (1 - 0.6 * trees) * 0.10 },
    steam: env.steam || 0, events: ev,
  };
}
let nowhere = null; const NOWHERE = (track) => (nowhere && nowhere.track === track ? nowhere : (nowhere = makeAround(track)));     // (a place with nothing planned round it: the tests' bare track)
// -1 left .. 1 right, from where the camera looks (yaw: 0 east, turning left is positive)
export function panTo(cam, x, y) { return -Math.sin(Math.atan2(y - cam.y, x - cam.x) - cam.yaw); }
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
