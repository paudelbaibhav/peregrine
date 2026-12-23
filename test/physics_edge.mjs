// Physics edge cases: car-control moves a real rear-drive car can do with the same keys, and checks
// that the simulation itself stays healthy. Run from the game folder:  node test/physics_edge.mjs
import { spec } from './spec.mjs';
import { createCar, step } from '../physics.js';

const DT = 1 / 240;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false };
const kmh = (c) => c.vx * 3.6;
const deg = (r) => r * 180 / Math.PI;
const slide = (c) => Math.abs(deg(Math.atan2(c.vy, Math.abs(c.vx) + 1e-6)));
let fails = 0;
function run(c, input, seconds, each) {
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) { step(c, typeof input === 'function' ? input(i * DT) : input, DT); if (each) each(c, i * DT); }
}
function car(gear = 1, v = 0) { const c = createCar(spec); c.gear = gear; c.vx = v; return c; }
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${real}\n      ours:     ${ours}`);
}

// ---------- moves ----------
{ // burnout: W and S held together at a stop
  const c = car(1); let spun = 0;
  run(c, { ...NONE, throttle: 1, brake: 1 }, 3, (c) => { if (c.wheelSpin) spun++; });
  // all-wheel drive: the engine has to overpower the brakes on all four wheels, which it cannot, so nothing spins
  // (unless it sends most of its push to the rear: a strong one can beat its rear brakes while the front ones hold it)
  const push = Math.max(...spec.torqueCurve.map((q) => q[1])) * spec.gears[0] * spec.finalDrive * spec.drivetrainEfficiency / spec.wheelRadius;
  const awd = spec.drive === 'awd' && (push * (1 - spec.frontDriveShare) < spec.gripStatic * (spec.driveGripFactor ?? 1) * (1 - spec.frontWeight) * spec.mass * 9.81 || push * (1 - spec.frontDriveShare) < spec.brakeMaxG * (1 - spec.brakeFront) * spec.mass * 9.81);
  result('Burnout: W + S at a stop', Math.hypot(c.x, c.y) < 0.5 && (awd ? spun === 0 : spun > 240),
    spec.drive === 'awd' ? 'every wheel is driven and braked, the brakes win, so no wheel spins; the car stays put (all-wheel-drive cars cannot do a brake-held burnout)'
      : 'the brakes hold the front, the engine overpowers the rear brakes, the rear tyres spin and smoke; the car stays put',
    `rear spinning ${(spun / 240).toFixed(1)} of 3 s, moved ${Math.hypot(c.x, c.y).toFixed(2)} m, engine ${c.rpm.toFixed(0)} rpm`);
}
{ // handbrake 180
  const c = car(2, 50 / 3.6); const yaw0 = c.yaw;
  run(c, (t) => ({ ...NONE, steer: t < 1.2 ? 1 : 0, handbrake: t > 0.1 && t < 1.0 }), 3);
  const turned = Math.abs(deg(c.yaw - yaw0));
  result('Handbrake 180: 50 km/h, steer, pull Space', turned > 140 && turned < 230 && Math.hypot(c.vx, c.vy) < 8,
    'the rear swings round and the car ends up facing back the way it came, nearly stopped',
    `turned ${turned.toFixed(0)} deg, ended at ${(Math.hypot(c.vx, c.vy) * 3.6).toFixed(0)} km/h`);
}
{ // power slide out of a slow corner, with and without stability control
  const go = (dsc) => {
    const c = car(1, 25 / 3.6); c.spec = { ...spec, stabilityControl: dsc };
    run(c, { ...NONE, steer: 0.7, throttle: 0.2 }, 1.5); let most = 0;
    run(c, { ...NONE, steer: 0.7, throttle: 1 }, 1.5, (c) => { if (Math.hypot(c.vx, c.vy) > 3) most = Math.max(most, slide(c)); });
    run(c, { ...NONE, steer: -0.3, throttle: 0.3 }, 1.0); run(c, { ...NONE }, 2);
    return { most, after: slide(c) };
  };
  const on = go(true), off = go(false);
  result('Power slide: full throttle in 1st out of a 25 km/h corner', off.most > (spec.drive === 'awd' ? 4 : 15) && off.after < 10 && on.most <= off.most + 0.5,
    'the rear steps out; countersteer and ease off and it straightens; stability control keeps the slide smaller',
    `stability control off: slid ${off.most.toFixed(0)} deg, straightened to ${off.after.toFixed(0)} deg. On: slid ${on.most.toFixed(0)} deg`);
}
{ // launch
  const c = car(1); let t60 = null;
  run(c, { ...NONE, throttle: 1 }, 6, (c, t) => { if (t60 === null && kmh(c) >= 60) t60 = t; });
  // as a share of the car's published 0-100 km/h time: MX-5 6.5 s -> 3.0 to 4.8 s. An all-wheel-drive car
  // loses less to wheelspin off the line, so it reaches 60 a little earlier in its run (WRX 6.3 s -> 2.5 to 4.7 s)
  const t100 = spec.published?.zeroTo100s ?? (spec.published?.zeroTo160s ? spec.published.zeroTo160s * 0.55 : 6.5), lo = (spec.drive === 'awd' ? 0.40 : 0.46) * t100, hi = 0.74 * t100;
  result('Launch: full throttle from a stop to 60 km/h', t60 > lo && t60 < hi,
    `${lo.toFixed(1)} to ${hi.toFixed(1)} s for this car (0-100 in ${t100} s)${spec.drive === 'awd' ? ', little wheelspin' : ', with a chirp of wheelspin'}`,
    `${t60.toFixed(2)} s`);
}
{ // J-turn: fast in reverse, then full steering
  const c = car(-1, -35 / 3.6); c.spec = { ...spec };
  const yaw0 = c.yaw;
  run(c, { ...NONE, steer: 1 }, 2.5);
  const turned = Math.abs(deg(c.yaw - yaw0));
  result('J-turn: 35 km/h in reverse, full steering, off the throttle', turned > 120 && Number.isFinite(c.x),
    'the nose swings round; the car ends up facing the other way, ready to drive forward',
    `turned ${turned.toFixed(0)} deg in 2.5 s`);
}
{ // Scandinavian flick: right, then hard left with a lift
  const go = (dsc) => {
    const c = car(3, 70 / 3.6); c.spec = { ...spec, stabilityControl: dsc }; let most = 0;
    run(c, (t) => ({ ...NONE, steer: t < 0.5 ? -0.8 : 1, throttle: t > 1.2 ? 0.6 : 0 }), 2.5, (c) => { most = Math.max(most, slide(c)); });
    return most;
  };
  const off = go(false), on = go(true);
  result('Scandinavian flick at 70 km/h: steer away, then hard into the turn', off > (spec.driveGripFactor ? 3 : spec.drive === 'awd' ? 5 : 12) && on <= off,
    'the weight swings across and the rear slides out into the turn, more than a normal turn-in would',
    `stability control off: slid ${off.toFixed(0)} deg. On: ${on.toFixed(0)} deg (it calms the flick, as a real one would)`);
}

// ---------- health ----------
{ // parked: no jitter or creep
  const c = car(1); let maxV = 0;
  run(c, NONE, 60, (c) => { maxV = Math.max(maxV, Math.hypot(c.vx, c.vy), Math.abs(c.r)); });
  const h = createCar(spec); h.gear = 1; run(h, { ...NONE, handbrake: true, throttle: 0.3 }, 30, (c) => { maxV = Math.max(maxV, Math.hypot(c.vx, c.vy)); });
  result('Parked for 60 s (and 30 s on the handbrake with some throttle)', maxV < 1e-6 && Math.hypot(c.x, c.y) < 1e-6,
    'does not move or shiver',
    `largest speed seen ${maxV.toExponential(1)} m/s, moved ${Math.hypot(c.x, c.y).toExponential(1)} m`);
}
{ // frame rate: the screen's frame rate must not change the driving
  // The keys are read once per screen frame, so at 30 fps a press can land up to 1/30 s later than at
  // 144 fps. That lateness is the player's timing, not the physics: so (a) with the presses landing on the
  // same physics step, the two must match exactly, and (b) with the presses landing on each screen's own
  // frames, they may differ only by about what one 1/30 s of lateness makes (a few metres after 20 s).
  const drive = (fps, sameStep) => {
    const c = car(1); let acc = 0, t = 0, n = 0;
    while (n < 4800) {                                   // 20 s of physics for both
      const frame = 1 / fps; acc += frame; t += frame;
      const inp = { ...NONE, throttle: 1, steer: t > 5 && t < 9 ? 0.6 : 0 };
      while (acc >= DT && n < 4800) {
        const tp = n * DT;
        step(c, sameStep ? { ...inp, steer: tp > 5 && tp < 9 ? 0.6 : 0 } : inp, DT); acc -= DT; n++;
      }
    }
    return c;
  };
  const exact = Math.hypot(drive(30, true).x - drive(144, true).x, drive(30, true).y - drive(144, true).y);
  const a = drive(30), b = drive(144);
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  // and a smaller physics step should give almost the same answer (the step is small enough)
  const fine = createCar(spec), coarse = createCar(spec);
  for (let i = 0; i < 960 * 15; i++) step(fine, { ...NONE, throttle: 1, steer: i > 960 * 5 && i < 960 * 9 ? 0.6 : 0 }, 1 / 960);
  for (let i = 0; i < 240 * 15; i++) step(coarse, { ...NONE, throttle: 1, steer: i > 240 * 5 && i < 240 * 9 ? 0.6 : 0 }, DT);
  const stepGap = Math.hypot(fine.x - coarse.x, fine.y - coarse.y) / Math.hypot(fine.x, fine.y);
  result('Same drive at 30 and 144 frames a second', exact < 0.01 && gap < 3.0 && stepGap < 0.02,
    'the same driving gives the same result on a slow or a fast computer',
    `same key timing: ${exact.toFixed(3)} m apart after 20 s; key presses on each screen's own frames (up to 1/30 s late): ${gap.toFixed(2)} m apart; a 4x finer physics step changes the path by ${(stepGap * 100).toFixed(2)}%`);
}
{ // top speed for 10 minutes, then a long mixed run
  const c = car(1); let bad = false, minV = Infinity, maxV = 0;
  run(c, { ...NONE, throttle: 1 }, 600, (c, t) => { if (!Number.isFinite(c.vx)) bad = true; if (t > 120) { minV = Math.min(minV, kmh(c)); maxV = Math.max(maxV, kmh(c)); } });
  const l = car(1); run(l, (t) => ({ ...NONE, throttle: 1, steer: Math.sin(t / 7) > 0.3 ? 0.4 : Math.sin(t / 7) < -0.3 ? -0.4 : 0, brake: (t % 40) > 37 ? 1 : 0 }), 1800, (c) => { if (![c.x, c.y, c.vx, c.vy, c.r, c.rpm].every(Number.isFinite)) bad = true; });
  result('10 minutes flat out, then 30 minutes of mixed driving', !bad && maxV - minV < 1 && maxV < (spec.published?.topSpeedKmh ? spec.published.topSpeedKmh * 1.03 : 320),
    'holds top speed steadily; nothing breaks however long you drive',
    `top speed held between ${minV.toFixed(1)} and ${maxV.toFixed(1)} km/h; 30 min run ${bad ? 'broke' : 'stayed healthy'}, ended ${(Math.hypot(l.x, l.y) / 1000).toFixed(1)} km from the start`);
}
{ // weight transfer
  const b = car(4, 100 / 3.6); run(b, { ...NONE, brake: 1 }, 1);
  const front = b.loadF / (b.loadF + b.loadR);
  const a = car(1, 30 / 3.6); run(a, { ...NONE, throttle: 1 }, 0.5);
  const rear = a.loadR / (a.loadF + a.loadR);
  // textbook load transfer: share moved = centre-of-gravity height / wheelbase x deceleration in g
  const hl = spec.cgHeight / spec.wheelbase;
  const wantF = spec.frontWeight + hl * (-b.ax / 9.81), wantR = 1 - spec.frontWeight + hl * (a.ax / 9.81);
  result('Weight transfer: hard braking, and accelerating in 1st',
    -b.ax / 9.81 > 0.9 && Math.abs(front - wantF) < 0.04 && rear > 1 - spec.frontWeight + 0.04 && Math.abs(rear - wantR) < 0.04,
    `load moves by height/wheelbase x g: this car (${Math.round(spec.frontWeight * 100)}% on the front standing) should carry about ${(wantF * 100).toFixed(0)}% on the front braking and ${(wantR * 100).toFixed(0)}% on the rear accelerating`,
    `braking: ${(front * 100).toFixed(0)}% on the front at ${(-b.ax / 9.81).toFixed(2)} g. Accelerating: ${(rear * 100).toFixed(0)}% on the rear at ${(a.ax / 9.81).toFixed(2)} g`);
}

console.log(fails ? `\n${fails} physics case(s) failed` : '\nAll physics cases passed');
process.exit(fails ? 1 : 0);
