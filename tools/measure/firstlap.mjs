// The first lap, driven in order from the start line, on a graphics card that draws nothing: what is built or sent to the card while the player already drives.
// That is what freezes a picture: a shader built mid drive (30 ms to seconds on Windows), megabytes of pictures in one frame, a frame of long thinking. Every
// other test jumps to its places or looks at one frame, so none of them sees it. Also: errors, and memory that grows from the first lap to the second.
//   node --expose-gc tools/measure/firstlap.mjs [low|medium|high|ultra] [options as in the address, such as cam=cockpit]        about 3 minutes
import { setup } from './env.mjs';
const Q = process.argv[2] || 'high', extra = process.argv[3] || '', G = globalThis; let vt = 1000, fails = 0; const real = performance.now.bind(performance), t0 = real();
const check = (name, ok, detail = '') => { if (!ok) fails++; out(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); }, out = console.log.bind(console); console.log = () => {};
const errors = []; process.on('unhandledRejection', (e) => errors.push(e)); process.on('uncaughtException', (e) => errors.push(e)); let overs = 0; const cw = console.warn; console.warn = (...a) => { if (/Trying to use \d+ texture units/.test(a.join(' '))) overs++; else cw(...a); }; const ce = console.error; console.error = (...a) => { errors.push(a.join(' ')); ce(...a); };
setup({ query: `?adapt=off&q=${Q}${extra ? '&' + extra : ''}`, w: 1424, h: 695 });
const on = { capture: {}, bubble: {} }, kept = { 'peregrine.settings': JSON.stringify({ easy: false }) }      /* (the real physics) */; let pads = [], reloads = 0;
G.addEventListener = (t, f, o) => ((o === true || (o && o.capture) ? on.capture : on.bubble)[t] ||= []).push(f); G.KeyboardEvent = class { constructor(type, o) { Object.assign(this, { type }, o); } };
G.dispatchEvent = (e) => { let stop = false; e.preventDefault ||= () => {}; e.stopImmediatePropagation = () => { stop = true; }; e.stopPropagation ||= () => {}; for (const f of [...(on.capture[e.type] || []), ...(on.bubble[e.type] || [])]) { f(e); if (stop) break; } return true; };
Object.defineProperty(G, 'localStorage', { configurable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } } });
Object.defineProperty(G, 'navigator', { configurable: true, value: { getGamepads: () => pads, userAgent: 'node', hardwareConcurrency: 4 } }); G.location.reload = () => { reloads++; };
performance.now = () => vt; const st = G.setTimeout, later = []; await import('../../main.js'); const g = G.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => st(r, 50)); for (let i = 0; i < 20; i++) await new Promise((r) => st(r, 10));
const run = (n = 1) => { for (let k = 0; k < n; k++) { vt += 1000 / 60; __tick(vt); } }, down = (code, repeat = false) => dispatchEvent(new KeyboardEvent('keydown', { code, repeat })), up = (code) => dispatchEvent(new KeyboardEvent('keyup', { code })), tap = (c) => { down(c); up(c); run(2); };
const el = (id) => document.getElementById(id), kmh = () => Math.hypot(g.car.vx, g.car.vy) * 3.6, fine = () => [g.car.x, g.car.y, g.car.z, g.car.yaw, g.car.vx, g.car.rpm, g.camera.position.x, g.camera.position.y, g.camera.position.z, g.camera.fov].every(Number.isFinite);
const place = (s, v = 0) => { const i = ((Math.round(s) % g.track.points.length) + g.track.points.length) % g.track.points.length; Object.assign(g.trackState, g.placeOnGrid(g.track, g.car, g.START_FINISH_AT - i)); g.car.vx = v; g.capture(g.car, g.poseA); g.capture(g.car, g.poseB); g.capture(g.car, g.pose); };

const FPS = 20, MAX = { shaders: 0, mb: 8, ms: 250 }, gl = g.renderer.getContext(), S = gl.S, L = g.track.length, where = (s) => placeAt(s, L); const { placeAt } = await import('../../bench.js');
run(8); g.menu.drive(); tap('KeyW'); run(90); while (g.laps.mode) run(); const bad = [], sums = [];
for (let lap = 1; lap <= 2; lap++) {
  const mem = () => [...S.tex].reduce((a, t) => a + (t.bytes || 0), 0) / 1048576 + [...S.buf].reduce((a, x) => a + (x.bytes || 0), 0) / 1048576;
  let worst = 0, sent = 0, built = 0; const heap0 = (G.gc && G.gc(), process.memoryUsage().heapUsed), m0 = mem(), n = Math.round(L / (28 / FPS));
  for (let k = 0; k < n; k++) {
    const s = g.laps.sLine + k * L / n, p0 = S.progs.length, u0 = S.uploadBytes, t = real(); place(s, 28); vt += 1000 / FPS; __tick(vt);
    const ms = real() - t, mb = (S.uploadBytes - u0) / 1e6, sh = S.progs.length - p0; worst = Math.max(worst, ms); sent = Math.max(sent, mb); built += sh;
    if (k > 3 && (sh > MAX.shaders || mb > MAX.mb || ms > MAX.ms)) bad.push(`lap ${lap}, metre ${Math.round(s % L)} (${where(s)}): ${[sh ? `${sh} shaders built` : '', mb > MAX.mb ? `${mb.toFixed(1)} MB sent` : '', ms > MAX.ms ? `${ms.toFixed(0)} ms of thinking` : ''].filter(Boolean).join(', ')}`);
  }
  if (G.gc) G.gc(); sums.push({ built, sent, worst, card: mem(), grew: mem() - m0, heap: process.memoryUsage().heapUsed, heapGrew: (process.memoryUsage().heapUsed - heap0) / 1048576 });
  out(`      lap ${lap}: ${built} shaders built, at most ${sent.toFixed(1)} MB in a frame, longest frame ${worst.toFixed(0)} ms here, the card's memory ${mem().toFixed(0)} MB (+${sums.at(-1).grew.toFixed(1)}), the page's +${sums.at(-1).heapGrew.toFixed(1)} MB`);
}
for (const x of bad.slice(0, 30)) out('      ' + x); if (bad.length > 30) out(`      and ${bad.length - 30} more`);
check('nothing is built or sent in bulk while driving the first lap', !bad.length, `${bad.length} places`);
check('the second lap leaves nothing more in memory', sums[1].grew < 2 && (!G.gc || sums[1].heapGrew < 12), `${sums[1].grew.toFixed(1)} MB on the card, ${sums[1].heapGrew.toFixed(1)} MB in the page`);
check('no fault in two laps', !errors.length, errors.length ? String(errors[0] && errors[0].stack || errors[0]).slice(0, 600) : `${((real() - t0) / 1000).toFixed(0)} s`);
void later; void reloads; process.exit(fails ? 1 : 0);
