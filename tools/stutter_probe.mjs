// Measures the back-and-forth he saw while driving: where the car sits on screen, frame after frame, with the real
// physics (240 steps a second) and the chase camera's own formulas, at uneven frame rates like his laptop's.
// Run: node tools/stutter_probe.mjs
import { MX5_ND2 } from '../cars/mx5_nd2.js';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid } from '../track.js';

const DT = 1 / 240;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const lerpAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

function run(fps, jitter, interpolate, seconds = 12) {
  const track = makeTrack(), car = createCar(MX5_ND2), st = placeOnGrid(track, car, 20), rnd = rng(7);
  const input = { throttle: 1, brake: 0, steer: 0, handbrake: false, clutch: false };
  let acc = 0, t = 0, camYaw = car.yaw, cx = car.x - 7 * Math.cos(car.yaw), cy = car.y - 7 * Math.sin(car.yaw);
  let prev = { x: car.x, y: car.y, yaw: car.yaw };
  const rows = [];
  while (t < seconds) {
    let dt = 1 / fps * (1 + (rnd() * 2 - 1) * jitter); dt = Math.min(0.1, dt); t += dt; acc += dt;
    while (acc >= DT) { prev = { x: car.x, y: car.y, yaw: car.yaw }; trackStep(track, car, input, DT, st); acc -= DT; }
    const a = interpolate ? acc / DT : 1;                          // how far between the last two physics steps
    const px = prev.x + (car.x - prev.x) * a, py = prev.y + (car.y - prev.y) * a, pyaw = lerpAng(prev.yaw, car.yaw, a);
    // main.js moveCamera: heading lags, camera point lerps toward 6.8 m behind the car
    camYaw += (pyaw - camYaw) * Math.min(1, dt * 3);
    const wx = px - Math.cos(camYaw) * 6.8, wy = py - Math.sin(camYaw) * 6.8;
    const k = Math.min(1, dt * 6); cx += (wx - cx) * k; cy += (wy - cy) * k;
    // the car on screen: distance from the camera (sets its size) and where it sits sideways
    const dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy);
    if (t > 3) rows.push({ v: car.vx, dist });
  }
  // jitter = how far each frame's distance is off the smooth line through its neighbours (cm)
  let sum = 0, worst = 0;
  for (let i = 1; i < rows.length - 1; i++) {
    const e = Math.abs(rows[i].dist - (rows[i - 1].dist + rows[i + 1].dist) / 2) * 100;
    sum += e; worst = Math.max(worst, e);
  }
  return { speed: Math.round(rows[rows.length - 1].v * 3.6), mean: (sum / (rows.length - 2)).toFixed(2), worst: worst.toFixed(1) };
}

console.log('car-to-camera distance, frame-to-frame wobble (cm): mean / worst');
for (const [fps, j] of [[60, 0], [70, 0.15], [90, 0.15], [144, 0.1], [190, 0.1]]) {
  const off = run(fps, j, false), on = run(fps, j, true);
  console.log(`${String(fps).padStart(3)} fps ±${j * 100}%  at ${off.speed} km/h   now: ${off.mean} / ${off.worst}   interpolated: ${on.mean} / ${on.worst}`);
}
