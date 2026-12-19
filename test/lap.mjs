// A simple robot driver laps the test road using the real physics, to check the road is drivable
// and to time a lap. Run from the game folder:  node test/lap.mjs
import { MX5_ND2 as spec } from '../cars/mx5_nd2.js';
import { createCar, step } from '../physics.js';
import { makeRoad, nearestPoint } from '../road.js';

const road = makeRoad();
const P = road.points, n = P.length, DT = 1 / 240;

function lap(cornerG, topKmh) {
  const car = createCar(spec);
  car.x = P[0].x; car.y = P[0].y; car.yaw = P[0].heading;
  let idx = 0, travelled = 0, t = 0, worstOff = 0, topSeen = 0;
  while (travelled < n && t < 1200) {
    const v = Math.max(car.vx, 1);
    const prev = idx;
    idx = nearestPoint(road, car.x, car.y, idx);
    travelled += (idx - prev + n) % n;
    const off = Math.hypot(P[idx].x - car.x, P[idx].y - car.y);
    worstOff = Math.max(worstOff, off);
    // steering: aim at a point ahead on the road (pure pursuit)
    const look = Math.round((6 + 0.9 * v) / road.step);
    const a = P[(idx + look) % n];
    const dx = a.x - car.x, dy = a.y - car.y;
    const ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy;  // target's sideways offset, left +
    const want = Math.atan(2 * spec.wheelbase * ly / (dx * dx + dy * dy));
    const lock = (spec.maxSteerDeg * Math.PI / 180) / (1 + Math.hypot(car.vx, car.vy) / spec.steerSpeedRef);
    // speed: slow enough for the tightest bend within braking distance ahead
    let target = topKmh / 3.6;
    const ahead = Math.round((v * v / (2 * 0.8 * 9.81) + 30) / road.step);
    for (let k = 0; k < ahead; k++) {
      const p = P[(idx + k) % n];
      const vc = Math.sqrt(cornerG * 9.81 * p.radius);
      const dist = k * road.step;
      target = Math.min(target, Math.sqrt(vc * vc + 2 * 0.8 * 9.81 * dist));
    }
    const err = target - car.vx;
    step(car, { throttle: err > 0 ? Math.min(1, err / 3) : 0, brake: err < -1 ? Math.min(1, -err / 5) : 0,
      steer: Math.max(-1, Math.min(1, want / lock)), handbrake: false, clutch: false }, DT);
    t += DT; topSeen = Math.max(topSeen, car.vx * 3.6);
  }
  return { t, worstOff, topSeen, done: travelled >= n };
}

let minR = Infinity; for (const p of P) minR = Math.min(minR, p.radius);
console.log(`Road: ${(road.length / 1000).toFixed(1)} km loop, ${road.width} m wide, tightest bend ${minR.toFixed(0)} m radius`);
let fails = 0;
for (const [name, g, top] of [['Easy pace (0.5 g corners, up to 110 km/h)', 0.5, 110], ['Normal pace (0.7 g, up to 150 km/h)', 0.7, 150], ['Fast (0.85 g, flat out)', 0.85, 230]]) {
  const r = lap(g, top);
  const flatOut = top > 200; // the robot itself isn't good at the limit; this one is for information
  const ok = r.done && (flatOut || r.worstOff < road.width / 2);
  if (!ok) fails++;
  const m = Math.floor(r.t / 60), s = Math.round(r.t % 60);
  console.log(`${flatOut ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${name}: lap ${m}:${String(s).padStart(2, '0')}, top ${r.topSeen.toFixed(0)} km/h, furthest from the centre line ${r.worstOff.toFixed(1)} m`);
}
process.exit(fails ? 1 : 0);
