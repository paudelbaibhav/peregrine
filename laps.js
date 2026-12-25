// Time lap mode: from crossing the start/finish line to crossing it again = one lap. Plain logic (tested in Node).
// The clock is the physics' own fixed steps (240 a second), not the screen's frame time, so a lap time is exact and
// the same whatever the frame rate. Invisible checkpoints spread along the loop must all be passed in order, so a lap
// only counts if the whole track was driven (no turning round and crossing the line again, no reversing over it).
// The same clock times a short run (runs.js: City, River, Mountain): from its own start to its own finish, once. setRun() picks which.
import { ROUTE } from './routes.js';
export const LAPS = { checkpoints: 8, near: 60, countdown: 3, marks: 200, sectors: 3 };
// countdown: 3, 2, 1, GO (s); near: metres either side of the line that count as crossing it
// marks: the time is noted this many times a lap, so the gap to the best lap shows while driving; sectors: the lap's parts with a time of their own

const checks = (len) => { const cps = []; for (let k = 1; k <= LAPS.checkpoints; k++) cps.push(len * k / (LAPS.checkpoints + 1)); return cps; };
// track length L (m), start line at sLine (m along the track). len: how far it is to the finish; the whole lap when nothing else is said
export function createLaps(L, sLine) {
  return { L, L0: L, sLine, len: L, loop: true, id: 'lap', cps: checks(L), mode: false, countdown: 0, u: null, running: false, t: 0, next: 0, last: null, best: null, laps: 0, newBest: false,
    trace: [], bestTrace: null, top: 0, result: null };
}
// what is timed from now on. run: { id, from, len } (runs.js); kept: that run's best so far, as packBest wrote it. A clock that runs ends
export function setRun(lp, run, kept = null) {
  cancelLaps(lp); lp.L = run.route ? run.len + ROUTE.tail : lp.L0;      // (a track is no loop: the clock's circle is its length and a bit, so that before its start and past its finish are places too)
  Object.assign(lp, { id: run.id, sLine: run.from, len: run.len, loop: run.len >= lp.L - 1e-6, cps: checks(run.len), best: null, bestTrace: null, last: null, newBest: false, trace: [], result: null });
  if (kept) unpackBest(lp, kept);
}
// metres still to go to the finish of a short run; null on a whole lap, or when no clock runs
export const toFinish = (lp) => (lp.running && !lp.loop && lp.u != null ? (lp.u > lp.L - LAPS.near ? lp.len + lp.L - lp.u : Math.max(0, lp.len - lp.u)) : null);

// u: how far past the line, 0..L
const past = (lp, s) => (((s - lp.sLine) % lp.L) + lp.L) % lp.L;

// one physics step: s = the car's distance along the track now, dt = the step. Returns 'lap' when a lap is completed.
export function stepLaps(lp, s, dt) {
  if (!lp.mode) return null;                                   // free driving: no clock
  if (lp.countdown > 0) {                                      // 3, 2, 1: the car is held at the line
    lp.countdown -= dt;
    if (lp.countdown > 1e-9) return 'count';
    lp.countdown = 0; lp.running = true; lp.t = 0; lp.next = 0; lp.u = past(lp, s); lp.trace = []; lp.top = 0;
    return 'go';                                               // the clock starts exactly now
  }
  const u = past(lp, s), was = lp.u;
  lp.u = u;
  if (lp.running) lp.t += dt;
  if (was == null) return null;
  // the time at each mark, in order (going back over ground already driven notes nothing)
  while (lp.running && lp.trace.length < LAPS.marks - 1 && u - was < LAPS.near && u >= lp.len * (lp.trace.length + 1) / LAPS.marks && was < lp.len * (lp.trace.length + 1) / LAPS.marks) lp.trace.push(lp.t);
  const forward = was > lp.L - LAPS.near && u < LAPS.near;     // crossed the line going the right way
  const back = was < LAPS.near && u > lp.L - LAPS.near;        // crossed it backwards
  if (back) { lp.next = 0; return null; }                      // behind the line again: the whole loop is still to drive
  if (lp.next < lp.cps.length && was < lp.cps[lp.next] && u >= lp.cps[lp.next] && u - was < LAPS.near) lp.next++;
  const there = lp.loop ? forward : was < lp.len && u >= lp.len && u - was < LAPS.near;     // over the finish: the same line on a whole lap, a line of its own on a short run
  if (!forward && !there) return null;
  if (there && lp.running && lp.next === lp.cps.length) {
    const time = lp.t;                                          // exact to one physics step (1/240 s)
    lp.last = time; lp.laps++;
    lp.newBest = lp.best == null || time < lp.best;
    const trace = [...lp.trace, time];
    lp.result = { time, best: lp.best, delta: lp.best == null ? null : time - lp.best, top: lp.top, sectors: lp.loop && trace.length === LAPS.marks ? sectorTimes(trace) : [], was: lp.bestTrace ? sectorTimes(lp.bestTrace) : null };
    if (lp.newBest) { lp.best = time; lp.bestTrace = trace.length === LAPS.marks ? trace : null; }
    lp.mode = false; lp.running = false; lp.t = 0;             // one lap is one run: the menu starts another
    return 'lap';
  }
  // A clock that runs keeps running (Dec 22): the car stands on a slight uphill and rolls back a hair after GO, and crossing the
  // line again used to start the clock anew, so waiting cost nothing and reversing back gave a flying start.
  if (forward && !lp.running) { lp.running = true; lp.t = 0; lp.next = 0; lp.trace = []; lp.top = 0; }  // (no countdown before it: the lap starts at the line)
  return null;
}
// 'End the timed lap': the mode ends (the running lap is dropped; best and last stay)
export function cancelLaps(lp) { lp.countdown = 0; lp.mode = false; lp.running = false; lp.t = 0; lp.next = 0; lp.u = null; }

