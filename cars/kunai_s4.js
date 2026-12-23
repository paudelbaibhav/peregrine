// The Kunai S4: light rear-drive turbo coupe, made to slide. Internal note only: its driving numbers come from one real car, the Nissan Silvia Spec-R, S15 (1999).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [goo]   maker's catalogue figures, goo-net-exchange.com, Silvia Spec-R GF-S15
//   [fl]    fastestlaps.com, Silvia S15 Spec-R Aero
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const KUNAI_S4 = {
  name: 'Kunai S4',

  // ---- body ----
  mass: 1315,               // kg. 1,240 kg [goo] + 75 kg driver
  wheelbase: 2.525,         // m [goo]
  frontWeight: 0.56,        // 56:44 [estimate]
  cgHeight: 0.49,           // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.285,            // m [goo]
  clearance: 0.13,          // m [estimate]
  track: 1.465,             // m: 1,470 front, 1,460 rear [goo]
  bodyHalf: { length: 2.223, width: 0.848, centre: 0 },  // half of 4445 x 1695 mm [goo]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, softer for its age, damped to four tenths ----
  ride: { unsprung: 39, springF: 24000, springR: 22000, damperF: 2200, damperR: 1900, tyre: 210000.00000000003, tyreDamp: 100, pitchInertia: 2000, rollInertia: 380 },

  // ---- engine: 2 litres ----
  idleRpm: 850,             // [estimate]
  redline: 7200,            // [estimate]
  // Full-throttle torque (rpm, Nm). Published: 275 Nm at 4,800 and 250 PS (184 kW) at 6,400 = 274 Nm [goo]; the rest [estimate].
  torqueCurve: [
    [850, 120], [1500, 165], [2000, 200], [3000, 245], [4000, 268], [4800, 275], [5600, 274],
    [6400, 274], [6800, 255], [7200, 225],
  ],
  engineBrakeNm: 32,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [estimate: rear drive]

  // ---- gearbox: 6 gears by hand ----
  // Its ratios: [goo].
  gears: [3.626, 2.2, 1.541, 1.213, 1, 0.767],
  reverse: 3.437,           // [goo]
  finalDrive: 3.692,        // [goo]
  shiftTime: 0.24,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 400,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.17,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 40,        // [estimate]

  // ---- tyres: 205/55 R16 front, 205/55 R16 rear [goo] ----
  wheelRadius: 0.316,       // m, the driven wheels', from the size
  tyreWidth: 0.205,         // m, the middle of the two
  gripStatic: 0.93,         // [estimate: its tyres and its age]
  gripSliding: 0.82,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  driveGripFactor: 1.14,    // how much harder than it corners a tyre may push off [tuned: 0-100 5.9 s]
  peakSlipDeg: 8,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 280 mm front, 258 mm rear [estimate] ----
  brakeMaxG: 1.15,          // [estimate]; the tyres give up first
  brakeFront: 0.72,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // the real one has none; the game gives it to every car, and T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.7,            // m^2: Cd 0.33 x about 1.86 m2 [estimate] = 0.61; [tuned: 244 km/h]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 31,          // from its turning circle, 9.8 m turning radius 4.9 m [goo], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A turbo four with an open pipe: bright and buzzy, and the turbo flutters loudly at every lift.
  sound: {
    cylinders: [{ at: 0, pipe: 0.4 }, { at: 180, pipe: 0.44 }, { at: 360, pipe: 0.42 }, { at: 540, pipe: 0.47 }],
    uneven: 0.09, jitter: 0.07, pipe: 3.1, tail: [0.2, 0.27, 0.38, 0.5], muffle: 0.3, cutoff: 3200, turbo: { shaft: 160000, whistle: 0.9, up: 0.45, down: 0.8, from: 1900, full: 3300, vent: 1, flutter: 0.6 }, pops: 0.5,
  },

  // What the real one did, for test/check.mjs: 0-100 5.5 s for the lighter Aero, 244 km/h [fl]; 5.9 is my middle of that and what its power gives.
  published: { zeroTo100s: 5.9, topSpeedKmh: 244 },
};
