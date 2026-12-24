// The Bowie V8: front-engined American V8 coupe. Internal note only: its driving numbers come from one real car, the Ford Mustang Shelby GT350 (2016).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ford]  maker's technical specifications, GT350, media.ford.com, 08/2015
//   [cd]    Car and Driver test, 2017 GT350 (autos.yahoo.com)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const BOWIE_V8 = {
  name: 'Bowie V8',

  // ---- body ----
  mass: 1801,               // kg. 3,806 lb tested [cd] + 75 kg driver
  wheelbase: 2.72,          // m [ford]
  frontWeight: 0.54,        // 54:46 [estimate: usual for this car]
  cgHeight: 0.51,           // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.377,            // m [ford]
  clearance: 0.12,          // m [estimate]
  track: 1.613,             // m: 1,608 front, 1,618 rear [ford]
  bodyHalf: { length: 2.399, width: 0.964, centre: 0 },  // half of 4798 x 1928 mm [ford]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 46, springF: 42000, springR: 42000, damperF: 3400, damperR: 3100, tyre: 290000, tyreDamp: 100, pitchInertia: 3210, rollInertia: 620 },

  // ---- engine: 5.2 litres ----
  idleRpm: 800,             // [estimate]
  redline: 8250,            // power peaks at 7,500 [ford]; it revs on to 8,250 [estimate]
  // Full-throttle torque (rpm, Nm). Published: 429 lb-ft = 582 Nm at 4,750 and 526 hp (392 kW) at 7,500 = 499 Nm [ford]; the rest [estimate].
  torqueCurve: [
    [800, 270], [1500, 380], [2500, 480], [3500, 555], [4750, 582], [6000, 555], [7000, 520],
    [7500, 499], [8250, 430],
  ],
  engineBrakeNm: 73,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [ford].
  gears: [3.253, 2.233, 1.611, 1.243, 1, 0.629],
  reverse: 2.95,            // [estimate]
  finalDrive: 3.73,         // [ford]
  shiftTime: 0.25,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 840,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.2,       // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 83,        // [estimate]

  // ---- tyres: 295/35 R19 front, 305/35 R19 rear [ford] ----
  wheelRadius: 0.348,       // m, the driven wheels', from the size
  tyreWidth: 0.3,           // m, the middle of the two
  gripStatic: 1.03,         // [tuned: 1.02 g on the circle]
  gripSliding: 0.89,        // [estimate]
  longGripFactor: 1.03,     // [tuned: 100-0 in 36.7 m]
  driveGripFactor: 1.19,    // how much harder than it corners a tyre may push off [tuned: 0-100 4.5 s]
  rearTyreShare: 0.504,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 394 mm front, 380 mm rear [ford] ----
  brakeMaxG: 1.3,           // [estimate]; the tyres give up first
  brakeFront: 0.72,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.86,           // m^2: Cd 0.38 x about 2.26 m2 [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.3 m 40.4 ft [ford], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A big V8 with a flat crank but headers of unequal length: it barks and burbles, and pops when you lift.
  sound: {
    cylinders: [{ at: 0, pipe: 0.5 }, { at: 90, pipe: 0.72 }, { at: 180, pipe: 0.56 }, { at: 270, pipe: 0.84 }, { at: 360, pipe: 0.5 }, { at: 450, pipe: 0.72 }, { at: 540, pipe: 0.6 }, { at: 630, pipe: 0.8 }],
    uneven: 0.13, jitter: 0.07, pipe: 3.6, tail: [0.26, 0.36, 0.5, 0.66], muffle: 0.34, cutoff: 3000, turbo: null, pops: 0.6, airbox: [[85, 1.8, 1.1], [190, 1.8, 0.9], [420, 1.6, 0.8], [820, 1.5, 0.5]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.33, 1.112, -0.35], pitch: 2 }, bumper: { eye: [2.074, 0.956, 0.0] }, tail: { eye: [-2.173, 1.472, 0.0] } },

  // What the real one did, for test/check.mjs: 0-60 mph 4.2 s = about 4.5 to 100; 70-0 mph in 153 ft = 36.7 m from 100; 1.02 g [cd].
  published: { zeroTo100s: 4.5, brake100m: 36.7, skidpadG: [1.02, 1.02] },
};

// How the car is shown (its design: tools/cars/designs/bowie.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './bowie_damage.js';
export const LOOK = {
  model: './bowie_v8.glb',
  ghost: './cars/bowie_ghost.bin',
  driver: './driver/',
  seat: { tilt: 6, at: [-0.035, -0.075, 0.02] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.360, z: 0.804, r: 0.345 },
  patch: { x: 5.14, z: 2.36, inner: [1.92, 0.665] },
  rear: [1.5, 2.423],
  screen: { length: 0.667, slope: 24.4, base: [0.801, 1.029, 0.0], top: [0.193, 1.305, 0.0], halfBase: 0.71, halfTop: 0.61 },
  cabin: { wheelAxis: [-0.95106, 0.30902, 0.0], dialAxis: [-0.96322, 0.26873, 0.0], dials: { rpm: 9000, speed: 320, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 61 },
  back: { eye: [-2.373, 0.84], half: 0.99 },
  badge: ["BOWIE", "V 8"],
  lamps: { head: { at: [2.215, 0.708, 0.666] }, rear: { at: [-2.295, 0.882, 0.602], behind: -2.413 }, front: { at: [2.0, 0.723, 0.824], wide: 0.95, ahead: 2.414 }, dome: { at: [-0.157, 1.31, 0.0], box: [0.56, 0.312, 1.392, -0.955, 1.004] } },
};
