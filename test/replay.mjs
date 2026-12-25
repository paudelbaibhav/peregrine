// The replay (replay.js, replaycam.js): the tape drives the same drive again to the last bit, crash and R and broken pots included; any moment can be jumped to;
// the roadside cameras stand where they can see the car and never in its way.   node test/replay.mjs
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid, resetCar } from '../track.js';
import { loadGroundNode } from '../ground.js';
import { createWatch, stepWatch } from '../crash.js';
import { housePlan } from '../houses.js';
import { placeProps, makePropHits } from '../props.js';
import { makeSolids } from '../solids.js';
import { revHeld } from '../laps.js';
import { steerLock } from '../physics.js';
import { loadWorld } from './world.mjs';
import { createTape, createPlayer, copy, TAPE } from '../replay.js';
let bad = 0; const check = (n, what, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${what}: ${got}`); };
const DT = 1 / 240, root = new URL('../', import.meta.url).pathname, track = makeTrack(), P = track.points, N = P.length; track.ground = await loadGroundNode(); const lw = await loadWorld(track), kit = JSON.parse(fs.readFileSync(root + 'houses/houses.json')), placed = placeProps(track, housePlan(track, kit), kit);
track.solids = makeSolids(lw.world, lw.man.seed || 1); track.props = makePropHits(placed.items);

// a restless driver: follows the road at a wanted speed, wobbles, and does what the script says. Records like main.js does
export function drive(seconds, script = () => null, { s0 = 0, fast = 1 } = {}) {
  const car = createCar(spec), state = placeOnGrid(track, car, -s0), watch = createWatch(), tape = createTape({ car, state, watch, props: track.props }), all = [], said = []; let odd = 1;
  for (let k = 0; k < seconds * 240; k++) {
    const t = k * DT, S = script(t, car, state) || {}, v = Math.max(car.vx, 1), a = P[(state.hint + Math.round(6 + 0.9 * v)) % N], dx = a.x - car.x, dy = a.y - car.y, ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy, want = Math.atan(2 * spec.wheelbase * ly / (dx * dx + dy * dy)) / steerLock(spec, Math.hypot(car.vx, car.vy));
    let top = 45 * fast; for (let i = 0; i < 90; i++) { const p = P[(state.hint + i) % N]; top = Math.min(top, Math.sqrt(0.75 * fast * p.grip * 9.81 * p.radius + 2 * 6 * i)); }
    if (k % 4 === 0) odd = Math.sin(t * 1.7) * 0.03;
    const input = { throttle: car.vx < top ? 1 : 0, brake: car.vx > top + 1 ? Math.min(1, (car.vx - top) / 5) : 0, steer: Math.max(-1, Math.min(1, want + odd)), handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false, toggleDsc: false, ...S.input };
    if (S.reset) { resetCar(track, car, state, DT); Object.assign(watch, { slow: 0, sinceHit: 99, crashed: false }); tape.note('repair'); tape.cut(); }
    if (S.pot) for (let i = 0; i < track.props.count; i++) if (track.props.isBroken(i)) { track.props.restore(i); tape.note('pot', { id: i }); }
    tape.step(input, !!S.held); if (S.held) revHeld(car, spec, input.throttle, DT); else { trackStep(track, car, input, DT, state); stepWatch(watch, car, state, DT); if (state.hitProp) said.push(tape.n); } tape.after();
    if (k % 60 === 59) all.push(copy({ n: tape.n, car, state, watch, pots: track.props.save() }, 'spec'));
  }
  return { car, state, watch, tape, all, said };
}
const strip = (o) => { const c = copy(o, 'spec'); if (c.car) delete c.car.spec; return JSON.stringify(c, (k, v) => (v && v.isRoad ? v.name : ArrayBuffer.isView(v) ? [...v].join('') : v)); };
export const worldOf = (d) => ({ step(input, held) { if (held) revHeld(d.car, spec, input.throttle, DT); else { trackStep(track, d.car, input, DT, d.state); stepWatch(d.watch, d.car, d.state, DT); } }, event(e) { if (e.kind === 'pot') track.props.restore(e.id); }, damage() {}, away: (s) => Math.hypot(s.car.x - d.car.x, s.car.y - d.car.y) + Math.abs(s.car.rpm - d.car.rpm) + Math.abs((s.car.yaw - d.car.yaw)) });

const T0 = performance.now();
{ // a drive with everything in it: the countdown, revs, gears by hand, the handbrake, a wall, a tree, pots, R, off the road, then on
  const d = drive(64, (t, car) => (t < 1.5 ? { held: true, input: { throttle: t % 0.5 < 0.3 ? 1 : 0 } } : t > 12 && t < 12.5 ? { input: { handbrake: true } } : (t > 6 && t < 8) || (t > 16 && t < 18) ? { input: { steer: t < 9 ? -1 : 1, throttle: 1 } } : Math.abs(t - 24) < 0.002 ? { reset: true } : t > 34 && t < 36.5 ? { input: { steer: -1, throttle: 1, brake: 0 } } : Math.abs(t - 41) < 0.002 ? { reset: true } : Math.abs(t - 43) < 0.002 ? { input: { toggleMode: true } } : t > 43 && Math.abs((t % 2) - 1) < 0.002 ? { input: { shiftUp: true } } : Math.abs(t - 50) < 0.002 ? { pot: true } : null), { s0: 40 });
  const crashes = d.tape.events('crash'), end = strip({ car: d.car, state: d.state, watch: d.watch, pots: track.props.save() }), took = performance.now() - T0;
  const p = createPlayer(d.tape, d.tape.first(), d.tape.n, worldOf(d)); let off = 0, k = 0, t1 = performance.now(); while (p.next()) { if (p.n === d.all[k]?.n) { if (strip({ n: p.n, car: d.car, state: d.state, watch: d.watch, pots: track.props.save() }) !== strip(d.all[k])) off++; k++; } } const play = performance.now() - t1;
  check(572, 'the same drive again, to the last bit: countdown, gears, handbrake, a wall, a tree, broken pots, R', off === 0 && k === d.all.length && strip({ car: d.car, state: d.state, watch: d.watch, pots: track.props.save() }) === end && crashes.length >= 2 && d.said.length > 0, `${k} moments compared, ${off} differ; ${crashes.length} crashes, ${d.said.length} pots, ${(play / 64).toFixed(1)} ms a second`);
  // without the whole states to lean on: only the first one, then nothing but the driver's inputs
  const loads = d.tape.load; let n = 0; d.tape.load = (s) => { const g = d.tape.segs.find((x) => x.snap === s); if (!n++ || g.jump) loads(s); }; const q = createPlayer(d.tape, d.tape.first(), d.tape.n, worldOf(d)); while (q.next()); d.tape.load = loads;
  check(573, 'the inputs alone are enough: between two jumps nothing has to be put right', q.drift === 0 && strip({ car: d.car, state: d.state, watch: d.watch, pots: track.props.save() }) === end, `off by ${q.drift} in ${n} parts`);
  const R = [...d.all].sort((a, b) => Math.sin(a.n) - Math.sin(b.n)).filter((m) => !d.tape.segs.some((x) => x.jump && x.from === m.n)).slice(0, 40); let wrong = 0, slow = 0; for (const m of R) { const t = performance.now(); p.seek(m.n); slow = Math.max(slow, performance.now() - t); if (strip({ n: p.n, car: d.car, state: d.state, watch: d.watch, pots: track.props.save() }) !== strip(m)) wrong++; }
  check(574, 'jumping to any moment, forwards or back, lands in exactly that moment', wrong === 0, `40 jumps, ${wrong} wrong, the slowest ${slow.toFixed(0)} ms`);
  // a timed lap: from its go to its end, the last one if there were two
  const toy = createTape({ car: { x: 0, y: 0, vx: 0, vy: 0, yaw: 0 }, state: { s: 0 }, watch: {} }), idle = { throttle: 0, brake: 0, steer: 0 }; for (let k = 0; k < 6000; k++) { toy.step(idle); if (k === 500 || k === 3500) toy.note('go'); if (k === 2500 || k === 5000) toy.note('lap', { time: k, best: true }); } const lap = toy.offers()[0];
  const c = crashes[0], w = d.tape.offers(), o = w.find((x) => x.id === 'crash'); check(575, 'it offers the last lap, the last crash with what led to it, and the whole drive', lap.id === 'lap' && lap.time === 5000 && lap.from === 3501 - 360 && lap.to === 5001 + 600 && o && o.at === crashes.at(-1).n && o.from <= o.at - 240 * 3 && o.to > o.at && w.at(-1).id === 'drive' && !w.some((x) => x.id === 'lap') && c.v > TAPE.hard, w.map((x) => `${x.id} ${((x.to - x.from) / 240).toFixed(0)} s`).join(', '));
  let bytes = 0; for (const s of d.tape.segs) bytes += s.R.length * 8 + s.path.length * 8 + JSON.stringify(s.snap, (k, v) => (ArrayBuffer.isView(v) || (v && v.isRoad) ? '' : v)).length; check(576, 'the tape is small, and recording costs next to nothing', bytes / 64 * 480 < 12e6, `${(bytes / 64 * 480 / 1e6).toFixed(1)} MB for eight minutes`);
}
export { track, bad, check };
process.exitCode = bad ? 1 : 0;
