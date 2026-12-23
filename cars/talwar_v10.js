// The Talwar V10: mid-engined, all-wheel-drive V10 supercar. Internal note only: its driving numbers come from one real car, the Lamborghini Huracan LP 610-4 (2014 to 2019).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [pack]  maker's press pack, in full on pistonheads.com/news/general-pistonheads/lamborghini-huracan--full-press-pack/29540
//   [ency]  encycarpedia.com/lamborghini/14-huracan-lp610-4-coupe
//   [fl]    fastestlaps.com/models/lamborghini-huracan-lp-610-4 (collected tests)
//   [wiki]  en.wikipedia.org/wiki/Lamborghini_Huracan (kerb weight, Cd, firing order, tests)
//   [az]    autozeitung.de comparison, 2014 (torque split, steering)
//   [audi]  Audi R8 V10 data sheet (its sister car, the same engine and gearbox), audi-mediacenter.com, 2015
//   [ams]   auto motor und sport data page of the Huracan STO (second final drive 3.94)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const TALWAR_V10 = {
  name: 'Talwar V10',

  // ---- body ----
  mass: 1628,               // kg. 1,553 kg with fluids [wiki] + 75 kg driver
  wheelbase: 2.62,          // m [pack]
  frontWeight: 0.42,        // 42:58 [pack]
  cgHeight: 0.45,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.165,            // m [pack]
  clearance: 0.125,         // m [estimate]
  track: 1.644,             // m: 1,668 front, 1,620 rear [pack]
  bodyHalf: { length: 2.23, width: 0.962, centre: 0 },  // half of 4459 x 1924 mm [pack]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to a third ----
  ride: { unsprung: 45, springF: 32000, springR: 56000, damperF: 2000, damperR: 3100, tyre: 280000, tyreDamp: 100, pitchInertia: 2640, rollInertia: 580 },

  // ---- engine: 5.2 litres ----
  idleRpm: 900,             // [estimate]
  redline: 8500,            // power peaks at 8,250 [pack]; the limiter a little above [estimate]
  // Full-throttle torque (rpm, Nm). Published: 560 Nm at 6,500 and 610 PS (449 kW) at 8,250 = 520 Nm [pack]; the maker says three quarters of the torque
  // from 1,000 rpm on. The rest of the shape [estimate].
  torqueCurve: [
    [900, 250], [2000, 380], [3000, 425], [4000, 470], [5000, 510], [6000, 550], [6500, 560],
    [7500, 545], [8250, 520], [8500, 500],
  ],
  engineBrakeNm: 73,        // [estimate: by its size]
  drivetrainEfficiency: 0.86,  // [tuned: 0-100 3.1 s]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: 3.133, 2.588, 1.880, 1.244, 0.979, 0.976, 0.841 [audi]. The box has two final drives, 4.89 for 1, 4, 5 and R, 3.94 for the others [ams,
  // audi]: here each ratio is brought to the 3.94, so 1, 4 and 5 read higher than on the sheet. With them 325 km/h falls at 8,250 rpm, as published.
  gears: [3.893, 2.588, 1.88, 1.546, 1.217, 0.976, 0.841],
  reverse: 3.289,           // 2.647 x 4.89 / 3.94 [audi]
  finalDrive: 3.938,        // [ams]
  shiftTime: 0.06,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 810,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.2,       // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 83,        // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.3,     // 30:70 as it rolls, up to half to the front when the rear lets go [pack]
  viscousTransfer: 0.75,    // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 245/30 R20 front, 305/30 R20 rear [pack] ----
  wheelRadius: 0.346,       // m, the driven wheels', from the size
  tyreWidth: 0.275,         // m, the middle of the two
  gripStatic: 1.03,         // [tuned: 1.02 g on the circle]
  gripSliding: 0.89,        // [estimate]
  longGripFactor: 1.17,     // [tuned: 100-0 in 31.9 m]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 380 mm front, 356 mm rear, carbon ceramic [pack] ----
  brakeMaxG: 1.45,          // [estimate]; the tyres give up first
  brakeFront: 0.59,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.82,           // m^2: Cd 0.39 [wiki] x about 1.97 m2 [estimate: 0.86 x width x height] = 0.77; [tuned: 325 km/h]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 27,          // from its turning circle, 11.5 m [pack], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A 90 degree V10 whose pistons share crank pins two by two: it fires 90, then 54 degrees apart, and that limp is its voice. No turbo, short pipes.
  sound: {
    cylinders: [{ at: 0, pipe: 0.62 }, { at: 90, pipe: 0.66 }, { at: 144, pipe: 0.62 }, { at: 234, pipe: 0.66 }, { at: 288, pipe: 0.62 }, { at: 378, pipe: 0.66 }, { at: 432, pipe: 0.62 }, { at: 522, pipe: 0.66 }, { at: 576, pipe: 0.62 }, { at: 666, pipe: 0.66 }],
    uneven: 0.06, jitter: 0.04, pipe: 2.3, tail: [0.17, 0.24, 0.31, 0.4], muffle: 0.3, cutoff: 4300, turbo: null, pops: 0.45, airbox: [[140, 1.8, 0.8], [330, 1.7, 1], [690, 1.5, 0.9], [1250, 1.4, 0.6]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view higher than half the nose, so a dip in the road never hides it
  views: { cockpit: { eye: [-0.248, 0.913, -0.35], pitch: 2 }, bumper: { eye: [1.88, 0.62, 0] }, tail: { eye: [-2.0, 1.26, 0] } },

  // What the real one did, for test/check.mjs: 0-100 3.1 s, 100-0 31.9 m [wiki, ency]; 1.02 g [fl]; 325 km/h [pack].
  published: { zeroTo100s: 3.1, brake100m: 31.9, skidpadG: [1.02, 1.02], topSpeedKmh: 325 },
};

// How the car is shown (tools/cars/talwar.py builds the model): metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './talwar_damage.js';
export const LOOK = {
  model: './talwar_v10.glb',
  ghost: './cars/talwar_ghost.bin',
  driver: './driver/',
  seat: { tilt: 12, at: [0.12, -0.235, 0.02] },  // the driver lies back, 23 cm lower than in the saloon (carlive.js seated)
  wheel: { x: 1.31, z: 0.80, r: 0.336 },
  patch: { x: 4.8, z: 2.35, inner: [1.75, 0.66] },
  rear: [1.45, 2.25],
  screen: { length: 0.915, slope: 19.8, base: [1.045, 0.789, 0], top: [0.185, 1.098, 0], halfBase: 0.62, halfTop: 0.48 },
  cabin: { paddles: true, wheelAxis: [-0.97815, 0.20791, 0], dialAxis: [-0.98603, 0.16657, 0], dials: { rpm: 9000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.30 }, tank: 83 },
  back: { eye: [-2.23, 0.80], half: 1.0 },
  badge: ['TALWAR', 'V10'],
  lamps: { head: { at: [1.88, 0.56, 0.72] }, rear: { at: [-2.14, 0.81, 0.62], behind: -2.24 }, front: { at: [1.80, 0.60, 0.83], wide: 0.95, ahead: 2.24 }, dome: { at: [-0.02, 1.09, 0], box: [0.76, 0.15, 1.18, -0.65, 1.0] } },
};
