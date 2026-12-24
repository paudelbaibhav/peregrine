// The Tanto S6: 1990s straight-six turbo coupe. Internal note only: its driving numbers come from one real car, the Toyota Supra Turbo, A80 (1993, US).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [cd]    Car and Driver comparison test, 1993 (autos.yahoo.com)
//   [az]    autozine.org, Toyota Supra (weights, sizes, three magazines' tests)
//   [get]   Getrag V160 six-speed ratios as listed by owners (mkivsupra.net)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const TANTO_S6 = {
  name: 'Tanto S6',

  // ---- body ----
  mass: 1654,               // kg. 3,480 lb tested [cd] + 75 kg driver
  wheelbase: 2.55,          // m [az]
  frontWeight: 0.53,        // 53:47 [az]
  cgHeight: 0.49,           // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.28,             // m [az]
  clearance: 0.13,          // m [estimate]
  track: 1.523,             // m: 1,520 front, 1,525 rear [estimate]
  bodyHalf: { length: 2.255, width: 0.905, centre: 0 },  // half of 4510 x 1810 mm [az]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, softer for its age, damped to four tenths ----
  ride: { unsprung: 42, springF: 29000, springR: 31000, damperF: 2700, damperR: 2600, tyre: 240000.00000000003, tyreDamp: 100, pitchInertia: 2600, rollInertia: 510 },

  // ---- engine: 3 litres ----
  idleRpm: 700,             // [estimate]
  redline: 6800,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 315 lb-ft = 427 Nm, 320 hp (239 kW) at 5,600 = 407 Nm [az]; its two turbos come in one after the other,
  // hence the step past 3,500; the rest [estimate].
  torqueCurve: [
    [700, 170], [1500, 260], [2000, 320], [2500, 350], [3000, 375], [4000, 427], [4800, 420],
    [5600, 407], [6200, 375], [6800, 330],
  ],
  engineBrakeNm: 48,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [get].
  gears: [3.827, 2.36, 1.685, 1.312, 1, 0.793],
  reverse: 3.28,            // [get]
  finalDrive: 3.266,        // [get]
  shiftTime: 0.25,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 620,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.19,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 48,        // [estimate]

  // ---- tyres: 235/45 R17 front, 255/40 R17 rear [az] ----
  wheelRadius: 0.318,       // m, the driven wheels', from the size
  tyreWidth: 0.245,         // m, the middle of the two
  gripStatic: 0.96,         // [tuned: 0.95 g on the circle]
  gripSliding: 0.84,        // [estimate]
  longGripFactor: 1.06,     // [tuned: 100-0 in 38.4 m]
  driveGripFactor: 1.08,    // how much harder than it corners a tyre may push off [tuned: 0-100 5.5 s]
  rearTyreShare: 0.51,      // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 7.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 323 mm front, 324 mm rear [estimate] ----
  brakeMaxG: 1.25,          // [estimate]; the tyres give up first
  brakeFront: 0.72,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.64,           // m^2: Cd 0.32 x about 1.99 m2 [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 28,          // from its turning circle, 10.9 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A straight six: perfectly even, smooth and hollow, with a turbo you hear come in.
  sound: {
    cylinders: [{ at: 0, pipe: 0.55 }, { at: 120, pipe: 0.6 }, { at: 240, pipe: 0.52 }, { at: 360, pipe: 0.55 }, { at: 480, pipe: 0.6 }, { at: 600, pipe: 0.52 }],
    uneven: 0.08, jitter: 0.06, pipe: 3.5, tail: [0.25, 0.35, 0.47, 0.6], muffle: 0.42, cutoff: 2400, turbo: { shaft: 130000, whistle: 0.75, up: 0.55, down: 1, from: 1700, full: 4000, vent: 0.9, flutter: 0.35 }, pops: 0.25,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.401, 1.031, -0.345], pitch: 2 }, bumper: { eye: [1.945, 0.77, 0.0] }, tail: { eye: [-2.033, 1.375, 0.0] } },

  // What the real one did, for test/check.mjs: 0-60 mph 5.2 s [cd] = about 5.5 to 100; 70-0 mph in 160 ft = 38.4 m from 100, 0.95 g [cd]. The real one is
  // held at 250 km/h by its computer; this one is not.
  published: { zeroTo100s: 5.5, brake100m: 38.4, skidpadG: [0.95, 0.95] },
};

// How the car is shown (its design: tools/cars/designs/tanto.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './tanto_damage.js';
export const LOOK = {
  model: './tanto_s6.glb',
  ghost: './cars/tanto_ghost.bin',
  driver: './driver/',
  seat: { tilt: 9, at: [-0.075, -0.15, 0.025] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.275, z: 0.765, r: 0.322 },
  patch: { x: 4.85, z: 2.24, inner: [1.775, 0.605] },
  rear: [1.415, 2.283],
  screen: { length: 0.707, slope: 24.1, base: [0.779, 0.923, 0.0], top: [0.134, 1.212, 0.0], halfBase: 0.66, halfTop: 0.57 },
  cabin: { wheelAxis: [-0.96593, 0.25882, 0.0], dialAxis: [-0.97596, 0.21795, 0.0], dials: { rpm: 8000, speed: 300, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 96, R: 84 }, window: { drop: 0.3 }, tank: 70 },
  back: { eye: [-2.233, 0.73], half: 0.94 },
  badge: ["TANTO", "S 6"],
  lamps: { head: { at: [1.864, 0.612, 0.593] }, rear: { at: [-2.167, 0.754, 0.56], behind: -2.273 }, front: { at: [1.809, 0.651, 0.654], wide: 0.90, ahead: 2.285 }, dome: { at: [-0.197, 1.218, 0.0], box: [0.53, 0.237, 1.295, -0.9, 0.945] } },
};
