// One car on the ground. Plain JavaScript with no Three.js, so it runs in Node for tests.
// The ground under the car (grip, slope, crests) comes in as `env` from track.js; with no env it is
// flat dry asphalt, exactly as before.
// Read PHYSICS_NOTES.md next to this file for the why of each part.
//
// Directions: the car's own frame has vx = forward speed, vy = speed to the LEFT (m/s),
// r = yaw rate (turning left is positive, rad/s). The world is the ground plane (x, y), y to the left.

const G = 9.81;
const AIR = 1.225; // kg/m^3

// What the ground under the car is like. track.js fills this in every step.
//   grip   friction multiplier (asphalt 1, stone a bit less, gravel less again)
//   slip   multiplier on the slip angle where grip peaks (loose ground builds grip more slowly, so it's progressive)
//   slide  multiplier on sliding friction (on loose ground a slide loses less grip than on asphalt)
//   roll   extra rolling resistance (gravel drags a little)
//   load   how hard the ground presses the tyres compared with flat ground (over a crest < 1, in a dip > 1)
//   loadF, loadR  (optional) the same for each axle alone, from the suspension riding the road's fine shape (ride.js)
//   gx, gy gravity along the ground in the car's own frame, m/s^2 (uphill ahead = negative gx)
//   water  (optional) water depth under each tyre [FL, FR, RL, RR], m (track.js, at the river)
export const FLAT = Object.freeze({ grip: 1, slip: 1, slide: 1, roll: 0, load: 1, gx: 0, gy: 0 });

// ---------- setup ----------
export function createCar(spec) {
  const L = spec.wheelbase;
  const a = L * (1 - spec.frontWeight); // centre of gravity to FRONT axle
  const b = L * spec.frontWeight;       // centre of gravity to REAR axle
  return {
    spec, a, b,
    Iz: spec.mass * a * b * spec.yawInertiaFactor,
    x: 0, y: 0, yaw: 0,       // place on the ground
    vx: 0, vy: 0, r: 0,       // motion, car frame
    ax: 0, ay: 0,             // last acceleration, car frame (for weight transfer and the readout)
    steer: 0,                 // front wheel angle, rad (left positive)
    gear: 1,                  // -1 = R, 0 = N, 1..6
    mode: 'auto',             // 'auto', 'manual' (automatic clutch) or 'clutch' (manual, you work the clutch)
    clutch: 0,                // clutch pedal: 0 = foot off (engaged), 1 = pressed down
    stalled: false,           // engine stopped (clutch mode only)
    rpm: spec.idleRpm,
    shiftTimer: 0,            // > 0 while a gear change is in progress
    wheelSpin: false,         // rear tyres spinning (too much power)
    rearLocked: false,        // handbrake holding the rear wheels
    note: '',                 // short message for the screen ("over-rev blocked")
    noteTimer: 0,
  };
}

// ---------- engine ----------
export function engineTorque(spec, rpm) {
  const c = spec.torqueCurve;
  if (rpm <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (rpm <= c[i][0]) {
      const [r0, t0] = c[i - 1], [r1, t1] = c[i];
      return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0);
    }
  }
  return c[c.length - 1][1];
}

function gearRatio(spec, gear) {
  if (gear === 0) return 0;
  if (gear === -1) return -spec.reverse;
  return spec.gears[gear - 1];
}

// rpm the engine must turn at if the clutch is fully closed at this road speed
function rpmFromSpeed(spec, vx, gear) {
  const ratio = gearRatio(spec, gear) * spec.finalDrive;
  const wheelRadPerSec = vx / spec.wheelRadius;
  return wheelRadPerSec * ratio * 60 / (2 * Math.PI);
}

// The engine's own drag with the throttle shut (friction and pumping): some at any speed, more at high rpm.
function engineDrag(spec, rpm) { return spec.engineBrakeNm * (0.3 + 0.7 * rpm / spec.redline); }

function say(car, text) { car.note = text; car.noteTimer = 1.2; }

// ---------- gearbox ----------
function shiftTo(car, gear) {
  if (gear === car.gear) return;
  car.gear = gear;
  // with your own clutch there's no automatic pause: the clutch pedal does that job
  car.shiftTimer = gear === 0 || car.mode === 'clutch' ? 0 : car.spec.shiftTime;
}

function manualShift(car, input) {
  const spec = car.spec;
  if ((input.shiftUp || input.shiftDown) && car.mode === 'clutch' && car.clutch < 0.9) {
    say(car, 'Press the clutch (Left Shift) to change gear'); return;
  }
  if (input.shiftUp) {
    if (car.gear === 0 && car.vx < -1.5) { say(car, 'Stop first to select 1'); return; }
    if (car.gear < car.spec.gears.length) shiftTo(car, car.gear + 1);
  }
  if (input.shiftDown) {
    const want = car.gear - 1;
    if (want === -1 && car.vx > 1.5) { say(car, 'Stop first to select R'); return; }
    if (want < -1) return;
    if (want >= 1 && rpmFromSpeed(spec, car.vx, want) > spec.redline + 300) { say(car, 'Over-rev: downshift blocked'); return; }
    shiftTo(car, want);
  }
}

