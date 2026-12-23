// Race's physics (race.js): the same car on race parts, moved by physics.js and nothing else. Checked for whichever car the tests drive (CAR=cars/<car>.js):
// that its own file is only read, that nothing drives or catches it, that bends are tighter and drifts can be held by keys, and that it hardly ever spins by itself.
import { spec } from './spec.mjs';
import { createCar, step, FLAT } from '../physics.js';
import { trackStep, placeOnGrid, resetCar } from '../track.js';
import * as race from '../race.js';
import { beginnerLap, realTrack, mmss, DT } from './beginner.mjs';
const { raceSpec, raceKeys } = race; let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false }, K = (o) => ({ ...NONE, ...o }), DEG = 180 / Math.PI, G = 9.81, S = raceSpec(spec), track = await realTrack();
const gearFor = (kmh) => (kmh > 110 ? 4 : kmh > 70 ? 3 : 2), go = (c, k) => step(c, c.spec.race ? { ...k, steer: raceKeys(c, k.steer, k.brake ? 0 : k.throttle) } : k, DT, FLAT), at = (s, kmh) => { const c = createCar(s); c.vx = kmh / 3.6; c.gear = gearFor(kmh); return c; };
const slideOf = (c) => -Math.atan2(c.vy, Math.max(0.5, c.vx)) * DEG;

