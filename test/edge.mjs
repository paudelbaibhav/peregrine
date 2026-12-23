// Edge cases for the controls: odd or rough driving that must not break the car.
// Run from the game folder:  node test/edge.mjs
import { spec } from './spec.mjs';
import { createCar, step } from '../physics.js';

const DT = 1 / 240;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false };
const kmh = (c) => c.vx * 3.6;
const deg = (r) => r * 180 / Math.PI;
const slide = (c) => Math.abs(deg(Math.atan2(c.vy, Math.abs(c.vx) + 1e-6)));
let fails = 0;
const worldV = (c) => [c.vx * Math.cos(c.yaw) - c.vy * Math.sin(c.yaw), c.vx * Math.sin(c.yaw) + c.vy * Math.cos(c.yaw)];

// Run for some seconds and watch for anything broken: NaN, rpm past the limiter, sudden speed jumps.
function run(car, input, seconds, watch = {}) {
  watch.maxJump ??= 0; watch.maxRpm ??= 0; watch.minRpm ??= Infinity; watch.maxSlide ??= 0; watch.minKmh ??= Infinity; watch.maxKmh ??= -Infinity;
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    const w0 = worldV(car);
    step(car, typeof input === 'function' ? input(i * DT) : input, DT);
    const w1 = worldV(car);
    watch.maxJump = Math.max(watch.maxJump, Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) / DT / 9.81); // in g
    watch.maxRpm = Math.max(watch.maxRpm, car.rpm); watch.minRpm = Math.min(watch.minRpm, car.rpm);
    if (Math.hypot(car.vx, car.vy) > 5) watch.maxSlide = Math.max(watch.maxSlide, slide(car)); // a slide angle means nothing when nearly stopped
    watch.minKmh = Math.min(watch.minKmh, kmh(car)); watch.maxKmh = Math.max(watch.maxKmh, kmh(car));
    if (![car.x, car.y, car.vx, car.vy, car.r, car.rpm].every(Number.isFinite)) { watch.nan = true; break; }
  }
  return watch;
}
const press = (car, extra) => step(car, { ...NONE, ...extra }, DT);
function manualCar(gear = 1, v = 0) { const c = createCar(spec); press(c, { toggleMode: true }); c.gear = gear; c.vx = v; return c; }
function autoCar(gear = 1, v = 0) { const c = createCar(spec); c.gear = gear; c.vx = v; return c; }
function result(name, ok, realCar, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${realCar}\n      ours:     ${ours}`);
}
const sane = (w) => { const bad = []; if (w.nan) bad.push('NaN'); if (w.maxRpm > spec.redline + 1) bad.push('rpm ' + w.maxRpm.toFixed(0)); if (w.maxJump >= 2.5) bad.push('jolt ' + w.maxJump.toFixed(1) + ' g'); if (bad.length) console.log('      broken:', bad.join(', ')); return !bad.length; }; // no car accelerates past ~2.5 g on road tyres

// 1. Automatic, full throttle all the way up, then floor it from a cruise (kick-down)
{
  const c = autoCar(); const gears = [];
  const w = run(c, (t) => { if (gears.at(-1) !== c.gear) gears.push(c.gear); return { ...NONE, throttle: 1 }; }, 60);
  const up = gears.every((g, i) => i === 0 || g === gears[i - 1] + 1);
  const k = autoCar(Math.min(5, spec.gears.length), 80 / 3.6); run(k, { ...NONE, throttle: 0.3 }, 2); const before = k.gear; run(k, { ...NONE, throttle: 1 }, 1);
  result('Automatic upshifts at full throttle, kick-down from a cruise', sane(w) && up && k.gear < before,
    'shifts up one gear at a time near the redline; flooring it at a cruise drops a gear or two',
    `gears ${gears.join('>')}, highest rpm ${w.maxRpm.toFixed(0)}, hardest jolt ${w.maxJump.toFixed(2)} g; kick-down ${before} > ${k.gear}`);
}

// 2. Manual upshifts at full throttle
{
  const c = manualCar(); const w = {};
  const n = spec.gears.length;
  for (let g = 1; g < n; g++) { run(c, { ...NONE, throttle: 1 }, 4, w); press(c, { throttle: 1, shiftUp: true }); }
  run(c, { ...NONE, throttle: 1 }, 4, w);
  result(`Manual upshifts 1 to ${n} at full throttle`, sane(w) && c.gear === n,
    'a short pause in push at each shift, speed keeps rising',
    `ended in ${c.gear}th at ${kmh(c).toFixed(0)} km/h, highest rpm ${w.maxRpm.toFixed(0)}, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// 3. Manual downshifts at speed, one by one, including one that would over-rev
{
  const n = spec.gears.length, c = manualCar(n, 130 / 3.6); const w = {}; const log = [];
  for (let i = 0; i < n - 1; i++) { press(c, { shiftDown: true }); log.push(`${c.gear}${c.note && c.noteTimer > 1 ? ' (' + c.note + ')' : ''}`); run(c, NONE, 1.5, w); c.noteTimer = 0; }
  result('Manual downshifts at 130 km/h, down to where it would over-rev', sane(w) && w.maxRpm <= spec.redline + 301,
    'each downshift raises the revs and slows the car more (engine braking); a downshift past the redline would wreck the engine, modern cars block it',
    `went ${log.join(', ')}; ended at ${kmh(c).toFixed(0)} km/h, highest rpm ${w.maxRpm.toFixed(0)}, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// 4. Staying in a low gear at full throttle (no upshift)
{
  const c = manualCar(1); const w = run(c, { ...NONE, throttle: 1 }, 15);
  const top1 = spec.redline / (spec.gears[0] * spec.finalDrive) * 2 * Math.PI / 60 * spec.wheelRadius * 3.6;
  result('Stuck in 1st at full throttle', sane(w) && kmh(c) <= top1 + 0.5 && kmh(c) > top1 - 3,
    `bounces on the rev limiter (${spec.redline} rpm) and stops gaining speed at about ${top1.toFixed(0)} km/h`,
    `held at ${kmh(c).toFixed(1)} km/h, rpm ${c.rpm.toFixed(0)} (highest ${w.maxRpm.toFixed(0)})`);
}

// 5. Staying in a high gear at low speed (no downshift)
{
  const n = spec.gears.length, c = manualCar(n, 20 / 3.6); const w = run(c, { ...NONE, throttle: 1 }, 5);
  const c4 = manualCar(n - 2, 20 / 3.6); run(c4, { ...NONE, throttle: 1 }, 5);
  result('Top gear at 20 km/h, full throttle', sane(w) && kmh(c) > 20 && kmh(c) < kmh(c4),
    'the engine lugs at low rpm: weak push, slow to gain speed, no stall if the driver slips the clutch',
    `20 > ${kmh(c).toFixed(0)} km/h in 5 s, rpm ${c.rpm.toFixed(0)} (two gears lower from the same start reaches ${kmh(c4).toFixed(0)} km/h)`);
}

// 6. Starting from a stop in 3rd
{
  // (over the first stretch, until 1st gear is at its limiter: a very strong car then goes on faster in 3rd)
  const c1 = manualCar(1); let T = 0; while (T < 5 && c1.rpm < spec.redline - 50 || c1.wheelSpin) { step(c1, { ...NONE, throttle: 1 }, DT); T += DT; if (T >= 5) break; }
  const c = manualCar(3); const w = run(c, { ...NONE, throttle: 1 }, T);
  result('Pulling away in 3rd (manual)', sane(w) && kmh(c) > (T < 0.6 ? 2 : 5) && kmh(c) < kmh(c1) * 0.9,
    'it can be done by slipping the clutch, but it is slow and the engine bogs; no stall here because the clutch is automatic',
    `${kmh(c).toFixed(0)} km/h after ${T.toFixed(1)} s, rpm ${c.rpm.toFixed(0)} (1st gear reaches ${kmh(c1).toFixed(0)} km/h)`);
}

// 7. Reverse, then straight to forward (automatic)
{
  const c = autoCar(); const w = {};
  run(c, { ...NONE, brake: 1 }, 3, w); const back = kmh(c), gBack = c.gear;
  run(c, { ...NONE, throttle: 1 }, 4, w);
  result('Automatic: hold S to reverse, then hold W', sane(w) && gBack === -1 && back < -5 && c.gear >= 1 && kmh(c) > 5,
    'W while rolling backwards first brakes the car to a stop, then it selects drive and goes forward',
    `reversed to ${back.toFixed(0)} km/h in R, then W: lowest ${w.minKmh.toFixed(0)}, now ${kmh(c).toFixed(0)} km/h in gear ${c.gear}, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// 8. Manual: reverse while rolling forward fast, and 1st while rolling back
{
  const c = manualCar(1, 50 / 3.6);
  press(c, { shiftDown: true }); press(c, { shiftDown: true });
  const blockedR = c.gear === 0 ? c.note : `went to ${c.gear}`;
  const b = manualCar(0, -15 / 3.6); press(b, { shiftUp: true });
  const blocked1 = b.gear === 0 ? b.note : `went to ${b.gear}`;
  result('Manual: choosing R at 50 km/h, or 1st while rolling back at 15 km/h', c.gear === 0 && b.gear === 0,
    'the gearbox grinds and refuses (or breaks); you must stop first',
    `R: "${blockedR}", stays in N. 1st: "${blocked1}", stays in N`);
}

// 9. Brake hard while turning at 100 km/h
{
  const c = autoCar(4, 100 / 3.6); const yaw0 = c.yaw; const w = {};
  for (let i = 0; i < 24 * 8 && Math.hypot(c.vx, c.vy) > 0.05; i++) run(c, { ...NONE, brake: 1, steer: 1 }, 0.1, w); // hold until stopped
  result('Full brake and full steering at 100 km/h', sane(w) && Math.hypot(c.vx, c.vy) < 0.1 && w.maxSlide < 25,
    'with ABS the wheels never lock; the car turns while it slows, a little wide, and does not spin',
    `stopped, turned ${deg(c.yaw - yaw0).toFixed(0)} deg, largest slide ${w.maxSlide.toFixed(0)} deg, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// 10. Handbrake at high speed
{
  const s = autoCar(5, 150 / 3.6); const ws = run(s, { ...NONE, handbrake: true }, 2);
  const t = autoCar(5, 150 / 3.6); const wt = run(t, { ...NONE, handbrake: true, steer: 0.3 }, 3);
  result('Handbrake at 150 km/h (straight, and with a little steering)', sane(ws) && sane(wt) && ws.maxSlide < 5 && kmh(s) < 140 && wt.maxSlide > 30,
    'straight: it slows on the rear tyres only and stays straight; with any steering the rear swings out and the car spins',
    `straight: ${150} > ${kmh(s).toFixed(0)} km/h in 2 s, slide ${ws.maxSlide.toFixed(0)} deg. Steering: slide ${wt.maxSlide.toFixed(0)} deg (spun)`);
}

// 11. Gas and brake together
{
  const m = autoCar(4, 100 / 3.6); const wm = run(m, { ...NONE, throttle: 1, brake: 1 }, 6);
  const s = autoCar(1, 0); const ws = run(s, { ...NONE, throttle: 1, brake: 1 }, 3);
  result('W and S together (moving, and from a stop)', sane(wm) && Math.abs(kmh(m)) < 0.5 && Math.abs(kmh(s)) < 0.5,
    'modern cars cut the throttle when you brake while moving; from a stop the brakes are stronger than the engine, so the car stays put',
    `from 100 km/h: stopped. From a stop: moved ${Math.abs(s.x).toFixed(2)} m, engine at ${s.rpm.toFixed(0)} rpm`);
}

// 12. Lift off the throttle at speed
{
  const c = autoCar(4, 120 / 3.6); const w = run(c, NONE, 3);
  const n = manualCar(0, 120 / 3.6); run(n, NONE, 3);
  result('Lift off at 120 km/h', sane(w) && kmh(c) < kmh(n) && kmh(c) > 90,
    'slows smoothly from engine braking and air; slower to slow down in neutral',
    `in gear: 120 > ${kmh(c).toFixed(0)} km/h in 3 s; in neutral: 120 > ${kmh(n).toFixed(0)} km/h`);
}

// 13. Let go of every key
{
  const c = autoCar(3, 60 / 3.6); c.steer = 0.1; const w = run(c, NONE, 120);
  const after = { x: c.x, y: c.y }; run(c, NONE, 10);
  const creep = Math.hypot(c.x - after.x, c.y - after.y);
  result('Let go of every key at 60 km/h', sane(w) && c.vx === 0 && creep < 0.01,
    'coasts down and stops; a manual (and this automated gearbox) does not creep',
    `stopped, then moved ${creep.toFixed(3)} m in the next 10 s`);
}

// 14. Switch automatic / manual while moving
{
  const c = autoCar(); const w = {};
  run(c, { ...NONE, throttle: 1 }, 6, w); const gA = c.gear, v0 = kmh(c);
  press(c, { throttle: 1, toggleMode: true }); const gM = c.gear;
  run(c, { ...NONE, throttle: 1 }, 1, w);
  press(c, { throttle: 1, toggleMode: true }); press(c, { throttle: 1, toggleMode: true }); // M cycles: manual > manual+clutch > automatic
  const back = c.mode; run(c, { ...NONE, throttle: 1 }, 6, w);
  result('Switch to manual and back while accelerating', sane(w) && gA === gM && back === 'auto' && kmh(c) > v0,
    'the gear you are in stays; no jolt',
    `in D${gA} at ${v0.toFixed(0)} km/h, manual kept gear ${gM}, back in automatic it went on to D${c.gear} at ${kmh(c).toFixed(0)} km/h, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// 15. Full throttle mid-corner
{
  // with traction control (on as standard) the rear stays in line; with it off the rear steps out
  const go = (assists) => {
    const c = autoCar(2, 50 / 3.6); c.spec = { ...c.spec, stabilityControl: assists };
    run(c, { ...NONE, steer: 0.6, throttle: 0.3 }, 2);
    const w = run(c, { ...NONE, steer: 0.6, throttle: 1 }, 1.5);
    run(c, NONE, 4);
    return { w, spun: w.maxSlide, after: slide(c) };
  };
  if (spec.drive === 'awd') {
    // an all-wheel-drive car with half its push on the front: full throttle mid-corner pushes the nose wide
    // (power understeer) rather than kicking the tail out, with or without the assists
    const goA = (assists) => {
      const c = autoCar(2, 50 / 3.6); c.spec = { ...c.spec, stabilityControl: assists };
      run(c, { ...NONE, steer: 0.6, throttle: 0.3 }, 2);
      const before = Math.hypot(c.vx, c.vy) / Math.max(Math.abs(c.r), 1e-3);
      const w = run(c, { ...NONE, steer: 0.6, throttle: 1 }, 1.5);
      const after = Math.hypot(c.vx, c.vy) / Math.max(Math.abs(c.r), 1e-3);
      return { w, spun: w.maxSlide, before, after };
    };
    const onA = goA(true), offA = goA(false);
    result('Full throttle in the middle of a 50 km/h corner (2nd gear)', sane(onA.w) && sane(offA.w) && onA.spun < 6 && (spec.frontDriveShare < 0.45 ? offA.spun < 45 : offA.spun < 11 && offA.after > offA.before * 1.1),
      spec.frontDriveShare < 0.45 ? 'an all-wheel-drive car that sends most of its push to the rear slides its tail a little on full throttle with the assists off, and not with them on'
        : 'an all-wheel-drive car pushes its nose wide on full throttle mid-corner (power understeer); the tail stays in line',
      `assists off: turn radius ${offA.before.toFixed(0)} m -> ${offA.after.toFixed(0)} m, slide at most ${offA.spun.toFixed(1)} deg. On: slide ${onA.spun.toFixed(1)} deg`);
  } else {
  const on = go(true), off = go(false);
  result('Full throttle in the middle of a 50 km/h corner (2nd gear)', sane(on.w) && sane(off.w) && on.spun < 5 && off.spun > (spec.driveGripFactor && spec.redline > 6900 ? 0 : 3) && (off.spun > on.spun || spec.driveGripFactor && off.spun < 1.5) && off.after < 5,
    'traction control holds the rear in line; with it off a rear-drive car\'s rear steps out (power oversteer), and lifting off it grips again',
    `traction control on: slide ${on.spun.toFixed(1)} deg. Off: slide rose to ${off.spun.toFixed(0)} deg, after lifting off it settled to ${off.after.toFixed(0)} deg`);
  }
}

// 16. Handbrake held at a standstill with throttle
{
  const c = autoCar(1); const w = run(c, { ...NONE, handbrake: true, throttle: 1 }, 3);
  result('Handbrake on at a stop, full throttle', sane(w) && Math.hypot(c.x, c.y) < 0.01,
    'holding the handbrake a driver also presses the clutch: the engine revs, the car stays put',
    `moved ${Math.hypot(c.x, c.y).toFixed(3)} m, engine at ${c.rpm.toFixed(0)} rpm`);
}

// ---------- manual with clutch (Left Shift) ----------
function clutchCar(gear = 1, v = 0) { const c = createCar(spec); press(c, { toggleMode: true }); press(c, { toggleMode: true }); c.gear = gear; c.vx = v; if (v > 0) c.rpm = Math.max(spec.idleRpm, c.rpm); return c; }

// 17. Shifting without pressing the clutch
{
  const c = clutchCar(2, 40 / 3.6); c.rpm = 3500;
  press(c, { shiftUp: true }); const noClutch = c.gear, msg = c.note;
  run(c, { ...NONE, clutch: true }, 0.2); press(c, { clutch: true, shiftUp: true }); const withClutch = c.gear;
  result('Clutch mode: change gear without pressing the clutch', noClutch === 2 && withClutch === 3,
    'the gear lever won\'t go in (it grinds) unless the clutch is down',
    `without clutch: stayed in ${noClutch} ("${msg}"); with clutch: went to ${withClutch}`);
}

// 18. Clean start from a stop: clutch down, 1st, some revs, let the clutch up
{
  const c = clutchCar(0); run(c, { ...NONE, clutch: true }, 0.3); press(c, { clutch: true, shiftUp: true });
  const w = run(c, { ...NONE, clutch: true, throttle: 1 }, 0.5);
  run(c, { ...NONE, throttle: 1 }, 3, w);
  result('Clutch mode: clean start in 1st with revs', sane(w) && !c.stalled && kmh(c) > 20,
    'revs up, clutch comes up, the car pulls away (some wheelspin at full throttle)',
    `${kmh(c).toFixed(0)} km/h after 3 s, ${c.stalled ? 'stalled' : 'no stall'}, rpm ${c.rpm.toFixed(0)}`);
}

// 19. Letting the clutch up in 1st with no throttle, then restarting
{
  const c = clutchCar(0); run(c, { ...NONE, clutch: true }, 0.3); press(c, { clutch: true, shiftUp: true });
  run(c, NONE, 2); const stalled = c.stalled;
  run(c, { ...NONE, clutch: true }, 0.3); const restarted = !c.stalled && c.rpm > spec.stallRpm;
  result('Clutch mode: clutch up in 1st with no throttle, then press the clutch', stalled && restarted,
    'the engine can\'t pull the car on idle with the clutch let up that quickly: it stalls; clutch down and restart',
    `${stalled ? 'stalled' : 'did not stall'}; clutch pressed: ${restarted ? 'restarted at idle' : 'still off'}`);
}

// 20. Pulling away in 3rd with the clutch: on idle, and with full revs
{
  const c = clutchCar(3); c.clutch = 1; run(c, { ...NONE, clutch: true }, 0.2); run(c, NONE, 2);
  const f = clutchCar(3); f.clutch = 1;
  run(f, { ...NONE, clutch: true, throttle: 1 }, 0.5); const w = {}; run(f, { ...NONE, throttle: 1 }, 1.5, w);
  const lowest = w.minRpm;
  run(f, { ...NONE, throttle: 1 }, 1.5);
  const one = clutchCar(1); one.clutch = 1; run(one, { ...NONE, clutch: true, throttle: 1 }, 0.5); run(one, { ...NONE, throttle: 1 }, 3);
  const tall = spec.redline / (spec.gears[2] * spec.finalDrive) * 2 * Math.PI / 60 * spec.wheelRadius * 3.6 > 200;   // (a racer's four long gears: the real one stalls in 3rd too)
  const far3 = f.x, far1 = one.x;   // (how far they got: a very strong car is at 1st gear's limiter by then)
  result('Clutch mode: pull away in 3rd (on idle, and at full revs)', c.stalled && (!f.stalled || tall) && far3 < far1,
    'on idle it stalls at once; at full revs it bogs down hard and pulls away slowly while the clutch slips (hard on a real clutch)',
    `on idle: ${c.stalled ? 'stalled' : 'no stall'}. Full revs: ${f.stalled ? 'stalled' : 'no stall'}, ${kmh(f).toFixed(0)} km/h after 3 s (1st gear: ${kmh(one).toFixed(0)} km/h)`);
}

// 21. Braking to a stop in gear without the clutch
{
  const c = clutchCar(2, 40 / 3.6); c.rpm = 3500; const w = run(c, { ...NONE, brake: 1 }, 4);
  result('Clutch mode: brake to a stop in 2nd without the clutch', sane(w) && c.stalled && c.vx === 0,
    'the engine is dragged below idle as the car stops and stalls',
    `${c.stalled ? 'stalled' : 'did not stall'}, car stopped`);
}

// 22. Coasting with the clutch held in
{
  const c = clutchCar(4, 100 / 3.6); c.rpm = 3800; run(c, { ...NONE, clutch: true }, 4);
  const g = clutchCar(4, 100 / 3.6); g.rpm = Math.min(3800, 100 / 3.6 / spec.wheelRadius * spec.gears[3] * spec.finalDrive * 60 / (2 * Math.PI)); run(g, NONE, 4);      // (at the road's speed: a big engine's own swing would push the car on)
  result('Clutch mode: coast 4 s from 100 km/h, clutch held vs clutch up', !c.stalled && kmh(c) > kmh(g) - 0.3 && Math.abs(c.rpm - spec.idleRpm) < 200 + spec.engineInertia * 200,
    'clutch in = like neutral: no engine braking, engine drops to idle',
    `clutch in: 100 > ${kmh(c).toFixed(0)} km/h, engine ${c.rpm.toFixed(0)} rpm; clutch up: 100 > ${kmh(g).toFixed(0)} km/h`);
}

// 23. A normal drive through the gears with the clutch
{
  const c = clutchCar(0); const w = {};
  run(c, { ...NONE, clutch: true }, 0.3, w); press(c, { clutch: true, shiftUp: true });
  run(c, { ...NONE, clutch: true, throttle: 1 }, 0.4, w);
  const last = Math.min(5, spec.gears.length);
  for (let g = 1; g < last; g++) {
    run(c, { ...NONE, throttle: 1 }, 3.5, w);
    run(c, { ...NONE, clutch: true }, 0.15, w); press(c, { clutch: true, shiftUp: true });
  }
  run(c, { ...NONE, throttle: 1 }, 3, w);
  result(`Clutch mode: drive 1st to ${last}th, clutch at every shift`, sane(w) && !c.stalled && c.gear === last,
    'smooth enough: revs drop at each shift, speed keeps rising',
    `${c.stalled ? 'stalled' : 'no stall'}, gear ${c.gear}, ${kmh(c).toFixed(0)} km/h, hardest jolt ${w.maxJump.toFixed(2)} g`);
}

// ---------- from player complaints about other car games (sources in PHYSICS_NOTES.md) ----------

// 24. One press = one gear, and the gear stays after the key is let go
{
  const c = manualCar(1, 30 / 3.6); c.rpm = 4000;
  press(c, { shiftUp: true }); run(c, NONE, 2); // key held for many steps sends shiftUp only once
  result('One press of Q = one gear, and it stays after letting go', c.gear === 2,
    '(complaints: "needs two shifts to change gear", shifts that drop back to neutral when the key is released)',
    `one press: 1 > ${c.gear}, still ${c.gear} two seconds later`);
}

// 25. Rolling backwards in a forward gear (after a spin) with the throttle on
{
  const c = autoCar(1, -20 / 3.6); const w = run(c, { ...NONE, throttle: 1 }, 4);
  result('Rolling backwards at 20 km/h in D1, throttle held', sane(w) && kmh(c) > 5 && c.gear >= 1,
    'the engine fights the backward roll (clutch slips), the car stops and drives forward; nothing odd with revs (complaint: engine sound and revs going wrong when moving backwards in auto)',
    `went from -20 to ${kmh(c).toFixed(0)} km/h in gear ${c.gear}, highest rpm ${w.maxRpm.toFixed(0)}`);
}

// 26. Automatic gearbox hunting between two gears at a steady part throttle
{
  let worst = 0, at = 0;
  for (let v = 30; v <= 140; v += 10) {
    const c = autoCar(2, v / 3.6); let shifts = 0, g = c.gear, way = 0;
    run(c, () => ({ ...NONE, throttle: 0.4 }), 1);
    g = c.gear;
    run(c, () => { if (c.gear !== g) { const d = Math.sign(c.gear - g); if (way && d !== way) shifts += 2; way = d; g = c.gear; } return { ...NONE, throttle: 0.35 }; }, 10);   // up, up, up as it gathers speed is no hunting; up and down again is
    if (shifts > worst) { worst = shifts; at = v; }
  }
  result('Automatic at a steady part throttle: no shifting up and down', worst < 2,
    'a good automatic picks a gear and stays (complaint: gearboxes "hunting" up and down)',
    `most times it went back on a gear change in 10 s at a steady throttle: ${worst / 2}${worst ? ` (starting at ${at} km/h)` : ''}`);
}

// 27. Donuts: from a stop, full throttle and full steering (automatic, 1st gear)
{
  // stability and traction control switched off first, as a real MX-5 driver does (with them on, it won't do donuts)
  const c = autoCar(1); c.spec = { ...c.spec, stabilityControl: false }; let far = 0; const slides = []; const w = {};
  for (let i = 0; i < 240 * 10; i++) {
    const t = i / 240;
    step(c, { ...NONE, throttle: 1, steer: 1, handbrake: t > 1 && t < 1.3 }, DT); // with a quick handbrake tap
    far = Math.max(far, Math.hypot(c.x, c.y));
    if (t > 4 && Math.hypot(c.vx, c.vy) > 1) slides.push(slide(c));
  }
  slides.sort((a, b) => a - b);
  const mid = slides[Math.floor(slides.length * 0.75)] || 0, turns = c.yaw / (2 * Math.PI);
  // An all-wheel-drive car circles too, but its front wheels pull it round. With open axle diffs (the WRX has no
  // limited-slip diffs) the unloaded inside wheels spin and take the push, so it circles with little slide.
  const awd = spec.drive === 'awd';
  const ok = turns > 2 && far < (awd ? 30 : 20) && (awd || mid > 30) && Number.isFinite(c.x);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  Donuts: full throttle + full steering from a stop (stability control off, handbrake tap to start)
      real car: ${spec.drive === 'awd' ? 'an all-wheel-drive car with open diffs spins its inside wheels and circles, the front wheels pulling (within 30 m), without a big slide' : 'a rear-drive car spins its rear tyres and circles round a spot, sliding sideways'} (stability control off)
      ours:     ${turns.toFixed(1)} turns in 10 s, never more than ${far.toFixed(0)} m from the start, sliding about ${mid.toFixed(0)} deg, engine ${c.rpm.toFixed(0)} rpm`);
}

console.log(fails ? `\n${fails} edge case(s) failed` : '\nAll edge cases passed');
process.exit(fails ? 1 : 0);
