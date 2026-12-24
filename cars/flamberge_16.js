// The Flamberge 16: four-turbo, sixteen-cylinder, all-wheel-drive hypercar. Internal note only: its driving numbers come from one real car, the Bugatti Chiron (2016).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [bug]   maker's specification, bugattirevue.com/revue56/chiron-specs-uk.pdf
//   [gear]  speeds in the gears from the maker's sheet of the later Super Sport (s3.observador.pt)
//   [ams]   auto-motor-und-sport.de, Chiron data page (track)
//   [az]    autozine.org (0-100 mph 4.4 s, Car and Driver)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const FLAMBERGE_16 = {
  name: 'Flamberge 16',

  // ---- body ----
  mass: 2070,               // kg. 1,995 kg DIN [bug] + 75 kg driver
  wheelbase: 2.711,         // m [bug]
  frontWeight: 0.43,        // 43:57 [estimate]
  cgHeight: 0.47,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.212,            // m [bug]
  clearance: 0.115,         // m [estimate]
  track: 1.705,             // m: 1,749 front, 1,661 rear [ams]
  bodyHalf: { length: 2.272, width: 1.019, centre: 0 },  // half of 4544 x 2038 mm [bug]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 46, springF: 43000, springR: 71000, damperF: 3300, damperR: 5000, tyre: 320000, tyreDamp: 100, pitchInertia: 3620, rollInertia: 800 },

  // ---- engine: 8 litres ----
  idleRpm: 750,             // [estimate]
  redline: 6900,            // power peaks at 6,700 [bug]; the limiter a little above [estimate]
  // Full-throttle torque (rpm, Nm). Published: 1,600 Nm from 2,000 to 6,000 and 1,103 kW at 6,700 = 1,572 Nm [bug]; below 2,000 [estimate].
  torqueCurve: [
    [750, 600], [1500, 1150], [2000, 1600], [6000, 1600], [6700, 1572], [6900, 1480],
  ],
  engineBrakeNm: 128,       // [estimate: by its size]
  drivetrainEfficiency: 0.82,  // [estimate: all-wheel drive loses more than rear drive]

  // ---- gearbox: 7 gears, two clutches ----
  // Its ratios: worked out from the speeds in the gears, 100, 160, 210, 280, 340 and 415 km/h [gear], and the published 420 km/h in seventh [bug].
  gears: [3.47, 2.17, 1.65, 1.24, 1.02, 0.836, 0.765],
  reverse: 3.2,             // [estimate]
  finalDrive: 2.66,         // [estimate: it goes with the ratios above]
  shiftTime: 0.08,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 2320,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.29,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 128,       // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.4,     // [estimate: a clutch shares it out all the time]
  viscousTransfer: 0.8,     // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 285/30 R20 front, 355/25 R21 rear [bug] ----
  wheelRadius: 0.355,       // m, the driven wheels', from the size
  tyreWidth: 0.32,          // m, the middle of the two
  gripStatic: 1.1,          // [estimate: its tyres and its age]
  gripSliding: 0.95,        // [estimate]
  longGripFactor: 1.12,     // [tuned: 100-0 in 31.3 m]
  driveGripFactor: 1.12,    // how much harder than it corners a tyre may push off [tuned: 0-100 2.5 s]
  rearTyreShare: 0.527,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 5.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 420 mm front, 400 mm rear, carbon ceramic [bug] ----
  brakeMaxG: 1.75,          // [estimate]; the tyres give up first
  brakeFront: 0.6,          // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.86,           // m^2: Cd 0.35 at top speed [bug] x 2.07 m2 [estimate] = 0.72; [tuned: 420 km/h]
  downforce: { front: 0.1, rear: 0.21 },  // m^2: about 20 and 40 kg at 200 km/h; [estimate: its kind and its wing]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 27,          // from its turning circle, 11.8 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // Sixteen cylinders are one deep, even roar; over it four turbos breathing in, and a sigh like a truck's when you lift.
  sound: {
    cylinders: [
      { at: 0, pipe: 0.42 }, { at: 45, pipe: 0.5 }, { at: 90, pipe: 0.46 }, { at: 135, pipe: 0.54 }, { at: 180, pipe: 0.42 }, { at: 225, pipe: 0.5 },
      { at: 270, pipe: 0.46 }, { at: 315, pipe: 0.54 }, { at: 360, pipe: 0.42 }, { at: 405, pipe: 0.5 }, { at: 450, pipe: 0.46 }, { at: 495, pipe: 0.54 },
      { at: 540, pipe: 0.42 }, { at: 585, pipe: 0.5 }, { at: 630, pipe: 0.46 }, { at: 675, pipe: 0.54 },
    ],
    uneven: 0.07, jitter: 0.04, pipe: 3, tail: [0.23, 0.32, 0.42, 0.55], muffle: 0.4, cutoff: 2100, turbo: { shaft: 120000, whistle: 0.85, up: 0.5, down: 1.2, from: 1200, full: 2300, vent: 1, flutter: 0.2 }, pops: 0.2,
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.228, 0.963, -0.355], pitch: 2 }, bumper: { eye: [1.969, 0.705, 0.0] }, tail: { eye: [-2.054, 1.307, 0.0] } },

  // What the real one did, for test/check.mjs: under 2.5 s to 100, 100-0 31.3 m, 420 km/h (held there on the road) [bug]. The 1.5 g the maker names needs
  // its wing's downforce, which the physics does not have.
  published: { zeroTo100s: 2.5, brake100m: 31.3, topSpeedKmh: 420 },
};

// How the car is shown (its design: tools/cars/designs/flamberge.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './flamberge_damage.js';
export const LOOK = {
  model: './flamberge_16.glb',
  ghost: './cars/flamberge_ghost.bin',
  driver: './driver/',
  seat: { tilt: 12, at: [0.13, -0.21, 0.015] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.355, z: 0.875, r: 0.340 },
  patch: { x: 4.88, z: 2.47, inner: [1.79, 0.72] },
  rear: [1.495, 2.304],
  screen: { length: 0.851, slope: 21.3, base: [1.061, 0.837, 0.0], top: [0.268, 1.146, 0.0], halfBase: 0.62, halfTop: 0.68 },
  cabin: { paddles: true, wheelAxis: [-0.97815, 0.20791, 0.0], dialAxis: [-0.98603, 0.16657, 0.0], dials: { rpm: 8000, speed: 480, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 100 },
  back: { eye: [-2.254, 0.585], half: 1.05 },
  badge: ["FLAMBERGE", "16"],
  lamps: { head: { at: [1.904, 0.616, 0.7] }, rear: { at: [-2.236, 0.777, 0.348], behind: -2.294 }, front: { at: [1.82, 0.647, 0.804], wide: 1.01, ahead: 2.309 }, dome: { at: [0.008, 1.141, 0.0], box: [0.785, 0.177, 1.227, -0.64, 1.059] } },
};
