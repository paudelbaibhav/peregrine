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
import { breathe } from './engine/breath.js';

// And only a corner of it (Dec 26): a graphics card gets a thing's shader, pictures and whole shape ready with the first triangle that it draws of it. So each thing
// draws one triangle here, and each set of copies one copy. Before, a start drew 170 to 220 million triangles that nobody saw: seconds on a laptop's own chip.
function little(things, undo) {
  const seen = new Set(), several = new Set(); for (const o of things) if (Array.isArray(o.material) && o.geometry) several.add(o.geometry);
  for (const o of things) {
    const g = o.geometry; if (!g || !(o.isMesh || o.isPoints || o.isLine)) continue;
    if (o.isInstancedMesh && !o.isCopies && o.count > 1) { if (!o.boundingSphere) o.computeBoundingSphere(); const n = o.count;      // (how far its copies reach is worked out once and kept: from all of them, not from the one that is drawn here)
      o.count = 1; undo.push(() => { o.count = n; }); }
    if (seen.has(g)) continue; seen.add(g);
    if (g.isInstancedBufferGeometry && g.instanceCount > 1 && Number.isFinite(g.instanceCount)) { const n = g.instanceCount; g.instanceCount = 1; undo.push(() => { g.instanceCount = n; }); }
    if (several.has(g)) { const was = g.groups; g.groups = was.map((q) => ({ ...q, count: Math.min(3, q.count) })); undo.push(() => { g.groups = was; }); }
    else if (g.drawRange.count > 3) { const r = g.drawRange, n = r.count; r.count = 3; undo.push(() => { r.count = n; }); }
  }
}

// roots: the scenes; draw(): one whole frame of the game
export function everythingOnce(roots, draw) {
  const undo = [], all = [];
  for (const root of roots) root.traverse((o) => { all.push(o);
    if (!o.visible) { undo.push(() => { o.visible = false; }); o.visible = true; }
    if (o.frustumCulled && !o.isCopies) { undo.push(() => { o.frustumCulled = true; }); o.frustumCulled = false; }
    if (o.isInstancedMesh && o.count === 0) { undo.push(() => { o.count = 0; }); o.count = 1; }
    const g = o.geometry; if (g && g.isInstancedBufferGeometry && g.instanceCount === 0) { undo.push(() => { g.instanceCount = 0; }); g.instanceCount = 1; }
    if (g && g.drawRange.count === 0) { undo.push(() => { g.drawRange.count = 0; }); g.drawRange.count = 3; }
  });
  little(all, undo); WARM.on = true;
  try { draw(); } finally { WARM.on = false; for (const f of undo.reverse()) f(); }
}

// The same for one thing alone (another car, once it is put together): the rest of the scene has been drawn before and is left out of these frames. Drawing the whole
// world again for it was 155 million triangles, seconds on a laptop's own chip (Dec 26)
export function onlyOnce(scene, thing, draw) {
  const mine = new Set(), was = new Map(); thing.traverse((o) => mine.add(o)); scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !mine.has(o)) { was.set(o, o.layers.mask); o.layers.mask = 0; } });
  try { everythingOnce([thing], draw); } finally { for (const [o, m] of was) o.layers.mask = m; }
}

// The same, a little at a time, before the first frame (engine/breath.js): drawn all at once, everything's first picture was one long stop. only: just this thing's
// parts (the car's), which need not be in the scene yet. draw(): the scene as it is now, once. Things that are drawn alike go together, about `weight` corners to a picture.
export async function bitByBit(scene, draw, { only = null, weight = 60000, stop = () => false } = {}) {
  const all = [], isDrawn = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite; const alone = only && only.parent !== scene ? [only] : []; for (const r of [scene, ...alone]) r.traverse((o) => { if (isDrawn(o) && !(o.parent && o.parent.isScene && o.name === 'sky')) all.push(o); });
  const kind = (o) => [].concat(o.material).map((m) => m.id).join(); all.sort((a, b) => (kind(a) < kind(b) ? -1 : kind(a) > kind(b) ? 1 : 0));
  const todo = only ? all.filter((o) => { for (let p = o; p; p = p.parent) if (p === only) return true; return false; }) : all;
  const there = new Set([...scene.children, ...alone]);      // (what comes into the scene meanwhile has not all it needs yet: the car is being put together. It has its own turn)
  for (let i = 0; i < todo.length && !stop();) {
    const part = new Set(); let n = 0; while (i < todo.length && (n < weight || !part.size)) { const o = todo[i++], g = o.geometry; part.add(o); n += 1500 + (g && !g.userData.sent ? (g.attributes.position ? g.attributes.position.count : 0) + (o.isInstancedMesh ? 16 * o.instanceMatrix.count / 8 : 0) : 0); if (g) g.userData.sent = true; }
    const layers = new Map(), undo = []; for (const o of all) if (!part.has(o)) { layers.set(o, o.layers.mask); o.layers.mask = 0; }
    for (const c of scene.children) if (c.visible && !there.has(c)) { c.visible = false; undo.push(() => { c.visible = true; }); }
    const seen = new Set(); for (const o of part) for (let p = o; p && p !== scene; p = p.parent) { if (seen.has(p)) break; seen.add(p); if (!p.visible) { p.visible = true; undo.push(() => { p.visible = false; }); } }
    for (const o of part) { if (o.frustumCulled && !o.isCopies) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); } if (o.isInstancedMesh && !o.count) { o.count = 1; undo.push(() => { o.count = 0; }); }
      const g = o.geometry; if (g && g.isInstancedBufferGeometry && !g.instanceCount) { g.instanceCount = 1; undo.push(() => { g.instanceCount = 0; }); } if (g && !g.drawRange.count) { g.drawRange.count = 3; undo.push(() => { g.drawRange.count = 0; }); } }
    little(part, undo); for (const r of alone) scene.add(r); WARM.on = true;
    try { draw(); } catch (e) { console.warn('warming up:', e); } finally { WARM.on = false; for (const r of alone) scene.remove(r); for (const f of undo.reverse()) f(); for (const [o, m] of layers) o.layers.mask = m; }
    await breathe();
  }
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
