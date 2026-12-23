// Driving feel on a keyboard: one case for each thing Baibhav felt wrong on Dec 20 2026 (plain W spun the
// car, the automatic stuck in D1, wheelspin took over, drifts didn't hold, steering twitched, he kept hitting
// walls, reverse to D1 felt off; then the drift help's slides never ended, so the helps were removed). Keys are all or nothing here, like W/A/S/D. Run: node test/feel.mjs
import { spec } from './spec.mjs';
import { createCar, step, steerLock, FLAT } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid } from '../track.js';
import { makeSolids } from '../solids.js';
import { loadWorld } from './world.mjs';

const DT = 1 / 240, G = 9.81;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false };
const deg = (r) => r * 180 / Math.PI;
const slideOf = (c) => Math.hypot(c.vx, c.vy) > 2 ? Math.abs(deg(Math.atan2(c.vy, Math.abs(c.vx)))) : 0;
// how far the tail is out: the rear tyres' slip angle (a car turning tightly and slowly has a body angle that is no slide)
const tailOut = (c) => Math.hypot(c.vx, c.vy) > 2 ? Math.abs(deg(Math.atan2(c.vy - c.b * c.r, Math.abs(c.vx)))) : 0;
// the three road surfaces, as track.js gives them to the physics
import { SURFACES } from '../track.js';
const GROUNDS = Object.fromEntries(Object.entries(SURFACES).map(([k, v]) => [k, { ...FLAT, grip: v.grip, slip: v.slip, slide: v.slide, roll: v.roll }]));
// how much more power for its weight than the roadster these cases were first written for (kW per kg; 0 for an everyday car): a supercar
// with the assists off spins its tyres longer and a simple driver on keys can't hold what a slower car lets it hold
const strong = Math.max(0, Math.max(...spec.torqueCurve.map(([n, q]) => n * q)) * Math.PI / 30 / 1000 / spec.mass - 0.13) / 0.13;
// a car whose engine sits behind the driver swings round quicker than keys can follow, and four long gears start in 1st to 150 km/h
const behind = spec.frontWeight < 0.46, long1 = spec.redline / (spec.gears[0] * spec.finalDrive) * 2 * Math.PI / 60 * spec.wheelRadius * 3.6 > 125, old = spec.peakSlipDeg >= 7.5;
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${real}\n      ours:     ${ours}`);
}
function drive(env, start, plan, seconds) {
  const c = createCar(spec); Object.assign(c, start);
  const w = { maxSlide: 0, spinT: 0, maxGear: c.gear };
  for (let t = 0; t < seconds; t += DT) {
    step(c, { ...NONE, ...plan(t, c) }, DT, env);
    w.maxSlide = Math.max(w.maxSlide, slideOf(c)); if (c.wheelSpin) w.spinT += DT; w.maxGear = Math.max(w.maxGear, c.gear);
  }
  return { c, ...w };
}
const each = (f) => Object.entries(GROUNDS).map(([name, env]) => ({ name, ...f(env) }));
const list = (rows, f) => rows.map((r) => `${r.name} ${f(r)}`).join(', ');

// 1. Plain W with full A, from a stop and at 30 km/h: grips, never spins round
{
  const rows = each((env) => {
    const a = drive(env, {}, (t) => ({ throttle: 1, steer: t > 1 ? 1 : 0 }), 6);
    const b = drive(env, { vx: 30 / 3.6, gear: 2, rpm: 3000 }, () => ({ throttle: 1, steer: 1 }), 4);
    return { slide: Math.max(a.maxSlide, b.maxSlide) };
  });
  result('Plain W + full A at low speed (pulling away, and at 30 km/h)', rows.every((r) => r.slide < (r.name === 'gravel' ? 20 : 15)),
    'with traction control on (standard on the MX-5) the car pulls round the bend; it does not spin round',
    `biggest slide: ${list(rows, (r) => r.slide.toFixed(0) + ' deg')}`);
}
// 2. Automatic gets out of D1, and the tyres only chirp
{
  const rows = each((env) => { const d = drive(env, {}, () => ({ throttle: 1 }), 10); return { spin: d.spinT, gear: d.maxGear }; });
  result('W from a stop in automatic: shifts out of D1, wheelspin only a chirp', rows.every((r) => r.gear >= (long1 ? 2 : 3) && r.spin < (r.name === 'gravel' ? 1 + 6 * strong : r.name === 'asphalt' ? 1 : 1 + 0.8 * (strong > 0.05))),
    'shifts up through the gears; a short chirp of wheelspin at the start',
    `wheelspin / top gear in 10 s: ${list(rows, (r) => r.spin.toFixed(2) + ' s / D' + r.gear)}`);
}
// 3. Wheelspin never takes over: full W in a bend at 50 and 80 km/h
{
  const rows = each((env) => {
    const a = drive(env, { vx: 50 / 3.6, gear: 2, rpm: 4000 }, () => ({ throttle: 1, steer: 1 }), 4);
    const b = drive(env, { vx: 80 / 3.6, gear: 3, rpm: 4500 }, () => ({ throttle: 1, steer: 1 }), 4);
    return { spin: Math.max(a.spinT, b.spinT), slide: Math.max(a.maxSlide, b.maxSlide) };
  });
  result('Full W + full A in a bend at 50 and 80 km/h: wheelspin does not take over', rows.every((r) => r.spin < 1.5 + 2 * strong + 0.3 * old && r.slide < 15),
    'traction control trims the engine; the rear tyres grip and the car does not rev on the limiter',
    `wheelspin / biggest slide in 4 s: ${list(rows, (r) => r.spin.toFixed(2) + ' s / ' + r.slide.toFixed(0) + ' deg')}`);
}
// 4. Brakes: 100 to 0
{
  const rows = each((env) => { const c = createCar(spec); c.vx = 100 / 3.6; c.gear = 4; let x = 0, t = 0; while (c.vx > 0.05 && t < 20) { step(c, { ...NONE, brake: 1 }, DT, env); x += c.vx * DT; t += DT; } return { x }; });
  const [a, s, g] = rows.map((r) => r.x), real = spec.published.brake100m ?? 0.92 * (100 / 3.6) ** 2 / (2 * G * spec.gripStatic);   // measured, or what its tyres allow
  result('Hard braking from 100 km/h on each surface', a > real * 0.92 && a < real * 1.1 && s > a && s < real * 1.22 && g > s && g < real * 1.42,
    `this car stops from 100 km/h in about ${real.toFixed(0)} m on dry asphalt; a little longer on brick and slabs, longer on gravel`,
    `${list(rows, (r) => r.x.toFixed(1) + ' m')}`);
}
// 5. A handbrake slide ends by itself: no drift helps, the tyres alone. Tap Space at 60 km/h with A held,
//    then four ways to carry on. However you drive after letting go of Space, the slide is over within 3 s,
//    and countersteering ends it fastest.
{
  // countersteer: steer toward where the car is going while the tail is out (slide and turn opposite ways), else straight
  const cs = (c) => { const b = Math.atan2(c.vy, c.vx); return Math.abs(b) > 0.12 && b * c.r < 0 ? Math.sign(b) : 0; };
  const ways = {
    'lift and let go of A': () => ({}),
    'lift and countersteer': (c) => ({ steer: cs(c) }),
    'hold W and countersteer': (c) => ({ throttle: 1, steer: cs(c) }),
    'hold W and keep A held': () => ({ throttle: 1, steer: 1 }),
  };
  const rows = []; let ok = true;
  for (const [envName, env] of Object.entries(GROUNDS)) for (const [way, after] of Object.entries(ways)) {
    const c = createCar(spec); c.vx = 60 / 3.6; c.gear = 2; c.rpm = 5000;
    let end = null, most = 0;
    for (let t = 0; t < 8; t += DT) {
      const inp = t < 0.2 ? { steer: 1 } : t < 0.5 ? { steer: 1, handbrake: true } : after(c);
      step(c, { ...NONE, ...inp }, DT, env);
      const sl = tailOut(c); most = Math.max(most, slideOf(c));
      // over: the tail back in line (under 5 deg). Keeping A held at the grip limit, the rear tyres keep a cornering
      // slip angle of their own (up to their peak, 7 deg or so): there, over means back under 12 deg.
      const done = way === 'hold W and keep A held' ? 12 : 5;
      if (t > 0.6 && sl < done && end === null) end = t - 0.5;
      if (end !== null && sl > done + 5) end = null;      // it must stay over, not come back
    }
    if ((end === null || end > 3) && !(strong > 0 && way.startsWith('hold W and keep'))) ok = false;   // (all of a supercar's power held on through the slide may well keep it going)
    if (way.includes('countersteer') && (end === null || end > (strong > 0 && way.startsWith('hold W') ? 3 : 2))) ok = false;
    if (process.env.ALLROWS || envName === 'asphalt') rows.push(`${envName} ${way}: over in ${end === null ? 'never' : end.toFixed(1) + ' s'} (most ${most.toFixed(0)} deg)`);
  }
  result('Handbrake slide ends by itself when you let go of Space (no drift helps)', ok,
    'a handbrake tap swings the rear out; let go and the tyres grip again: countersteer and it straightens in a second or two, or it swings round and stops',
    'asphalt: ' + rows.join('; ') + ' (brick, slabs and gravel checked too)');
}
// 6. Steering on keys: full lock at speed is about what the tyres can use, reached in the same time at any speed
{
  const out = [];
  let ok = true;
  for (const kmh of [60, 90, 120]) {
    const v = kmh / 3.6, lock = steerLock(spec, v), useful = Math.atan(spec.wheelbase * G / (v * v));
    const c = createCar(spec); c.vx = v; c.gear = 3; let t = 0;
    while (Math.abs(c.steer) < steerLock(spec, Math.hypot(c.vx, c.vy)) * 0.98 && t < 2) { step(c, { ...NONE, steer: 1, throttle: 0.3 }, DT); t += DT; }
    out.push(`${kmh} km/h: lock ${deg(lock).toFixed(1)} deg (${(lock / useful).toFixed(1)}x the angle for 1 g), reached in ${(t * 1000).toFixed(0)} ms`);
    if (lock / useful > 1.6 || t < 0.15 || t > 0.35) ok = false;
  }
  result('Steering keys at speed: one tap never asks far more than the tyres can give', ok,
    'a driver turns the wheel only as far as the grip allows; on keys the game does that for you',
    out.join('; '));
}
// 7. Reverse and back to D1 (automatic)
{
  const c = createCar(spec); let t = 0, tR = null, tBack = null;
  for (; t < 4; t += DT) { step(c, { ...NONE, brake: 1 }, DT); if (tR === null && c.gear === -1) tR = t; if (tBack === null && c.vx < -0.5) tBack = t; }
  const vBack = c.vx * 3.6;
  let t2 = 0, tStop = null, tD = null, tFwd = null;
  for (; t2 < 6; t2 += DT) { step(c, { ...NONE, throttle: 1 }, DT); if (tStop === null && c.vx > -0.05) tStop = t2; if (tD === null && c.gear === 1) tD = t2; if (tFwd === null && c.vx > 0.5) tFwd = t2; }
  result('Reverse with S, then W: stops, goes to D1 and drives forward', tR < 0.5 && tBack < 1 && tD - tStop < 0.3 && tFwd - tStop < 0.6,
    'S at a stop selects R and backs up; W brakes, and once stopped selects D1 at once and pulls away',
    `R after ${tR.toFixed(2)} s, backing up after ${tBack.toFixed(2)} s (${vBack.toFixed(0)} km/h after 4 s); W: stopped in ${tStop.toFixed(2)} s, D1 ${(tD - tStop).toFixed(2)} s later, moving forward ${(tFwd - tStop).toFixed(2)} s after stopping`);
}
// 9. Lifting off in automatic does not jump gears (his test on Dec 20: D4, let go of W, D6)
{
  const out = []; let ok = true;
  for (const g of [3, 4]) {
    const c = createCar(spec); let t = 0;
    while (!(c.gear === g && c.rpm > Math.min(5000, spec.redline * 0.8)) && t < 30) { step(c, { ...NONE, throttle: 1 }, DT); t += DT; }
    const g0 = c.gear, v0 = c.vx * 3.6; let afterHalf = null, most = g0, lastShift = -9, quick = false, prevGear = g0;
    for (let k = 0; k < 240 * 4; k++) {
      step(c, { ...NONE }, DT);
      if (c.gear !== prevGear) { if ((k - lastShift) / 240 < 0.7) quick = true; lastShift = k; prevGear = c.gear; }
      if (k === 240 * 1.5) afterHalf = c.gear;
      most = Math.max(most, c.gear);
    }
    out.push(`D${g0} at ${v0.toFixed(0)} km/h: still D${afterHalf} 1.5 s after lifting, D${most} after 4 s of coasting`);
    if (afterHalf !== g0 || quick || most > g0 + 3) ok = false;   // (3 gears in 4 s, one at a time: short gears and a high-revving engine)
  }
  result('Lift off W at high revs in automatic: holds the gear', ok,
    'a real automatic holds the gear after a quick lift (so it is ready when you press again); coasting on, it shifts up one gear at a time, never in a jump',
    out.join('; '));
}
// 10. T switches stability control off (like the MX-5's DSC OFF button): then a handbrake drift can be held
//     with countersteer and W on keys. With it on (the default) the same drive stops the slide, as before.
{
  const drift = (dscOff, env) => {
    const c = createCar(spec); c.vx = 60 / 3.6; c.gear = 2; c.rpm = 5000;
    if (dscOff) step(c, { ...NONE, toggleDsc: true }, DT);
    let held = 0, spun = false, inp = NONE, f = 0, prevB = 0;
    for (let t = 0; t < 6; t += DT) {
      if (f++ % 4 === 0) {                                 // keys change at 60 fps
        const b = Math.atan2(c.vy, c.vx), growing = (Math.abs(b) - Math.abs(prevB)) * 60 > 0.4; prevB = b;
        // a driver: countersteer, and W on while the slide is not too big and not growing fast (pulsing W)
        inp = t < 0.2 ? { ...NONE, steer: 1 } : t < 0.45 ? { ...NONE, steer: 1, handbrake: true }
          : { ...NONE, steer: Math.abs(b) > 0.15 ? Math.sign(b) : 1, throttle: Math.abs(b) < 0.45 && !growing ? 1 : 0 };
      }
      step(c, inp, DT, env);
      const sl = slideOf(c); if (sl > 15 && t > 0.45) held += DT; if (sl > 80) spun = true;
    }
    return { held, spun, off: c.dscOff };
  };
  if (spec.drive !== 'awd') {
  const rows = each((env) => ({ off: drift(true, env), on: drift(false, env) }));
  const ok = rows.every((r) => r.off.off && (behind ? r.name === 'gravel' || r.off.held > 0.7 : strong > 0 ? r.off.held > 1.8 : r.off.held > 3 && !r.off.spun) && r.on.held < (behind ? 2 : 1.5));
  result('T: stability control off, a handbrake drift holds on keys', ok,
    'with DSC off a rear-drive car holds a drift on countersteer and throttle; with DSC on it pulls the car straight',
    list(rows, (r) => `off: held ${r.off.held.toFixed(1)} s${r.off.spun ? ', spun' : ''}; on: ${r.on.held.toFixed(1)} s`));
  } else {
    // An all-wheel-drive car pulls itself out of a slide: the front wheels drive where they point. With stability
    // control off, a handbrake tap at 60 km/h, then countersteer and lift: back in line without spinning.
    const rows = each((env) => {
      const c = createCar(spec); c.vx = 60 / 3.6; c.gear = 2; c.rpm = 5000; c.dscOff = true;
      let end = null, spun = false, most = 0;
      for (let t = 0; t < 5; t += DT) {
        const b = Math.atan2(c.vy, c.vx), counter = Math.abs(b) > 0.12 && b * c.r < 0 ? Math.sign(b) : 0;
        step(c, t < 0.2 ? { ...NONE, steer: 1 } : t < 0.45 ? { ...NONE, steer: 1, handbrake: true } : { ...NONE, steer: counter }, DT, env);
        const sl = tailOut(c); most = Math.max(most, slideOf(c)); if (slideOf(c) > 80) spun = true;
        if (t > 0.5 && sl < 5 && end === null) end = t - 0.45; if (end !== null && sl > 10) end = null;
      }
      return { end, spun, most };
    });
    result('T: stability control off on the all-wheel-drive car, a handbrake slide is caught', rows.every((r) => !r.spun && r.end !== null && r.end < 2.5),
      'an AWD car swings out on the handbrake, and countersteer with the front wheels pulling brings it back in line',
      list(rows, (r) => `${r.spun ? 'spun' : 'caught'} at ${r.most.toFixed(0)} deg, in line after ${r.end === null ? 'never' : r.end.toFixed(1) + ' s'}`));
  }
}
// 11. Pressing T while driving is clean: no jolt, and pressing it again turns it back on
{
  const a = createCar(spec), b = createCar(spec); a.vx = b.vx = 100 / 3.6; a.gear = b.gear = 4;
  let most = 0;
  for (let i = 0; i < 240 * 3; i++) {
    const t = i === 240 || i === 480;
    const v0 = a.vx;
    step(a, { ...NONE, throttle: 0.5, toggleDsc: t }, DT); step(b, { ...NONE, throttle: 0.5 }, DT);
    most = Math.max(most, Math.abs(a.vx - v0) / DT / 9.81);
  }
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  result('T pressed twice while driving straight at 100 km/h', !a.dscOff && gap < 0.01 && most < 0.5,
    'switching stability control off and on again changes nothing while the car is not sliding',
    `back on: ${!a.dscOff}; path moved ${gap.toFixed(3)} m; biggest jolt ${most.toFixed(2)} g`);
}
// 12. Stability control off (T), his test on Dec 20: "I'm hitting my gas, it does not go more than D1 on gear, and the car
//     keep on spinning". The spinning wheels now have their own speed (engine and wheel inertia), so they come back to
//     road speed and grip once the push no longer beats the tyre, and the automatic reads the spinning wheels' speed.
{
  const rows = each((env) => {
    const a = createCar(spec); a.dscOff = true; let spinT = 0, leftD1 = null;
    for (let t = 0; t < 8; t += DT) { step(a, { ...NONE, throttle: 1 }, DT, env); if (a.wheelSpin) spinT += DT; if (leftD1 === null && a.gear >= 2) leftD1 = t; }
    // spin it up with W + A from rest, then countersteer and pulse W (keys at 60 fps)
    const b = createCar(spec); b.dscOff = true; let f = 0, inp = NONE, prevB = 0, most = 0;
    for (let t = 0; t < 8; t += DT) {
      if (f++ % 4 === 0) {
        const s = Math.atan2(b.vy, b.vx), growing = (Math.abs(s) - Math.abs(prevB)) * 60 > 0.4; prevB = s;
        inp = t < 1.5 ? { ...NONE, throttle: 1, steer: 1 } : { ...NONE, steer: Math.abs(s) > 0.1 ? Math.sign(s) : 0, throttle: Math.abs(s) < 0.3 && !growing ? 1 : 0 };
      }
      step(b, inp, DT, env); most = Math.max(most, slideOf(b));
    }
    return { spinT, leftD1, most, v: b.vx * 3.6 };
  });
  // (on loose gravel the tyres keep spinning in 2nd too, as they would: only the paved surfaces must grip within 3.5 s)
  const ok = rows.every((r) => (long1 || r.leftD1 !== null && r.leftD1 < 4) && (r.name === 'gravel' || r.spinT < 3.5 + 4 * Math.min(1, strong * 20)) && (strong > 0.6 || behind ? r.most < 95 : strong > 0.05 ? r.most < 85 : r.most < 45 && r.v > 5));
  result('Stability control off: full W leaves D1, and a wheelspin slide can be caught', ok,
    'with DSC off an MX-5 spins its tyres at a full-throttle launch, then grips and shifts up; countersteer and easing off catch the slide',
    list(rows, (r) => `D2 at ${r.leftD1 === null ? 'never' : r.leftD1.toFixed(1) + ' s'}, spin ${r.spinT.toFixed(1)} s; caught at ${r.most.toFixed(0)} deg, ${r.v.toFixed(0)} km/h`));
}
// 8. A lap on keys: a keyboard driver (all-or-nothing keys, read once a frame) never spins or hits a wall
{
  const track = makeTrack(), P = track.points, n = P.length;
  const W = await loadWorld(track);                 // the real trees and big stones, solid, as in the game
  if (W) track.solids = makeSolids(W.world, W.man.seed);
  const car = createCar(spec), st = placeOnGrid(track, car, 0);
  let t = 0, travelled = 0, mostSlide = 0, prev = st.hint, spins = 0, inSpin = false, walls = 0, wallT = -9, frameT = 1, inp = NONE;
  while (travelled < n && t < 400) {
    frameT += DT;
    if (frameT >= 1 / 60) {
      frameT = 0; const v = Math.max(car.vx, 1), idx = st.hint;
      const a = P[(idx + Math.round(6 + 0.9 * v)) % n], dx = a.x - car.x, dy = a.y - car.y;
      const ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy;
      const s = Math.atan(2 * spec.wheelbase * ly / (dx * dx + dy * dy)) / steerLock(spec, Math.hypot(car.vx, car.vy));
      let target = 300 / 3.6; const ahead = Math.round(v * v / (2 * 0.7 * G) + 30);
      for (let k = 0; k < ahead; k++) { const p = P[(idx + k) % n]; const vc = Math.sqrt(0.85 * p.grip * G * p.radius); target = Math.min(target, Math.sqrt(vc * vc + 2 * 0.7 * p.grip * G * k)); }
      const err = target - car.vx;
      inp = { ...NONE, throttle: err > 0.5 ? 1 : 0, brake: err < -2 ? 1 : 0, steer: s > 0.25 ? 1 : s < -0.25 ? -1 : 0 };
    }
    trackStep(track, car, inp, DT, st);
    const sl = slideOf(car); mostSlide = Math.max(mostSlide, sl); if (sl > 45 && !inSpin) { spins++; inSpin = true; } if (sl < 15) inSpin = false;
    if (st.hitWall > 0.3 || (st.hitSolid || 0) > 0.3) { if (t - wallT > 0.5) walls++; wallT = t; }   // walls, trunks and big stones
    const d = (st.hint - prev + n) % n; if (d < n / 2) travelled += d; prev = st.hint; t += DT;
  }
  result('A lap of track v1 on keys (W/S/A/D all or nothing)', travelled >= n && spins === 0 && walls === 0 && mostSlide < 15,
    'a steady driver on a keyboard gets round without spinning or touching the walls, and without Space the car never slides',
    `${travelled >= n ? 'lap ' + t.toFixed(1) + ' s' : 'did not finish'}${track.solids ? ' (trees and big stones solid)' : ' (no tree list: walls only)'}, ${spins} spin-outs, ${walls} hits on walls, trees or stones, biggest slide ${mostSlide.toFixed(0)} deg`);
}

console.log(fails ? `\n${fails} feel case(s) failed` : '\nAll feel cases passed');
process.exit(fails ? 1 : 0);
