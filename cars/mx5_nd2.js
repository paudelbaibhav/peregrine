// The car's real-world numbers. Physics reads ONLY this file for car data,
// so another real car later = copy this file, change the numbers, change one import in main.js.
//
// Reference car: Mazda MX-5 (ND2, 2019 onward), 2.0 SkyActiv-G, 6-speed manual, rear-wheel drive.
// Each number says where it came from:
//   [auto-data]  https://www.auto-data.net/en/mazda-mx-5-iv-nd2-2.0-skyactiv-g-181hp-35210
//   [mazda-usa]  Mazda USA 2019 MX-5 features & specs sheet:
//                https://www.mazdausa.com/siteassets/pdf/owners-optimized/2019/mx-5-miata-st/2019_mazda_mx5_features_specs.pdf
//   [zeperfs]    https://zeperfs.com/en/fiche7495-mazda-mx-5-iv-2-0-skyactiv-g.htm
//   [estimate]   not published; my estimate for a car of this kind
//   [tuned]      set so the simulation matches a published result (named next to it)

export const MX5_ND2 = {
  name: 'Mazda MX-5 ND2 2.0 (physics reference)',

  // ---- body ----
  mass: 1127,              // kg. 1052 kg kerb [zeperfs] + 75 kg driver (= the EU weight, 1127 kg [zeperfs])
  wheelbase: 2.309,        // m [auto-data]
  frontWeight: 0.50,       // share of weight on the front axle. 50:50 is Mazda's own claim [estimate: not checked]
  cgHeight: 0.46,          // m, centre of gravity height [estimate]
  yawInertiaFactor: 1.0,   // yaw inertia = mass * a * b * this [estimate, usual rule of thumb]
  height: 1.235,           // m, for rolling over (crash.js) [estimate: published ND height about 1,235 mm, not checked]
  bodyHalf: { length: 1.95, width: 0.87 },   // m, half the body, what hits walls and trees: what the physics took for a car without one. The model shown is longer
  track: 1.50,             // m, distance between left and right tyres (1,495 front, 1,505 rear) [auto-data]

  // ---- suspension (rides over the road's fine shape: ride.js) ----
  // Per corner, at the wheel. Gives a body bounce near 1.5 Hz and a wheel hop near 13 Hz, like a road car.
  ride: {
    unsprung: 28,          // kg per corner: wheel, tyre, brake, hub, half the arms [estimate]
    springF: 24000,        // N/m front spring at the wheel [estimate, from a 1.5 Hz front ride]
    springR: 21000,        // N/m rear [estimate]
    damperF: 1700,         // N s/m front (about 0.3 of critical on the body) [estimate]
    damperR: 1500,         // N s/m rear [estimate]
    tyre: 200000,          // N/m tyre vertical stiffness, 195/50 R16 at road pressure [estimate]
    tyreDamp: 80,          // N s/m the tyre's own damping (small) [estimate]
    pitchInertia: 1250,    // kg m^2 body pitch [estimate: mass x a x b, rule of thumb]
    rollInertia: 330,      // kg m^2 body roll [estimate]
  },

  // ---- engine ----
  idleRpm: 800,            // [estimate]
  redline: 7500,           // rpm, rev limiter [auto-data]
  // Torque curve (rpm, Nm). Two points are published: 205 Nm at 4000 rpm and 184 hp (135 kW) at 7000 rpm,
  // which is 184 Nm at 7000 [auto-data]. The shape between them is [estimate].
  torqueCurve: [
    [800, 120], [1500, 150], [2000, 165], [3000, 190], [4000, 205],
    [5000, 202], [6000, 195], [7000, 184], [7500, 172],
  ],
  engineBrakeNm: 35,       // engine drag torque with the throttle shut, at the redline [estimate]
  drivetrainEfficiency: 0.86, // share of engine torque that reaches the rear wheels [estimate]

  // ---- gearbox: SKYACTIV-MT 6-speed [mazda-usa] ----
  gears: [5.087, 2.991, 2.035, 1.594, 1.286, 1.000], // 1st..6th
  reverse: 4.696,          // [mazda-usa]
  finalDrive: 2.866,       // [mazda-usa]
  shiftTime: 0.20,
  // ---- clutch (only in "manual with clutch" mode) ----
  clutchMaxNm: 300,        // most torque the clutch can pass, about 1.5 x the engine's peak [estimate, usual sizing]
  clutchReleaseTime: 0.5,  // s for the pedal to come fully up after you let go of the key [estimate]
  engineInertia: 0.15,     // kg m^2, engine + flywheel [estimate]
  stallRpm: 450,           // below this the engine stops [estimate]
  idleControlNm: 40,       // most torque the idle control adds to keep the engine running [estimate]         // s with no drive while the gear changes [estimate]

  // ---- tyres: 195/50 R16 [auto-data] ----
  wheelRadius: 0.301,      // m, from the size: 16" rim / 2 + 50% of 195 mm
  tyreWidth: 0.195,        // m, tread width for water drag (195/50 R16) [auto-data]
  gripStatic: 1.00,        // friction coefficient while gripping, road summer tyre [estimate]
  gripSliding: 0.85,       // friction while sliding/spinning (always lower than gripping) [estimate]
  peakSlipDeg: 7,
  loadSensitivity: 0.10,    // grip per kilo drops as load rises: 10% less per doubling of load [estimate, typical]          // slip angle where sideways grip peaks [estimate, typical road tyre]

  // ---- brakes ----
  brakeMaxG: 1.10,         // most braking force the brake system can make, in g [estimate]
  brakeFront: 0.68,        // share of brake force on the front axle [estimate]

  stabilityControl: true,  // DSC, standard on the MX-5; see PHYSICS_NOTES.md
  stabilityMinKmh: 25,

  // ---- air and road ----
  dragArea: 0.78,          // m^2, drag coefficient x frontal area [tuned: top speed 219 km/h, auto-data]
  rollingResist: 0.013,    // [estimate]

  // ---- steering (the driver's hands) ----
  maxSteerDeg: 33,         // front wheel angle at full lock [estimate]
  steerGripMargin: 1.3,    // keyboard aid: full lock at speed = 1.3 x the angle the tyres can use (see steerLock in physics.js) [my choice]
  steerTimeToLock: 0.22,   // s for the wheels to reach full lock while a key is held, at any speed [my choice, typical of driving games]

  // Published results to check the simulation against (test/check.mjs)
  published: { topSpeedKmh: 219, zeroTo100s: 6.5 }, // [auto-data]
};

