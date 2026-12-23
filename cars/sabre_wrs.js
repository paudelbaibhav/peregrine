// The Sabre WRS: our all-wheel-drive sports saloon. Internal note only: based on the Subaru WRX (VB, 2022+,
// 6-speed manual); its physics numbers come from that real car. In the game it has no real maker's name or badge.
// Sources (read 2026-12-20; full list in /mnt/project-files/game-car-wrx/SPECS.md):
//   [soa]     Subaru of America 2025 WRX specifications sheet (official)
//   [cd]      Car and Driver test, 2022 WRX Limited (0-60 mph 5.5 s, skidpad 0.95 g)
//   [edmunds] Edmunds test, 2022 WRX (0-60 mph 6.0 s, 60-0 mph 110 ft, skidpad 0.98 g)
//   [subaru-awd] Subaru press release on its Symmetrical AWD versions (manual: viscous centre diff, 50:50)
//   [carexpert] CarExpert performance review, 2022 WRX RS manual (measured 0-100 6.35 s, 100-0 36.8 m, limiter
//             6,000 rpm, "50:50 ... viscous-coupling centre differential", "no front or rear limited-slip differentials")
//   [research] /mnt/project-files/game-car-wrx/PHYSICS_RESEARCH.md: every number, its source, and what is estimated
//   [estimate] not published; my estimate for a car of this kind
//   [tuned]   set so the simulation matches a published result (named next to it)

