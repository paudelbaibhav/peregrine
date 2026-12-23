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
{ // 2. a beginner at the keys, with and without it; and with a controller. The helper drives nothing, so they do hit things: it has to be easier than the real car, not perfect
  const laps = (who, race, stick) => { const o = { t: 0, hard: 0, spins: 0, resets: 0, offT: 0, done: true }; for (const sd of [1, 2, 3]) { const q = beginnerLap(track, spec, who, { sd, stick, prep: (c) => { if (race) raceOn(c, S); } }); for (const k of ['hard', 'spins', 'resets', 'offT']) o[k] += q[k]; o.t += q.t / 3; o.done &&= q.done; } return o; };
  for (const [who, name, stick] of [['careful', 'careful', false], ['normal', 'usual', false], ['hasty', 'hasty', false], ['normal', 'usual one with a controller', true]]) { const a = laps(who, false, stick), b = laps(who, true, stick);
    check(`easier than the real car for a beginner, the ${name}`, b.done && b.t < a.t && b.hard + b.spins + b.resets <= 0.7 * (a.hard + a.spins + a.resets), `3 laps: ${said(b)}; real car: ${said(a)}`); }
}
const flat = (race, v, f, s, gear = v > 110 ? 4 : v > 70 ? 3 : 2) => { const c = createCar(spec), o = []; if (race) raceOn(c, S); c.vx = v / 3.6; c.gear = gear; for (let i = 0; i < s / DT; i++) { const k = K(f(i * DT)); if (race) raceStep(c, k, DT, FLAT); else step(c, k, DT, FLAT); o.push({ v: Math.hypot(c.vx, c.vy) * 3.6, yaw: c.yaw * DEG, r: c.r, b: Math.atan2(c.vy, Math.max(1, c.vx)) * DEG, x: Math.hypot(c.x, c.y), fine: Number.isFinite(c.x + c.y + c.vx + c.r) }); } return o; };
{ // 3. it helps, it doesn't drive (Dec 23, their first drive: "it's auto piloting"): the pedals are the player's, and with no steering key it doesn't turn
  const drive = (race, at, v, key, s = 2) => { const c = createCar(spec), st = placeOnGrid(track, c, -at), o = []; if (race) raceOn(c, S); c.vx = v; c.gear = v > 30 ? 4 : v > 18 ? 3 : 2; for (let j = 0; j < s / DT; j++) { trackStep(track, c, K(key(j * DT)), DT, st); if (st.hitWall > 0.1 || st.hitSolid > 0.1) break; o.push({ yaw: c.yaw, r: c.r, v: Math.hypot(c.vx, c.vy), shown: c.race && c.race.shown }); } return o; };
  let own = 0, pedals = 0, n = 0; for (let at = 40; at < track.length - 100; at += 90) for (const v of [15, 28, 42]) { const k = K({ throttle: 1 }), a = drive(true, at, v, () => k), b = drive(false, at, v, () => k), m = Math.min(a.length, b.length) - 1; if (m < 20) continue; n++;
    own = Math.max(own, (Math.abs(a[m].yaw - a[0].yaw) - Math.abs(b[m].yaw - b[0].yaw)) * DEG); if (a.some((p) => p.shown.throttle !== 1 || p.shown.brake !== 0 || p.shown.steer !== 0)) pedals++; }
  check('no steering key: the helper turns nothing by itself, anywhere on the road', own < 0.5 && n > 80, `at most ${Math.max(0, own).toFixed(2)} degrees more than the real car, ${n} places and speeds`);
  check('the throttle held: it never lifts and never brakes', pedals === 0, `${n} places and speeds`);
  const go = drive(true, 3700, 25, (t) => ({ throttle: 0.5, steer: t < 0.6 ? 1 : 0 }), 1.6), at = go.findIndex((p, i) => i * DT > 0.6 && Math.abs(p.r) < 0.03) * DT - 0.6; check('the key let go: the turn ends, it keeps nothing of the bend', at > 0 && at < 0.6, `after ${at.toFixed(2)} s`);
}
{ // it drives smoothly (Dec 23, their first drive: "it's choking on helper on"; that helper held the car back for 4 to 13 s of a minute with only the throttle down). Sixty looks a second, keys tapped
  const feel = (who, race) => { let T = 0, held = 0, gas = 0, touch = 0, n = 0, slow = 0, shake = 0, m = 0; beginnerLap(track, spec, who, { prep: (c) => { if (race) raceOn(c, S); }, onStep: (c, st, t, k) => { if (n++ % 4) return; const h = 1 / 60, v = Math.hypot(c.vx, c.vy); T += h; touch = Math.max(st.hitWall, st.hitSolid) > 0.3 ? 0 : touch + h; gas = k.throttle === 1 && !k.brake ? gas + h : 0;
    slow += (c.r - slow) * Math.min(1, h * 2 * Math.PI * 3); if (touch < 1 || v < 8) return; if (gas > 0.4 && c.ax < -1.5) held += h; shake += (c.r - slow) ** 2; m++; } }); return { held: held / T * 60, shake: Math.sqrt(shake / m) * DEG }; };
  const r = ['normal', 'hasty'].map((w) => [feel(w, true), feel(w, false)]);
  check('with only the throttle down nothing holds the car back, and it shakes less than the real one', r.every(([a, b]) => a.held < 1.5 && a.shake < b.shake), r.map(([a, b]) => `held back ${a.held.toFixed(1)} s of a minute (real ${b.held.toFixed(1)}), shake ${a.shake.toFixed(1)} degrees a second (${b.shake.toFixed(1)})`).join('; '));
}
{ // 4. corners, brakes, slides
  const a = flat(false, 110, () => ({ throttle: 1, steer: 1 }), 2), b = flat(true, 110, () => ({ throttle: 1, steer: 1 }), 2), ra = a[360].v / 3.6 / a[360].r, rb = b[360].v / 3.6 / b[360].r, first = (o) => o.findIndex((p) => p.yaw > 10) * DT;
  check('it turns tighter than the real car and sooner', rb < ra * 0.75 && first(b) < first(a), `at 110 km/h a circle of ${rb.toFixed(0)} m (${ra.toFixed(0)}), the first 10 degrees after ${first(b).toFixed(2)} s (${first(a).toFixed(2)})`);
  const stop = (race, st) => { const o = flat(race, 100, () => ({ brake: 1, steer: st }), 6), e = o.findIndex((p) => p.v < 1); return { x: o[e].x, slip: Math.max(...o.slice(0, e).filter((p) => p.v > 25).map((p) => Math.abs(p.b))) }; }, s0 = stop(false, 0), s1 = stop(true, 0), s2 = stop(true, 1);
  check('it stops shorter, and doesn\'t slide when steered on the brakes', s1.x < s0.x * 0.75 && s2.slip < 12, `100 to 0 in ${s1.x.toFixed(1)} m (${s0.x.toFixed(1)}), slid ${s2.slip.toFixed(0)} degrees at most`);
  // a drift with keys as a person taps them: started one of three ways, then the key against it when it gets wide and into it when it gets narrow, seen 0.2 s late, the throttle down; then out
  const drift = (start, v, d, end) => { const c = raceOn(createCar(spec), S), hist = [], o = { lo: 99, hi: 0, clean: null, other: 0, fine: true }; c.vx = v / 3.6; c.gear = v > 110 ? 4 : v > 70 ? 3 : 2; let key = 0, next = 0, till = 0;
    for (let i = 0; i < 9 / DT; i++) { const t = i * DT, b = -Math.atan2(c.vy, Math.max(1, c.vx)) * DEG * d, k = K({ throttle: 1 });
      if (t < 1.5) { k.steer = t > (start === 'handbrake' ? 1 : 0.6) ? d : 0; if (start === 'handbrake') k.handbrake = t > 1.15 && t < 1.35; else if (start === 'brake') k.brake = t > 1.2 && t < 1.35 ? 1 : 0; else if (t > 1.2 && t < 1.4) k.throttle = 0; }
      else if (t < 6) { hist.push(b); const seen = hist[Math.max(0, hist.length - 48)]; if (t > next) { key = seen > 27 ? -d : seen < 17 ? d : 0; till = t + 0.13; next = t + 0.24; } k.steer = t < till ? key : 0; }
      else if (end === 'lift') k.throttle = 0; else k.steer = c.race.drift ? -d : 0;
      raceStep(c, k, DT, FLAT); const a = -Math.atan2(c.vy, Math.max(1, c.vx)) * DEG * d; o.fine &&= Number.isFinite(c.x + c.r) && Math.abs(a) < 60; if (t > 2.4 && t < 6) { o.lo = Math.min(o.lo, a); o.hi = Math.max(o.hi, a); o.v = Math.hypot(c.vx, c.vy) * 3.6; } if (t > 6) { if (Math.abs(a) < 4) o.clean ??= t - 6; else o.clean = null; o.other = Math.min(o.other, a); } } return o; };
  for (const [start, vs] of [['handbrake', [50, 80, 120]], ['brake', [50, 80, 120]], ['throttle', [50, 80]]]) { const all = vs.map((v) => [v, [1, -1].flatMap((d) => ['lift', 'against'].map((e) => drift(start, v, d, e)))]);
    check(`a drift from the ${start}, held 3.6 s by taps of both keys, over cleanly by a lift or the key against it`, all.every(([, r]) => r.every((x) => x.fine && x.lo > 8 && x.hi < 45 && x.clean != null && x.clean < 1.3 && x.other > -5)), all.map(([v, r]) => `${v} km/h: ${Math.min(...r.map((x) => x.lo)).toFixed(0)} to ${Math.max(...r.map((x) => x.hi)).toFixed(0)} degrees, ${r[0].v.toFixed(0)} km/h left, straight after ${Math.max(...r.map((x) => x.clean ?? 9)).toFixed(1)} s`).join('; ')); }
  const thrown = (race) => { const c = createCar(spec); if (race) raceOn(c, S); c.vx = 31; c.vy = -11; c.r = 1.2; c.gear = 4; let t = 0, ok = 9, max = 0; while (t < 5) { if (race) raceStep(c, K({ throttle: 1 }), DT, FLAT); else step(c, K({ throttle: 1 }), DT, FLAT); t += DT; const b = Math.abs(Math.atan2(c.vy, c.vx)) * DEG; max = Math.max(max, b); if (b > 5) ok = 9; else ok = Math.min(ok, t); } return { ok, max }; }, t0 = thrown(false), t1 = thrown(true);
  check('thrown sideways with no key it comes back into line by itself', t1.ok < 1.5 && t1.max < 35, `after ${t1.ok.toFixed(2)} s (the real car ${t0.ok < 9 ? t0.ok.toFixed(1) + ' s' : 'never'}, ${t0.max.toFixed(0)} degrees round)`);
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
