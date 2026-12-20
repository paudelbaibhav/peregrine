// The car's visual effects (game-map/vfx/PLAN.md section 8): the tyre numbers (vfxsignals.js), what the car throws
// into the world (carfx.js), the particles' moving part and the marks' buffer. Effects only: they read the physics
// and never change it.
//   node test/vfx.mjs        (part of node test/all.mjs)
import { register } from 'node:module';
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true };
  return n(s, c); }`));
const { spec } = await import('./spec.mjs');
const { createCar, step, FLAT } = await import('../physics.js');
const { makeTrack, trackStep, placeOnGrid, locate, groundAt } = await import('../track.js');
const { robotLap, DT } = await import('./robot.mjs');
const { makeSignals, readSignals } = await import('../vfxsignals.js');
const { CARFX, createCarFx, stepCarFx, glowOf } = await import('../carfx.js');
const { PARTS, createParticleCore, spawn, stepParticles, counts } = await import('../particles.js');
const { MARKS, createMarkCore, addMark } = await import('../marks.js');

const FORD = Math.max(...makeTrack().points.filter((p) => p.ford).map((p) => p.water || 0));   // the deepest water on the road at the ford (m)
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }

// a recorder standing in for the drawing side
function recorder() {
  const r = { spawns: [], marks: [] };
  r.fx = { spawn: (p) => r.spawns.push(p), mark: (i, m) => r.marks.push({ i, ...m }) };
  r.count = (f) => r.spawns.filter(f).length;
  return r;
}
const isSmoke = (p) => p.layer === 0 && p.tex === 0 && p.drag === 1.6;
const isDust = (p) => p.layer === 0 && p.tex === 1;
const isStone = (p) => p.layer === 2 && !p.glass && p.life < 5;
const isSpark = (p) => p.layer === 1 && p.tex === 4;
const isSpray = (p) => p.layer === 1 && p.tex === 2;

// drive a car on flat ground with a fixed input for T seconds, running the effects every frame (60 fps)
function drive({ v0 = 0, T = 5, input, surface = 'asphalt', water = 0, env = FLAT, fxState, rec, sig = makeSignals(), onFrame }) {
  const car = createCar(spec); car.vx = v0; car.gear = v0 > 1 ? Math.max(1, Math.min(spec.gears.length, Math.round(v0 / 9))) : 1;
  const st = fxState || createCarFx(7), r = rec || recorder();
  let t = 0, acc = 0;
  const FRAME = 1 / 60;
  while (t < T) {
    const inp = typeof input === 'function' ? input(t, car) : input;
    step(car, inp, DT, env); t += DT; acc += DT;
    if (acc >= FRAME) {
      acc -= FRAME;
      readSignals(sig, car, spec, inp, 1);
      stepCarFx(st, sig, { surface, water, car, spec, input: inp, hitWall: 0, hitSolid: 0, scrape: null, exhaust: null, back: { x: -1, y: 0 } }, FRAME, r.fx);
      if (onFrame) onFrame(car, sig, st, t);
    }
  }
  return { car, st, r, sig };
}
const cruise = (t, car) => ({ throttle: car.vx < 19.4 ? 0.5 : 0.12, brake: 0, steer: 0, handbrake: false, clutch: false });

// 1. Effects never change the driving
{
  const track = makeTrack();
  const plain = robotLap(track, spec, 0.8, 140);
  const st = createCarFx(7), sig = makeSignals(), r = recorder();
  let k = 0;
  const withFx = robotLap(track, spec, 0.8, 140, (car, s) => {
    if (++k % 4) return;
    readSignals(sig, car, spec, { throttle: 0.5, brake: 0 }, 1);
    stepCarFx(st, sig, { surface: s.surface, water: s.ground.water, car, spec, input: { throttle: 0.5, brake: 0 }, hitWall: s.hitWall, hitSolid: s.hitSolid,
      scrape: s.hitWall ? { x: car.x, y: car.y, z: car.z } : null, exhaust: null, back: { x: -1, y: 0 } }, 4 * DT, r.fx);
  });
  const key = (o) => JSON.stringify([o.t, o.car.x, o.car.y, o.car.vx, o.car.vy, o.car.yaw, o.car.rpm]);
  check('effects never change the driving', key(plain) === key(withFx),
    `a robot lap with the effects running ends in the same car state (lap ${plain.t.toFixed(2)} s both, ${r.spawns.length} particles, ${r.marks.length} mark pieces made)`);
}

// 2. Steady cruise: no smoke or rubber on asphalt; dust and ruts but no rubber on gravel
{
  const a = drive({ v0: 19.4, T: 10, input: cruise, surface: 'asphalt' });
  check('steady cruise on asphalt: nothing', a.r.count(isSmoke) === 0 && a.r.marks.length === 0 && a.r.count(isDust) === 0,
    `70 km/h for 10 s: ${a.r.count(isSmoke)} smoke, ${a.r.marks.length} mark pieces, ${a.r.count(isDust)} dust`);
  const g = drive({ v0: 19.4, T: 10, input: cruise, surface: 'gravel' });
  const rubber = g.r.marks.filter((m) => m.kind === 0).length, ruts = g.r.marks.filter((m) => m.kind === 1).length;
  check('steady cruise on gravel: dust and ruts, no rubber, no smoke', g.r.count(isDust) > 100 && ruts > 100 && rubber === 0 && g.r.count(isSmoke) === 0,
    `${g.r.count(isDust)} dust puffs, ${ruts} rut pieces, ${rubber} rubber, ${g.r.count(isSmoke)} smoke`);
}

// 3. A sliding tyre: smoke and black marks on asphalt; dust and stones, no smoke, on gravel (the surface table)
function slideOn(surface, T = 6) {
  const st = createCarFx(7), r = recorder(), sig = makeSignals();
  for (const w of sig.wheels) Object.assign(w, { slide: 9, slideLat: 8, slideLong: 4, load: 4000, power: 4000 * 9, vx: 8, vy: 0, hx: 1, hy: 0, spin: 12, x: 0, y: 0, z: 0 });
  sig.speed = 8;
  const car = { gear: 1, rpm: 3000 };
  for (let t = 0; t < T; t += 1 / 60) {
    for (const w of sig.wheels) { w.x += w.vx / 60; }
    stepCarFx(st, sig, { surface, water: 0, car, spec, input: { throttle: 1, brake: 0 }, back: { x: -1, y: 0 } }, 1 / 60, r.fx);
  }
  return { st, r };
}
{
  const a = slideOn('asphalt'), g = slideOn('gravel');
  const blackA = a.r.marks.filter((m) => m.kind === 0).length, blackG = g.r.marks.filter((m) => m.kind === 0).length;
  check('sliding on asphalt: smoke and black marks', a.r.count(isSmoke) > 100 && blackA > 100 && a.r.count(isDust) === 0,
    `${a.r.count(isSmoke)} smoke puffs, ${blackA} black pieces, ${a.r.count(isDust)} dust`);
  check('sliding on gravel: dust and stones, no smoke, no black marks', g.r.count(isDust) > 100 && g.r.count(isStone) > 50 && g.r.count(isSmoke) === 0 && blackG === 0,
    `${g.r.count(isDust)} dust, ${g.r.count(isStone)} stones, ${g.r.count(isSmoke)} smoke, ${blackG} black`);
}

// 4. Tread heat: rises in a long slide, smoke only once hot; cools with its time constant
{
  const { st, r } = slideOn('asphalt', 1.0);
  const early = r.count(isSmoke);
  const s2 = slideOn('asphalt', 12);
  const hot = s2.st.tread[0];
  // cool: no slide for one time constant
  const sig = makeSignals(); sig.speed = 8; for (const w of sig.wheels) Object.assign(w, { vx: 8, hx: 1, x: 0, y: 0 });
  const T0 = hot;
  for (let t = 0; t < CARFX.treadTau; t += 1 / 60) stepCarFx(s2.st, sig, { surface: 'asphalt', water: 0, car: { rpm: 0 }, spec, input: null, back: { x: -1, y: 0 } }, 1 / 60, recorder().fx);
  const left = (s2.st.tread[0] - CARFX.air) / (T0 - CARFX.air);
  check('tyre heat: smoke only once the tread is hot, then it cools', early < 10 && hot > CARFX.smokeFull && Math.abs(left - Math.exp(-1)) < 0.05,
    `${early} puffs in the first second (tread ${st.tread[0].toFixed(0)} C), ${hot.toFixed(0)} C after 12 s of slide, ${(left * 100).toFixed(0)}% of the heat left after ${CARFX.treadTau} s (e^-1 = 37%)`);
}

// 5. Locked rear wheels leave straight marks the length of the slide (handbrake from 60 km/h on flat asphalt)
{
  let slid = 0, prev = null;
  const res = drive({ v0: 16.7, T: 4, input: (t, car) => ({ throttle: 0, brake: 0, steer: 0, handbrake: car.vx > 0.5, clutch: true }),
    onFrame: (car, sig) => {
      const w = sig.wheels[2];
      if (prev && w.slide > CARFX.rubberFrom) slid += Math.hypot(w.x - prev.x, w.y - prev.y);
      prev = { x: w.x, y: w.y };
    } });
  const pieces = res.r.marks.filter((m) => m.i === 2 && m.kind === 0);
  let laid = 0; for (let k = 1; k < pieces.length; k++) if (pieces[k].join) laid += Math.hypot(pieces[k].x - pieces[k - 1].x, pieces[k].y - pieces[k - 1].y);
  check('handbrake stop: straight rear marks the length of the slide', pieces.length > 5 && Math.abs(laid - slid) < 0.5 && res.r.marks.filter((m) => m.i < 2 && m.kind === 0).length === 0,
    `rear-left mark ${laid.toFixed(2)} m for ${slid.toFixed(2)} m of sliding; front marks ${res.r.marks.filter((m) => m.i < 2 && m.kind === 0).length}`);
}

// 6. Marks lie at each tyre's contact point and on the road surface (a robot lap on the real track, banking included)
{
  const track = makeTrack();
  const st = createCarFx(7), sig = makeSignals();
  let worstXY = 0, worstZ = 0, n = 0, k = 0;
  const a = spec.a ?? spec.wheelbase / 2;
  robotLap(track, spec, 1.25, 160, (car, s) => {
    if (++k % 4) return;
    readSignals(sig, car, spec, { throttle: 1, brake: 0 }, 1);
    const fx = { spawn: () => {}, mark: (i, m) => {
      // the contact point worked out on its own from the car's pose
      const c = Math.cos(car.yaw), sn = Math.sin(car.yaw), bx = i < 2 ? car.a : -car.b, by = (i % 2 === 0 ? 1 : -1) * spec.track / 2;
      const x = car.x + bx * c - by * sn, y = car.y + bx * sn + by * c;
      worstXY = Math.max(worstXY, Math.hypot(m.x - x, m.y - y));
      const z = groundAt(track, locate(track, m.x, m.y, s.hint)).height;
      worstZ = Math.max(worstZ, Math.abs(z - groundAt(track, locate(track, x, y, s.hint)).height));
      n++;
    } };
    stepCarFx(st, sig, { surface: s.surface, water: s.ground.water, car, spec, input: { throttle: 1, brake: 0 }, back: { x: -1, y: 0 } }, 4 * DT, fx);
  });
  check('marks lie at the contact point and on the road', n > 50 && worstXY < 0.05 && worstZ < 0.05,
    `${n} pieces in a hard robot lap: worst ${(worstXY * 100).toFixed(1)} cm from the tyre's contact point, ${(worstZ * 100).toFixed(1)} cm from the road surface there`);
}

