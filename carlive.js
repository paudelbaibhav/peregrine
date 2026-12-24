// What is alive in the car (tools/car_sabre2/README.md has the car's own map): the steering wheel, the gear lever going
// through its gate, the pedals, the handbrake, the needles, the two screens, the warning lamps, the brake, reverse, tail and
// turn signals, horn, wipers, windows and every other switch, and the three mirrors. Everything is read from the physics' own numbers; nothing here changes how the car
// drives. Where each thing turns, what the dials are drawn to, where the lamps and mirrors are: each car's own, in its file (LOOK.cabin, LOOK.mirrors, LOOK.lamps).
//
// First half: plain maths, tested in Node (test/carlive.mjs). Second half: the drawing.

import { CAR, onCar } from './car.js';
// the car's own numbers over the general ones, group by group
let own; const over = (a, b = {}) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? over(a[k] || {}, b[k]) : b[k]; return o; };

export let PARTS; onCar(() => { own = CAR.look || {}; PARTS = over({
  // the model's frame: x forward, y up, z to the right (metres). The turning points come with the model's own nodes.
  // The car's: wheelAxis, dialAxis (out of the steering wheel and out of the meters, towards the driver), dials and small (as drawn on its faces), wipers, window, tank
  ratio: 9, fastest: 10,                 // turns of the wheel you see to one of the road wheels, and its top speed (rad/s). The real
                                         // car is 13.5:1; with keys two hands could not follow that (the driver's notes)
  lever: { travel: 11.0, across: 8.2 },  // degrees from neutral to a gear, and between two lanes of the gate
  pedals: { Clutch: 15, Brake: 9, Throttle: 14 },            // degrees, fully pressed
  handbrake: 20,
  reserve: 8,                            // litres left when the fuel lamp comes on
  paddles: false,                        // true: gears are changed by paddles behind the wheel, so the hands stay on it, and there is no clutch pedal or lever
  stalks: { signal: 7, wiper: 5, beam: 5, washer: 6 },       // degrees the stalks move
  window: { time: 3.4 },                 // s for the whole way (drop, m: the car's)
}, own.cabin); });

// ---------------------------------------------------------------- the gear lever: 1 3 5 in front, 2 4 6 R behind, neutral between
// lane: -1 (1-2), 0 (3-4), 1 (5-6), 2 (R); fore: 1 front, -1 back, 0 neutral
export function gateOf(gear) {
  if (!gear) return { lane: 0, fore: 0 };
  if (gear < 0) return { lane: 2, fore: -1 };
  return { lane: Math.ceil(gear / 2) - 2, fore: gear % 2 ? 1 : -1 };
}
// the way a hand takes it: out of the old gear to neutral, across, into the new one. t 0..1
export function leverPath(from, to, t) {
  const a = gateOf(from), b = gateOf(to), e = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const across = Math.abs(b.lane - a.lane), out = a.fore === 0 ? 0 : 0.36, inn = b.fore === 0 ? 1 : across ? 0.62 : 0.42;
  const fore = t < 0.5 ? a.fore * (1 - e(t / Math.max(out, 1e-6))) : b.fore * e((t - inn) / (1 - inn || 1));
  const both = !across && a.fore === -b.fore && a.fore ? a.fore + (b.fore - a.fore) * e(t) : fore;       // 1 to 2 is one straight pull
  return { lane: a.lane + (b.lane - a.lane) * e((t - out) / Math.max(inn - out, 0.05)), fore: both };
}

const DEG = Math.PI / 180;
const ease = (now, want, rate, dt) => now + (want - now) * (1 - Math.exp(-rate * dt));

export function createCabin() {
  return { wheel: 0, wheelV: 0, gear: 0, from: 0, shift: 1, lane: 0, fore: 0, clutch: 0, brake: 0, throttle: 0, hand: 0, rpm: 0, speed: 0,
    fuel: PARTS.tank * 0.72, engine: 22, outside: 21, odo: 12480.3, trip: 0, start: 1.6, t: 0, blink: false, blinkT: 0, crash: 0,
    // the switches, as the player leaves them (press below); sound/controls.js reads them by these names
    signal: 0, hazard: false, horn: false, lights: 3, beam: 0, fog: false, wiper: 0, washer: false, dome: false, down: false,
    // and what follows from them: the blades (0 lying, 1 at the end of their sweep), the windows (0 up, 1 down) and their motor, the glass's wetness
    wipe: 0, wipeT: 0, rest: 0, extra: 0, wound: 0, window: 0, wet: 0, turned: 0, dark: false, darkT: 0, pressed: { hazard: 0, dome: 0, window: 0, horn: 0 },
    lamps: { brake: 0, reverse: 0, tail: 0.5, drl: 1, left: 0, right: 0, head: 0, high: 0, fog: 0, dome: 0, sign: 0 }, warn: {} };
}

