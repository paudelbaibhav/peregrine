// The racing helper: turns any car's real mechanics into easy racing mechanics, for the Race card. One helper for every car, now and later.
// Plain maths, no Three.js. Real physics (physics.js, crash.js) is not touched: a car with no `car.race` never comes in here.
//
//   raceSetup(spec, fix)     reads the car's own file and works out its racing numbers. Nothing in here is written for one car.
//   raceOn(car, setup)       the helper on;  raceOff(car): the real car again
//   raceStep(...)            one physics step: the player's keys are shaped, the car's own physics.js step runs (on the car's file with
//                            racing tyres and brakes in it), and what is left over is eased into line
//   raceHit(...)             after a hit that crash.js worked out as always (same damage, same sound): the car comes off and drives on
//
// The rules it keeps: the player does all the driving. It never looks at the road, never steers without a key, never lifts and never brakes
// (Dec 23, after the first drive: "it's auto piloting", "it should be like some helper not all"). It makes the car easier, no more.
// Each part can be left out by name (test/race.mjs laps every car without each one: a part that doesn't help is not kept). RACE_NOTES.md has the why.
import { step, FLAT } from './physics.js';

const G = 9.81, RAD = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const toward = (x, to, by) => (x < to ? Math.min(to, x + by) : Math.max(to, x - by));

export const PARTS = ['grip', 'steer', 'hold', 'drift', 'brakes', 'bounce'];
export const RACE = {
  // what a car's own numbers are brought toward. own: how much of the car's own difference stays (0 all cars alike, 1 as it is)
  grip: 1.5, gripOwn: 0.15,         // sideways g on dry asphalt: a car that has it already gets nothing
  stop: 1.12, press: 1.25,                      // the brakes: how much more the tyres hold straight on than in a corner, and how much harder the pedal presses
  power: 130, powerOwn: 0.6,        // W for each kg: the cars come closer, a quick one stays a little quicker
  loose: 0.5,                       // gravel, stone and grass take away this share of what they really do
  turn: { mass: 1400, inertia: 1.6, in: 0.26, out: 0.16, tap: 0.28, more: 3.5 },    // s from straight to full steering, for a car of this mass and turning inertia for each kg: heavier is slower. tap: the share a short press gives; past it the rest comes `more` times slower
  steerShare: 0.94,                 // of the tyres' grip a full key turns with
  hold: { from: 6 * RAD, full: 14 * RAD, side: 0.9 },         // slip angle it starts and is strongest at; side: g at most
  drift: { from: 40 / 3.6, end: 24 / 3.6, angle: 28 * RAD, more: 11 * RAD, less: 14 * RAD, max: 46 * RAD, turn: 0.92, drag: [0.1, 0.25] },
  bounce: { keep: 0.9, off: [1.4, 3.2], round: 0.4, back: 4.2 },
};
// small corrections one car may have in its own file (export const RACE = { grip: 1.05 }), and how far
export const FIX = { grip: [0.85, 1.15], power: [0.8, 1.25], brakes: [0.85, 1.15], turn: [0.7, 1.4], drift: [0.7, 1.3] };
export function checkFix(fix) { const bad = []; for (const [k, v] of Object.entries(fix || {})) { const r = FIX[k]; if (!r) bad.push(`RACE: "${k}" can't be corrected. There are: ${Object.keys(FIX).join(', ')}`); else if (!(v >= r[0] && v <= r[1])) bad.push(`RACE: ${k} is ${v}, it can go from ${r[0]} to ${r[1]}`); } return bad; }

// ---------- the car's file in, its racing numbers out
export function raceSetup(spec, fix = {}, without = []) {
  const bad = checkFix(fix); if (bad.length) throw new Error(bad.join('\n')); const F = (k) => fix[k] ?? 1, on = Object.fromEntries(PARTS.map((p) => [p, !without.includes(p)]));
  const own = spec.gripStatic, kGrip = on.grip ? Math.max(1, (RACE.grip / own) ** (1 - RACE.gripOwn)) * F('grip') : 1;
  const W = Math.max(...spec.torqueCurve.map(([r, t]) => r * t * Math.PI / 30)) / spec.mass, kPower = on.grip ? clamp((RACE.power / W) ** (1 - RACE.powerOwn), 0.8, 1.6) * F('power') : 1;
  const k2 = (1 - spec.frontWeight) * spec.frontWeight * spec.wheelbase ** 2 * spec.yawInertiaFactor;      // turning inertia for each kg
  const heavy = Math.sqrt(spec.mass / RACE.turn.mass) * Math.sqrt(k2 / RACE.turn.inertia) / F('turn');
  const s = { ...spec, gripStatic: own * kGrip, gripSliding: spec.gripSliding * kGrip, steerGripMargin: spec.steerGripMargin * Math.max(1, kGrip) * 1.15,
    brakeMaxG: spec.brakeMaxG * (on.brakes ? Math.max(1, kGrip) * RACE.press * F('brakes') : 1), torqueCurve: spec.torqueCurve.map(([r, t]) => [r, t * kPower]),
    longGripFactor: (spec.longGripFactor ?? 1) * (on.brakes ? RACE.stop : 1), maxSteerDeg: Math.max(spec.maxSteerDeg, 34),
    stabilityControl: on.hold ? true : spec.stabilityControl, stabilityMinKmh: on.hold ? 1e9 : spec.stabilityMinKmh };      // (traction control stays; `hold` takes the place of the part that brakes a turning car, which knows only 0.9 g)
  return { spec: s, real: spec, on, heavy, kGrip, kPower, turnG: s.gripStatic, tIn: clamp(RACE.turn.in * heavy, 0.14, 0.6), tOut: clamp(RACE.turn.out * heavy, 0.1, 0.4), driftK: F('drift') };
}
// what the helper keeps between steps is plain numbers in car.race (the replay copies them); the car keeps its real file, and its racing numbers are looked up by it
const SETUPS = new WeakMap();
export const setupOf = (car) => SETUPS.get(car.spec);
export function raceOn(car, setup) { if (setup) SETUPS.set(car.spec, setup); car.race = { u: 0, drift: 0, driftT: 0, ease: 0, round: 0, to: 0, shown: null }; return car; }
export function raceOff(car) { car.race = null; return car; }

