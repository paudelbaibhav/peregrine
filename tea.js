// The tea gardens of the western hills (Dec 25), after the photos of Kanyam: hills wholly covered in low hedges that run in rows along the slope, plucked
// flat, the young leaves yellow-green on top and the old ones dark below; pale footpaths between.
// tools/world/tea.py lays them out (worlds/bhaktapur/tea.bin); tools/world/tea_leaves.py painted the leaves (tea/). Two things are drawn:
//   the hedges   real ones round the camera, in one draw: every piece two bushes long, a finer shape close by
//   the leaves   what stands out of the nearest ones, picture by picture (tea/sprigs.webp, tools/world/tea_sprigs.py): young shoots over the plucked top, old leaves out of the sides, bare stems, dark soil with fallen leaves
//   the cloth    from where they end to as far as you see: a sheet over the ground at a bush's height, on which the same rows are painted
// Both read the same field of rows, so a row goes on from the one to the other.
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';
import { openFile } from './engine/files.js';
import { inflateBrowser } from './pngread.js';
import { TREE_WIND } from './vegetation.js';
import { TEA, readTea, headOf } from './teafield.js';
import { squeezePicture } from './engine/modelpics.js';
import { keepLeaves } from './leafcut.js';

// the hedges by bucket: where each stands, which way it runs, how long
function buckets(T) {
  const B = TEA.bucket, per = T.sq / B, W = T.nsx * per, map = new Map(); let k = 0;
  for (let s = 0; s < T.count.length; s++) { const sx = (s % T.nsx) * T.sq, sy = Math.floor(s / T.nsx) * T.sq; for (let c = 0; c < T.count[s]; c++, k++) { const x = sx + T.px[k] / 4095 * T.sq, y = sy + T.py[k] / 4095 * T.sq, id = Math.floor(y / B) * W + Math.floor(x / B); let b = map.get(id); if (!b) map.set(id, b = { x: T.x + (id % W + 0.5) * B, y: T.y + (Math.floor(id / W) + 0.5) * B, at: [], data: null }); b.at.push(x + T.x, y + T.y, T.an[k] / 256 * Math.PI, T.len[k] / 50); } }
  return [...map.values()];
}

// ---------------------------------------------------------------- a hedge: a rounded body along x, its waist drawn in between two bushes
function hedge(rings, side) {      // rings: [where along it, how full]; side: points from the ground over the top to the ground
  const pos = [], nrm = [], idx = [], P = Array.from({ length: side }, (_, i) => { const a = Math.PI * i / (side - 1), c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.72, s ** 0.62, c, s]; });
  for (const [x, f] of rings) for (const [z, y, nz, ny] of P) { pos.push(x, y * (f < 0.1 ? 0.72 : 0.8 + 0.2 * f), z * f); const e = f < 0.1 ? 1 : f < 0.7 ? 0.6 : 0; nrm.push(Math.sign(x) * e, ny * (1 - 0.5 * e), nz * (1 - 0.7 * e)); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < side - 1; i++) { const a = r * side + i, b = a + 1, c = a + side, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g;
}
const NEAR_HEDGE = () => hedge([[-0.57, 0], [-0.565, 0.55], [-0.53, 0.8], [-0.42, 0.95], [-0.25, 1], [0, 0.82], [0.25, 1], [0.42, 0.95], [0.53, 0.8], [0.565, 0.55], [0.57, 0]], 9), FAR_HEDGE = () => hedge([[-0.58, 0.5], [-0.27, 1], [0, 0.86], [0.27, 1], [0.58, 0.5]], 5);

