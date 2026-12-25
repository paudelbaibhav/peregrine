// share of each tree still drawn with distance (full tree and card), with the game's own materials, against its 15 m value
import { setup, ROOT, writePNG } from './env.mjs';
import fs from 'node:fs';
setup({ query: '?grass=off&rocks=off&baked=off&pack=off', w: 64, h: 64 });
if (process.env.LK || process.env.CK) { const f0 = globalThis.fetch; globalThis.fetch = async (u) => { const r = await f0(u); if (!String(u).includes('trees.json')) return r; const j = await r.json(); for (const v of j.variants) { if (process.env.LK) v.leafK = +process.env.LK; if (process.env.CK) v.cardK = +process.env.CK; } return new Response(JSON.stringify(j)); }; }
const THREE = await import(ROOT + '/vendor/three/three.module.js');
await import(ROOT + '/specaa.js');
const { createLight } = await import(ROOT + '/light.js'); const { loadVegetation } = await import(ROOT + '/vegetation.js');
const { useAlphaToCoverage } = await import(ROOT + '/post.js');
const { makeTrack } = await import(ROOT + '/track.js'); 
const renderer = new THREE.WebGLRenderer({ antialias: false }); renderer.setSize(64, 64);
const scene = new THREE.Scene(); createLight(renderer, scene); renderer.shadowMap.enabled = false;
const meta = JSON.parse(fs.readFileSync(ROOT + '/terrain/terrain.json'));
const veg = await loadVegetation({ scene, track: makeTrack(), baked: { meta, heightAt: () => 0 } });
useAlphaToCoverage(scene);
for (const o of [...scene.children]) scene.remove(o); scene.fog = new THREE.Fog(0xffffff, 1, 2);
const W = 256, rt = new THREE.WebGLRenderTarget(W, W, { samples: 4, type: THREE.HalfFloatType });
const DB = process.env.DIST ? process.env.DIST.split(',').map(Number) : [15, 30, 60, 100, 149], DC = [152, 250, 400, 600, 800];
const px = new Uint16Array(W * W * 4), only = process.env.ONLY;
const PXM = 540 / (2 * Math.tan(Math.PI / 6));            // pixels a metre covers at 1 m, for a 540-line picture times RES
const RES = +(process.env.RES || 1.5);                     // 810 lines: High at 75 % of 1080
const sunless = new THREE.Color(1000, 1000, 1000);
let VS = 1;
function cover(meshes, d, side0, cz0) { const side = side0 * VS, cz = cz0 * VS;
  const c = new THREE.PerspectiveCamera(60, 1, 0.1, 5000), tall = side * 1.15;
  const foc = PXM * RES, need = Math.min(W, Math.ceil(tall / d * foc) + 4), scale = Math.max(1, tall / d * foc / (W - 4));
  // the picture's own pixel size at this distance (a window of W pixels cut from the full picture); near trees: measured at a multiple window
  const half = (W / 2) / foc; c.fov = 2 * Math.atan(half) * 180 / Math.PI;
  let sum = 0; const n = Math.ceil(scale), YAWS = d < 40 ? 2 : 6; let area = 0;
  for (let y = 0; y < YAWS; y++) {
    const m = new THREE.Matrix4().makeRotationY(y * 2.39996).scale(new THREE.Vector3(VS, VS, VS)), S = new Float32Array(16); m.toArray(S);
    for (const im of meshes) { im.instanceMatrix.array.set(S, 0); im.instanceMatrix.needsUpdate = true; im.geometry.attributes.pgFade.array.set([0, 1], 0); im.geometry.attributes.pgFade.needsUpdate = true; im.count = 1; if (im.instanceColor) { im.instanceColor.array.fill(1, 0, 3); im.instanceColor.needsUpdate = true; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const off = (k) => (k - (n - 1) / 2) * W; c.position.set(0, cz, d); c.lookAt(0, cz, 0);
      c.setViewOffset(W, W, off(i), off(j), W, W); c.updateProjectionMatrix(); c.updateMatrixWorld();
      renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(1, 1, 1), 0); renderer.clear(); renderer.render(scene, c);
      renderer.readRenderTargetPixels(rt, 0, 0, W, W, px);
      for (let k = 3; k < px.length; k += 4) sum += half2(px[k]);
    }
  }
  return sum / YAWS * d * d / (foc * foc);                 // m2 of tree seen
}
const half2 = (h) => { const e = (h >> 10) & 31, f = h & 1023; return Math.min(1, e === 0 ? f / 1024 * 6.1e-5 : Math.pow(2, e - 15) * (1 + f / 1024)); };
for (const k of veg.kinds) {
  if (only && !only.split(',').includes(k.id)) continue;
  for (const o of [...scene.children]) scene.remove(o);
  VS = k.scale; const full = k.parts; for (const m of full) { m.intersectsFrustum = () => true; m.castShadow = false; m.receiveShadow = false; scene.add(m); }
  const a = DB.map((d) => cover(full, d, k.side, k.centerZ)); for (const m of full) scene.remove(m);
  scene.add(k.far); const b = DC.map((d) => cover([k.far], d, k.side, k.centerZ));
  console.log(k.id.padEnd(9), 'full', DB.map((d, i) => `${d}m ${(100 * a[i] / a[0]).toFixed(0)}`).join('  '), '| card', DC.map((d, i) => `${d}m ${(100 * b[i] / a[0]).toFixed(0)}`).join('  '), `(${a[0].toFixed(1)} m2)`);
}
process.exit(0);
