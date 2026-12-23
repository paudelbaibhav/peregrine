// The replay's cameras and its sound (replaycam.js, sound/mixer.js): the crew's places, its shots, a crash filmed whole; and the car heard from the roadside.
//   node test/replayfilm.mjs
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
const say = console.log; console.log = () => {}; const { track, drive } = await import('./replay.mjs'); console.log = say;
import { loadWorld } from './world.mjs';
import { housePlan, houseSolid } from '../houses.js';
import { addCameraBlocker, clearShare } from '../camera.js';
import { createCrew, FILM } from '../replaycam.js';
import { SoundCore } from '../sound/mixer.js';
let bad = 0; const check = (n, what, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${what}: ${got}`); };
const lw = await loadWorld(track), kit = JSON.parse(fs.readFileSync(new URL('../houses/houses.json', import.meta.url))); addCameraBlocker(houseSolid(housePlan(track, kit), kit)); const heightAt = lw.world.heightAt;
const crew = createCrew({ track, heightAt }), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// quick, with a crash on purpose and a stop, then the whole of it filmed
const d = drive(110, (t) => (t > 7 && t < 9.5 ? { input: { steer: -1, throttle: 1 } } : t > 11 && t < 15 ? { input: { throttle: 0, brake: 0, steer: 0 } } : Math.abs(t - 15) < 0.002 ? { reset: true } : t > 60 && t < 63 ? { input: { steer: 1, throttle: 1 } } : Math.abs(t - 68) < 0.002 ? { reset: true } : null));
const A = d.tape.first(), Z = d.tape.n, t0 = performance.now(), film = crew.film(d.tape, A, Z); while (!film.work(1000)); const took = performance.now() - t0, F = film.shots, way = d.tape.way(A, Z), road = F.filter((s) => s.kind === 'road'), sec = (l) => l.reduce((a, s) => a + s.b - s.a, 0) / 240;
let gap = 0; F.forEach((s, i) => { if (i && s.a !== F[i - 1].b) gap++; if (s.b <= s.a) gap++; }); check(577, 'the shots follow each other without a hole, from the first moment to the last', !gap && F[0].a === A && F.at(-1).b === Z, `${F.length} shots, ${(sec(F) / F.length).toFixed(1)} s each`);
check(578, 'most of the film is from the roadside', sec(road) > 0.6 * sec(F), `${Math.round(100 * sec(road) / sec(F))}% of ${sec(F).toFixed(0)} s`);
let min = Infinity, seen = 0, looks = 0; for (const s of road) for (const w of way) if (w.n >= s.a && w.n <= s.b) { min = Math.min(min, dist(w, s)); looks++; if (clearShare(track, heightAt, s, { x: w.x, y: w.y, z: w.z + 0.75 }, s.i) > 0.93) seen++; }
check(579, 'no camera stands in the way of the car, and each sees it', min >= FILM.clear - 0.3 && seen > 0.93 * looks, `never nearer than ${min.toFixed(1)} m; seen in ${(100 * seen / looks).toFixed(0)}% of ${looks} looks`);
const C = d.tape.events('crash'), whole = C.filter((c) => { const s = film.at(c.n); return s.a <= c.n - 120 && s.b >= Math.min(c.n + 240, Z); }); check(580, 'a crash is not cut in two: the same camera before the hit and after it', C.length > 0 && whole.length === C.length, `${whole.length} of ${C.length}, ${C.filter((c) => film.at(c.n).kind === 'road').length} from the roadside`);
// the same film whatever moment is asked for first
const again = crew.film(d.tape, A, Z); again.at(Z - 500, true); again.at(A, true); while (!again.work(1000)); check(581, 'the same drive gives the same film, wherever you jump first, and a moment is planned quickly', JSON.stringify(again.shots) === JSON.stringify(F), `${took.toFixed(0)} ms for ${((Z - A) / 240).toFixed(0)} s, in pieces of ${FILM.piece} s`);
{ const s = road[0]; let e = 0, W = way.filter((w) => w.n >= s.a && w.n <= s.b); crew.forget(); for (let i = 1; i < W.length; i++) for (let k = 0; k < 6; k++) { const f = k / 6, p = { x: W[i - 1].x + (W[i].x - W[i - 1].x) * f, y: W[i - 1].y + (W[i].y - W[i - 1].y) * f, z: W[i - 1].z + (W[i].z - W[i - 1].z) * f }, v = crew.look(s, p, 1 / 60, 16 / 9), a = Math.atan2(v.target.y - s.y, v.target.x - s.x) - Math.atan2(p.y - s.y, p.x - s.x), t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (v.fov * Math.PI / 360 * 16 / 9); e = Math.max(e, t); }
  check(582, 'the hand that turns the camera keeps the car in the picture', e < 0.75, `at most ${(e * 100).toFixed(0)}% of the way to the edge`); }

// ---------- the sound: a car going past at 40 m/s, 6 m away
const SR = 48000, state = { rpm: 4200, load: 0.8, inside: 0, volume: 1, on: 1 }, core = () => { const c = new SoundCore(SR, { idle: 800, redline: 6700, seed: 5 }); c.event({ type: 'running' }); return c; };
const render = (seconds, each) => { const c = core(), out = []; for (let k = 0; k < seconds * 60; k++) { c.set({ ...state, ...each(k / 60) }); const L = new Float32Array(800), R = new Float32Array(800); c.render(L, R); out.push([L, R]); } return out; };
const join = (o, c, a, b) => { const x = []; for (let k = Math.round(a * 60); k < b * 60; k++) x.push(...o[k][c]); return x; }, rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const plain = render(3, () => ({})), never = render(3, () => ({ away: null })), same = plain.every(([L, R], k) => L.every((v, i) => v === never[k][0][i]) && R.every((v, i) => v === never[k][1][i]));
check(583, 'while driving the sound is what it was, to the last bit', same, `${3 * SR} samples`);
const by = render(6, (t) => { const x = (t - 3) * 40, dd = Math.hypot(x, 6); return { away: { d: dd, soft: 1, pan: x / dd } }; }), far = rms([...join(by, 0, 1, 1.5)]), near = rms([...join(by, 0, 2.95, 3.15), ...join(by, 1, 2.95, 3.15)]);
// the pitch: the lag at which the sound looks most like itself, near one firing
const pitch = (x) => { let best = 0, lag = 0; const want = SR / (4200 / 60 * 2); for (let l = Math.round(want * 0.75); l < want * 1.3; l++) { let s = 0, e = 1e-9; for (let i = 0; i < 12000; i++) { s += x[i] * x[i + l]; e += x[i + l] ** 2; } if (s / Math.sqrt(e) > best) { best = s / Math.sqrt(e); lag = l; } } return SR / lag; };
const up = pitch(join(by, 0, 1.6, 2.2)), down = pitch(join(by, 1, 4, 4.6)), L0 = rms(join(by, 0, 2, 2.6)), R0 = rms(join(by, 1, 2, 2.6)); check(584, 'from the roadside the car is loud as it passes and higher coming than going', near > 2.5 * far && up / down > 1.15 && up / down < 1.4 && L0 > R0, `${(20 * Math.log10(near / far)).toFixed(0)} dB louder, ${up.toFixed(0)} Hz coming, ${down.toFixed(0)} going`);
const cut = render(2, (t) => ({ away: { d: t < 1 ? 80 : 9, soft: 1, pan: 0 } })); let jump = 0, was = 0; for (const [L] of cut) for (const v of L) { jump = Math.max(jump, Math.abs(v - was)); was = v; } let big = 0; was = 0; for (const [L] of plain) for (const v of L) { big = Math.max(big, Math.abs(v - was)); was = v; }
check(585, 'another camera, another distance: no click', jump < big * 1.3, `largest step ${jump.toFixed(2)}, driving ${big.toFixed(2)}`);
process.exitCode = bad ? 1 : 0;
