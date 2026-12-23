// Real crashes on the real track, and how loud their bang, their scraping and the engine are to the ear:  node tools/sound/crash.mjs
import { recorder } from './render_drive.mjs';
import { at, drive } from './scenes.mjs';
import { realWorld } from './world.mjs';
import { replay, LAYERS, loud } from './layers.mjs';

const SR = 48000;
export const INTO = {      // from metre s0, turned deg off the road, to one side (+1 left)
  'house wall, square': { s0: 200, deg: 80 }, 'house wall, at an angle': { s0: 200, deg: 40 }, rail: { s0: 1700, deg: 40 }, 'rail, grazing': { s0: 1700, deg: 12 }, 'rock wall': { s0: 1990, deg: 40 }, trunk: { trunk: true },
};
// the drive written down, with the hardest touch: { P, v: m/s into the thing, at: s }
export function crashInto(W, name, kmh, seconds = 2.6) {
  const o = INTO[name], T = W.track, P = [], rec = recorder({ track: T, land: W.land, log: (p, t) => P.push({ ...JSON.parse(JSON.stringify(p)), t }) }); rec.core.render = () => {};
  const d = at(T, o.s0 ?? 950, kmh / 3.6), track = { ...T, solids: null }; let v = 0, when = 0, t = 0;
  if (o.trunk) { const x = d.car.x + Math.cos(d.car.yaw) * 14 , y = d.car.y + Math.sin(d.car.yaw) * 14; track.solids = (a, b, reach) => (Math.hypot(x - a, y - b) < reach + 0.35 ? [{ x, y, r: 0.35 }] : []); }
  else d.car.yaw += (o.side ?? 1) * o.deg * Math.PI / 180;
  const step = rec.step; rec.step = (car, st, i) => { t += 1 / 240; const h = Math.max(st.hitWall || 0, st.hitSolid || 0); if (h > v) { v = h; when = t; } step(car, st, i); };
  drive(rec, { ...d, track }, seconds, () => ({ throttle: 0.4 })); return { P, v, at: when };
}
// loudest tenth of a second of some layers (dB, as the ear weighs it) from a to b
export const top = (x, a, b) => { let m = -99; for (let i = Math.max(0, a * SR | 0); i + 4800 <= Math.min(x.length, b * SR); i += 1200) m = Math.max(m, loud(x.subarray(i, i + 4800))); return m; };
export function hear(c, inside = 0) { const L = (k) => replay(c.P, k, inside).L, hit = L(['hits']), rub = L(['body']), eng = L(LAYERS.engine); return { bang: top(hit, c.at - 0.05, c.at + 0.3), rub: top(rub, c.at, 99), engine: top(eng, c.at - 0.4, c.at) }; }
if (process.argv[1] && process.argv[1].endsWith('crash.mjs')) { const W = await realWorld(); for (const n in INTO) for (const kmh of [30, 60, 100]) { const c = crashInto(W, n, kmh), r = hear(c); console.log(`${n} ${kmh} km/h`.padEnd(38), `${c.v.toFixed(1)} m/s into it: bang ${r.bang.toFixed(0)}, scraping ${r.rub.toFixed(0)}, engine before ${r.engine.toFixed(0)} dB`); } }
