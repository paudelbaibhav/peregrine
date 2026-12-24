// The Zweihander V12: big mid-engined, all-wheel-drive V12. Internal note only: its driving numbers come from one real car, the Lamborghini Aventador LP 700-4 (2011).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [lam]   maker's technical data sheet, LP 700-4, 2011 (autoblog.gr)
//   [ult]   lambocars.com, LP 780-4 (the same gearbox; ratios, braking)
//   [az]    autozeitung.de (times)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const ZWEIHANDER_V12 = {
  name: 'Zweihander V12',

  // ---- body ----
  mass: 1775,               // kg. 1,575 kg dry [lam] + 125 kg fuel, oil and water [lam: 90, 13 and 25 litres] + 75 kg driver
  wheelbase: 2.7,           // m [lam]
  frontWeight: 0.43,        // 43:57 [lam]
  cgHeight: 0.45,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.136,            // m [lam]
  clearance: 0.115,         // m [estimate]
  track: 1.71,              // m: 1,720 front, 1,700 rear [lam]
  bodyHalf: { length: 2.39, width: 1.015, centre: 0 },  // half of 4780 x 2030 mm [lam]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 46, springF: 36000, springR: 60000, damperF: 2800, damperR: 4200, tyre: 290000, tyreDamp: 100, pitchInertia: 3080, rollInertia: 690 },

  // ---- engine: 6.5 litres ----
  idleRpm: 900,             // [estimate]
  redline: 8350,            // power peaks at 8,250 [lam]; the limiter a little above [estimate]
  // Full-throttle torque (rpm, Nm). Published: 690 Nm at 5,500 and 515 kW at 8,250 = 596 Nm [lam]; the rest [estimate].
  torqueCurve: [
    [900, 350], [2000, 500], [3000, 570], [4000, 630], [5500, 690], [6500, 672], [7500, 632],
    [8250, 596], [8350, 580],
  ],
  engineBrakeNm: 91,        // [estimate: by its size]
  drivetrainEfficiency: 0.82,  // [estimate: all-wheel drive loses more than rear drive]

  // ---- gearbox: 7 gears, one clutch, hard shifts ----
  // Its ratios: [ult].
  gears: [3.909, 2.438, 1.81, 1.458, 1.185, 0.967, 0.844],
  reverse: 2.929,           // [ult]
  finalDrive: 3.756,        // rear 2.867, front 3.273 with its own gear [ult]. Times the gear between gearbox and rear axle, 1.31 [estimate]: with it 350 km/h falls at the power peak, as published
  shiftTime: 0.12,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 1000,        // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.23,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 104,       // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.3,     // [estimate: a clutch sends up to 60 % forward]
  viscousTransfer: 0.75,    // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 255/35 R19 front, 335/30 R20 rear [lam] ----
  wheelRadius: 0.355,       // m, the driven wheels', from the size
  tyreWidth: 0.295,         // m, the middle of the two
  gripStatic: 1.04,         // [estimate: its tyres and its age]
  gripSliding: 0.89,        // [estimate]
  longGripFactor: 1.24,     // [tuned: 100-0 in 30 m]
  driveGripFactor: 1.16,    // how much harder than it corners a tyre may push off [tuned: 0-100 2.9 s]
  rearTyreShare: 0.534,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 400 mm front, 380 mm rear, carbon ceramic [lam] ----
  brakeMaxG: 1.45,          // [estimate]; the tyres give up first
  brakeFront: 0.59,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.71,           // m^2: Cd 0.33 x about 2.02 m2 [estimate] = 0.67; [tuned: 350 km/h]
  downforce: { front: 0.06, rear: 0.15 },  // m^2: about 12 and 28 kg at 200 km/h; [estimate: its kind and its wing]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 26,          // from its turning circle, 12.5 m [lam], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A V12 with short, open pipes: a howl that climbs, and bangs when you lift.
  sound: {
    cylinders: [{ at: 0, pipe: 0.6 }, { at: 60, pipe: 0.68 }, { at: 120, pipe: 0.6 }, { at: 180, pipe: 0.68 }, { at: 240, pipe: 0.6 }, { at: 300, pipe: 0.68 }, { at: 360, pipe: 0.6 }, { at: 420, pipe: 0.68 }, { at: 480, pipe: 0.6 }, { at: 540, pipe: 0.68 }, { at: 600, pipe: 0.6 }, { at: 660, pipe: 0.68 }],
    uneven: 0.07, jitter: 0.05, pipe: 2, tail: [0.16, 0.22, 0.29, 0.38], muffle: 0.24, cutoff: 4400, turbo: null, pops: 0.75, airbox: [[120, 1.8, 0.9], [270, 1.7, 1.1], [600, 1.5, 1], [1100, 1.4, 0.7]],
  },

  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)
  views: { cockpit: { eye: [-0.209, 0.905, -0.355], pitch: 2 }, bumper: { eye: [2.093, 0.6, 0.0] }, tail: { eye: [-2.158, 1.231, 0.0] } },

  // What the real one did, for test/check.mjs: 0-100 2.9 s, 350 km/h [lam]; 100-0 30 m [ult].
  published: { zeroTo100s: 2.9, brake100m: 30, topSpeedKmh: 350 },
};

// How the car is shown (its design: tools/cars/designs/zweihander.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export { DAMAGE } from './zweihander_damage.js';
export const LOOK = {
  model: './zweihander_v12.glb',
  ghost: './cars/zweihander_ghost.bin',
  driver: './driver/',
  seat: { tilt: 14, at: [0.17, -0.262, 0.015] },  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: { x: 1.350, z: 0.860, r: 0.331 },
  patch: { x: 5.12, z: 2.46, inner: [1.91, 0.715] },
  rear: [1.49, 2.408],
  screen: { length: 0.855, slope: 18.5, base: [1.121, 0.798, 0.0], top: [0.31, 1.07, 0.0], halfBase: 0.65, halfTop: 0.62 },
  cabin: { paddles: true, wheelAxis: [-0.98481, 0.17365, 0.0], dialAxis: [-0.99124, 0.13206, 0.0], dials: { rpm: 10000, speed: 360, from: 225, sweep: 270 }, small: { from: 300, sweep: -150 },
    wipers: { L: 98, R: 84 }, window: { drop: 0.3 }, tank: 90 },
  back: { eye: [-2.358, 0.642], half: 1.04 },
  badge: ["ZWEIHANDER", "V 12"],
  lamps: { head: { at: [1.955, 0.549, 0.668] }, rear: { at: [-2.307, 0.772, 0.664], behind: -2.398 }, front: { at: [1.812, 0.629, 0.788], wide: 1.00, ahead: 2.433 }, dome: { at: [0.048, 1.063, 0.0], box: [0.84, 0.16, 1.151, -0.6, 1.055] } },
};