// 7. Wet prints after the ford fade with distance rolled; none after the set distance
{
  const st = createCarFx(7);
  drive({ v0: 8, T: 1, input: cruise, surface: 'gravel', water: FORD, fxState: st });
  const wet0 = st.wet[0];
  let rolled = 0, at25 = null, prevX = null, lastWet = 0;
  const res = drive({ v0: 10, T: 25, input: (t, car) => ({ throttle: car.vx < 10 ? 0.4 : 0.1, brake: 0, steer: 0 }), surface: 'asphalt', fxState: st,
    onFrame: (car, sig, s) => {
      if (prevX != null) rolled += Math.abs(car.x - prevX); prevX = car.x;
      if (at25 == null && rolled >= CARFX.wetHalf) at25 = s.wet[0];
      if (s.wet[0] > 0) lastWet = rolled;
    } });
  const wetPieces = res.r.marks.filter((m) => m.kind === 2).length;
  check('wet prints fade with distance', wet0 === 1 && Math.abs(at25 - 0.5) < 0.05 && lastWet < 150 && wetPieces > 20,
    `tyre wet ${wet0} leaving the water, ${at25.toFixed(2)} after ${CARFX.wetHalf} m, dry after ${lastWet.toFixed(0)} m; ${wetPieces} wet pieces`);
}