export const SABRE_WRS = {
  name: 'Sabre WRS',

  // ---- body ----
  mass: 1595,              // kg. 1,520 kg kerb, Premium manual [soa] + 75 kg driver (Edmunds' test car weighed 1,542 kg)
  wheelbase: 2.672,        // m [soa]
  frontWeight: 0.58,       // 58:42 front:rear. Subaru doesn't publish it; one spec site gives 58:42 without a source [research: unsourced]
  cgHeight: 0.52,          // m [estimate: no source found; saloon with a low boxer engine]
  yawInertiaFactor: 1.05,  // [estimate: a longer car carries more of its mass at the ends]
  height: 1.468,           // m: 1,468 mm (game-car-wrx/SPECS.md); with clearance, the body's outline for rolling over (crash.js)
  clearance: 0.137,        // m ground clearance: 137 mm (SPECS.md)
  track: 1.566,            // m, 1,562 front, 1,570 rear [soa]
  // the box that hits walls and trees: half the body's 4,669 x 1,826 mm [soa]; length 2.26 m is half the model's
  // nose-to-tail 4.52 m without the mirrors, its middle 0.05 m behind halfway between the axles (sabre_wrs_v1.json)
  bodyHalf: { length: 2.26, width: 0.913, centre: -0.05 },

  // ---- suspension (ride.js), scaled from the MX-5 for the heavier car: about 1.5 Hz body, 13 Hz wheel ----
  ride: {
    unsprung: 40,          // kg per corner: 18" wheel, bigger brakes [estimate]
    springF: 38000, springR: 30000,   // N/m at the wheel [estimate]
    damperF: 2600, damperR: 2200,     // N s/m [estimate]
    tyre: 250000,          // N/m, 245/40 R18 [estimate]
    tyreDamp: 100,
    pitchInertia: 2700,    // kg m^2 [estimate: mass x a x b]
    rollInertia: 520,      // kg m^2 [estimate]
  },

  // ---- engine: 2.4 L turbo flat-four [soa] ----
  idleRpm: 800,            // [estimate]
  redline: 6100,           // rpm: redline 6,100 (Car and Driver); the limiter cuts in about there (6,000, carexpert)
  // Full-throttle torque (rpm, Nm). Published: 350 Nm flat 2,000-5,200 and 271 hp (202 kW) at 5,600 = 344 Nm [soa].
  // That is with the turbo at full boost. Floored from low revs it isn't yet: Edmunds measured "a significant amount
  // of turbo lag below about 3,000 rpm", so full torque arrives by ~3,000 here [estimate from that note]. Past
  // 5,600 it falls toward the limiter [estimate].
  torqueCurve: [
    [800, 150], [1500, 210], [2000, 275], [2500, 325], [3000, 350], [5200, 350], [5600, 344], [6000, 320], [6100, 310],
  ],
  engineBrakeNm: 50,       // [estimate]
  drivetrainEfficiency: 0.80, // AWD loses a little more than rear drive [estimate; with it 0-100 km/h lands near 6 s]

  // ---- gearbox: 6-speed manual [soa] ----
  gears: [3.455, 1.947, 1.367, 1.029, 0.825, 0.667],
  reverse: 3.636,
  finalDrive: 4.111,       // front 4.111 [soa]; the rear diff is 4.444 [soa] with a transfer ratio that evens them out
  shiftTime: 0.25,
  clutchMaxNm: 500,        // about 1.4 x the engine's peak [estimate]
  clutchReleaseTime: 0.5,
  engineInertia: 0.20,     // kg m^2 [estimate: bigger engine and flywheel]
  stallRpm: 450,
  idleControlNm: 50,

  // ---- all-wheel drive [subaru-awd] ----
  // Full time AWD with a viscous-coupling centre differential: 50:50 front to rear. When one axle can't take
  // its half (it starts to spin), the viscous unit stiffens and passes part of the extra to the other axle.
  drive: 'awd',
  frontDriveShare: 0.50,
  viscousTransfer: 0.6,    // share of one axle's extra push the centre coupling passes to the other [estimate]
  // Front and rear diffs are open, "no front or rear limited-slip differentials" [carexpert], with brake-based torque
  // vectoring: with stability control on it brakes a spinning inside wheel, so the axle still drives. With it off
  // (T), an open diff lets the lightly loaded inside wheel spin first in a tight bend.
  axleDiffs: 'open',

  // ---- tyres: 245/40 R18 summer [soa] ----
  wheelRadius: 0.327,      // m, from the size: 18" rim / 2 + 40% of 245 mm
  tyreWidth: 0.245,
  gripStatic: 0.99,        // [tuned: skidpad 0.95 g Car and Driver, 0.98 g Edmunds]
  gripSliding: 0.86,
  longGripFactor: 1.08,    // brakes and pushes 8% harder than it corners [estimate: typical of summer tyres; with it 100-0 lands near the measured 36.8 m]
  peakSlipDeg: 6.5,        // wider, lower tyre: grip peaks a little sooner [estimate]
  loadSensitivity: 0.10,

  // ---- brakes: 315 mm front, 290 mm rear [soa] ----
  brakeMaxG: 1.20,         // [estimate; tyres limit it: 60-0 mph in 110 ft, edmunds]
  brakeFront: 0.66,


  stabilityControl: true,  // VDC, standard on the car; T switches it off as on the MX-5
  stabilityMinKmh: 10,      // works down to a crawl, as real stability control does (T turns it off for donuts)

  // ---- air and road ----
  dragArea: 0.74,          // m^2: Cd 0.33 [research: unsourced] x frontal area ~2.25 m^2 [estimate: 1.826 x 1.468 m x 0.84]
  rollingResist: 0.013,

  // ---- steering ----
  maxSteerDeg: 29,         // front wheel angle at full lock, from the 11.2 m turning circle and the wheelbase [soa]
  steerGripMargin: 1.3,    // keyboard aid, as the MX-5
  steerTimeToLock: 0.22,

  // ---- sound (sound/engine.js builds the engine's voice from these; SOUND_NOTES.md has the sources) ----
  // A flat-four firing 1-3-2-4, evenly every 180 degrees. The real 2022+ car has headers of (nearly) equal length into
  // a twin-scroll turbo [thinktuning, grimmspeed], so it is smoother than the famous older boxer rumble, which came
  // from unequal headers. The few centimetres of difference and every other number here are [estimates].
  sound: {
    cylinders: [{ at: 0, pipe: 0.47 }, { at: 180, pipe: 0.52 }, { at: 360, pipe: 0.55 }, { at: 540, pipe: 0.61 }],
    uneven: 0.12, jitter: 0.07,
    pipe: 3.4, tail: [0.24, 0.33, 0.45, 0.58], muffle: 0.45, cutoff: 2300,
    turbo: { shaft: 165000, whistle: 0.5, up: 0.45, down: 0.9, from: 1500, full: 3000, vent: 0.7, flutter: 0.15 },
    pops: 0.22,
    // the older cars' off-beat rumble, for whoever wants it (?rumble=on): one bank's headers twice as long
    rumble: [0.36, 0.44, 0.98, 1.06],
  },

  // Results to check against (test/check.mjs): 0-100 km/h 6.35 s measured [carexpert], 6.2 s (Guide Auto);
  // 0-60 mph 5.5 s [cd], 6.0 s [edmunds]. Braking 100-0 36.8 m measured [carexpert]; 60-0 mph 110 ft [edmunds].
  // Top speed: Subaru USA publishes none (Guide Auto lists 236 km/h), so the check only asks for a sane figure.
  published: { zeroTo100s: 6.3, brake100m: 36.8, skidpadG: [0.95, 0.98] },
};

