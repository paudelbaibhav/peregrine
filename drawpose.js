// What the screen draws of the car: a blend of its last two physics steps. Plain maths, no Three.js (tested in Node).
//
// Why: the physics runs 240 steps a second whatever the screen does. At 70 fps a frame gets 3 steps, the next 4, so
// the drawn car jumped 3 or 4 steps forward (16 cm a step at 140 km/h) while the chase camera moves smoothly by the
// frame's time. The car slid toward and away from the camera frame after frame: the back-and-forth he saw
// (tools/stutter_probe.mjs measures it: 3-4 cm on average, up to 14 cm, gone at a locked 60 fps). Drawing the car at
// the exact moment of the frame, between the two steps either side of it, is the standard fix ("Fix your timestep",
// Glenn Fiedler). The physics itself is untouched: same steps, same results, only what is drawn changes.
export function makePose() {
  return { x: 0, y: 0, z: 0, yaw: 0, steer: 0, ax: 0, ay: 0, ride: null, roll: 0 };
}

// copy the car's drawn values into a pose (no new objects: runs 240 times a second)
export function capture(car, out = makePose()) {
  out.x = car.x; out.y = car.y; out.z = car.z ?? 0; out.yaw = car.yaw; out.steer = car.steer;
  out.ax = car.ax; out.ay = car.ay; out.roll = car.tip ? car.tip.phi : 0;   // rolled over (crash.js)
  const r = car.ride;
  if (r) {
    if (!out.ride) out.ride = { z: 0, th: 0, ph: 0, zu: [0, 0, 0, 0] };
    out.ride.z = r.z; out.ride.th = r.th; out.ride.ph = r.ph;
    for (let i = 0; i < 4; i++) out.ride.zu[i] = r.zu[i];
  } else out.ride = null;
  return out;
}

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const POSE = { snap: 5 };   // m: a jump bigger than this (the car put back on the grid) is drawn as it is

// a, b: the poses at the last two steps; t: how far the frame is from a to b (0..1). Writes into out.
export function blend(a, b, t, out = makePose()) {
  if (Math.hypot(b.x - a.x, b.y - a.y) > POSE.snap) t = 1;
  t = Math.min(1, Math.max(0, t));
  const l = (p, q) => p + (q - p) * t;
  out.x = l(a.x, b.x); out.y = l(a.y, b.y); out.z = l(a.z, b.z);
  out.yaw = a.yaw + angDiff(a.yaw, b.yaw) * t; out.steer = l(a.steer, b.steer);
  out.ax = l(a.ax, b.ax); out.ay = l(a.ay, b.ay);
  out.roll = (a.roll || 0) + angDiff(a.roll || 0, b.roll || 0) * t;
  if (a.ride && b.ride) {
    if (!out.ride) out.ride = { z: 0, th: 0, ph: 0, zu: [0, 0, 0, 0] };
    out.ride.z = l(a.ride.z, b.ride.z); out.ride.th = l(a.ride.th, b.ride.th); out.ride.ph = l(a.ride.ph, b.ride.ph);
    for (let i = 0; i < 4; i++) out.ride.zu[i] = l(a.ride.zu[i], b.ride.zu[i]);
  } else if (b.ride) {   // the suspension has just started: draw it as it is
    out.ride = { z: b.ride.z, th: b.ride.th, ph: b.ride.ph, zu: b.ride.zu.slice() };
  } else out.ride = null;
  return out;
}