// 8. Splash grows with speed and depth; none out of the water
{
  const hold = (v) => (t, car) => ({ throttle: car.vx < v ? 0.6 : 0.05, brake: 0, steer: 0 });
  const n = (v, depth) => drive({ v0: v, T: 2, input: hold(v), surface: 'gravel', water: depth }).r.count(isSpray);
  const slow = n(3, FORD), fast = n(10, FORD), deep = n(10, 2 * FORD), dry = n(10, 0);
  check('splash at the ford\'s real depth, growing with speed and depth, none out of the water', fast > 150 && fast > slow * 2 && deep > fast * 1.4 && dry === 0,
    `the ford is ${(FORD * 1000).toFixed(1)} mm deep on the road; drops in 2 s: ${slow} at 11 km/h, ${fast} at 36 km/h, ${deep} twice as deep, ${dry} out of the water`);
}

// 9. Brake heat: repeated hard stops down from speed heat the discs; cruising cools them; glow only when hot
{
  const st = createCarFx(7);
  let peak = 0, glowCold = 0;
  for (let s = 0; s < 10; s++) {
    drive({ v0: 36, T: 2.6, input: { throttle: 0, brake: 1, steer: 0 }, fxState: st, onFrame: (c, g, x) => { peak = Math.max(peak, x.disc[0]); } });
    if (s === 0) glowCold = glowOf(st.disc[0]);
    drive({ v0: 20, T: 2, input: cruise, fxState: st });
  }
  const hot = st.disc[0];
  drive({ v0: 25, T: 60, input: (t, car) => ({ throttle: car.vx < 25 ? 0.5 : 0.15, brake: 0, steer: 0 }), fxState: st });
  check('brakes heat on hard stops, cool when cruising, glow only when hot', peak > 450 && st.disc[0] < hot - 100 && glowCold === 0 && glowOf(peak) > 0,
    `front disc peak ${peak.toFixed(0)} C over 10 hard stops from 130 km/h, 2 s apart (glow ${glowOf(peak).toFixed(2)}), ${st.disc[0].toFixed(0)} C after a minute at 90 km/h; no glow after one stop`);
}

