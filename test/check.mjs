// Drives the car in Node, no browser, and compares it with the real car's published figures.
// Run from the game folder:  node test/check.mjs
import { spec } from './spec.mjs';
import { createCar, step, steerLock } from '../physics.js';

const DT = 1 / 240;
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, shiftUp: false, shiftDown: false, toggleMode: false };
const kmh = (car) => car.vx * 3.6;
let fails = 0;
function report(name, value, unit, lo, hi, note = '') {
  const ok = value >= lo && value <= hi;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${value.toFixed(2)} ${unit}  (want ${lo} to ${hi}) ${note}`);
}

// 1. Full throttle from a standstill, automatic: 0-100 km/h and top speed.
{
  const car = createCar(spec);
  let t = 0, t100 = null, t160 = null;
  while (t < 150) {
    step(car, { ...idle, throttle: 1 }, DT);
    t += DT;
    if (t100 === null && kmh(car) >= 100) t100 = t;
    if (t160 === null && kmh(car) >= 160.9) t160 = t;
  }
  // within about 10% of the car's published 0-100, and 3% of its published top speed (when one is published;
  // otherwise a sane road-car range)
  const p100 = spec.published.zeroTo100s, p160 = spec.published.zeroTo160s, pTop = spec.published.topSpeedKmh;   // (some old cars only have a 0-100 mph)
  if (p100) report('0-100 km/h', t100, 's', +(p100 * 0.9).toFixed(2), +(p100 * 1.1).toFixed(2), `(published ${p100} s)`);
  else report('0-100 mph', t160, 's', +(p160 * 0.9).toFixed(2), +(p160 * 1.1).toFixed(2), `(published ${p160} s; 0-100 km/h ${t100.toFixed(2)} s)`);
  if (pTop) report('Top speed', kmh(car), 'km/h', Math.round(pTop * 0.97), Math.round(pTop * 1.03), `(published ${pTop} km/h, in gear ${car.gear} at ${car.rpm.toFixed(0)} rpm)`);
  else report('Top speed', kmh(car), 'km/h', 190, 320, `(none published; in gear ${car.gear} at ${car.rpm.toFixed(0)} rpm)`);
}

// 2. Full braking from 100 km/h.
{
  const car = createCar(spec);
  car.vx = 100 / 3.6; car.gear = 4;
  let d = 0;
  while (car.vx > 0.01) { const x0 = car.x; step(car, { ...idle, brake: 1 }, DT); d += Math.abs(car.x - x0); }
  const pb = spec.published.brake100m;   // a measured figure for this car, if there is one: within 5% of it
  if (pb) report('Braking 100-0', d, 'm', +(pb * 0.95).toFixed(1), +(pb * 1.05).toFixed(1), `(measured on the real car: ${pb} m)`);
  else { const g = 100 / 3.6 / 9.81 * (100 / 3.6) / 2 / spec.gripStatic; report('Braking 100-0', d, 'm', +(g * 0.8).toFixed(1), +(g * 1.05).toFixed(1), `(none measured: what ${spec.gripStatic} g of tyre allows)`); }
}

// 3. Steady circle at about 50 m radius: most sideways g before the car slides wide.
{
  let best = 0;
  for (let v = 10; v <= 30; v += 0.5) {
    const car = createCar(spec);
    car.vx = v; car.gear = 3;
    const steer = Math.atan(spec.wheelbase / 50) / steerLock(spec, v);
    for (let i = 0; i < 240 * 6; i++) { step(car, { ...idle, steer: Math.min(1, steer * 1.3), throttle: 0 }, DT); car.vx = v; }
    const g = Math.abs(car.ay) / 9.81; // sideways acceleration from the tyres
    if (Math.abs(car.vy) < 3) best = Math.max(best, g);
  }
  const sk = spec.published.skidpadG;   // measured skidpad figures for this car, if any: within 0.03 g of them
  if (sk) report('Most cornering grip', best, 'g', +(sk[0] - 0.03).toFixed(2), +(sk[1] + 0.03).toFixed(2), `(measured on the real car: ${sk.join(' and ')} g)`);
  else report('Most cornering grip', best, 'g', 0.8, 1.15, '(none measured: from old road tyres to a track car\'s)');
}

// 4. Handbrake turn at 60 km/h: the rear should slide out.
{
  const car = createCar(spec);
  car.vx = 60 / 3.6; car.gear = 2;
  let maxSlide = 0;
  for (let i = 0; i < 240 * 1.5; i++) {
    step(car, { ...idle, steer: 1, handbrake: i < 240 * 0.8 }, DT);
    maxSlide = Math.max(maxSlide, Math.abs(Math.atan2(car.vy, Math.abs(car.vx) + 1e-6)) * 180 / Math.PI);
  }
  report('Handbrake slide angle', maxSlide, 'deg', 15, 120);
  globalThis.handbrakeSlide = maxSlide;
}

// 5. Without the handbrake, the same turn should NOT slide much.
{
  const car = createCar(spec);
  car.vx = 60 / 3.6; car.gear = 2;
  let maxSlide = 0;
  for (let i = 0; i < 240 * 1.5; i++) {
    step(car, { ...idle, steer: 1 }, DT);
    maxSlide = Math.max(maxSlide, Math.abs(Math.atan2(car.vy, Math.abs(car.vx) + 1e-6)) * 180 / Math.PI);
  }
  // Full lock at 60 km/h with no throttle is past the grip limit, so some slide is real;
  // the point is that the handbrake makes it far bigger.
  report('No-handbrake slide angle', maxSlide, 'deg', 0, globalThis.handbrakeSlide / 3, '(must be under a third of the handbrake slide)');
}

// 6. Reverse in automatic: hold S from a standstill.
{
  const car = createCar(spec);
  for (let i = 0; i < 240 * 3; i++) step(car, { ...idle, brake: 1 }, DT);
  // (it backs up, and never faster than the engine's redline in reverse allows; a torquey car reaches that in 3 s)
  const revTop = spec.redline / (spec.reverse * spec.finalDrive) * 2 * Math.PI / 60 * spec.wheelRadius * 3.6;
  report('Reverse speed after 3 s of S', -kmh(car), 'km/h', 5, Math.round(revTop + 1), `(gear ${car.gear}; reverse tops out at ${revTop.toFixed(0)} km/h on the limiter)`);
}

// 7. Manual: start in 1st, shift up to 3rd with Q, stay there and hit the limiter.
{
  const car = createCar(spec);
  step(car, { ...idle, toggleMode: true }, DT);
  for (let i = 0; i < 240 * 2; i++) step(car, { ...idle, throttle: 1 }, DT);
  const in1 = car.gear;
  step(car, { ...idle, shiftUp: true }, DT);
  step(car, { ...idle, shiftUp: true }, DT);
  for (let i = 0; i < 240 * 20; i++) step(car, { ...idle, throttle: 1 }, DT);
  report('Manual stays in 1st, then 3rd', in1 * 10 + car.gear, '', 13, 13, `(1st then gear ${car.gear}, ${car.rpm.toFixed(0)} rpm, ${kmh(car).toFixed(0)} km/h on the limiter)`);
}

console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);