// ---------------------------------------------------------------- the switches: one function each, so a key, a controller's button or a
// finger on a screen can do them. down: false when a held one (horn, washer) is let go
export const SWITCHES = {
  left(c) { c.signal = c.signal === -1 ? 0 : -1; c.turned = 0; }, right(c) { c.signal = c.signal === 1 ? 0 : 1; c.turned = 0; },
  hazard(c) { c.hazard = !c.hazard; }, horn(c, down) { c.horn = down; }, washer(c, down) { c.washer = down; if (down) c.extra = 3; },
  lights(c) { c.lights = [3, 0, 1, 2][c.lights]; },          // the ring on the stalk: auto, low, side, off, and round again
  beam(c) { c.beam = c.beam ? 0 : 1; }, fog(c) { c.fog = !c.fog; }, wiper(c) { c.wiper = (c.wiper + 1) % 4; }, dome(c) { c.dome = !c.dome; }, window(c) { c.down = !c.down; },
};
export const HELD = ['horn', 'washer'];
export function press(c, name, down = true) {
  const f = SWITCHES[name]; if (!f || (!down && !HELD.includes(name))) return false;
  f(c, down); if (down && name in c.pressed) c.pressed[name] = 1; return true;
}
export const SAYS = {      // one short line for the switches you cannot see from outside
  lights: (c) => ['Lights off', 'Side lights', 'Low beam', 'Lights: automatic'][c.lights], beam: (c) => (c.beam ? 'High beam' : 'High beam off'), fog: (c) => (c.fog ? 'Fog lamps' : 'Fog lamps off'),
  wiper: (c) => ['Wipers off', 'Wipers: now and then', 'Wipers: slow', 'Wipers: fast'][c.wiper], dome: (c) => (c.dome ? 'Cabin light' : 'Cabin light off'), window: (c) => (c.down ? 'Windows down' : 'Windows up'),
};
export const SHIFT_LOOK = 0.42;          // the lever's (and the hand's) time for one change; the gearbox itself takes 0.25 s