{ // 1. the car's own file in, race numbers out
  const before = JSON.stringify(spec), a = raceSpec(spec), b = raceSpec(spec), grippy = raceSpec({ ...spec, gripStatic: spec.gripStatic * 1.3 }), strong = raceSpec({ ...spec, torqueCurve: spec.torqueCurve.map(([r, t]) => [r, t * 2]) }), tq = (s) => Math.max(...s.torqueCurve.map((p) => p[1]));
  check('the car\'s own file is read, never changed, and gives the same race car each time', JSON.stringify(spec) === before && JSON.stringify(a) === JSON.stringify(b) && Object.isFrozen(a) && a.race && !spec.race && a.mass === spec.mass && a.wheelbase === spec.wheelbase && a.drive === spec.drive, `${spec.gripStatic.toFixed(2)} g becomes ${a.gripStatic.toFixed(2)}, ${tq(spec).toFixed(0)} Nm ${tq(a).toFixed(0)}`);
  check('cars keep their order: one that grips more or pulls harder still does', grippy.gripStatic > a.gripStatic && tq(strong) > tq(a), `grip ${a.gripStatic.toFixed(2)} and ${grippy.gripStatic.toFixed(2)}, ${tq(a).toFixed(0)} and ${tq(strong).toFixed(0)} Nm`);
}
{ // 2. nothing helps and nothing drives: race.js only answers how far a key turns the wheels
  const c = at(S, 90); c.vy = -4; c.r = 0.6; const was = JSON.stringify(c), out = [-1, -0.4, 0, 0.4, 1].flatMap((k) => [0, 1].map((g) => raceKeys(c, k, g))), d = at(S, 90); for (let i = 0; i < 240; i++) go(d, K({ throttle: 1 }));
  check('race.js never touches the car: it has the race numbers, the rule for a key, and nothing more', JSON.stringify(c) === was && Object.keys(race).sort().join() === 'RULES,raceKeys,raceSpec' && out.every((x) => Math.abs(x) <= 1) && raceKeys(c, 0) === 0, Object.keys(race).join(', '));
  check('no key: the wheels are straight and the car runs straight', d.steer === 0 && Math.abs(d.yaw) < 1e-9 && d.vx > 25, `${(d.vx * 3.6).toFixed(0)} km/h`);
}
const bend = (s, kmh) => { const c = at(s, kmh), o = []; let most = 0; for (let i = 0; i < 720; i++) { go(c, K({ throttle: 0.35, steer: i < 480 ? 1 : 0 })); if (i < 480) most = Math.max(most, Math.abs(slideOf(c))); o.push([Math.abs(c.r), Math.hypot(c.vx, c.vy)]); } const [r, v] = o[400]; return { R: v / r, g: r * v / G, soon: o.findIndex((p) => p[0] > 0.9 * r) * DT, most, back: (o.findIndex((p, i) => i > 480 && p[0] < 0.06) - 480) * DT }; };
{ // 3. bends: a key held, a little throttle
  const vs = [50, 80, 110, 140], a = vs.map((v) => bend(spec, v)), b = vs.map((v) => bend(S, v));
  check('it turns tighter than in Simulation, and does not slide in a plain bend', b.every((x, i) => x.R < a[i].R * (i ? 0.97 : 1.05) && x.most < 9), b.map((x, i) => `${vs[i]} km/h: ${x.R.toFixed(0)} m (${a[i].R.toFixed(0)}), slides ${x.most.toFixed(0)} degrees`).join('; '));
  check('the wheel answers at once, and the turn ends when the key is let go', b.every((x) => x.soon < 0.95 && x.back > 0 && x.back < 0.7) && b[1].soon < 0.35, b.map((x, i) => `${vs[i]} km/h: ${x.soon.toFixed(2)} s in, ${x.back.toFixed(2)} s out`).join('; '));
}
{ const stop = (s) => { const c = at(s, 100); let x = 0; for (let i = 0; i < 2400 && c.vx > 0.3; i++) { go(c, K({ brake: 1 })); x = c.x; } return x; }, a = stop(spec), b = stop(S); check('it stops shorter', b < a * 0.9, `100 to 0 in ${b.toFixed(1)} m, ${a.toFixed(1)} in Simulation`); }
// 4. a drift with keys as a person taps them: the key against it when it gets wide and into it when it gets narrow, 0.17 s late, W down all the time; then W off and the key against it until it is straight
const drift = (how, kmh, d, lead) => { const c = at(S, kmh), h = [], act = []; let key = 0, T = 0, hi = 0, t = 0, clean = null, wide = 0;
  for (let i = 0; i < 8 / DT; i++) { t = i * DT; const A = slideOf(c) * d; h.push(A); const k = K({ throttle: 1 });
    if (t < (how === 'brake' ? 1.2 : 1.1)) { k.steer = t > 0.5 ? d : 0; if (how === 'handbrake') k.handbrake = t > 0.8; else k.brake = t > 0.95 && t < 1.18 ? 1 : 0; }
    else { if (i % 24 === 0) { const q = A + (A - h[Math.max(0, h.length - 13)]) / 0.05 * lead; act.push([t + 0.17, t < 6 ? (q > 31 ? -d : q < 21 ? d : 0) : Math.abs(q) < 6 ? 0 : -Math.sign(q) * d]); } while (act.length && act[0][0] <= t) key = act.shift()[1]; k.steer = key; k.throttle = t < 6 ? 1 : 0.3; }
    go(c, k); hi = Math.max(hi, Math.abs(A)); if (t > 1.2 && t < 6 && A > 9) T += DT; if (t > 6) { if (Math.abs(A) < 5) clean ??= t - 6; else clean = null; wide = Math.min(wide, A); } } return { T, hi, clean, wide, v: Math.hypot(c.vx, c.vy) * 3.6 }; };
