// Every tree at its three levels, side by side (columns), at a few distances (rows), at the size it has on a 1080-line screen.
// Look here before trusting a new level's numbers.   GLENV=<folder> OUT=<folder> xvfb-run -a node tools/headless/tree_levels.mjs   (DIST=32,60,100,140 ONLY=pine)
import { setup, ROOT, writePNG } from './env.mjs'; import fs from 'node:fs';
setup({ query: '?grass=off&rocks=off', w: 64, h: 64 });
const THREE = await import(ROOT + '/vendor/three/three.module.js'); await import(ROOT + '/specaa.js');
const { createLight } = await import(ROOT + '/light.js'), { loadVegetation } = await import(ROOT + '/vegetation.js'), { useAlphaToCoverage } = await import(ROOT + '/post.js'), { makeTrack } = await import(ROOT + '/track.js');
const renderer = new THREE.WebGLRenderer({ antialias: false }); renderer.setSize(64, 64);
const scene = new THREE.Scene(); createLight(renderer, scene); renderer.shadowMap.enabled = false;
const meta = JSON.parse(fs.readFileSync(ROOT + '/terrain/terrain.json')), veg = await loadVegetation({ scene, camera: new THREE.PerspectiveCamera(), track: makeTrack(), baked: { meta, heightAt: () => 0 } });
useAlphaToCoverage(scene); const lights = scene.children.filter((o) => o.isLight);
for (const o of [...scene.children]) if (!o.isLight) scene.remove(o); scene.fog = new THREE.Fog(0xffffff, 1, 2); scene.background = new THREE.Color(0.35, 0.5, 0.75);
const DIST = (process.env.DIST || '32,60,100,140').split(',').map(Number), C = 230, foc = 1080 / (2 * Math.tan(Math.PI / 6)), only = process.env.ONLY;
const rt = new THREE.WebGLRenderTarget(C, C, { samples: 4, type: THREE.HalfFloatType }), px = new Uint16Array(C * C * 4), half = THREE.DataUtils.fromHalfFloat;
const srgb = (v) => 255 * Math.pow(Math.max(0, Math.min(1, v * +(process.env.EXP || 0.6) / (1 + v * 0.25))), 1 / 2.2);
for (const k of veg.kinds) { if (only && !k.id.includes(only)) continue;
  const levels = [k.parts, k.mid, k.low], W = C * 3, H = C * DIST.length, out = new Uint8Array(W * H * 4);
  DIST.forEach((d, row) => levels.forEach((ms, col) => {
    const objs = ms.map((m) => { const g = m.geometry.clone(); g.setAttribute('pgFade', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 2)); const im = new THREE.InstancedMesh(g, m.material, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.frustumCulled = false; scene.add(im); return im; });
    const s = k.scale || 1, cy = (k.centerZ || 5), cam = new THREE.PerspectiveCamera(2 * Math.atan(C / 2 / foc) * 180 / Math.PI, 1, 0.1, 5000); cam.position.set(d / s, cy, 0); cam.lookAt(0, cy, 0); cam.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, C, C, px);
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const i = (y * C + x) * 4, o = ((H - 1 - (row * C + C - 1 - y)) * W + col * C + x) * 4; for (let c = 0; c < 3; c++) out[o + c] = srgb(half(px[i + c])); out[o + 3] = 255; }
    for (const o of objs) scene.remove(o);
  }));
  writePNG(`${process.env.OUT || '.'}/${k.id}.png`, out, W, H, true); console.log(k.id, 'ok');
}
process.exit(0);
