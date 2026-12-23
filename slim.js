// Low and Lite: the shapes of the houses, farms, road and land in less memory (Dec 23). Two things, neither of which moves a point:
//   pack     directions and paint numbers of the walls in 4 and 8 bytes where they took 12 and 16. A house's walls look along few directions and its paint is a layer's
//            number and a tint: both survive this exactly or to one part in a thousand
//   letGo    once a shape is on the graphics card the page's own copy of it is never read again: it goes, so the page gives that memory back to the computer
import * as THREE from 'three';
const WALLS = /^(houses-|fill-(?!windows))/, STILL = /^(houses-|fill-(?!windows)|road-layer|wall-layer|terrain|rockwall|rim$|himalaya)/;      // (the farms' windows are put together anew as the car goes: left alone)
const done = new Map();
function shorter(a, make) { let b = done.get(a); if (!b) done.set(a, (b = make(a))); return b; }
const direction = (a) => { const n = a.count, s = a.array, o = new Int8Array(4 * n); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[4 * i + k] = Math.max(-127, Math.min(127, Math.round(s[3 * i + k] * 127))); return new THREE.BufferAttribute(o, 4, true); };
const half = (a) => { const n = a.count, z = a.itemSize, s = a.array, o = new Uint16Array(4 * n), seen = new Map(); for (let i = 0; i < n; i++) for (let k = 0; k < z; k++) { const v = s[z * i + k]; let h = seen.get(v); if (h === undefined) seen.set(v, (h = THREE.DataUtils.toHalfFloat(v))); o[4 * i + k] = h; } return new THREE.Float16BufferAttribute(o, 4); };
export function pack(scene) {
  scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !WALLS.test(m.name)) return; const A = m.geometry.attributes;
    if (A.normal && A.normal.array instanceof Float32Array && A.normal.itemSize === 3) m.geometry.setAttribute('normal', shorter(A.normal, direction));
    for (const k of ['hsLook', 'aTint']) if (A[k] && A[k].array instanceof Float32Array && !A[k].isInterleavedBufferAttribute) m.geometry.setAttribute(k, shorter(A[k], half));
  });
  done.clear();
}
// after everything has been drawn once (warmup.js). kept: is this attribute on the card already?
export function letGo(scene) {
  let bytes = 0; const seen = new Set();
  scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !STILL.test(m.name)) return; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && !seen.has(a) && a.array.length) { seen.add(a); bytes += a.array.byteLength; a.array = new a.array.constructor(0); }
  });
  return bytes;
}
