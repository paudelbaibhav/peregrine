// One car on flat ground. Plain JavaScript with no Three.js, so it runs in Node for tests.
// Read PHYSICS_NOTES.md next to this file for the why of each part.
//
// Directions: the car's own frame has vx = forward speed, vy = speed to the LEFT (m/s),
// r = yaw rate (turning left is positive, rad/s). The world is the ground plane (x, y), y to the left.

const G = 9.81;
const AIR = 1.225; // kg/m^3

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
    mode: 'auto',             // 'auto' or 'manual'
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

function say(car, text) { car.note = text; car.noteTimer = 1.2; }

// ---------- gearbox ----------
function shiftTo(car, gear) {
  if (gear === car.gear) return;
  car.gear = gear;
  car.shiftTimer = gear === 0 ? 0 : car.spec.shiftTime;
}

function manualShift(car, input) {
  const spec = car.spec;
  if (input.shiftUp) {
    if (car.gear < 6) shiftTo(car, car.gear + 1);
  }
  if (input.shiftDown) {
    const want = car.gear - 1;
    if (want === -1 && car.vx > 1.5) { say(car, 'Stop first to select R'); return; }
    if (want < -1) return;
    if (want >= 1 && rpmFromSpeed(spec, car.vx, want) > spec.redline + 300) { say(car, 'Over-rev: downshift blocked'); return; }
    shiftTo(car, want);
  }
}

function autoShift(car, input, throttle) {
  const spec = car.spec;
  if (car.shiftTimer > 0 || car.gear < 1) return;
  const up = 2600 + throttle * (spec.redline - 250 - 2600);   // gentle foot = early shift
  const down = 1600 + throttle * 2200;                         // pressing hard = kick down
  const rpm = rpmFromSpeed(spec, car.vx, car.gear);
  // only go up if the next gear still pushes as hard (or the limiter is close): no upshift into a weaker gear
  const pushNow = engineTorque(spec, rpm) * gearRatio(spec, car.gear);
  const rpmNext = car.gear < 6 ? rpmFromSpeed(spec, car.vx, car.gear + 1) : 0;
  const pushNext = car.gear < 6 ? engineTorque(spec, rpmNext) * gearRatio(spec, car.gear + 1) : 0;
  const worthIt = throttle < 0.95 || pushNext >= pushNow || rpm > spec.redline - 150;
  if (rpm > up && car.gear < 6 && worthIt) shiftTo(car, car.gear + 1);
  else if (rpm < down && car.gear > 1 && rpmFromSpeed(spec, car.vx, car.gear - 1) < spec.redline - 400) shiftTo(car, car.gear - 1);
}

// ---------- tyre ----------
// Sideways grip against slip angle: rises, peaks at peakSlipDeg, then falls a little (a slide).
// This is a simplified "Pacejka magic formula": F = D * sin(C * atan(B * slip)).
function lateralForce(spec, slip, Fz) {
  const C = 1.6;
  const B = Math.tan(Math.PI / (2 * C)) / (spec.peakSlipDeg * Math.PI / 180);
  return -spec.gripStatic * Fz * Math.sin(C * Math.atan(B * slip));
}

