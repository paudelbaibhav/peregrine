// One other player's car, as this computer knows it (Dec 26). News of it is always a little old (a twentieth to a third of a second), so it is driven on from there to this very moment with the game's own physics
// and the keys its driver holds. What was guessed wrong is eased away in a tenth of a second. Measured on drives at the keys: 95 of 100 looks are less than 10 cm out between Nepal and Europe (test/friends.mjs).
// Plain logic (tested in Node); what is drawn of it is trafficcars.js, who is in the room is friends.js.
//
// Two cars that touch: everybody is the boss of their own car. Both computers work the hit out for themselves at the same moment, with the same rule (crash.js carsHit), and each keeps what it did to its own car.
//   - news written before the hit arrives after it: what the hit did to the other car is done to it again on the way to now (`hits`)
//   - a touch that only one of the two saw (a graze, a bad line) is told to the other, who takes their half of it then (`told`)
// Soft: one can drive through it. After R (2 s), while its driver is in the menu, and when nothing has been heard of it for a while; and then until the two cars are clear of each other.
import { envFor, locate, groundAt } from '../track.js';
import { step, createCar } from '../physics.js';
import { raceStep } from '../race.js';
import { carsTouch, carsHit, boxesOverlap, rollKick, sideways, hitHeight, restitution, isGhost, createTip, stepTip, onWheels, slideBody, cgHeightAt } from '../crash.js';
export const FRIEND = { dt: 1 / 240, look: 12, ease: 0.12, jump: 5, late: 0.6, on: 0.8, near: 320, same: 0.35, reach: 7, level: 1.8, lost: 8, see: 0.4, told: 25 };
// look: physics steps between two looks at the ground under it; ease: s; jump: m, put there at once; late: s past the next news when it turns soft, on: and s more that it still drives on (a full computer passes news on up to a second late: standing still and then jumping looks worse than driving on); near: m, past it no physics, only on along its curve;
// same: s, two hits closer than this are one; reach: m between two cars that may touch; level: m, one road over the other; lost: s until it is not drawn any more; see: how much of it shows while soft; told: m/s, the hardest push taken on somebody's word
const DT = FRIEND.dt, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TAKE = ['x', 'y', 'yaw', 'vx', 'vy', 'r', 'ax', 'ay', 'steer', 'rpm', 'shiftTimer', 'pedalMemory', 'clutch', 'gear', 'mode', 'dscOff'];

