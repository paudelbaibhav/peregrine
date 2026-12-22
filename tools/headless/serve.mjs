// Loads the game once (about 40 s), then runs every NAME.js dropped in $DIR (its code sees g = the game's parts, view(name),
// tick(frames), shot(file), log(...)) and writes NAME.js.out; a file called quit ends it.
import { setup, ROOT, savePNG } from './env.mjs'; import fs from 'node:fs';
const DIR = process.env.DIR, W = +(process.env.W || 960), H = +(process.env.H || 540), extra = process.argv[2] || '';
fs.mkdirSync(DIR, { recursive: true });
setup({ query: process.env.QUERY ?? '?view=01_start_straight' + (extra ? '&' + extra : ''), w: W, h: H });
process.on('unhandledRejection', (e) => console.error('REJ', e));
await import(ROOT + '/main.js'); const g = globalThis.__g;
for (let i = 0; i < 600 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
const gl = g.renderer.getContext(), views = g.makeViews(g.track, g.heightAt);
const view = (n) => { const k = views[n] ? n : Object.keys(views).find((x) => x.includes(n)), v = views[k]; if (!v) throw new Error('no view ' + n); g.VIEW.cam = v.cam; if (g.post) g.post.cut(); if (v.carS != null) g.placeOnGrid(g.track, g.car, g.START_FINISH_AT - v.carS); return k; };
const tick = (n = 1) => { const a = performance.now(); for (let k = 0; k < n; k++) (__tick(), gl.finish()); return ((performance.now() - a) / n).toFixed(0) + ' ms/frame'; };
const shot = (f) => savePNG(gl, f);
if (globalThis.gc) { gc(); await new Promise((r) => setTimeout(r, 50)); gc(); } console.log('mem', JSON.stringify(process.memoryUsage())); fs.writeFileSync(DIR + '/ready', ''); console.log('ready');
const AF = Object.getPrototypeOf(async () => {}).constructor;
for (;;) {
  const l = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();
  for (const f of l) { const src = fs.readFileSync(DIR + '/' + f, 'utf8'), out = [], log = (...a) => out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); fs.unlinkSync(DIR + '/' + f);
    const t0 = performance.now(); try { await new AF('g', 'THREE', 'gl', 'view', 'tick', 'shot', 'log', 'fs', 'ROOT', src)(g, g.THREE, gl, view, tick, shot, log, fs, ROOT); } catch (e) { log('ERR', e.stack); }
    log('done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s'); fs.writeFileSync(DIR + '/' + f + '.out', out.join('\n') + '\n'); }
  if (fs.existsSync(DIR + '/quit')) process.exit(0);
  await new Promise((r) => setTimeout(r, 150));
}
