// A simple robot driver for the tests: follows the track's centre line (pure pursuit) at a speed that
// respects the grip of the ground ahead. Shared by test/lap.mjs and test/track.mjs.
import { createCar, steerLock } from '../physics.js';
import { trackStep, placeOnGrid, START_FINISH_AT } from '../track.js';

export const DT = 1 / 240;

// One lap. cornerG: how hard the robot corners (in g, times the surface's grip); topKmh: its speed limit.
// onStep(car, state, t, input) is called after every physics step.
// from, len: a short run in place of the lap: standing start at `from` m round the lap, over after `len` m
export function robotLap(track, spec, cornerG, topKmh, onStep = () => {}, { from = START_FINISH_AT, len = track.points.length } = {}) {
  const P = track.points, n = P.length;
  const car = createCar(spec);
  const st = placeOnGrid(track, car, START_FINISH_AT - from);
  let t = 0, travelled = 0, prev = st.hint, idx = st.hint, worstOff = -Infinity, top = 0, wallHits = 0;
  while (travelled < len && t < 900) {
    const v = Math.max(car.vx, 1);
    const a = P[(idx + Math.round(6 + 0.9 * v)) % n];
    const dx = a.x - car.x, dy = a.y - car.y;
    const ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy;     // target's sideways offset, left +
    const want = Math.atan(2 * spec.wheelbase * ly / (dx * dx + dy * dy));
    const lock = steerLock(spec, Math.hypot(car.vx, car.vy));
    let target = topKmh / 3.6;
    const ahead = Math.round(v * v / (2 * 0.7 * 9.81) + 30);
    for (let k = 0; k < ahead; k++) {
      const p = P[(idx + k) % n];
      const vc = Math.sqrt(cornerG * p.grip * 9.81 * p.radius);
      target = Math.min(target, Math.sqrt(vc * vc + 2 * 0.7 * p.grip * 9.81 * k));
    }
    const err = target - car.vx;
    const input = { throttle: err > 0 ? Math.min(1, err / 3) : 0, brake: err < -1 ? Math.min(1, -err / 5) : 0,
      steer: Math.max(-1, Math.min(1, want / lock)), handbrake: false, clutch: false };
    trackStep(track, car, input, DT, st);
    travelled += (st.hint - prev + n) % n; prev = st.hint; idx = st.hint;
    worstOff = Math.max(worstOff, Math.abs(st.d) - st.ground.width / 2); // how far the car's centre went past the road edge (+)
    top = Math.max(top, car.vx * 3.6);
    if (st.hitWall > 0) wallHits++;
    t += DT;
    onStep(car, st, t, input);
  }
  return { t, done: travelled >= len, worstOff, top, wallHits, car, st };
}

export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
