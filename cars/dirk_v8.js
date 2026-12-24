// The Dirk V8: light carbon mid-engined twin-turbo V8. Internal note only: its driving numbers come from one real car, the McLaren 720S (2017).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [evo]   evo.co.uk, 720S technical specs
//   [ency]  encycarpedia.com, 720S coupe (track, times, braking)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const DIRK_V8 = {
  name: 'Dirk V8',

  // ---- body ----
  mass: 1494,               // kg. 1,419 kg kerb [evo, ency] + 75 kg driver
  wheelbase: 2.67,          // m [ency]
  frontWeight: 0.42,        // 42:58 [estimate]
  cgHeight: 0.43,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.196,            // m [estimate]
  clearance: 0.11,          // m [estimate]
  track: 1.652,             // m: 1,674 front, 1,629 rear [ency]
  bodyHalf: { length: 2.272, width: 0.965, centre: 0 },  // half of 4543 x 1930 mm [estimate]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 44, springF: 29000, springR: 51000, damperF: 2200, damperR: 3600, tyre: 260000.00000000003, tyreDamp: 100, pitchInertia: 2520, rollInertia: 540 },

  // ---- engine: 4 litres ----
  idleRpm: 850,             // [estimate]
  redline: 8100,            // power peaks at 7,500 [evo]; it revs a little on [estimate]
  // Full-throttle torque (rpm, Nm). Published: 568 lb-ft = 770 Nm at 5,500 and 710 bhp (529 kW) at 7,500 = 674 Nm [evo]; its turbos wake late; the rest
  // [estimate].
  torqueCurve: [
    [850, 260], [2000, 480], [3000, 640], [4000, 715], [5500, 770], [6500, 735], [7000, 710],
    [7500, 674], [8100, 610],
  ],
  engineBrakeNm: 64,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: [estimate: no sheet found; seventh is set by the published top speed].
  gears: [3.98, 2.61, 1.91, 1.48, 1.16, 0.91, 0.69],
  reverse: 2.8,             // [estimate]
  finalDrive: 3.31,         // [estimate]
  shiftTime: 0.05,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 1120,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.21,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 64,        // [estimate]

  // ---- tyres: 245/35 R19 front, 305/30 R20 rear [ency] ----
  wheelRadius: 0.346,       // m, the driven wheels', from the size
  tyreWidth: 0.275,         // m, the middle of the two
  gripStatic: 1.08,         // [estimate: its tyres and its age]
  gripSliding: 0.93,        // [estimate]
  longGripFactor: 1.22,     // [tuned: 100-0 in 29 m]
  driveGripFactor: 1.34,    // how much harder than it corners a tyre may push off [tuned: 0-100 2.9 s]
  rearTyreShare: 0.527,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 390 mm front, 380 mm rear, carbon ceramic [estimate] ----
  brakeMaxG: 1.5,           // [estimate]; the tyres give up first
  brakeFront: 0.58,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.75,           // m^2: Cd 0.33 x about 1.98 m2 [estimate] = 0.65; [tuned: 341 km/h]
  downforce: { front: 0.16, rear: 0.34 },  // m^2: about 30 and 65 kg at 200 km/h; [estimate: its kind and its wing]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.1 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A flat-plane V8 behind two big turbos: flat and hard, with a whistle and a hiss on top.
  sound: {
    cylinders: [{ at: 0, pipe: 0.36 }, { at: 90, pipe: 0.44 }, { at: 180, pipe: 0.36 }, { at: 270, pipe: 0.44 }, { at: 360, pipe: 0.36 }, { at: 450, pipe: 0.44 }, { at: 540, pipe: 0.36 }, { at: 630, pipe: 0.44 }],
    uneven: 0.08, jitter: 0.05, pipe: 2, tail: [0.18, 0.25, 0.33, 0.42], muffle: 0.38, cutoff: 2700, turbo: { shaft: 160000, whistle: 0.7, up: 0.42, down: 0.8, from: 2000, full: 3800, vent: 0.8, flutter: 0.2 }, pops: 0.4,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.223, 0.951, -0.35], pitch: 2 }, bumper: { eye: [1.975, 0.607, 0.0] }, tail: { eye: [-2.042, 1.291, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 2.9 s, 0-200 7.8 s, 100-0 29 m [ency]; 341 km/h (maker).
  published: { zeroTo100s: 2.9, brake100m: 29, topSpeedKmh: 341 },
};

// How the car is shown (its design: tools/cars/designs/dirk.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './dirk_damage.js';
export const LOOK = {
  model: './dirk_v8.glb',
  ghost: './cars/dirk_ghost.bin',
  driver: './driver/',
  seat: { tilt: 12, at: [0.135, -0.222, 0.02] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.335, z: 0.837, r: 0.327 },
  patch: { x: 4.88, z: 2.36, inner: [1.79, 0.665] },
  rear: [1.475, 2.292],
  screen: { length: 0.892, slope: 21.9, base: [1.016, 0.807, 0.0], top: [0.188, 1.14, 0.0], halfBase: 0.63, halfTop: 0.63 },
  cabin: { paddles: true, wheelAxis: [-0.97815, 0.20791, 0.0], dialAxis: [-0.98603, 0.16657, 0.0], dials: { rpm: 9000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 72 },
  back: { eye: [-2.242, 0.662], half: 0.99 },
  badge: ["DIRK", "V 8"],
  lamps: { head: { at: [1.8, 0.585, 0.673] }, rear: { at: [-2.194, 0.801, 0.514], behind: -2.282 }, front: { at: [1.707, 0.646, 0.768], wide: 0.95, ahead: 2.315 }, dome: { at: [0.012, 1.122, 0.0], box: [0.775, 0.165, 1.211, -0.635, 1.005] } },
};
