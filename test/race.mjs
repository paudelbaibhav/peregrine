// The racing helper (race.js): one helper turns any car's own numbers into easy racing. Checked for whichever car the tests drive (CAR=cars/<car>.js):
// that a beginner gets round with it and not without it, that it doesn't drive by itself, and that the real car is never touched.
//   node test/race.mjs          node test/race.mjs parts     (laps the car without each part of the helper, about four minutes)
import { spec } from './spec.mjs';
import { createCar, step, FLAT } from '../physics.js';
import { trackStep, placeOnGrid, resetCar } from '../track.js';
import { raceSetup, raceOn, raceOff, raceStep, checkFix, RACE, PARTS } from '../race.js';
import { beginnerLap, realTrack, mmss, DT } from './beginner.mjs';
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false }, K = (o) => ({ ...NONE, ...o }), DEG = 180 / Math.PI, S = raceSetup(spec), track = await realTrack();
const said = (o) => `${mmss(o.t)}${o.done ? '' : ' (not round)'}, ${o.hard} hard hits, ${o.spins} spins, ${o.resets} resets, ${o.offT.toFixed(1)} s off the road`;

if (process.argv[2] === 'parts') {
  for (const w of [[], ...PARTS.map((p) => [p])]) { const s = raceSetup(spec, {}, w), sum = { t: 0, hard: 0, spins: 0, resets: 0, offT: 0, done: true }; let n = 0;
    for (const [who, stick] of [['normal', false], ['hasty', false], ['flat', false], ['flat', true]]) for (const sd of [1, 2]) { const o = beginnerLap(track, spec, who, { sd, stick, prep: (c) => raceOn(c, s) }); for (const k of ['t', 'hard', 'spins', 'resets', 'offT']) sum[k] += o[k]; sum.done &&= o.done; n++; }
    sum.t /= n; console.log(`${w.length ? 'without ' + w[0] : 'whole'}: ${said(sum)} (${n} laps)`); }
  process.exit(0);
}

