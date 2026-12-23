// The sound, measured (nobody can listen inside a test): the engine against its own firing, the tyres and the ground
// against the physics, hits, the cabin, the places, the volume. Runs the very code the browser runs (sound/mixer.js).
import { pathToFileURL } from 'url';
import { execFileSync } from 'child_process';
import { SABRE_WRS } from '../cars/sabre_wrs.js';
import { makeTrack } from '../track.js';
import { Engine } from '../sound/engine.js';
import { SoundCore, DEFAULT_STATE } from '../sound/mixer.js';
import { voiceOf } from '../sound/sound.js';
import { makeHearing, makePlaces, hear, hearStep } from '../sound/signals.js';
import { SCENES, at, drive, keep } from '../tools/sound/scenes.mjs';
import { Life } from '../sound/life.js';
import { recorder, SR } from '../tools/sound/render_drive.mjs';
import { spectrum, order, band, dB, rms, peak, centroid } from '../tools/sound/measure.mjs';

const other = process.env.CAR ? Object.values(await import(pathToFileURL(process.env.CAR).href)).find((v) => v && v.torqueCurve) : SABRE_WRS;
let bad = 0;
const check = (n, what, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${what}: ${got}`); };
const f1 = (x) => x.toFixed(1), track = makeTrack();
const lev = (x) => dB(rms(x) ** 2);

// one engine held at a speed
function hold(spec, rpm, load, part = 'exhaust', s = 1.6) {
  const e = new Engine(SR, spec); e.state = 2; e.rpm = rpm; const x = new Float32Array(SR * s), skip = SR * 1.2;
  for (let i = 0; i < x.length + skip; i++) { if (i % 32 === 0) e.block(32, { rpm, load }); e.sample(); if (i >= skip) x[i - skip] = e[part]; }
  return x;
}
// the whole mix, held
function mix(state, s = 1.4, spec = voiceOf(SABRE_WRS)) {
  const c = new SoundCore(SR, spec); c.event({ type: 'running' }); c.set(structuredClone(DEFAULT_STATE)); c.set(state);
  const w = new Float32Array(SR), L = new Float32Array(SR * s), R = new Float32Array(SR * s); c.render(w, w.slice()); c.render(L, R); return { c, L, R };
}
const V = voiceOf(SABRE_WRS);

{ // the firing: a flat-four's note is the crank's speed times two, and it moves with the revs
  const got = [2000, 3500, 5000].map((rpm) => {
    const p = spectrum(hold(V, rpm, 1)), at2 = Math.max(order(p, SR, rpm, 2), order(p, SR, rpm, 4)), half = Math.max(order(p, SR, rpm, 0.5), order(p, SR, rpm, 1.5), order(p, SR, rpm, 2.5));
    return { rpm, main: dB(at2), half: dB(half), odd: dB(order(p, SR, rpm, 3)) };
  });
  check(377, 'the engine sings at its firing speed (2 bangs a turn), half orders 12 to 45 dB under it', got.every((g) => g.main - g.half > 12 && g.main - g.half < 45 && g.main > g.odd + 8), got.map((g) => `${g.rpm} rpm ${f1(g.main)} dB, half ${f1(g.half)}`).join('; '));
  const uel = structuredClone(V); uel.cylinders.forEach((c, i) => { c.pipe = V.rumble[i]; });
  const h = (v) => { const p = spectrum(hold(v, 4500, 1)); return dB(order(p, SR, 4500, 0.5) + order(p, SR, 4500, 1.5) + order(p, SR, 4500, 2.5)); };
  check(378, 'unequal headers give the off-beat boxer rumble (half orders at least 6 dB up)', h(uel) - h(V) > 6, `${f1(h(V))} -> ${f1(h(uel))} dB`);
}
{ // the throttle
  const on = lev(hold(V, 4000, 1)), off = lev(hold(V, 4000, 0)), inOn = lev(hold(V, 4000, 1, 'intake')), inOff = lev(hold(V, 4000, 0, 'intake'));
  check(379, 'opening the throttle at the same revs: exhaust and intake at least 9 dB louder', on - off > 9 && inOn - inOff > 9, `exhaust ${f1(on - off)} dB, intake ${f1(inOn - inOff)} dB`);
  const e = new Engine(SR, V); e.state = 2; e.rpm = 3500; let t90 = 0, t = 0; const step = (load, s, f) => { for (let i = 0; i < s * SR / 32; i++) { e.block(32, { rpm: 3500, load }); let m = 0; for (let k = 0; k < 32; k++) { e.sample(); m += e.turbo ** 2; } t += 32 / SR; f(m / 32); } };
  let full = 0, vent = 0; step(0, 1, () => {}); t = 0; step(1, 3, (m) => { if (!t90 && e.boost > 0.7) t90 = t; full = m; }); step(0, 0.15, (m) => { vent = Math.max(vent, m); });
  check(380, 'the turbo takes its time (0.3 to 1.8 s to most of its boost) and breathes out on the lift', t90 > 0.3 && t90 < 1.8 && dB(vent) > dB(full) + 6, `${t90.toFixed(2)} s; lift ${f1(dB(vent) - dB(full))} dB over the whistle`);
  const x = hold(V, SABRE_WRS.redline, 1, 'exhaust', 2), env = []; for (let i = 0; i + 960 < x.length; i += 960) env.push(lev(x.subarray(i, i + 960)));
  let flips = 0; const mid = (Math.max(...env) + Math.min(...env)) / 2; for (let i = 1; i < env.length; i++) if ((env[i] > mid) !== (env[i - 1] > mid)) flips++;
  check(381, 'at the redline the limiter stutters', Math.max(...env) - Math.min(...env) > 5 && flips / 2 / 2 > 4, `${f1(Math.max(...env) - Math.min(...env))} dB swing, ${(flips / 4).toFixed(0)} times a second`);
}
{ // the grounds: each its own sound, louder with speed
  const g = (surface, v, more = {}) => { const c = new SoundCore(SR, V); c.set({ ground: { v, surface, ...more } }); const x = new Float32Array(SR * 1.4); for (let i = -SR / 2; i < x.length; i++) { if ((i & 31) === 0) c.ground.block(32, c.s.ground); c.ground.sample(); if (i >= 0) x[i] = c.ground.tyres + c.ground.low + c.ground.skid; } return x; };
  const lv = [0, 1, 2, 3, 4].map((s) => lev(g(s, 16.7))), hi = (x) => { const p = spectrum(x); return dB(band(p, SR, 2000, 9000)) - dB(band(p, SR, 60, 2000)); };
  const slow = lev(g(0, 13.9)), fast = lev(g(0, 27.8));
  check(382, 'asphalt: 7 to 14 dB louder for double the speed (tyre noise: 30 to 40 dB a decade)', fast - slow > 7 && fast - slow < 14, `${f1(fast - slow)} dB`);
  check(383, 'gravel is the loudest ground and the brightest', lv[3] === Math.max(...lv) && hi(g(3, 16.7)) > Math.max(hi(g(1, 16.7)), hi(g(2, 16.7))) + 2, `asphalt, brick, slabs, gravel, verge at 60 km/h: ${lv.map(f1).join(', ')} dB`);
  // slab joints: knocks at speed / 0.8 m
  const s = g(2, 8), e = new Float32Array(s.length / 48 | 0); let y = 0; for (let i = 0; i < e.length; i++) { let m = 0; for (let k = 0; k < 48; k++) m += Math.abs(s[i * 48 + k]); y += 0.35 * (m - y); e[i] = y; }
  const mean = e.reduce((a, b) => a + b) / e.length, ac = (d) => { let a = 0; for (let i = 0; i + d < e.length; i++) a += (e[i] - mean) * (e[i + d] - mean); return a / (e.length - d); };
  let best = 0, bd = 0; for (let d = 60; d < 160; d++) if (ac(d) > best) { best = ac(d); bd = d; }
  check(384, 'stone slabs knock once every 0.8 m', Math.abs(bd - 100) <= 5, `${bd} ms apart at 8 m/s (0.8 m = 100 ms)`);
  const sq = g(0, 18, { slide: [0.2, 1], slideV: 6 }), sp = spectrum(sq); let k0 = 0; for (let k = 100; k < sp.length; k++) if (sp[k] > sp[k0]) k0 = k; const fq = k0 * SR / 16384;
  const gs = g(3, 18, { slide: [0.2, 1], slideV: 6 }), tone = (x) => { const p = spectrum(x), b = band(p, SR, 500, 3000); let m = 0; for (let k = 171; k < 1024; k++) m = Math.max(m, p[k]); return dB(m) - dB(b); };
  check(385, 'sliding squeals on asphalt (600 to 2,600 Hz) and only digs on gravel', fq > 600 && fq < 2600 && tone(sq) > tone(gs) + 4, `squeal at ${fq.toFixed(0)} Hz; how much is a tone: asphalt ${f1(tone(sq))}, gravel ${f1(tone(gs))} dB`);
}
{ // the cabin
  const st = { rpm: 3500, load: 0.8, ground: { v: 25, surface: 0 }, world: { place: 'forest', trees: 1, fall: 0.4 } }, o = mix({ ...st, inside: 0 }).L, i = mix({ ...st, inside: 1 }).L;
  const hi = (x) => dB(band(spectrum(x), SR, 2000, 10000));
  check(386, 'inside the car the highs are at least 6 dB down, and it is not louder than outside', hi(o) - hi(i) > 6 && lev(i) < lev(o), `highs ${f1(hi(o) - hi(i))} dB down; whole ${f1(lev(o))} -> ${f1(lev(i))} dB`);
}
{ // drives on the real track: clean sound, hits heard once, revs that drop on a shift, nothing written back
  const wild = []; let nan = 0, top = 0, dc = 0;
  for (const s of ['drift', 'wall', 'rail', 'ford']) { const ev = [], r = recorder({ track, log: (p) => ev.push(...p.events) }); SCENES[s](r, track); const [L, R] = r.done(); for (const x of L) if (!Number.isFinite(x)) nan++; top = Math.max(top, peak(L), peak(R)); dc = Math.max(dc, Math.abs(L.reduce((a, b) => a + b, 0) / L.length)); wild.push({ s, ev, r }); }
  check(387, 'drift, wall, rail and ford: no broken sample, never over full scale, no offset', nan === 0 && top <= 0.985 && dc < 0.01, `peak ${top.toFixed(3)}, offset ${dc.toFixed(4)}`);
  const hits = (s) => wild.find((w) => w.s === s).ev.filter((e) => e.type === 'hit');
  check(388, 'a crash is heard as what it hit, a few knocks and not hundreds', hits('wall').length >= 1 && hits('wall').length <= 8 && hits('wall')[0].kind === 'wall' && hits('rail').some((e) => e.kind === 'rail') && hits('rail').length <= 8, `wall ${hits('wall').map((e) => e.kind + ' ' + e.power.toFixed(2)).join(', ')}; rail ${hits('rail').map((e) => e.kind + ' ' + e.power.toFixed(2)).join(', ')}`);
  check(389, 'driving into the river splashes once', wild.find((w) => w.s === 'ford').ev.filter((e) => e.type === 'splash').length === 1, `${wild.find((w) => w.s === 'ford').ev.filter((e) => e.type === 'splash').length} splash`);
  const soft = mix({ events: [{ type: 'hit', kind: 'wall', power: 0.15, pan: 0 }] }, 0.1), quiet = (p) => { const c = new SoundCore(SR, V); c.event({ type: 'hit', kind: 'wall', power: p }); const x = new Float32Array(SR / 5); c.render(x, x.slice()); return lev(x); }; void soft;
  check(390, 'a harder crash is louder', quiet(0.9) > quiet(0.4) + 1.5 && quiet(0.4) > quiet(0.1) + 4, `${[0.1, 0.4, 0.9].map((p) => f1(quiet(p))).join(', ')} dB`);
  // W held through an upshift: the revs go down to the next gear and the engine lifts
  const d = at(track, 1660), ears = makeHearing(SABRE_WRS), places = makePlaces(track); let before = 0, low = 9e9, liftSeen = false, changed = false, k = 0;
  drive({ step(car, st, input) { hearStep(ears, car, st, 1 / 240); if (++k % 4) return; const was = JSON.stringify(car, (key, v) => (key === 'spec' ? undefined : v)); const p = hear(ears, car, st, input, { track, places, cam: { x: car.x, y: car.y, z: 0, yaw: car.yaw }, wind: 2 }, 1 / 60);
    if (JSON.stringify(car, (key, v) => (key === 'spec' ? undefined : v)) !== was) changed = true;
    if (car.gear === 1) before = p.rpm; else if (car.gear === 2 && car.shiftTimer > 0) { low = Math.min(low, p.rpm); if (p.load === 0) liftSeen = true; } } }, d, 5, (t, x) => ({ throttle: 1, steer: keep(x) }));
  check(391, 'an upshift with W held: the engine lifts and its revs fall to the next gear', liftSeen && low < before * 0.72, `${before.toFixed(0)} -> ${low.toFixed(0)} rpm`);
  check(392, 'the sound only listens: the car is the same after it', !changed, changed ? 'changed' : 'unchanged');
}
{ // the world
  const calls = (place) => { const c = new SoundCore(SR, V); c.set({ world: { ...DEFAULT_STATE.world, place } }); for (let i = 0; i < 900 * SR / 32; i++) c.turns.block(32 / SR, 0), c.nature.block(32, c.s.world), c.nature.voices.forEach((v) => { v.on = false; }); return c.nature.count; };
  const city = calls('city'), forest = calls('forest'), top = calls('mountain'), n = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  check(393, 'birds belong to their place, and the summit is quiet', city.sparrow > 1 && !city.barbet && forest.barbet > 1 && !forest.coo && n(top) < n(city) && n(city) < 90, `standing 15 minutes: city ${n(city)}, forest ${n(forest)}, summit ${n(top)}`);
  const world = (w) => lev((() => { const c = new SoundCore(SR, V); c.engine.stop(); c.set({ world: { ...DEFAULT_STATE.world, ...w } }); const x = new Float32Array(SR * 3); c.render(x, x.slice()); return x.subarray(SR); })());
  const near = world({ place: 'river', fall: 1, stream: 0.6 }), still = world({ place: 'mountain', high: 1, wind: 1 });
  check(394, 'the waterfall roars, the summit almost whispers', near - still > 15, `${f1(near)} against ${f1(still)} dB`);
  // no loop: 12 s of wood and stream, no stretch of it comes back
  const c = new SoundCore(SR, V); c.engine.stop(); c.set({ world: { ...DEFAULT_STATE.world, place: 'forest', trees: 1, stream: 0.4, insects: 0 } }); const x = new Float32Array(SR * 12); c.render(x, x.slice());
  const y = new Float32Array(x.length / 24 | 0); for (let i = 0; i < y.length; i++) for (let k = 0; k < 24; k++) y[i] += x[i * 24 + k];
  const a = y.subarray(2000, 6000), pa = rms(a); let worst = 0; for (let d = 1000; d + 6000 < y.length; d += 1) { let s = 0; for (let i = 0; i < 4000; i += 1) s += a[i] * y[2000 + d + i]; worst = Math.max(worst, Math.abs(s / 4000 / pa / (rms(y, 2000 + d, 6000 + d) + 1e-9))); }
  check(395, 'nothing repeats: no two seconds of the wood are the same', worst < 0.35, `most alike ${(worst * 100).toFixed(0)}%`);
}
{ // a real recording put in a slot: heard only in its place, and never in a loop you could learn
  const rate = 22050, tone = new Float32Array(rate * 6).map((_, i) => 0.5 * Math.sin(i * 2 * Math.PI * 3000 / rate)), hear3k = (place) => { const c = new SoundCore(SR, V); c.engine.stop(); c.event({ type: 'tape', slot: 'forest', rate, gain: 1, data: [tone, tone] }); c.set({ world: { ...DEFAULT_STATE.world, place } }); const x = new Float32Array(SR * 8); c.render(x, x.slice()); return { p: dB(band(spectrum(x.subarray(SR * 4)), SR, 2950, 3050)), t: c.tapes[0], x }; };
  const a = hear3k('forest'), b = hear3k('city'); let gap = 0; for (let i = SR * 4; i + 4800 < a.x.length; i += 4800) gap = Math.min(gap, lev(a.x.subarray(i, i + 4800)) - a.p);
  check(400, 'a recording plays only in its place, with no hole where it starts again', a.p - b.p > 20 && gap > -12, `${f1(a.p)} dB in the wood, ${f1(b.p)} in the city; deepest dip ${f1(gap)} dB`);
}
{ // the volume, another car, the cost
  const off = mix({ on: 0, rpm: 4000, load: 1 }).L, half = mix({ volume: 0.25, rpm: 3000, load: 0.3 }).L, whole = mix({ volume: 1, rpm: 3000, load: 0.3 }).L;
  check(396, 'U is silence, and the volume turns it down', peak(off.subarray(SR / 2)) < 1e-3 && Math.abs(lev(whole) - lev(half) - 12) < 1.5, `off ${peak(off.subarray(SR / 2)).toExponential(1)}; a quarter: ${f1(lev(half) - lev(whole))} dB`);
  const v = voiceOf(other), p = spectrum(hold(v, 3000, 1)); check(397, `any car has a voice (${other.name})`, v.redline === other.redline && dB(order(p, SR, 3000, (other.sound ? other.sound.cylinders.length : 4) / 2)) > -40, `limiter at ${v.redline} rpm, ${f1(lev(hold(v, 3000, 1)))} dB at 3,000`);
  const ms = +execFileSync(process.execPath, [new URL('../tools/sound/cost.mjs', import.meta.url).pathname]).toString();      // (in a program of its own, as the browser's audio thread is)
  check(398, 'everything at once costs the audio thread under a third of one core', ms < 330, `${ms} ms a second`);
}
{ // everything the map has (sound/around.js, life.js): the real land, houses, farms, river and living world
  const { realWorld, visit } = await import('../tools/sound/world.mjs'), { makeAround, lookAround } = await import('../sound/around.js'), { panTo } = await import('../sound/signals.js');
  const W = await realWorld(), T = W.track, P = T.points, way = (await import('../waterway.js')).makeWaterway(T), A = makeAround(T, way, W.land), pl = makePlaces(T, way), none = { throttle: 0, brake: 0 };
  const stand = (x, y, i = 0, h = makeHearing(SABRE_WRS), env = {}, v = 0) => { const w = { place: 'city', high: 0, trees: 0, flag: 0, pans: {} }, ev = [], L = lookAround(A, h, { x, y, yaw: 0, vx: v, vy: 0 }, i, none, { cam: { x, y, z: P[i].h + 2, yaw: 0 }, wind: 2, ...env }, 1 / 60, ev, w, panTo); return { L, w, ev, h }; };
  const spots = { cloth: A.stalls, crowd: A.stalls, stove: A.stove, cups: A.tea, clay: A.clay, farm: A.farm, goats: A.goats, mill: A.mill, shrine: A.shrine, rapid: A.rapids }, dumb = [], far = [];
  for (const k in spots) { const s = spots[k].find((o) => (o.g ?? 1) > 0.6); if (!s) { dumb.push(k + ' (none on the map)'); continue; } if (!(stand(s.x, s.y).L[k] > 0.35)) dumb.push(k); if (stand(s.x + 6000, s.y, 1700).L[k]) far.push(k); }
  check(406, 'every stall, shop, farm, goat shed, mill, shrine and rapid is heard beside it and not from far off', !dumb.length && !far.length, dumb.length + far.length ? `silent: ${dumb}; too far: ${far}` : `${Object.values(spots).reduce((a, b) => a + b.length, 0)} spots of ${Object.keys(spots).length} kinds`);
  // all the way round, 2 m at a time: nothing may start or stop at once
  const ears = makeHearing(SABRE_WRS), was = {}, kinds = new Set(); let jump = 0, where = '';
  for (let i = 0; i < P.length; i += 2) {
    const q = P[i], car = { x: q.x, y: q.y, yaw: q.heading, vx: 8, vy: 0, gear: 2, rpm: 2000, ax: 0, ay: 0 }, st = { loc: { i, tx: Math.cos(q.heading), ty: Math.sin(q.heading), d: 0 }, d: 0, section: q.section, surface: 'asphalt', ground: { grip: 1 } };
    const p = hear(ears, car, st, none, { track: T, places: pl, around: A, cam: { x: q.x, y: q.y, z: q.h + 2, yaw: q.heading }, inside: 0, wind: 2 }, 0.25);
    for (const [k, v] of [...Object.entries(p.world), ...Object.entries(p.life)]) { if (typeof v !== 'number' || /wind|speed|gust|templePan|planeRate/.test(k)) continue; if (v > 0.1) kinds.add(k); if (i && Math.abs(v - (was[k] || 0)) > jump) { jump = Math.abs(v - (was[k] || 0)); where = `${k} at ${i} m`; } was[k] = v; }
  }
  check(407, 'round the whole lap no place starts or stops at once', jump < 0.2 && kinds.size >= 17, `biggest step in 2 m: ${jump.toFixed(2)} (${where}); ${kinds.size} kinds of place heard`);
  const m = visit(W, { s0: 640, kmh: 34, seconds: 9, seed: 2 }), j = visit(W, { s0: 1000, kmh: 60, seconds: 4 }), c = m.rec.core.life.count, by = j.rec.core.life.count.pass || 0;
  check(408, 'market fruit is heard landing, a few pieces; leaves only under the trees, one soft brush; trunks as they go by', c.fruit > 2 && c.fruit < 14 && !c.leaves && by > 1 && (j.rec.core.life.count.leaves || 0) === 1 && m.S.counts.kicked > 20 && m.S.fruit.dropped > 20, `${m.S.fruit.dropped} pieces fell, ${c.fruit} knocks, ${by} rushes of air past the jungle's trunks, ${m.S.counts.kicked} leaves stirred`);
  // the plane: nothing until its sound has come the way, higher as it comes, lower as it goes
  { const h = makeHearing(SABRE_WRS), still = { x: 0, y: 9000, yaw: 0, vx: 0, vy: 0 }; let first = 0, hi = 0, lo = 2;
    for (let k = 0; k < 40 * 30; k++) { const w = { pans: {}, trees: 0, flag: 0 }; lookAround(A, h, still, 0, none, { cam: { x: 0, y: 9000, z: 1300, yaw: 0 }, wind: 0, planes: [{ x: -1200 + 2 * k, y: 9500, z: 1480 }] }, 1 / 30, [], w, panTo); if (!w.plane) continue; first ||= k / 30; hi = Math.max(hi, w.planeRate); lo = Math.min(lo, w.planeRate); }
    check(409, "the plane's sound arrives late and its pitch falls as it goes by", first > 3 && first < 4.6 && hi > 1.1 && lo < 0.92, `first heard after ${first.toFixed(1)} s from 1.3 km; pitch ${hi.toFixed(2)} down to ${lo.toFixed(2)}`); }
  // each of them alone: there, clean, and not shouting
  const odd = []; for (const k of ['crowd', 'cloth', 'stove', 'cups', 'clay', 'home', 'farm', 'goats', 'mill', 'shrine', 'rapid', 'wash', 'jungle', 'devil', 'stones', 'wood']) { const l = new Life(SR), x = new Float32Array(SR * 24); for (let i = 0; i < x.length; i++) { if (i % 32 === 0) l.block(32, { [k]: 1, wind: 3, pans: {} }); l.sample(); x[i] = l.left + l.right; } const v = lev(x); if (!(v > -62 && v < -12) || peak(x) > 1.6) odd.push(`${k} ${f1(v)} dB peak ${peak(x).toFixed(2)}`); }
  check(410, 'each of these sounds is there by itself, and none shouts', !odd.length, odd.join(', ') || '16 of 16');
}
{ // the horn and the other controls
  const press = (more, s = 0.5) => { const c = new SoundCore(SR, V); c.quiet = { engine: 0, road: 0 }; const set = { world: { wind: 0 }, echo: { left: 0, right: 0, room: 0 }, ...more }; c.set(set); const w = new Float32Array(SR * 0.3); c.render(w, w.slice()); const b = lev(w.subarray(SR * 0.1)); c.set({ controls: { horn: 1 } }); const x = new Float32Array(SR * s); c.render(x, x.slice()); c.set({ controls: { horn: 0 } }); const e = new Float32Array(SR * 0.4); c.render(e, e.slice()); return { b, x, tail: lev(e.subarray(SR * 0.08, SR * 0.2)) }; };
  const out = press({}), seat = press({ inside: 1 }), street = press({ echo: { left: 1, right: 1, wallL: 5, wallR: 6, room: 0.22 } }), sp = spectrum(out.x.subarray(SR * 0.1)), near = (f) => dB(band(sp, SR, f * 0.985, f * 1.015)), gap = dB(band(sp, SR, 450, 475));
  check(411, 'the horn: two notes, loud, softer from the seat, and the street answers', near(415) > gap + 15 && near(511) > gap + 15 && lev(out.x) - out.b > 25 && lev(out.x) - lev(seat.x) > 4 && street.tail - out.tail > 8, `${f1(lev(out.x))} dB, seat ${f1(lev(seat.x))}; just after: open ${f1(out.tail)}, street ${f1(street.tail)}`);
  // the cabin's names (carlive.js): each switch once, and nothing while they rest
  const { readControls } = await import('../sound/controls.js'), rest = { horn: false, blink: false, signal: 0, hazard: false, lights: 0, beam: 0, wiper: 0, wipe: 0, washer: 0, window: 0, dome: 0, fog: 0 }, says = (k, v) => { const m = {}, ev = []; readControls(m, rest, {}, 1 / 60, ev); readControls(m, rest, {}, 1 / 60, ev); const quiet = ev.length; const o = readControls(m, { ...rest, [k]: v }, {}, 1 / 60, ev); return quiet ? 'noise at rest' : ev.map((e) => e.what).join('+') || (o.horn ? 'horn' : o.window ? 'motor' : o.wipe ? 'sweep' : 'nothing'); };
  const hope = { horn: 'horn', blink: 'tick', signal: 'stalk', hazard: 'button', lights: 'stalk', beam: 'stalk', wiper: 'stalk', wipe: 'sweep', washer: 'stalk', window: 'motor', dome: 'button', fog: 'button' }, off = Object.keys(hope).filter((k) => says(k, k === 'wipe' ? 0.02 : 1) !== hope[k]);
  check(413, "every control in the cabin has its sound, and none at rest", !off.length, off.map((k) => `${k}: ${says(k, 1)}`).join(', ') || Object.keys(hope).join(', '));
  // the real cabin, every switch pressed as the keys do it: heard from the seat, still again afterwards; two ticks and two tocks in 1.4 s of signal
  const { bench, NAMES } = await import('../tools/sound/cabin.mjs'), dead = [], heard = {};
  for (const k of NAMES) { const b = bench(); b.run(0.3); const q = peak(b.L); if (b.said.length) dead.push(`${k}: noise at rest`); b.L.length = 0; b.press(k); b.run(1.4); heard[k] = peak(b.L); if (!(heard[k] > 0.03 && heard[k] > q * 4)) dead.push(`${k} ${heard[k].toFixed(3)}`); if (k === 'left') { const n = (w) => b.said.filter((x) => x === w).length; if (n('tick') !== 3 && n('tick') !== 2 || Math.abs(n('tick') - n('tock')) > 1) dead.push(`signal: ${b.said}`); } }
  check(488, "every key of the car's own switches is heard in the seat (carlive.js SWITCHES)", !dead.length, dead.join(', ') || NAMES.map((k) => `${k} ${heard[k].toFixed(2)}`).join(', '));
  const click = (what, inside) => { const c = new SoundCore(SR, V); c.quiet = { engine: 0, road: 0 }; c.set({ inside, world: { wind: 0 } }); const w = new Float32Array(SR / 2); c.render(w, w.slice()); c.set({ events: [{ type: 'cabin', what }] }); const x = new Float32Array(SR * 0.3); c.render(x, x.slice()); return peak(x); };
  const kinds = ['tick', 'tock', 'stalk', 'button', 'handUp', 'handDown', 'thunk'], bad2 = kinds.filter((k) => !(click(k, 1) > 0.03 && click(k, 0) < 0.02));
  check(412, 'switches, stalks, relay and handbrake are heard in the seat, not from behind the car', !bad2.length, bad2.join(', ') || kinds.map((k) => click(k, 1).toFixed(2)).join(', '));
}
{ // the browser's audio thread is a bare place: no structuredClone, no performance, no console (a real browser refused the first version)
  const keep = [globalThis.structuredClone, globalThis.performance]; let why = ''; delete globalThis.structuredClone; Object.defineProperty(globalThis, 'performance', { configurable: true, value: undefined });
  let made = null; globalThis.sampleRate = 44100; globalThis.AudioWorkletProcessor = class { constructor() { this.port = {}; } }; globalThis.registerProcessor = (n, C) => { made = C; };
  try {
    await import('../sound/worklet.js'); const w = new made({ processorOptions: { spec: V } }), out = [new Float32Array(128), new Float32Array(128)]; let top = 0;
    w.port.onmessage({ data: { rpm: 3000, load: 1, events: [{ type: 'running' }, { type: 'hit', kind: 'wall', power: 0.8, pan: 0 }, { type: 'bird', who: 'kite', far: 40, pan: 0 }, { type: 'flap', near: 1, pan: 0 }, { type: 'shift' }, { type: 'fruit', v: 3, pan: 0, far: 4 }, { type: 'leaves', n: 3, pan: 0 }, { type: 'pass', g: 1, pan: 1, w: 0.05 }, { type: 'cabin', what: 'tick' }, { type: 'splash', power: 1 }] } });
    for (let i = 0; i < 400; i++) { w.process([], [out]); top = Math.max(top, peak(out[0])); } if (!(top > 0.05)) why = 'silent';
  } catch (e) { why = e.message; }
  globalThis.structuredClone = keep[0]; Object.defineProperty(globalThis, 'performance', { configurable: true, value: keep[1] });
  check(399, "it runs in the browser's bare audio thread, at 44.1 kHz too", !why, why || 'plays');
}
process.exit(bad ? 1 : 0);
