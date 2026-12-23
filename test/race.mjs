// Race driving (race.js): Race drives like a driving game, every car by the same rules. Checked for whichever car the tests drive (CAR=cars/<car>.js):
// it holds the road and never spins by itself, a drift starts only when it is asked for, holds and ends by the keys, nothing drives for the player, and Simulation stays out of it.
//   node test/race.mjs        node test/race.mjs all [car,car]       (every car there is, laps and drifts: half a minute each)
import fs from 'fs';
import { spec } from './spec.mjs';
import { createCar, step, FLAT } from '../physics.js';
import { trackStep, placeOnGrid, resetCar } from '../track.js';
import { raceSpec, raceStep, RULES } from '../race.js';
import { beginnerLap, realTrack, mmss, DT } from './beginner.mjs';
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false }, K = (o) => ({ ...NONE, ...o }), DEG = 180 / Math.PI, G = 9.81, track = await realTrack();
const at = (s, kmh) => { const c = createCar(s); c.vx = kmh / 3.6; c.gear = kmh > 110 ? 4 : kmh > 70 ? 3 : 2; return c; }, slideOf = (c) => -Math.atan2(c.vy, c.vx) * DEG, speed = (c) => Math.hypot(c.vx, c.vy), way = (c) => c.yaw + Math.atan2(c.vy, c.vx);
const fine = (c) => [c.x, c.y, c.yaw, c.vx, c.vy, c.r, c.steer, c.rpm].every(Number.isFinite);
const bend = (s, kmh) => { const c = at(s, kmh), o = []; let most = 0; for (let i = 0; i < 720; i++) { (s.race ? raceStep : step)(c, K({ throttle: 0.35, steer: i < 480 ? 1 : 0 }), DT, FLAT); if (i < 480) most = Math.max(most, Math.abs(slideOf(c))); o.push([Math.abs(c.r), speed(c)]); } const [r, v] = o[400]; return { R: v / r, first: o.findIndex((p) => p[0] > 0.3 * r) * DT, soon: o.findIndex((p) => p[0] > 0.9 * r) * DT, most, back: (o.findIndex((p, i) => i > 480 && p[0] < 0.06) - 480) * DT }; };
// a drift: W and the key, Space (or S with W down) for a moment, then what `keys` says; W off after `gas` s
const drift = (S, kmh, d, how, keys, gas = 5, T = 6) => { const c = at(S, kmh), o = []; for (let i = 0; i < T / DT; i++) { const t = i * DT; raceStep(c, K({ throttle: t < gas ? 1 : 0, steer: t < 0.45 ? (t > 0.05 ? d : 0) : d * keys(t), handbrake: how === 'Space' && t > 0.2 && t < 0.4, brake: how === 'S' && t > 0.2 && t < 0.4 ? 1 : 0 }), DT, FLAT); o.push({ t, a: slideOf(c) * d, v: speed(c) * 3.6, steer: c.steer * DEG * d, way: way(c) * d, on: !!c.race.way }); } return o; };
const when = (o, t) => o[Math.round(t / DT)], lapsOf = (s, sds = [1, 2]) => { const o = { t: 0, hard: 0, drifts: 0, resets: 0, done: true, who: [] }; for (const [who, stick] of [['careful', false], ['normal', false], ['hasty', false], ['normal', true]]) { let t = 0; for (const sd of sds) { const q = beginnerLap(track, s, who, { sd, stick, onStep: (c) => { if (c.race && c.race.way) o.drifts++; } }); t += q.t / sds.length; o.hard += q.hard; o.resets += q.resets; o.done &&= q.done; } o.t += t / 4; o.who.push(mmss(t)); } return o; };

