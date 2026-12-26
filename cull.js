// Only what a view can see is sent to the graphics card (Dec 22, the optimization round).
//
// The world is drawn up to five times a frame: the depth for the soft corner shade (ssao.js), the main picture, the sun's
// two shadow maps, and one side of the car's reflection. three.js skips a mesh that is out of a view, but only whole
// meshes, and the land was one mesh of 336,000 triangles, and every fern round the car one mesh too, so nearly everything
// was drawn five times, behind the camera as well. Two fixes:
//   splitMesh     a big still mesh becomes tiles (the same points, only its triangle list cut up), each skipped on its own
//   Copies        an instanced mesh keeps, for each view, only the copies in it. The sun's shadow maps get meshes of their
//                 own, one for each map, so they can use a lighter version of the model
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';
import { createSpots } from './engine/spots.js';
// what stands nearer to the eye than this can't throw its shadow into the second shadow map: that one begins about 88 m out with shadows to 380 m, sooner where they end sooner (scenery.js)
export const SECOND = SCENE.light.range < 380 ? 0.1 * SCENE.light.range : 45;

// ---------------------------------------------------------------- tiles
// size: the tile's side in metres (plan). The tiles take the mesh's name and place; returns them.
export function splitMesh(mesh, size = 200) {
  const geo = mesh.geometry, P = geo.attributes.position, src = geo.index ? geo.index.array : null, n = src ? src.length : P.count;
  if (Array.isArray(mesh.material) || !n) return [mesh];
  const cells = new Map(), at = (i) => (src ? src[i] : i);
  mesh.updateMatrixWorld(true); const e = mesh.matrixWorld.elements;
  for (let i = 0; i < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2), x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3, z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
    const k = Math.floor((e[0] * x + e[4] * y + e[8] * z + e[12]) / size) + ',' + Math.floor((e[2] * x + e[6] * y + e[10] * z + e[14]) / size);
    let L = cells.get(k); if (!L) cells.set(k, (L = [])); L.push(a, b, c);
  }
  if (cells.size < 2) return [mesh];
  const parent = mesh.parent, out = [], v = new THREE.Vector3();
  for (const L of cells.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);        // (one copy of the points on the card)
    g.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(L) : new Uint16Array(L), 1));
    const box = new THREE.Box3(); for (const i of L) box.expandByPoint(v.fromBufferAttribute(P, i)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mesh.material); m.name = mesh.name; m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; m.layers.mask = mesh.layers.mask; m.visible = mesh.visible; m.userData = mesh.userData;
    m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
    if (parent) parent.add(m); out.push(m);
  }
  if (parent) parent.remove(mesh);
  return out;
}

// ---------------------------------------------------------------- copies
// which view is being drawn: the sun's shadow maps are told apart from the rest, and from each other, by watching three.js
const NOW = { shadow: false, map: -1, key: 0 };
// while the game loads everything is drawn once, in view or not (warmup.js): an empty set then shows one copy, of no size
export const WARM = { on: false };
export function watchShadows(renderer) {
  const was = renderer.shadowMap.render;
  renderer.shadowMap.render = function (...a) {
    NOW.shadow = true; NOW.map = -1; NOW.key = NaN; for (const o of OUT) o.visible = true;
    try { return was.apply(this, a); } finally { NOW.shadow = false; for (const o of OUT) o.visible = false; }
  };
}
// a set of copies with none in view was still set up like any other draw, 50 to 65 times a frame, and then drew nothing: left out before that
export function skipEmpty(renderer) {
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) { if (object.isInstancedMesh ? object.count === 0 : geometry.isInstancedBufferGeometry && geometry.instanceCount === 0) return; draw.call(this, camera, scene, geometry, material, object, group); };
}
// draws with `thing` left out of the picture, while it still throws its shadow (the car, seen from its own bumper)
const OUT = new Set();
export function without(thing, draw) { if (!thing || !thing.visible) return draw(); OUT.add(thing); thing.visible = false; try { return draw(); } finally { OUT.delete(thing); thing.visible = true; } }
const keyOf = (f) => { let h = 0; for (const p of f.planes) h = h * 1.7 + p.constant + 13 * p.normal.x + 7 * p.normal.y + 3 * p.normal.z; return h; };
// the two shadow maps come one after the other, each with its own view
function mapOf(key) { if (key !== NOW.key) { NOW.key = key; NOW.map++; } return NOW.map; }