// Shown with the game's first model, which has no cabin of its own to speak of: good for trying the physics and for proof that a car's crash damage needs only its
// own list (mx5_damage.js). Hidden from the player (cars/index.js); its name in the address opens it: ?car=roadster
export { DAMAGE } from './mx5_damage.js';
export const LOOK = {
  model: './car_v3.glb',
  wheel: { x: 1.28, z: 0.79, r: 0.33 }, patch: { x: 4.8, z: 2.3 }, rear: [1.45, 2.30],
  screen: { length: 0.62, slope: 32, base: [0.86, 0.82, 0], top: [0.30, 1.17, 0], halfBase: 0.60, halfTop: 0.50 },
  // (an older model without a cabin that moves: numbers that only have to be there)
  cabin: { wheelAxis: [-0.91355, 0.40674, 0], dialAxis: [-0.92985, 0.36794, 0], dials: { rpm: 8000, speed: 240, from: 180, sweep: 240 }, small: { from: 300, sweep: -150 }, wipers: { L: 101, R: 84 }, window: { drop: 0.30 }, tank: 45 },
  back: { eye: [-2.0, 0.85], half: 0.90 }, badge: ['ROADSTER', '2.0'],
  lamps: { head: { at: [1.8, 0.62, 0.62] }, rear: { at: [-1.95, 0.72, 0.62], behind: -2.05 }, front: { at: [1.7, 0.60, 0.78], wide: 0.89, ahead: 1.95 }, dome: { at: [0, 1.1, 0], box: [0.65, 0.2, 1.2, -0.3, 1.1] } },
};