// 10. Sparks only from body contact, never from the tyres alone
{
  const slide = slideOn('asphalt', 3);
  const st = createCarFx(7), r = recorder(), sig = makeSignals(); sig.speed = 20;
  stepCarFx(st, sig, { surface: 'asphalt', water: 0, car: { rpm: 0 }, spec, input: null, hitWall: 3, scrape: { x: 0, y: 0, z: 0, vx: 20, vy: 0 }, back: { x: -1, y: 0 } }, 1 / 60, r.fx);
  check('sparks only from body contact', slide.r.count(isSpark) === 0 && r.count(isSpark) > 5,
    `${slide.r.count(isSpark)} sparks from 3 s of tyre slide, ${r.count(isSpark)} from one 3 m/s wall scrape`);
}

// 11. Caps are never exceeded, however long the drift
{
  const core = createParticleCore();
  for (let k = 0; k < 20000; k++) spawn(core, { layer: k % 3, x: 0, y: 0, z: 0, life: 100 });
  const c = counts(core);
  const mc = createMarkCore(500);
  for (let k = 0; k < 3000; k++) addMark(mc, 0, { x: k * 0.2, y: 0, z: 0, hx: 1, hy: 0, width: 0.25, strength: 1, kind: 0, join: true }, 0, (x, y, z) => [x, z, -y]);
  check('caps never exceeded', c.soft <= PARTS.maxSoft && c.bright <= PARTS.maxBright && c.bits <= PARTS.maxBits && mc.used <= 500,
    `20,000 particles asked: ${c.soft}/${PARTS.maxSoft} soft, ${c.bright}/${PARTS.maxBright} bright, ${c.bits}/${PARTS.maxBits} bits; 3,000 mark pieces into a 500 buffer: ${mc.used}`);
}