export function createFriend({ track, spec }) {
  const car = createCar(spec), err = { x: 0, y: 0, yaw: 0 }; car.tip = createTip(); let T = 0, news = null, env = null, n = 0, hint = -1, hits = [], felt = [], far = false, soft = true, mild = false, spin = 0, seen = 0, blinkT = 0;
  const S = { hits: 0, told: 0, worst: 0, news: 0, jump: 0 };
  function run() {
    if (far) { const c = Math.cos(car.yaw), s = Math.sin(car.yaw), v = Math.hypot(car.vx, car.vy); car.x += (car.vx * c - car.vy * s) * DT; car.y += (car.vx * s + car.vy * c) * DT; if (v > 1) car.yaw += car.r * DT; return; }
    if (!env || n++ % FRIEND.look === 0) { const l = locate(track, car.x, car.y, hint); hint = l.i; env = { ...envFor(track, car, l) }; }
    if (onWheels(car)) (spec.race ? raceStep : step)(car, news.keys, DT, env); else slideBody(car, env, DT);
    if (car.tip.phi || car.tip.w) { const by = stepTip(car, DT); if (by) { car.x -= Math.sin(car.yaw) * by; car.y += Math.cos(car.yaw) * by; } }
  }
  const drawn = () => ({ x: car.x + err.x, y: car.y + err.y, yaw: car.yaw + err.yaw });
  const push = (c, H) => { const m = c.spec.mass, co = Math.cos(c.yaw), s = Math.sin(c.yaw), X = H.jx / m, Y = H.jy / m; c.vx += X * co + Y * s; c.vy += -X * s + Y * co; c.r += (H.x * H.jy - H.y * H.jx) / c.Iz; };
  const body = () => ({ ...drawn(), a: car.a, b: car.b, spec, ghost: 0 });
  const last = () => (news ? news.t + news.every + FRIEND.late : -Infinity);      // until when its news is good
  const until = () => last() + (news && news.away ? 0 : FRIEND.on);
  const F = { S, car, spec, drawn, body, get soft() { return soft; }, get news() { return news; }, get T() { return T; }, get far() { return far; }, get hint() { return hint; }, late: (now) => now > last(),
    // what came over the line (wire.js unpack); now: s on the room's clock; me: your car, slot: your place in the room (which pushes are meant for you)
    take(m, now, me = null, slot = -1) {
      if (news && m.t <= news.t) return false; const was = news ? drawn() : null; S.news++; news = m; far = !!me && Math.hypot(m.x - me.x, m.y - me.y) > FRIEND.near;
      for (const k of TAKE) car[k] = m[k]; car.tip.phi = m.phi; car.tip.w = m.w; car.tip.piv = -1; car.tip.onBody = Math.abs(m.phi) > 0.9; if (spec.race) car.race = m.race ? { ...m.race } : undefined; hint = m.hint; env = null; n = 0;
      hits = hits.filter((h) => h.t > m.t); let k = 0; const to = Math.min(T || now, until()); T = m.t;
      while (T + DT / 2 < to) { run(); T += DT; while (k < hits.length && hits[k].t <= T + DT / 2) { const h = hits[k++]; push(car, h); car.x += h.px; car.y += h.py; } }
      if (was) { err.x = was.x - car.x; err.y = was.y - car.y; err.yaw = wrap(was.yaw - car.yaw); const e = Math.hypot(err.x, err.y); S.jump = Math.max(S.jump, e); if (e > FRIEND.jump) err.x = err.y = err.yaw = 0; }
      if (me && (!soft || mild) && !m.ghost && !m.away && !isGhost(me)) for (const h of m.hits) if (h.to === slot && !felt.some((f) => Math.abs(f - h.t) < FRIEND.same)) {
        const d = drawn(); if (Math.hypot(d.x - me.x, d.y - me.y) > 20) continue; const most = me.spec.mass * FRIEND.told, j = Math.hypot(h.jx, h.jy), f = j > most ? most / j : 1; push(me, { ...h, jx: h.jx * f, jy: h.jy * f }); S.told++;
      }
      return true;
    },
    // on to this moment. Never further than its news is good for
    to(now) { if (!news) return; const end = Math.min(now, until()); while (T + DT / 2 < end) { run(); T += DT; spin += car.vx * DT / spec.wheelRadius; } const q = Math.exp(-DT / FRIEND.ease); err.x *= q; err.y *= q; err.yaw *= q; },
    // after a step of yours: do the two touch? st: your car's state (track.js), where a hit is written down as a wall's is. apart: one of the two is in a race and the other isn't. -> what to tell them: { t, jx, jy, x, y }, or null
    touch(me, st, now, apart = false) {
      if (!news) return null; const cause = apart || news.ghost || news.away || now > last(); if (cause) { mild = !apart && !news.ghost && !news.away && (!soft || mild); soft = true; return null; } const d = drawn(); if (soft) { if (Math.hypot(d.x - me.x, d.y - me.y) < FRIEND.reach && boxesOverlap(me, body())) return null; soft = mild = false; }
      if (felt.length && felt[0] < now - 2) felt = felt.filter((f) => f > now - 2); if (isGhost(me) || Math.hypot(d.x - me.x, d.y - me.y) > FRIEND.reach || Math.abs((me.z ?? 0) - (env ? env.ground.height : F.height(d))) > FRIEND.level) return null;
      const D = { ...car, ...d, spec, Iz: car.Iz }, t = carsTouch(me, D); if (!t) return null; const h = carsHit(me, D, t), s = spec.mass / (me.spec.mass + spec.mass), H = { t: now, jx: -h.jx, jy: -h.jy, x: t.x - d.x, y: t.y - d.y, px: -t.nx * t.depth * (1 - s), py: -t.ny * t.depth * (1 - s) };
      me.x += t.nx * t.depth * s; me.y += t.ny * t.depth * s; car.x += H.px; car.y += H.py; hits.push(H); if (!(h.vn > 0)) return null;
      car.vx = D.vx; car.vy = D.vy; car.r = D.r; felt.push(now); S.hits++; S.worst = Math.max(S.worst, h.vn); rollKick(me, sideways(me, h.jx, h.jy), hitHeight(me.spec, 'wall'));
      if (st) { st.hitSolid = Math.max(st.hitSolid || 0, h.vn); if (st.hits) st.hits.push({ kind: 'car', ax: t.x - me.x, ay: t.y - me.y, nx: t.nx, ny: t.ny, vn: h.vn, jx: h.jx, jy: h.jy, vt: h.vt, e: restitution(h.vn), low: 0.25, high: 0.95 }); }
      return H;
    },
    height(d = drawn()) { const l = locate(track, d.x, d.y, hint); return groundAt(track, l).height; },
    // once a picture: everything trafficcars.js, the sound and the small map want to know, written into C
    show(C, dt, now) {
      if (!news) { C.show = 0; C.z = null; return C; } const d = drawn(), l = locate(track, d.x, d.y, hint), g = groundAt(track, l), c = Math.cos(d.yaw), s = Math.sin(d.yaw), mid = (car.a - car.b) / 2, stands = now > until();
      if (C.z == null) { C.pitch = C.lean = 0; seen = 0; } C.up[0] = -(g.slopeAlong * l.tx - g.slopeSide * l.ty); C.up[1] = -(g.slopeAlong * l.ty + g.slopeSide * l.tx);
      const v = stands || news.away ? 0 : 1; C.x = d.x + c * mid; C.y = d.y + s * mid; C.yaw = d.yaw; C.vx = car.vx * v; C.vy = car.vy * v; C.v = Math.hypot(C.vx, C.vy); C.z = g.height; C.steer = car.steer; C.spin = spin; C.brake = news.keys.brake > 0.1 && car.gear > 0 ? 1 : 0; C.blink = [0, 1, -1, 2][news.blink]; C.beep = news.horn && !stands ? 0.2 : 0; C.lights = news.lights;
      const e = Math.min(1, dt * 8); C.pitch += (clamp(car.ax * v * 0.0015, -0.015, 0.015) - C.pitch) * e; C.lean += (clamp(car.ay * v * 0.0015, -0.018, 0.018) - C.lean) * e; C.roll = car.tip.phi; C.mid = mid; C.high = spec.cgHeight; C.lift = C.roll ? cgHeightAt(spec, C.roll) - spec.cgHeight : 0;
      blinkT = news.ghost ? blinkT + dt : 0; const want = now > last() + FRIEND.lost && !news.away ? 0 : news.ghost ? (blinkT % 0.25 < 0.125 ? 0.35 : 0.8) : soft || stands ? FRIEND.see : 1; seen = news.ghost ? want : seen + clamp(want - seen, -dt * 3, dt * 3); C.show = seen; C.at = l; C.ground = g; C.road = v ? 'on' : 'still'; return C;
    } };
  return F;
}
export const picture = (model) => ({ id: 0, model, road: 'on', colour: 0, flake: 0, plate: 0, spec: null, x: 0, y: 0, z: null, yaw: 0, vx: 0, vy: 0, v: 0, up: [0, 0, 1], pitch: 0, lean: 0, roll: 0, lift: 0, mid: 0, high: 0.5, steer: 0, brake: 0, blink: 0, spin: 0, show: 0, beep: 0 });
