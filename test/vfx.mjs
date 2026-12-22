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
const { makeTrack, trackStep, placeOnGrid, locate, groundAt, WATER } = await import('../track.js');
const { robotLap, DT } = await import('./robot.mjs');
const { makeSignals, readSignals } = await import('../vfxsignals.js');
const { CARFX, SURF_FX, createCarFx, stepCarFx, glowOf, dustPatch } = await import('../carfx.js');
const { PARTS, createParticleCore, spawn, stepParticles, counts } = await import('../particles.js');
const { MARKS, createMarkCore, addMark } = await import('../marks.js');

// the deepest water of the road's own sheet at the ford (m), as before Dec 21 (track.js WATER.maxDepth); the old bridge's
// deck is a little deeper since (track.js BRIDGE), where the body's high panels are already as wet as they get
const FORD = WATER.maxDepth;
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
const isDust = (p) => p.layer === 0 && p.tex === 1 && !p.wake;
const isWake = (p) => !!p.wake;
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
  const black = a.r.marks.filter((m) => m.kind === 0).length, faint = a.r.spawns.filter(isWake).every((p) => p.alpha <= 0.1);
  check('steady cruise on asphalt: no smoke, no rubber, only a faint road-dust wake', a.r.count(isSmoke) === 0 && black === 0 && a.r.count(isDust) === 0 && faint,
    `70 km/h for 10 s: ${a.r.count(isSmoke)} smoke, ${black} rubber pieces, ${a.r.count(isDust)} gravel dust, ${a.r.count(isWake)} faint road-dust puffs (all under 10% opacity)`);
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

// 16. Driving straight lifts a faint road-dust wake: more with speed (about speed^1.5) and on dusty paving
{
  const wake = (v, surface) => drive({ v0: v, T: 6, input: (t, car) => ({ throttle: car.vx < v ? 0.6 : 0.08, brake: 0, steer: 0 }), surface }).r.count(isWake);
  const b60 = wake(16.7, 'brick'), b120 = wake(33.3, 'brick'), a120 = wake(33.3, 'asphalt'), still = wake(0, 'brick');
  const ratio = b120 / Math.max(1, b60);
  check('a faint road-dust wake on straights', still === 0 && b60 > 5 && ratio > 2.83 * 0.6 && ratio < 2.83 * 1.4 && a120 < b120 * 0.6,
    `brick: ${b60} puffs in 6 s at 60 km/h, ${b120} at 120 (x${ratio.toFixed(2)}, speed^1.5 gives x2.83), mountain asphalt at 120: ${a120}; none standing still`);
}

// 17. Faint tracks now and then on a straight: tyre tracks through dusty patches only, full-throttle upshift chirps, faint ABS marks
{
  const g = drive({ v0: 19.4, T: 12, input: cruise, surface: 'brick' });
  const prints = g.r.marks.filter((m) => m.kind === 3);
  const inPatch = prints.every((m) => dustPatch(m.x, m.y) > 0.04);
  const launch = drive({ v0: 6, T: 6, input: { throttle: 1, brake: 0, steer: 0 }, surface: 'asphalt' });
  const chirps = launch.r.marks.filter((m) => m.kind === 0);
  const gentle = drive({ v0: 6, T: 8, input: { throttle: 0.35, brake: 0, steer: 0 }, surface: 'asphalt' }).r.marks.filter((m) => m.kind === 0).length;
  const stop = drive({ v0: 27.8, T: 4, input: (t, car) => ({ throttle: 0, brake: car.vx > 0.3 ? 1 : 0, steer: 0 }), surface: 'asphalt' }).r.marks.filter((m) => m.kind === 0);
  check('faint tracks on straights: dusty patches, shift chirps, ABS', prints.length > 5 && inPatch && chirps.length > 2 && chirps.every((m) => m.strength <= SURF_FX.asphalt.rubber * CARFX.chirpStrength + 1e-9)
    && gentle === 0 && stop.length > 10 && stop.every((m) => m.strength <= CARFX.absMark + 1e-9),
    `${prints.length} dust-track pieces in 12 s on brick, all on dusty patches; ${chirps.length} faint chirp pieces on a full-throttle run through the low gears, ${gentle} on a gentle one; ${stop.length} faint ABS pieces stopping from 100 km/h`);
}

