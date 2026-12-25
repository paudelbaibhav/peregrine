// What the wide land past the lap sounds like where the listener is (Dec 25): which of its places it is, how near its rivers run and how near the long fall comes down. Read from the
// world's own plan (rivers.js, drynorth.js, the lists in worlds/<id>/roads.js); plain maths. signals.js hear() asks for it whenever the car is off the lap; nature.js knows who calls there.
import { WORLD } from '../world.js';
import { dryAt, bedAt } from '../drynorth.js';
import { clamp, smooth } from './kit.js';
// loud: how loud a river is right beside it, near: m at which it is half that. A wide slow one is a wide soft sound, a stream over stones is bright and small
export const RIVERS = { Karnali: { loud: 0.36, near: 34 }, khola: { loud: 0.62, near: 13 }, 'jhulunge khola': { loud: 0.72, near: 24 }, jharana: { loud: 0.6, near: 12 }, 'baluwa khola': { loud: 0.34, near: 10 } };
export function wideAt(track, cam, away = null) {
  const o = { place: 'hills', trees: 0.3, stream: 0, sx: 0, sy: 0, fall: 0, fx: 0, fy: 0, dry: dryAt(cam.x, cam.y) }, N = track.net, W = WORLD.wild, name = away && away.name, z = cam.z ?? 0; let who = null;
  for (const r of (N && N.rivers && N.rivers.list) || []) { const K = RIVERS[r.name] || RIVERS.khola; let b = 1e18, q = null; for (const p of r.P) { const d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2; if (d < b) { b = d; q = p; } } if (!q || b > 90000) continue;
    const i = r.P.indexOf(q), s = r.P[i ? i - 1 : 1], l = Math.hypot(q.x - s.x, q.y - s.y) || 1, across = Math.abs(((cam.x - q.x) * (q.y - s.y) - (cam.y - q.y) * (q.x - s.x)) / l), along = Math.max(0, Math.sqrt(Math.max(0, b - across * across)) - l);
    const d = Math.max(0, Math.hypot(Math.max(0, across - q.half), along, Math.max(0, z - q.z - 3))), g = Math.max(0, K.loud * 1.06 / (1 + (d / K.near) ** 1.5) - 0.02); if (g > o.stream) { o.stream = g; o.sx = q.x; o.sy = q.y; who = r.name; } }
  const F = WORLD.falls; if (F) { const top = F.lip, low = F.pool, dz = Math.max(0, z - top, low - z), d = Math.hypot(F.at[0] - cam.x, F.at[1] - 14 - cam.y, dz); o.fall = Math.max(0, 1.5 / (1 + (d / 60) ** 1.45) - 0.02); o.fx = F.at[0]; o.fy = F.at[1] - 14; }
  const wild = W && ((name && (W.jungle.includes(name) || W.sand.includes(name))) || W.grass.some(([x, y, r]) => Math.hypot(x - cam.x, y - cam.y) < r + 80));
  o.place = wild ? 'jungle' : who === 'Karnali' && o.stream > 0.05 ? 'shore' : o.stream > 0.14 || o.fall > 0.2 ? 'river' : o.dry > 0.5 ? 'dry' : cam.y < (W ? W.plain : -1e9) ? 'plain' : name && /Chiya|Danda/.test(name) ? 'tea' : 'hills';
  o.jungle = wild ? 1 : 0; o.homes = WORLD.dry && WORLD.dry.village && name === WORLD.dry.village[0] && bedAt(cam.x, cam.y) > 20 ? 1 : 0; o.trees = wild ? 0.75 : clamp(0.28 * (1 - 0.85 * o.dry), 0.03, 1); o.high = smooth(1330, 1400, z) * (1 - 0.5 * (wild ? 1 : 0)); return o;
}