// 12. Particles: stones bounce and settle on the ground, puffs drift with the wind and go when their time is up
{
  const core = createParticleCore();
  const stone = spawn(core, { layer: 2, x: 0, y: 0, z: 1, vz: 3, gravity: 1, bounce: 0.3, floor: 0, life: 5 });
  const puff = spawn(core, { layer: 0, x: 0, y: 0, z: 1, drag: 2, wind: 1, life: 2 });
  let below = false;
  for (let t = 0; t < 3; t += 1 / 60) { stepParticles(core, 1 / 60, () => [3, 0, 0]); if (stone.z < -1e-6) below = true; }
  const puffGone = !core.soft.p.includes(puff);
  check('stones bounce and settle, puffs drift and go', !below && Math.abs(stone.z) < 1e-6 && Math.abs(stone.vz) < 1e-6 && puffGone,
    `stone never below the ground, resting at ${stone.z.toFixed(3)} m; puff gone after its 2 s`);
}

// 13. Same inputs, same effects
{
  const h = (r) => JSON.stringify(r.spawns.slice(0, 400).map((p) => [p.x, p.y, p.vx, p.size].map((v) => +(+v).toFixed(5))));
  const a = slideOn('gravel', 3), b = slideOn('gravel', 3);
  check('same drive, same effects', h(a.r) === h(b.r) && a.r.spawns.length === b.r.spawns.length, `${a.r.spawns.length} particles both times, identical`);
}

// 14. Dirt builds up on gravel and the river washes it; the body gets wet and dries
{
  const st = createCarFx(7);
  drive({ v0: 19.4, T: 20, input: cruise, surface: 'gravel', fxState: st });
  const dirty = st.body.dirtArch;
  drive({ v0: 6, T: 4, input: cruise, surface: 'gravel', water: FORD, fxState: st });
  const washed = st.body.dirtArch, wet = st.body.wet;
  drive({ v0: 19.4, T: CARFX.wetDry * 1.05, input: cruise, surface: 'asphalt', fxState: st });
  check('dirt builds on gravel, the river washes it, the body dries', dirty > 0.1 && washed < dirty * 0.6 && wet > 0.9 && st.body.wet === 0,
    `arches ${dirty.toFixed(2)} after 20 s of gravel, ${washed.toFixed(2)} after the ford; wet ${wet.toFixed(2)}, dry after ${CARFX.wetDry} s`);
}

// 15. Dust on the body doesn't stay for ever: on a hard road at speed half of it blows and shakes off in about 40 s
{
  const st = createCarFx(7);
  drive({ v0: 19.4, T: 20, input: cruise, surface: 'gravel', fxState: st });
  const dusty = st.body.dirtLow;
  drive({ v0: 25, T: CARFX.dirtOffHalf, input: (t, car) => ({ throttle: car.vx < 25 ? 0.5 : 0.15, brake: 0, steer: 0 }), surface: 'asphalt', fxState: st });
  const after = st.body.dirtLow;
  drive({ v0: 25, T: 4 * CARFX.dirtOffHalf, input: (t, car) => ({ throttle: car.vx < 25 ? 0.5 : 0.15, brake: 0, steer: 0 }), surface: 'asphalt', fxState: st });
  check('body dust fades on the road', dusty > 0.1 && Math.abs(after / dusty - 0.5) < 0.08 && st.body.dirtLow < dusty * 0.08,
    `low body ${dusty.toFixed(2)} after 20 s of gravel, ${after.toFixed(2)} after ${CARFX.dirtOffHalf} s at 90 km/h on asphalt, ${st.body.dirtLow.toFixed(3)} after ${5 * CARFX.dirtOffHalf} s`);
}

if (fails) process.exit(1);
