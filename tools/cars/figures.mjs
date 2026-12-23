// What every car's physics gives against its published figures, and what the automatic does in a start and in a donut.
//   node tools/cars/figures.mjs [id ...]
import { CARS } from '../../cars/index.js'; import { specOf } from '../../car.js'; import { createCar, step } from '../../physics.js';
const only = process.argv.slice(2), G = 9.81, dt = 1 / 240, off = { throttle: 0, brake: 0, steer: 0, handbrake: false };
export function figures(spec) {
  let c = createCar(spec), t = 0, d = 0, m = {}, sh = [], g = 1, top = 0; const go = { ...off, throttle: 1 };
  while (t < 90) { step(c, go, dt); t += dt; if (c.gear !== g) { sh.push(`${g}>${c.gear}@${(c.vx * 3.6).toFixed(0)}`); g = c.gear; } for (const k of [100, 160, 200, 300]) if (!m[k] && c.vx * 3.6 >= k) m[k] = t; }
  top = c.vx * 3.6;
  c = createCar(spec); c.vx = 101 / 3.6; c.gear = 4; let x = 0; while (c.vx > 0.05) { step(c, { ...off, brake: 1 }, dt); if (c.vx * 3.6 <= 100) x += c.vx * dt; }
  const circle = (R, dsc = true) => { let best = 0; for (let v = 6; v < 90; v += 0.5) { const q = createCar(spec); q.vx = v; q.gear = Math.min(spec.gears.length, v > 40 ? 5 : 3); q.mode = 'manual'; let ok = true, s = 0; for (let i = 0; i < 240 * 5; i++) { const want = v / R, e = want - q.r; s = Math.max(-1, Math.min(1, s + e * dt * 6)); const keep = Math.max(0, Math.min(1, (v - q.vx) * 2 + 0.25)); step(q, { ...off, steer: s, throttle: keep }, dt); } if (Math.abs(q.r - v / R) > 0.04 * v / R || q.vx < v * 0.96) ok = false; if (ok) best = v; else if (best) break; } return best * best / R / G; };
  // a donut from rest, full throttle and lock with the control off: which gears it goes through
  c = createCar(spec); c.dscOff = true; let dg = 1, ds = []; for (let i = 0; i < 240 * 10; i++) { step(c, { ...go, steer: 1 }, dt); if (c.gear !== dg) { ds.push(c.gear); dg = c.gear; } }
  return { m, top, x, g50: circle(50), g150: circle(150), g200: 0, sh, ds };
}
if (process.argv[1].endsWith('figures.mjs')) for (const e of CARS) { if (only.length && !only.includes(e.id)) continue; const spec = specOf(await import('../../cars/' + e.file)), p = spec.published || {}, f = figures(spec), n = (v, k = 1) => v == null ? '-' : v.toFixed(k);
  console.log(`${e.id.padEnd(11)} 0-100 ${n(f.m[100], 2)} (${p.zeroTo100s ?? '-'})  0-160 ${n(f.m[160])} (${p.zeroTo160s ?? '-'})  0-200 ${n(f.m[200])}  0-300 ${n(f.m[300])}  top ${n(f.top, 0)} (${p.topSpeedKmh ?? '-'})  100-0 ${n(f.x)} (${p.brake100m ?? '-'})  50 m ${n(f.g50, 2)} g (${p.skidpadG ? p.skidpadG[0] : '-'})  150 m ${n(f.g150, 2)} g | ${f.sh.slice(0, 9).join(' ')} | donut ${f.ds.slice(0, 12).join(',')}`); }
