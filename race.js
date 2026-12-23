// Race driving: the way driving games do it. The Race card uses it for every car; Simulation never comes in here, and no car's file has a line about it.
//
//   raceSpec(spec)            a car's own numbers in, its race numbers out: one set of rules, RULES, for every car there is and will be
//   raceStep(car, keys, ...)  one step. The engine, gears, brakes, weight, air and hills are physics.js's own, run along the way the car goes.
//                             How it turns and how it slides is worked out here instead of by the tyres:
//       grip    a key bends the way the car goes, by as much as the grip allows at that speed and no more. So it never spins by itself: too
//               fast into a bend it runs wide. Steering at speed is limited by this too
//       drift   starts only when the player asks: Space with a direction key, or S tapped with W down and a direction key. The keys then set how far
//               the back is out and how tight it goes round, W keeps it going, letting W go ends it
//
// It never looks at the road, never presses a pedal and never turns without a key. RACE_NOTES.md has the why and the numbers.
import { step } from './physics.js';
const G = 9.81, RAD = Math.PI / 180, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
const toward = (x, to, by) => (x < to ? Math.min(to, x + by) : Math.max(to, x - by)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export const RULES = {
  own: 0.25,                 // how much of a car's own difference in grip stays: 0 all alike, 1 as it is
  grip: 1.8,                 // sideways g on dry asphalt for a car that has 1 g
  air: 0.25,                 // and this much more at 200 km/h: the air presses a race car down
  loose: 0.45,               // gravel, stone, grass and water take away this share of what they really do
  tyre: { grip: 1.55, long: 1.1 },              // what the engine and the brakes push against
  power: { to: 128, own: 0.4, most: 1.6 },      // W for each kg at the wheels that weak cars are brought toward; a strong car keeps all it has
  low: 0.7,                  // times the height of its middle of weight: race springs. It doesn't tip over in a bend
  brakes: { press: 1, front: 0.65, turn: 0.75 },      // turn: how much of the turning hard braking costs
  lock: 40,                  // degrees the front wheels turn at least
  from: 3,                   // m/s: slower than this a car just rolls where its wheels point
  key: { in: 0.38, out: 0.14, more: 0.0035, mass: 1450 },     // s from straight to all of the turn and back, more s for each m/s, for a car of this mass: a heavy one is slower
  yaw: 24, line: 7,          // how fast the nose takes up a turn, and how fast it comes back into line after a knock or a drift (for each second)
  drift: {
    from: 7, stop: 5,        // m/s: from this speed on, down to that
    out: { into: 46, none: 22, against: 4 }, rate: 5.5, most: [150, 85],      // degrees the back goes out with the key into the bend, no key, the key against it; how fast; degrees a second at most, opening and closing
    turn: { into: 1.05, none: 0.35, against: -0.3 },      // how tight it goes round, as a share of the grip
    pull: [-0.2, 0.06], back: 0.16,          // g it may lose and gain with W down; what sliding costs
    off: 0.35, end: 9,       // s without W that end it; degrees below which the key against it ends it
    tap: 0.45, wait: 0.3,    // a tap of S is shorter than this; Space counts for this long after it is let go
  },
};

export function raceSpec(spec) {
  const R = RULES, now = Math.max(...spec.torqueCurve.map(([rpm, nm]) => rpm * nm * Math.PI / 30)) * spec.drivetrainEfficiency / spec.mass, power = clamp((R.power.to / now) ** (1 - R.power.own), 1, R.power.most), own = spec.gripStatic ** R.own;
  return Object.freeze({ ...spec, race: true, raceGrip: R.grip * own, cgHeight: spec.cgHeight * R.low,
    gripStatic: Math.max(spec.gripStatic, R.tyre.grip * own), gripSliding: Math.max(spec.gripSliding, R.tyre.grip * own * 0.9), longGripFactor: Math.max(spec.longGripFactor ?? 1, R.tyre.long),
    torqueCurve: spec.torqueCurve.map(([rpm, nm]) => [rpm, nm * power]), clutchMaxNm: spec.clutchMaxNm * power,
    brakeMaxG: R.tyre.grip * own * R.brakes.press, brakeFront: R.brakes.front,
    maxSteerDeg: Math.max(spec.maxSteerDeg, R.lock), steerTimeToLock: Math.min(spec.steerTimeToLock, 0.2),
    stabilityControl: true, stabilityMinKmh: 1e9 });      // (traction control: the wheels don't spin away. 1e9: never brakes a wheel to turn the car)
}

// what it remembers between steps: plain numbers, so the replay keeps them. u: the key, eased; way: 0 or the side of the drift (+ left), out: how far the back is
// out (rad), off: s without W; space: s for which Space still counts, tap: s S has been down, held: s the key has been down, + left
const fresh = () => ({ u: 0, way: 0, out: 0, off: 0, space: 0, tap: 0, held: 0 });
// physics.js's step, always with the race car's traction control (the menu's stability control is for the real physics)
function own(car, input, dt, env) { const was = car.dscOff; car.dscOff = false; step(car, input.toggleDsc ? { ...input, toggleDsc: false } : input, dt, env); car.dscOff = was; }

export function raceStep(car, input, dt, env) {
  const s = car.spec, D = RULES.drift, R = (car.race ??= fresh()), v = Math.hypot(car.vx, car.vy), key = clamp(input.steer, -1, 1);
  const soft = 1 - (1 - Math.min(1, env.grip)) * RULES.loose, road = env.grip === 1 && !env.roll && env.slide === 1 ? env : { ...env, grip: soft, slide: 1 - (1 - env.slide) * RULES.loose, slip: 1 + (env.slip - 1) * RULES.loose, roll: env.roll * RULES.loose };
  const most = s.maxSteerDeg * RAD, mu = s.raceGrip * soft * Math.min(1.1, env.load ?? 1) * (1 + RULES.air * Math.min(1.5, (v / 55.6) ** 2));
  // --- standing, walking pace, backwards, or thrown right round by a hit: the car's own physics, on its race tyres
  if (v < RULES.from || Math.abs(Math.atan2(car.vy, car.vx)) > 2.3 || car.gear === -1) { own(car, input, dt, road); R.u = clamp(car.steer / most, -1, 1); R.way = R.out = R.off = 0; return; }

  // --- the key: all of the turn in a moment, quicker back
  const slow = Math.sqrt(s.mass / RULES.key.mass) * (1 + RULES.key.more / RULES.key.in * v), more = Math.abs(key) > Math.abs(R.u) && key * R.u >= 0;
  R.u = toward(R.u, key, dt / (more ? RULES.key.in * slow : RULES.key.out * slow));
  R.held = Math.abs(key) > 0.5 ? (R.held * key < 0 ? 0 : R.held) + Math.sign(key) * dt : 0;

  // --- is a drift asked for?
  const gas = input.brake > 0.1 ? 0 : input.throttle;
  R.space = input.handbrake ? D.wait : Math.max(0, R.space - dt);
  const tapped = R.tap > 0.02 && R.tap < D.tap && input.brake < 0.1 && input.throttle > 0.5;      // S just came up again, W was down with it all the time
  R.tap = input.brake > 0.3 && input.throttle > 0.5 ? R.tap + dt : 0;
  const slide = Math.atan2(car.vy, car.vx);      // the way it goes, seen from its nose: + to the left of it
  if (!R.way && v > D.from && Math.abs(key) > 0.3 && (R.space > 0 || (tapped && Math.abs(R.held) > 0.12))) { R.way = Math.sign(key); R.out = Math.max(0, -slide * R.way); R.off = 0; }

  // --- the engine, brakes, air and hill, along the way the car goes
  const yaw = car.yaw + slide, steer = car.steer, r0 = car.r, c = Math.cos(slide), n = Math.sin(slide), drifting = R.way !== 0;
  car.yaw = yaw; car.vx = v; car.vy = 0; car.r = 0; car.steer = 0;
  own(car, { ...input, steer: 0, handbrake: drifting ? false : input.handbrake }, dt, { ...road, gx: env.gx * c + env.gy * n, gy: 0 });
  let go = Math.max(0, car.vx); const long = car.ax;      // how fast it goes now
  let turn, want;                              // the way's own turning (rad/s), and where the nose should be, seen from the way (rad, + left of it)
  const tight = Math.tan(most * 0.8) / s.wheelbase * v;      // (slow: no tighter than the wheels can point)
  if (drifting) {
    const into = clamp(R.u * R.way, -1, 1), of = (q) => (into > 0 ? lerp(q.none, q.into, into) : lerp(q.none, q.against, -into)), to = of(D.out) * RAD;
    R.out += clamp((to - R.out) * D.rate, -D.most[1] * RAD, D.most[0] * RAD) * dt; R.off = gas < 0.25 ? R.off + dt : 0;
    turn = R.way * Math.min(tight, of(D.turn) * mu * G / Math.max(v, 5)); want = R.way * R.out;
    const a = (go - v) / dt; go = Math.max(0, v + (gas > 0.25 ? clamp(a - D.back * G * smooth(R.out / (45 * RAD)), D.pull[0] * G, D.pull[1] * G) : Math.min(a, 0) - 0.25 * G * Math.sin(R.out)) * dt);
    if (R.off > D.off || go < D.stop || (into < -0.5 && R.out < D.end * RAD)) { R.way = 0; R.out = 0; }
  } else {
    // braking hard leaves less of the grip for turning
    const left = Math.sqrt(1 - clamp(RULES.brakes.turn * Math.max(0, -long) / (mu * G), 0, 0.9) ** 2), full = Math.min(tight, mu * left * G / v);
    turn = R.u * full; want = clamp(turn * v / (mu * G), -1, 1) * 3 * RAD * smooth(v / 20) - Math.atan(turn / v * car.b) * (1 - smooth(v / 20));      // (the nose a little into the bend; slow, the back wheels cut the corner)
  }
  // --- the nose follows the way with some weight, so a knock is felt; then all of it back into the car's own numbers
  const nose = -slide, k = drifting ? 11 : RULES.line, spin = turn + clamp(k * (want - nose), -4, 4);
  car.r = r0 + (spin - r0) * Math.min(1, RULES.yaw / Math.sqrt(s.mass / RULES.key.mass) * dt);
  const now = nose + (car.r - turn) * dt, way = yaw + turn * dt;
  car.yaw = way + now; car.vx = go * Math.cos(now); car.vy = -go * Math.sin(now); car.ay = turn * v * Math.cos(now);
  // --- the front wheels, for the eye: into the bend, and in a drift against the slide, always moving with the key
  const show = drifting ? R.way * (-0.55 * Math.abs(now) + 22 * RAD * clamp(R.u * R.way, -1, 1)) : Math.atan(turn / v * s.wheelbase) * 1.15 + R.u * 4 * RAD - (Math.abs(now) > 0.1 ? now * 0.6 : 0);
  car.steer = steer + (clamp(show, -most, most) - steer) * Math.min(1, 18 * dt); car.rearLocked = !!input.handbrake && (drifting ? R.space > 0 && gas < 0.25 : car.rearLocked);
}