// How a real automatic decides (the shift schedule of a torque-converter gearbox):
//  - it shifts by road speed and how hard you are pressing, but it reads the pedal through a slow
//    memory: pressing in counts at once, lifting off fades over about a second and a half. So a quick
//    lift at 5,000 rpm in 3rd does not look like "cruising" and does not set off a chain of upshifts;
//  - right after a lift it holds the gear for a moment (a "lift-foot hold"), unless the engine is near
//    the limiter;
//  - after any shift it waits a moment before the next one, so it never skips gears in a burst;
//  - pressing hard still kicks down at once (that reads the pedal itself, not the memory).
function autoShift(car, input, throttle, dt) {
  const spec = car.spec;
  const mem = car.pedalMemory ?? throttle;
  car.pedalMemory = throttle >= mem ? mem + (throttle - mem) * Math.min(1, dt / 0.1) : mem + (throttle - mem) * Math.min(1, dt / 1.5);
  if (car.lastThrottle > 0.5 && throttle < 0.1) car.liftHold = 2.0;           // a quick lift: hold this gear
  car.lastThrottle = throttle;
  if (car.liftHold > 0) car.liftHold = Math.max(0, car.liftHold - dt);
  car.sinceShift = (car.sinceShift ?? 9) + dt;
  if (car.shiftTimer > 0 || car.gear < 1) return;
  // A real automatic reads the speed of its output shaft, which turns with the driven wheels. With the rear
  // tyres spinning, that is the engine's speed, not the road's: so it shifts up out of a wheelspin as the
  // engine reaches the shift point, instead of sitting in 1st on the limiter.
  // But with the drive cut (handbrake held = clutch pressed, or your own clutch down), and for half a second after it
  // reconnects, the engine's free revs aren't the output shaft's: a car revved at a standstill mustn't climb the gears.
  const roadRpm = rpmFromSpeed(spec, car.vx, car.gear);
  const driveCut = input.handbrake || (car.mode === 'clutch' && car.clutch > 0.5);
  car.sinceCut = driveCut ? 0 : (car.sinceCut ?? 9) + dt;            // (the engine needs a moment to come down to the clutch)
  const heldStill = (driveCut || car.sinceCut < 0.5) && Math.abs(car.vx) < 3;   // held at (or just let go from) a standstill
  const rpm = heldStill ? roadRpm : Math.max(roadRpm, car.rpm);
  const up = 2600 + car.pedalMemory * (spec.redline - 250 - 2600);           // gentle foot = early shift
  const down = 1600 + throttle * spec.redline * 0.2933;                     // pressing hard = kick down (2,200 rpm of reach on a 7,500 rpm engine)
  // only go up if the next gear still pushes as hard (or the limiter is close): no upshift into a weaker gear
  const pushNow = engineTorque(spec, rpm) * gearRatio(spec, car.gear);
  const rpmNext = car.gear < car.spec.gears.length ? rpm * gearRatio(spec, car.gear + 1) / gearRatio(spec, car.gear) : 0;
  const pushNext = car.gear < car.spec.gears.length ? engineTorque(spec, rpmNext) * gearRatio(spec, car.gear + 1) : 0;
  const worthIt = throttle < 0.95 || pushNext >= pushNow || rpm > spec.redline - 150;
  const nearLimiter = rpm > spec.redline - 300;
  // spec.spinHoldRpm (absent = no such rule): while its tyres spin (the engine turns faster than the road would turn it), this gearbox changes up only once the road itself would turn the engine
  // this fast in the next gear. So a start with spinning tyres doesn't go 1, 2, 1, and a donut stays in its gear, on the limiter.
  const spinning = spec.spinHoldRpm && car.gear < spec.gears.length && rpm > roadRpm + 300 && rpmFromSpeed(spec, car.vx, car.gear + 1) < spec.spinHoldRpm;
  const mayUp = car.sinceShift > 0.8 && (!(car.liftHold > 0) || nearLimiter) && !spinning;
  if (rpm > up && car.gear < car.spec.gears.length && worthIt && mayUp) { shiftTo(car, car.gear + 1); car.sinceShift = 0; }
  else if (rpm < down && car.gear > 1 && rpm * gearRatio(spec, car.gear - 1) / gearRatio(spec, car.gear) < spec.redline - 400) { shiftTo(car, car.gear - 1); car.sinceShift = 0; }
}

