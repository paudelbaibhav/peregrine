// All-wheel-drive cases: how the push is shared between the axles. Run from the game folder:
//   CAR=cars/sabre_wrs.js node test/awd.mjs     (a rear-drive car has none of these, and the file passes by saying so)
import { spec } from './spec.mjs';
import { createCar, step, FLAT } from '../physics.js';

const DT = 1 / 240;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false };
const kmh = (c) => Math.hypot(c.vx, c.vy) * 3.6;
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${real}\n      ours:     ${ours}`);
}
function run(c, input, seconds, each) {
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) { step(c, typeof input === 'function' ? input(i * DT) : input, DT); if (each) each(c, i * DT); }
}

if (spec.drive !== 'awd') {
  console.log('(rear-drive car: no all-wheel-drive cases)');
  process.exit(0);
}

// 1. The centre diff's split: straight line, full throttle, plenty of grip
{
  const c = createCar(spec); c.gear = 3; c.vx = 70 / 3.6; let f = 0, all = 0;
  run(c, { ...NONE, throttle: 1 }, 1, (c, t) => { if (t > 0.5) { f += c.driveFront; all += c.driveFront + c.driveRear; } });
  const share = f / all;
  result('All-wheel drive: the push is shared front to rear by the centre diff', Math.abs(share - spec.frontDriveShare) < 0.02,
    `the centre diff sends ${Math.round(spec.frontDriveShare * 100)}% of the push to the front axle while both axles grip`,
    `${(share * 100).toFixed(0)}% to the front in a straight line in 3rd`);
}

// 2. The viscous centre passes push to the axle that can use it: full throttle in 1st as the front wheels go
//    light over a crest (front load halved for a moment), so more of the push goes to the rear
{
  // (a car that sends less to the front, or is strong enough to spin all four in 1st: a higher gear and a nose that is all but in the air)
  const rearward = spec.frontDriveShare < 0.45, light = rearward ? 0.03 : 0.5, strong = Math.max(...spec.torqueCurve.map((q) => q[1])) / spec.mass > 0.6, from = strong ? [5, 180] : rearward ? [3, 80] : [1, 20];
  const c = createCar(spec); c.gear = from[0]; c.vx = from[1] / 3.6; let f = 0, all = 0;
  run(c, { ...NONE, throttle: 1 }, 0.5);
  for (let i = 0; i < 0.3 / DT; i++) {
    step(c, { ...NONE, throttle: 1 }, DT, { ...FLAT, loadF: light });
    f += Math.abs(c.driveFront); all += Math.abs(c.driveFront) + Math.abs(c.driveRear);
  }
  const share = f / all;
  result('All-wheel drive: the viscous centre passes push to the axle that grips', share < spec.frontDriveShare - 0.05,
    'a viscous coupling stiffens as one axle starts to spin and passes push to the other axle',
    `front wheels light over a crest, full throttle in gear ${from[0]}: ${(share * 100).toFixed(0)}% to the front (${Math.round(spec.frontDriveShare * 100)}% when both grip)`);
}

// 3. Launch: four driven wheels share the push, so a full-throttle start barely spins them (stability control on)
{
  const c = createCar(spec); c.gear = 1; let spin = 0, t60 = null;
  run(c, { ...NONE, throttle: 1 }, 4, (c, t) => { if (c.wheelSpin || c.frontSpin) spin += DT; if (t60 === null && kmh(c) >= 60) t60 = t; });
  result('All-wheel drive: full-throttle launch with little wheelspin', spin < 0.5 && t60 !== null,
    'an all-wheel-drive car puts its power down from a stop; a rear-drive car of this power would spin its rear tyres',
    `wheels spun for ${spin.toFixed(2)} s, 60 km/h in ${t60?.toFixed(2)} s`);
}

// 4. Open front and rear diffs, stability control off: full throttle in a tight 2nd-gear bend spins the
//    unloaded inside wheel and that push is lost. With stability control on it brakes the spinning wheel
//    (brake-based torque vectoring), so no wheel spins (it also holds back the engine)
if (spec.axleDiffs === 'open') {
  const go = (off) => {
    const c = createCar(spec); c.gear = 2; c.vx = 35 / 3.6; c.dscOff = off; let inner = 0;
    run(c, { ...NONE, steer: 0.7, throttle: 0.3 }, 2);
    const v0 = kmh(c);
    run(c, { ...NONE, steer: 0.7, throttle: 1 }, 1.5, (c) => { if (c.innerSpin) inner += DT; });
    return { inner, gain: kmh(c) - v0 };
  };
  const off = go(true), on = go(false);
  result('Open axle diffs: the inside wheel spins in a tight bend with stability control off', off.inner > 0.3 && on.inner === 0,
    'an open diff gives both wheels the same push, so the lighter inside wheel spins and the push is lost; stability control brakes it (torque vectoring)',
    `off: inside wheel spun ${off.inner.toFixed(1)} s, gained ${off.gain.toFixed(1)} km/h in 1.5 s. On: spun ${on.inner.toFixed(1)} s, gained ${on.gain.toFixed(1)} km/h`);
}

// 5. Throttle on or off changes the car's line far less than on a rear-drive car: lifting mid-corner
//    tightens the line a little (weight moves forward), but the tail stays in line
{
  const c = createCar(spec); c.gear = 3; c.vx = 70 / 3.6; let most = 0;
  run(c, { ...NONE, steer: 0.35, throttle: 0.5 }, 3);
  run(c, { ...NONE, steer: 0.35 }, 1.5, (c) => { most = Math.max(most, Math.abs(Math.atan2(c.vy, c.vx)) * 180 / Math.PI); });
  result('All-wheel drive: lifting off mid-corner tucks the nose in without the tail swinging out', most < 8,
    'lift-off tightens the line on any car; on a nose-heavy all-wheel-drive car it stays mild',
    `largest slide after lifting at 70 km/h: ${most.toFixed(1)} deg`);
}

console.log(fails ? `\n${fails} all-wheel-drive case(s) failed` : '\nAll all-wheel-drive cases passed');
process.exit(fails ? 1 : 0);
