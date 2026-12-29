// The road's signs, milestones and big advertisements (Dec 29): where each stands (pure numbers, in the worker) and how it is drawn, all from one picture (tools/province/boards/signs.mjs).
import * as THREE from 'three';
import { PAINT_LITE, S as SCENE } from '../scenery.js';
export { SIGNS } from './signplan.js';
import { SIGNS } from './signplan.js';
export async function loadSigns(renderer) {
  const [J, blob] = await Promise.all([fetch(new URL('./signs.json', import.meta.url)).then((r) => r.json()), fetch(new URL('./signs.webp', import.meta.url)).then((r) => r.blob())]), img = await createImageBitmap(blob, PAINT_LITE || SCENE.pictures.size <= 1024 ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' } : {}), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0, alphaTest: 0.5 }); m.color.setRGB(0.80, 0.80, 0.78); m.name = 'province-signs'; return { material: m, at: J };
}
// S: [which, x, y of its middle, height of its middle, the way it looks, width, height] each, x and y from the square's corner
export function signShape(S, at) {
  const n = S.length / 7, pos = new Float32Array(n * 24), nrm = new Float32Array(n * 24), uv = new Float32Array(n * 16), idx = new Uint16Array(n * 12), G = at.steel;
  for (let k = 0; k < n; k++) { const [w_, x, y, z, a, w, h] = S.subarray(7 * k, 7 * k + 7), [u0, v0, du, dv] = at[SIGNS[w_]], c = Math.cos(a), s = Math.sin(a), round = du === dv && SIGNS[w_] !== 'steel';
    for (let f = 0; f < 2; f++) for (let q = 0; q < 4; q++) { const e = [-1, 1, 1, -1][q], g = [-1, -1, 1, 1][q], i = 8 * k + 4 * f + q, o = f ? -0.012 : 0.012; pos.set([x - s * e * w / 2 + c * o, z + g * h / 2, -(y + c * e * w / 2 + s * o)], 3 * i); nrm.set(f ? [-c, 0, s] : [c, 0, -s], 3 * i); const m = 0.004; uv.set(f && !round ? [G[0] + G[2] * (0.5 + 0.3 * e), G[1] + G[3] * (0.5 - 0.3 * g)] : [u0 + du * (0.5 + (0.5 - m) * e), v0 + dv * (0.5 - (0.5 - m) * g)], 2 * i); }
    const b = 8 * k; idx.set([b, b + 1, b + 2, b, b + 2, b + 3, b + 4, b + 6, b + 5, b + 4, b + 7, b + 6], 12 * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
