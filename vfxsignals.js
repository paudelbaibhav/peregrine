// What every car effect reads: the four tyres' own numbers, worked out from the physics each frame (game-map/vfx/PLAN.md
// section 3). Plain maths, no Three.js (tested in Node). Effects only: nothing here is written back into the physics.
//
// The physics works per axle (front and rear load, front and rear grip). For the effects each tyre needs its own:
//   - where it touches the ground and how fast that point moves over the ground (from the body's speed and turn rate),
//   - how fast the tyre's tread moves (rolling, spinning from the engine, locked by the handbrake, held near the grip
//     peak by ABS under hard braking),
//   - how fast the tread SLIDES over the ground: the part of the slip past the grip peak. A tyre turning at a normal
//     slip angle (a few degrees) is not sliding; past the peak (about 7 degrees here, the physics' own curve) it is.
//   - how hard it is pressed down: the axle's load split left/right by the weight thrown out in a turn.
//   - the power the slide turns into heat: grip force x slide speed (the tyre heat papers in SOURCES-car.md).
// Wheel order: FL, FR, RL, RR. Physics coords: x east, y north, z up; the body's y is to the car's left.

export const SIG = {
  peakSlip: 0.12,       // rad: past this slip angle the tread slides (the physics' lateral curve peaks near here)
  peakRatio: 0.10,      // past 10% slip ratio the tread slides along the road
  absSlip: 0.05,        // ABS holds a hard-braked tyre near its peak: a light slide, the faint marks ABS cars leave
  mu: 1.0,              // sliding friction for the heat (the surface's grip is applied on top)
};

export function makeSignals() {
  return {
    wheels: [0, 1, 2, 3].map((i) => ({
      i, front: i < 2, left: i % 2 === 0,
      x: 0, y: 0, z: 0,          // contact point (world)
      vx: 0, vy: 0,              // the contact point's speed over the ground (world, m/s)
      hx: 1, hy: 0,              // the tyre's heading (world)
      spin: 0,                   // the tread's speed along the heading (m/s)
      slideLong: 0, slideLat: 0, slide: 0,   // sliding speeds (m/s)
      load: 0, power: 0,         // N, W
    })),
    speed: 0,
  };
}

// car: the physics car (vx forward, vy to its left, r yaw rate, yaw, x, y, z, steer, rpm, gear, loadF, loadR, ay, flags)
// spec: its numbers; input: this frame's input; grip: the surface's grip share (1 on asphalt)
export function readSignals(sig, car, spec, input, grip = 1) {
  const a = car.a ?? spec.a ?? spec.wheelbase / 2, b = car.b ?? spec.b ?? spec.wheelbase / 2;
  const half = (spec.track || 1.5) / 2, R = spec.wheelRadius;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw), r = car.r || 0;
  const vx = car.vx, vy = car.vy, speed = Math.hypot(vx, vy);
  sig.speed = speed;
  // the engine's own wheel speed (for a spinning driven tyre), as main.js turns the drawn wheels
  const ratio = (car.gear === -1 ? -(spec.reverse || 3) : (spec.gears ? spec.gears[Math.max(0, (car.gear || 1) - 1)] : 3)) * (spec.finalDrive || 4);
  const engineTread = car.gear ? (car.rpm || 0) * 2 * Math.PI / 60 / ratio * R : 0;
  // weight thrown to the outside in a turn, split between the axles by their share of the load
  const FzF = car.loadF ?? spec.mass * 9.81 * b / (a + b), FzR = car.loadR ?? spec.mass * 9.81 * a / (a + b);
  const shift = spec.mass * (car.ay || 0) * (spec.cgHeight || 0.5) / (2 * half);   // N, total, to the right in a left turn
  const sum = FzF + FzR || 1;
  const hardBrake = (input && input.brake > 0.7 && car.gear !== -1 && Math.abs(vx) > 3) ? input.brake : 0;
  for (const w of sig.wheels) {
    const bx = w.front ? a : -b, by = w.left ? half : -half;
    // the contact point's speed in the body frame (rigid body: v + r x p)
    const cvx = vx - r * by, cvy = vy + r * bx;
    const st = w.front ? (car.steer || 0) : 0, hc = Math.cos(st), hs = Math.sin(st);
    const along = cvx * hc + cvy * hs, across = -cvx * hs + cvy * hc;
    // the tread's speed along the tyre
    const driven = w.front ? spec.drive === 'awd' || spec.drive === 'fwd' : spec.drive !== 'fwd';
    let tread = along;                                                  // free rolling
    if (!w.front && car.rearLocked) tread = 0;
    else if (driven && ((w.front && (car.frontSpin || (car.innerSpin && w.left === (car.r > 0)))) || (!w.front && car.wheelSpin))) tread = engineTread;
    else if (hardBrake) tread = along * (1 - SIG.absSlip * hardBrake);   // ABS: just past the peak, not locked
    const sl = tread - along;                                           // + = tread faster than the ground (wheelspin)
    const slideLong = Math.max(0, Math.abs(sl) - SIG.peakRatio * Math.max(1, Math.abs(along))) + (hardBrake && !(!w.front && car.rearLocked) ? SIG.absSlip * hardBrake * Math.abs(along) * 0.5 : 0);
    const ang = Math.abs(Math.atan2(across, Math.max(0.5, Math.abs(along))));
    const slideLat = Math.max(0, Math.sin(ang) - Math.sin(SIG.peakSlip)) * Math.hypot(along, across);
    w.slideLong = slideLong; w.slideLat = slideLat; w.slide = Math.hypot(slideLong, slideLat);
    w.spin = tread;
    const axle = w.front ? FzF : FzR, share = axle / sum;
    w.load = Math.max(0, axle / 2 + (w.left ? -1 : 1) * shift * share);
    w.power = SIG.mu * grip * w.load * w.slide;
    // to the world
    w.x = car.x + bx * c - by * s; w.y = car.y + bx * s + by * c; w.z = (car.z ?? 0);
    w.vx = cvx * c - cvy * s; w.vy = cvx * s + cvy * c;
    const yawW = car.yaw + st; w.hx = Math.cos(yawW); w.hy = Math.sin(yawW);
  }
  return sig;
}