// 18. The countdown: held at the line the engine revs with the throttle and bounces off the limiter; a GO from high
// revs chirps the driven tyres with a small puff (dust on loose ground); a GO from idle does nothing
{
  const { revHeld } = await import('../laps.js');
  const car = { rpm: spec.idleRpm }; let top = 0, low = 1e9, hot = false;
  for (let t = 0; t < 3; t += DT) { hot = revHeld(car, spec, 1, DT); if (t > 1) { top = Math.max(top, car.rpm); low = Math.min(low, car.rpm); } }
  const go = (surface, launch) => { const st = createCarFx(7), r = recorder(), sig = makeSignals();
    for (const w of sig.wheels) Object.assign(w, { vx: 0, vy: 0, hx: 1, hy: 0, x: 0, y: 0 });
    stepCarFx(st, sig, { surface, water: 0, car: { gear: 1, rpm: 5000 }, spec, input: { throttle: 1, brake: 0 }, launch, back: { x: -1, y: 0 } }, 1 / 60, r.fx);
    return { r, chirp: st.chirpT }; };
  const a = go('asphalt', true), g = go('gravel', true), idle = go('asphalt', false);
  check('countdown revs, and a high-rev launch chirps', top <= spec.redline && top > spec.redline - 300 && low < top - 100 && hot
    && a.chirp > 0 && a.r.spawns.filter((p) => p.tex === 0).length <= 16 && g.r.spawns.filter((p) => p.tex === 1).length > 0 && idle.chirp === 0 && idle.r.spawns.length === 0,
    `held at full throttle the engine bounces between ${low.toFixed(0)} and ${top.toFixed(0)} rpm (redline ${spec.redline}); GO from there: chirp ${a.chirp.toFixed(2)} s and ${a.r.spawns.length} small puffs on asphalt, ${g.r.spawns.length} dust on gravel; from idle nothing`);
}

// 19. Donuts (RESEARCH-donuts-and-launch.md: an AWD WRX pushes wide if you only mash the throttle; owners switch stability
// control off and start the rotation with the handbrake, then it holds a smoky slide): stability control off, full lock,
// full throttle on dry tarmac
{
  const run = (tap) => {
    const car = createCar(spec); car.dscOff = true; const st = createCarFx(7), sig = makeSignals(), r = recorder();
    let t = 0, acc = 0, far = 0;
    while (t < 10) { const inp = { throttle: 1, brake: 0, steer: 1, handbrake: tap && t > 1 && t < 1.3 }; step(car, inp, DT, FLAT); t += DT; acc += DT;
      far = Math.max(far, Math.hypot(car.x, car.y));
      if (acc >= 1 / 60) { acc -= 1 / 60; readSignals(sig, car, spec, inp, 1); stepCarFx(st, sig, { surface: 'asphalt', water: 0, car, spec, input: inp, back: { x: -1, y: 0 } }, 1 / 60, r.fx); } }
    return { turns: car.yaw / (2 * Math.PI), far, smoke: r.count(isSmoke), black: r.marks.filter((m) => m.kind === 0).length };
  };
  const tap = run(true), mash = run(false);
  const awd = spec.drive === 'awd';
  check('donuts: handbrake to start the rotation, then a smoky slide', tap.turns > 2 && tap.smoke > 100 && tap.black > 100 && (!awd || mash.turns < tap.turns),
    `stability control off, full lock and throttle: with a handbrake tap ${tap.turns.toFixed(1)} turns in 10 s within ${tap.far.toFixed(0)} m, ${tap.smoke} smoke puffs, ${tap.black} black pieces; throttle alone ${mash.turns.toFixed(1)} turns, ${mash.far.toFixed(0)} m wide${awd ? ' (pushes wide, as owners say)' : ''}`);
}

// 20. Where a donut fits: the circle needs about 11.5 m of road (a WRX's turning circle is 11.2 m kerb to kerb), so it
// fits on the 14 m mountain road and the 12 m river crossing started from one edge, not in the 10 m city streets
{
  const { SURFACES } = await import('../track.js');
  const track = makeTrack(), P = track.points;
  const tryAt = (pick, side) => {
    const i0 = P.findIndex(pick), p = P[i0], car = createCar(spec), st = placeOnGrid(track, car, 0);
    car.x = p.x - Math.sin(p.heading) * side; car.y = p.y + Math.cos(p.heading) * side; car.yaw = p.heading; st.hint = -1;
    let t = 0, hit = 0, first = true;
    while (t < 10) { trackStep(track, car, { throttle: 1, brake: 0, steer: 1, handbrake: t > 1 && t < 1.3, toggleDsc: first }, DT, st); first = false; t += DT; if (st.hitWall > 0.5) hit++; }
    return { turns: (car.yaw - p.heading) / (2 * Math.PI), hit };
  };
  // (mountain from 2 m right of the middle since the crash build, Dec 20: walls now hit at the touching corner, so
  // from 4 m the rear swinging wide in the first second taps the rail and the hit slows the rotation; from 2 m the
  // circle runs clear; Dec 21: on the summit straight, where open ground replaced the rails, edges.js)
  const m = tryAt((p, i) => p.section === 'mountain' && p.surface === 'asphalt' && i > 2700, -2), f = tryAt((p) => p.ford, -4);
  const awd = spec.drive === 'awd';
  check('donuts fit on the wide roads', !awd || (m.turns > 2 && m.hit < 20 && f.turns > 2 && f.hit < 20 && SURFACES.brick.width < 11.5),
    `T off, full left lock and throttle, Space tapped, starting right of the middle (2 m on the mountain, 4 m at the river): mountain asphalt (${SURFACES.asphalt.width} m) ${m.turns.toFixed(1)} turns, river crossing ${f.turns.toFixed(1)} turns, no wall; the city streets are ${SURFACES.brick.width} m, narrower than the circle`);
}

