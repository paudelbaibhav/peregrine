// Time lap mode: from crossing the start/finish line to crossing it again = one lap. Plain logic (tested in Node).
// The clock is the physics' own fixed steps (240 a second), not the screen's frame time, so a lap time is exact and
// the same whatever the frame rate. Invisible checkpoints spread along the loop must all be passed in order, so a lap
// only counts if the whole track was driven (no turning round and crossing the line again, no reversing over it).
export const LAPS = { checkpoints: 8, near: 60 };   // near: metres either side of the line that count as crossing it

// track length L (m), start line at sLine (m along the track)
export function createLaps(L, sLine) {
  const cps = []; for (let k = 1; k <= LAPS.checkpoints; k++) cps.push(L * k / (LAPS.checkpoints + 1));
  return { L, sLine, cps, mode: false, u: null, running: false, t: 0, next: 0, last: null, best: null, laps: 0, newBest: false };
}
// u: how far past the line, 0..L
const past = (lp, s) => (((s - lp.sLine) % lp.L) + lp.L) % lp.L;

// one physics step: s = the car's distance along the track now, dt = the step. Returns 'lap' when a lap is completed.
export function stepLaps(lp, s, dt) {
  if (!lp.mode) return null;                                   // free driving: no clock
  const u = past(lp, s), was = lp.u;
  lp.u = u;
  if (lp.running) lp.t += dt;
  if (was == null) return null;
  const forward = was > lp.L - LAPS.near && u < LAPS.near;     // crossed the line going the right way
  const back = was < LAPS.near && u > lp.L - LAPS.near;        // crossed it backwards
  if (back) { lp.next = 0; lp.valid = false; return null; }    // this lap no longer counts
  if (lp.next < lp.cps.length && was < lp.cps[lp.next] && u >= lp.cps[lp.next] && u - was < LAPS.near) lp.next++;
  if (!forward) return null;
  let done = null;
  if (lp.running && lp.valid !== false && lp.next === lp.cps.length) {
    const time = lp.t;                                          // exact to one physics step (1/240 s)
    lp.last = time; lp.laps++;
    lp.newBest = lp.best == null || time < lp.best;
    if (lp.newBest) lp.best = time;
    done = 'lap';
  }
  lp.running = true; lp.t = 0; lp.next = 0; lp.valid = true;  // a new lap starts at the line
  return done;
}
// Enter while in time lap mode: the mode ends (the running lap is dropped; best and last stay)
export function cancelLaps(lp) { lp.mode = false; lp.running = false; lp.t = 0; lp.next = 0; lp.valid = true; lp.u = null; }

export function fmtLap(t) {
  if (t == null) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}
// Enter: a standing start at the line: the clock starts now (u = 0 at the line)
export function startLaps(lp) { lp.mode = true; lp.running = true; lp.t = 0; lp.next = 0; lp.valid = true; lp.u = 0; }
