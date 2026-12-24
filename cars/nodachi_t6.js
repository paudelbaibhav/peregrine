// The Nodachi T6: big all-wheel-drive twin-turbo V6 coupe. Internal note only: its driving numbers come from one real car, the Nissan GT-R, R35 (2017).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [nis]   maker's specification sheet R35, 01/2017 (australiancar.reviews)
//   [fl]    fastestlaps.com/models/nissan-gt-r
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const NODACHI_T6 = {
  name: 'Nodachi T6',

  // ---- body ----
  mass: 1840,               // kg. 1,765 kg kerb [nis] + 75 kg driver
  wheelbase: 2.78,          // m [nis]
  frontWeight: 0.54,        // 54:46 [nis]
  cgHeight: 0.5,            // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.37,             // m [nis]
  clearance: 0.11,          // m [estimate]
  track: 1.595,             // m: 1,590 front, 1,600 rear [nis]
  bodyHalf: { length: 2.355, width: 0.948, centre: 0 },  // half of 4710 x 1895 mm [nis]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 42, springF: 43000, springR: 44000, damperF: 3500, damperR: 3300, tyre: 290000, tyreDamp: 100, pitchInertia: 3430, rollInertia: 620 },

  // ---- engine: 3.8 litres ----
  idleRpm: 750,             // [estimate]
  redline: 7100,            // [nis]
  // Full-throttle torque (rpm, Nm). Published: 632 Nm from 3,300 to 5,800 and 419 kW at 6,800 = 588 Nm [nis]; below 3,300 [estimate].
  torqueCurve: [
    [750, 200], [1500, 330], [2000, 430], [2500, 530], [3000, 605], [3300, 632], [5800, 632],
    [6400, 612], [6800, 588], [7100, 555],
  ],
  engineBrakeNm: 61,        // [estimate: by its size]
  drivetrainEfficiency: 0.82,  // [estimate: all-wheel drive loses more than rear drive]

  // ---- gearbox: 6 gears, two clutches ----
  // Its ratios: [nis].
  gears: [4.056, 2.301, 1.595, 1.248, 1.001, 0.796],
  reverse: 3.383,           // [nis]
  finalDrive: 3.7,          // rear 3.700; the front axle has its own 2.937 and a gear before it [nis]
  shiftTime: 0.15,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 920,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.21,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 61,        // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.35,    // mostly to the rear, up to half to the front [estimate of its working mean]
  viscousTransfer: 0.8,     // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 255/40 R20 front, 285/35 R20 rear [nis] ----
  wheelRadius: 0.354,       // m, the driven wheels', from the size
  tyreWidth: 0.27,          // m, the middle of the two
  gripStatic: 1.01,         // [tuned: 1.01 g on the circle]
  gripSliding: 0.87,        // [estimate]
  longGripFactor: 1.18,     // [tuned: 100-0 in 33 m]
  driveGripFactor: 1.11,    // how much harder than it corners a tyre may push off [tuned: 0-100 3.4 s]
  rearTyreShare: 0.514,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 390 mm front, 380 mm rear [nis] ----
  brakeMaxG: 1.4,           // [estimate]; the tyres give up first
  brakeFront: 0.71,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.78,           // m^2: Cd 0.26 [nis] x about 2.23 m2 [estimate: size] = 0.58; [tuned: 315 km/h]
  downforce: { front: 0.08, rear: 0.11 },  // m^2: about 15 and 22 kg at 200 km/h; the maker says 84 kg at 300 km/h = 37 at 200
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 27,          // from its turning circle, 12.2 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A 60 degree V6 with a turbo on each bank: a hard, low hum and a lot of air.
  sound: {
    cylinders: [{ at: 0, pipe: 0.4 }, { at: 120, pipe: 0.46 }, { at: 240, pipe: 0.4 }, { at: 360, pipe: 0.46 }, { at: 480, pipe: 0.4 }, { at: 600, pipe: 0.46 }],
    uneven: 0.1, jitter: 0.06, pipe: 3.2, tail: [0.24, 0.33, 0.44, 0.57], muffle: 0.46, cutoff: 2300, turbo: { shaft: 140000, whistle: 0.6, up: 0.4, down: 0.9, from: 1600, full: 3300, vent: 0.7, flutter: 0.12 }, pops: 0.25,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.325, 1.112, -0.345], pitch: 2 }, bumper: { eye: [2.047, 0.876, 0.0] }, tail: { eye: [-2.142, 1.465, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 3.4 s, 100-0 33 m, 1.01 g [fl]; 315 km/h [nis].
  published: { zeroTo100s: 3.4, brake100m: 33, skidpadG: [1.01, 1.01], topSpeedKmh: 315 },
};

// How the car is shown (its design: tools/cars/designs/nodachi.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './nodachi_damage.js';
export const LOOK = {
  model: './nodachi_t6.glb',
  ghost: './cars/nodachi_ghost.bin',
  driver: './driver/',
  seat: { tilt: 6, at: [-0.03, -0.075, 0.025] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.390, z: 0.795, r: 0.356 },
  patch: { x: 5.05, z: 2.33, inner: [1.875, 0.65] },
  rear: [1.53, 2.392],
  screen: { length: 0.734, slope: 24.6, base: [0.836, 0.995, 0.0], top: [0.169, 1.3, 0.0], halfBase: 0.70, halfTop: 0.60 },
  cabin: { paddles: true, wheelAxis: [-0.95106, 0.30902, 0.0], dialAxis: [-0.96322, 0.26873, 0.0], dials: { rpm: 9000, speed: 340, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 74 },
  back: { eye: [-2.342, 0.825], half: 0.98 },
  badge: ["NODACHI", "T 6"],
  lamps: { head: { at: [2.091, 0.644, 0.698] }, rear: { at: [-2.265, 0.88, 0.645], behind: -2.382 }, front: { at: [2.032, 0.674, 0.778], wide: 0.94, ahead: 2.387 }, dome: { at: [-0.152, 1.306, 0.0], box: [0.58, 0.312, 1.385, -0.979, 0.988] } },
};
