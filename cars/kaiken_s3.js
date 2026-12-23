// The Kaiken S3: short modern turbo-six coupe. Internal note only: its driving numbers come from one real car, the Toyota GR Supra 3.0, A90 (2020, US).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [toy]   maker's press kit, pressroom.toyota.com (2020 Supra)
//   [uk]    media.toyota.co.uk, GR Supra technical specification
//   [cd]    Car and Driver test, 2020 Supra 3.0 (autos.yahoo.com)
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const KAIKEN_S3 = {
  name: 'Kaiken S3',

  // ---- body ----
  mass: 1605,               // kg. 3,372 lb tested [cd] + 75 kg driver
  wheelbase: 2.47,          // m [uk]
  frontWeight: 0.515,       // 51.5:48.5 [cd]
  cgHeight: 0.47,           // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.292,            // m [uk]
  clearance: 0.12,          // m [estimate]
  track: 1.592,             // m: 1,594 front, 1,589 rear [uk]
  bodyHalf: { length: 2.19, width: 0.927, centre: 0 },  // half of 4379 x 1854 mm [uk]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 41, springF: 35000, springR: 40000, damperF: 2900, damperR: 3000, tyre: 270000, tyreDamp: 100, pitchInertia: 2370, rollInertia: 540 },

  // ---- engine: 3 litres ----
  idleRpm: 700,             // [estimate]
  redline: 7000,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 365 lb-ft = 495 Nm from 1,600 to 4,500, 335 hp (250 kW) from 5,000 to 6,500 [toy, uk]; the ends [estimate].
  // Road tests found more than the maker says.
  torqueCurve: [
    [700, 180], [1200, 350], [1600, 495], [4500, 495], [5000, 478], [6000, 398], [6500, 367],
    [7000, 310],
  ],
  engineBrakeNm: 48,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 8 gears, automatic ----
  // Its ratios: [toy].
  gears: [5.25, 3.36, 2.172, 1.72, 1.316, 1, 0.822, 0.64],
  reverse: 3.712,           // [toy]
  finalDrive: 3.154,        // [toy]
  shiftTime: 0.12,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 720,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.19,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 48,        // [estimate]

  // ---- tyres: 255/35 R19 front, 275/35 R19 rear [toy, uk] ----
  wheelRadius: 0.338,       // m, the driven wheels', from the size
  tyreWidth: 0.265,         // m, the middle of the two
  gripStatic: 1.07,         // [tuned: 1.07 g on the circle]
  gripSliding: 0.92,        // [estimate]
  longGripFactor: 1.02,     // [tuned: 100-0 in 35.5 m]
  driveGripFactor: 1.37,    // how much harder than it corners a tyre may push off [tuned: 0-100 4.1 s]
  rearTyreShare: 0.509,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 348 mm front, 345 mm rear [uk] ----
  brakeMaxG: 1.35,          // [estimate]; the tyres give up first
  brakeFront: 0.7,          // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.59,           // m^2: Cd 0.29 x about 2.04 m2 [estimate]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 28,          // from its turning circle, 10.4 m turning radius 5.2 m [uk], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A straight six with one quick turbo: smooth, tight, and it crackles on the overrun.
  sound: {
    cylinders: [{ at: 0, pipe: 0.38 }, { at: 120, pipe: 0.41 }, { at: 240, pipe: 0.36 }, { at: 360, pipe: 0.38 }, { at: 480, pipe: 0.41 }, { at: 600, pipe: 0.36 }],
    uneven: 0.06, jitter: 0.05, pipe: 2.9, tail: [0.22, 0.3, 0.4, 0.52], muffle: 0.4, cutoff: 2900, turbo: { shaft: 165000, whistle: 0.45, up: 0.25, down: 0.7, from: 1100, full: 1700, vent: 0.6, flutter: 0.1 }, pops: 0.7,
  },

  // What the real one did, for test/check.mjs: 0-60 mph 3.8 s = about 4.1 to 100; 70-0 mph in 148 ft = 35.5 m from 100; 1.07 g [cd]. Held at 250 km/h by
  // its computer, here it is not.
  published: { zeroTo100s: 4.1, brake100m: 35.5, skidpadG: [1.07, 1.07] },
};