// car: the physics' state; spec: its numbers; input: the keys; s: { steer (drawn road wheel angle, rad), crashed, night }
export function stepCabin(c, car, spec, input, s, dt) {
  dt = Math.min(dt, 0.1); c.t += dt;
  // the steering wheel: 29 degrees at the road wheels are 261 at the rim. The keys reach that in 0.22 s, no hand does, so the
  // drawn wheel follows on a spring of its own, never faster than a hand
  const want = (s.steer || 0) * PARTS.ratio, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { const w = 15; c.wheelV += (w * w * (want - c.wheel) - 2 * w * c.wheelV) * h; c.wheelV = Math.max(-PARTS.fastest, Math.min(PARTS.fastest, c.wheelV)); c.wheel += c.wheelV * h; }
  // the lever
  if (car.gear !== c.gear) { c.from = c.shift >= 1 ? c.gear : c.from; c.gear = car.gear; c.shift = 0; }
  c.shift = Math.min(1, c.shift + dt / SHIFT_LOOK);
  const g = c.shift < 1 ? leverPath(c.from, c.gear, c.shift) : gateOf(c.gear); c.lane = g.lane; c.fore = g.fore;
  // the feet: the clutch goes down for a change (or by the player's own pedal), and when standing in gear
  const v = Math.abs(car.vx || 0), shifting = c.shift < 0.85 && c.t > 1, standing = car.mode !== 'clutch' && v < 1.2 && !input.throttle && car.gear !== 0;
  c.clutch = ease(c.clutch, PARTS.paddles && car.mode !== 'clutch' ? 0 : car.mode === 'clutch' ? car.clutch || 0 : shifting || standing ? 1 : 0, shifting ? 26 : 9, dt);
  c.brake = ease(c.brake, input.brake || 0, 16, dt); c.throttle = ease(c.throttle, shifting && !PARTS.paddles ? 0 : input.throttle || 0, 14, dt); c.hand = ease(c.hand, input.handbrake ? 1 : 0, 18, dt);
  // the needles: at the start both sweep to the end and back, as the real ones do
  c.start = Math.max(0, c.start - dt); const sw = c.start > 0 ? Math.sin(Math.PI * Math.min(1, (1.6 - c.start) / 1.6)) : -1;
  c.rpm = ease(c.rpm, sw >= 0 ? sw * PARTS.dials.rpm : car.stalled ? 0 : Math.min(PARTS.dials.rpm, car.rpm || 0), 22, dt);
  c.speed = ease(c.speed, sw >= 0 ? sw * PARTS.dials.speed : Math.min(PARTS.dials.speed, v * 3.6), 14, dt);
  // fuel and heat: only to look at. A litre holds 34.2 MJ and the engine turns about 30 % of it into work; an empty tank is filled again
  const kw = (input.throttle ? 0.85 : 0.03) * Math.min(1, (car.rpm || 0) / (spec.redline || 6100)) * 200;
  c.fuel -= car.stalled ? 0 : (kw / (34200 * 0.3) + 0.8 / 3600) * dt; if (c.fuel < 1) c.fuel = PARTS.tank;
  c.engine = ease(c.engine, car.stalled ? 60 : 88 + 8 * Math.min(1, kw / 170), 0.02, dt); c.odo += v * dt / 1000; c.trip += v * dt / 1000;
  // the turn signals: on until pressed again, or until the wheel has been turned that way and comes back; hazards, and a crash, blink both
  if (c.signal) { const w = -c.wheel * c.signal; if (w > c.turned) c.turned = w; if (c.turned > 1.1 && w < 0.35) { c.signal = 0; c.turned = 0; } } else c.turned = 0;
  c.crash = s.crashed ? 6 : Math.max(0, c.crash - dt); const both = c.hazard || c.crash > 0, blinks = both || c.signal !== 0;
  c.blinkT = blinks ? c.blinkT + dt * 1.45 : 0; c.blink = blinks && c.blinkT % 1 < 0.5;
  // the lights: automatic ones come on at night and after two seconds in deep shade, and stay two seconds out of it
  const wantDark = !!s.night || (s.shade || 0) > (c.dark ? 0.45 : 0.7); c.darkT = wantDark === c.dark ? 0 : c.darkT + dt; if (c.darkT > (s.night ? 0.2 : 2)) { c.dark = wantDark; c.darkT = 0; }
  const low = c.lights === 2 || (c.lights === 3 && c.dark), side = c.lights !== 0;
  const L = c.lamps, on = (k, w, up = 40, down = 25) => { L[k] = ease(L[k], w, w > L[k] ? up : down, dt); if (L[k] < 0.002 && !w) L[k] = 0; };
  on('brake', input.brake || input.handbrake && v < 0.3 ? 1 : 0); on('reverse', car.gear === -1 ? 1 : 0); on('left', c.blink && (both || c.signal < 0) ? 1 : 0); on('right', c.blink && (both || c.signal > 0) ? 1 : 0);
  on('tail', low || c.lights === 1 ? 1 : side ? 0.55 : 0); on('drl', side ? 1 : 0); on('head', low ? 1 : 0, 9); on('high', c.beam ? 1 : 0); on('fog', c.fog ? 1 : 0, 12); on('dome', c.dome ? 1 : 0, 7, 5); on('sign', both ? (c.blink ? 1 : 0.06) : 0.06);
  // the wipers: a sweep there and back is a turn of the crank; switched off, the blades finish it and lie down. The washer brings three sweeps
  const pace = c.wiper === 3 ? 1.1 : c.wiper || c.extra ? 0.72 : 0;           // sweeps a second (66 and 43 a minute, as on real cars)
  if (c.wipeT > 0 || (pace && c.rest <= 0)) {
    c.wipeT += dt * (pace || 0.72); if (c.wipeT >= 1) { c.extra = Math.max(0, c.extra - 1); const more = c.wiper >= 2 || c.extra > 0; c.wipeT = more ? c.wipeT - 1 + 1e-6 : 0; if (!more) c.rest = c.wiper === 1 ? 4.5 - Math.min(3, v / 10) : 0; }
  } else c.rest = Math.max(0, c.rest - dt);
  c.wipe = (1 - Math.cos(2 * Math.PI * c.wipeT)) / 2;
  // the front windows and their motors; how far each button is pushed in
  const go = (c.down ? 1 : 0) - c.wound; c.window = Math.abs(go) > 1e-4 ? 1 : 0; c.wound = Math.abs(go) <= dt / PARTS.window.time ? (c.down ? 1 : 0) : c.wound + Math.sign(go) * dt / PARTS.window.time;
  for (const k in c.pressed) c.pressed[k] = Math.max(k === 'horn' && c.horn ? 1 : 0, c.pressed[k] - dt / 0.22);
  c.warn = { handbrake: !!input.handbrake || c.start > 0, belt: c.start > 0, engine: !!car.stalled || c.start > 0, battery: !!car.stalled || c.start > 0, oil: !!car.stalled || c.start > 0,
    dsc: !!car.dscOff || c.start > 0, slip: !!(car.dscActive || car.tcsActive), fuel: c.fuel < PARTS.reserve, heat: c.engine > 112, turn: c.blink, left: c.blink && (both || c.signal < 0), right: c.blink && (both || c.signal > 0),
    low: low || c.start > 0, beam: !!c.beam || c.start > 0, fog: !!c.fog || c.start > 0 };
  return c;
}
// Where the person sits. The driver, their wheel, pedals, lever and handbrake were made as one, in one pose (driver/driver.json), so in every car they stand to one
// another as they do there, and hands and feet always meet them: the car's file only says where that whole block stands (LOOK.seat: tilt, degrees nose up about
// the hip, and at, how far it is then moved: a low car's driver lies back with the feet up). A point of the block, in the car: seated(p).
export const HIP = [-0.20, 0.55];
export function seated(p, seat = own.seat) {
  if (!seat) return [...p]; const a = (seat.tilt || 0) * DEG, x = p[0] - HIP[0], y = p[1] - HIP[1], [u, v, w] = seat.at || [0, 0, 0];
  return [HIP[0] + x * Math.cos(a) - y * Math.sin(a) + u, HIP[1] + x * Math.sin(a) + y * Math.cos(a) + v, p[2] + w];
}
export const needleAngle = (v, top, D = PARTS.dials) => (D.from - D.sweep * Math.max(0, Math.min(1, v / top)) - 90) * DEG;     // from straight up, against the clock