const looser = (S, g) => (S.on.grip ? 1 - (1 - g) * RACE.loose : g);

// ---------- one physics step
export function raceStep(car, input, dt, env = FLAT) {
  const R = car.race, S = setupOf(car), on = S.on, spec = S.spec, v = Math.hypot(car.vx, car.vy);
  let e = env; if (on.grip && (env.grip !== 1 || env.roll)) e = { ...env, grip: looser(S, env.grip), slip: 1 + (env.slip - 1) * RACE.loose, roll: env.roll * RACE.loose };
  const mu = S.turnG * e.grip * Math.min(1, e.load || 1), beta = v > 3 ? Math.atan2(car.vy, Math.max(0.1, Math.abs(car.vx))) : 0;      // beta: + the car travels to the left of its nose

  R.round = Math.max(0, R.round - dt);

  // --- the steering key: a wish for how fast to turn, in over tIn and out over tOut (a stick asks for its share)
  const key = clamp(input.steer, -1, 1), going = Math.abs(key) > Math.abs(R.u) && key * R.u >= 0;
  R.u = on.steer ? toward(R.u, key, dt / (going ? S.tIn * (Math.abs(R.u) >= RACE.turn.tap && Math.abs(input.steer) === 1 ? RACE.turn.more : 1) : S.tOut)) : key;
  const most = Math.min(RACE.steerShare * mu * G / Math.max(v, 1), v / 5.5);          // the most the tyres turn it with
  const turn = R.u * most, throttle = input.throttle;

  // --- the drift: the handbrake and a direction, held by the steering and the throttle, over when they are let go
  const D = RACE.drift; let hand = !!input.handbrake;
  if (on.drift) {
    if (!R.drift && hand && Math.abs(key) > 0.3 && car.vx > D.from) { R.drift = Math.sign(key); R.driftT = 0; }
    if (R.drift) { R.driftT += dt; R.ease = Math.min(1, R.ease + dt / 0.35); const into = key * R.drift;
      if (car.vx < D.end * 0.6 || v < D.end || (!hand && (into <= 0.05 || input.brake > 0.5 || (throttle === 0 && R.driftT > 0.6)))) R.drift = 0; else hand = false; }
    if (!R.drift) R.ease = Math.max(0, R.ease - dt / 0.3);
  }

  // --- the car's own step. The front wheels are asked for the angle that turn takes at this speed (and through the slide)
  const full = spec.maxSteerDeg * RAD, lockNow = Math.min(full, Math.atan(spec.wheelbase * G / Math.max(v * v, 1)) * spec.steerGripMargin);
  let steer = key; const inp = { ...input, handbrake: hand };
  if (R.drift) { const a = beta + turn * spec.wheelbase / Math.max(v, 4) * 0.5; steer = clamp(a / Math.min(full, lockNow + Math.abs(beta)), -1, 1); }
  else if (on.steer) { const a = Math.atan(turn * spec.wheelbase / Math.max(v, 2.5)) + turn * v / (mu * G) * spec.peakSlipDeg * RAD * 0.55; steer = v < 4 ? R.u : clamp(a / lockNow, -1, 1); }
  inp.steer = steer; const vx0 = car.vx, vy0 = car.vy, r0 = car.r, offKey = car.dscOff, real = car.spec; car.dscOff = false; car.spec = spec; step(car, inp, dt, e); car.spec = real; car.dscOff = offKey;
  R.shown = { ...inp, steer: key, handbrake: !!input.handbrake }; if (R.round > 0) car.r += (R.to - car.r) * Math.min(1, 12 * dt);      // (just hit something: round to where the road goes)
  if (car.gear === -1 || v < 3) return;

  // --- what is left over
  const w0 = Math.atan2(vy0, vx0);
  if (R.drift) {
    const into = clamp(key * R.drift, -1, 1), angle = Math.min(D.max, (D.angle + (into > 0 ? into * D.more * (0.4 + 0.6 * throttle) : into * D.less)) * S.driftK), want = -R.drift * angle;
    const path = R.drift * D.turn * mu * G / Math.max(v, 6) * (0.45 + 0.55 * Math.max(0, into)), k = R.ease;      // how fast its way bends
    const b = Math.atan2(car.vy, Math.max(0.5, car.vx)), r = clamp(path + 3.2 * (b - want), -3.2, 3.2);
    car.r += (r - car.r) * Math.min(1, 9 * dt) * k;
    // its way: turned to where it should go, at most as hard as the tyres could, and the speed a drift costs is drag, in g, with the throttle down
    const now = Math.hypot(car.vx, car.vy), went = (b - Math.atan2(vy0, vx0)) / dt + r0, dth = clamp(path - went, -mu * G / v, mu * G / v) * dt * k; let sp = now;
    if (throttle > 0.3) sp = clamp(now, v - D.drag[1] * G * dt, v + (v < 15 ? 0.1 : -D.drag[0]) * G * dt); turnWay(car, dth, sp / Math.max(now, 0.1));
  } else {
    if (R.round > 0) { /* (done above) */ } else if (on.steer && !input.handbrake) {      // the turn it was asked for comes at once, not after the tyres have built it up; and no more than that
      car.r += clamp((turn - car.r) * Math.min(1, 7 / S.heavy * dt), -6 * dt / S.heavy, 6 * dt / S.heavy) * sm((v - 3) / 5);
    }
    if (on.hold) {                           // a slide: its way is turned back to its nose, softly at first
      const b = Math.atan2(car.vy, Math.max(0.5, Math.abs(car.vx))), H = RACE.hold, k = sm((Math.abs(b) - H.from * 0.5) / (H.full - H.from * 0.5)); if (k > 0 && car.vx > 0) {
        turnWay(car, -Math.sign(b) * Math.min(Math.abs(b), k * H.side * G * S.kGrip / v * dt), 1); car.r += clamp(b * 4 * k, -2.5, 2.5) * 3 * dt; }
    }
  }
}
// the way the car goes (not its nose) turned by a, its speed times k
function turnWay(car, a, k) { const c = Math.cos(a) * k, s = Math.sin(a) * k, x = car.vx; car.vx = x * c - car.vy * s; car.vy = x * s + car.vy * c; }

