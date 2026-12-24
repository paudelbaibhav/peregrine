// The Kodachi R6: 1990s all-wheel-drive twin-turbo straight six. Internal note only: its driving numbers come from one real car, the Nissan Skyline GT-R V-Spec, R34 (1999).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [jb]    jbskyline.net/r34/gtr/specs
//   [az]    autozine.org, Skyline GT-R (Autocar's times, real power)
//   [wiki]  en.wikipedia.org/wiki/Nissan_Skyline_GT-R
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const KODACHI_R6 = {
  name: 'Kodachi R6',

  // ---- body ----
  mass: 1635,               // kg. 1,560 kg [jb, az] + 75 kg driver
  wheelbase: 2.665,         // m [jb]
  frontWeight: 0.55,        // 55:45 [estimate]
  cgHeight: 0.5,            // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.36,             // m [jb]
  clearance: 0.13,          // m [estimate]
  track: 1.485,             // m: 1,480 front, 1,490 rear [jb]
  bodyHalf: { length: 2.3, width: 0.893, centre: 0 },  // half of 4600 x 1785 mm [jb]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 41, springF: 39000, springR: 38000, damperF: 3200, damperR: 2800, tyre: 280000, tyreDamp: 100, pitchInertia: 2790, rollInertia: 480 },

  // ---- engine: 2.6 litres ----
  idleRpm: 950,             // [estimate]
  redline: 8000,            // [jb]
  // Full-throttle torque (rpm, Nm). Published: 397 Nm at 4,400 and 280 hp at 6,800; its makers owned up to about 330 (243 kW) [jb, az] = 341 Nm, which is
  // what the times fit; the rest [estimate].
  torqueCurve: [
    [950, 160], [2000, 230], [3000, 310], [3800, 375], [4400, 397], [5500, 385], [6300, 365],
    [6800, 341], [7400, 300], [8000, 250],
  ],
  engineBrakeNm: 42,        // [estimate: by its size]
  drivetrainEfficiency: 0.82,  // [estimate: all-wheel drive loses more than rear drive]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [jb].
  gears: [3.83, 2.36, 1.69, 1.31, 1, 0.79],
  reverse: 3.28,            // [estimate]
  finalDrive: 3.55,         // [jb]
  shiftTime: 0.25,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 580,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.18,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 42,        // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.2,     // the rear wheels first; a clutch sends up to half to the front when they slip [estimate of its working mean]
  viscousTransfer: 0.85,    // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 245/40 R18 front, 245/40 R18 rear [az] ----
  wheelRadius: 0.327,       // m, the driven wheels', from the size
  tyreWidth: 0.245,         // m, the middle of the two
  gripStatic: 0.98,         // [estimate: its tyres and its age]
  gripSliding: 0.84,        // [estimate]
  longGripFactor: 1.02,     // [tuned: 100-0 in 39.3 m]
  peakSlipDeg: 7,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 324 mm front, 300 mm rear [estimate] ----
  brakeMaxG: 1.2,           // [estimate]; the tyres give up first
  brakeFront: 0.72,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // the real one has none; the game gives it to every car, and T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.69,           // m^2: Cd 0.34 x about 2.04 m2 [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 28,          // from its turning circle, 11.2 m [jb], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A small straight six that lives above 4,000: a metallic, climbing note, turbos that chirp when you lift.
  sound: {
    cylinders: [{ at: 0, pipe: 0.46 }, { at: 120, pipe: 0.5 }, { at: 240, pipe: 0.44 }, { at: 360, pipe: 0.46 }, { at: 480, pipe: 0.5 }, { at: 600, pipe: 0.44 }],
    uneven: 0.07, jitter: 0.06, pipe: 3, tail: [0.21, 0.29, 0.39, 0.5], muffle: 0.36, cutoff: 3000, turbo: { shaft: 150000, whistle: 0.7, up: 0.5, down: 0.9, from: 2200, full: 4000, vent: 0.9, flutter: 0.5 }, pops: 0.35,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.354, 1.104, -0.34], pitch: 2 }, bumper: { eye: [1.98, 0.865, 0.0] }, tail: { eye: [-2.079, 1.455, 0.0] } },

  // What the real one did, for test/check.mjs: 0-60 mph 4.6 s (Autocar) [az] = about 4.9 to 100; 60-0 mph in 120 ft = 39.3 m from 100 [jb]. Held at 250
  // km/h by its computer, here it is not.
  published: { zeroTo100s: 4.9, brake100m: 39.3 },
};

// How the car is shown (its design: tools/cars/designs/kodachi.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './kodachi_damage.js';
export const LOOK = {
  model: './kodachi_r6.glb',
  ghost: './cars/kodachi_ghost.bin',
  driver: './driver/',
  seat: { tilt: 5, at: [-0.07, -0.085, 0.03] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.333, z: 0.740, r: 0.327 },
  patch: { x: 4.94, z: 2.22, inner: [1.82, 0.595] },
  rear: [1.473, 2.329],
  screen: { length: 0.698, slope: 27.2, base: [0.779, 0.97, 0.0], top: [0.158, 1.289, 0.0], halfBase: 0.65, halfTop: 0.56 },
  cabin: { wheelAxis: [-0.94552, 0.32557, 0.0], dialAxis: [-0.95838, 0.2855, 0.0], dials: { rpm: 10000, speed: 300, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 94, R: 84 }, window: { drop: 0.3 }, tank: 65 },
  back: { eye: [-2.279, 0.8], half: 0.92 },
  badge: ["KODACHI", "R 6"],
  lamps: { head: { at: [2.102, 0.664, 0.548] }, rear: { at: [-2.222, 0.797, 0.535], behind: -2.319 }, front: { at: [2.008, 0.673, 0.71], wide: 0.88, ahead: 2.320 }, dome: { at: [-0.192, 1.296, 0.0], box: [0.53, 0.302, 1.375, -0.949, 0.933] } },
};
