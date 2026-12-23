// The car's reflection (carworld.js), driven with a renderer that only counts. It holds what a still picture cannot show: the street
// is photographed piece by piece while driving and never all at once, and the piece under the car and the next one are always there,
// also over the start line, at a crawl, in reverse, at full speed and when only one frame in three may draw (the driver's seat).
import { register } from 'node:module';
import { makeTrack } from '../track.js';
// (Node gets the game's own copy of three.js for the bare 'three', as test/windows.mjs does)
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(new URL('../vendor/three/three.module.js', import.meta.url).href)}, shortCircuit: true } : n(s, c); }`));
const THREE = await import('three'), { createCarWorld, CARWORLD: C } = await import('../carworld.js');
let bad = 0; const check = (name, ok, say = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${say ? '  ' + say : ''}`); if (!ok) bad++; };
const track = makeTrack(), P = track.points, L = track.length; let clock = 0; performance.now = () => clock * 1000;
const faces = Array.from({ length: 6 }, () => new THREE.PerspectiveCamera());
function drive({ from, v, seconds, every = 1, fps = 60, back = 0 }) {
  let views = 0, most = 0, gaps = 0, off = 0, n = 0, target = null, finite = true;
  const renderer = { coordinateSystem: THREE.WebGLCoordinateSystem, autoClear: true, getRenderTarget: () => target, setRenderTarget: (t) => { target = t; }, render() {} };
  const world = createCarWorld({ renderer, track, base: 0, far: 3000, draw: () => { views++; } }), rt = {}, pos = new THREE.Vector3(), u = world.material.uniforms; let s = from;
  for (let k = 0; k < seconds * fps; k++, s += v / fps, clock += 1 / fps) {
    if (back && k === back * fps) s = from; const at = ((s % L) + L) % L, i = Math.min(P.length - 1, Math.floor(at / L * P.length)), p = P[i], d = at - p.s; pos.set(p.x + d * Math.cos(p.heading), (p.h ?? 0) + 0.9, -(p.y + d * Math.sin(p.heading)));
    const had = views; world.update(pos, rt, faces, k % every === 0); if (k === 0) continue; const now = views - had; n++; most = Math.max(most, now);
    const own = u.which.value.y, many = u.which.value.x, at0 = u.place.value[own], reach = v < 0 ? own : many - 1 - own; if (reach < 1) gaps++;
    const a = -at0.x * u.lie.value[own].x + at0.z * u.lie.value[own].y; if (Math.abs(a) > u.lie.value[own].w / 2 + 3) off++;
    for (let j = 0; j < many; j++) finite &&= Number.isFinite(u.place.value[j].x + u.place.value[j].y + u.lie.value[j].z);
  }
  return { most, gaps, off, finite, mean: (views - 40) / n, n };
}
for (const [name, o, top] of [['put back to the start of the drive', { from: 100, v: 55, seconds: 40, back: 20 }, 6], ['a whole lap at 200 km/h', { from: 100, v: 55, seconds: 82 }, 1], ['over the start line at 200 km/h', { from: L - 300, v: 55, seconds: 14 }, 1], ['300 km/h', { from: 200, v: 83, seconds: 30 }, 1],
  ['a crawl', { from: 700, v: 1.5, seconds: 40 }, 1], ['backwards over the start line', { from: 40, v: -8, seconds: 14 }, 1], ['from the driver\'s seat, one frame in three', { from: 100, v: 55, seconds: 40, every: 3 }, 1], ['from the seat at 20 frames a second', { from: 100, v: 55, seconds: 40, every: 3, fps: 20 }, 3]]) {
  const r = drive(o); check(`reflection, ${name}: the street is there and comes in small pieces`, r.most <= top && r.gaps <= (top === 3 ? r.n / 4 : 0) && r.off === 0 && r.finite, `${r.mean.toFixed(2)} views a frame, at most ${r.most} in one, next piece missing in ${r.gaps} of ${r.n} frames`);
}
{ // the shaders are text: a comment that swallows a bracket turns the car black
  const w = createCarWorld({ renderer: { coordinateSystem: 0 }, track, base: 0, far: 3000, draw() {} }), src = [w.material.vertexShader, w.material.fragmentShader].map((t) => t.replace(/\/\/.*$/gm, ''));
  check('reflection: the shader\'s brackets close', src.every((t) => (t.match(/\{/g) || []).length === (t.match(/\}/g) || []).length && (t.match(/\(/g) || []).length === (t.match(/\)/g) || []).length));
  check('reflection: one photo is a piece of road the strips can hold', C.slots >= C.ahead + C.behind + 3 && C.slots * C.px <= 4096);
}
process.exit(bad ? 1 : 0);
