// The Spadone V12: front-engined V12 grand tourer. Internal note only: its driving numbers come from one real car, the Ferrari 812 Superfast (2017).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ams]   auto-motor-und-sport.de, 812 Superfast data page
//   [mt]    Motor Trend first test, 2018 (luxuryautocollection.com)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const SPADONE_V12 = {
  name: 'Spadone V12',

  // ---- body ----
  mass: 1819,               // kg. 3,845 lb tested [mt] + 75 kg driver
  wheelbase: 2.72,          // m [ams]
  frontWeight: 0.47,        // 47:53 [estimate: engine behind the front axle, gearbox at the back]
  cgHeight: 0.47,           // m [estimate]
  yawInertiaFactor: 0.97,   // [estimate: engine behind the front axle, gearbox at the back]
  height: 1.276,            // m [ams]
  clearance: 0.12,          // m [estimate]
  track: 1.659,             // m: 1,672 front, 1,645 rear [ams]
  bodyHalf: { length: 2.329, width: 0.986, centre: 0 },  // half of 4657 x 1971 mm [ams]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 46, springF: 36000, springR: 50000, damperF: 3000, damperR: 3700, tyre: 290000, tyreDamp: 100, pitchInertia: 3250, rollInertia: 670 },

  // ---- engine: 6.5 litres ----
  idleRpm: 900,             // [estimate]
  redline: 8900,            // power peaks at 8,500 [ams]; the limiter at 8,900 [estimate]
  // Full-throttle torque (rpm, Nm). Published: 718 Nm at 7,000 and 588 kW at 8,500 = 661 Nm [ams]; the maker says 80 % of it from 3,500; the rest
  // [estimate].
  torqueCurve: [
    [900, 350], [2000, 500], [3500, 575], [5000, 640], [6000, 690], [7000, 718], [8000, 685],
    [8500, 661], [8900, 625],
  ],
  engineBrakeNm: 91,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: [ams].
  gears: [3.34, 2.29, 1.73, 1.37, 1.11, 0.9, 0.7],
  reverse: 2.98,            // [ams]
  finalDrive: 4.9,          // worked out: with it 340 km/h falls at the 8,500 rpm of the power peak
  shiftTime: 0.05,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 1040,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.23,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 104,       // [estimate]

  // ---- tyres: 275/35 R20 front, 315/35 R20 rear [estimate] ----
  wheelRadius: 0.364,       // m, the driven wheels', from the size
  tyreWidth: 0.295,         // m, the middle of the two
  gripStatic: 1.04,         // [estimate: its tyres and its age]
  gripSliding: 0.89,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  driveGripFactor: 1.47,    // how much harder than it corners a tyre may push off [tuned: 0-100 3 s]
  rearTyreShare: 0.517,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 398 mm front, 360 mm rear, carbon ceramic [estimate] ----
  brakeMaxG: 1.45,          // [estimate]; the tyres give up first
  brakeFront: 0.64,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.95,           // m^2: Cd 0.33 x about 2.16 m2 [estimate] = 0.71; [tuned: 340 km/h]
  downforce: { front: 0.06, rear: 0.12 },  // m^2: about 12 and 24 kg at 200 km/h; [estimate: its kind and its wing]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.4 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A V12 tuned for one clean, rising note; long pipes under the car round it off.
  sound: {
    cylinders: [{ at: 0, pipe: 0.52 }, { at: 60, pipe: 0.55 }, { at: 120, pipe: 0.52 }, { at: 180, pipe: 0.55 }, { at: 240, pipe: 0.52 }, { at: 300, pipe: 0.55 }, { at: 360, pipe: 0.52 }, { at: 420, pipe: 0.55 }, { at: 480, pipe: 0.52 }, { at: 540, pipe: 0.55 }, { at: 600, pipe: 0.52 }, { at: 660, pipe: 0.55 }],
    uneven: 0.04, jitter: 0.03, pipe: 3, tail: [0.19, 0.26, 0.36, 0.46], muffle: 0.34, cutoff: 4000, turbo: null, pops: 0.35, airbox: [[130, 1.9, 0.9], [300, 1.8, 1.1], [660, 1.6, 1], [1200, 1.5, 0.7]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.502, 1.019, -0.35], pitch: 2 }, bumper: { eye: [2.019, 0.788, 0.0] }, tail: { eye: [-2.118, 1.371, 0.0] } },

  // What the real one did, for test/check.mjs: 0-60 mph 2.8 s [mt] = 3.0 to 100; 340 km/h (maker).
  published: { zeroTo100s: 3, topSpeedKmh: 340 },
};

// How the car is shown (its design: tools/cars/designs/spadone.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './spadone_damage.js';
export const LOOK = {
  model: './spadone_v12.glb',
  ghost: './cars/spadone_ghost.bin',
  driver: './driver/',
  seat: { tilt: 10, at: [-0.165, -0.16, 0.02] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.360, z: 0.836, r: 0.350 },
  patch: { x: 5.0, z: 2.4, inner: [1.85, 0.685] },
  rear: [1.5, 2.368],
  screen: { length: 0.665, slope: 22.8, base: [0.641, 0.955, 0.0], top: [0.028, 1.212, 0.0], halfBase: 0.70, halfTop: 0.63 },
  cabin: { paddles: true, wheelAxis: [-0.9703, 0.24192, 0.0], dialAxis: [-0.97962, 0.20088, 0.0], dials: { rpm: 10000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 92 },
  back: { eye: [-2.318, 0.8], half: 1.02 },
  badge: ["SPADONE", "V 12"],
  lamps: { head: { at: [1.95, 0.641, 0.731] }, rear: { at: [-2.242, 0.828, 0.617], behind: -2.358 }, front: { at: [1.865, 0.713, 0.798], wide: 0.98, ahead: 2.359 }, dome: { at: [-0.287, 1.21, 0.0], box: [0.395, 0.227, 1.291, -0.939, 1.026] } },
};
