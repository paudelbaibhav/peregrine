// What the car's reflection costs while driving: the pieces of the world drawn for it, a frame at a time, on a graphics card that draws nothing.
//   node --expose-gc tools/measure/reflect_cost.mjs [quality] [m/s]      EXTRA="&cam=cockpit": from another view
import { setup } from './env.mjs';
const Q = process.argv[2] || 'high', V = +(process.argv[3] || 55); process.env.GAME ||= new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
let vt = 1000; performance.now = () => vt; setup({ query: '?adapt=off&q=' + Q + (process.env.EXTRA || ''), w: 1424, h: 695 });
const log = console.log; console.log = () => {}; await import(process.env.GAME + '/main.js'); const g = globalThis.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
const R = g.reflections, own = (rt) => (R.ofCar ? R.ofCar(rt) : rt === R.carRT), was = g.renderer.render.bind(g.renderer), info = g.renderer.info.render; let now = null;
g.renderer.render = (sc, cam) => { was(sc, cam); if (now && sc === g.scene && own(g.renderer.getRenderTarget())) { now.n++; now.tri += info.triangles; now.calls += info.calls; } };
const put = (s) => { const s0 = Math.floor(s), fr = s - s0; Object.assign(g.trackState, g.placeOnGrid(g.track, g.car, g.START_FINISH_AT - s0)); g.car.x += fr * Math.cos(g.car.yaw); g.car.y += fr * Math.sin(g.car.yaw); };
for (const [name, at] of [['city', 330], ['jungle', 1010], ['climb', 1590], ['summit', 2620]]) {
  const F = []; for (let k = 0; k < 130; k++) { put(at + V / 60 * k); if (k === 0) { g.post.cut(); g.capture(g.car, g.poseA); } vt += 1000 / 60; now = k < 10 ? null : { n: 0, tri: 0, calls: 0 }; __tick(vt); if (now) F.push(now); }
  const mean = (k) => F.reduce((a, f) => a + f[k], 0) / F.length, top = (k) => Math.max(...F.map((f) => f[k])); log(`${name.padEnd(7)} ${mean('n').toFixed(2)} pieces a frame, ${(mean('tri') / 1e6).toFixed(2)} M triangles (most ${(top('tri') / 1e6).toFixed(2)}), ${mean('calls').toFixed(0)} draws (most ${top('calls')})`);
}
process.exit(0);
