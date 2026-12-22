// What moves and glows in the car (carlive.js): the wheel, the lever's gate, the pedals, the needles, the lamps. Plain maths.
//   node test/carlive.mjs        (part of node test/all.mjs)
import { PARTS, MIRRORS, SHIFT_LOOK, createCabin, stepCabin, gateOf, leverPath, needleAngle } from '../carlive.js';
import { SABRE_WRS } from '../cars/sabre_wrs.js';
let fails = 0; const check = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ': ' + d : ''}`); };
const DEG = Math.PI / 180, base = () => ({ gear: 1, rpm: 800, vx: 0, mode: 'auto', clutch: 0, stalled: false, dscOff: false });
const run = (c, car, input, s, t, dt = 1 / 60, each) => { for (let k = 0; k < Math.round(t / dt); k++) { stepCabin(c, car, SABRE_WRS, input, s, dt); if (each) each(c, k * dt); } return c; };
{ // the steering wheel follows the road wheels, no faster than a hand, and does not swing past
  const c = createCabin(), car = base(), lock = 29 * DEG; let top = 0, over = 0, prev = 0; run(c, car, {}, { steer: lock }, 2, 1 / 60, (q) => { top = Math.max(top, Math.abs(q.wheel - prev) * 60); over = Math.max(over, q.wheel); prev = q.wheel; });
  check('the steering wheel ends where the road wheels ask, never faster than a hand', Math.abs(c.wheel - lock * PARTS.ratio) < 0.01 && top <= PARTS.fastest + 0.01 && over < lock * PARTS.ratio * 1.02, `${(c.wheel / DEG).toFixed(0)} degrees at full lock, at most ${top.toFixed(1)} rad/s`);
  const a = createCabin(), b = createCabin(); run(a, base(), {}, { steer: 0.3 }, 0.3, 1 / 30); run(b, base(), {}, { steer: 0.3 }, 0.3, 1 / 144); check('the same at 30 and at 144 frames a second', Math.abs(a.wheel - b.wheel) < 0.12, `${a.wheel.toFixed(2)} and ${b.wheel.toFixed(2)} rad`);
}
{ // the gate
  const g = [1, 2, 3, 4, 5, 6, -1, 0].map((k) => gateOf(k)), uniq = new Set(g.map((q) => q.lane + ',' + q.fore)); check('every gear has its own place in the gate', uniq.size === 8 && gateOf(0).fore === 0);
  let ok = true, worst = 0; const gears = [-1, 0, 1, 2, 3, 4, 5, 6];
  for (const a of gears) for (const b of gears) { if (a === b) continue; let p = leverPath(a, b, 0); const A = gateOf(a), B = gateOf(b), e = leverPath(a, b, 1); if (Math.abs(p.fore - A.fore) + Math.abs(p.lane - A.lane) + Math.abs(e.fore - B.fore) + Math.abs(e.lane - B.lane) > 1e-6) ok = false;
    for (let t = 0; t <= 1; t += 0.01) { const q = leverPath(a, b, t); if (Math.abs(q.lane - Math.round(q.lane)) > 0.25 && Math.abs(q.fore) > 0.75) ok = false; worst = Math.max(worst, Math.abs(q.fore - p.fore)); p = q; } }
  check('from any gear to any other the lever starts and ends in the right place and never cuts through the gate', ok && worst < 0.25, `the biggest jump is ${worst.toFixed(2)} of its travel in a hundredth of the change`);
}
{ // a change: clutch down, lever over, clutch up
  const c = createCabin(), car = { ...base(), vx: 15, rpm: 4000 }; run(c, car, { throttle: 1 }, {}, 2); let clutch = 0; const t0 = c.throttle; car.gear = 2; let lift = 1; run(c, car, { throttle: 1 }, {}, 1, 1 / 60, (q) => { clutch = Math.max(clutch, q.clutch); lift = Math.min(lift, q.throttle); });
  check('a gear change: the clutch goes down, the throttle lifts, the lever arrives, both feet go back', clutch > 0.9 && lift < 0.2 && t0 > 0.95 && c.fore === -1 && c.lane === -1 && c.clutch < 0.05 && c.throttle > 0.95, `clutch ${clutch.toFixed(2)}, ${SHIFT_LOOK} s`);
  run(c, car, { throttle: 1 }, {}, 0.1); car.gear = 3; run(c, car, {}, {}, 0.15); car.gear = 4; run(c, car, {}, {}, 1); check('two quick changes end in the right gear', c.lane === gateOf(4).lane && c.fore === gateOf(4).fore);
}
{ // the meters
  check('the needles: nothing at the lower left, the top at the lower right, clockwise', Math.abs(needleAngle(0, 8000) - 135 * DEG) < 1e-9 && Math.abs(needleAngle(8000, 8000) + 135 * DEG) < 1e-9 && needleAngle(4000, 8000) === 0 && needleAngle(9e9, 8000) === needleAngle(8000, 8000));
  const c = createCabin(), car = { ...base(), vx: 100 / 3.6, rpm: 3000 }; run(c, car, { throttle: 1 }, {}, 5); check('at 100 km/h and 3000 rpm the needles say so', Math.abs(c.speed - 100) < 0.5 && Math.abs(c.rpm - 3000) < 5, `${c.speed.toFixed(1)} km/h, ${c.rpm.toFixed(0)} rpm`);
  const f0 = c.fuel; run(c, car, { throttle: 1 }, {}, 60, 1 / 20); check('driving burns fuel, slowly', c.fuel < f0 && f0 - c.fuel < 1.5, `${(f0 - c.fuel).toFixed(2)} litres in a hard minute`);
  c.fuel = 7; run(c, car, {}, {}, 0.1); check('the fuel lamp comes on with the reserve', c.warn.fuel); c.fuel = 1; run(c, car, { throttle: 1 }, {}, 0.5); check('an empty tank is filled again (the car itself never runs dry)', c.fuel > 60);
}
{ // the lamps
  const c = createCabin(), car = base(); run(c, car, {}, {}, 2.5); check('nothing pressed: no brake, reverse or turn light, no warning lamp', c.lamps.brake < 0.01 && c.lamps.reverse < 0.01 && c.lamps.left < 0.01 && !Object.values(c.warn).some(Boolean));
  run(c, car, { brake: 1 }, {}, 0.1); check('the brake lights are on a tenth of a second after the pedal', c.lamps.brake > 0.95); run(c, car, {}, {}, 0.3); check('and off when it is let go', c.lamps.brake < 0.05);
  car.gear = -1; run(c, car, {}, {}, 0.3); check('the reverse lights in reverse', c.lamps.reverse > 0.95); car.gear = 1;
  run(c, car, { handbrake: true }, {}, 0.3); check('the handbrake: its lever up, its red lamp on', c.hand > 0.95 && c.warn.handbrake); car.dscOff = true; run(c, car, {}, {}, 0.2); check('stability control off: its lamp on', c.warn.dsc);
  let on = 0, off = 0; run(c, car, {}, { crashed: true }, 3, 1 / 60, (q) => { if (q.lamps.left > 0.9 && q.lamps.right > 0.9) on++; if (q.lamps.left < 0.1) off++; }); check('after a crash all four corners blink', on > 40 && off > 40, `${on} frames on, ${off} off in 3 s`); run(c, car, {}, {}, 8); check('and stop again', c.lamps.left < 0.01);
}
check('every mirror looks back, and a little down', Object.values(MIRRORS).every((m) => m.look[0] < -0.9 && m.look[1] < 0 && m.look[1] > -0.1));
{ const c = createCabin(); run(c, { ...base(), rpm: NaN, vx: 5 }, {}, { steer: 0.1 }, 0.1); check('the wheel, lever and pedals stay finite when the engine speed is not a number', [c.wheel, c.lane, c.fore, c.clutch, c.brake, c.throttle].every(Number.isFinite)); }
process.exit(fails ? 1 : 0);