// ---------- against the best lap
// the lap's parts: a trace (the time at every mark, the last one the lap time) cut at each third
const markAt = (k) => Math.round(LAPS.marks * k / LAPS.sectors) - 1;
export const sectorTimes = (tr) => { const out = []; let from = 0; for (let k = 1; k <= LAPS.sectors && markAt(k) < tr.length; k++) { out.push(tr[markAt(k)] - from); from = tr[markAt(k)]; } return out; };
// how far ahead (-) or behind (+) the best lap the car is, s, at the last mark it passed; null: no best lap to hold it against
export function gapNow(lp) { const n = lp.trace.length; return lp.running && lp.bestTrace && n ? lp.trace[n - 1] - lp.bestTrace[n - 1] : null; }
// a part of the lap that has just ended: { k: 1.., time, gap (against the best lap's same part), age: s since }; null otherwise
export function sectorDone(lp, show = 4) {
  if (!lp.loop) return null;                                 // (a short run is one part by itself)
  const done = sectorTimes(lp.trace), k = done.length; if (!lp.running || !k) return null;
  const age = lp.t - lp.trace[markAt(k)]; if (age > show) return null;
  const was = lp.bestTrace ? sectorTimes(lp.bestTrace) : null; return { k, time: done[k - 1], gap: was ? done[k - 1] - was[k - 1] : null, age };
}
// a kept best lap, as text for the page's storage and back
export const packBest = (lp) => JSON.stringify({ best: lp.best, trace: lp.bestTrace && lp.bestTrace.map((t) => +t.toFixed(3)) });
export function unpackBest(lp, text) {
  try { const o = JSON.parse(text); if (typeof o === 'number' && o > 0) lp.best = o; else if (o && o.best > 0) { lp.best = o.best; if (Array.isArray(o.trace) && o.trace.length === LAPS.marks && o.trace.every((t, i, a) => t > (i ? a[i - 1] : 0))) lp.bestTrace = o.trace; } } catch { /* not ours */ }
}
export const fmtGap = (g) => (g == null ? '' : `${g < 0 ? '\u2212' : '+'}${Math.abs(g).toFixed(3)}`);

// ---------- the wrong way: driving against the lap, nose first, for a moment (backing up to turn round is not it)
export const WRONG = { speed: 3, after: 1.2, clear: 0.4 };
export const createWrongWay = () => ({ t: 0, on: false });
export function stepWrongWay(w, loc, car, dt) {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw), nose = c * loc.tx + s * loc.ty, along = (car.vx * c - car.vy * s) * loc.tx + (car.vx * s + car.vy * c) * loc.ty;
  if (nose < -0.3 && along < -WRONG.speed) w.t = Math.min(WRONG.after, w.t + dt); else w.t = Math.max(0, w.t - dt * WRONG.after / WRONG.clear);
  w.on = w.on ? w.t > 0 : w.t >= WRONG.after; return w.on;
}

export function fmtLap(t) {
  if (t == null) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}
// 'Timed lap': a standing start at the line: 3, 2, 1 with the car held, then the clock starts on GO
export function startLaps(lp) { lp.mode = true; lp.running = false; lp.t = 0; lp.next = 0; lp.u = 0; lp.countdown = LAPS.countdown; lp.trace = []; lp.top = 0; lp.result = null; }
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
