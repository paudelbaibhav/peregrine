// A beginner at the keys, for test/race.mjs: they see where the road goes about a second ahead, press keys fully or not at all, react a
// quarter of a second late and brake by feel. They know nothing of grip. stick: the same person with a controller, a thumb that aims roughly.
// (Shares nothing with the racing helper: it only sees the road and the car.)
import { createCar } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid, resetCar } from '../track.js';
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
export async function realTrack() { const track = makeTrack(), W = await loadWorld(track); track.ground = await loadGroundNode(); if (W) { track.solids = makeSolids(W.world, W.man.seed); } return track; }
export function beginnerLap(track, spec, who, { sd = 1, stick = false, prep = () => {}, onStep = null, maxT = 420, goal = track.length, from = 0 } = {}) {
  let seed = sd * 7919 + 13; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 5; i++) rnd();
  const P = track.points, n = P.length, L = LEVELS[who], car = createCar(spec); prep(car);
  const st = placeOnGrid(track, car, -from), next = () => ({ throttle: 1, brake: 0, steer: 0 });
  let hist = [], keys = next(), t = 0, gone = 0, prev = st.s, stuck = 0, look = 0, touch = -9, bang = -9, spun = false, wasOff = false;
  const o = { t: 0, done: false, hits: 0, hard: 0, resets: 0, spins: 0, offs: 0, offT: 0, slideT: 0, top: 0, presses: 0, helpT: 0, at: [] };
  while (t < maxT && gone < goal) {
    if (t >= look) {
      look = t + L.hold * (0.8 + 0.4 * rnd());
      const v = Math.hypot(car.vx, car.vy), i = st.loc.a, a = P[(i + Math.round(5 + v * L.see)) % n], dx = a.x - car.x, dy = a.y - car.y, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
      const err = Math.atan2(-s * dx + c * dy, c * dx + s * dy) - car.r * L.see * 0.45 + (rnd() - 0.5) * 0.03;      // (they feel how the car already turns)
      let most = 99; for (let k = 0; k < 160; k += 2) { const p = P[(i + k) % n]; most = Math.min(most, Math.sqrt(L.believe * 9.81 * p.radius + 2 * L.plan * 9.81 * k)); }
      const steer = stick ? Math.max(-1, Math.min(1, Math.round(err * 5 / 0.15) * 0.15)) : Math.abs(err) > (keys.steer ? 0.015 : 0.035) ? Math.sign(err) : 0;
      hist.push({ at: t + L.react, k: { throttle: v > most ? 0 : 1, brake: v > most + 2 ? 1 : 0, steer } });
    }
    while (hist.length && hist[0].at <= t) { const k = hist.shift().k; if (k.steer !== keys.steer) o.presses++; keys = k; }
    trackStep(track, car, { ...keys, handbrake: false, clutch: false }, DT, st); t += DT; if (onStep) onStep(car, st, t, keys);
    let ds = st.s - prev; if (ds < -track.length / 2) ds += track.length; if (ds > track.length / 2) ds -= track.length; gone += ds; prev = st.s;
    const v = Math.hypot(car.vx, car.vy), beta = v > 4 ? Math.abs(Math.atan2(car.vy, car.vx)) : 0, h = Math.max(st.hitWall || 0, st.hitSolid || 0);
    if (h > 0.5 && t - touch > 1) o.hits++; if (h > 4 && t - bang > 1) { o.hard++; o.at.push(Math.round(st.s)); bang = t; } if (h > 0) touch = t;
    const off = Math.abs(st.d) > st.ground.width / 2; if (off) o.offT += DT; if (off && !wasOff) o.offs++; wasOff = off;
    if (beta > 0.26) o.slideT += DT; if (beta > 1.2 && !spun) { o.spins++; spun = true; } if (beta < 0.3) spun = false; if (car.race && car.race.help > 0.02) o.helpT += DT; o.top = Math.max(o.top, v * 3.6);
    stuck = v < 1.5 || Math.cos(car.yaw - Math.atan2(st.loc.ty, st.loc.tx)) < -0.2 || (car.tip && Math.abs(car.tip.phi) > 1.2) ? stuck + DT : 0;
    if (stuck > 2.5 && t > 4) { o.resets++; resetCar(track, car, st, DT); stuck = 0; hist = []; keys = next(); prev = st.s; }
  }
  o.t = t; o.done = gone >= goal; return o;
}
export const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