// ---------- engine with your own clutch (mode 'clutch') ----------
// The engine is now a spinning mass with its own speed. The clutch connects it to the gearbox and
// can pass at most clutchMaxNm, less while the pedal is partly down. If the engine and the wheels
// turn at different speeds the clutch slips (and passes its limit); once they match, it grips.
// If the engine is dragged below stallRpm, it stalls.
function clutchEngine(car, throttle, ratio, wheelRpm, dt) {
  const spec = car.spec;
  const RPM = 60 / (2 * Math.PI); // rad/s -> rpm
  if (car.stalled) {
    car.rpm = 0;
    if (car.clutch > 0.9) { car.stalled = false; car.rpm = spec.idleRpm; say(car, 'Engine restarted'); }
    return 0;
  }
  let rpm = car.rpm;
  let Te = rpm >= spec.redline ? 0 : throttle * engineTorque(spec, rpm);     // rev limiter
  Te -= engineDrag(spec, rpm) * (1 - throttle);                               // the engine's own drag
  if (rpm < spec.idleRpm) Te += Math.min(spec.idleControlNm, (spec.idleRpm - rpm) * 0.6); // idle control keeps it ticking over
  const connected = car.gear !== 0 && car.shiftTimer === 0;
  const cap = connected ? (1 - car.clutch) * spec.clutchMaxNm : 0;
  let Tc = 0;                                                                  // torque the clutch passes
  if (cap > 0 && Math.abs(rpm - wheelRpm) < 40 && Math.abs(Te) <= cap) {
    rpm = wheelRpm; Tc = Te;                                                   // gripping: engine turns with the wheels
  } else {
    const slip = rpm - wheelRpm;
    Tc = cap * Math.sign(slip);                                                // slipping: passes its limit
    let next = rpm + (Te - Tc) / spec.engineInertia * dt * RPM;
    if (cap > 0 && Math.sign(next - wheelRpm) !== Math.sign(slip)) next = wheelRpm; // speeds met: it grips
    rpm = next;
  }
  rpm = Math.min(rpm, spec.redline);
  if (rpm < spec.stallRpm) {
    car.stalled = true; car.rpm = 0;
    say(car, 'Stalled! Press the clutch (Left Shift) to restart');
    return 0;
  }
  car.rpm = rpm;
  return Tc * ratio * spec.drivetrainEfficiency / spec.wheelRadius;
}

// ---------- water ----------
// Water drag on the tyres, as a coefficient: force (N) = this x speed^2. depths = [FL, FR, RL, RR] in metres.
export const WATER_DRAG = { rho: 1000, cd: 0.75, rearShare: 0.5 };
export function waterDragCoef(spec, depths) {
  const [fl, fr, rl, rr] = depths;
  const area = (spec.tyreWidth ?? 0.2) * (fl + fr + WATER_DRAG.rearShare * (rl + rr));
  const c = 0.5 * WATER_DRAG.rho * WATER_DRAG.cd * area;
  // spec.waterMaxG (absent = no limit): his rule for the river, a bit slower and never dragged at. A light car on wide tyres would feel more
  // than that, so its water holds back at most this much at 110 km/h
  return spec.waterMaxG ? Math.min(c, spec.waterMaxG * spec.mass * G / (110 / 3.6) ** 2) : c;
}

// ---------- tyre ----------
// Sideways grip against slip angle: rises, peaks at peakSlipDeg, then falls a little (a slide).
// This is a simplified "Pacejka magic formula": F = D * sin(C * atan(B * slip)).
function lateralForce(spec, slip, Fz, Fz0, env) {
  const C = 1.6;
  const B = Math.tan(Math.PI / (2 * C)) / (spec.peakSlipDeg * env.slip * Math.PI / 180);
  return -grip(spec, Fz, Fz0, env) * Fz * Math.sin(C * Math.atan(B * slip));
}

// Load sensitivity: a tyre pressed down harder grips more in total, but less per kilo.
// That's why moving weight onto one axle doesn't simply double its grip.
function grip(spec, Fz, Fz0, env) {
  return spec.gripStatic * env.grip * Math.max(0.8, Math.min(1.2, 1 - spec.loadSensitivity * (Fz / Fz0 - 1)));
}

// ---------- steering lock ----------
// Full lock (A or D held) as a front-wheel angle, rad. A key is all or nothing, so full lock at speed is
// set to about what the tyres can actually use there (the angle for ~1 g on a bend: wheelbase x g / v^2),
// times steerGripMargin, never more than the real full lock. More would only scrub the front tyres and
// make one tap of A twitch the car (at 90 km/h the old lock was 4x the useful angle).
export function steerLock(spec, speed) {
  const full = spec.maxSteerDeg * Math.PI / 180;
  const v2 = Math.max(speed * speed, 1);
  return Math.min(full, Math.atan(spec.wheelbase * G / v2) * spec.steerGripMargin);
}