// 21. His own donut inputs from a standstill (automatic, stability control off): W, A and Space held together for 3 s,
// then Space let go and tapped again a second later. Held, the drive is cut (handbrake = clutch in): the engine revs
// but the automatic must stay in 1st (it used to climb to 5th on the free revs, so letting go gave nothing); then a donut
{
  const car = createCar(spec); car.dscOff = true; let t = 0, maxG = 1;
  while (t < 12) { const tap = t > 4 && t < 4.3; step(car, { throttle: 1, brake: 0, steer: 1, handbrake: t < 3 || tap }, DT, FLAT); t += DT; if (t < 3) maxG = Math.max(maxG, car.gear); }
  const turns = car.yaw / (2 * Math.PI);
  check('donut from a standstill with W, A and Space held', maxG === 1 && turns > 2,
    `held 3 s the gearbox stays in ${maxG}${maxG === 1 ? 'st' : ''}; let go, Space tapped a second later: ${turns.toFixed(1)} turns by 12 s`);
}

// 22. The river washes the body and leaves drops on the paint: more wash the deeper and faster; the drops are real
// drops (waterdrops.js, checked on their own in test/drops.mjs): they stay on a parked car, and the airflow takes them
// off a fast one
{
  const washAfter = (v, depth) => { const st = createCarFx(7); st.body.dirtLow = 1; st.body.dirtArch = 1;
    drive({ v0: v, T: 2, input: (t, car) => ({ throttle: car.vx < v ? 0.6 : 0.05, brake: 0, steer: 0 }), surface: 'gravel', water: depth, fxState: st }); return st; };
  const slow = washAfter(3, FORD), fast = washAfter(10, FORD), deep = washAfter(10, 2 * FORD);
  const after = (v) => { const st = washAfter(10, FORD);
    drive({ v0: v, T: 60, input: (tt, car) => ({ throttle: car.vx < v ? 0.6 : 0.05, brake: v ? 0 : 1, steer: 0 }), surface: 'asphalt', fxState: st }); return st; };
  const still = after(0), quick = after(28);
  const n = (st) => st.panels.low.drops.length + st.panels.high.drops.length;
  check('the river washes the car and leaves drops that stay or blow off', fast.body.dirtArch < slow.body.dirtArch && deep.body.dirtArch < fast.body.dirtArch
    && fast.body.dropsLow > 0.3 && deep.body.dropsHigh > fast.body.dropsHigh && n(still) > 0.8 * n(fast) && n(quick) < 0.5 * n(still),
    `dust left on the arches after 2 s in the ford: ${slow.body.dirtArch.toFixed(2)} at 11 km/h, ${fast.body.dirtArch.toFixed(2)} at 36 km/h, ${deep.body.dirtArch.toFixed(2)} twice as deep; cover low ${fast.body.dropsLow.toFixed(2)} high ${fast.body.dropsHigh.toFixed(2)} (deep ${deep.body.dropsHigh.toFixed(2)}); drops on the sides: ${n(fast)} out of the ford, ${n(still)} after a minute parked, ${n(quick)} after a minute at 100 km/h`);
}

// Tyre marks at any frame rate (Dec 22): below 30 frames a second every piece stood alone, and a piece alone draws nothing
{
  const joined = (fps) => {
    const car = createCar(spec), st = createCarFx(7), sig = makeSignals(), r = recorder(); car.vx = 28; car.gear = 3; let acc = 0;
    for (let t = 0; t < 1.5; t += DT) { const inp = { throttle: 0, brake: 0, steer: 0, handbrake: true, clutch: false }; step(car, inp, DT, FLAT); acc += DT;
      if (acc >= 1 / fps) { readSignals(sig, car, spec, inp, 1); stepCarFx(st, sig, { surface: 'asphalt', water: 0, car, spec, input: inp, hitWall: 0, hitSolid: 0, scrape: null, exhaust: null, back: { x: -1, y: 0 } }, acc, r.fx); acc = 0; } }
    const m = r.marks.map((x) => x.piece || x); return m.filter((x) => x.join).length / m.length;
  };
  const a = joined(60), b = joined(20), c = joined(12);
  check('a locked wheel leaves an unbroken mark at 60, 20 and 12 frames a second', a > 0.9 && b > 0.85 && c > 0.8, [a, b, c].map((x) => `${Math.round(100 * x)}%`).join(', ') + ' of the pieces join the one before');
}
if (fails) process.exit(1);
