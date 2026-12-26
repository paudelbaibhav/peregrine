// The car is some 70 things with a paint each, and three views of a frame ask only for its shape: its shadow, the corner shade's depth, and the mask that
// keeps it sharp. They drew all 70 again each time, 250 draws a frame. Here its shape is one thing: every corner of every part in one list, each with the
// number of its part, and one place in space a part, so wheels, wheel, levers and doors still move by themselves. One draw a view, the same picture.
//
// A part that a crash has bent is drawn by itself again until it is mended (its corners change; the list here stays as it was made).
import * as THREE from 'three';
import { nearShadow, WARM } from '../cull.js';

export const SHELL = { shadow: 7, corner: 8, mask: 9 };      // layers: each view sees only its own
const ROWS = 3;      // of a part's 4 x 4 numbers (the last row is always 0 0 0 1)
const ROOM = 96;     // the shader has places for this many parts, whichever car it is: with its own number each car needed five shaders of its own (more parts: twice the room)

const VERT = (n, more = '', out = '') => `
attribute float aPart; uniform vec4 csAt[ ${n * ROWS} ]; ${more}
void main() { int k = int( aPart + 0.5 ) * ${ROWS}; vec4 p = vec4( position, 1.0 ), v = vec4( dot( csAt[ k ], p ), dot( csAt[ k + 1 ], p ), dot( csAt[ k + 2 ], p ), 1.0 ); ${out} gl_Position = projectionMatrix * v; }`;

