// Time lap mode (laps.js): a lap counts only when the whole loop is driven, crossing the line the right way; the best
// lap is kept; the clock is the physics' fixed steps. Run: node test/laps.mjs
import { createLaps as make, stepLaps, cancelLaps, startLaps, holding, fmtLap, LAPS } from '../laps.js';
const createLaps = (L, line) => Object.assign(make(L, line), { mode: true });   // in time lap mode, flying start
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
const L = 4450, LINE = 150, DT = 1 / 240;
// drive from s0 forward by dist metres at v m/s, step by step; returns laps completed
function drive(lp, s0, dist, v) { let s = s0, n = 0; const steps = Math.round(Math.abs(dist) / v / DT); const ds = Math.sign(dist) * v * DT;
  for (let i = 0; i < steps; i++) { s = ((s + ds) % L + L) % L; if (stepLaps(lp, s, DT) === 'lap') n++; } return { s, n }; }

// 1. start 20 m behind the line, two full laps at 40 m/s: first crossing starts the clock, second gives a lap
{
  const lp = createLaps(L, LINE);
  const r = drive(lp, LINE - 20, 20 + L + 5, 40);
  const want = L / 40;
  result('one full lap at 40 m/s is timed exactly from the physics steps', r.n === 1 && Math.abs(lp.last - want) < 2 * DT,
    'lap time = line to line', `${fmtLap(lp.last)} (expected ${fmtLap(want)})`);
  result('the run ends after one lap (no second lap starts by itself)', !lp.mode && !lp.running && drive(lp, r.s, L + 5, 40).n === 0,
    'one lap per start', `mode after the lap: ${lp.mode}`);
}
// 2. cutting: cross the line, turn round, cross it again backwards then forwards: no lap
{
  const lp = createLaps(L, LINE);
  let r = drive(lp, LINE - 20, 60, 20);          // across the line
  r = drive(lp, r.s, -80, 10);                   // reverse back over it
  r = drive(lp, r.s, 80, 20);                    // and forward again
  result('reversing back over the line and crossing again is not a lap', r.n === 0 && lp.last == null, 'the whole track must be driven', `laps ${r.n}`);
}
// 3. a lap that skips part of the loop (teleport past checkpoints) does not count
{
  const lp = createLaps(L, LINE);
  let r = drive(lp, LINE - 20, 100, 30);          // start the lap
  stepLaps(lp, LINE - 30, DT);                    // suddenly near the line again (shortcut)
  r = drive(lp, LINE - 30, 60, 30);
  result('a lap that misses the checkpoints is not counted', r.n === 0, `${LAPS.checkpoints} checkpoints in order`, `laps ${r.n}`);
}
// 4. best lap kept, last lap shown (three runs, each started from the menu, with its countdown)
{
  const lp = make(L, LINE);
  const run = (v) => { startLaps(lp); for (let i = 0; i < Math.round(LAPS.countdown / DT) + 2; i++) stepLaps(lp, LINE, DT); return drive(lp, LINE, L + 2, v); };
  run(40); run(50); run(35);
  result('best lap kept, last lap shown', lp.laps === 3 && Math.abs(lp.best - L / 50) < 0.05 && Math.abs(lp.last - L / 35) < 0.05,
    'best and last on screen', `best ${fmtLap(lp.best)}, last ${fmtLap(lp.last)}, laps ${lp.laps}`);
}
// 5. ending it cancels the mode: no clock while driving freely, best kept; free driving over the line times nothing
{
  const lp = createLaps(L, LINE);
  let r = drive(lp, LINE - 20, 20 + L, 40); lp.mode = true; r = drive(lp, r.s, 1000, 40);
  const best = lp.best; cancelLaps(lp);
  r = drive(lp, r.s, L, 40);
  result('ending a timed lap cancels it: no clock, best kept', !lp.mode && !lp.running && lp.t === 0 && lp.best === best && r.n === 0,
    'the menu row toggles the mode', `mode ${lp.mode}, laps while off ${r.n}, best ${fmtLap(lp.best)}`);
}
// 5b. not in the mode at all (a fresh game): nothing is timed
{
  const lp = make(L, LINE);
  const r = drive(lp, LINE - 20, 2 * L, 40);
  result('free driving (mode off) times nothing', r.n === 0 && lp.last == null, 'the mode starts only from the menu', `laps ${r.n}`);
}
// 6. the start: 3, 2, 1 with the car held at the line, the clock starts on GO, one full loop is a lap
{
  const lp = make(L, LINE);
  drive(lp, 2000, 300, 30);                      // free driving somewhere mid-lap
  startLaps(lp);                                 // put on the line: s = LINE
  let heldSteps = 0, go = -1, ev, n = 0;
  for (let i = 0; i < Math.round(LAPS.countdown / DT) + 10; i++) {
    const held = holding(lp); if (held) heldSteps++;
    ev = stepLaps(lp, LINE, DT);                 // the car doesn't move while held
    if (ev === 'go' && go < 0) go = i;
  }
  result('countdown: car held for 3 s, then GO starts the clock', Math.abs(heldSteps * DT - LAPS.countdown) < 2 * DT && go >= 0 && lp.running && lp.t < 0.05,
    '3, 2, 1, GO with the car still', `held ${(heldSteps * DT).toFixed(3)} s, clock ${lp.t.toFixed(3)} s after GO`);
  const r = drive(lp, LINE, L + 2, 40);
  result('lap timed from GO', r.n === 1 && Math.abs(lp.last - L / 40 - 10 * DT) < 0.1, 'time lap from the start line', `${fmtLap(lp.last)}`);
}
// 7. ending it during the countdown cancels it
{
  const lp = make(L, LINE); startLaps(lp); stepLaps(lp, LINE, 1); cancelLaps(lp);
  result('ending it during the countdown cancels it', !lp.mode && !holding(lp) && !lp.running, 'the menu row toggles', `mode ${lp.mode}`);
}
// 8. (Dec 22) the clock never starts again in a run: the car rolls back a hair over the line after GO and pulls away 2 s
// later (the wait is in the lap time), or backs up 130 m for a run-up (no flying start: the whole detour is in it)
{
  const run = (back, wait, v) => { const lp = make(L, LINE); startLaps(lp); for (let i = 0; i < Math.round(LAPS.countdown / DT) + 1; i++) stepLaps(lp, LINE, DT);
    let r = drive(lp, LINE, -back, back / wait), t = wait; r = drive(lp, r.s, back + L + 2, v); t += (back + L) / v; return { lp, r, t }; };
  const a = run(0.01, 2, 40), b = run(130, 26, 40);
  result('rolling back over the line at GO: the wait counts, the lap counts', a.r.n === 1 && Math.abs(a.lp.last - a.t) < 0.1, 'the clock runs from GO', `${fmtLap(a.lp.last)} (from GO: ${fmtLap(a.t)})`);
  result('backing up for a run-up gives no flying start', b.r.n === 1 && Math.abs(b.lp.last - b.t) < 0.2, 'the clock runs from GO', `${fmtLap(b.lp.last)} (from GO: ${fmtLap(b.t)})`);
}
process.exit(fails ? 1 : 0);
