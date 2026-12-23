// Everything the game will ever draw, drawn once behind the loading text (Dec 23, his freezes at the city gate, at the water and on the
// first climb, on Low too: at each of those a shader, a big picture or a shape was used for the first time in the middle of a drive).
//
// Why building the shaders beforehand was not enough: three.js builds the shadow maps' shaders, uploads a picture and sends a
// shape to the graphics card only when the thing first comes into view, and on Windows the browser finishes a shader only when
// something is first drawn with it. So here everything in the scene is shown for a few frames, wherever it stands: hidden things,
// things behind the camera, and sets that are empty so far (one copy, of no size). tools/measure/stalls.mjs checks that a whole
// drive after this builds nothing more.
import * as THREE from 'three';
import { WARM } from './cull.js';

// roots: the scenes; draw(): one whole frame of the game
export function everythingOnce(roots, draw) {
  const undo = [];
  for (const root of roots) root.traverse((o) => {
    if (!o.visible) { undo.push(() => { o.visible = false; }); o.visible = true; }
    if (o.frustumCulled && !o.isCopies) { undo.push(() => { o.frustumCulled = true; }); o.frustumCulled = false; }
    if (o.isInstancedMesh && o.count === 0) { undo.push(() => { o.count = 0; }); o.count = 1; }
    const g = o.geometry; if (g && g.isInstancedBufferGeometry && g.instanceCount === 0) { undo.push(() => { g.instanceCount = 0; }); g.instanceCount = 1; }
    if (g && g.drawRange.count === 0) { undo.push(() => { g.drawRange.count = 0; }); g.drawRange.count = 3; }
  });
  WARM.on = true;
  try { draw(); } finally { WARM.on = false; for (const f of undo.reverse()) f(); }
}

// three.js draws every solid thing into the shadow maps with one material that it changes from thing to thing, and which shader that asks for then
// depends on what was drawn just before: new ones turned up in the middle of a drive (a stone's shadow after the road's, the wipers' after a
// tree's). So each kind of solid thing gets a shadow material of its own, which never changes. Cut-out leaves have their own already.
const kinds = new Map();
export function steadyShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.customDepthMaterial || Array.isArray(o.material)) return;
    const m = o.material; if (m.alphaTest > 0 || m.alphaToCoverage || m.alphaMap || (m.displacementMap && m.displacementScale)) return;
    const key = [!!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, !!o.geometry.morphAttributes.position, m.shadowSide ?? 'as ' + m.side].join();
    let d = kinds.get(key); if (!d) { kinds.set(key, d = new THREE.MeshDepthMaterial()); d.name = 'shadow of solid things'; Object.defineProperty(d, 'map', { get: () => null, set() {} }); }
    o.customDepthMaterial = d;
  });
}