// what stands out of a hedge close by, a hundred small pictures of leaves on one piece: young shoots all over its plucked top, dark sprays out of its sides, bare stems under it, and its own dark soil with fallen leaves.
// Each corner knows the point of the body it grows from (position, normal) and how far it stands off it (teC: along the row, up or out, across; metres)
function sprigs(seed) {
  let h = seed; const r = () => (h = (h * 16807) % 2147483647) / 2147483647, pos = [], nrm = [], off = [], uv = [], idx = [];
  const quad = (p, n, c, tile) => { const k = pos.length / 3, u0 = (tile % 4) / 4, v0 = tile < 4 ? 0.5 : 0; for (let i = 0; i < 4; i++) { pos.push(...p); nrm.push(...n); off.push(...c[i]); uv.push(u0 + (i & 1 ? 0.2485 : 0.0015), v0 + (i & 2 ? 0.497 : 0.003)); } idx.push(k, k + 1, k + 3, k, k + 3, k + 2); };
  const body = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[s ** 0.62, Math.sign(c) * Math.abs(c) ** 0.72], [s, c]]; };
  const card = (x, a, w, tall, turn, tile, sink) => { const [[y, z], [ny, nz]] = body(a), o = Math.max(0.25, ny), l = Math.hypot(o, nz * 0.8), up = [0, o / l, nz * 0.8 / l], side = [Math.cos(turn), -Math.sin(turn) * up[2], Math.sin(turn) * up[1]], at = (i, j) => [0, 1, 2].map((q) => side[q] * w * (i - 0.5) + up[q] * (tall * j - sink)); quad([x, y, z], [0, ny, nz], [at(0, 0), at(1, 0), at(0, 1), at(1, 1)], tile); };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const w = 0.40 + 0.18 * r(); card(-0.54 + (i + 0.15 + 0.7 * r()) * 0.12, Math.PI * (0.17 + (j + 0.1 + 0.8 * r()) * 0.132), w, w * (0.72 + 0.2 * r()), Math.PI * r(), r() < 0.12 ? 3 : Math.floor(3 * r()), 0.09); }
  for (const s of [0, 1]) for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const w = 0.46 + 0.18 * r(), a = Math.PI * (0.035 + 0.065 * (j + r() * 0.7)); card(-0.54 + (i + r()) * 0.135, s ? Math.PI - a : a, w, w * 0.9, (r() - 0.5) * 1.5 + (r() < 0.5 ? Math.PI : 0), 4 + Math.floor(2 * r()), 0.20); }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = ((i % 3) - 1) * 0.36 + (r() - 0.5) * 0.2, y = 0.22 + 0.26 * Math.floor(i / 3) + 0.1 * r(), w = 0.36 + 0.14 * r(), t = (r() - 0.5) * 1.1, lean = 0.3 + 0.35 * r(); quad([s * 0.55, y, z], [s, 0.35, z], [0, 1, 2, 3].map((k) => { const a = ((k & 1) - 0.5) * w, u = k & 2 ? w * 0.9 : 0; return [s * (u * lean - 0.06) + a * Math.sin(t), u * 0.9 - 0.12, a * Math.cos(t)]; }), i < 6 ? 4 + (i & 1) : Math.floor(3 * r())); }
  for (let i = 0; i < 7; i++) { const x = -0.48 + i * 0.16 + 0.05 * r(), t = r() * 1.2 - 0.6, z = (r() - 0.5) * 0.7, w = 0.55; quad([x, 0, z], [0, 0.7, z * 2], [0, 1, 2, 3].map((k) => [Math.cos(t) * w * ((k & 1) - 0.5), k & 2 ? 0.52 : -0.06, Math.sin(t) * w * ((k & 1) - 0.5)]), 6); }
  quad([0, 0, 0], [0, 1, 0], [0, 1, 2, 3].map((k) => [k & 1 ? 1.15 : -1.15, 0.075, k & 2 ? -1.02 : 1.02]), 7);
  const g = new THREE.InstancedBufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['normal', nrm, 3], ['teC', off, 3], ['uv', uv, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(idx); return g;
}

const NOISE = `
float teHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float teNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(teHash(i), teHash(i + vec2(1, 0)), f.x), mix(teHash(i + vec2(0, 1)), teHash(i + vec2(1, 1)), f.x), f.y); }
// plots plucked last week are dark, the ones that wait for it yellow with new leaves; a dry one here and there
vec3 teTone(vec2 g) { float a = teNoise(g * 0.013 + 4.0) * 0.7 + teNoise(g * 0.05) * 0.3, b = teNoise(g * 0.23 + 9.0); vec3 c = mix(vec3(0.36, 0.43, 0.30), vec3(0.74, 0.66, 0.40), smoothstep(0.35, 0.75, a)); return mix(c, c * vec3(1.12, 0.86, 0.8), smoothstep(0.72, 0.95, b) * 0.6) * (0.88 + 0.24 * b); }`;

