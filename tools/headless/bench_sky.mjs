// the sky light on flat ground and the sky colour in a few directions (light.js, sky.js): keeps a new sky as bright on the land as the old one
import { setup, ROOT } from './env.mjs';
setup({ w: 64, h: 64 });
const THREE = await import(ROOT + '/vendor/three/three.module.js');
const { createLight, LOOK } = await import(ROOT + '/light.js');
const renderer = new THREE.WebGLRenderer({ antialias: false }); renderer.setSize(64, 64);
const scene = new THREE.Scene(), light = createLight(renderer, scene);
const U = light.sky.material.uniforms; if (U.showSunDisc) U.showSunDisc.value = 0; if (U.cloudCoverage) U.cloudCoverage.value = 0; if (U.sunOn) U.sunOn.value = 0; if (U.skyGain && !process.env.SEEN) { U.skyGain.value = LOOK.sunLux * LOOK.sky.light; }
const N = 64, rt = new THREE.WebGLCubeRenderTarget(N, { type: THREE.FloatType }), cam = new THREE.CubeCamera(1, 200000, rt), s2 = new THREE.Scene(); s2.add(light.sky); light.sky.position.set(0, 0, 0);
renderer.toneMapping = THREE.NoToneMapping; cam.update(renderer, s2);
const F = []; for (let f = 0; f < 6; f++) { const b = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, b, f); F.push(b); }
const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
let E = [0, 0, 0]; const samp = (d) => { let b = -9, o; for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = dirs[f]((i + .5) / N * 2 - 1, (j + .5) / N * 2 - 1), l = Math.hypot(...p), c = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l; if (c > b) { b = c; o = [0, 1, 2].map((k) => F[f][(j * N + i) * 4 + k]); } } return o.map((x) => +x.toFixed(3)); };
for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = (i + .5) / N * 2 - 1, v = (j + .5) / N * 2 - 1, p = dirs[f](u, v), l = Math.hypot(...p), y = p[1] / l; if (y <= 0) continue; const w = 4 / (N * N) / (l * l * l) * y; for (let k = 0; k < 3; k++) E[k] += F[f][(j * N + i) * 4 + k] * w; }
const sd = light.state.dir, si = light.sun.intensity, sc = light.sun.color;
console.log('sun dir', sd.map((x) => x.toFixed(3)).join(), 'intensity', si.toFixed(2), 'colour', [sc.r, sc.g, sc.b].map((x) => x.toFixed(3)).join());
console.log('sky irradiance flat ground (x skyLight)', E.map((x) => (x * LOOK.skyLight).toFixed(2)).join(), ' sun on flat', [sc.r, sc.g, sc.b].map((x) => (x * si * sd[1]).toFixed(2)).join());
const rad = Math.PI / 180, D = (az, el) => [Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad)];
for (const [n, az] of [['north', 0], ['east', 90], ['sunward', 221]]) console.log(n, [1.5, 5, 10, 20, 40, 60, 89].map((e) => e + ':' + samp(D(az, e)).join('/')).join('  '));
process.exit(0);
