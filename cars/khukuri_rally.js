// The Khukuri 4x4: small all-wheel-drive rally hatchback. Internal note only: its driving numbers come from one real car, the Lancia Delta HF Integrale Evoluzione (1992).
// The name, the body and the cabin are the game's own; a real maker's name or badge is nowhere in it.
// Sources (read 2026-12-23):
//   [rc]    rallycars.com, Integrale Evoluzione I, street version
//   [ams]   auto-motor-und-sport.de, Integrale Evo 2 data page
//   [ze]    zeperfs.com, HF Integrale Evo 1 (weight)
//   [ms]    Motor Sport, May 1992
//   [estimate] not published; what is usual for a car of this kind, by the same rules for every car (docs/CARS.md)
//   [tuned]    set so the simulation gives a published result, which is named beside it

export const KHUKURI_RALLY = {
  name: 'Khukuri 4x4',

  // ---- body ----
  mass: 1375,               // kg. 1,300 kg [ze] + 75 kg driver
  wheelbase: 2.48,          // m [ams]
  frontWeight: 0.56,        // 56:44 [ms gives it for this car's eight-valve sister]
  cgHeight: 0.53,           // m [estimate]
  yawInertiaFactor: 1.03,   // [estimate: engine at one end]
  height: 1.365,            // m [ams]
  clearance: 0.14,          // m [estimate]
  track: 1.512,             // m: 1,517 front, 1,506 rear [ams]
  bodyHalf: { length: 1.95, width: 0.885, centre: 0 },  // half of 3900 x 1770 mm [ams]: what hits walls and trees

  // ---- suspension (ride.js): all [estimate], the body at 1.55 times a second in front and a little more behind, softer for its age, damped to four tenths ----
  ride: { unsprung: 39, springF: 25000, springR: 23000, damperF: 2400, damperR: 2000, tyre: 220000.00000000003, tyreDamp: 100, pitchInertia: 2020, rollInertia: 420 },

  // ---- engine: 2 litres ----
  idleRpm: 900,             // [estimate]
  redline: 6500,            // 6,200 for good, a little more at a push [ms]
  // Full-throttle torque (rpm, Nm). Published: 304 Nm at 3,500 and 210 bhp (154 kW) at 5,750 = 256 Nm [rc]; the turbo wakes near 3,000 [ms]; the rest
  // [estimate].
  torqueCurve: [
    [900, 110], [1500, 150], [2000, 195], [2500, 245], [3000, 285], [3500, 304], [4500, 292],
    [5250, 272], [5750, 256], [6500, 215],
  ],
  engineBrakeNm: 32,        // [estimate: by its size]
  drivetrainEfficiency: 0.87,  // [tuned: 0-100 5.7 s]

  // ---- gearbox: 5 gears by hand ----
  // Its ratios: [ams].
  gears: [3.5, 2.18, 1.52, 1.16, 0.92],
  reverse: 3.54,            // [ams]
  finalDrive: 3.515,        // [ams, rc]. Times the gear between gearbox and shafts, 1.13 [estimate]: without it the published 220 km/h would fall far below the power peak
  shiftTime: 0.28,          // s [estimate]
  spinHoldRpm: 2600,        // with its tyres spinning the automatic waits for the road, not for the engine
  clutchMaxNm: 440,         // about 1.45 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.17,      // kg m^2 [estimate: by its size]
  stallRpm: 450,
  idleControlNm: 40,        // [estimate]

  // ---- all-wheel drive ----
  drive: 'awd',
  frontDriveShare: 0.47,    // 47:53 [rc]
  viscousTransfer: 0.6,     // the share of one axle's extra push that its centre clutch passes to the other [estimate]
  axleDiffs: 'locked',      // limited-slip differentials: the inside wheel can't spin away alone

  // ---- tyres: 205/50 R15 front, 205/50 R15 rear [rc] ----
  wheelRadius: 0.293,       // m, the driven wheels', from the size
  tyreWidth: 0.205,         // m, the middle of the two
  gripStatic: 0.92,         // [estimate: its tyres and its age]
  gripSliding: 0.81,        // [estimate]
  longGripFactor: 1.08,     // [estimate]
  driveGripFactor: 1.08,    // how much harder than it corners a tyre may push off [tuned: 0-100 5.7 s]
  peakSlipDeg: 8,           // [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 281 mm front, 251 mm rear [rc] ----
  brakeMaxG: 1.1,           // [estimate]; the tyres give up first
  brakeFront: 0.72,         // [estimate: what the front axle carries under full braking]
  brakeWins: true,          // both pedals down: the engine stays cut until one comes up
  stabilityControl: true,   // the real one has none; the game gives it to every car, and T switches it off
  stabilityMinKmh: 10,

  // ---- air and road ----
  dragArea: 0.84,           // m^2: Cd 0.41 x about 1.98 m2 [estimate] = 0.81; [tuned: 220 km/h]
  rollingResist: 0.013,
  waterMaxG: 0.19,          // the river may slow it by this much at 110 km/h, no more: the rule for every car

  // ---- steering ----
  maxSteerDeg: 25,          // from its turning circle, 11.6 m [ams], and the wheelbase
  steerGripMargin: 1.3,     // keyboard aid, the same for every car
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the voice from these; every number [estimate]) ----
  // A four with a big, late turbo: raspy, then a rush; chatter and pops when you lift.
  sound: {
    cylinders: [{ at: 0, pipe: 0.42 }, { at: 180, pipe: 0.47 }, { at: 360, pipe: 0.45 }, { at: 540, pipe: 0.52 }],
    uneven: 0.12, jitter: 0.09, pipe: 2.9, tail: [0.22, 0.3, 0.41, 0.52], muffle: 0.36, cutoff: 2700, turbo: { shaft: 150000, whistle: 0.8, up: 0.65, down: 0.9, from: 2000, full: 3500, vent: 0.9, flutter: 0.45 }, pops: 0.65,
  },

  // What the real one did, for test/check.mjs: 0-100 5.7 s, 220 km/h [rc].
  published: { zeroTo100s: 5.7, topSpeedKmh: 220 },
};
