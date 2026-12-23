// Race physics. Every car has two: Simulation (its own file, as it is) and Race (the same car on race parts). The card the player enters picks
// which one; physics.js, crash.js and everything round them are the same code for both, and no car's file has a line about Race.
//
//   raceSpec(spec)            a car's own numbers in, its race numbers out: another tyre, more power, stronger brakes, the drive further back,
//                             locked axles, a quicker steering. One set of rules, RULES, for every car there is and will be
//   raceKeys(car, steer, gas) how far a pressed key turns the front wheels in Race. A key is all or nothing, so both games need such a rule
//                             (Simulation's is steerLock in physics.js). No key: the wheels go straight. It turns the wheels and nothing else
//
// Nothing here moves the car. It goes only where its tyres, engine, brakes and weight take it. RACE_NOTES.md has the why and the numbers.
const G = 9.81, RAD = Math.PI / 180, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const RULES = {
  own: 0.15,                 // how much of a car's own difference in grip stays: 0 all alike, 1 as it is
  // the tyre: a soft, wide race tyre. grip: its friction; slide: the share of it left once it slides (locked, spinning); peak: how many times
  // further it may slip before it is past its best, which is what lets a slide be held instead of snapping
  tyre: { grip: 1.715, slide: 0.872, peak: 1.84, long: 1.1 },
  power: { to: 128, own: 0.4, most: 1.6 },      // W for each kg at the wheels that weak cars are brought toward, and how much of the difference stays
  drive: { front: 0.025, pass: 0 },             // all-wheel drive: the front's share, and what the centre passes on. Rear drive stays rear drive
  low: 0.7,                  // times the height of its middle of weight: race springs set it lower
  brakes: { press: 0.95, front: 0.7 },          // times the tyre's grip the pedal can ask, and the front's share
  traction: false,           // a race car's traction control: safer, and it ends every drift
  lock: 43, time: 0.07,      // degrees the front wheels turn at least; s from straight to what a key asks for
  // a key. bend: the share of the tightest bend the tyres allow. The key against a slide: slide x its angle with the throttle down, which holds a
  // drift, off x its angle without, which ends it; and more x the bend. The key into a slide: the bend and into x its angle.
  // All of it from `from` degrees of slide on, in full `over` degrees later
  key: { bend: 0.754, slide: 0.755, more: 0.14, into: 0.06, off: 1.2, from: 5.5, over: 8.8 },
};

export function raceSpec(spec) {
  const R = RULES, grip = R.tyre.grip * spec.gripStatic ** R.own;
  const now = Math.max(...spec.torqueCurve.map(([rpm, nm]) => rpm * nm * Math.PI / 30)) * spec.drivetrainEfficiency / spec.mass, power = clamp((R.power.to / now) ** (1 - R.power.own), 1, R.power.most);
  return Object.freeze({ ...spec, race: true, cgHeight: spec.cgHeight * R.low,
    gripStatic: grip, gripSliding: grip * R.tyre.slide, peakSlipDeg: spec.peakSlipDeg * R.tyre.peak, longGripFactor: R.tyre.long,
    torqueCurve: spec.torqueCurve.map(([rpm, nm]) => [rpm, nm * power]), clutchMaxNm: spec.clutchMaxNm * power,
    brakeMaxG: grip * R.brakes.press, brakeFront: R.brakes.front,
    ...(spec.drive === 'awd' ? { frontDriveShare: R.drive.front, viscousTransfer: R.drive.pass, axleDiffs: 'limited' } : {}),
    maxSteerDeg: Math.max(spec.maxSteerDeg, R.lock), steerTimeToLock: R.time, steerGripMargin: 3,      // (3: room for raceKeys to say how much of it a key means)
    stabilityControl: R.traction, stabilityMinKmh: 1e9 });      // (1e9: never brakes a wheel to turn the car. traction: a race car's traction control, or none)
}

export function raceKeys(car, steer, gas = 1) {
  if (!steer) return 0;
  const s = car.spec, K = RULES.key, v = Math.hypot(car.vx, car.vy), most = s.maxSteerDeg * RAD, v2 = Math.max(v * v, 1), way = v > 2 ? Math.atan2(car.vy, Math.abs(car.vx)) : 0, slide = Math.abs(way);
  const bend = Math.min(most, Math.atan(s.wheelbase * G * s.gripStatic / v2) * K.bend), against = steer * way > 0;      // (as in physics.js: the car travels to the side of the key)
  const big = clamp((slide / RAD - K.from) / K.over, 0, 1), angle = against ? bend + ((K.off + (K.slide - K.off) * gas) * slide + K.more * bend - bend) * big : bend + K.into * slide * big;
  // physics.js turns the wheels to steer x this lock; so the share of it that is the angle wanted
  const lock = Math.min(most, Math.atan(s.wheelbase * G / v2) * s.steerGripMargin + (against ? slide : 0));
  return steer * clamp(angle / lock, 0, 1);
}
