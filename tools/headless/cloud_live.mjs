// The clouds as the game runs them (a tile a frame, two maps faded), driving at 40 m/s: how much the sky changes from one
// frame to the next, above all in the frames where a new map takes over. A jump there would be a flicker you can see.
import { setup, ROOT, savePNG } from './env.mjs';
setup({ w: 320, h: 180 });
const THREE = await import(ROOT + '/vendor/three/three.module.js');
const { createLight } = await import(ROOT + '/light.js'); const { createClouds, CLOUDS } = await import(ROOT + '/clouds.js');
CLOUDS.size = [2048, 512]; CLOUDS.tiles = [8, 2];
const r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(320, 180); const gl = r.getContext();
const scene = new THREE.Scene(), light = createLight(r, scene), cam = new THREE.PerspectiveCamera(50, 320 / 180, 0.1, 80000), clouds = createClouds({ renderer: r, light, params: null });
const rt = new THREE.WebGLRenderTarget(320, 180, { type: THREE.FloatType }), N = 320 * 180, SPEED = +(process.env.SPEED ?? 40), step = 64 / 16 / 60;   // (16 tiles stand for 64: each step is four frames' time)
let last = null; const rows = [];
for (let k = 0; k < 52; k++) {
  const t = 100 + k * step; cam.position.set(SPEED * k * step * 0.7, 120, -SPEED * k * step * 0.7); cam.lookAt(cam.position.x + 100, cam.position.y + 25, cam.position.z + 20); cam.updateMatrixWorld();
  light.update(cam); clouds.update(cam, t); r.setRenderTarget(rt); r.render(scene, cam);
  const b = new Float32Array(N * 4); r.readRenderTargetPixels(rt, 0, 0, 320, 180, b); r.setRenderTarget(null);
  if (last) { let s = 0, m = 0; for (let i = 0; i < N; i++) { const d = Math.abs(b[i * 4 + 1] - last[i * 4 + 1]) / (0.3 + b[i * 4 + 1]); s += d; m += d > 0.1 ? 1 : 0; } rows.push([k, (100 * s / N).toFixed(2), (100 * m / N).toFixed(2)]); }
  last = b;
}
const sw = rows.filter((x) => x[0] % 16 === 0), rest = rows.filter((x) => x[0] % 16 !== 0), avg = (a, i) => (a.reduce((s, x) => s + +x[i], 0) / a.length).toFixed(2), mx = (a, i) => Math.max(...a.map((x) => +x[i])).toFixed(2);
console.log(`speed ${SPEED} m/s. mean change a step: ordinary ${avg(rest, 1)} % (most ${mx(rest, 1)}), where a new map takes over ${avg(sw, 1)} % (most ${mx(sw, 1)}); pixels changing over 10 %: ordinary ${avg(rest, 2)} %, take-over ${avg(sw, 2)} %`);
process.exit(0);