// where a point of a piece stands: along the row, across it, its bush's own width, height and unevenness
const BODY = `
  vec2 teD = vec2(cos(teA.w), sin(teA.w)), teS = vec2(-teD.y, teD.x);      // along the row, across it (east, north)
  float teW = teB.w * (0.92 + 0.16 * teHash(teA.xz)), teTall = ${TEA.tall.toFixed(2)} * (0.86 + 0.28 * teHash(teA.zx + 3.0));
  vec2 teQ = teA.xy + teD * position.x * teB.x + teS * position.z * teW; float teL = teNoise(teQ * 1.9) - 0.5, teL2 = teNoise(teQ * 5.1 + 3.0) - 0.5;`;

// The big flag on the cone hill. Its shape and colours as the constitution draws them: a base of 3, a height of 4, both pennons 3 long; the moon above, the sun below, a blue rim
function flagPicture(px) {
  const c = document.createElement('canvas'); c.width = Math.round(px * 0.8); c.height = px; const g = c.getContext('2d'), k = px * 0.93 / 4, X = (x) => px * 0.03 + x * k, Y = (y) => px * 0.965 - y * k, e = 3 - 3 / Math.SQRT2, f = 3 / Math.SQRT2;
  g.beginPath(); for (const [x, y] of [[0, 0], [3, 0], [e, f], [3, f], [0, 4]]) g.lineTo(X(x), Y(y)); g.closePath(); g.lineJoin = 'miter'; g.miterLimit = 9; g.lineWidth = k * 0.2; g.strokeStyle = '#003893'; g.stroke(); g.fillStyle = '#dc143c'; g.fill();
  const star = (x, y, r, R, n, from = 0, to = 2 * Math.PI) => { g.beginPath(); for (let i = 0; i <= 2 * n; i++) { const a = from + (to - from) * i / (2 * n), q = i % 2 ? R : r; g.lineTo(X(x + Math.cos(a) * q), Y(y + Math.sin(a) * q)); } g.closePath(); g.fill(); }; g.fillStyle = '#fff';
  star(0.75, 1.06, 0.4, 0.62, 12); const my = 2.72; star(0.75, my, 0.2, 0.33, 8, 0, Math.PI); g.beginPath(); g.arc(X(0.75), Y(my + 0.08), 0.5 * k, 0.02 * Math.PI, 0.98 * Math.PI); g.arc(X(0.75), Y(my + 0.24), 0.49 * k, 0.9 * Math.PI, 0.1 * Math.PI, true); g.closePath(); g.fill(); return c;
}
export const FLAG = { pole: 21, h: 8.4 };      // m
function raiseFlag(at, z, size) {
  const root = new THREE.Group(); root.name = 'tea-flag'; root.position.set(at[0], z, -at[1]); const steel = new THREE.MeshStandardMaterial({ color: 0xe9eaec, roughness: 0.45, metalness: 0.3 }), stone = new THREE.MeshStandardMaterial({ color: 0xb9b3a6, roughness: 0.9 });
  const put = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; o.name = 'tea-flag'; root.add(o); return o; }; put(new THREE.CylinderGeometry(0.09, 0.2, FLAG.pole, 10), steel, FLAG.pole / 2); put(new THREE.SphereGeometry(0.2, 10, 8), steel, FLAG.pole + 0.1); for (const [r, y] of [[2.6, 0.1], [1.9, 0.45], [1.2, 0.8]]) put(new THREE.CylinderGeometry(r, r, 0.5, 8), stone, y);
  const map = new THREE.CanvasTexture(flagPicture(size)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }), w = FLAG.h * 0.8, g = new THREE.PlaneGeometry(w, FLAG.h, 22, 10); g.translate(w / 2 + 0.1, 0, 0);
  const bend = (sh) => { sh.uniforms.teWind = TREE_WIND.pgWindT; sh.vertexShader = 'uniform float teWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
  float teA = position.x / ${w.toFixed(2)}, teP = position.x * 1.25 - teWind * 4.6 + position.y * 0.35; vec3 transformed = position; transformed.z += teA * (0.55 * sin(teP) + 0.22 * sin(teP * 2.3 + 1.0)); transformed.x -= teA * teA * 0.5; transformed.y -= teA * teA * (0.55 + 0.12 * sin(teP * 0.7));`).replace('#include <beginnormal_vertex>', `
  float teQ = position.x * 1.25 - teWind * 4.6 + position.y * 0.35; vec3 objectNormal = normalize(vec3(-(position.x / ${w.toFixed(2)}) * (0.69 * cos(teQ) + 0.63 * cos(teQ * 2.3 + 1.0)), 0.0, 1.0));`); };
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); bend(sh); }; m.customProgramCacheKey = () => 'pg-flag'; const f = put(g, m, FLAG.pole - FLAG.h / 2 - 0.2); f.rotation.y = 0.65; f.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); return root;
}

export async function loadTea({ scene, camera, renderer, heightAt, BASE, avoid = null, url = './worlds/bhaktapur/tea.bin', dir = './tea/' }) {
  const raw = new Uint8Array(await (await fetch(url)).arrayBuffer()), T = readTea(raw, await inflateBrowser(raw.subarray(headOf(raw))));
  const L = new THREE.TextureLoader(), pics = await Promise.all([L.loadAsync(dir + 'leaves.webp'), L.loadAsync(dir + 'leaves_n.webp'), L.loadAsync(dir + 'sprigs.webp')]), shoots = pics.pop(); pics[0].colorSpace = shoots.colorSpace = THREE.SRGBColorSpace; shoots.anisotropy = 4; for (const t of pics) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, SCENE.pictures.sharp); }
  const map = await squeezePicture(renderer, pics[0], dir + 'leaves.webp'), nrm = pics[1], group = new THREE.Group(); group.name = 'tea'; group.matrixAutoUpdate = false;
  const { near, fine, sprig } = SCENE.tea, U = { teMap: { value: map }, teNrm: { value: nrm }, teReach: { value: new THREE.Vector2(near - 12, near) } };

  // ---- the hedges
  const all = buckets(T), room = Math.ceil(1.15 * 0.27 * Math.PI * (near + TEA.bucket) ** 2 * 0.62), mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(mat, sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 teA, teB; varying vec3 vTeUv; varying vec3 vTeT, vTeW; varying float vTeOut; uniform vec2 teReach;${NOISE}`)
      .replace('#include <beginnormal_vertex>', `
${BODY}
  vec3 objectNormal = normalize(vec3(teD * normal.x + teS * normal.z * teTall / teW - teD * (teB.y * normal.y) - teS * (teB.z * normal.y) + vec2(teL2, teL) * 0.7, normal.y)); objectNormal = vec3(objectNormal.x, objectNormal.z, -objectNormal.y);`)
      .replace('#include <begin_vertex>', `
  float teUp = position.y * teTall * (1.0 + 0.34 * teL + 0.16 * teL2); vec2 teG = teA.xy + teD * position.x * teB.x + teS * position.z * teW * (1.0 + 0.3 * teL2);
  vec3 transformed = vec3(teG.x, teA.z + teB.y * position.x * teB.x + teB.z * position.z * teW + teUp - 0.05, -teG.y);
  vTeUv = vec3(position.x * teB.x + teA.x * 0.31, position.z * teW, position.y); vTeT = vec3(teD.x, 0.0, -teD.y); vTeW = vec3(teG, smoothstep(0.30, 0.50, abs(position.x))); vTeOut = length(transformed.xz - cameraPosition.xz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTeUv; varying vec3 vTeT, vTeW; varying float vTeOut; uniform vec2 teReach; uniform sampler2D teMap, teNrm; float teTop;${NOISE}`)
      .replace('#include <map_fragment>', `
  if (vTeOut > mix(teReach.x, teReach.y, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))))) discard;
  // the outline is leaves, not a line: where the bush turns away from the eye only the bright leaves of the picture stay; and near the ground it opens on its bare stems
  // (the picture lies on whichever way the bush faces here: its top, its side or its end, so it is stretched nowhere)
  vec3 teAt = vec3(vTeUv.xy, vTeUv.z * 0.86), teF = abs(cross(dFdx(teAt), dFdy(teAt))); vec2 teUv = (teF.z > max(teF.x, teF.y) ? teAt.xy : teF.y > teF.x ? teAt.xz + 0.37 : teAt.yz + 0.71) / 0.8; vec4 teL = texture2D(teMap, teUv); float teLum = dot(teL.rgb, vec3(0.3, 0.6, 0.1)), teRim = abs(dot(normalize(vNormal), normalize(vViewPosition))), teClose = 1.0 - smoothstep(18.0, 40.0, vTeOut), teHole = teNoise(teUv * 6.5) * 0.6 + teNoise(teUv * 18.0) * 0.4;
  if (teClose > 0.0 && (teHole < teClose * (0.62 - 1.9 * teRim) * (1.0 - vTeW.z) || teHole < teClose * (1.25 - 3.1 * vTeUv.z))) discard;
  teTop = smoothstep(0.35, 0.95, vTeUv.z); vec3 teC = texture2D(teMap, teUv).rgb; vec3 teT = teTone(vTeW.xy);
  diffuseColor.rgb = teC * teT * mix(vec3(0.50, 0.58, 0.72), vec3(1.0), teTop) * mix(0.16, 1.0, smoothstep(0.0, 0.8, vTeUv.z)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.060, 0.044, 0.028) * (0.5 + teHole), 0.8 * smoothstep(0.34, 0.12, vTeUv.z)); diffuseColor.rgb *= 0.86 + 0.66 * teNoise(vTeUv.xy * 6.0) * teTop + 0.12 * teTop;`)
      .replace('#include <normal_fragment_maps>', `{ vec3 teN = texture2D(teNrm, teUv).xyz * 2.0 - 1.0, n = normal, t = normalize((viewMatrix * vec4(vTeT, 0.0)).xyz); t = normalize(t - n * dot(n, t)); normal = normalize(n * teN.z + (t * teN.x + cross(n, t) * teN.y) * 0.9); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= mix(0.45, 1.0, smoothstep(0.1, 0.9, vTeUv.z)); reflectedLight.indirectSpecular *= 0.10; reflectedLight.directSpecular *= 0.10;');
  };
  mat.customProgramCacheKey = () => 'pg-tea';
  // ---- the leaves that stand out of the near ones
  const leafy = new THREE.MeshStandardMaterial({ map: shoots, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.6, metalness: 0 });
  leafy.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(leafy, sh); sh.uniforms.teFar = { value: sprig }; sh.uniforms.teWind = TREE_WIND.pgWindT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 teA, teB; attribute vec3 teC; varying vec3 vTeK; varying vec2 vTeG; uniform float teFar, teWind;${NOISE}`)
      .replace('#include <beginnormal_vertex>', `${BODY}
  float teFlat = step(1.0, abs(teC.x)), teO = length(vec2(teA.x - cameraPosition.x, -teA.y - cameraPosition.z)), teGrow = 1.0 - smoothstep(0.62, 1.0, (teO + 5.0 * teHash(position.xz + teA.xy)) / teFar);
  vec3 objectNormal = normalize(vec3(teD * normal.x * 0.6 + teS * normal.z * 0.8, 0.85 * normal.y + 0.3).xzy * vec3(1.0, 1.0, -1.0));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  if (teFlat > 0.5) { vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, 0.35 / length(mvPosition.xyz))), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }      // (its soil lies on the drawn ground, which is a little rougher than the real one)`)
      .replace('#include <begin_vertex>', `
  float teUp = position.y * teTall * (1.0 + 0.34 * teL + 0.16 * teL2), teFlip = teHash(teA.yx) < 0.5 ? -1.0 : 1.0; vec3 teE = teC * mix((0.8 + 0.4 * teHash(teQ)) * teGrow, 1.0, teFlat); teE.x *= teFlip; if (teFlat > 0.5) teE.z *= (teHash(teA.xy + 5.0) < 0.5 ? -1.0 : 1.0) * (0.8 + 0.35 * teHash(teA.yx + 2.0));
  teE.xz += position.y * teC.y * 0.10 * vec2(sin(teWind * 2.1 + teQ.x * 1.7), sin(teWind * 1.7 + teQ.y * 1.3)); vec2 teG = teA.xy + teD * (position.x * teB.x + teE.x) + teS * (position.z * teW * (1.0 + 0.3 * teL2) + teE.z);
  float teR = dot(teG - teA.xy, teD), teP = dot(teG - teA.xy, teS); vec3 transformed = vec3(teG.x, teA.z + teB.y * teR + teB.z * teP + teUp + teE.y - 0.05, -teG.y); if (teGrow < 0.01) transformed = vec3(0.0, -9e3, 0.0);
  vTeK = vec3(teFlat, position.y < 0.01 ? 0.0 : 1.0, teUp / teTall + teC.y); vTeG = teG;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTeK; varying vec2 vTeG;${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 t = teTone(vTeG); if (vTeK.x < 0.5) diffuseColor.rgb *= mix(vec3(1.0), t * vec3(1.85, 1.75, 1.60), vTeK.y) * mix(0.35, 1.0, smoothstep(0.1, 0.85, vTeK.z)); else diffuseColor.rgb *= 0.8;
    if (vTeK.x < 0.5) { vec3 e = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.10, 0.40, abs(dot(e, normalize(vViewPosition)))); } }      // (a spray seen along its edge is only streaks: it fades, and the one across it takes over)`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; teSide = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))); if (vTeK.x < 0.5) normal = normalize(normal + 0.45 * teSide);`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
vec3 teSide = vec3(0.0, 0.0, 1.0);      // the side of a leaf toward the eye: with the sun behind it, it glows yellow-green (vegetation.js does the same for the trees)
void teDirect(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float side = dot(teSide, directLight.direction); IncidentLight l = directLight; vec3 through = l.color * smoothstep(-0.15, 0.85, -side) * smoothstep(0.35, 0.8, vTeK.z); l.color *= mix(0.45, 1.0, smoothstep(-0.35, 0.25, side));
  RE_Direct_Physical(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); reflectedLight.directDiffuse += through * material.diffuseColor * vec3(1.06, 1.12, 0.42) * 0.42 * RECIPROCAL_PI * (1.0 - vTeK.x);
}
#undef RE_Direct
#define RE_Direct teDirect`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= vTeK.x > 0.5 ? 0.6 : mix(0.45, 1.0, smoothstep(0.1, 0.9, vTeK.z)); reflectedLight.indirectSpecular *= 0.10; reflectedLight.directSpecular *= 0.06;'); keepLeaves(sh, 0.3);
  };
  leafy.customProgramCacheKey = () => 'pg-tea-sprigs';
  const sets = [[NEAR_HEDGE(), 0, fine], [FAR_HEDGE(), fine, near], [sprigs(7), 0, sprig, leafy]].filter(([, a, b]) => b > a).map(([geo, from, to, own], k) => {
    const cap = Math.min(room, Math.ceil(1.2 * 0.27 * Math.PI * (to + TEA.bucket) ** 2)), a = new Float32Array(cap * 8), ib = new THREE.InstancedInterleavedBuffer(a, 8); ib.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('teA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('teB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); geo.instanceCount = 0;
    const m = new THREE.Mesh(geo, own || mat); m.name = 'tea-hedges-' + (own ? 'sprigs' : from ? 'far' : 'near'); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); return { m, a, ib, from, to, cap };
  });
  // a bucket's hedges with their place on the ground: worked out once, when it comes near
  const stand = (b) => { let n = b.at.length / 4; const h = (x, y) => heightAt(x, y) - BASE; if (avoid) { const keep = []; for (let i = 0; i < n; i++) if (!avoid(b.at[4 * i], b.at[4 * i + 1])) keep.push(...b.at.slice(4 * i, 4 * i + 4)); b.at = keep; n = keep.length / 4; } const d = new Float32Array(n * 8); for (let i = 0; i < n; i++) { const x = b.at[4 * i], y = b.at[4 * i + 1], a = b.at[4 * i + 2], l = b.at[4 * i + 3], c = Math.cos(a), s = Math.sin(a), e = l / 2; const p = h(x + c * e, y + s * e), q = h(x - c * e, y - s * e), r = h(x - s * 0.6, y + c * 0.6), t = h(x + s * 0.6, y - c * 0.6); d.set([x, y, (p + q + r + t) / 4, a, l, (p - q) / l, (r - t) / 1.2, TEA.half], 8 * i); } b.data = d; b.z = n ? d[2] : 0; b.at = null; };
  let sx = 1e9, sy = 0, sa = 9, turn = 0; const dirV = new THREE.Vector3();
  function step(x, y, whole = false) {
    camera.getWorldDirection(dirV); const a = Math.atan2(-dirV.z, dirV.x), moved = Math.hypot(x - sx, y - sy) > 5 || Math.abs(Math.atan2(Math.sin(a - sa), Math.cos(a - sa))) > 0.12; if (!moved && !whole && !turn) return; if (Math.hypot(x - sx, y - sy) > 60) whole = true; sx = x; sy = y; sa = a; turn = 0;
    const R = TEA.bucket * 0.72, wide = Math.min(3.2, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect)) + 0.2), flat = Math.hypot(dirV.x, dirV.z); let made = 0; for (const s of sets) s.n = 0;
    for (const b of all) { const dx = b.x - x, dy = b.y - y; if (Math.abs(dx) > near + 90 || Math.abs(dy) > near + 90) continue; const d = Math.hypot(dx, dy); if (d - R > near + 40) continue; if (!b.data) { if (made < 6 || whole) { stand(b); made++; } else { turn = 1; continue; } }
      if (d - R > near || (flat > 0.35 && d > R * 1.6 && Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a))) > wide + Math.asin(Math.min(1, R / d)))) continue;
      const D = b.data; for (const s of sets) { const lo = s.from, hi = s.to; if (d + R < lo || d - R > hi) continue; const inside = d - R >= lo && d + R <= hi; if (inside && s.n + D.length / 8 <= s.cap) { s.a.set(D, s.n * 8); s.n += D.length / 8; continue; } for (let i = 0; i < D.length && s.n < s.cap; i += 8) { const q = Math.hypot(D[i] - x, D[i + 1] - y); if (q < lo || q >= hi) continue; for (let k = 0; k < 8; k++) s.a[s.n * 8 + k] = D[i + k]; s.n++; } } }
    for (const s of sets) { s.m.geometry.instanceCount = s.n; s.m.visible = s.n > 0; if (s.n) { s.ib.clearUpdateRanges(); s.ib.addUpdateRange(0, s.n * 8); s.ib.needsUpdate = true; } }
  }

  // ---- the cloth, a square of 128 m at a time
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  cloth.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(cloth, sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 teU; varying vec2 vTeU; varying vec3 vTeP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTeU = teU; transformed.y += 1.2 * smoothstep(500.0, 1100.0, length(transformed.xz - cameraPosition.xz)); vTeP = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vTeU; varying vec3 vTeP; uniform vec2 teReach; uniform sampler2D teMap; vec3 teLean; float teIn;${NOISE}`)
      .replace('#include <map_fragment>', `
  float teO = length(vTeP.xz - cameraPosition.xz); if (vTeU.y < 0.35 || teO < mix(teReach.x, teReach.y, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))))) discard;
  vec2 teG = vec2(vTeP.x, -vTeP.z); float teW = fwidth(vTeU.x), teF = abs(fract(vTeU.x) - 0.5) * 2.0, teSee = 1.0 - smoothstep(0.22, 0.75, teW);      // (0 in the middle of a hedge, 1 between two)
  float teB = teNoise(teG * 0.85), teH = mix(0.74, sqrt(max(0.0, 1.0 - teF * teF * 0.98)) * smoothstep(1.02, 0.8, teF + 0.2 * (teB - 0.5)), teSee); teIn = teH;
  // which way the rows lie, from how u changes over the screen: the hedge's side leans that way
  vec3 dpx = dFdx(vTeP), dpy = dFdy(vTeP); float dux = dFdx(vTeU.x), duy = dFdy(vTeU.x); vec3 teUpN = normalize(cross(dpx, dpy)); if (teUpN.y < 0.0) teUpN = -teUpN; vec3 r1 = cross(dpy, teUpN), r2 = cross(teUpN, dpx); float det = dot(dpx, r1); vec3 gr = (r1 * dux + r2 * duy) / (abs(det) < 1e-9 ? 1e-9 : det);
  teLean = normalize(gr + 1e-6) * sign(fract(vTeU.x) - 0.5) * smoothstep(0.25, 1.0, teF) * teSee * 1.1 + vec3(teB - 0.5, 0.0, teNoise(teG * 0.85 + 7.0) - 0.5) * 0.7 * (1.0 - smoothstep(300.0, 700.0, teO));
  vec3 teC = texture2D(teMap, teG / 0.8).rgb; diffuseColor.rgb = teC * teTone(teG) * mix(0.10, 0.95, teH) * (0.86 + 0.28 * teB);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(teLean, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= mix(0.4, 1.0, teIn); reflectedLight.indirectSpecular *= 0.25; reflectedLight.directSpecular *= 0.3;');
  };
  cloth.customProgramCacheKey = () => 'pg-tea-cloth';
  const C = TEA.cell * SCENE.tea.cloth, odd = Math.round((T.x + 2082.1245724692603) / T.step) + Math.round((T.y + 2182) / T.step), H = new Float32Array(T.nx * T.ny); for (let j = 0, k = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++, k++) H[k] = T.m[k] ? heightAt(T.x + i * T.step, T.y + j * T.step) - BASE : 0;
  for (let gj = 0; gj * C < T.ny - 1; gj++) for (let gi = 0; gi * C < T.nx - 1; gi++) {
    const id = new Map(), pos = [], nr = [], uv = [], idx = [], P = (i, j) => { const k = j * T.nx + i; let v = id.get(k); if (v !== undefined) return v; id.set(k, (v = pos.length / 3)); const at = (a, b) => { const q = Math.max(0, Math.min(T.ny - 1, b)) * T.nx + Math.max(0, Math.min(T.nx - 1, a)); return T.m[q] ? H[q] : H[k]; }, gx = (at(i + 1, j) - at(i - 1, j)) / (2 * T.step), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * T.step), q = 1 / Math.hypot(gx, gy, 1); pos.push(T.x + i * T.step, H[k] + TEA.cloth, -(T.y + j * T.step)); nr.push(-gx * q, q, gy * q); uv.push(T.u[k] / 100, (T.m[k] - 64) / 8); return v; };
    for (let j = gj * C; j < Math.min(T.ny - 1, (gj + 1) * C); j++) for (let i = gi * C; i < Math.min(T.nx - 1, (gi + 1) * C); i++) { const k = j * T.nx + i, q = [k, k + 1, k + T.nx, k + T.nx + 1]; if (q.some((v) => !T.m[v]) || q.every((v) => T.m[v] <= 64)) continue; const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); if ((i + j + odd) % 2 === 0) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c); }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nr.map((v) => Math.round(v * 127))), 3, true)); g.setAttribute('teU', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, cloth); m.name = 'tea-cloth'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  if (T.flag) group.add(raiseFlag(T.flag, heightAt(T.flag[0], T.flag[1]) - BASE, SCENE.paint === 'lite' ? 256 : 512));
  group.traverse((o) => { o.updateMatrix(); }); scene.add(group);
  return { data: T, group, step, sets, buckets: all };
}
