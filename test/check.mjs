// Drives the car in Node, no browser, and compares it with the real car's published figures.
// Run from the game folder:  node test/check.mjs
import { MX5_ND2 as spec } from '../cars/mx5_nd2.js';
import { createCar, step } from '../physics.js';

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
  let t = 0, t100 = null;
  while (t < 150) {
    step(car, { ...idle, throttle: 1 }, DT);
    t += DT;
    if (t100 === null && kmh(car) >= 100) t100 = t;
  }
  report('0-100 km/h', t100, 's', 5.9, 7.2, `(published ${spec.published.zeroTo100s} s)`);
  report('Top speed', kmh(car), 'km/h', 212, 226, `(published ${spec.published.topSpeedKmh} km/h, in gear ${car.gear} at ${car.rpm.toFixed(0)} rpm)`);
}

// 2. Full braking from 100 km/h.
{
  const car = createCar(spec);
  car.vx = 100 / 3.6; car.gear = 4;
  let d = 0;
  while (car.vx > 0.01) { const x0 = car.x; step(car, { ...idle, brake: 1 }, DT); d += Math.abs(car.x - x0); }
  report('Braking 100-0', d, 'm', 33, 42, '(typical modern road car on summer tyres)');
}

// 3. Steady circle at about 50 m radius: most sideways g before the car slides wide.
{
  let best = 0;
  for (let v = 10; v <= 30; v += 0.5) {
    const car = createCar(spec);
    car.vx = v; car.gear = 3;
    const steer = Math.atan(spec.wheelbase / 50) / ((spec.maxSteerDeg * Math.PI / 180) / (1 + v / spec.steerSpeedRef));
    for (let i = 0; i < 240 * 6; i++) { step(car, { ...idle, steer: Math.min(1, steer * 1.3), throttle: 0 }, DT); car.vx = v; }
    const g = Math.abs(car.ay) / 9.81; // sideways acceleration from the tyres
    if (Math.abs(car.vy) < 3) best = Math.max(best, g);
  }
  report('Most cornering grip', best, 'g', 0.8, 1.0, '(road car on summer tyres)');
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
  report('Reverse speed after 3 s of S', -kmh(car), 'km/h', 5, 40, `(gear ${car.gear})`);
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
