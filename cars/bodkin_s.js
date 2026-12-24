// The Bodkin S: very light mid-engined track car. Internal note only: its driving numbers come from one real car, the Lotus Exige Cup 260 (2009).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ucp]   uniquecarsandparts.com.au, 2009 Exige Cup 260
//   [sel]   wiki.seloc.org, Toyota gearboxes (C64)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const BODKIN_S = {
  name: 'Bodkin S',

  // ---- body ----
  mass: 965,                // kg. 890 kg kerb [ucp] + 75 kg driver
  wheelbase: 2.3,           // m [ucp]
  frontWeight: 0.38,        // 38:62 [ucp]
  cgHeight: 0.44,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.163,            // m [ucp]
  clearance: 0.13,          // m [estimate]
  track: 1.482,             // m: 1,457 front, 1,507 rear [ucp]
  bodyHalf: { length: 1.899, width: 0.864, centre: 0 },  // half of 3797 x 1727 mm [ucp]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 30, springF: 16000, springR: 35000, damperF: 1300, damperR: 2500, tyre: 210000.00000000003, tyreDamp: 100, pitchInertia: 1170, rollInertia: 280 },

  // ---- engine: 1.8 litres ----
  idleRpm: 950,             // [estimate]
  redline: 8500,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 236 Nm at 6,000 and 191 kW at 8,000 = 228 Nm [ucp]; the rest [estimate].
  torqueCurve: [
    [950, 110], [2000, 170], [3000, 195], [4000, 212], [5000, 228], [6000, 236], [7000, 234],
    [8000, 228], [8500, 212],
  ],
  engineBrakeNm: 29,        // [estimate: by its size]
  drivetrainEfficiency: 0.83,  // [tuned: 0-100 4.3 s]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [sel].
  gears: [3.166, 2.05, 1.481, 1.166, 0.916, 0.815],
  reverse: 3.25,            // [sel]
  finalDrive: 4.529,        // [sel, ucp]
  shiftTime: 0.2,           // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 340,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.17,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 40,        // [estimate]

  // ---- tyres: 195/50 R16 front, 225/45 R17 rear [ucp] ----
  wheelRadius: 0.317,       // m, the driven wheels', from the size
  tyreWidth: 0.21,          // m, the middle of the two
  gripStatic: 1.1,          // [estimate: its tyres and its age]
  gripSliding: 0.95,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  rearTyreShare: 0.518,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 308 mm front, 282 mm rear [ucp] ----
  brakeMaxG: 1.3,           // [estimate]; the tyres give up first
  brakeFront: 0.57,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.74,           // m^2: Cd 0.43 x about 1.71 m2 [estimate]
  downforce: { front: 0.1, rear: 0.21 },  // m^2: about 20 and 40 kg at 200 km/h; [estimate: its kind and its wing]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 25,          // from its turning circle, 10.8 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A small four right behind your ears, with a supercharger that whines with the revs (here a turbo that answers at once).
  sound: {
    cylinders: [{ at: 0, pipe: 0.52 }, { at: 180, pipe: 0.55 }, { at: 360, pipe: 0.53 }, { at: 540, pipe: 0.57 }],
    uneven: 0.07, jitter: 0.06, pipe: 1.6, tail: [0.16, 0.22, 0.3], muffle: 0.28, cutoff: 3900, turbo: { shaft: 62000, whistle: 0.8, up: 0.08, down: 0.1, from: 1000, full: 7000, vent: 0.15, flutter: 0 }, pops: 0.35, airbox: [[150, 1.9, 1], [340, 1.8, 1.2], [760, 1.6, 1.1], [1400, 1.5, 0.7]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.283, 0.932, -0.34], pitch: 2 }, bumper: { eye: [1.598, 0.6, 0.0] }, tail: { eye: [-1.703, 1.258, 0.0] }, hood: { pitch: 9.5 } },

  // What the real one did, for test/check.mjs: 0-60 mph 4.1 s = about 4.3 to 100; 245 km/h [ucp].
  published: { zeroTo100s: 4.3, topSpeedKmh: 245 },
};

// How the car is shown (its design: tools/cars/designs/bodkin.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './bodkin_damage.js';
export const LOOK = {
  model: './bodkin_s.glb',
  ghost: './cars/bodkin_ghost.bin',
  driver: './driver/',
  seat: { tilt: 13, at: [0.085, -0.238, 0.03] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.150, z: 0.729, r: 0.301 },
  patch: { x: 4.14, z: 2.16, inner: [1.42, 0.565] },
  rear: [1.29, 1.953],
  screen: { length: 0.850, slope: 23.7, base: [0.983, 0.776, 0.0], top: [0.205, 1.118, 0.0], halfBase: 0.60, halfTop: 0.53 },
  cabin: { wheelAxis: [-0.98163, 0.19081, 0.0], dialAxis: [-0.98879, 0.14934, 0.0], dials: { rpm: 10000, speed: 300, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 40 },
  back: { eye: [-1.903, 0.736], half: 0.89 },
  badge: ["BODKIN", "S"],
  lamps: { head: { at: [1.51, 0.585, 0.58] }, rear: { at: [-1.781, 0.66, 0.595], behind: -1.943 }, front: { at: [1.477, 0.595, 0.638], wide: 0.85, ahead: 1.938 }, dome: { at: [-0.037, 1.109, 0.0], box: [0.715, 0.16, 1.178, -0.61, 0.904] } },
};
