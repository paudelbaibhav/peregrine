// A ghost that keeps you company over a long way (the story's last race): it drives a recording (ghost.js), but at your pace, a few car lengths ahead, and waits when you spin or stop.
// At one spot it slows down and stands still for good, and you go on alone. It is light and nothing else, like every ghost: nobody can touch it, and the physics never reads it.
// Plain maths (tested in Node, test/story.mjs). Whoever's drive the recording is, it needs no stop of its own: where it stops is said here.
import { TAPE, ghostAt } from '../ghost.js';
export const COMPANY = { ahead: [9, 26], sway: 0.05, pull: 0.45, most: 2.6, top: 82, gas: 9, brake: 11, stop: 7.5, away: 1200, see: 38, beside: 3.4, side: 0.9, near: 11 };      // (and S.near, S.clear: m from your car at which it fades in: it may stand right beside you, ghostcar.js SEEN)
// ahead: m it likes to be in front, slowly swinging between the two; pull: 1/s, how hard it makes up a gap; most: times the recording's own speed, and top: m/s; gas, brake: m/s2 it changes its speed with;
// stop: m/s2, how it brakes for its last rest; away: m before it at which it begins to draw ahead; see: m behind it you are, about, when it stands; beside: m to the side it waits at the start line; side: m it draws to the edge as it stops; near: m from it that count as standing beside it

// tape: { time, n, data } (ghost.js unpackTape); route: the way of the drive (routes.js); stop: metres along it where it stands still, or null
export function createCompany(tape, route, { stop = null, beside = 0, C = COMPANY } = {}) {
  // how far along the way each note of the recording is
  const K = tape.data.length / tape.n, U = new Float64Array(tape.n), hint = route.hint, u0 = route.u, off0 = route.off; route.reset(); for (let i = 0; i < tape.n; i++) U[i] = Math.max(i ? U[i - 1] : -9, route.at(tape.data[i * K], tape.data[i * K + 1])); Object.assign(route, { hint, u: u0, off: off0 });
  { const W = U.slice(), R = 36; for (let i = 0; i < tape.n; i++) { let s = 0, k = 0; for (let j = Math.max(0, i - R); j <= Math.min(tape.n - 1, i + R); j++) { s += W[j]; k++; } U[i] = s / k; } }      // (over three seconds: where it cuts a corner between two roads the way itself makes a small jump)
  const where = (t) => { const f = Math.min(tape.n - 1.001, Math.max(0, t / TAPE.dt)), i = f | 0; return U[i] + (U[i + 1] - U[i]) * (f - i); };
  const own = (t) => Math.max(0.5, (where(Math.min(tape.time, t + 0.4)) - where(Math.max(0, t - 0.4))) / 0.8);
  const S = { near: 1.4, clear: 2.8, t: 0, u: U[0], v: 0, still: 0, stood: false, clock: 0,
    reset() { Object.assign(S, { t: 0, u: U[0], v: 0, still: 0, stood: false, clock: 0 }); },
    // me: { u: metres along the way, v: m/s along it }; dt: s
    step(me, dt) {
      if (dt <= 0) return S; S.clock += dt; if (S.stood) { S.still += dt; return S; }
      const left = stop == null ? Infinity : stop - S.u, [a, b] = C.ahead, mv = Math.max(0, me.v), gap = S.u - me.u, most = Math.min(C.top, Math.max(12, own(S.t) * C.most));
      const want = (a + b) / 2 + (b - a) / 2 * Math.sin(S.clock * 2 * Math.PI * C.sway); let v = mv + (want - gap) * C.pull; if (gap > 3 * want && gap > 60) v = Math.min(v, mv * 0.6);      // (too far ahead: it waits)
      // before its last rest it draws away from you for the first time, by just as much as it takes that you see it brake, and come up to it standing
      if (left < C.away && mv > 3) { const T = Math.max(0, (stop - C.see - me.u) / (1.2 * mv)), q = T * T - 2 * left / C.stop, w = q > 0 ? C.stop * (T - Math.sqrt(q)) : most, k = Math.min(1, (C.away - left) / 150); v += (w - v) * k; }
      v = Math.max(0, Math.min(most, v));
      if (left < 60) v = Math.max(v, 1.5 + left * 0.15);      // (the last bit it goes by itself, also when you stand and look)
      const last = Math.sqrt(2 * C.stop * Math.max(0, left)); if (last < v) v = last; S.v += Math.max(-(S.v > last ? 1.3 * C.stop : C.brake) * dt, Math.min(C.gas * dt, v - S.v)); if (S.v < 0.2 && left < 1) S.v = 0.2;
      S.u += S.v * dt; if (stop != null && S.u >= stop - 0.02) { S.v = 0; S.stood = true; } S.u = Math.min(S.u, U[tape.n - 1], stop ?? Infinity);
      let i = Math.min(tape.n - 2, S.t / TAPE.dt | 0); while (i < tape.n - 2 && U[i + 1] <= S.u) i++; const w = U[i + 1] - U[i]; S.t = (i + (w > 1e-6 ? Math.min(1, Math.max(0, (S.u - U[i]) / w)) : 0)) * TAPE.dt; return S;
    },
    // where it is drawn (ghostcar.js asks): as ghostAt, with its real pace and its place across the road
    pose(_, out) {
      if (!ghostAt(tape, Math.min(tape.time, S.t), out)) return false; const start = beside * Math.max(0, 1 - Math.max(0, S.u - U[0]) / 45) ** 2, k = stop == null ? 0 : Math.max(0, 1 - Math.max(0, stop - S.u) / 40), d = start + C.side * k * k * (3 - 2 * k);
      out.x -= Math.sin(out.yaw) * d; out.y += Math.cos(out.yaw) * d; out.speed = S.v; if (S.stood) out.steer = 0; return true;
    },
    // the road it is on just now, as track.js locate() asks for it
    hintAt() { const P = route.points; let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].s <= S.u) a = m; else b = m; } return (P[a].R.base || 0) + P[a].i; },
    beside: (car) => { if (!S.stood) return false; const o = {}; S.pose(0, o); return Math.hypot(o.x - car.x, o.y - car.y) < C.near; },
    starts: U,
  }; return S;
}
