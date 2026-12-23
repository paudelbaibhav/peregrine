// The ghost, the short runs and their medals (Dec 23): runs.js, runbook.js, ghost.js, ghostcar.js, and laps.js on a short run. The game itself is played in tools/measure/play.mjs.
// Run: node test/runs.mjs
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { WORLD, checkWorld } from '../world.js';
import { makeTrack } from '../track.js';
import { robotLap, DT } from './robot.mjs';
import { createLaps, setRun, startLaps, stepLaps, toFinish, holding, packBest, cancelLaps, LAPS } from '../laps.js';
import { makeRuns, medalOf, nextMedal, fmtTarget, placeOf } from '../runs.js';
import { createTape, clearTape, record, packTape, unpackTape, ghostAt, TAPE } from '../ghost.js';
import { createRunBook } from '../runbook.js';
import { lapWords } from '../ui/racehud.js';
import { LIST } from '../ui/keys.js';
let fails = 0; const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };
const track = makeTrack(), L = track.length, runs = makeRuns(WORLD, L), by = Object.fromEntries(runs.map((r) => [r.id, r]));
const shelf = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v; } });

// 550. the runs
check('550. four runs: the whole lap, then City, River and Mountain, which together are the lap', runs.map((r) => r.title).join() === 'Whole lap,City,River,Mountain' && Math.abs(by.city.len + by.river.len + by.mountain.len - L) < 1e-6 && by.lap.len === L && by.lap.from === WORLD.start, runs.map((r) => `${r.title} ${r.len.toFixed(0)} m`).join(', '));
check('550b. a world of one kind of land has only the whole lap, and none needs medals', makeRuns({ start: 5, sections: [{ name: 'river', from: 0, to: 0 }] }, 900).length === 1 && makeRuns({ start: 5, sections: [] }, 900)[0].medals === null);
// 551. the clock on a short run: from its start to its finish, once, whatever else is driven
{
  const go = (lp) => { startLaps(lp); while (holding(lp)) stepLaps(lp, lp.sLine, DT); }, drive = (lp, from, dist, v) => { let s = from, ev = null, t = 0; const n = Math.round(Math.abs(dist) / v / DT), ds = Math.sign(dist) * v * DT; for (let i = 0; i < n && ev !== 'lap'; i++) { s = ((s + ds) % L + L) % L; ev = stepLaps(lp, s, DT); t += DT; } return { s, ev, t }; };
  const bad = []; for (const r of runs) { const lp = createLaps(L, WORLD.start); setRun(lp, r); go(lp); const d = drive(lp, r.from, r.len + 30, 30); if (d.ev !== 'lap' || Math.abs(lp.last - r.len / 30) > 2 * DT || lp.mode || lp.bestTrace.length !== LAPS.marks) bad.push(`${r.id} ${lp.last}`); }
  check('551. every run is timed from its start to its finish and ends there', !bad.length, bad.join(', '));
  const lp = createLaps(L, WORLD.start); setRun(lp, by.river); go(lp); let d = drive(lp, by.river.from, -40, 10); const behind = toFinish(lp); d = drive(lp, d.s, 40 + by.river.len / 2, 30); const half = toFinish(lp); d = drive(lp, d.s, by.river.len / 2 + 5, 30);
  check('551b. backing up behind the start first: the clock runs on, and the metres to go are right all the way', Math.abs(behind - by.river.len - 40) < 1 && Math.abs(half - by.river.len / 2) < 1 && d.ev === 'lap' && Math.abs(lp.last - 4 - (by.river.len + 40) / 30) < 0.1, `${behind.toFixed(0)} m, ${half.toFixed(0)} m`);
  setRun(lp, by.river); go(lp); let hop = null; for (const s of [by.river.from + 30, by.river.from + by.river.len - 20, by.river.from + by.river.len + 5]) hop = stepLaps(lp, s, DT); check('551c. cutting across to the finish is no run', hop !== 'lap');
  setRun(lp, by.mountain); go(lp); drive(lp, by.mountain.from, 500, 30); setRun(lp, by.lap, packBest({ best: 200, bestTrace: null })); check('551d. another run in the middle of one: its clock ends, and the best time is the new run\'s own', !lp.running && !lp.mode && lp.best === 200 && lp.loop && toFinish(lp) === null); cancelLaps(lp);
}
// 552. medals
check('552. medals: three times for each run, bronze the longest, all possible on this road', runs.every((r) => r.medals && r.medals[0] > r.medals[1] && r.medals[1] > r.medals[2] && r.len / r.medals[2] < 36), runs.map((r) => `${r.title} ${r.medals.map(fmtTarget).join(' ')}`).join(', '));
{ const r = by.city, [b, s, g] = r.medals; check('552b. a time wins the best medal it is good enough for, and names the next', medalOf(r, b + 0.001) === -1 && medalOf(r, b) === 0 && medalOf(r, s) === 1 && medalOf(r, g) === 2 && medalOf(r, null) === -1 && nextMedal(r, null).name === 'bronze' && nextMedal(r, s).name === 'gold' && nextMedal(r, g) === null && medalOf({ medals: null }, 5) === -1); }
{ const { id: _, ...bare } = WORLD, w = (m) => checkWorld({ ...bare, medals: m }).filter((t) => /medals/.test(t)).length; check('552c. a mistake in the medal times is said when the world loads', w({ lap: [3, 2, 1] }) === 0 && w({ lap: [1, 2, 3] }) === 1 && w({ sea: [3, 2, 1] }) === 1 && w({ city: [3, 2] }) === 1); }
// 553. the recording: a real drive, put into letters and read back
const spots = [], tape = createTape(); let steps = 0;
{
  const r = by.river; let first = true; const R = robotLap(track, spec, 0.7, 150, (car) => { if (first) { first = false; } record(tape, car); if (steps++ % 7 === 0) spots.push([(steps - 1) * DT, car.x, car.y, car.yaw]); }, { from: r.from, len: r.len });
  const text = packTape(tape, R.t), g = unpackTape(text), at = {}; let far = 0, turn = 0; for (const [t, x, y, yaw] of spots) if (ghostAt(g, t, at)) { far = Math.max(far, Math.hypot(at.x - x, at.y - y)); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(at.yaw - yaw), Math.cos(at.yaw - yaw)))); }
  check('553. the ghost drives where the car drove', far < 0.02 && turn < 0.01 && R.done, `at most ${(far * 1000).toFixed(0)} mm and ${(turn * 57.3).toFixed(2)} degrees beside it`);
  check('553b. small enough: a whole lap under 45 KB', text.length / R.t * 211 < 45000, `${(text.length / R.t * 211 / 1024).toFixed(0)} KB for 3:31, ${(text.length / 1024).toFixed(1)} KB this run`);
  check('553c. it is there from GO to its finish, not before and not after', ghostAt(g, 0, at) && !ghostAt(g, -0.01, at) && ghostAt(g, R.t, at) && !ghostAt(g, R.t + 0.01, at) && !ghostAt(null, 1, at));
  const cut = JSON.parse(text); check('553d. a damaged recording is no ghost, and no fault', [null, '', '{', '{"v":1}', JSON.stringify({ ...cut, n: cut.n + 1 }), JSON.stringify({ ...cut, d: cut.d.slice(0, -3) }), JSON.stringify({ ...cut, d: '?' + cut.d.slice(1) }), JSON.stringify({ ...cut, v: 2 })].every((t) => unpackTape(t) === null));
}
{ // R: 10 m back in one step
  const t = createTape(), car = { x: 0, y: 0, yaw: 0, steer: 0 }, at = {}; for (let i = 0; i < 480; i++) { record(t, car); car.x += i === 240 ? -10 : 30 * DT; } const g = unpackTape(packTape(t, 2)); let most = 0, was = null; for (let k = 0; k <= 400; k++) { ghostAt(g, k / 200, at); if (was != null && Math.abs(at.x - was) > 1) most++; was = at.x; }
  check('553e. put back on the road by R, it jumps once and does not fly backwards', most === 1); clearTape(t); check('553f. a new run starts a new recording', t.n === 0 && packTape(t, 1) === null);
  for (let i = 0; i < TAPE.most * TAPE.every + 60; i++) record(t, car); check('553g. longer than ten minutes: no ghost, and no more memory', t.full && packTape(t, 700) === null && t.data.length === TAPE.most * 5); }