// skip: what the corner shade leaves out; wheelOf(mesh): 1 to 4 on a wheel, else 0 (post.js). returns null where a card holds too few numbers
export function createCarShell({ renderer, model, skip = [], wheelOf = () => 0, maskFrag, shadow }) {
  const out = new Set(skip), parts = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || !o.geometry.attributes.position || o.geometry.morphAttributes.position) return; const m = o.material;
    const see = m.transparent, cut = m.alphaTest > 0 || m.alphaToCoverage || m.alphaMap || m.displacementMap; let hidden = false, seen = true; for (let p = o; p && p !== model; p = p.parent) { if (out.has(p)) hidden = true; if (!p.visible) seen = false; }
    if (!seen) return;      // (what only a crash brings out: drawn by itself then)
    const casts = o.castShadow && !cut && !(m.wireframe || m.clippingPlanes), shade = !hidden && o.layers.isEnabled(0) && !(o.userData.corner), mask = o.layers.isEnabled(5); if (!casts && !shade && !mask) return;
    parts.push({ o, m, casts, shade, mask, see, wheel: wheelOf(o), two: (m.shadowSide ?? null) === THREE.DoubleSide || ((m.shadowSide ?? null) === null && m.side === THREE.DoubleSide), start: o.geometry.drawRange.start, count: o.geometry.drawRange.count, in: true });
  });
  const n = parts.length, room = renderer.capabilities.maxVertexUniforms; if (!n || room < n * ROWS + 24) return null;
  let N = ROOM; while (N < n) N *= 2; if (room < N * ROWS + N + 24) N = n;

  // the corners, only those in use, and four lists of triangles over them
  let nv = 0; for (const p of parts) { const G = p.o.geometry, I = G.index, total = I ? I.count : G.attributes.position.count, from = p.start, to = Math.min(total, from + p.count), at = new Map(), T = new Uint32Array(to - from); for (let i = from; i < to; i++) { const v = I ? I.getX(i) : i; let k = at.get(v); if (k === undefined) at.set(v, (k = nv + at.size)); T[i - from] = k; } p.T = T; p.v = at; nv += at.size; if (p.o.matrixWorld.determinant() < 0) for (let i = 0; i < T.length; i += 3) { const t = T[i]; T[i] = T[i + 1]; T[i + 1] = t; } }      // (a mirrored part: its triangles turn the other way)
  const pos = new Float32Array(nv * 3), num = new Uint8Array(nv), v3 = new THREE.Vector3(); let k = 0;
  parts.forEach((p, i) => { const P = p.o.geometry.attributes.position; for (const v of p.v.keys()) { v3.fromBufferAttribute(P, v); pos[3 * k] = v3.x; pos[3 * k + 1] = v3.y; pos[3 * k + 2] = v3.z; num[k++] = i; } p.v = null; });
  const position = new THREE.BufferAttribute(pos, 3), aPart = new THREE.BufferAttribute(num, 1), ball = new THREE.Sphere(new THREE.Vector3(), 9);
  const shape = (want) => { const L = parts.filter(want), I = new Uint32Array(L.reduce((s, p) => s + p.T.length, 0)); let o = 0; for (const p of L) { I.set(p.T, o); o += p.T.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', position); g.setAttribute('aPart', aPart); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = ball; return I.length ? g : null; };

  const csAt = { value: Array.from({ length: N * ROWS }, () => new THREE.Vector4(0, 0, 0, 0)) }, csWheel = { value: Array.from({ length: N }, (_, i) => (i < n ? parts[i].wheel : 0)) }, M = new THREE.Matrix4();
  const place = (cam, mat) => { parts.forEach((p, i) => { const a = csAt.value, r = i * ROWS; if (!p.in || !p.seen) { a[r].set(0, 0, 0, 0); a[r + 1].set(0, 0, 0, 0); a[r + 2].set(0, 0, 0, 1e4); return; } const e = M.multiplyMatrices(cam.matrixWorldInverse, p.o.matrixWorld).elements; for (let j = 0; j < ROWS; j++) a[r + j].set(e[j], e[4 + j], e[8 + j], e[12 + j]); }); mat.uniformsNeedUpdate = true; };
  const flat = (o) => ({ uniforms: { csAt }, vertexShader: VERT(N), fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }', ...o }), group = new THREE.Group(); group.name = 'car-shell'; group.updateMatrixWorld = () => {};      // (its parts bring their own places)
  const add = (name, g, layer, mat, depth) => { if (!g) return null; const m = new THREE.Mesh(g, mat); m.name = name; m.layers.set(layer); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; if (depth) { m.castShadow = true; m.customDepthMaterial = depth; m.onBeforeShadow = (r, o, c, sc) => place(sc, depth); nearShadow(m); } else m.onBeforeRender = (r, s, c) => place(c, mat); group.add(m); return m; };
  const none = (side) => { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); m.shadowSide = side; return m; }, L = [];
  for (const [two, side] of [[true, THREE.DoubleSide], [false, THREE.BackSide]]) L.push(add('car-shell-shadow', shape((p) => p.casts && p.two === two), SHELL.shadow, none(side), new THREE.ShaderMaterial(flat())));
  const cornerMat = new THREE.ShaderMaterial(flat({ colorWrite: false, side: THREE.DoubleSide })); cornerMat.allowOverride = false; L.push(add('car-shell-corner', shape((p) => p.shade && !p.see), SHELL.corner, cornerMat));
  const maskMat = new THREE.ShaderMaterial({ uniforms: { csAt, csWheel }, vertexShader: VERT(N, `uniform float csWheel[ ${N} ]; varying float vD, vWheel;`, `vD = -v.z; vWheel = csWheel[ k / ${ROWS} ];`), fragmentShader: maskFrag }); maskMat.allowOverride = false; L.push(add('car-shell-mask', shape((p) => p.mask), SHELL.mask, maskMat));
  model.add(group); for (const p of parts) p.T = null; if (shadow) shadow.camera.layers.enable(SHELL.shadow);

  const st = { parts: n, points: nv, own: 0 };
  function give(p, on) { p.in = on; if (p.casts) p.o.castShadow = !on; if (p.mask) p.o.layers[on ? 'disable' : 'enable'](5); }
  for (const p of parts) give(p, true);
  return { st, group, parts, meshes: L.filter(Boolean),
    // what the corner shade must not draw a second time
    hide(on) { for (const p of parts) if (p.in && p.shade && !p.see) { if (on) { p.was = p.o.visible; p.o.visible = false; } else p.o.visible = p.was; } },
    // every frame, once all is in its place: which parts show, which are bent
    step() { st.own = 0; ball.center.setFromMatrixPosition(model.matrixWorld);
      for (const p of parts) { const r = p.o.geometry.drawRange, whole = WARM.on ? p.in : r.start === p.start && r.count === p.count; if (whole !== p.in) give(p, whole); if (!p.in) st.own++; let q = p.o, v = true; while (q && q !== model) { if (!q.visible) { v = false; break; } q = q.parent; } p.seen = v; } } };
}
