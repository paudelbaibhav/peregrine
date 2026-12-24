// The Halberd V6: mid-engined twin-turbo V6 racer for the road. Internal note only: its driving numbers come from one real car, the Ford GT (2017).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ford]  maker's technical specifications, 2017 GT, media.ford.com
//   [fl]    fastestlaps.com/models/ford-gt-2017
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const HALBERD_V6 = {
  name: 'Halberd V6',

  // ---- body ----
  mass: 1608,               // kg. 1,533 kg [fl] + 75 kg driver
  wheelbase: 2.71,          // m [ford]
  frontWeight: 0.43,        // 43:57 [estimate]
  cgHeight: 0.42,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.109,            // m [ford]
  clearance: 0.12,          // m [estimate]
  track: 1.678,             // m: 1,694 front, 1,662 rear [ford]
  bodyHalf: { length: 2.39, width: 1.002, centre: 0 },  // half of 4779 x 2003 mm [ford]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 45, springF: 32000, springR: 54000, damperF: 2500, damperR: 3800, tyre: 270000, tyreDamp: 100, pitchInertia: 2810, rollInertia: 600 },

  // ---- engine: 3.5 litres ----
  idleRpm: 850,             // [estimate]
  redline: 7000,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 550 lb-ft = 746 Nm at 5,900, 647 hp (482 kW) at 6,250 = 737 Nm [ford]; nine tenths of it from 3,500
  // (maker); the rest [estimate].
  torqueCurve: [
    [850, 280], [1500, 420], [2500, 610], [3500, 690], [5000, 735], [5900, 746], [6250, 737],
    [6600, 700], [7000, 640],
  ],
  engineBrakeNm: 56,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: [ford].
  gears: [3.397, 2.186, 1.626, 1.285, 1.029, 0.839, 0.634],
  reverse: 3,               // [estimate]
  finalDrive: 3.667,        // [ford]
  shiftTime: 0.06,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 1080,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.2,       // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 56,        // [estimate]

  // ---- tyres: 245/35 R20 front, 325/30 R20 rear [ford] ----
  wheelRadius: 0.352,       // m, the driven wheels', from the size
  tyreWidth: 0.285,         // m, the middle of the two
  gripStatic: 1.1,          // [tuned: 1.11 g on the circle]
  gripSliding: 0.95,        // [estimate]
  longGripFactor: 0.99,     // [tuned: 100-0 in 34.8 m]
  driveGripFactor: 1.2,     // how much harder than it corners a tyre may push off [tuned: 0-100 3.3 s]
  rearTyreShare: 0.535,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 394 mm front, 360 mm rear, carbon ceramic [ford] ----
  brakeMaxG: 1.45,          // [estimate]; the tyres give up first
  brakeFront: 0.58,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.71,           // m^2: 0.690 m2 [ford]
  downforce: { front: 0.21, rear: 0.42 },  // m^2: about 40 and 80 kg at 200 km/h; the maker says 181 kg at 240 km/h = 125 at 200
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.2 m [ford], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A race V6 with big turbos and short pipes: rough, dry and full of air.
  sound: {
    cylinders: [{ at: 0, pipe: 0.34 }, { at: 120, pipe: 0.52 }, { at: 240, pipe: 0.34 }, { at: 360, pipe: 0.52 }, { at: 480, pipe: 0.34 }, { at: 600, pipe: 0.52 }],
    uneven: 0.11, jitter: 0.06, pipe: 1.9, tail: [0.16, 0.22, 0.3, 0.38], muffle: 0.28, cutoff: 3100, turbo: { shaft: 160000, whistle: 0.75, up: 0.3, down: 0.7, from: 1800, full: 3500, vent: 0.9, flutter: 0.35 }, pops: 0.6,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.209, 0.87, -0.325], pitch: 2 }, bumper: { eye: [2.092, 0.6, 0.0] }, tail: { eye: [-2.16, 1.204, 0.0] }, hood: { pitch: 4 } },

  // What the real one did, for test/check.mjs: 0-100 3.3 s, 70-0 mph in 44 m = 34.8 m from 100, 1.11 g [fl]; 347 km/h [ford].
  published: { zeroTo100s: 3.3, brake100m: 34.8, skidpadG: [1.11, 1.11], topSpeedKmh: 347 },
};

// How the car is shown (its design: tools/cars/designs/halberd.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './halberd_damage.js';
export const LOOK = {
  model: './halberd_v6.glb',
  ghost: './cars/halberd_ghost.bin',
  driver: './driver/',
  seat: { tilt: 16, at: [0.19, -0.29, 0.045] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.355, z: 0.847, r: 0.340 },
  patch: { x: 5.12, z: 2.43, inner: [1.91, 0.7] },
  rear: [1.495, 2.41],
  screen: { length: 0.860, slope: 19.6, base: [1.141, 0.763, 0.0], top: [0.33, 1.051, 0.0], halfBase: 0.57, halfTop: 0.58 },
  cabin: { paddles: true, wheelAxis: [-0.99027, 0.13917, 0.0], dialAxis: [-0.99525, 0.09739, 0.0], dials: { rpm: 9000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 58 },
  back: { eye: [-2.36, 0.69], half: 1.03 },
  badge: ["HALBERD", "V 6"],
  lamps: { head: { at: [1.892, 0.59, 0.687] }, rear: { at: [-2.291, 0.705, 0.71], behind: -2.400 }, front: { at: [1.799, 0.668, 0.741], wide: 0.99, ahead: 2.432 }, dome: { at: [0.068, 1.049, 0.0], box: [0.87, 0.16, 1.124, -0.58, 1.042] } },
};
