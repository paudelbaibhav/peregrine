// What is alive in the car (tools/car_sabre2/README.md has the car's own map): the steering wheel, the gear lever going
// through its gate, the pedals, the handbrake, the needles, the two screens, the warning lamps, the brake, reverse, tail and
// hazard lights, and the three mirrors. Everything is read from the physics' own numbers; nothing here changes how the car
// drives. The next car brings its own numbers in PARTS (where each thing turns, and about what line).
//
// First half: plain maths, tested in Node (test/carlive.mjs). Second half: the drawing.

export const PARTS = {
  // the model's frame: x forward, y up, z to the right (metres). The turning points come with the model's own nodes.
  wheelAxis: [-0.91355, 0.40674, 0],     // out of the steering wheel, towards the driver (24 degrees back)
  ratio: 9, fastest: 10,                 // turns of the wheel you see to one of the road wheels, and its top speed (rad/s). The real
                                         // car is 13.5:1; with keys two hands could not follow that (the driver's notes)
  dialAxis: [-0.92985, 0.36794, 0],      // out of the meters
  lever: { travel: 11.0, across: 8.2 },  // degrees from neutral to a gear, and between two lanes of the gate
  dials: { rpm: 8000, speed: 280, from: 225, sweep: 270 },   // as drawn on the faces (tools/car_sabre2/looks.py dial)
  pedals: { Clutch: 15, Brake: 9, Throttle: 14 },            // degrees, fully pressed
  handbrake: 20,
  tank: 63, reserve: 8,                  // litres
};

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
    fuel: PARTS.tank * 0.72, engine: 22, outside: 21, odo: 12480.3, trip: 0, start: 1.6, t: 0, blink: false, hazard: 0,
    lamps: { brake: 0, reverse: 0, tail: 0.5, drl: 1, left: 0, right: 0, head: 0 }, warn: {} };
}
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
  c.clutch = ease(c.clutch, car.mode === 'clutch' ? car.clutch || 0 : shifting || standing ? 1 : 0, shifting ? 26 : 9, dt);
  c.brake = ease(c.brake, input.brake || 0, 16, dt); c.throttle = ease(c.throttle, shifting ? 0 : input.throttle || 0, 14, dt); c.hand = ease(c.hand, input.handbrake ? 1 : 0, 18, dt);
  // the needles: at the start both sweep to the end and back, as the real ones do
  c.start = Math.max(0, c.start - dt); const sw = c.start > 0 ? Math.sin(Math.PI * Math.min(1, (1.6 - c.start) / 1.6)) : -1;
  c.rpm = ease(c.rpm, sw >= 0 ? sw * PARTS.dials.rpm : car.stalled ? 0 : Math.min(PARTS.dials.rpm, car.rpm || 0), 22, dt);
  c.speed = ease(c.speed, sw >= 0 ? sw * PARTS.dials.speed : Math.min(PARTS.dials.speed, v * 3.6), 14, dt);
  // fuel and heat: only to look at. A litre holds 34.2 MJ and the engine turns about 30 % of it into work; an empty tank is filled again
  const kw = (input.throttle ? 0.85 : 0.03) * Math.min(1, (car.rpm || 0) / (spec.redline || 6100)) * 200;
  c.fuel -= car.stalled ? 0 : (kw / (34200 * 0.3) + 0.8 / 3600) * dt; if (c.fuel < 1) c.fuel = PARTS.tank;
  c.engine = ease(c.engine, car.stalled ? 60 : 88 + 8 * Math.min(1, kw / 170), 0.02, dt); c.odo += v * dt / 1000; c.trip += v * dt / 1000;
  // the lights
  c.hazard = s.crashed ? 6 : Math.max(0, c.hazard - dt); c.blink = c.hazard > 0 && (c.t * 1.45) % 1 < 0.5;
  const L = c.lamps, on = (k, w, up = 40, down = 25) => { L[k] = ease(L[k], w, w > L[k] ? up : down, dt); };
  on('brake', input.brake || input.handbrake && v < 0.3 ? 1 : 0); on('reverse', car.gear === -1 ? 1 : 0); on('left', c.blink ? 1 : 0); on('right', c.blink ? 1 : 0); on('tail', s.night ? 1 : 0.55); on('head', s.night ? 1 : 0);
  c.warn = { handbrake: !!input.handbrake || c.start > 0, belt: c.start > 0, engine: !!car.stalled || c.start > 0, battery: !!car.stalled || c.start > 0, oil: !!car.stalled || c.start > 0,
    dsc: !!car.dscOff || c.start > 0, slip: !!(car.dscActive || car.tcsActive), fuel: c.fuel < PARTS.reserve, heat: c.engine > 112, turn: c.blink };
  return c;
}
export const needleAngle = (v, top) => (PARTS.dials.from - PARTS.dials.sweep * Math.max(0, Math.min(1, v / top)) - 90) * DEG;     // from straight up, against the clock

// where a mirror looks, from the driver's eye: the way the light comes back (unit vectors, the model's frame)
export const MIRRORS = {
  C: { look: [-1, -0.035, -0.012], fov: 34, size: [640, 160] },
  L: { look: [-1, -0.045, -0.13], fov: 26, size: [320, 192] },
  R: { look: [-1, -0.045, 0.13], fov: 26, size: [320, 192] },
};
