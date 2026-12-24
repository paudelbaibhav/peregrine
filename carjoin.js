// The car drawn in a few pieces instead of 222 (Dec 22, the optimization round). Blender's file has a node for every seat rail
// and door pull, and each was its own draw, up to five times a frame (1,119 of the frame's 1,500 draws were the car). Here,
// once, as it loads: everything of one material that moves together (the body; each wheel; each brake) becomes one mesh.
// Kept apart: see-through parts (three.js draws those far to near, piece by piece), and the parts others look for by name.
import { breathe, due } from './engine/breath.js';
import * as THREE from 'three';

// main.js, post.js and carview.js move or read these nodes
const MOVES = /^(Car_Body|Wheel_(FL|FR|RL|RR)(_(Spin|Steer))?|Steer_Wheel|Gear_(Lever|Boot)|Handbrake|Pedal_(Clutch|Brake|Throttle)|Needle_(Rpm|Speed|Temp|Fuel)|Horn_Pad|Stalk_[LR]|Button_(Hazard|Dome|Window)|Sabre_Wiper_[LR])$/;
const NAMED = /Exhaust|Windscreen/;                                    // main.js (smoke), carlook.js (drops on the glass)

// the names from the part a mesh moves with down to the mesh itself: 'Sabre_Bumper_Front/Sabre_Grille/Sabre_Grille_1'
export const pathOf = (o, home) => { const n = []; for (let q = o; q && q !== home; q = q.parent) n.unshift(q.name); return n.join('/'); };

export async function joinCar(model) {
  model.updateMatrixWorld(true);
  const groups = new Map();
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.transparent || NAMED.test(o.name) || MOVES.test(o.name) || o.isSkinnedMesh || o.children.length) return;
    let home = o.parent; while (home !== model && !MOVES.test(home.name)) { if (NAMED.test(home.name)) return; home = home.parent; }
    const k = home.uuid + '|' + o.material.uuid; (groups.get(k) || groups.set(k, { home, material: o.material, list: [] }).get(k)).list.push(o);
  });
  let before = 0, after = 0;
  for (const { home, material, list } of groups.values()) {
    before += list.length; after++; if (list.length < 2) continue; if (due()) await breathe();
    const useUv = Object.values(material).some((v) => v && v.isTexture);                    // (no texture: the picture coordinates aren't needed)
    let nv = 0, ni = 0; for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const P = new Float32Array(3 * nv), N = new Float32Array(3 * nv), T = useUv ? new Float32Array(2 * nv) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const inv = home.matrixWorld.clone().invert(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3(), pieces = []; let a = 0, b = 0;
    for (const o of list) {
      M.multiplyMatrices(inv, o.matrixWorld); NM.getNormalMatrix(M); const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, flip = M.determinant() < 0;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, 3 * (a + i));
        if (n) v.fromBufferAttribute(n, i).applyMatrix3(NM).normalize().toArray(N, 3 * (a + i));
        if (T && uv) { T[2 * (a + i)] = uv.getX(i); T[2 * (a + i) + 1] = uv.getY(i); }
      }
      const c = g.index ? g.index.count : p.count, at = (i) => (g.index ? g.index.getX(i) : i);
      pieces.push({ path: pathOf(o, home), v0: a, vn: p.count, i0: b, in: c });
      for (let i = 0; i < c; i += 3) { I[b++] = a + at(i); I[b++] = a + at(i + (flip ? 2 : 1)); I[b++] = a + at(i + (flip ? 1 : 2)); }
      a += p.count;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (T) geo.setAttribute('uv', new THREE.BufferAttribute(T, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(geo, material); m.name = 'car-' + (material.name || 'part'); m.castShadow = list.some((o) => o.castShadow); m.receiveShadow = list.some((o) => o.receiveShadow); m.userData.pieces = pieces;      // (which points and triangles were which part: damageview.js bends and loses them one by one)
    for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
    home.add(m);
  }
  // nodes with nothing left under them
  const empty = []; model.traverse((o) => { if (!o.children.length && !o.isMesh && !MOVES.test(o.name) && o !== model) empty.push(o); }); for (const o of empty) o.removeFromParent();
  return { before, after };
}
