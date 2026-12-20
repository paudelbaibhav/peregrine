// Time lap mode (laps.js): a lap counts only when the whole loop is driven, crossing the line the right way; the best
// lap is kept; the clock is the physics' fixed steps. Run: node test/laps.mjs
import { createLaps as make, stepLaps, cancelLaps, startLaps, fmtLap, LAPS } from '../laps.js';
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
// 4. best lap kept, last lap shown
{
  const lp = createLaps(L, LINE);
  let r = drive(lp, LINE - 20, 20 + L, 40);      // lap 1 at 40 m/s
  r = drive(lp, r.s, L, 50);                     // lap 2 faster
  r = drive(lp, r.s, L + 5, 35);                 // lap 3 slower
  result('best lap kept, last lap shown', lp.laps === 3 && Math.abs(lp.best - L / 50) < 0.05 && Math.abs(lp.last - L / 35) < 0.05,
    'best and last on screen', `best ${fmtLap(lp.best)}, last ${fmtLap(lp.last)}, laps ${lp.laps}`);
}
// 5. Enter again cancels the mode: no clock while driving freely, best kept; free driving over the line times nothing
{
  const lp = createLaps(L, LINE);
  let r = drive(lp, LINE - 20, 20 + L, 40); r = drive(lp, r.s, 1000, 40);
  const best = lp.best; cancelLaps(lp);
  r = drive(lp, r.s, L, 40);
  result('Enter in time lap mode cancels it: no clock, best kept', !lp.mode && !lp.running && lp.t === 0 && lp.best === best && r.n === 0,
    'Enter toggles the mode', `mode ${lp.mode}, laps while off ${r.n}, best ${fmtLap(lp.best)}`);
}
// 5b. not in the mode at all (a fresh game): nothing is timed
{
  const lp = make(L, LINE);
  const r = drive(lp, LINE - 20, 2 * L, 40);
  result('free driving (mode off) times nothing', r.n === 0 && lp.last == null, 'the mode starts only with Enter', `laps ${r.n}`);
}
// 6. Enter: standing start on the line; the clock runs from the press, one full loop is a lap
{
  const lp = make(L, LINE);
  drive(lp, 2000, 300, 30);                      // free driving somewhere mid-lap
  startLaps(lp);                                 // put on the line: s = LINE
  const r = drive(lp, LINE, L + 2, 40);
  result('Enter: standing start at the line, timed from the press', r.n === 1 && Math.abs(lp.last - L / 40) < 0.1, 'time lap mode from the start line', `${fmtLap(lp.last)}`);
}
process.exit(fails ? 1 : 0);