{ // 1. the converter
  const before = JSON.stringify(spec), c = raceOn(createCar(spec), S), on = !!c.race && c.spec === spec && S.spec.gripStatic > spec.gripStatic; raceStep(c, K({ throttle: 1 }), DT, FLAT); const same = c.spec === spec; raceOff(c);
  const easy = raceSetup({ ...spec, gripStatic: 1.6, gripSliding: 1.4 }), lorry = raceSetup({ ...spec, mass: spec.mass * 2 }), quick = raceSetup({ ...spec, torqueCurve: spec.torqueCurve.map(([r, t]) => [r, t * 2]) });
  check('the car\'s own file is read, never changed, and the real car is back when the helper is off', on && same && c.spec === spec && !c.race && JSON.stringify(spec) === before, `${spec.gripStatic} g becomes ${S.turnG.toFixed(2)} g`);
  check('a car that grips already gets no more grip, a heavy one turns in slower, a strong one stays the stronger', easy.kGrip === 1 && lorry.tIn > S.tIn * 1.2 && quick.kPower < S.kPower && quick.kPower * 2 > S.kPower, `grip x${easy.kGrip}; ${S.tIn.toFixed(2)} s, twice the weight ${lorry.tIn.toFixed(2)} s; power x${S.kPower.toFixed(2)}, twice the power x${quick.kPower.toFixed(2)}`);
  check('one car\'s own small correction works, a big one is refused', raceSetup(spec, { grip: 1.1 }).turnG > S.turnG && checkFix({ grip: 2, wings: 1 }).length === 2, 'RACE in the car\'s file');
}
{ // 2. a beginner at the keys, with and without it; and with a controller
  const lap = (who, race, o = {}) => beginnerLap(track, spec, who, { ...o, prep: (c) => { if (race) raceOn(c, S); } }), a = [lap('normal', false), lap('normal', true)], b = [lap('flat', false), lap('flat', true)], p = lap('flat', true, { stick: true });
  check('a beginner gets round without a hard hit, and not without the helper', a[1].done && a[1].hard === 0 && a[1].spins + a[1].resets === 0 && a[0].hard > 2 && a[1].t < a[0].t, `${said(a[1])}; real car: ${said(a[0])}`);
  check('one who never lifts nor brakes gets round too', b[1].done && b[1].hard <= 1 && b[1].spins + b[1].resets === 0 && b[0].hard > 8, `${said(b[1])}; real car: ${said(b[0])}`);
  check('the same with a controller', p.done && p.hard === 0 && p.spins + p.resets === 0, said(p));
}
const flat = (race, v, f, s, gear = v > 110 ? 4 : v > 70 ? 3 : 2) => { const c = createCar(spec), o = []; if (race) raceOn(c, S); c.vx = v / 3.6; c.gear = gear; for (let i = 0; i < s / DT; i++) { const k = K(f(i * DT)); if (race) raceStep(c, k, DT, FLAT); else step(c, k, DT, FLAT); o.push({ v: Math.hypot(c.vx, c.vy) * 3.6, yaw: c.yaw * DEG, r: c.r, b: Math.atan2(c.vy, Math.max(1, c.vx)) * DEG, x: Math.hypot(c.x, c.y), fine: Number.isFinite(c.x + c.y + c.vx + c.r) }); } return o; };
{ // 3. it helps, it doesn't drive
  const miss = [0, 700, 2000].map((at) => { const c = raceOn(createCar(spec), S), st = placeOnGrid(track, c, -at); let t = 0, hit = 0; while (t < 60 && !(hit > 1)) { trackStep(track, c, K({ throttle: 1 }), DT, st); t += DT; hit = Math.max(st.hitWall, st.hitSolid); } return hit > 1 ? Math.round(st.s) : null; });
  check('with only the throttle held the car misses the next corner', miss.every(Boolean), `into the edge at metre ${miss.join(', ')}`);
  // in the long sweeper, held against the bend: the car goes the player's way
  const turnAway = [3330, 2900, 1880].map((at) => { const c = raceOn(createCar(spec), S), i = ((at - 150) % track.points.length), st = placeOnGrid(track, c, -i); c.vx = 16; c.gear = 3; const k = Math.sign(track.points[(at + 25) % track.points.length].k) || 1; for (let j = 0; j < 240 * 0.6; j++) trackStep(track, c, K({ throttle: 0.4, steer: k }), DT, st); for (let j = 0; j < 240 * 0.6; j++) trackStep(track, c, K({ throttle: 0.4, steer: -k }), DT, st); return c.r * -k * DEG; });
  check('a key held against the bend turns the car that way', turnAway.every((r) => r > 5), `${turnAway.map((r) => r.toFixed(0)).join(', ')} degrees a second after 0.6 s`);
  const c = raceOn(createCar(spec), S); let worst = 0, was = [], n = 0; beginnerLap(track, spec, 'flat', { goal: 1500, prep: (q) => raceOn(q, S), onStep: (q, st, t, k) => { was.push(q.race.brake + q.race.lift * 0.2); if (was.length > 24) worst = Math.max(worst, Math.abs(was.at(-1) - was.shift())); if (q.race.help > 0.02) n++; } });
  check('its brake comes and goes softly', worst < 0.45 && n > 0, `at most ${(worst * 100).toFixed(0)} % of the pedal in a tenth of a second`); void c;
}
{ // 4. corners, brakes, slides
  const a = flat(false, 110, () => ({ throttle: 1, steer: 1 }), 2), b = flat(true, 110, () => ({ throttle: 1, steer: 1 }), 2), ra = a[360].v / 3.6 / a[360].r, rb = b[360].v / 3.6 / b[360].r, first = (o) => o.findIndex((p) => p.yaw > 10) * DT;
  check('it turns tighter than the real car and sooner', rb < ra * 0.75 && first(b) < first(a), `at 110 km/h a circle of ${rb.toFixed(0)} m (${ra.toFixed(0)}), the first 10 degrees after ${first(b).toFixed(2)} s (${first(a).toFixed(2)})`);
  const stop = (race, st) => { const o = flat(race, 100, () => ({ brake: 1, steer: st }), 6), e = o.findIndex((p) => p.v < 1); return { x: o[e].x, slip: Math.max(...o.slice(0, e).filter((p) => p.v > 25).map((p) => Math.abs(p.b))) }; }, s0 = stop(false, 0), s1 = stop(true, 0), s2 = stop(true, 1);
  check('it stops shorter, and doesn\'t slide when steered on the brakes', s1.x < s0.x * 0.75 && s2.slip < 12, `100 to 0 in ${s1.x.toFixed(1)} m (${s0.x.toFixed(1)}), slid ${s2.slip.toFixed(0)} degrees at most`);
  const d = [50, 80, 120].map((v) => { const o = flat(true, v, (t) => ({ throttle: 1, steer: t < 2 ? 1 : 0, handbrake: t < 0.5 }), 4), held = o.slice(200, 480).map((p) => Math.abs(p.b)), back = o.findIndex((p, i) => i >= 480 && Math.abs(p.b) < 5) * DT - 2; return { v, lo: Math.min(...held), hi: Math.max(...held), back, end: o[479].v, all: o.every((p) => p.fine && Math.abs(p.b) < 50) }; });
  check('the handbrake gives a drift that holds, and letting go ends it', d.every((x) => x.all && x.lo > 15 && x.hi < 46 && x.back > 0 && x.back < 0.7 && x.end > x.v * 0.75), d.map((x) => `${x.v} km/h: ${x.lo.toFixed(0)} to ${x.hi.toFixed(0)} degrees, straight after ${x.back.toFixed(2)} s, ${x.end.toFixed(0)} km/h left`).join('; '));
  const thrown = (race) => { const c = createCar(spec); if (race) raceOn(c, S); c.vx = 31; c.vy = -11; c.r = 1.2; c.gear = 4; let t = 0, ok = 9, max = 0; while (t < 5) { if (race) raceStep(c, K({ throttle: 1 }), DT, FLAT); else step(c, K({ throttle: 1 }), DT, FLAT); t += DT; const b = Math.abs(Math.atan2(c.vy, c.vx)) * DEG; max = Math.max(max, b); if (b > 5) ok = 9; else ok = Math.min(ok, t); } return { ok, max }; }, t0 = thrown(false), t1 = thrown(true);
  check('thrown sideways it comes back into line by itself', t1.ok < 0.8 && t1.max < 30, `after ${t1.ok.toFixed(2)} s (the real car ${t0.ok < 9 ? t0.ok.toFixed(1) + ' s' : 'never'}, ${t0.max.toFixed(0)} degrees round)`);
}
{ // 5. crashes: the same hit for the damage and the sound, then on. 20 to 90 degrees into the city's wall
  const into = (race, deg, v) => { const c = createCar(spec), st = placeOnGrid(track, c, -250); if (race) raceOn(c, S); c.yaw += deg / DEG; c.vx = v / 3.6; c.gear = 3; const o = { first: null, on: null, roll: 0 }; let t = 0; while (t < 8) { trackStep(track, c, K({ throttle: o.first ? 1 : 0 }), DT, st); t += DT; const h = st.hits.find((q) => q.kind === 'wall' && q.vn > 0.7); if (h && !o.first) { o.first = { ...h }; o.t = t; } const l = st.loc, al = Math.cos(c.yaw) * l.tx + Math.sin(c.yaw) * l.ty; if (o.first && o.on == null && t > o.t + 0.15 && c.vx > 8 && Math.abs(al) > 0.85) o.on = t - o.t; o.roll = Math.max(o.roll, Math.abs(c.tip ? c.tip.phi : 0)); } return o; };
  const res = [20, 45, 90].map((deg) => [into(false, deg, 80), into(true, deg, 80), deg]);
  check('a hit is written down as hard as the real one', res.every(([a, b]) => a.first && b.first && Math.abs(a.first.vn - b.first.vn) < 0.1 * a.first.vn + 0.3 && b.first.jx * a.first.jx + b.first.jy * a.first.jy > 0), res.map(([a, b, d]) => `${d} degrees: ${b.first.vn.toFixed(1)} m/s (${a.first.vn.toFixed(1)})`).join(', '));
  check('then it comes off the wall and drives on, never on its roof', res.every(([, b]) => b.on != null && b.on < 3.5 && b.roll === 0), res.map(([a, b, d]) => `${d} degrees: after ${b.on == null ? '-' : b.on.toFixed(1)} s (real: ${a.on == null ? 'not in 8 s' : a.on.toFixed(1) + ' s'})`).join(', '));
  const c = raceOn(createCar(spec), S), st = placeOnGrid(track, c, -300); c.race.drift = 1; resetCar(track, c, st); check('R starts it afresh with the helper still on', !!c.race && c.race.drift === 0 && c.spec === spec, 'on');
}
{ // 6. the replay (replay.js) drives the same drive again, the helper and its switch with it: to the last bit
  const { createTape, createPlayer } = await import('../replay.js'), { createWatch, stepWatch } = await import('../crash.js'), car = createCar(spec), st = placeOnGrid(track, car, 20), watch = createWatch(), tape = createTape({ car, state: st, watch }), go = (k) => { trackStep(track, car, k, DT, st); stepWatch(watch, car, st, DT); };
  raceOn(car, S); let seen = null; for (let i = 0; i < 240 * 24; i++) { if (i === 240 * 14) { raceOff(car); tape.cut(); } if (i === 240 * 18) { raceOn(car); tape.cut(); } const k = K({ throttle: i % 700 < 560 ? 1 : 0, steer: [0, 1, 0, -1][Math.floor(i / 170) % 4], handbrake: i % 900 < 90 }); tape.step(k); go(k); tape.after(); }
  const end = [car.x, car.y, car.yaw, car.vx, car.r], n = tape.n, p = createPlayer(tape, 0, n, { step: (k) => go(k), event() {}, damage() {} }); tape.on = false; p.seek(0); seen = [!!car.race]; while (p.next());
  check('the replay drives a race again to the last bit, with the helper off and on in it', [car.x, car.y, car.yaw, car.vx, car.r].every((x, i) => Object.is(x, end[i])) && !!car.race && seen[0] && car.spec === spec, `${(n / 240).toFixed(0)} s, ${(Math.hypot(car.x - end[0], car.y - end[1]) * 1000).toFixed(3)} mm off`); }
void RACE; console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
