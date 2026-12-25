// A made-up driver on any way over the roads (routes.js, wayfind.js): keeps to its lane, slows for bends and for earth and sand, and looks ahead further the faster it goes. For test/routes.mjs, test/ways.mjs
// and tools/missions/times.mjs. vmax: the fastest it dares (m/s); a: m/s2 it dares in a bend; stop: it stands still at the end; gas, brake: how hard it uses the pedals
import { createCar, steerLock } from '../physics.js'; import { trackStep, standAt, SURFACES } from '../track.js';
const DT = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function lineOf(track, P, side = 0.4) {
  const n = P.length, O = P.map((p) => (p.R === track ? 0 : p.R.K.half * side)); for (let k = 0; k < 60; k++) for (let i = 1; i < n - 1; i++) O[i] = (O[i - 1] + O[i + 1]) / 2;
  let W = P.map((p, i) => [p.x - Math.sin(p.yaw) * O[i], p.y + Math.cos(p.yaw) * O[i]]); for (let k = 0; k < 70; k++) W = W.map((p, i) => (i && i < n - 1 ? [(W[i - 1][0] + 2 * p[0] + W[i + 1][0]) / 4, (W[i - 1][1] + 2 * p[1] + W[i + 1][1]) / 4] : p));
  return W;
}
// each(car, st, t): called after every step; a true answer ends the drive as done. -> { done, t, off (m from its line, at most), step (m, the biggest jump in height), hits, where }
export function driveWay(track, spec, P, { vmax = 27, a = 3.4, stop = false, gas = 0.8, brake = 0.5, slow = 3, start = null, each = null, side = 0.4, wait = 10 } = {}) {
  const n = P.length, W = lineOf(track, P, side), hold = (i) => { const q = P[Math.max(0, Math.min(n - 1, i))], f = SURFACES[q.R.points[q.i].surface]; return Math.min(1, f.grip / 0.95) ** 1.6; };      // (slower on earth, slower still on sand)
  const vt = W.map((p, i) => { const q = W[Math.min(n - 1, i + 6)], o = W[Math.max(0, i - 6)], d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; return Math.min(vmax, Math.sqrt(a * hold(i) / Math.max(1e-4, Math.abs(wrap(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(p[1] - o[1], p[0] - o[0]))) / (d / 2)))); });
  if (stop) vt[n - 1] = 2; for (let i = n - 2; i >= 0; i--) vt[i] = Math.min(vt[i], Math.sqrt(vt[i + 1] ** 2 + 2 * slow * hold(i) * Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1])));
  const car = createCar(spec), st = standAt(track, car, start || { x: W[0][0], y: W[0][1], yaw: P[0].yaw, hint: (P[0].R === track ? 0 : P[0].R.base) + P[0].i }); let j = 0, t = 0, last = 0, off = 0, step = 0, z = null, hits = 0, where = '';
  const say = (done, more = '') => ({ done, t, off, step, hits, where: more || where, car, st });
  while (t < 900) { const v = Math.hypot(car.vx, car.vy); let m = Infinity, jj = j; for (let i = j; i < Math.min(n, j + 24); i++) { const d = Math.hypot(W[i][0] - car.x, W[i][1] - car.y); if (d < m) { m = d; jj = i; } } if (jj > j) { j = jj; last = t; } if (t - last > wait) return say(false, `stuck at ${car.x | 0}, ${car.y | 0}`);
    const look = 5 + 0.34 * v; let i = j; while (i < n - 1 && Math.hypot(W[i][0] - car.x, W[i][1] - car.y) < look) i++; const al = wrap(Math.atan2(W[i][1] - car.y, W[i][0] - car.x) - car.yaw), want = Math.atan2(2 * (spec.wheelbase || 2.6) * Math.sin(al), look) * 1.15;
    trackStep(track, car, { steer: Math.max(-1, Math.min(1, want / steerLock(spec, v))), throttle: v < vt[j] - 0.3 ? gas : 0, brake: v > vt[j] + 0.8 ? brake : 0, handbrake: false, clutch: false }, DT, st); t += DT; if (t > 3 && m > off) { off = m; if (process.env.SAY) console.log(off.toFixed(1), car.x | 0, car.y | 0, P[j].s | 0, v.toFixed(1)); } if (z != null) step = Math.max(step, Math.abs(car.z - z)); z = car.z; if ((st.hitWall > 0.3 || st.hitSolid > 0.3) && !hits++) where = `hit at ${car.x | 0}, ${car.y | 0}`;
    if (each ? each(car, st, t) : j >= n - 5) return say(true); }
  return say(false, 'too slow');
}
