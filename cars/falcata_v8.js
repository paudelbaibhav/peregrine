// The Falcata V8: mid-engined, rear-drive twin-turbo V8 supercar. Internal note only: its driving numbers come from one real car, the Ferrari 488 GTB (2015 to 2019).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ams]   auto-motor-und-sport.de data page, 488 GTB test 11/2015
//   [fl]    fastestlaps.com/models/ferrari-488-gtb
//   [us]    ultimatespecs.com, 488 GTB
//   [ac]    Autocar 488 GTB road test, autocar.co.uk/node/102745
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const FALCATA_V8 = {
  name: 'Falcata V8',

  // ---- body ----
  mass: 1550,               // kg. 1,475 kg kerb [us] + 75 kg driver
  wheelbase: 2.65,          // m [ams]
  frontWeight: 0.415,       // 41.5:58.5 [estimate: usual for a mid V8]
  cgHeight: 0.45,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.213,            // m [ams]
  clearance: 0.12,          // m [estimate]
  track: 1.663,             // m: 1,679 front, 1,647 rear [ams]
  bodyHalf: { length: 2.284, width: 0.976, centre: 0 },  // half of 4568 x 1952 mm [ams]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 45, springF: 30000, springR: 53000, damperF: 2300, damperR: 3700, tyre: 270000, tyreDamp: 100, pitchInertia: 2560, rollInertia: 570 },

  // ---- engine: 3.9 litres ----
  idleRpm: 850,             // [estimate]
  redline: 8000,            // [ac]
  // Full-throttle torque (rpm, Nm). Published: 760 Nm from 3,000 and 670 PS (492 kW) at 8,000 = 587 Nm [ams, ac]; between them [estimate].
  torqueCurve: [
    [850, 260], [1500, 430], [2000, 600], [2500, 700], [3000, 760], [5000, 760], [6000, 730],
    [6500, 700], [7200, 645], [8000, 587],
  ],
  engineBrakeNm: 62,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: [ams].
  gears: [3.33, 2.29, 1.73, 1.37, 1.11, 0.88, 0.64],
  reverse: 2.98,            // [ams]
  finalDrive: 4.38,         // [ams]
  shiftTime: 0.05,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 1100,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.21,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 62,        // [estimate]

  // ---- tyres: 245/35 R20 front, 305/30 R20 rear [ams] ----
  wheelRadius: 0.346,       // m, the driven wheels', from the size
  tyreWidth: 0.275,         // m, the middle of the two
  gripStatic: 1.02,         // [tuned: 1.02 g on the circle]
  gripSliding: 0.88,        // [estimate]
  longGripFactor: 1.24,     // [tuned: 100-0 in 30 m]
  driveGripFactor: 1.36,    // how much harder than it corners a tyre may push off [tuned: 0-100 3 s]
  rearTyreShare: 0.527,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 398 mm front, 360 mm rear, carbon ceramic [ams] ----
  brakeMaxG: 1.45,          // [estimate]; the tyres give up first
  brakeFront: 0.58,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.86,           // m^2: Cd 0.33 [estimate] x about 2.03 m2 [estimate: size] = 0.67; [tuned: 330 km/h]
  downforce: { front: 0.16, rear: 0.31 },  // m^2: about 30 and 60 kg at 200 km/h; the maker says 325 kg at 250 km/h; wind tunnels found half of such claims or less [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A flat-plane V8: the two banks fire in turn every 90 degrees, so it sings like two fours. Two turbos take the edge off.
  sound: {
    cylinders: [{ at: 0, pipe: 0.48 }, { at: 90, pipe: 0.52 }, { at: 180, pipe: 0.48 }, { at: 270, pipe: 0.52 }, { at: 360, pipe: 0.48 }, { at: 450, pipe: 0.52 }, { at: 540, pipe: 0.48 }, { at: 630, pipe: 0.52 }],
    uneven: 0.06, jitter: 0.05, pipe: 2.5, tail: [0.19, 0.26, 0.35, 0.45], muffle: 0.36, cutoff: 3300, turbo: { shaft: 150000, whistle: 0.35, up: 0.3, down: 0.8, from: 1500, full: 3000, vent: 0.45, flutter: 0.1 }, pops: 0.45,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.238, 0.963, -0.35], pitch: 2 }, bumper: { eye: [1.986, 0.61, 0.0] }, tail: { eye: [-2.047, 1.308, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 3.0 s [us]; 100-0 30 m, 1.02 g [fl]; over 330 km/h (maker).
  published: { zeroTo100s: 3, brake100m: 30, skidpadG: [1.02, 1.02], topSpeedKmh: 330 },
};

// How the car is shown (its design: tools/cars/designs/falcata.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './falcata_damage.js';
export const LOOK = {
  model: './falcata_v8.glb',
  ghost: './cars/falcata_ghost.bin',
  driver: './driver/',
  seat: { tilt: 12, at: [0.12, -0.21, 0.02] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.325, z: 0.840, r: 0.340 },
  patch: { x: 4.91, z: 2.38, inner: [1.805, 0.675] },
  rear: [1.465, 2.297],
  screen: { length: 0.885, slope: 21.7, base: [1.036, 0.813, 0.0], top: [0.213, 1.139, 0.0], halfBase: 0.66, halfTop: 0.62 },
  cabin: { paddles: true, wheelAxis: [-0.97815, 0.20791, 0.0], dialAxis: [-0.98603, 0.16657, 0.0], dials: { rpm: 9000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 78 },
  back: { eye: [-2.247, 0.675], half: 1.01 },
  badge: ["FALCATA", "V 8"],
  lamps: { head: { at: [1.795, 0.615, 0.763] }, rear: { at: [-2.124, 0.732, 0.731], behind: -2.287 }, front: { at: [1.684, 0.703, 0.831], wide: 0.97, ahead: 2.326 }, dome: { at: [-0.003, 1.134, 0.0], box: [0.76, 0.177, 1.228, -0.65, 1.016] } },
};
