// The world's sounds along the lap, with the engine and the tyres turned down, to listen to each place by itself:
//   node tools/sound/world.mjs out.wav [place ...]        (no place: all of them, one after the other)
// The real track, land, trees, houses, farms, river and the living world (envfx_sim.js) run here just as in the game. Only the
// plane and the dust devil are put where we want them (the game sends them at random times).
import { register } from 'node:module';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(new URL('vendor/three/addons/', root).href)} + s.slice(13), shortCircuit: true };
  return n(s, c); }`));
const I = (f) => import(new URL(f, root).href);
const { makeTrack } = await I('track.js'), { loadGroundNode } = await I('ground.js'), { riverPath } = await I('trackmesh.js'), { makeFillPlan } = await I('fill.js'), { fruitTables } = await I('fillmesh.js');
const { housePlan } = await I('houses.js'), { placeProps } = await I('props.js'), { createWind, updateWind, windAt } = await I('wind.js'), { createEnvSim } = await I('envfx_sim.js');
const { loadWorld } = await I('test/world.mjs'), { treesAround } = await I('vegplace.js'), { recorder, SR } = await I('tools/sound/render_drive.mjs'), { at, drive, keep } = await I('tools/sound/scenes.mjs'), { wav, rms, peak, dB } = await I('tools/sound/measure.mjs');

export const DEVIL = { life: 9 };
export async function realWorld() {
  const track = makeTrack(), ground = await loadGroundNode(), lw = await loadWorld(track); track.ground = ground;
  const kit = JSON.parse(fs.readFileSync(new URL('houses/houses.json', root))), houses = { plan: housePlan(track, kit), kit }, pieces = makeFillPlan(track, ground.height, riverPath(track)), props = placeProps(track, houses.plan, kit);
  const b = fs.readFileSync(new URL('water/river.bin', root)), heightAt = lw.world.heightAt;
  const treesNear = (x, y, r) => treesAround(lw.world, x, y, r).filter((t) => /broad/.test(t.kind || (t.v && t.v.kind) || 'broad')).map((t) => ({ x: t.x, y: t.y, top: heightAt(t.x, t.y) + (t.h || 9), h: t.h || 9, r: t.r || 2.5 }));
  return { track, land: { pieces, houses, washing: props.washing, poles: props.poles, river: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }, heightAt, houses,
    sim(seed) { const wind = createWind(); return { wind, S: createEnvSim({ track, heightAt, houses, treesNear, tables: fruitTables(pieces), wind, windAt, seed }) }; } };
}
// one place: from metre s0 of the lap, at kmh, for so many seconds. more: { plane: s, devil: s: when to send one; wind: m/s; inside }
export function visit(W, { s0, kmh, seconds, seed = 1, plane = null, devil = null, engine = 0.10, road = 0.30, inside = 0, throttle = null, log = null }) {
  const { track } = W, { wind, S } = W.sim(seed), rec = recorder({ track, land: W.land, inside, seed: seed * 7, log }), v = kmh / 3.6, d = at(track, s0, v), P = track.points; let t = 0, k = 0, pl = null, dv = [];
  rec.core.quiet = { engine, road };
  const step = rec.step; rec.step = (car, st, input) => {
    t += 1 / 240; if (++k % 4 === 0) {
      const dt = 1 / 60, c = Math.cos(car.yaw), s = Math.sin(car.yaw), z = P[st.loc ? st.loc.i : 0].h, body = { x: car.x, y: car.y, z: z + 0.5, vx: car.vx * c - car.vy * s, vy: car.vx * s + car.vy * c, length: 4.6, width: 1.8 };
      const cam = { x: car.x - c * 5.4, y: car.y - s * 5.4, z: z + 2.1, fx: c, fy: s }; updateWind(wind, dt, [body]); S.step(dt, cam, body);
      if (plane != null && t > plane && !pl) { const a = 800, o = 760; pl = { x: cam.x + c * a - s * o, y: cam.y + s * a + c * o, z: z + 170, vx: s * 60, vy: -c * 60 }; }
      if (pl) { pl.x += pl.vx * dt; pl.y += pl.vy * dt; }
      if (devil != null && t > devil && !dv.length) dv = [{ x: cam.x + c * 45 - s * 14, y: cam.y + s * 45 + c * 14, age: 0, life: DEVIL.life }]; if (dv[0]) { dv[0].age += dt; if (dv[0].age > dv[0].life) dv = []; }
      const w = windAt(wind, cam.x, cam.y, cam.z);
      rec.extra = { wind: Math.min(9, Math.hypot(w[0], w[1])), strings: S.strings, pigeons: S.wings, planes: pl ? [pl] : null, fx: { birds: S.allBirds, events: S.events, fruit: S.fruit.free, kicked: S.counts.kicked, trees: S.nearTrees, devils: dv } };
    }
    step(car, st, input);
  };
  drive(rec, d, seconds, (_, x) => ({ steer: kmh ? keep(x) : 0, throttle: kmh && x.car.vx < v ? 0.6 : 0, brake: kmh && x.car.vx > v * 1.12 ? 0.4 : 0, ...(throttle ? throttle(t, x) : {}) }));
  return { rec, S };
}
export const PLACES = [
  ['city', { s0: 330, kmh: 22, seconds: 11, seed: 3 }],
  ['market', { s0: 640, kmh: 30, seconds: 13, seed: 2 }],
  ['jungle', { s0: 810, kmh: 34, seconds: 13, seed: 5 }],
  ['river', { s0: 1165, kmh: 38, seconds: 15, seed: 4 }],
  ['mill', { s0: 1330, kmh: 18, seconds: 11, seed: 6 }],
  ['plane', { s0: 1700, kmh: 40, seconds: 24, seed: 7, plane: 0.2 }],
  ['summit', { s0: 2560, kmh: 24, seconds: 14, seed: 8 }],
  ['goats', { s0: 2715, kmh: 14, seconds: 10, seed: 9, devil: 3 }],
  ['farm', { s0: 3200, kmh: 24, seconds: 13, seed: 10 }],
  ['temple', { s0: 3850, kmh: 24, seconds: 13, seed: 11 }],
];
if (process.argv[1] && process.argv[1].endsWith('world.mjs')) {
  const [out = 'world.wav', ...want] = process.argv.slice(2), W = await realWorld(), L = [], R = [], X = SR * 0.7; let n = 0;
  for (const [name, o] of PLACES) {
    if (want.length && !want.includes(name)) continue;
    const { rec, S } = visit(W, o), [a, b] = rec.done(), c = rec.core, lead = SR * 0.8;      // (the first moment is everything fading in)
    console.log(`${(n / SR).toFixed(1)} s ${name}: ${dB(rms(a, lead) ** 2).toFixed(1)} dB, peak ${peak(a).toFixed(2)}; heard`, JSON.stringify(c.life.count), JSON.stringify(c.nature.count), `leaves ${S.counts.kicked}, fruit ${S.fruit.dropped}, birds up ${S.counts.flushed}`);
    const len = a.length - lead, from = Math.max(0, n - X); for (let i = 0; i < len; i++) { const k = from + i, f = n ? Math.min(1, i / X) : Math.min(1, i / 4000); L[k] = (k < n ? L[k] * (1 - f) : 0) + a[lead + i] * f; R[k] = (k < n ? R[k] * (1 - f) : 0) + b[lead + i] * f; } n = from + len;
  }
  const u = +(process.env.LIFT || 2.2), soft = (x) => (Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((Math.abs(x) - 0.6) / 0.35)));      // (turned up for listening, the loudest knocks rounded off)
  for (let i = 0; i < n; i++) { const e = Math.min(1, (n - i) / SR); L[i] = soft(L[i] * u * e); R[i] = soft(R[i] * u * e); }
  fs.writeFileSync(out, wav(L, R, SR)); console.log(`${out}: ${(n / SR).toFixed(1)} s`);
}