// ---------- a hit. crash.js has worked it out on the car's real weight, and it is written down for the damage and the sound; `was` is
// how the car moved before it: [vx, vy] in the world. n: out of the wall. The car keeps its way along the wall, comes off it and turns to run along it
export const wasOf = (car) => { const c = Math.cos(car.yaw), s = Math.sin(car.yaw); return [car.vx * c - car.vy * s, car.vx * s + car.vy * c]; };
export function raceHit(car, was, nx, ny, vn, loc = null) {
  const R = car.race, B = RACE.bounce; if (!R || !setupOf(car).on.bounce || !(vn > 0)) return;
  let [vx, vy] = was; const into = vx * nx + vy * ny; let tx = vx - into * nx, ty = vy - into * ny; const along = Math.hypot(tx, ty), hard = clamp(vn / 9, 0, 1), square = vn / Math.hypot(along, vn);
  const [ax, ay] = wasOf(car), keep = vn < 0.7 ? 0.9985 : lerp(1, B.keep, hard), away = vn < 0.7 ? Math.max(0, ax * nx + ay * ny) : Math.max(ax * nx + ay * ny, square > 0.8 ? B.back : lerp(B.off[0], B.off[1], hard));
  vx = tx * keep + nx * away; vy = ty * keep + ny * away;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw); car.vx = vx * c + vy * s; car.vy = -vx * s + vy * c; R.drift = 0;
  // which way to face: along the wall, the way it was going; after a square hit along the road, the way it was facing
  let hx = tx, hy = ty; if (square > 0.8 || along < 1.5) { if (loc) { const d = Math.cos(car.yaw) * loc.tx + Math.sin(car.yaw) * loc.ty < 0 ? -1 : 1; hx = loc.tx * d; hy = loc.ty * d; } else { hx = c; hy = s; } }
  const l = Math.hypot(hx, hy) || 1; hx = hx / l + nx * 0.06; hy = hy / l + ny * 0.06; const turn = Math.atan2(c * hy - s * hx, c * hx + s * hy);
  if (vn >= 0.7) { R.round = clamp(Math.abs(turn) / 2.2, B.round, 0.8); R.to = clamp(turn / R.round, -2.4, 2.4); car.r = R.to * 0.5; } else car.r = clamp(car.r, -1, 1);
}
