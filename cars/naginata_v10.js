// The Naginata V10: front-engined V10 that screams to 9,000. Internal note only: its driving numbers come from one real car, the Lexus LFA (2010).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [lex]   maker's specification, media.lexus.co.uk/lexus-lfa and the owner's data (manualslib.com 642868)
//   [ed]    Edmunds track test, 2012 LFA
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const NAGINATA_V10 = {
  name: 'Naginata V10',

  // ---- body ----
  mass: 1683,               // kg. 3,546 lb tested [ed] + 75 kg driver
  wheelbase: 2.605,         // m [lex]
  frontWeight: 0.49,        // 48:52 [lex], 50:50 as tested [ed]
  cgHeight: 0.45,           // m [estimate]
  yawInertiaFactor: 0.97,   // [estimate: engine behind the front axle, gearbox at the back]
  height: 1.22,             // m [lex]
  clearance: 0.115,         // m [estimate]
  track: 1.575,             // m: 1,580 front, 1,570 rear [lex]
  bodyHalf: { length: 2.253, width: 0.948, centre: 0 },  // half of 4505 x 1895 mm [lex]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, damped to four tenths ----
  ride: { unsprung: 42, springF: 35000, springR: 44000, damperF: 2900, damperR: 3300, tyre: 280000, tyreDamp: 100, pitchInertia: 2770, rollInertia: 550 },

  // ---- engine: 4.8 litres ----
  idleRpm: 900,             // [estimate]
  redline: 9000,            // [lex]
  // Full-throttle torque (rpm, Nm). Published: 480 Nm at 6,800 and 412 kW at 8,700 = 452 Nm [lex]; nine tenths of it from 3,700 on (maker); the rest
  // [estimate].
  torqueCurve: [
    [900, 220], [2000, 340], [3000, 400], [3700, 432], [5000, 460], [6800, 480], [7800, 472],
    [8700, 452], [9000, 430],
  ],
  engineBrakeNm: 67,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 6 gears, one clutch ----
  // Its ratios: [lex].
  gears: [3.231, 2.188, 1.609, 1.233, 0.97, 0.795],
  reverse: 3.587,           // [lex]
  finalDrive: 4.302,        // 3.417, after a gear of 1.259 in front of the gearbox [lex]
  shiftTime: 0.2,           // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 700,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.2,       // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 77,        // [estimate]

  // ---- tyres: 265/35 R20 front, 305/30 R20 rear [lex] ----
  wheelRadius: 0.346,       // m, the driven wheels', from the size
  tyreWidth: 0.285,         // m, the middle of the two
  gripStatic: 1.02,         // [tuned: 1.02 g on the circle]
  gripSliding: 0.88,        // [estimate]
  longGripFactor: 1.09,     // [tuned: 100-0 in 34.7 m]
  driveGripFactor: 1.29,    // how much harder than it corners a tyre may push off [tuned: 0-100 3.9 s]
  rearTyreShare: 0.518,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 6,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 390 mm front, 360 mm rear, carbon ceramic [lex] ----
  brakeMaxG: 1.4,           // [estimate]; the tyres give up first
  brakeFront: 0.66,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.74,           // m^2: Cd 0.31 [lex] x about 1.99 m2 [estimate: size] = 0.62; [tuned: 325 km/h]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 25,          // from its turning circle, 12.2 m turning radius 6.1 m [lex], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A 72 degree V10 that fires exactly every 72 degrees: no limp, one pure note like an old racing car.
  sound: {
    cylinders: [{ at: 0, pipe: 0.5 }, { at: 72, pipe: 0.5 }, { at: 144, pipe: 0.5 }, { at: 216, pipe: 0.5 }, { at: 288, pipe: 0.5 }, { at: 360, pipe: 0.5 }, { at: 432, pipe: 0.5 }, { at: 504, pipe: 0.5 }, { at: 576, pipe: 0.5 }, { at: 648, pipe: 0.5 }],
    uneven: 0.03, jitter: 0.03, pipe: 2.6, tail: [0.15, 0.21, 0.28, 0.36], muffle: 0.3, cutoff: 4900, turbo: null, pops: 0.3, airbox: [[160, 2, 0.9], [370, 2, 1.2], [780, 1.8, 1.2], [1500, 1.6, 0.8]],
  },

  // What the real one did, for test/check.mjs: 0-100 3.7 s, 325 km/h [lex]; 0-60 mph 3.9 s, 60-0 mph in 106 ft = 34.7 m from 100, 1.02 g [ed].
  published: { zeroTo100s: 3.9, brake100m: 34.7, skidpadG: [1.02, 1.02], topSpeedKmh: 325 },
};
