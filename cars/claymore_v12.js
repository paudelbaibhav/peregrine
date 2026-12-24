// The Claymore V12: 1990s mid-engined V12 with the driver in the middle. Internal note only: its driving numbers come from one real car, the McLaren F1 (1994).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [wiki]  en.wikipedia.org/wiki/McLaren_F1
//   [gt]    F1 GT road car specification (allcarcentral.com)
//   [ac]    Autocar road test, May 1994, autocar.co.uk/node/58215
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const CLAYMORE_V12 = {
  name: 'Claymore V12',

  // ---- body ----
  mass: 1215,               // kg. 1,140 kg dry [wiki] + 75 kg driver and little fuel, as it was tested; full of fluids it is 1,260 without the driver
  wheelbase: 2.718,         // m [wiki]
  frontWeight: 0.42,        // 42:58 [wiki]
  cgHeight: 0.45,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.14,             // m [wiki]
  clearance: 0.12,          // m [estimate]
  track: 1.52,              // m: 1,568 front, 1,472 rear (road car) [estimate: the GT's wider ones are 1,620 and 1,582, gt]
  bodyHalf: { length: 2.144, width: 0.91, centre: 0 },  // half of 4287 x 1820 mm [wiki]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, softer for its age, damped to four tenths ----
  ride: { unsprung: 38, springF: 18000, springR: 32000, damperF: 1600, damperR: 2500, tyre: 200000.00000000003, tyreDamp: 100, pitchInertia: 2120, rollInertia: 370 },

  // ---- engine: 6.1 litres ----
  idleRpm: 850,             // [estimate]
  redline: 7500,            // [wiki]
  // Full-throttle torque (rpm, Nm). Published: 650 Nm at 5,600 and 461 kW at 7,400 = 595 Nm [wiki]; the rest [estimate].
  torqueCurve: [
    [850, 350], [1500, 480], [2500, 560], [4000, 625], [5600, 650], [6500, 628], [7000, 610],
    [7400, 595], [7500, 588],
  ],
  engineBrakeNm: 85,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [wiki, gt].
  gears: [3.23, 2.19, 1.71, 1.39, 1.16, 0.93],
  reverse: 3.02,            // [estimate]
  finalDrive: 2.922,        // 2.37 [wiki, gt], times a gear between engine and gearbox, 1.233 [worked out: with it the published 372 km/h falls at the 7,500 rpm limiter]
  shiftTime: 0.25,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 940,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.22,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 98,        // [estimate]

  // ---- tyres: 235/45 R17 front, 315/45 R17 rear [wiki] ----
  wheelRadius: 0.358,       // m, the driven wheels', from the size
  tyreWidth: 0.275,         // m, the middle of the two
  gripStatic: 1,            // [estimate: its tyres and its age]
  gripSliding: 0.88,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  driveGripFactor: 1.22,    // how much harder than it corners a tyre may push off [tuned: 0-160 6.3 s]
  rearTyreShare: 0.536,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 7.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 332 mm front, 305 mm rear, no servo [wiki] ----
  brakeMaxG: 1.25,          // [estimate]; the tyres give up first
  brakeFront: 0.58,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // the real one has none; the game gives it to every car, and T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.57,           // m^2: Cd 0.32 x 1.79 m2 = 0.57 [wiki]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 25,          // from its turning circle, 13 m [wiki, gt], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A V12 that draws its air through a scoop over your head: the intake is as loud as the pipes.
  sound: {
    cylinders: [{ at: 0, pipe: 0.56 }, { at: 60, pipe: 0.6 }, { at: 120, pipe: 0.56 }, { at: 180, pipe: 0.6 }, { at: 240, pipe: 0.56 }, { at: 300, pipe: 0.6 }, { at: 360, pipe: 0.56 }, { at: 420, pipe: 0.6 }, { at: 480, pipe: 0.56 }, { at: 540, pipe: 0.6 }, { at: 600, pipe: 0.56 }, { at: 660, pipe: 0.6 }],
    uneven: 0.05, jitter: 0.04, pipe: 2.2, tail: [0.18, 0.25, 0.33, 0.43], muffle: 0.28, cutoff: 3900, turbo: null, pops: 0.3, airbox: [[110, 2, 1.2], [240, 1.9, 1.2], [520, 1.6, 1], [980, 1.5, 0.7]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.209, 0.905, 0.0], pitch: 2 }, bumper: { eye: [1.842, 0.619, 0.0] }, tail: { eye: [-1.919, 1.235, 0.0] }, hood: { pitch: 7.5 } },

  // What the real one did, for test/check.mjs: 0-100 mph 6.3 s [ac]; 372 km/h on its limiter, 386 with the limiter raised for the record [wiki].
  published: { zeroTo160s: 6.3, topSpeedKmh: 372 },
};

// How the car is shown (its design: tools/cars/designs/claymore.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './claymore_damage.js';
export const LOOK = {
  model: './claymore_v12.glb',
  ghost: './cars/claymore_ghost.bin',
  driver: './driver/',
  seat: { tilt: 14, at: [0.17, -0.262, 0.37] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.359, z: 0.784, r: 0.322 },
  patch: { x: 4.63, z: 2.25, inner: [1.665, 0.61] },
  rear: [1.499, 2.169],
  screen: { length: 0.740, slope: 22.8, base: [1.02, 0.804, 0.0], top: [0.338, 1.091, 0.0], halfBase: 0.67, halfTop: 0.59 },
  cabin: { wheelAxis: [-0.98481, 0.17365, 0.0], dialAxis: [-0.99124, 0.13206, 0.0], dials: { rpm: 9000, speed: 400, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 90 },
  back: { eye: [-2.119, 0.7], half: 0.94 },
  badge: ["CLAYMORE", "V 12"],
  lamps: { head: { at: [1.793, 0.51, 0.596] }, rear: { at: [-2.053, 0.621, 0.548], behind: -2.159 }, front: { at: [1.702, 0.562, 0.694], wide: 0.90, ahead: 2.182 }, dome: { at: [0.049, 1.081, 0.0], box: [0.865, 0.16, 1.155, -0.94, 0.95] } },
};