for (const [how, vs] of [['handbrake', [50, 80, 110]], ['brake', [80, 110]]]) { const all = vs.map((v) => [v, [1, -1].flatMap((d) => [0.3, 0.4, 0.55].map((l) => drift(how, v, d, l)))]), best = all.map(([, r]) => Math.max(...r.map((x) => x.T)));
  check(`a drift from the ${how}: held by taps of the keys alone, and it never spins round`, all.every(([, r]) => r.every((x) => x.hi < 80 && x.clean != null && x.clean < 1.5)) && Math.max(...best) > 3 && Math.min(...best) > 1, all.map(([v, r], i) => `${v} km/h: ${best[i].toFixed(1)} s of 4.8, ${Math.max(...r.map((x) => x.hi)).toFixed(0)} degrees at most, straight ${Math.max(...r.map((x) => x.clean ?? 9)).toFixed(1)} s after`).join('; ')); }
{ // 5. laps of the real road by beginners who never ask for a slide. alone: turned past 57 degrees with no wall or tree in the 2.5 s before
  const laps = (s, who, stick) => { const o = { t: 0, hard: 0, alone: 0, resets: 0, done: true }; for (const sd of [1, 2]) { let last = -9, on = false; const q = beginnerLap(track, s, who, { sd, stick, onStep: (c, st, t) => { if (Math.max(st.hitWall || 0, st.hitSolid || 0) > 0.3) last = t; const b = Math.abs(Math.atan2(c.vy, c.vx)); if (b < 0.17) on = false; if (b > 1 && !on && Math.hypot(c.vx, c.vy) > 5) { on = true; if (t - last > 2.5) o.alone++; } } }); o.t += q.t / 2; o.hard += q.hard; o.resets += q.resets; o.done &&= q.done; } return o; }, said = (o) => `${mmss(o.t)}, ${o.hard} hard hits, ${o.alone} spins by itself, ${o.resets} resets`;
  const sum = [0, 0, 0]; for (const [who, stick, name] of [['careful', false, 'the careful one'], ['normal', false, 'the usual one'], ['hasty', false, 'the hasty one'], ['normal', true, 'a controller']]) { const a = laps(spec, who, stick), b = laps(S, who, stick); sum[0] += b.hard; sum[1] += a.hard; sum[2] += b.alone; check(`round the whole road quicker than in Simulation, ${name}`, b.done && b.t < a.t, `2 laps: ${said(b)}; Simulation: ${said(a)}`); }
  check('all of them together: fewer hard hits than in Simulation, and hardly a spin by itself', sum[0] < sum[1] && sum[2] <= 12, `${sum[0]} hard hits (${sum[1]}), ${sum[2]} spins by itself in 8 laps`);
}
{ // 6. a hit is crash.js's own, as in Simulation; R brings the race car back
  const into = (s, deg, v) => { const c = createCar(s), st = placeOnGrid(track, c, -250); c.yaw += deg / DEG; c.vx = v / 3.6; c.gear = 3; for (let t = 0; t < 4; t += DT) { trackStep(track, c, K(), DT, st); const h = st.hits.find((q) => q.kind === 'wall' && q.vn > 0.7); if (h) return h.vn; } return 0; }, r = [20, 45, 90].map((d) => [d, into(spec, d, 80), into(S, d, 80)]);
  check('a hit is as hard as in Simulation', r.every(([, a, b]) => a > 0 && Math.abs(a - b) < 0.1 * a + 0.4), r.map(([d, a, b]) => `${d} degrees: ${b.toFixed(1)} m/s (${a.toFixed(1)})`).join(', '));
  const c = createCar(S), st = placeOnGrid(track, c, -300); resetCar(track, c, st); check('R brings the race car back, not the other one', c.spec === S, 'race');
}
{ // 7. the replay (replay.js) drives the same drive again, to the last bit
  const { createTape, createPlayer } = await import('../replay.js'), { createWatch, stepWatch } = await import('../crash.js'), car = createCar(S), st = placeOnGrid(track, car, 20), watch = createWatch(), tape = createTape({ car, state: st, watch }), run = (k) => { trackStep(track, car, k, DT, st); stepWatch(watch, car, st, DT); };
  for (let i = 0; i < 240 * 24; i++) { const k = K({ throttle: i % 700 < 560 ? 1 : 0, steer: [0, 1, 0, -1][Math.floor(i / 170) % 4], handbrake: i % 900 < 90 }); tape.step(k); run(k); tape.after(); }
  const end = [car.x, car.y, car.yaw, car.vx, car.r], n = tape.n, p = createPlayer(tape, 0, n, { step: (k) => run(k), event() {}, damage() {} }); tape.on = false; p.seek(0); while (p.next());
  check('the replay drives a race again to the last bit', [car.x, car.y, car.yaw, car.vx, car.r].every((x, i) => Object.is(x, end[i])) && car.spec === S, `${(n / 240).toFixed(0)} s, ${(Math.hypot(car.x - end[0], car.y - end[1]) * 1000).toFixed(3)} mm off`); }
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
