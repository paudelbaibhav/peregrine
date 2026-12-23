// The game while it is being driven (effects on, unlike serve.mjs' still views): loads it once, then runs every NAME.js
// dropped in $DIR and writes NAME.js.out; a file called quit ends it. The clock is ours: a frame is exactly 1/60 s (FPS) of the
// game's time however long it takes to draw, so a run of frames looks as it does on a screen. The code dropped in sees:
//   run(s0, metres, v, each)  drives from metre s0 of the lap at v m/s on rails; each(k, s) after every frame; frames are
//                             only drawn while draw(true)            still(seconds)  the same with the car standing
//   go(seconds, each)         no rails: the game's own physics, from where g.putCar put it (crashes: g.car.yaw, g.car.vx, then go)
//   shot(file)  saves the last drawn picture      g  the game's parts      now()  the game's time, s
//   GLENV=<folder with gl> DIR=/tmp/dv xvfb-run -a node --expose-gc tools/headless/drive.mjs [game options, as in the address]
import { setup, ROOT, savePNG } from './env.mjs'; import fs from 'node:fs';
const DIR = process.env.DIR, W = +(process.env.W || 960), H = +(process.env.H || 540), DT = 1 / (process.env.FPS || 60), real = performance.now.bind(performance);
fs.mkdirSync(DIR, { recursive: true });
let vt = 1000; performance.now = () => vt;
setup({ query: '?adapt=off&map=off' + (process.argv[2] ? '&' + process.argv[2] : ''), w: W, h: H });
process.on('unhandledRejection', (e) => console.error('REJ', e));
const { spotAt } = await import(ROOT + '/bench.js');
await import(ROOT + '/main.js'); const g = globalThis.__g;
for (let i = 0; i < 600 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
const gl = g.renderer.getContext();
if (globalThis.gc) { gc(); await new Promise((r) => setTimeout(r, 50)); gc(); }
const cloudsGo = g.clouds && g.clouds.update, draw = (on) => { globalThis.__noDraw = !on; if (g.clouds) g.clouds.update = on ? cloudsGo : () => {}; }, now = () => vt / 1000, shot = (f) => savePNG(gl, f);
function run(s0, metres, v, each = () => {}) {
  let s = s0; const n = Math.max(1, Math.round(metres / Math.max(v, 1e-9) / DT));
  for (let k = 0; k < n; k++) { g.rails = () => { s += v * DT; g.putCar(spotAt(g.track.points, s), v); return true; }; vt += DT * 1000; if (k === 0) { g.putCar(spotAt(g.track.points, s), v); g.jump(); } __tick(vt); if (!globalThis.__noDraw) gl.finish(); each(k, s, n); }
  return s;
}
const still = (s, seconds, each) => { let k = 0; const n = Math.round(seconds / DT); for (; k < n; k++) { g.rails = () => { g.putCar(spotAt(g.track.points, s), 0); return true; }; vt += DT * 1000; __tick(vt); if (each) each(k, s, n); } };
const go = (seconds, each) => { g.rails = null; for (let k = 0, n = Math.round(seconds / DT); k < n; k++) { vt += DT * 1000; __tick(vt); if (each) each(k, n); } };
draw(false); fs.writeFileSync(DIR + '/ready', ''); console.log('ready', (real() / 1000).toFixed(0) + ' s', 'pictures in one material at most', gl.most);
const AF = Object.getPrototypeOf(async () => {}).constructor;
for (;;) {
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort()) {
    const src = fs.readFileSync(DIR + '/' + f, 'utf8'), out = [], log = (...a) => out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); fs.unlinkSync(DIR + '/' + f);
    const t0 = real(); try { await new AF('g', 'THREE', 'gl', 'run', 'still', 'go', 'draw', 'now', 'shot', 'log', 'fs', 'ROOT', 'spotAt', src)(g, g.THREE, gl, run, still, go, draw, now, shot, log, fs, ROOT, spotAt); } catch (e) { log('ERR', e.stack); }
    draw(false); log('done in ' + ((real() - t0) / 1000).toFixed(1) + ' s'); fs.writeFileSync(DIR + '/' + f + '.tmp', out.join('\n') + '\n'); fs.renameSync(DIR + '/' + f + '.tmp', DIR + '/' + f + '.out'); }
  if (fs.existsSync(DIR + '/quit')) process.exit(0);
  await new Promise((r) => setTimeout(r, 150));
}