// 554. what is kept, and where
{
  const old = { 'peregrine.bestLap.track1.Sabre WRS': JSON.stringify({ best: 201.5, trace: null }) }, s = shelf({ ...old }), book = createRunBook({ runs, key: 'track1.Sabre WRS', store: () => s }), lp = createLaps(L, WORLD.start), rec = (n) => { const t = createTape(); for (let i = 0; i < n * TAPE.every; i++) record(t, { x: i * 0.1, y: n, yaw: 0, steer: 0 }); return t; }, end = (id, time, t) => { setRun(lp, by[id], book.kept(id)); lp.last = time; lp.newBest = lp.best == null || time < lp.best; if (lp.newBest) lp.best = time; return book.done(lp, t); };
  check('554. a best lap from before stays, in its old place, and has no ghost yet', book.best('lap') === 201.5 && book.ghost('lap') === null && placeOf('a', by.lap) === 'a');
  const a = end('lap', 215, rec(40)), b = book.ghost('lap').time, c = end('lap', 230, rec(41)), d = book.ghost('lap').time, e = end('lap', 199, rec(42));
  check('554b. until it is beaten the fastest lap since is the ghost; then the best lap itself', !a.best && a.ghost && b === 215 && !c.ghost && d === 215 && e.best && e.ghost && book.ghost('lap').time === 199 && book.best('lap') === 199);
  end('city', 64, rec(20)); const again = createRunBook({ runs, key: 'track1.Sabre WRS', store: () => s }), other = createRunBook({ runs, key: 'track1.Sabre WRS.slide', store: () => s });
  check('554c. each run has its own, they are there next time, and another setup has none of them', again.best('city') === 64 && again.best('lap') === 199 && again.best('river') === null && again.ghost('city').time === 64 && again.ghost('lap').n === 42 && other.best('lap') === null && other.ghost('lap') === null);
  const no = createRunBook({ runs, key: 'x', store: () => { throw new Error('blocked'); } }); setRun(lp, by.city, no.kept('city')); lp.last = lp.best = 60; lp.newBest = true; const kept = no.done(lp, rec(30)); check('554d. a browser that keeps nothing: best time and ghost last until the page is closed', !kept.best && no.best('city') === 60 && no.ghost('city').time === 60);
}
// 555. the car the ghost is drawn with
{
  const b = fs.readFileSync(new URL('../cars/sabre_ghost.bin', import.meta.url)), nv = b.readUInt32LE(4), nt = b.readUInt32LE(8); let hi = [-9, -9, -9], lo = [9, 9, 9], wheels = new Set(), ok = true; for (let i = 0; i < nv; i++) { const o = 60 + 12 * i; for (let k = 0; k < 3; k++) { const v = b.readInt16LE(o + 2 * k) / 1e4; hi[k] = Math.max(hi[k], v); lo[k] = Math.min(lo[k], v); } wheels.add(b.readInt16LE(o + 6)); } for (let i = 0; i < 3 * nt; i++) if (b.readUInt16LE(60 + 12 * nv + 2 * i) >= nv) ok = false;
  check('555. the light copy of the car: whole, the car\'s own size, four wheels, at most 6,000 triangles and 130 KB', b.toString('latin1', 0, 4) === 'PGGH' && b.length === 60 + 12 * nv + 6 * nt && ok && nt <= 6000 && b.length < 130 * 1024 && wheels.size === 5 && hi[0] - lo[0] > 4.4 && hi[0] - lo[0] < 4.9 && hi[1] > 1.35 && hi[1] < 1.6 && lo[1] > -0.02, `${nt} triangles, ${(b.length / 1024).toFixed(0)} KB, ${(hi[0] - lo[0]).toFixed(2)} x ${(hi[2] - lo[2]).toFixed(2)} x ${hi[1].toFixed(2)} m`);
  const src = fs.readFileSync(new URL('../ghostcar.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../ghost.js', import.meta.url), 'utf8'), phys = ['physics.js', 'track.js', 'crash.js', 'ride.js', 'solids.js'].map((f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('');
  check('555b. nothing in the physics knows the ghost, and the ghost moves nothing in it', !/ghostcar|ghost\.js|runs\.js|runbook/.test(phys) && !/trackStep|track\.cars|solids\.push/.test(src));
}
// 556. the words
{
  const lp = createLaps(L, WORLD.start), r = by.mountain; setRun(lp, r); startLaps(lp); const t = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), count = t(lapWords(lp, { run: r })), res = (time, best) => { lp.mode = false; lp.countdown = 0; lp.best = best == null ? time : Math.min(best, time); return t(lapWords(lp, { run: r, again: 'Esc, then Enter', result: { time, best, delta: best == null ? null : time - best, top: 40, sectors: [], was: null } })); };
  const one = res(r.medals[1] - 0.5, null), two = res(r.medals[1], r.medals[1] - 0.5), three = res(r.medals[2] - 1, r.medals[1]);
  check('556. count-down, result, medal, the next one, and how to start again', count === `3 Mountain Bronze ${fmtTarget(r.medals[0])}` && /^Mountain done .* Silver, new .*Next, gold .*Esc, then Enter: start again$/.test(one) && /Silver /.test(two) && !/new/.test(two) && /^Mountain in a new best time .*Gold, new/.test(three) && !/Next/.test(three), one);
  check('556b. no key of its own: the timed runs are in the menu', !JSON.stringify(LIST.filter(([h]) => h !== 'The game')).match(/[Rr]un|[Gg]host/) && /^Esc/.test(LIST.find(([h]) => h === 'The game')[1].find(([w]) => /run/.test(w))[1]));
}
process.exit(fails ? 1 : 0);
