// The Glaive V8: 1960s mid-engined endurance racer. Internal note only: its driving numbers come from one real car, the Ford GT40 Mk II (1966).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [ucp]   ultimatecarpage.com, GT40 Mk II specification
//   [sc]    supercars.net, 1966 GT40 Mark II
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const GLAIVE_V8 = {
  name: 'Glaive V8',

  // ---- body ----
  mass: 1282,               // kg. 1,207 kg [ucp] + 75 kg driver
  wheelbase: 2.413,         // m [ucp, sc]
  frontWeight: 0.38,        // 38:62 [estimate: the big engine sits far back]
  cgHeight: 0.42,           // m [estimate]
  yawInertiaFactor: 0.92,   // [estimate: the engine sits in the middle]
  height: 1.029,            // m [ucp]
  clearance: 0.1,           // m [estimate]
  track: 1.435,             // m: 1,448 front, 1,422 rear [ucp]
  bodyHalf: { length: 2.07, width: 0.889, centre: 0 },  // half of 4140 x 1778 mm [ucp]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.65 times a second in front and a little more behind, softer for its age, damped to four tenths ----
  ride: { unsprung: 39, springF: 17000, springR: 36000, damperF: 1500, damperR: 2900, tyre: 210000.00000000003, tyreDamp: 100, pitchInertia: 1710, rollInertia: 350 },

  // ---- engine: 7 litres ----
  idleRpm: 900,             // [estimate]
  redline: 7000,            // power peaks at 6,200, it will turn 7,400 [ucp]; held a little below [estimate]
  // Full-throttle torque (rpm, Nm). Published: 644 Nm at 3,200 to 3,600 and 362 kW at 6,200 = 557 Nm [ucp]; the rest [estimate].
  torqueCurve: [
    [900, 400], [1500, 500], [2500, 600], [3400, 644], [5000, 625], [5600, 595], [6200, 556],
    [7000, 470],
  ],
  engineBrakeNm: 98,        // [estimate: by its size]
  drivetrainEfficiency: 0.81,  // [tuned: 0-160 8 s]

  // ---- gearbox: 4 gears by hand ----
  // Its ratios: [ucp, sc].
  gears: [2.22, 1.43, 1.19, 1],
  reverse: 2.22,            // [estimate]
  finalDrive: 2.77,         // [ucp, sc]
  shiftTime: 0.32,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 930,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.24,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 112,       // [estimate]

  // ---- tyres: 9.75-15 front, 12.80-15 rear [ucp] ----
  wheelRadius: 0.355,       // m, the driven wheels', from the size
  tyreWidth: 0.29,          // m, the middle of the two
  gripStatic: 1.08,         // [estimate: its tyres and its age]
  gripSliding: 0.95,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  rearTyreShare: 0.534,     // how much more its wider rear tyres are made to carry: half of what the widths say [estimate]
  peakSlipDeg: 9.5,         // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: vented discs [sc] ----
  brakeMaxG: 1.2,           // [estimate]; the tyres give up first
  brakeFront: 0.55,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // the real one has none; the game gives it to every car, and T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.57,           // m^2: Cd 0.42 x about 1.56 m2 [estimate]; with them it reaches the 330 km/h of [sc] = 0.66; [tuned: 330 km/h]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 25,          // from its turning circle, 11.5 m [estimate], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // Seven litres with hardly a silencer: a cross-plane V8, so the two banks stumble over each other and it thunders.
  sound: {
    cylinders: [{ at: 0, pipe: 0.75 }, { at: 90, pipe: 0.98 }, { at: 180, pipe: 0.98 }, { at: 270, pipe: 0.75 }, { at: 360, pipe: 0.98 }, { at: 450, pipe: 0.75 }, { at: 540, pipe: 0.75 }, { at: 630, pipe: 0.98 }],
    uneven: 0.12, jitter: 0.08, pipe: 1.7, tail: [0.12, 0.16], muffle: 0.1, cutoff: 3600, turbo: null, pops: 0.7, airbox: [[75, 1.8, 1.3], [160, 1.8, 1.1], [340, 1.6, 0.9], [650, 1.5, 0.6]],
  },

  // What the real one did, for test/check.mjs: 0-100 mph 8.0 s [ucp]; 330 km/h [sc], up to 346 in [ucp].
  published: { zeroTo160s: 8, topSpeedKmh: 330 },
};