// where a mirror looks, from the driver's eye: the way the light comes back (unit vectors, the model's frame)
export let MIRRORS; onCar(() => { MIRRORS = over({
  C: { look: [-1, -0.035, -0.012], fov: 34, size: [640, 160] },
  L: { look: [-1, -0.045, -0.13], fov: 26, size: [320, 192] },
  R: { look: [-1, -0.045, 0.13], fov: 26, size: [320, 192] },
}, own.mirrors); });

// ---------------------------------------------------------------- the car's lamps as light on the world (carlamps.js puts it in the shaders)
// the lamps' places (metres, the model's frame: x forward, y up, z right) and strengths (three.js light units at 1 m; the sun is 18). Real lamps are
// some twenty times weaker against the sun: here they are set so that the beam still shows in the jungle's shade, where a camera would open up
// The car's: where they are (at), behind: nothing nearer than this x gets the red (it would be the car itself), ahead and wide: the amber in front only shows
// outside them, box: the cabin the roof's lamp lights [half its width, floor, roof, its middle, half its length]
export let LAMPS; onCar(() => { LAMPS = over({
  head: { low: 2800, high: 7000, fog: 600, reach: 170 },
  rear: { tail: 0.28, brake: 2.4, reverse: 4.0, turn: 2.6, reach: 14 },
  front: {},
  dome: { give: 1.5 },
  red: [1, 0.045, 0.02], amber: [1, 0.38, 0.03], white: [1, 0.96, 0.88],
}, own.lamps); });
// what is lit now, from the cabin's lamps (carlive.js, each 0..1): the numbers the shader gets
export function lampLight(l) {
  const H = LAMPS.head, R = LAMPS.rear, z = (v) => (v > 0.02 ? v : 0);
  return { head: [z(l.head) * H.low, z(l.high) * H.high, z(l.fog) * H.fog], red: z(l.tail) * R.tail + z(l.brake) * R.brake, white: z(l.reverse) * R.reverse, turn: [z(l.left) * R.turn, z(l.right) * R.turn], dome: z(l.dome) * LAMPS.dome.give };
}