// ---------- one physics step ----------
// input: { throttle 0..1, brake 0..1, steer -1..1 (left +), handbrake bool,
//          shiftUp, shiftDown, toggleMode: true for one step when the key is first pressed }
export function step(car, input, dt) {
  const spec = car.spec;
  const m = spec.mass;
  const L = spec.wheelbase;

  if (input.toggleMode) { car.mode = car.mode === 'auto' ? 'manual' : 'auto'; say(car, car.mode === 'auto' ? 'Automatic' : 'Manual'); }
  if (car.noteTimer > 0) car.noteTimer -= dt;

  // --- 1. what the pedals mean (W/S) ---
  let throttle = input.throttle, brake = input.brake;
  if (car.mode === 'auto') {
    // Automatic: S at a standstill selects reverse, W at a standstill selects drive.
    const stopped = Math.abs(car.vx) < 0.8;
    if (stopped && input.brake > 0 && input.throttle === 0 && car.gear >= 0) shiftTo(car, -1);
    if (stopped && input.throttle > 0 && car.gear === -1) shiftTo(car, 1);
    if (car.gear === -1) { throttle = input.brake; brake = input.throttle; } // in reverse, S drives and W brakes
    autoShift(car, input, throttle);
  } else {
    manualShift(car, input);
  }
  if (car.shiftTimer > 0) car.shiftTimer = Math.max(0, car.shiftTimer - dt);

  // --- 2. steering: wheels turn at a set rate toward the key's target ---
  const speed = Math.hypot(car.vx, car.vy);
  const lock = (spec.maxSteerDeg * Math.PI / 180) / (1 + speed / spec.steerSpeedRef);
  const target = input.steer * lock;
  const rate = spec.steerRateDeg * Math.PI / 180 * dt;
  car.steer += Math.max(-rate, Math.min(rate, target - car.steer));

  // --- 3. weight on each axle (static share + transfer from braking/accelerating) ---
  const transfer = m * car.ax * spec.cgHeight / L;       // accelerating moves weight to the rear
  const FzF = Math.max(0, m * G * car.b / L - transfer);
  const FzR = Math.max(0, m * G * car.a / L + transfer);

  // --- 4. engine and clutch ---
  const ratio = gearRatio(spec, car.gear) * spec.finalDrive;
  const inGear = car.gear !== 0 && car.shiftTimer === 0 && !input.handbrake; // handbrake = clutch pressed (as drivers do)
  let driveForce = 0;
  const wheelRpm = Math.abs(rpmFromSpeed(spec, car.vx, car.gear || 1));
  if (inGear) {
    // Below the speed where the engine would stall, the clutch slips and holds the engine up.
    const slipRpm = spec.idleRpm + throttle * 2200;
    const clutchSlipping = wheelRpm < slipRpm;
    let rpm = clutchSlipping ? slipRpm : wheelRpm;
    if (car.wheelSpin) rpm = Math.min(spec.redline, Math.max(rpm, car.rpm)); // spinning tyres let the engine rev on
    let torque = throttle * engineTorque(spec, rpm);
    if (rpm >= spec.redline) torque = 0;                                  // rev limiter cuts fuel
    if (throttle < 0.05 && !clutchSlipping) torque = -spec.engineBrakeNm * (rpm / spec.redline); // engine braking
    driveForce = torque * ratio * spec.drivetrainEfficiency / spec.wheelRadius;
    car.rpm += (rpm - car.rpm) * Math.min(1, dt * 20);
  } else {
    const free = spec.idleRpm + throttle * (spec.redline - spec.idleRpm);   // neutral or clutch in: free revving
    car.rpm += (free - car.rpm) * Math.min(1, dt * (throttle > 0 ? 6 : 3));
  }

  // --- 5. brakes (with ABS: never more than the tyre can hold) ---
  const brakeTotal = brake * spec.brakeMaxG * m * G;
  const dir = Math.sign(car.vx) || 0;
  let brakeF = Math.min(brakeTotal * spec.brakeFront, spec.gripStatic * FzF) * dir;
  let brakeR = Math.min(brakeTotal * (1 - spec.brakeFront), spec.gripStatic * FzR) * dir;

  // --- 6. slip angles: the angle between where each tyre points and where it is moving ---
  const vxSafe = Math.max(Math.abs(car.vx), 1.0);
  const slipF = Math.atan2(car.vy + car.a * car.r, vxSafe) - car.steer * (dir || 1);
  const slipR = Math.atan2(car.vy - car.b * car.r, vxSafe);

  // --- 7. tyre forces, front axle (steered, braked) ---
  let FxF = -brakeF;
  let FyF = lateralForce(spec, slipF, FzF);
  const capF = spec.gripStatic * FzF;                    // friction circle: braking uses up some grip
  FyF = Math.sign(FyF) * Math.min(Math.abs(FyF), Math.sqrt(Math.max(0, capF * capF - FxF * FxF)));

  // --- 8. tyre forces, rear axle (driven, braked, handbrake) ---
  let FxR, FyR;
  car.rearLocked = false;
  car.wheelSpin = false;
  if (input.handbrake && Math.abs(car.vx) > 0.5) {
    // Locked wheels: the tyre just slides. Its force is sliding friction, pointing against
    // the way the contact patch moves. Sideways grip is gone, so the rear steps out.
    car.rearLocked = true;
    const vRx = car.vx, vRy = car.vy - car.b * car.r;
    const vR = Math.hypot(vRx, vRy) || 1;
    const f = spec.gripSliding * FzR;
    FxR = -f * vRx / vR;
    FyR = -f * vRy / vR;
  } else {
    FxR = driveForce - brakeR;
    const capR = spec.gripStatic * FzR;
    if (Math.abs(FxR) > capR) {
      // More push than the tyre can hold: wheelspin (or a lock). The tyre now slides,
      // so it holds less, and what is left for cornering shrinks too: power oversteer.
      car.wheelSpin = driveForce > capR;
      const slideCap = spec.gripSliding * FzR;
      FxR = Math.sign(FxR) * slideCap;
      FyR = lateralForce(spec, slipR, FzR);
      const left = Math.sqrt(Math.max(0, slideCap * slideCap - FxR * FxR));
      FyR = Math.sign(FyR) * Math.min(Math.abs(FyR), left);
    } else {
      FyR = lateralForce(spec, slipR, FzR);
      FyR = Math.sign(FyR) * Math.min(Math.abs(FyR), Math.sqrt(Math.max(0, capR * capR - FxR * FxR)));
    }
  }
  if (input.handbrake && Math.abs(car.vx) <= 0.5) { car.vx = 0; car.vy *= 0.5; car.r *= 0.5; } // parked

  // --- 9. air drag and rolling resistance ---
  const drag = 0.5 * AIR * spec.dragArea * speed;          // times velocity -> force against motion
  const roll = Math.abs(car.vx) > 0.05 ? spec.rollingResist * m * G * dir : 0;

  // --- 10. add up the forces (front force turned by the steering angle) ---
  const cs = Math.cos(car.steer), sn = Math.sin(car.steer);
  const fFx = FxF * cs - FyF * sn;
  const fFy = FxF * sn + FyF * cs;
  const Fx = fFx + FxR - drag * car.vx - roll;
  const Fy = fFy + FyR - drag * car.vy;
  const torqueZ = car.a * fFy - car.b * FyR;

  // --- 11. Newton: F = m a, torque = I alpha (in a turning frame, hence the r*v terms) ---
  car.ax = Fx / m;
  car.ay = Fy / m;
  const newVx = car.vx + (car.ax + car.r * car.vy) * dt;
  // brakes and rolling resistance stop the car; they must not push it backwards
  car.vx = (dir !== 0 && Math.sign(newVx) !== dir && Math.abs(driveForce) < 1) ? 0 : newVx;
  car.vy += (car.ay - car.r * car.vx) * dt;
  car.r += torqueZ / car.Iz * dt;

  // --- 12. very slow: tyre slip maths gets jumpy, so blend toward simple rolling geometry ---
  if (speed < 4) {
    const k = 1 - speed / 4;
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