if (process.argv[2] === 'all') {
  const files = fs.readdirSync(new URL('../cars/', import.meta.url)).filter((f) => f.endsWith('.js') && !/index|damage/.test(f) && (!process.argv[3] || process.argv[3].split(',').includes(f.replace('.js', '')))); let worst = 0;
  for (const f of files) { const real = Object.values(await import(`../cars/${f}`)).find((v) => v && v.gears), S = raceSpec(real), a = lapsOf(real), b = lapsOf(S), ds = [50, 100, 160].flatMap((v) => [1, -1].map((d) => drift(S, v, d, 'Space', () => 0))); worst = Math.max(worst, b.hard);
    check(f.replace('.js', ''), b.done && b.t < a.t && b.hard < 0.5 * a.hard && !b.drifts && ds.every((o) => when(o, 4.5).a > 15 && when(o, 4.5).a < 30 && !when(o, 5.9).on), `8 laps ${b.hard} hard hits (${a.hard} in Simulation), ${mmss(b.t)} a lap (${mmss(a.t)}); a drift holds at 50, 100 and 160 km/h`); }
  console.log(fails ? `\n${fails} failed` : `\nall ${files.length} cars by one set of rules`); process.exit(fails ? 1 : 0);
}

const S = raceSpec(spec);
{ // 1. the car's own file in, race numbers out
  const before = JSON.stringify(spec), a = raceSpec(spec), grippy = raceSpec({ ...spec, gripStatic: spec.gripStatic * 1.3 }), strong = raceSpec({ ...spec, torqueCurve: spec.torqueCurve.map(([r, t]) => [r, t * 3]) }), tq = (s) => Math.max(...s.torqueCurve.map((p) => p[1]));
  check('the car\'s own file is read, never changed, and gives the same race car each time', JSON.stringify(spec) === before && JSON.stringify(a) === JSON.stringify(S) && Object.isFrozen(a) && a.race && !spec.race && a.mass === spec.mass && a.drive === spec.drive, `${spec.gripStatic.toFixed(2)} g becomes ${a.raceGrip.toFixed(2)}, ${tq(spec).toFixed(0)} Nm ${tq(a).toFixed(0)}`);
  check('cars keep their order, and a strong one keeps all its power', grippy.raceGrip > a.raceGrip && tq(strong) >= tq(spec) * 3, `grip ${a.raceGrip.toFixed(2)} and ${grippy.raceGrip.toFixed(2)}`);
}
{ // 2. the player drives: nothing turns, brakes or lifts by itself
  let own = 0, held = 0, n = 0; for (let s = 40; s < track.length - 100; s += 90) for (const v of [15, 28, 42]) { const c = createCar(S), st = placeOnGrid(track, c, -s); c.vx = v; c.gear = v > 30 ? 4 : v > 18 ? 3 : 2; const y = c.yaw; let k = 0, slow = 0; for (; k < 480; k++) { trackStep(track, c, K({ throttle: 1 }), DT, st); if (st.hitWall > 0.1 || st.hitSolid > 0.1) break; if (c.ax < -1.5) slow += DT; } if (k < 60) continue; n++; own = Math.max(own, Math.abs(c.yaw - y) * DEG); held = Math.max(held, slow); }
  check('no key: it goes straight on, anywhere on the road', own < 0.5 && n > 80, `turned ${own.toFixed(2)} degrees at most, ${n} places and speeds`);
  check('W down: it is never held back', held < 0.3, `${held.toFixed(2)} s at most`);
}
{ // 3. bends
  const vs = [50, 80, 110, 150, 200], a = vs.map((v) => bend(spec, v)), b = vs.map((v) => bend(S, v));
  check('a key held turns tighter than in Simulation at every speed, and it never slides', b.every((x, i) => x.R < a[i].R * 0.9 && x.most < 6), b.map((x, i) => `${vs[i]} km/h: ${x.R.toFixed(0)} m (${a[i].R.toFixed(0)}), ${x.most.toFixed(0)} degrees`).join('; '));
  check('it answers at once, softer when fast, and straightens when the key is let go', b.every((x) => x.first < 0.3 && x.soon < 0.75 && x.back > 0 && x.back < 0.45), b.map((x, i) => `${vs[i]} km/h: begins ${x.first.toFixed(2)} s, all of it ${x.soon.toFixed(2)} s, out ${x.back.toFixed(2)} s`).join('; '));
  const stop = (s) => { const c = at(s, 100); let m = 0; for (let i = 0; i < 2400 && c.vx > 0.3; i++) { (s.race ? raceStep : step)(c, K({ brake: 1 }), DT, FLAT); m = c.x; } return m; }, x = stop(spec), y = stop(S); check('it stops shorter', y < x * 0.9, `100 to 0 in ${y.toFixed(1)} m, ${x.toFixed(1)} in Simulation`);
  // the worst a player can do without asking for a drift: full keys from side to side, flat out, braking in the bend, lifting
  let most = 0; for (const v of [60, 120, 200]) for (const f of [(t) => K({ throttle: 1, steer: Math.floor(t * 2.5) % 2 ? 1 : -1 }), (t) => K({ brake: t > 0.5 ? 1 : 0, throttle: t > 0.5 ? 0 : 1, steer: 1 }), (t) => K({ throttle: Math.floor(t * 3) % 2, steer: t > 1.5 ? -1 : 1 })]) { const c = at(S, v); for (let t = 0; t < 4; t += DT) { raceStep(c, f(t), DT, FLAT); if (c.gear > 0) most = Math.max(most, speed(c) > 5 ? Math.abs(slideOf(c)) : 0); } }
  check('thrown from side to side, braked or lifted in a bend: it never spins and never drifts by itself', most < 16, `${most.toFixed(0)} degrees at most`);
}
{ // 4. the drift
  const VS = [40, 80, 120, 180], both = (f) => VS.map((v) => [v, [1, -1].map((d) => f(v, d))]), say = (r, f) => r.map(([v, x]) => `${v} km/h: ${f(x[0])}`).join('; ');
  const calm = both((v, d) => drift(S, v, d, 'Space', () => 0)); check('Space and a direction key starts a drift; with W alone it holds, at an even angle, without a tap', calm.every(([, r]) => r.every((o) => when(o, 0.9).a > 12 && [1.5, 3, 4.8].every((t) => when(o, t).a > 15 && when(o, t).a < 30))), say(calm, (o) => `${when(o, 4.8).a.toFixed(0)} degrees after 5 s, ${when(o, 4.8).v.toFixed(0)} km/h`));
  const wide = both((v, d) => drift(S, v, d, 'Space', () => 1)); check('the key into the bend opens it and goes round tighter, and it never spins', wide.every(([, r], i) => r.every((o, j) => when(o, 3).a > 38 && Math.max(...o.map((p) => p.a)) < 55 && when(o, 2).way - when(o, 1).way > 1.5 * (when(calm[i][1][j], 2).way - when(calm[i][1][j], 1).way))), say(wide, (o) => `${when(o, 3).a.toFixed(0)} degrees`));
  const out = both((v, d) => drift(S, v, d, 'Space', (t) => (t > 2 && t < 3 ? -1 : 0))); check('the key against it ends it, straight and without a swing to the other side', out.every(([, r]) => r.every((o) => !when(o, 2.7).on && Math.min(...o.map((p) => p.a)) > -8)), say(out, (o) => `over after ${(o.find((p) => p.t > 2 && !p.on).t - 2).toFixed(2)} s`));
  const lift = both((v, d) => drift(S, v, d, 'Space', () => 0, 2)); check('W let go ends it', lift.every(([, r]) => r.every((o) => !when(o, 2.5).on && Math.abs(when(o, 3.2).a) < 4)), say(lift, (o) => `straight after ${(o.find((p) => p.t > 2 && Math.abs(p.a) < 4).t - 2).toFixed(2)} s`));
  const tap = both((v, d) => drift(S, v, d, 'S', () => 0)); check('S tapped with W and the key down starts one as well', tap.every(([, r]) => r.every((o) => when(o, 2).on && when(o, 2).a > 15)), say(tap, (o) => `${when(o, 2).a.toFixed(0)} degrees`));
  check('it keeps its speed', calm.every(([v, r]) => r.every((o) => when(o, 4.8).v > v * 0.8)), say(calm, (o) => `${when(o, 4.8).v.toFixed(0)} km/h after 5 s`));
  const o = drift(S, 80, 1, 'Space', (t) => [0, 1, 0, -1][Math.floor(t / 0.4) % 4]), w = o.filter((p) => p.t > 1 && p.t < 4).map((p) => p.steer); check('the front wheels move with the keys all through it', Math.max(...w) - Math.min(...w) > 15, `${Math.min(...w).toFixed(0)} to ${Math.max(...w).toFixed(0)} degrees`);
}
{ // 5. laps of the real road by beginners who press no Space
  const a = lapsOf(spec, [1, 2]), b = lapsOf(S, [1, 2]); check('beginners get round quicker and hit far less than in Simulation, and never drift without asking', b.done && b.t < a.t && b.hard < 0.5 * a.hard && !b.drifts, `careful, usual, hasty, with a controller: ${b.who.join(', ')} (${a.who.join(', ')}); 8 laps ${b.hard} hard hits (${a.hard}), ${b.resets} resets (${a.resets})`);
}
{ // 6. a hit is crash.js's own, as in Simulation, and it comes out of it; R; any keys at all
  const into = (s, deg, v) => { const c = createCar(s), st = placeOnGrid(track, c, -250); c.yaw += deg / DEG; c.vx = v / 3.6; c.gear = 3; for (let t = 0; t < 4; t += DT) { trackStep(track, c, K(), DT, st); const h = st.hits.find((q) => q.kind === 'wall' && q.vn > 0.7); if (h) return h.vn; } return 0; }, r = [20, 45, 90].map((d) => [d, into(spec, d, 80), into(S, d, 80)]);
  check('a hit is as hard as in Simulation', r.every(([, a, b]) => a > 0 && Math.abs(a - b) < 0.1 * a + 0.5), r.map(([d, a, b]) => `${d} degrees: ${b.toFixed(1)} m/s (${a.toFixed(1)})`).join(', '));
  const c = at(S, 100); c.r = 5; c.vy = -14; let t = 0; for (; t < 4 && (Math.abs(slideOf(c)) > 4 || Math.abs(c.r) > 0.1); t += DT) raceStep(c, K({ throttle: 1 }), DT, FLAT); check('knocked into a spin it comes back into line by itself', t < 1.2, `after ${t.toFixed(2)} s`);
  const d = createCar(S), st = placeOnGrid(track, d, -300); resetCar(track, d, st); check('R brings the race car back', d.spec === S, 'race');
  let ok = true, seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const mode of ['auto', 'manual', 'clutch']) { const e = createCar(S), q = placeOnGrid(track, e, -900); e.mode = mode; let k = K(); for (let i = 0; i < 240 * 90; i++) { if (i % 40 === 0) k = K({ throttle: rnd() < 0.6 ? 1 : 0, brake: rnd() < 0.3 ? 1 : 0, steer: Math.round(rnd() * 2 - 1) * (rnd() < 0.5 ? 1 : rnd()), handbrake: rnd() < 0.15, clutch: rnd() < 0.1, shiftUp: rnd() < 0.1, shiftDown: rnd() < 0.1 }); trackStep(track, e, k, DT, q); if (i % 2400 === 0) resetCar(track, e, q); ok &&= fine(e) && speed(e) < 120 && Math.abs(e.r) < 14; } }
  check('any keys, walls, trees, backwards, all three gearboxes: the numbers stay sound', ok, 'four and a half minutes');
}
{ // 7. the replay (replay.js) drives the same drive again to the last bit, also when Gameplay changed from race driving to the real physics in the middle of it
  const { createTape, createPlayer } = await import('../replay.js'), { createWatch, stepWatch } = await import('../crash.js'), car = createCar(S), st = placeOnGrid(track, car, 20), watch = createWatch(), tape = createTape({ car, state: st, watch }), run = (k) => { trackStep(track, car, k, DT, st); stepWatch(watch, car, st, DT); };
  for (let i = 0; i < 240 * 24; i++) { if (i === 240 * 10 || i === 240 * 17) { car.spec = i === 240 * 10 ? spec : S; delete car.race; tape.cut(); } const k = K({ throttle: i % 700 < 560 ? 1 : 0, steer: [0, 1, 0, -1][Math.floor(i / 170) % 4], handbrake: i % 900 < 90 }); tape.step(k); run(k); tape.after(); }
  const end = [car.x, car.y, car.yaw, car.vx, car.r], n = tape.n, p = createPlayer(tape, 0, n, { step: (k) => run(k), event() {}, damage() {} }); tape.on = false; p.seek(0); const first = car.spec === S; while (p.next());
  check('the replay drives it again to the last bit, with race driving off and on in it', first && [car.x, car.y, car.yaw, car.vx, car.r].every((x, i) => Object.is(x, end[i])) && car.spec === S, `${(n / 240).toFixed(0)} s, ${(Math.hypot(car.x - end[0], car.y - end[1]) * 1000).toFixed(3)} mm off`); }
void G; void RULES; console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
