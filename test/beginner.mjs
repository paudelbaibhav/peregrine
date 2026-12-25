// A beginner at the keys, for test/race.mjs: they see where the road goes about a second ahead, press keys fully or not at all, react a
// quarter of a second late and brake by feel. They know nothing of grip. stick: the same person with a controller, a thumb that aims roughly.
// (Shares nothing with race.js: it only sees the road and the car.)
import { createCar } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid, standAt, resetCar } from '../track.js';
import { planSide } from '../netside.js';
import { lineOf } from './waydriver.mjs';
import { makeSolids } from '../solids.js';
import { loadGroundNode } from '../ground.js';
import { loadWorld } from './world.mjs';
export const DT = 1 / 240;
export const LEVELS = {   // see: s they look ahead; react: s; believe: the corner they think is fine (g); plan: how late they brake (g); hold: s between two looks
  careful: { see: 1.1, react: 0.25, believe: 0.75, plan: 0.75, hold: 0.09 },
  normal: { see: 0.95, react: 0.28, believe: 1.0, plan: 0.95, hold: 0.10 },
  hasty: { see: 0.85, react: 0.32, believe: 1.4, plan: 1.2, hold: 0.12 },
  flat: { see: 0.85, react: 0.28, believe: 99, plan: 9, hold: 0.10 },      // never lifts and never brakes
};
// side: with everything that stands beside the roads past the lap too (netside.js)
export async function realTrack(side = false) { const track = makeTrack(), W = await loadWorld(track); track.ground = await loadGroundNode(); if (side && track.net) { track.side = planSide(track, []); track.net.blocks = track.side.blocks; } if (W) { track.solids = makeSolids(W.world, W.man.seed); } return track; }
// way: over other roads instead of round the lap (routes.js, wayfind.js), from its first point to its end
export function beginnerLap(track, spec, who, { sd = 1, stick = false, prep = () => {}, onStep = null, maxT = 420, goal = track.length, from = 0, way = null } = {}) {
  let seed = sd * 7919 + 13; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 5; i++) rnd();
  const P = way ? wayLine(track, way) : track.points, n = P.length, L = LEVELS[who], car = createCar(spec); prep(car); if (way) { way.reset(); goal = way.len; }
  const at = (k) => P[way ? Math.min(n - 1, k) : k % n], st = way ? standAt(track, car, { ...way.start, x: P[0].x, y: P[0].y }) : placeOnGrid(track, car, -from), next = () => ({ throttle: 1, brake: 0, steer: 0 });
  let hist = [], keys = next(), t = 0, gone = 0, prev = st.s, stuck = 0, look = 0, touch = -9, bang = -9, spun = false, wasOff = false;
  const o = { t: 0, done: false, hits: 0, hard: 0, resets: 0, spins: 0, offs: 0, offT: 0, slideT: 0, top: 0, presses: 0, at: [] };
  while (t < maxT && gone < goal) {
    if (t >= look) {
      look = t + L.hold * (0.8 + 0.4 * rnd());
      const v = Math.hypot(car.vx, car.vy), i = way ? way.hint : st.loc.a, a = at(i + Math.round(5 + v * L.see)), dx = a.x - car.x, dy = a.y - car.y, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
      const err = Math.atan2(-s * dx + c * dy, c * dx + s * dy) - car.r * L.see * 0.45 + (rnd() - 0.5) * 0.03;      // (they feel how the car already turns)
      let most = 99; for (let k = 0; k < 160; k += 2) { const p = at(i + k); most = Math.min(most, Math.sqrt(L.believe * 9.81 * p.radius + 2 * L.plan * 9.81 * k)); }
      const steer = stick ? Math.max(-1, Math.min(1, Math.round(err * 5 / 0.15) * 0.15)) : Math.abs(err) > (keys.steer ? 0.015 : 0.035) ? Math.sign(err) : 0;
      hist.push({ at: t + L.react, k: { throttle: v > most ? 0 : 1, brake: v > most + 2 ? 1 : 0, steer } });
    }
    while (hist.length && hist[0].at <= t) { const k = hist.shift().k; if (k.steer !== keys.steer) o.presses++; keys = k; }
    trackStep(track, car, { ...keys, handbrake: false, clutch: false }, DT, st); t += DT; if (onStep) onStep(car, st, t, keys);
    let ds = way ? 0 : st.s - prev; if (way) gone = way.at(car.x, car.y, car.z); if (ds < -track.length / 2) ds += track.length; if (ds > track.length / 2) ds -= track.length; gone += ds; prev = st.s;
    const v = Math.hypot(car.vx, car.vy), beta = v > 4 ? Math.abs(Math.atan2(car.vy, car.vx)) : 0, h = Math.max(st.hitWall || 0, st.hitSolid || 0);
    if (h > 0.5 && t - touch > 1) o.hits++; if (h > 4 && t - bang > 1) { o.hard++; o.at.push(Math.round(st.s)); bang = t; } if (h > 0) touch = t;
    const off = way ? way.off > 6 : Math.abs(st.d) > st.ground.width / 2; if (off) o.offT += DT; if (off && !wasOff) o.offs++; wasOff = off;
    if (beta > 0.26) o.slideT += DT; if (beta > 1.2 && !spun) { o.spins++; spun = true; } if (beta < 0.3) spun = false; o.top = Math.max(o.top, v * 3.6);
    stuck = v < 1.5 || Math.cos(car.yaw - (way ? P[way.hint].yaw : Math.atan2(st.loc.ty, st.loc.tx))) < -0.2 || (car.tip && Math.abs(car.tip.phi) > 1.2) ? stuck + DT : 0;
    if (stuck > 2.5 && t > 4) { o.resets++; resetCar(track, car, st, DT); stuck = 0; hist = []; keys = next(); prev = st.s; }
  }
  o.t = t; o.done = gone >= goal; return o;
}
export const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
// a way as such a driver sees it: the line they aim along, a little left of the middle, and how tight it bends
export function wayLine(track, way) {
  const W = lineOf(track, way.points, 0.25), n = W.length, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  return W.map(([x, y], i) => { const a = W[Math.max(0, i - 5)], b = W[Math.min(n - 1, i + 5)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]), k = i > 4 && i < n - 5 ? Math.abs(wrap(h([x, y], b) - h(a, [x, y]))) / (d / 2) : 0; return { x, y, yaw: h(a, b), radius: 1 / Math.max(1e-4, k) }; });
}