// ---------- one physics step ----------
// input: { throttle 0..1, brake 0..1, steer -1..1 (left +), handbrake bool,
//          shiftUp, shiftDown, toggleMode: true for one step when the key is first pressed }
export function step(car, input, dt, env = FLAT) {
  const spec = car.spec;
  // How much harder than it corners a tyre may push the car off (spec.driveGripFactor; absent = 1, the same): traction control and the
  // wheelspin test hold the engine to this. A wide, soft tyre at the slip that traction control keeps pushes a good deal harder than it corners.
  const kd = spec.driveGripFactor ?? 1;
  const slideGrip = spec.gripSliding * env.grip * env.slide; // friction of a sliding tyre on this ground
  const spinGrip = slideGrip * (1 + (kd - 1) * 0.7);          // and of one the engine spins: what a tyre pushes better than it corners, it keeps for the most part when it spins
  const m = spec.mass;
  const L = spec.wheelbase;

  // T: stability control (DSC, with its traction control) on or off, like the real MX-5's DSC OFF button.
  // On by default. Off, the car does what its tyres do and nothing more: for drifting.
  if (input.toggleDsc) { car.dscOff = !car.dscOff; say(car, car.dscOff ? 'Stability control OFF' : 'Stability control ON'); }
  if (input.toggleMode) {
    car.mode = { auto: 'manual', manual: 'clutch', clutch: 'auto' }[car.mode];
    car.stalled = false;
    say(car, { auto: 'Automatic', manual: 'Manual', clutch: 'Manual with clutch (Left Shift)' }[car.mode]);
  }
  // Clutch pedal: a key is on or off, so the pedal goes down fast and comes up over clutchReleaseTime,
  // like a driver lifting their foot.
  car.clutch = input.clutch ? Math.min(1, car.clutch + dt / 0.08) : Math.max(0, car.clutch - dt / spec.clutchReleaseTime);
  if (car.noteTimer > 0) car.noteTimer -= dt;

  // --- 1. what the pedals mean (W/S) ---
  let throttle = input.throttle, brake = input.brake;
  if (car.mode === 'auto') {
    // Automatic: S at a standstill selects reverse, W at a standstill selects drive.
    // "stopped" means really stopped for a moment, so passing through zero in a spin never selects R
    car.stoppedTime = Math.hypot(car.vx, car.vy) < 0.2 ? (car.stoppedTime || 0) + dt : 0;
    // (W back into drive is quick, 0.15 s: W is a clear ask to go. S into reverse waits a little longer,
    // 0.35 s, so braking to a stop with S held doesn't jump straight into reversing.)
    if (car.stoppedTime > 0.35 && input.brake > 0 && input.throttle === 0 && car.gear >= 0) shiftTo(car, -1);
    if (car.stoppedTime > 0.15 && input.throttle > 0 && car.gear === -1) shiftTo(car, 1);
    if (car.gear === -1) { throttle = input.brake; brake = input.throttle; } // in reverse, S drives and W brakes
    autoShift(car, input, throttle, dt);
  } else {
    manualShift(car, input);
  }
  if (car.shiftTimer > 0) car.shiftTimer = Math.max(0, car.shiftTimer - dt);
  // Brake override (modern cars do this): both pedals while moving = the brake wins, the throttle is cut.
  if (brake > 0 && throttle > 0 && Math.abs(car.vx) > 2) { throttle = 0; if (spec.brakeWins) car.cutHeld = true; }
  // spec.brakeWins (absent = only while it moves): once cut like that, the engine stays cut until a pedal comes up. Without it a very strong
  // car would creep on at walking pace against its own brakes
  if (car.cutHeld) { if (brake > 0 && input.throttle > 0) throttle = 0; else car.cutHeld = false; }
  if (car.dscActive) throttle *= 0.3; // stability control holds back the engine while it catches a slide

  // --- 2. steering: wheels turn at a set rate toward the key's target ---
  const speed = Math.hypot(car.vx, car.vy);

  // Stability and traction control stand back while the handbrake is held, and whenever you have switched
  // them off with T. There are no drift helps: a slide comes and goes with the tyres alone.
  const assists = spec.stabilityControl && !car.dscOff && !input.handbrake;

  // Countersteer: when a key turns the wheels against a slide, they may also turn through the slide angle
  // (so they can point down the road the car is travelling), as a driver's hands would.
  const beta = speed > 2 ? Math.atan2(car.vy, Math.abs(car.vx)) : 0;
  const counter = input.steer * beta > 0 ? Math.abs(beta) : 0;   // (car travelling to the right of where it points = steer right)
  const lock = Math.min(spec.maxSteerDeg * Math.PI / 180, steerLock(spec, speed) + counter);
  const target = input.steer * lock;
  // Keyboard keys are all or nothing, so the wheels must not snap to full lock: full lock always takes
  // steerTimeToLock seconds at any speed, and letting go brings the wheels back to centre 1.5x as fast.
  const centring = Math.abs(target) < Math.abs(car.steer) || target * car.steer < 0;
  const rate = lock / spec.steerTimeToLock * dt * (centring ? 1.5 : 1);
  car.steer += Math.max(-rate, Math.min(rate, target - car.steer));


  // --- 3. weight on each axle (static share + transfer from braking/accelerating) ---
  const transfer = m * car.ax * spec.cgHeight / L;       // accelerating moves weight to the rear
  // env.load: a crest lifts the car a little off its tyres, a dip presses it down
  // env.loadF/R: a bump presses one axle's tyres harder for a moment, a dip lightens them (ride.js)
  let FzF = Math.max(0, m * G * env.load * (env.loadF ?? 1) * car.b / L - transfer);
  let FzR = Math.max(0, m * G * env.load * (env.loadR ?? 1) * car.a / L + transfer);
  // spec.downforce { front, rear } (m^2; absent = none): the air presses each axle down with half the air's density x speed squared x this
  if (spec.downforce && car.vx > 0) { const q = 0.5 * AIR * car.vx * car.vx; FzF += q * spec.downforce.front; FzR += q * spec.downforce.rear; }
  car.loadF = FzF; car.loadR = FzR; // kept for the readout and tests

  // --- 4. engine and clutch ---
  const ratio = gearRatio(spec, car.gear) * spec.finalDrive;
  const inGear = car.gear !== 0 && car.shiftTimer === 0 && !input.handbrake; // handbrake = clutch pressed (as drivers do)
  let driveForce = 0;
  // engine rpm the wheels would force (negative if the car rolls the opposite way to the gear)
  const wheelRpm = rpmFromSpeed(spec, car.vx, car.gear || 1);
  if (car.mode === 'clutch') {
    // locked rear wheels (handbrake) stop the gearbox too, so with the clutch up the engine stalls
    const wRpm = input.handbrake && car.clutch < 0.5 ? 0 : wheelRpm;
    driveForce = clutchEngine(car, throttle, ratio, wRpm, dt);
  } else if (inGear) {
    // Below the speed where the engine would stall, the clutch slips and holds the engine up.
    // Pulling away (1st, 2nd, R) the driver revs it up and slips the clutch. In 3rd and up the
    // clutch only slips enough to stop a stall: the engine sits near idle and pushes weakly (it "bogs").
    const launchGear = car.gear === -1 || car.gear <= 2;
    const slipRpm = spec.idleRpm + (launchGear ? throttle * 2200 : 0);
    const clutchSlipping = wheelRpm < slipRpm;
    let rpm = clutchSlipping ? slipRpm : wheelRpm;
    if (car.wheelSpin || car.innerSpin) rpm = Math.min(spec.redline, Math.max(rpm, car.rpm)); // spinning tyres let the engine rev on
    // an open diff's inside wheel spinning: the push it can't hold spins it up, and the engine with it
    // (engine side: torque = lost push x wheel radius / gearing, against the engine's inertia)
    if (car.innerSpin && car.lostPush > 0 && ratio) rpm = Math.min(spec.redline, rpm + car.lostPush * spec.wheelRadius / Math.abs(ratio) / (spec.engineInertia || 0.2) * dt * 60 / (2 * Math.PI));
    let torque = throttle * engineTorque(spec, rpm);
    if (rpm >= spec.redline) torque = 0;                                  // rev limiter cuts fuel
    if (throttle < 0.05 && !clutchSlipping) torque = -engineDrag(spec, rpm); // engine braking
    driveForce = torque * ratio * spec.drivetrainEfficiency / spec.wheelRadius;
    car.rpm += (rpm - car.rpm) * Math.min(1, dt * 20);
    car.rpm = Math.min(car.rpm, spec.redline);
  } else {
    const free = spec.idleRpm + throttle * (spec.redline - spec.idleRpm);   // neutral or clutch in: free revving
    car.rpm += (free - car.rpm) * Math.min(1, dt * (throttle > 0 ? 6 : 3));
  }

  // --- 5. brakes: how hard the pedal asks (the tyres decide below how much they can give) ---
  const brakeTotal = brake * spec.brakeMaxG * m * G;
  const dir = Math.sign(car.vx) || 0;
  const brakeAskF = brakeTotal * spec.brakeFront;
  const brakeAskR = brakeTotal * (1 - spec.brakeFront);

  // At (almost) a standstill the brakes simply hold the car, if they are stronger than the engine's push.
  // (on a hill they must also beat gravity pulling the car down the slope)
  const holdStill = Math.abs(car.vx) < 0.05 && brake > 0 && brakeTotal >= Math.abs(driveForce + m * env.gx);   // (all of the push: before the AWD split)

  // --- 6. slip angles: the angle between where each tyre points and where it is moving ---
  const vxSafe = Math.max(Math.abs(car.vx), 1.0);
  const slipF = Math.atan2(car.vy + car.a * car.r, vxSafe) - car.steer * dir;
  const slipR = Math.atan2(car.vy - car.b * car.r, vxSafe);

  // --- 6b. all-wheel drive (spec.drive 'awd'): the centre differential sends spec.frontDriveShare of the push
  // to the front axle and the rest to the rear. A viscous centre coupling (the WRX's) passes part of an axle's
  // extra push to the other axle once that axle can't take it on top of its cornering (it starts to spin).
  // From here on driveForce is the rear axle's push and driveF the front's; driveTotal is both.
  const Fz0 = m * G / 2; // one axle's share at rest
  // spec.rearTyreShare (absent = 0.5, the same tyre all round): how much of the car's rubber is behind. A wider tyre is made for more load,
  // so it loses less of its grip under the weight of an engine or of full throttle.
  const share = spec.rearTyreShare, F0F = share ? m * G * (1 - share) : Fz0, F0R = share ? m * G * share : Fz0;
  const driveTotal = driveForce;
  let driveF = 0;
  car.frontSpin = false;
  car.tcsActive = false;
  car.innerSpin = false;
  car.lostPush = 0;
  if (spec.drive === 'awd' && driveForce !== 0) {
    // With open axle diffs (spec.axleDiffs 'open'), an axle can only push twice what its inside wheel holds: in a
    // bend the inside wheel is lighter (weight moves to the outside), so it spins first. Stability control's
    // brake-based torque vectoring brakes that wheel, so with it on the axle drives to its full grip.
    const openDiff = spec.axleDiffs === 'open' && !assists;
    // the inside wheel's grip on one axle (an open diff gives both wheels the same push, so the axle
    // can push at most twice what the lighter, inside wheel holds)
    const innerRoom = (Fz, F0) => 2 * grip(spec, Fz, F0, env) * Math.max(0, Fz / 2 - Math.abs(car.ay) * spec.cgHeight / (spec.track || 1.5) * Fz / G);
    const roomOf = (Fz, slip, F0) => {
      const cap = grip(spec, Fz, F0, env) * Fz, fy = lateralForce(spec, slip, Fz, F0, env);
      const room = kd * Math.sqrt(Math.max(0, cap * cap - fy * fy));
      return openDiff ? Math.min(room, innerRoom(Fz, F0)) : room;
    };
    const roomF = roomOf(FzF, slipF, F0F), roomR = roomOf(FzR, slipR, F0R), sgn = Math.sign(driveForce);
    let dF = Math.abs(driveForce) * spec.frontDriveShare, dR = Math.abs(driveForce) - dF;
    const k = spec.viscousTransfer ?? 0;
    if (dF > roomF && dR < roomR) { const move = Math.min((dF - roomF) * k, roomR - dR); dF -= move; dR += move; }
    else if (dR > roomR && dF < roomF) { const move = Math.min((dR - roomR) * k, roomF - dF); dR -= move; dF += move; }
    // What an open diff can't pass on is lost: the inside wheel spins up and the push it can't hold goes into
    // spinning it (the engine revs, the car doesn't go faster).
    if (openDiff && throttle > 0.05) {
      const iF = innerRoom(FzF, F0F), iR = innerRoom(FzR, F0R);
      if (dF > iF) { car.lostPush += dF - iF; dF = iF; car.innerSpin = 'front'; }
      if (dR > iR) { car.lostPush += dR - iR; dR = iR; car.innerSpin = car.innerSpin ? 'both' : 'rear'; }
    }
    driveF = sgn * dF; driveForce = sgn * dR;
  }
  car.driveFront = driveF; car.driveRear = driveForce; // the push each axle gets, for the tests and the screen

  // --- 7. tyre forces, front axle (steered, braked, and driven on an AWD car) ---
  // ABS: the brake never uses all of the grip while the tyre is also cornering. It keeps the wheel
  // rolling so it can still steer (it always allows at least 60% of the grip for braking).
  // A tyre can push or brake a little harder than it can corner (spec.longGripFactor, 1 = the same): the friction
  // circle becomes an ellipse, longer along the wheel.
  const kx = spec.longGripFactor ?? 1;
  const capF = grip(spec, FzF, F0F, env) * FzF;
  let FyF = lateralForce(spec, slipF, FzF, F0F, env);
  let FxF = -dir * Math.min(brakeAskF, kx * Math.max(Math.sqrt(Math.max(0, capF * capF - FyF * FyF)), 0.6 * capF));
  if (driveF !== 0) {
    const roomF = kd * Math.sqrt(Math.max(0, capF * capF - FyF * FyF));
    // traction control trims the front's push to what the front tyres can take, as it does the rear's
    if (assists && throttle > 0.05 && Math.abs(car.vx) > 2 && Math.abs(driveF) > Math.max(roomF, 0.12 * capF)) { driveF = Math.sign(driveF) * Math.max(roomF, 0.12 * capF); car.tcsActive = true; }
    FxF += driveF;
    const askF = Math.hypot(FxF / kd, FyF);
    if (throttle > 0.05 && askF > capF) {
      // the front tyres spin: sliding grip, shared between push and cornering as asked (the nose runs wide)
      car.frontSpin = true;
      const kF = spinGrip * FzF / askF; FxF *= kF; FyF *= kF;
    }
  }
  FyF = Math.sign(FyF) * Math.min(Math.abs(FyF), Math.sqrt(Math.max(0, capF * capF - (FxF / Math.max(kx, kd)) ** 2))); // friction circle (ellipse)

  // --- 8. tyre forces, rear axle (driven, braked, handbrake) ---
  let FxR, FyR;
  car.rearLocked = false;
  const wasSpinning = car.wheelSpin;
  car.wheelSpin = false;
  car.spinFar = false;
  if (input.handbrake && Math.abs(car.vx) > 0.5) {
    // Locked wheels: the tyre just slides. Its force is sliding friction, pointing against
    // the way the contact patch moves. Sideways grip is gone, so the rear steps out.
    car.rearLocked = true;
    const vRx = car.vx, vRy = car.vy - car.b * car.r;
    const vR = Math.hypot(vRx, vRy) || 1;
    const f = slideGrip * FzR;
    FxR = -f * vRx / vR;
    FyR = -f * vRy / vR;
  } else {
    const capR = grip(spec, FzR, F0R, env) * FzR;
    FyR = lateralForce(spec, slipR, FzR, F0R, env);
    // ABS with brake distribution (EBD): the rear brake backs off even more, so the rear keeps its
    // cornering grip and the car stays straight under hard braking (only 20% of grip is guaranteed to braking).
    // While stability control is catching a slide it lets the rear brakes off, so the rear tyres give all
    // their grip to cornering (Bosch ESP: brake pressure is lowered at the wheels that would add to the spin).
    const brakeR = assists && car.dscActive ? 0 : Math.min(brakeAskR, kx * Math.max(Math.sqrt(Math.max(0, capR * capR - FyR * FyR)), 0.2 * capR));
    // Traction control (part of the MX-5's DSC): once rolling, the engine is held back to what the rear
    // tyres can take on top of cornering, so a full-throttle W in 1st or 2nd pulls hard without spinning
    // the tyres or the car. It stands back while the handbrake is held and below a walking pace
    // (a launch still chirps the tyres, and W + S at a stop still does a burnout).
    if (assists && throttle > 0.05 && Math.abs(car.vx) > 2 && driveForce * (car.gear === -1 ? -1 : 1) > 0) {
      const room = Math.max(kd * Math.sqrt(Math.max(0, capR * capR - FyR * FyR)), 0.12 * capR);
      if (Math.abs(driveForce) > room) { driveForce = Math.sign(driveForce) * room; car.tcsActive = true; }
    }
    FxR = driveForce - dir * brakeR;
    const ask = Math.hypot(FxR / kd, FyR);
    // Still spinning from the last step: the wheels turn faster than the road (they slow down only as fast as
    // their inertia lets them), so the tyre is still sliding even if the push alone would now fit the grip.
    const grSpin = Math.abs(gearRatio(spec, car.gear) * spec.finalDrive) || 1;
    const roadRpmNow = Math.abs(car.vx) / spec.wheelRadius * grSpin * 60 / (2 * Math.PI);
    // (traction control, when on and rolling, holds the wheels to road speed itself, so this is for DSC off)
    const stillSpinning = wasSpinning && inGear && car.mode !== 'clutch' && car.rpm > roadRpmNow + 250 && !(assists && Math.abs(car.vx) > 2);
    if (throttle > 0.05 && driveForce * FxR > 0 && (ask > capR || stillSpinning)) {
      // The engine asks for more than the tyre can hold on top of cornering: the tyres spin and slide.
      car.wheelSpin = true;
      // (a) Just over the limit: sliding grip, shared between push and cornering in the same proportion
      //     as they were asked for. In a corner the rear loses some grip: power oversteer.
      const k = spinGrip * FzR / ask;
      const pX = FxR * k, pY = FyR * k;
      // (b) Far over the limit (1st gear, full throttle): the wheels spin much faster than the road goes by.
      //     Like the locked handbrake tyre, the force is sliding friction pointing against the way the rubber
      //     moves over the road: backwards fast, sideways a little. Nearly all of it is push and almost none
      //     is cornering, so at low speed the rear swings round the front wheels: donuts.
      const gr = Math.abs(gearRatio(spec, car.gear) * spec.finalDrive) || 1;
      const surface = Math.sign(driveForce) * car.rpm * 2 * Math.PI / 60 / gr * spec.wheelRadius; // tyre surface speed
      let sx = car.vx - surface;
      if (sx * driveForce > -3 * Math.abs(driveForce)) sx = -Math.sign(driveForce) * Math.max(3, Math.abs(sx)); // spinning means at least a little slip
      const sy = car.vy - car.b * car.r;
      const sl = Math.hypot(sx, sy);
      const f = spinGrip * FzR;
      const surplus = Math.abs(driveForce) / capR;             // how far past the grip the engine pushes
      // how far the tyre is past its grip: by the push, or by how much faster the wheel turns than the road
      const w = Math.max(0, Math.min(1, Math.max((surplus - 1) / 0.3, (car.rpm - roadRpmNow) / 1500)));
      car.spinFar = w > 0.5;
      FxR = pX * (1 - w) + (-f * sx / sl) * w;
      FyR = pY * (1 - w) + (-f * sy / sl) * w;
      // How fast the spinning wheels (and the engine with them) turn: the engine's push on them minus what
      // the tyre passes to the road speeds them up or slows them down, through the engine's and wheels'
      // inertia (seen at the tyre as about 380 kg in 1st, 130 kg in 2nd). So a big surplus revs them to the
      // limiter, and a small one lets them come back to road speed and grip again.
      if (car.mode !== 'clutch') {
        const meff = spec.engineInertia * (gr / spec.wheelRadius) ** 2 + 26;
        const push = Math.abs(driveForce) - Math.abs(FxR) + (car.lostPush || 0); // (+ what an open diff's spinning inside wheel takes)
        const roadRpm = Math.abs(car.vx) / spec.wheelRadius * gr * 60 / (2 * Math.PI);
        car.rpm = Math.max(roadRpm, Math.min(spec.redline, car.rpm + push / meff * dt / spec.wheelRadius * gr * 60 / (2 * Math.PI)));
      }
    } else {
      FxR = Math.sign(FxR) * Math.min(Math.abs(FxR), Math.max(kx, kd) * capR);
      FyR = Math.sign(FyR) * Math.min(Math.abs(FyR), Math.sqrt(Math.max(0, capR * capR - (FxR / Math.max(kx, kd)) ** 2)));
    }
  }
  const parked = input.handbrake && Math.hypot(car.vx, car.vy) <= 0.5; // handbrake on and (almost) still

  // --- 9. air drag and rolling resistance ---
  const drag = 0.5 * AIR * spec.dragArea * speed;          // times velocity -> force against motion
  const roll = (spec.rollingResist + env.roll) * m * G * env.load * dir;
  // --- 9b. water on the road: each tyre pushes water out of its way (EASA CS-25 AMC 25.1591 displacement drag:
  // 1/2 x density x speed^2 x 0.75 x tyre width x depth; the rear tyres run in the track the fronts just cleared,
  // so they count half). One force straight against the car's motion, through its centre: it slows the car and
  // never turns it, and grip is unchanged (his call, Dec 20: "a bit slower is good, but like dragging us towards
  // the water is really bad"). Times velocity -> force, like the air drag.
  const waterDrag = env.water ? waterDragCoef(spec, env.water) * speed : 0;

  // --- 10. add up the forces (front force turned by the steering angle) ---
  const cs = Math.cos(car.steer), sn = Math.sin(car.steer);
  const fFx = FxF * cs - FyF * sn;
  const fFy = FxF * sn + FyF * cs;
  const Fx = fFx + FxR - (drag + waterDrag) * car.vx - roll;
  // (dscForce is added below, as a brake against the car's motion)
  const Fy = fFy + FyR - (drag + waterDrag) * car.vy;
  let torqueZ = car.a * fFy - car.b * FyR;
  let dscForce = 0;

  // --- 10b. stability control (the MX-5's DSC, on as standard): if the car rotates faster than the
  // steering asks for (the rear is stepping out), it brakes one front wheel to turn the car back,
  // cuts the throttle (step 4 reads car.dscActive next step), and the light shows on the screen.
  car.dscActive = false;
  if (assists && car.vx > spec.stabilityMinKmh / 3.6) {
    const rWanted = car.vx * Math.tan(car.steer) / L;
    const rMax = 0.9 * G / car.vx;                                     // more is beyond the tyres anyway
    const want = Math.max(-rMax, Math.min(rMax, rWanted));
    let extra = car.r - want;                                          // positive = spinning left too fast
    // also watch the body's slide angle: rear swinging out = the car points into the turn more than it travels
    const beta = Math.atan2(car.vy, car.vx);
    const betaLimit = 6 * Math.PI / 180;
    if (Math.abs(beta) > betaLimit && beta * car.r < 0) extra = Math.sign(car.r) * Math.max(Math.abs(extra), 2 * (Math.abs(beta) - betaLimit));
    if (Math.abs(extra) > 0.08 && Math.sign(extra) === Math.sign(car.r)) {
      const halfTrack = 0.75;
      const wheelBrake = Math.min(Math.abs(extra) * 4 * m * G, 0.35 * m * G); // one wheel's brake
      torqueZ -= Math.sign(extra) * wheelBrake * halfTrack;
      dscForce = wheelBrake;
      car.dscActive = true;
    }
  }

  // --- 11. Newton: F = m a, torque = I alpha (in a turning frame, hence the r*v terms) ---
  car.ax = (Fx - dscForce * Math.sign(car.vx)) / m;
  car.ay = Fy / m;
  // car.ax/ay are what the tyres and air do (what you feel in the seat); gravity on a slope comes on top
  const newVx = car.vx + (car.ax + env.gx + car.r * car.vy) * dt;
  // brakes and rolling resistance stop the car; they must not push it backwards
  // (but on a slope steeper than they can hold, gravity does roll it back)
  const resists = brakeTotal + Math.abs(roll) >= m * Math.abs(env.gx);
  car.vx = (dir !== 0 && Math.sign(newVx) !== dir && Math.abs(driveTotal) < 1 && Math.abs(car.vy) < 1 && resists) ? 0 : newVx;
  if (holdStill || parked) car.vx = 0;
  if (parked) { car.vy = 0; car.r = 0; }
  car.vy += (car.ay + env.gy - car.r * car.vx) * dt;
  car.r += torqueZ / car.Iz * dt;

  // --- 12. very slow: tyre slip maths gets jumpy, so blend toward simple rolling geometry ---
  // (only while the rear tyres grip: a spinning or locked rear isn't rolling where it points)
  if (speed < 4 && !car.wheelSpin && !car.rearLocked) {
    const k = (1 - speed / 4) * Math.min(1, dt * 20); // blend gradually, never in one jump
    const rKin = car.vx * Math.tan(car.steer) / L;
    car.r += (rKin - car.r) * k;
    car.vy += (rKin * car.b - car.vy) * k;
  }

  // --- 13. move the car on the ground ---
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  car.x += (car.vx * c - car.vy * s) * dt;
  car.y += (car.vx * s + car.vy * c) * dt;
  car.yaw += car.r * dt;
}

export function gearLabel(car) {
  if (car.gear === -1) return 'R';
  if (car.gear === 0) return 'N';
  return car.mode === 'auto' ? 'D' + car.gear : String(car.gear);
}

export function modeLabel(car) {
  return { auto: 'AUTOMATIC', manual: 'MANUAL', clutch: 'MANUAL + CLUTCH' }[car.mode];
}
