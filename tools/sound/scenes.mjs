// Short drives for listening and measuring: the real physics on the real track, with the keys a player would press.
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { createCar, steerLock } from '../../physics.js';
import { trackStep, placeOnGrid, START_FINISH_AT } from '../../track.js';
import { DT } from '../../test/robot.mjs';

export const at = (track, s, v = 0) => { const car = createCar(SABRE_WRS), st = placeOnGrid(track, car, START_FINISH_AT - s); car.vx = v; if (v > 1) { let g = 1; while (g < 6 && v / SABRE_WRS.wheelRadius * SABRE_WRS.gears[g - 1] * SABRE_WRS.finalDrive * 9.549 > 3800) g++; car.gear = g; car.rpm = v / SABRE_WRS.wheelRadius * SABRE_WRS.gears[g - 1] * SABRE_WRS.finalDrive * 9.549; } return { car, st, track }; };
// keep the road: the steering a driver would use, at key strength
export function keep({ car, st, track }) {
  const P = track.points, a = P[(st.hint + Math.round(6 + 0.9 * Math.max(car.vx, 1))) % P.length], dx = a.x - car.x, dy = a.y - car.y, ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy;
  return Math.max(-1, Math.min(1, Math.atan(2 * SABRE_WRS.wheelbase * ly / (dx * dx + dy * dy)) / steerLock(SABRE_WRS, Math.hypot(car.vx, car.vy))));
}
export function drive(rec, d, seconds, keys) {
  const one = {};
  for (let k = 0; k < seconds / DT; k++) {
    const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, ...keys(k * DT, d) };
    for (const b of ['toggleDsc', 'toggleMode', 'shiftUp', 'shiftDown']) if (input[b]) { if (one[b + input[b]]) input[b] = false; else one[b + input[b]] = true; }
    trackStep(d.track, d.car, input, DT, d.st); rec.step(d.car, d.st, input);
  }
}
const road = (d, more = {}) => ({ steer: keep(d), ...more });
export const SCENES = {
  launch(rec, track) { const d = at(track, 1660); drive(rec, d, 2.6, () => ({})); drive(rec, d, 7.5, (t, x) => road(x, { throttle: 1 })); drive(rec, d, 1.8, (t, x) => road(x)); drive(rec, d, 2.2, (t, x) => road(x, { brake: 1 })); },
  limiter(rec, track) { const d = at(track, 1660); d.car.mode = 'manual'; drive(rec, d, 1.4, () => ({})); drive(rec, d, 4.5, (t, x) => road(x, { throttle: 1 })); drive(rec, d, 1.5, (t, x) => road(x)); },
  city(rec, track) { const d = at(track, 4260, 14); drive(rec, d, 9, (t, x) => road(x, { throttle: x.car.vx < 24 ? 1 : 0 })); },
  alley(rec, track) { const d = at(track, 3860, 11); drive(rec, d, 6, (t, x) => road(x, { throttle: x.car.vx < 13 ? 1 : 0 })); },
  gravel(rec, track) { const d = at(track, 960, 17); drive(rec, d, 7, (t, x) => road(x, { throttle: x.car.vx < 17 ? 1 : 0 })); },
  ford(rec, track) { const d = at(track, 1215, 15); drive(rec, d, 9, (t, x) => road(x, { throttle: x.car.vx < 16 ? 1 : 0 })); },
  drift(rec, track) { const d = at(track, 2480, 23); drive(rec, d, 0.6, (t, x) => road(x, { toggleDsc: true, throttle: 0.4 })); drive(rec, d, 0.9, () => ({ steer: 1, handbrake: true })); drive(rec, d, 2.2, () => ({ steer: -1, throttle: 1 })); drive(rec, d, 1.5, () => ({ brake: 1 })); },
  wall(rec, track) { const d = at(track, 200, 17); drive(rec, d, 1.2, (t, x) => road(x, { throttle: 1 })); drive(rec, d, 2.6, (t) => ({ throttle: t < 0.7 ? 1 : 0, steer: t < 0.9 ? -1 : 0 })); },
  rail(rec, track) { const d = at(track, 2300, 24); drive(rec, d, 0.6, (t, x) => road(x)); drive(rec, d, 3, (t) => ({ throttle: t < 0.8 ? 1 : 0, steer: t < 0.45 ? 1 : 0 })); },
  summit(rec, track) { const d = at(track, 2700); rec.core.event({ type: 'running' }); drive(rec, d, 20, () => ({})); },
  tour(rec, track) { for (const k of ['launch', 'city', 'alley', 'gravel', 'ford', 'drift', 'wall', 'rail']) SCENES[k](rec, track); },
};
