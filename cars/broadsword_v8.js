// The Broadsword V8: front-engined twin-turbo V8 sports car. Internal note only: its driving numbers come from one real car, the Aston Martin Vantage (2018).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ams]   auto-motor-und-sport.de, Vantage supertest data page, 08/2019
//   [ac]    Autocar, Vantage review
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const BROADSWORD_V8 = {
  name: 'Broadsword V8',

  // ---- body ----
  mass: 1705,               // kg. 1,530 kg dry, about 1,630 with fluids [estimate] + 75 kg driver
  wheelbase: 2.704,         // m [ams]
  frontWeight: 0.5,         // 50:50 (maker)
  cgHeight: 0.48,           // m [estimate]
  yawInertiaFactor: 0.97,   // [estimate: engine behind the front axle, gearbox at the back]
  height: 1.274,            // m [ams]
  clearance: 0.12,          // m [estimate]
  track: 1.64,              // m: [estimate]
  bodyHalf: { length: 2.233, width: 0.971, centre: 0 },  // half of 4465 x 1942 mm [ams]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 46, springF: 36000, springR: 44000, damperF: 3000, damperR: 3300, tyre: 280000, tyreDamp: 100, pitchInertia: 3020, rollInertia: 610 },

  // ---- engine: 4 litres ----
  idleRpm: 700,             // [estimate]
  redline: 7000,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 685 Nm from 2,000 and 375 kW at 6,000 = 597 Nm [ams]; the ends [estimate].
  torqueCurve: [
    [700, 300], [1500, 560], [2000, 685], [5000, 685], [5500, 645], [6000, 597], [6500, 545],
    [7000, 480],
  ],
  engineBrakeNm: 64,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 8 gears, automatic ----
  // Its ratios: [ams; the eighth, misprinted there, is 0.67 on every gearbox of this type].
  gears: [4.71, 3.14, 2.11, 1.67, 1.29, 1, 0.84, 0.67],
  reverse: 3.32,            // [ams]
  finalDrive: 2.93,         // [ams]
  shiftTime: 0.13,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 990,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.21,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 64,        // [estimate]

  // ---- tyres: 255/40 R20 front, 295/35 R20 rear [ams] ----
  wheelRadius: 0.357,       // m, the driven wheels', from the size
  tyreWidth: 0.275,         // m, the middle of the two
  gripStatic: 1.03,         // [estimate: its tyres and its age]
  gripSliding: 0.89,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  driveGripFactor: 1.34,    // how much harder than it corners a tyre may push off [tuned: 0-100 3.6 s]
  rearTyreShare: 0.518,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 400 mm front, 360 mm rear [ams] ----
  brakeMaxG: 1.35,          // [estimate]; the tyres give up first
  brakeFront: 0.67,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.75,           // m^2: Cd 0.35 x about 2.13 m2 [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.4 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A cross-plane V8 with its turbos between the banks: deep, woolly, with a burble and a rattle of pops.
  sound: {
    cylinders: [{ at: 0, pipe: 0.44 }, { at: 90, pipe: 0.62 }, { at: 180, pipe: 0.62 }, { at: 270, pipe: 0.44 }, { at: 360, pipe: 0.62 }, { at: 450, pipe: 0.44 }, { at: 540, pipe: 0.44 }, { at: 630, pipe: 0.62 }],
    uneven: 0.11, jitter: 0.06, pipe: 3.1, tail: [0.24, 0.33, 0.45, 0.6], muffle: 0.38, cutoff: 2600, turbo: { shaft: 150000, whistle: 0.3, up: 0.28, down: 0.8, from: 1300, full: 2000, vent: 0.4, flutter: 0.1 }, pops: 0.75,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.482, 1.021, -0.35], pitch: 2 }, bumper: { eye: [1.912, 0.831, 0.0] }, tail: { eye: [-2.039, 1.369, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 3.6 s, 314 km/h (195 mph) (maker).
  published: { zeroTo100s: 3.6, topSpeedKmh: 314 },
};

// How the car is shown (its design: tools/cars/designs/broadsword.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './broadsword_damage.js';
export const LOOK = {
  model: './broadsword_v8.glb',
  ghost: './cars/broadsword_ghost.bin',
  driver: './driver/',
  seat: { tilt: 10, at: [-0.145, -0.158, 0.02] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.352, z: 0.820, r: 0.356 },
  patch: { x: 4.81, z: 2.37, inner: [1.755, 0.67] },
  rear: [1.492, 2.289],
  screen: { length: 0.662, slope: 22.7, base: [0.679, 0.954, 0.0], top: [0.069, 1.21, 0.0], halfBase: 0.70, halfTop: 0.62 },
  cabin: { paddles: true, wheelAxis: [-0.9703, 0.24192, 0.0], dialAxis: [-0.97962, 0.20088, 0.0], dials: { rpm: 8000, speed: 340, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 96, R: 84 }, window: { drop: 0.3 }, tank: 73 },
  back: { eye: [-2.239, 0.79], half: 1.00 },
  badge: ["BROADSWORD", "V 8"],
  lamps: { head: { at: [1.897, 0.647, 0.69] }, rear: { at: [-2.192, 0.9, 0.336], behind: -2.279 }, front: { at: [1.83, 0.693, 0.759], wide: 0.96, ahead: 2.252 }, dome: { at: [-0.267, 1.212, 0.0], box: [0.455, 0.229, 1.289, -0.938, 1.011] } },
};
