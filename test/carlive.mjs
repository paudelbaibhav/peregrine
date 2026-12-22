// What moves and glows in the car (carlive.js): the wheel, the lever's gate, the pedals, the needles, the lamps. Plain maths.
//   node test/carlive.mjs        (part of node test/all.mjs)
import { PARTS, MIRRORS, SHIFT_LOOK, createCabin, stepCabin, gateOf, leverPath, needleAngle, press, SWITCHES, HELD, SAYS, LAMPS, lampLight } from '../carlive.js';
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
  check('the needles: nothing at nine o\'clock, the top at five, clockwise, 3000 rpm straight up', Math.abs(needleAngle(0, 8000) - 90 * DEG) < 1e-9 && Math.abs(needleAngle(8000, 8000) + 150 * DEG) < 1e-9 && Math.abs(needleAngle(3000, 8000)) < 1e-9 && needleAngle(9e9, 8000) === needleAngle(8000, 8000));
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
{ // the switches: one function each
  const d = createCabin(), car = base(), tick = (t, s = {}) => run(d, car, {}, s, t), share = (k, t = 4, s) => { let n = 0, a = 0; run(d, car, {}, s || {}, t, 1 / 60, (q) => { n++; if (q.lamps[k] > 0.5) a++; }); return a / n; }; tick(2.5);
  press(d, 'left'); const l = share('left'), r = share('right'); check('turn signal left: the left lamps blink, half the time, the right ones stay dark, its lamp on the dash', d.signal === -1 && l > 0.35 && l < 0.65 && r === 0, l.toFixed(2));
  press(d, 'right'); check('right takes over from left', d.signal === 1 && share('right') > 0.35 && share('left') === 0); press(d, 'right'); tick(0.5); check('pressed again it stops', d.signal === 0 && d.lamps.right < 0.01);
  press(d, 'left'); tick(1, { steer: 0.2 }); const still = d.signal; tick(1, { steer: 0 }); check('it cancels itself when the wheel comes back from the turn, and not before', still === -1 && d.signal === 0); press(d, 'left'); tick(1, { steer: -0.2 }); tick(1, { steer: 0 }); check('a turn the other way leaves it on', d.signal === -1); press(d, 'left');
  press(d, 'hazard'); check('hazards: both sides together', d.hazard && share('left') > 0.35 && share('right') > 0.35 && d.warn.left === d.warn.right); press(d, 'hazard'); tick(0.5);
  check('lights on automatic: off by day, on at night', d.lights === 3 && d.lamps.head === 0 && (tick(1, { night: true }), d.lamps.head > 0.95 && d.warn.low)); tick(4); check('and off again after it', d.lamps.head < 0.01);
  tick(1, { shade: 0.9 }); const soon = d.lamps.head; tick(3, { shade: 0.9 }); check('in deep shade they come on, after two seconds', soon < 0.05 && d.lamps.head > 0.95); tick(4);
  const seen = []; for (let i = 0; i < 4; i++) { press(d, 'lights'); tick(0.8); seen.push([d.lights, d.lamps.head > 0.9, d.lamps.tail > 0.9, d.lamps.drl > 0.9].join()); } check('the ring: low beam, side lights, off, automatic', seen.join(' ') === '2,true,true,true 1,false,true,true 0,false,false,false 3,false,false,true', seen.join(' '));
  press(d, 'beam'); tick(0.3); check('high beam, and its blue lamp', d.lamps.high > 0.95 && d.warn.beam); press(d, 'beam'); press(d, 'fog'); tick(0.5); check('fog lamps', d.lamps.fog > 0.95 && d.warn.fog); press(d, 'fog'); press(d, 'dome'); tick(1); check('the cabin light', d.lamps.dome > 0.95); press(d, 'dome'); tick(2);
  press(d, 'horn'); tick(0.1); const loud = d.horn && d.pressed.horn === 1; press(d, 'horn', false); tick(0.4); check('the horn sounds as long as it is held, its pad pressed in', loud && !d.horn && d.pressed.horn === 0);
  const sweeps = (n, t) => { while (d.wiper !== n) press(d, 'wiper'); let c = 0, up = false; run(d, car, {}, {}, t, 1 / 60, (q) => { if (q.wipe > 0.98 && !up) { up = true; c++; } if (q.wipe < 0.5) up = false; }); return c; }; const s3 = sweeps(3, 20), s2 = sweeps(2, 20), s1 = sweeps(1, 20);
  check('wipers: now and then, slow, fast', s1 >= 3 && s1 < s2 && s2 >= 13 && s2 < s3 && s3 >= 20, `${s1}, ${s2} and ${s3} sweeps in 20 s`); while (d.wiper) press(d, 'wiper'); tick(1.5); check('switched off, the blades lie down again', d.wipe === 0);
  press(d, 'washer'); tick(0.5); press(d, 'washer', false); let c = 0, up = false; run(d, car, {}, {}, 8, 1 / 60, (q) => { if (q.wipe > 0.98 && !up) { up = true; c++; } if (q.wipe < 0.5) up = false; }); check('the washer brings three sweeps', c === 3 && d.wipe === 0, String(c));
  press(d, 'window'); tick(1); const half = d.wound, runs = d.window; tick(4); check('the windows go down with their motor, and up again', half > 0.2 && half < 0.4 && runs === 1 && d.wound === 1 && d.window === 0 && (press(d, 'window'), tick(5), d.wound === 0));
  const odd = createCabin(); let all = true; for (const k in SWITCHES) { all = all && press(odd, k) === true && (press(odd, k, false) === true) === HELD.includes(k); if (SAYS[k]) all = all && typeof SAYS[k](odd) === 'string' && SAYS[k](odd).length > 3; } check('every switch answers to its name, an unknown one does nothing', all && press(odd, 'eject') === false);
}
{ // the light they throw
  const off = lampLight({ brake: 0, reverse: 0, tail: 0, left: 0, right: 0, head: 0, high: 0, fog: 0, dome: 0 }), on = lampLight({ brake: 1, reverse: 1, tail: 1, left: 1, right: 0, head: 1, high: 1, fog: 1, dome: 1 });
  check('all off: no light at all (the shader skips it)', off.red + off.white + off.dome + off.turn[0] + off.turn[1] + off.head[0] + off.head[1] + off.head[2] === 0); check('high beam is stronger than low, brake lamps than tail lamps, one side blinks alone', on.head[1] > on.head[0] && LAMPS.rear.brake > 4 * LAMPS.rear.tail && on.turn[0] > 0 && on.turn[1] === 0);
}
check('every mirror looks back, and a little down', Object.values(MIRRORS).every((m) => m.look[0] < -0.9 && m.look[1] < 0 && m.look[1] > -0.1));
{ const c = createCabin(); run(c, { ...base(), rpm: NaN, vx: 5 }, {}, { steer: 0.1 }, 0.1); check('the wheel, lever and pedals stay finite when the engine speed is not a number', [c.wheel, c.lane, c.fore, c.clutch, c.brake, c.throttle].every(Number.isFinite)); }
process.exit(fails ? 1 : 0);
