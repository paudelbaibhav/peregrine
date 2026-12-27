// A race day of the story (Dec 27): the others are times and nothing else. No car of theirs is on the road (his rule: no robot drivers), only the light of Tara's, as the light of your best lap is.
// Each rival drives the pace driver's recording of the way (story/ghosts/<id>.json) at their own pace, so where they are at any second is known, and with it your place. Plain logic (tested in Node, test/story.mjs).
//   the pace driver is a made-up one that never tires (tools/story/ghosts.mjs), so a good drive at the keys takes about a fifth longer than it: `m.race.rivals` count from there
import { TAPE, ghostAt } from '../ghost.js';
export const RACE = { hand: 1.12, real: 1.12, cls: { A: 1, B: 0.93, C: 0.88 }, ease: 0.03, most: 0.18 };
// hand: what the keys cost against the pace driver; real: more with the real physics; cls: a stronger car's share of the time; ease: how much slower the others are for each time it was not enough, and at the most
export const NAMES = ['Tara', 'Prakash', 'Sita', 'Dorje', 'Manish', 'Anu', 'Bishal', 'Rohan', 'Laxmi'];

// tape: unpackTape's, or null (then the others are times alone); route: the way. -> what a race needs to know. lost: how often it was not enough
export function createRace(m, tape, route, { easy = true, carClass = 'A', lost = 0 } = {}) {
  const base = (tape ? tape.time : route.len / 27) * RACE.hand * (easy ? 1 : RACE.real) * RACE.cls[carClass] * (1 + Math.min(RACE.most, RACE.ease * lost)), T = m.race.rivals.map((r) => r * base), of = T.length + 1;
  // how far along the way each note of the recording is
  let U = null; if (tape) { const K = tape.data.length / tape.n; U = new Float32Array(tape.n); route.reset(); for (let i = 0; i < tape.n; i++) U[i] = Math.max(i ? U[i - 1] : 0, route.at(tape.data[i * K], tape.data[i * K + 1])); route.reset(); }
  const where = (t) => { if (!U) return Math.min(1, t) * route.len; const f = Math.min(tape.n - 1.001, Math.max(0, t * tape.time / TAPE.dt)), i = f | 0; return U[i] + (U[i + 1] - U[i]) * (f - i); };      // (t: 0 to 1, the share of a rival's own time)
  const when = (u) => { if (!U) return u / route.len; let a = 0, b = tape.n - 1; while (b - a > 1) { const q = (a + b) >> 1; if (U[q] <= u) a = q; else b = q; } const w = U[b] - U[a]; return Math.min(1, (a + (w > 1e-6 ? Math.min(1, (u - U[a]) / w) : 0)) * TAPE.dt / tape.time); };
  const R = { times: T, of, pass: m.race.pass, base,
    // the place of a whole time, 1 the first
    placeOf: (t) => 1 + T.filter((x) => x < t).length,
    // now: u metres along the way, t s after GO -> { place, gap: s to the next one ahead (minus: behind you, when you lead), who }
    at(u, t) { const k = Math.max(0.002, when(u)); let place = 1, ahead = null, behind = null; T.forEach((x, i) => { const s = k * x; if (where(t / x) > u + 0.5) { place++; if (ahead == null || s > ahead.s) ahead = { s, i }; } else if (behind == null || s < behind.s) behind = { s, i }; });
      return { place, gap: ahead ? t - ahead.s : behind ? t - behind.s : 0, who: ahead ? NAMES[ahead.i] : behind ? NAMES[behind.i] : '' }; },
    // what missions.js judges it by: the times for first, for third, and for the place that is enough (T is in order)
    judge: [T[0], T[Math.min(2, m.race.pass - 1)], T[m.race.pass - 1]].map((x) => +(x - 0.001).toFixed(3)),
    // Tara's light: the recording at her pace (ghostcar.js asks). Not where it stands on the line, beside you
    light: tape && { near: 2.2, clear: 9, pose(t, out) { const k = tape.time / T[0]; if (!ghostAt(tape, t * k, out)) return false; out.speed *= k; return true; } },
  }; return R;
}
