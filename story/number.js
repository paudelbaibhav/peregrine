// A race number on a car (Dec 27, the new story: number seven): a white disc with a figure in it, on both doors and on the roof. It lies on the car's own skin: it takes the painted pieces that are there, with their own
// places and only the way the picture lies on them is new, so a door that is bent in a crash bends its number too, and no file of a car changes.
//   numberOn(model, '7')                                            the disc and the figure, for a race
//   numberOn(model, '7', { strength: 0.2, disc: false })           only the figure, faint, as it shows through a later paint (the workshop in part two)
//   numberOn(model, null)                                           none
// model: a car that is ready to be drawn (main.js dress, or a car of light has none). Only the look, the physics never reads it.
import * as THREE from 'three';

export const PLACES = { door: { x: 0.10, y: 0.585, r: 0.245 }, roof: { x: -0.42, r: 0.30 } };      // m from the car's middle; r: half as wide as the disc is
const pictures = new Map();
export function numberPicture(text, { colour = '#0b0b0c', disc = '#f2f1ea' } = {}) {
  const k = `${text}|${colour}|${disc}`; if (pictures.has(k)) return pictures.get(k);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.clearRect(0, 0, N, N);
  if (disc) { x.fillStyle = disc; x.beginPath(); x.arc(N / 2, N / 2, N * 0.485, 0, 7); x.fill(); }
  x.fillStyle = colour; x.strokeStyle = colour; const s = String(text);
  if (s === '7') { x.beginPath(); for (const [a, b] of [[0.27, 0.2], [0.74, 0.2], [0.74, 0.315], [0.515, 0.82], [0.365, 0.82], [0.585, 0.33], [0.27, 0.33]]) x.lineTo(a * N, b * N); x.closePath(); x.fill(); }      // (drawn, not written: the same one on every computer)
  else { x.font = `bold ${Math.round(N * (s.length > 1 ? 0.52 : 0.7))}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, N / 2, N * 0.53); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; pictures.set(k, t); return t;
}
const worn = new WeakMap();      // model -> { key, meshes }
export function numberOn(model, text, { strength = 1, colour = '#0b0b0c', disc = '#f2f1ea', places = PLACES } = {}) {
  if (!model) return []; const was = worn.get(model), key = text == null ? '' : `${text}|${strength}|${colour}|${disc}`; if (was && was.key === key) return was.meshes;
  if (was) for (const m of was.meshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } worn.delete(model); if (text == null) return [];
  const body = model.getObjectByName('Car_Body') || model, solid = strength >= 1, meshes = [], V = new THREE.Vector3(), M = new THREE.Matrix4(); model.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert(), found = [];
  body.traverse((o) => { if (o.isMesh && !o.userData.number && /_Paint$/.test([].concat(o.material)[0].name)) found.push(o); });
  for (const o of found) {
    const P = o.geometry.attributes.position, I = o.geometry.index, n = P.count, X = new Float32Array(3 * n), uv = new Float32Array(2 * n).fill(-9), out = []; M.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < n; i++) V.fromBufferAttribute(P, i).applyMatrix4(M).toArray(X, 3 * i);
    const c = I ? I.count : n, at = (i) => (I ? I.getX(i) : i), d = places.door, f = places.roof;
    for (let i = 0; i < c; i += 3) {
      const [a, b, e] = [at(i), at(i + 1), at(i + 2)], A = 3 * a, B = 3 * b, E = 3 * e, ux = X[B] - X[A], uy = X[B + 1] - X[A + 1], uz = X[B + 2] - X[A + 2], vx = X[E] - X[A], vy = X[E + 1] - X[A + 1], vz = X[E + 2] - X[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      const x0 = Math.min(X[A], X[B], X[E]), x1 = Math.max(X[A], X[B], X[E]), y0 = Math.min(X[A + 1], X[B + 1], X[E + 1]), y1 = Math.max(X[A + 1], X[B + 1], X[E + 1]), z = (X[A + 2] + X[B + 2] + X[E + 2]) / 3; let lay = null;
      if (d && Math.abs(nz) / l > 0.55 && nz * z > 0 && Math.abs(z) > 0.62 && x1 > d.x - d.r && x0 < d.x + d.r && y1 > d.y - d.r && y0 < d.y + d.r) { const s = Math.sign(z); lay = (q) => [(s * (X[q] - d.x)) / (2 * d.r) + 0.5, (X[q + 1] - d.y) / (2 * d.r) + 0.5]; }      // (read from outside: the front of the car is to the right on its right side, to the left on its left one)
      else if (f && ny / l > 0.8 && y0 > 1.12 && Math.abs(z) < f.r && x1 > f.x - f.r && x0 < f.x + f.r) lay = (q) => [X[q + 2] / (2 * f.r) + 0.5, (X[q] - f.x) / (2 * f.r) + 0.5];      // (read from behind and above)
      if (lay) for (const q of [a, b, e]) { [uv[2 * q], uv[2 * q + 1]] = lay(3 * q); out.push(q); }
    }
    if (!out.length) continue; const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, o.geometry.attributes[k]); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(out), 1) : new THREE.BufferAttribute(new Uint16Array(out), 1)); g.boundingSphere = o.geometry.boundingSphere;
    const m = new THREE.MeshStandardMaterial({ map: numberPicture(text, { colour, disc }), roughness: 0.35, metalness: 0, transparent: !solid, opacity: solid ? 1 : strength, alphaTest: solid ? 0.5 : 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.name = 'story-number'; m.blending = solid ? THREE.NoBlending : THREE.NormalBlending; m.depthWrite = solid;
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += objectNormal * 0.004;'); };      // (over the stripe and the trim that lie on the door)
    const q = new THREE.Mesh(g, m); q.name = 'story-number'; q.userData.number = true; q.receiveShadow = true; q.castShadow = false; q.frustumCulled = o.frustumCulled; q.layers.mask = o.layers.mask; o.add(q); q.updateMatrixWorld(true); meshes.push(q);
  }
  worn.set(model, { key, meshes }); return meshes;
}
export default numberOn;
