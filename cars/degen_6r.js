// The Degen 6R: rear-engined flat-six track coupe. Internal note only: its driving numbers come from one real car, the Porsche 911 GT3, 992 (2021 to 2024).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [pag]   maker's technical data sheet, PAG 992 911 GT3 PDK, media.porsche.com
//   [cd]    Car and Driver test, 2022 911 GT3 PDK (autos.yahoo.com)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const DEGEN_6R = {
  name: 'Degen 6R',

  // ---- body ----
  mass: 1510,               // kg. 1,435 kg DIN [pag] + 75 kg driver
  wheelbase: 2.457,         // m [pag]
  frontWeight: 0.395,       // 60.5 % on the rear wheels [cd]
  cgHeight: 0.46,           // m [estimate]
  yawInertiaFactor: 1,      // [estimate: the engine hangs out behind]
  height: 1.279,            // m [pag]
  clearance: 0.11,          // m [estimate]
  track: 1.577,             // m: 1,601 front, 1,553 rear [pag]
  bodyHalf: { length: 2.287, width: 0.926, centre: 0 },  // half of 4573 x 1852 mm [pag]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 40, springF: 28000, springR: 54000, damperF: 2200, damperR: 3800, tyre: 260000.00000000003, tyreDamp: 100, pitchInertia: 2110, rollInertia: 500 },

  // ---- engine: 4 litres ----
  idleRpm: 900,             // [estimate]
  redline: 9000,            // [pag]
  // Full-throttle torque (rpm, Nm). Published: 470 Nm at 6,100 and 375 kW at 8,400 = 426 Nm [pag]; the rest [estimate].
  torqueCurve: [
    [900, 200], [2000, 300], [3000, 360], [4000, 400], [5000, 440], [6100, 470], [7000, 460],
    [8000, 438], [8400, 426], [9000, 395],
  ],
  engineBrakeNm: 56,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: [pag].
  gears: [3.75, 2.38, 1.72, 1.34, 1.11, 0.96, 0.84],
  reverse: 3.42,            // [pag]
  finalDrive: 4.19,         // [pag]
  shiftTime: 0.05,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 680,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.18,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 64,        // [estimate]

  // ---- tyres: 255/35 R20 front, 315/30 R21 rear [pag] ----
  wheelRadius: 0.361,       // m, the driven wheels', from the size
  tyreWidth: 0.285,         // m, the middle of the two
  gripStatic: 1.09,         // [tuned: 1.11 g on the circle]
  gripSliding: 0.94,        // [estimate]
  longGripFactor: 1.09,     // [tuned: 100-0 in 31.9 m]
  driveGripFactor: 1.15,    // how much harder than it corners a tyre may push off [tuned: 0-100 3.4 s]
  rearTyreShare: 0.526,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 408 mm front, 380 mm rear [pag] ----
  brakeMaxG: 1.5,           // [estimate]; the tyres give up first
  brakeFront: 0.58,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.72,           // m^2: Cd 0.35 x 2.06 m2 [pag]
  downforce: { front: 0.18, rear: 0.42 },  // m^2: about 35 and 80 kg at 200 km/h; the maker says 150 kg at 200 km/h with the wing as delivered; taken a little lower [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 28,          // from its turning circle, 10.4 m [pag], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A flat six that breathes through six throttles, up to 9,000.
  sound: {
    cylinders: [{ at: 0, pipe: 0.44 }, { at: 120, pipe: 0.5 }, { at: 240, pipe: 0.44 }, { at: 360, pipe: 0.5 }, { at: 480, pipe: 0.44 }, { at: 600, pipe: 0.5 }],
    uneven: 0.09, jitter: 0.05, pipe: 2, tail: [0.18, 0.25, 0.34, 0.44], muffle: 0.32, cutoff: 3900, turbo: null, pops: 0.35, airbox: [[125, 1.8, 0.8], [290, 1.7, 1], [640, 1.5, 0.9], [1150, 1.4, 0.6]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.316, 1.031, -0.345], pitch: 2 }, bumper: { eye: [1.951, 0.781, 0.0] }, tail: { eye: [-2.067, 1.374, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 3.4 s, 318 km/h [pag]; 70-0 mph in 133 ft = 31.9 m from 100, 1.11 g [cd].
  published: { zeroTo100s: 3.4, brake100m: 31.9, skidpadG: [1.11, 1.11], topSpeedKmh: 318 },
};

// How the car is shown (its design: tools/cars/designs/degen.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './degen_damage.js';
export const LOOK = {
  model: './degen_6r.glb',
  ghost: './cars/degen_ghost.bin',
  driver: './driver/',
  seat: { tilt: 9, at: [0.01, -0.15, 0.025] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.228, z: 0.800, r: 0.343 },
  patch: { x: 4.91, z: 2.28, inner: [1.805, 0.625] },
  rear: [1.369, 2.317],
  screen: { length: 0.662, slope: 24.4, base: [0.886, 0.938, 0.0], top: [0.283, 1.212, 0.0], halfBase: 0.64, halfTop: 0.59 },
  cabin: { paddles: true, wheelAxis: [-0.96593, 0.25882, 0.0], dialAxis: [-0.97596, 0.21795, 0.0], dials: { rpm: 10000, speed: 340, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 64 },
  back: { eye: [-2.267, 0.666], half: 0.96 },
  badge: ["DEGEN", "6 R"],
  lamps: { head: { at: [1.886, 0.633, 0.64] }, rear: { at: [-2.145, 0.758, 0.675], behind: -2.307 }, front: { at: [1.937, 0.59, 0.667], wide: 0.92, ahead: 2.291 }, dome: { at: [-0.111, 1.219, 0.0], box: [0.635, 0.237, 1.294, -0.91, 0.966] } },
};