// How the car is shown: the model and the few measures the effects need to sit right on it, all in the model's own metres (x forward,
// y up, z to the right, 0 halfway between the axles on the ground). The names of its parts are the game's own: tools/car_sabre2/README.md.
export { DAMAGE } from './sabre_damage.js';        // what a crash does to it: its parts and how much they take (DAMAGE_NOTES.md)
export const LOOK = {
  model: './sabre_wrs_v2.glb',
  ghost: './cars/sabre_ghost.bin',               // its light see-through copy for the best lap's ghost (tools/ghost/make_ghost.mjs); leave it out: only the gap in seconds shows
  driver: './driver/',                           // who sits in it, made for this cabin (driver/README.md); leave it out: an empty seat
  wheel: { x: 1.336, z: 0.78, r: 0.33 },         // a wheel's middle, and its radius: the dirt round the arches, the dark spots under the tyres
  patch: { x: 5.0, z: 2.3, inner: [1.75, 0.62] }, // the dark patch under the car: length and width, and the half of it that is all dark
  rear: [1.5, 2.35],                             // dust gathers on the back from here to here, m behind the middle
  // the windscreen, for the drops on it: from its foot to the roof's edge, its slope in degrees, half its width at the foot and at the top
  screen: { length: 0.82, slope: 26.9, base: [1.03, 0.985, 0], top: [0.30, 1.355, 0], halfBase: 0.62, halfTop: 0.53 },
  // the cabin, as the model has it (carlive.js says what each is): the lines the wheel and the needles turn about, the scales drawn on the dials
  // (tools/car_sabre2/looks.py dial; small: heat, 50 to 130 degrees, and fuel, low on the left, empty on the right), the blades' sweeps, litres
  cabin: { wheelAxis: [-0.91355, 0.40674, 0], dialAxis: [-0.92985, 0.36794, 0], dials: { rpm: 8000, speed: 280, from: 180, sweep: 240 }, small: { from: 300, sweep: -150 },
    wipers: { L: 101, R: 84 }, window: { drop: 0.36 }, tank: 63 },
  back: { eye: [-2.36, 0.98], half: 0.98 },      // the reversing camera: how far behind and how high, and half the way its lines are apart
  badge: ['SABRE', 'WRS'],                       // on the centre screen
  // its lamps, as light on the world
  lamps: { head: { at: [2.12, 0.676, 0.69] }, rear: { at: [-2.25, 0.90, 0.70], behind: -2.36 }, front: { at: [1.95, 0.70, 0.86], wide: 0.93, ahead: 2.3 }, dome: { at: [0.02, 1.33, 0], box: [0.74, 0.26, 1.42, -0.45, 1.5] } },
};