export const inShadow = () => NOW.shadow || WARM.on;      // (skyline.js)
// two shapes of one thing: `fine` throws the shadows close by, `plain` those of the second map, wherever each of them stands in the picture. show(near): which of the two is seen
export function shadowPair(fine, plain) {
  let near = true; const wasF = fine.intersectsFrustum, wasP = plain.intersectsFrustum;
  fine.intersectsFrustum = function (f) { return (WARM.on || (NOW.shadow ? mapOf(keyOf(f)) < 1 : near)) && wasF.call(this, f); }; plain.intersectsFrustum = function (f) { return (WARM.on || (NOW.shadow ? mapOf(keyOf(f)) > 0 : !near)) && wasP.call(this, f); };
  return (v) => { near = v; };
}
const FAR_AWAY = new THREE.Sphere(new THREE.Vector3(), 1e9);
// Copies of one thing: `count` of them at the matrices in `mat` (Float32Array, 16 each), with a colour and a fade each if
// the thing has them. Whoever moves them writes these arrays, sets count, then calls changed().
//   ball: { center: Vector3, radius } round the model, in its own space; room: metres added (a tree sways)
export class Copies {
  constructor({ mat, col = null, fade = null, ball, room = 0 }) { Object.assign(this, { mat, col, fade, ball, room, count: 0, version: 0, seen: -1 }); this.balls = new Float32Array(mat.length / 4); this.slots = []; }
  // one more copy at matrix m (a Matrix4), with a colour if they have one
  add(m, colour = null) { if (this.count * 16 >= this.mat.length) return false; m.toArray(this.mat, 16 * this.count); if (colour && this.col) colour.toArray(this.col, 3 * this.count); this.count++; return true; }
  changed(count = this.count) { this.count = count; this.version++; }
  // the world sphere of each copy
  spheres() {
    if (this.seen === this.version) return; this.seen = this.version;
    const { mat: M, balls: B, ball: { center: c, radius: r } } = this;
    for (let i = 0, o = 0, b = 0; i < this.count; i++, o += 16, b += 4) {
      const sx = M[o] * M[o] + M[o + 1] * M[o + 1] + M[o + 2] * M[o + 2], sy = M[o + 4] * M[o + 4] + M[o + 5] * M[o + 5] + M[o + 6] * M[o + 6], sz = M[o + 8] * M[o + 8] + M[o + 9] * M[o + 9] + M[o + 10] * M[o + 10];
      B[b] = M[o] * c.x + M[o + 4] * c.y + M[o + 8] * c.z + M[o + 12]; B[b + 1] = M[o + 1] * c.x + M[o + 5] * c.y + M[o + 9] * c.z + M[o + 13]; B[b + 2] = M[o + 2] * c.x + M[o + 6] * c.y + M[o + 10] * c.z + M[o + 14];
      B[b + 3] = r * Math.sqrt(Math.max(sx, sy, sz)) + this.room;
    }
  }
  // the copies in a view, packed; near, reach, eye: leave out those nearer to the eye than near (the second shadow map) or past reach
  into(slot, frustum, near = 0, eye = null, reach = 0) {
    const n2 = near * near, r2 = reach * reach;
    this.spheres(); const B = this.balls, p = frustum.planes, { mat, col, fade } = this; let n = 0;
    for (let i = 0, b = 0; i < this.count && n < slot.max; i++, b += 4) {
      const x = B[b], y = B[b + 1], z = B[b + 2], r = -B[b + 3]; let seen = true;
      for (let k = 0; k < 6; k++) { const q = p[k], v = q.normal; if (v.x * x + v.y * y + v.z * z + q.constant < r) { seen = false; break; } }
      if (!seen) continue;
      if (eye) { const ex = x - eye.x, ez = z - eye.z, d2 = ex * ex + ez * ez; if (d2 < n2 || (r2 && d2 > r2)) continue; }
      const m = slot.mat.array, o = 16 * i, d = 16 * n; for (let k = 0; k < 16; k++) m[d + k] = mat[o + k];
      if (slot.col) { const c = slot.col.array; c[3 * n] = col[3 * i]; c[3 * n + 1] = col[3 * i + 1]; c[3 * n + 2] = col[3 * i + 2]; }
      if (slot.fade) { const f = slot.fade.array; f[2 * n] = fade[2 * i]; f[2 * n + 1] = fade[2 * i + 1]; }
      n++; if (WARM.on) break;      // (one is enough to get everything ready: warmup.js)
    }
    if (WARM.on && !n) { slot.mat.array.fill(0, 0, 16); n = 1; }
    slot.n = n; for (const a of [slot.mat, slot.col, slot.fade]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; }
    return slot;
  }
  makeSlot(max, colour = true) { const A = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(k * max), k); a.setUsage(THREE.DynamicDrawUsage); return a; }; return { max, n: 0, key: NaN, version: -1, mat: A(16), col: colour && this.col ? A(3) : null, fade: colour && this.fade ? A(2) : null }; }
  // the copies in this view (worked out once for all the meshes that share them)
  view(frustum) {
    const key = keyOf(frustum); let s = this.slots.find((q) => q.key === key && q.version === this.version); if (s) return s;
    if (this.slots.length < 3) this.slots.push(this.makeSlot(this.mat.length / 16)); s = this.slots.shift(); this.slots.push(s);      // (the three views of a frame: the corner shade's, the camera's and the reflection's)
    s.key = WARM.on ? NaN : key; s.version = this.version; return this.into(s, frustum);
  }
}
// meshes: InstancedMeshes that show these copies (a tree's leaves and trunk). A mesh's own arrays are no longer used.
export function showCopies(copies, meshes) {
  for (const m of meshes) {
    m.frustumCulled = true; m.boundingSphere = FAR_AWAY; m.count = 0; m.isCopies = true;
    m.intersectsFrustum = function (f) {
      if (NOW.shadow || (!copies.count && !WARM.on)) return false;
      const s = copies.view(f); this.instanceMatrix = s.mat; if (this.instanceColor) this.instanceColor = s.col; if (s.fade && this.geometry.attributes.pgFade) this.geometry.attributes.pgFade = s.fade; this.count = s.n; return s.n > 0;
    };
  }
}
// for an instanced mesh of its own (stones, ferns, posts): its copies, and its shadows. shadow: a lighter model for the second map,
// and for the first too if `soft` (leaves; a stone's near shadow comes from the stone itself, or a lighter one's corners would
// poke through its faces and darken them)
export function meshCopies(mesh, { scene = null, camera = null, shadow = null, soft = false, room = 0 } = {}) {
  const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  const c = new Copies({ mat: mesh.instanceMatrix.array, col: mesh.instanceColor ? mesh.instanceColor.array : null, ball: g.boundingSphere, room });
  if (mesh.castShadow && scene) shadowCopies(c, [[(soft && shadow) || g, mesh.material]], { far: [[shadow || g, mesh.material]], scene, camera, name: mesh.name + '-shadow' });
  mesh.castShadow = false; c.changed(mesh.count); showCopies(c, [mesh]); return c;
}
// the same for things that stand all along the road (its posts): only those within reach are kept ready. -> update(x, y) with the camera's place
export function alongCopies(mesh, reach, room) {
  const all = mesh.instanceMatrix.array.slice(), n = mesh.count, spots = createSpots(Array.from({ length: n }, (_, k) => k), (k) => [all[16 * k + 12], -all[16 * k + 14]], 128), most = spots.most(reach + ALONG);
  if (most < n) { mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16 * most), 16); mesh.count = 0; }
  const c = meshCopies(mesh, room); let lx = Infinity, ly = Infinity;
  return (x, y) => { if (most >= n || Math.hypot(x - lx, y - ly) < ALONG) return; lx = x; ly = y; let k = 0; for (const q of spots.near(x, y, reach + ALONG)) { if (k >= most) break; c.mat.set(all.subarray(16 * q, 16 * q + 16), 16 * k++); } c.changed(k); };
}
const ALONG = 64;      // m between two looks
// what is always near the camera (the car) is left out of the second shadow map, which begins 88 m away
export function nearShadow(mesh) { const was = mesh.intersectsFrustum; mesh.intersectsFrustum = function (f) { return NOW.shadow && mapOf(keyOf(f)) > 0 && !WARM.on ? false : was.call(this, f); }; }
// The same copies in the sun's shadow maps, as `parts` ([geometry, material]: a lighter version of the model will do); far: the parts for the
// second map, whose shadows fall about 90 m away and more.
//   reach: past this many metres a copy throws none (0: no limit); second: the nearest a copy may be to count for the second map
//   (that map begins about 90 m out: what stands close by can't throw its shadow there)
export function shadowCopies(copies, parts, { scene, camera, name, second = SECOND, max = null, far = parts, reach = 0 }) {
  const out = [];
  for (const map of [0, 1]) {
    const slot = copies.makeSlot(max || copies.mat.length / 16, false); let stamp = NaN;
    for (const [geometry, material] of map ? far : parts) {
      const m = new THREE.InstancedMesh(geometry, material, 1); m.instanceMatrix = slot.mat; m.count = 0; m.name = name; m.castShadow = true; m.receiveShadow = false; m.boundingSphere = FAR_AWAY; m.matrixAutoUpdate = false; m.isCopies = true;
      m.intersectsFrustum = function (f) {
        if (!NOW.shadow || (!copies.count && !WARM.on)) return false; const key = keyOf(f); if (mapOf(key) !== map && !WARM.on) return false;
        if (stamp !== key || slot.version !== copies.version) { stamp = WARM.on ? NaN : key; slot.version = copies.version; copies.into(slot, f, map ? second : 0, camera.position, reach); }
        this.count = slot.n; return slot.n > 0;
      };
      scene.add(m); out.push(m);
    }
  }
  return out;
}
