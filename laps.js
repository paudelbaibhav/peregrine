// Time lap mode: from crossing the start/finish line to crossing it again = one lap. Plain logic (tested in Node).
// The clock is the physics' own fixed steps (240 a second), not the screen's frame time, so a lap time is exact and
// the same whatever the frame rate. Invisible checkpoints spread along the loop must all be passed in order, so a lap
// only counts if the whole track was driven (no turning round and crossing the line again, no reversing over it).
export const LAPS = { checkpoints: 8, near: 60, countdown: 3 };   // countdown: 3, 2, 1, GO (s)   // near: metres either side of the line that count as crossing it

// track length L (m), start line at sLine (m along the track)
export function createLaps(L, sLine) {
  const cps = []; for (let k = 1; k <= LAPS.checkpoints; k++) cps.push(L * k / (LAPS.checkpoints + 1));
  return { L, sLine, cps, mode: false, countdown: 0, u: null, running: false, t: 0, next: 0, last: null, best: null, laps: 0, newBest: false };
}
// u: how far past the line, 0..L
const past = (lp, s) => (((s - lp.sLine) % lp.L) + lp.L) % lp.L;

// one physics step: s = the car's distance along the track now, dt = the step. Returns 'lap' when a lap is completed.
export function stepLaps(lp, s, dt) {
  if (!lp.mode) return null;                                   // free driving: no clock
  if (lp.countdown > 0) {                                      // 3, 2, 1: the car is held at the line
    lp.countdown -= dt;
    if (lp.countdown > 1e-9) return 'count';
    lp.countdown = 0; lp.running = true; lp.t = 0; lp.next = 0; lp.u = past(lp, s);
    return 'go';                                               // the clock starts exactly now
  }
  const u = past(lp, s), was = lp.u;
  lp.u = u;
  if (lp.running) lp.t += dt;
  if (was == null) return null;
  const forward = was > lp.L - LAPS.near && u < LAPS.near;     // crossed the line going the right way
  const back = was < LAPS.near && u > lp.L - LAPS.near;        // crossed it backwards
  if (back) { lp.next = 0; return null; }                      // behind the line again: the whole loop is still to drive
  if (lp.next < lp.cps.length && was < lp.cps[lp.next] && u >= lp.cps[lp.next] && u - was < LAPS.near) lp.next++;
  if (!forward) return null;
  if (lp.running && lp.next === lp.cps.length) {
    const time = lp.t;                                          // exact to one physics step (1/240 s)
    lp.last = time; lp.laps++;
    lp.newBest = lp.best == null || time < lp.best;
    if (lp.newBest) lp.best = time;
    lp.mode = false; lp.running = false; lp.t = 0;             // one lap is one run: Enter for another
    return 'lap';
  }
  // A clock that runs keeps running (Dec 22): the car stands on a slight uphill and rolls back a hair after GO, and crossing the
  // line again used to start the clock anew, so waiting cost nothing and reversing back gave a flying start.
  if (!lp.running) { lp.running = true; lp.t = 0; lp.next = 0; }  // (no countdown before it: the lap starts at the line)
  return null;
}
// Enter while in time lap mode: the mode ends (the running lap is dropped; best and last stay)
export function cancelLaps(lp) { lp.countdown = 0; lp.mode = false; lp.running = false; lp.t = 0; lp.next = 0; lp.u = null; }

export function fmtLap(t) {
  if (t == null) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}
// Enter: a standing start at the line: 3, 2, 1 with the car held, then the clock starts on GO
export function startLaps(lp) { lp.mode = true; lp.running = false; lp.t = 0; lp.next = 0; lp.u = 0; lp.countdown = LAPS.countdown; }
// true while the car must stay still (the countdown)
export const holding = (lp) => lp.mode && lp.countdown > 0;

// held at the line (the countdown) the engine revs freely with the throttle, as in neutral (physics.js' own free-rev
// numbers), and bounces off the limiter at the redline (RESEARCH-donuts-and-launch.md: the WRX "slams into the
// 6100-rpm limiter"). Returns true when a GO now would be a high-rev launch.
export function revHeld(car, spec, throttle, dt) {
  const free = spec.idleRpm + throttle * (spec.redline - spec.idleRpm);
  car.rpm += (free - car.rpm) * Math.min(1, dt * (throttle > 0 ? 6 : 3));
  if (car.rpm >= spec.redline - 30) car.rpm = spec.redline - 200;
  return throttle > 0.8 && car.rpm > 4000;
}
