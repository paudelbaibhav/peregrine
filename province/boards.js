// The shop boards (Dec 29): one picture of 64 painted names (tools/province/boards), each stretched only at its plain edges, so no letter is ever wide or narrow. On a thin box with a steel frame.
import * as THREE from 'three';
import { litBoards } from '../climate/windows.js';
import { PAINT_LITE, S as SCENE } from '../scenery.js';
export async function loadBoards(renderer) {
  const img = await createImageBitmap(await (await fetch(new URL('./boards.webp', import.meta.url))).blob(), PAINT_LITE || SCENE.pictures.size <= 1024 ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' } : {}), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0 }); m.color.setRGB(0.82, 0.82, 0.80); m.name = 'province-boards'; return litBoards(m);
}
const AT = 4;      // each picture is four times as wide as it is high
// S: [house x, y, z; its front's way x, y; the board's middle on the front x, y, z; width, height, which, 1: it stands out from the wall] each
export function boardShape(S) {
  const n = S.length / 12, pos = [], nrm = [], uv = [], idx = [];
  for (let k = 0; k < n; k++) { const [hx, hy, hz, fx, fy, x, y, z, w, h, art, out] = S.subarray(12 * k, 12 * k + 12), P = (a, b, c) => { const X = out ? x : x + a, Z = out ? z + a : z + c, Q = out ? X + c : X; return [hx + Z * fx - Q * fy, hz + y + b, -(hy + Z * fy + Q * fx)]; }, N = (a, b, c) => { const [p, q, r] = out ? [c, b, a] : [a, b, c]; return [r * fx - p * fy, q, -(r * fy + p * fx)]; };
    const cu = (art % 4) / 4, cv = Math.floor(art / 4) / 16, U = (u) => cu + (0.004 + 0.992 * u) / 4, V = (v) => cv + (0.02 + 0.96 * v) / 16, wide = w / h; const a = wide > AT ? h * AT : w, b = wide > AT ? h : w / AT;      // the picture's true size on the board
    const xs = [-w / 2, -a / 2, a / 2, w / 2], us = [0.008, 0.012, 0.988, 0.992], ys = [h / 2, b / 2, -b / 2, -h / 2], vs = [0.02, 0.04, 0.96, 0.98]; const face = (s, turned) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (xs[i + 1] - xs[i] < 1e-4 || ys[j] - ys[j + 1] < 1e-4) continue; const v = pos.length / 3; for (const [p, q] of [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]]) { pos.push(...P(xs[p] * s * (turned ? -1 : 1), ys[q], 0.05 * s)); nrm.push(...N(0, 0, s)); uv.push(U(us[p]), V(vs[q])); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); } }; face(out ? -1 : 1, !!out); if (out) face(1, true);
    for (const [c0, c1, nn] of [[[-w / 2, -h / 2], [-w / 2, h / 2], [-1, 0, 0]], [[w / 2, -h / 2], [w / 2, h / 2], [1, 0, 0]], [[-w / 2, h / 2], [w / 2, h / 2], [0, 1, 0]], [[-w / 2, -h / 2], [w / 2, -h / 2], [0, -1, 0]]]) { const v = pos.length / 3; for (const [c, d] of [[c0, -0.05], [c1, -0.05], [c1, 0.05], [c0, 0.05]]) { pos.push(...P(c[0], c[1], d)); nrm.push(...N(...nn)); uv.push(U(0.01), V(0.03)); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); } }
  // every face looks the way its corners' normals do
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], u = pos[c] - pos[a], v = pos[c + 1] - pos[a + 1], w = pos[c + 2] - pos[a + 2]; if ((y * w - z * v) * nrm[a] + (z * u - x * w) * nrm[a + 1] + (x * v - y * u) * nrm[a + 2] < 0) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
