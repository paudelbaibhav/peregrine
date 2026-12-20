// Draws layer 6 (houses.js) in the browser: the Newari houses made in Blender (houses/houses.glb) placed along the
// city streets. Same approach as roadmat.js: one three.js standard material (so the sun, shadows, sky light and haze
// work as on everything else), its colour, roughness and bumps taken from one texture array (houses/tex/, packed by
// tools/houses/pack_house_textures.py). Each part of a house carries a "slot" (wall, roof, wood, ...) and each house
// says which wall and roof it has, so the whole city is one material.
// Houses are merged into blocks of about 60 m of street, each block twice: near (full detail) and far (walls, roof,
// flat windows), swapped by distance. Only the blocks in view are drawn.
// For the chase camera (a later fix): every house block mesh has userData.solid = true, and `boxes` lists each
// house as a box (front on the wall line, depth, height) in three.js coordinates.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BASE } from './trackmesh.js';
import { housePlan, footprint, houseSolid } from './houses.js';

const FAR_LOD = 170;      // m: past this a block draws its far version
const BLOCK = 60;         // m of street per block

async function loadPixels(url, size) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), row = size * 4;
  for (let y = 0; y < size; y++) out.set(d.subarray((size - 1 - y) * row, (size - y) * row), y * row);   // rows bottom-up
  return out;
}
async function arrayTexture(urls, size) {
  const layers = await Promise.all(urls.map((u) => loadPixels(u, size)));
  const data = new Uint8Array(size * size * 4 * layers.length);
  layers.forEach((l, i) => data.set(l, i * size * size * 4));
  const t = new THREE.DataArrayTexture(data, size, size, layers.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// slot -> texture layer (W and R come from the house; P, D ... are the same on every house)
function slotLayer(slot, L) {
  return { T: L.indexOf('plaster'), D: L.indexOf('wood'), P: L.indexOf('planks'), S: L.indexOf('stone'), F: L.indexOf('stone'),
    L: L.indexOf('lattice'), K: L.indexOf('dark'), G: L.indexOf('gold') }[slot];
}

function houseMaterial(tex, tiles, L) {
  const uniforms = { hsAlb: { value: tex.alb }, hsNrm: { value: tex.nrm }, hsTile: { value: tiles } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const nL = tiles.length, lat = L.indexOf('lattice').toFixed(1), dark = L.indexOf('dark').toFixed(1), plaster = L.indexOf('plaster').toFixed(1), plasterR = L.indexOf('plaster_rough').toFixed(1);
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 hsUv; attribute vec4 hsLook;
varying vec2 vHsUv; varying vec4 vHsLook;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHsUv = hsUv; vHsLook = hsLook;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vHsUv; varying vec4 vHsLook;
uniform highp sampler2DArray hsAlb, hsNrm;
uniform float hsTile[${nL}];
float hsRough; vec3 hsN; float hsAo;
vec3 hsLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', `
  // hsLook: x texture layer, y this house's own shade (0..1), z 1 on the main wall, w 1 on the roof
  float layer = floor(vHsLook.x + 0.5);
  vec2 uv = vHsUv / hsTile[int(layer)];
  vec4 A = texture(hsAlb, vec3(uv, layer)), N = texture(hsNrm, vec3(uv, layer));
  if (abs(layer - ${lat}) < 0.5 && N.b < 0.5) discard;          // the lattice's holes
  vec3 col = hsLinear(A.rgb);
  float t = vHsLook.y;
  if (vHsLook.z > 0.5) {
    if (abs(layer - ${plaster}) < 0.5 || abs(layer - ${plasterR}) < 0.5) {
      // painted fronts: whitewash, cream, pale ochre, faded pink, sky blue (2000s Kathmandu)
      vec3 paint = t < 0.35 ? vec3(1.0, 0.97, 0.9) : t < 0.6 ? vec3(1.0, 0.88, 0.66) : t < 0.8 ? vec3(0.98, 0.72, 0.52) : t < 0.92 ? vec3(1.0, 0.74, 0.72) : vec3(0.7, 0.84, 1.0);
      col *= paint;
    } else col *= 0.86 + 0.28 * t;                                 // brick: a little lighter or darker per house
  }
  if (vHsLook.w > 0.5) col *= 0.9 + 0.2 * fract(t * 7.3);
  hsRough = A.a; hsAo = N.a;
  // a window's or a shop's dark inside gets almost no light: the sun and the sky stop at the opening
  if (abs(layer - ${dark}) < 0.5) { col *= 0.3; hsAo = 0.12; hsRough = 1.0; }
  diffuseColor.rgb = col;
  hsN = normalize(vec3(N.rg * 2.0 - 1.0, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hsRough;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= hsAo; reflectedLight.indirectSpecular *= hsAo;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {   // tangent frame from the screen derivatives (no tangents in the mesh), UVs are metres
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vHsUv), st1 = dFdy(vHsUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B)), sc = det == 0.0 ? 0.0 : inversesqrt(det);
    normal = normalize(T * (hsN.x * sc) + B * (hsN.y * sc) + normal * hsN.z);
  }`);
  };
  return m;
}

// one house's geometry (near or far) as plain arrays: position, normal, uv (metres), slot per vertex
function variantArrays(root, name) {
  const obj = root.getObjectByName(name);
  const parts = [];
  obj.traverse((o) => { if (o.isMesh) parts.push(o); });
  const pos = [], nrm = [], uv = [], slot = [], idx = [];
  for (const p of parts) {
    const g = p.geometry, s = p.material.name.replace('slot_', '').split('.')[0];
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = pos.length / 3;
    for (let i = 0; i < P.count; i++) {      // (the kit's objects sit at the origin, untransformed)
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U.getX(i), 1 - U.getY(i));            // glTF turned v upside down; back to metres
      slot.push(s);
    }
    const I = g.index; for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
  }
  return { pos, nrm, uv, slot, idx };
}

export async function loadHouses({ scene, track, heightAt = null, dir = './houses/' }) {
  const [info, lay] = await Promise.all([fetch(dir + 'houses.json').then((r) => r.json()), fetch(dir + 'tex/layers.json').then((r) => r.json())]);
  const L = lay.layers;
  const [gltf, alb, nrm] = await Promise.all([
    new GLTFLoader().loadAsync(dir + 'houses.glb'),
    arrayTexture(L.map((n) => `${dir}tex/${n}_albedo.webp`), 1024),
    arrayTexture(L.map((n) => `${dir}tex/${n}_normal.webp`), 1024),
  ]);
  const kitArr = {};
  for (const v of [...info.variants, ...(info.temples || [])]) kitArr[v.id] = { near: variantArrays(gltf.scene, v.id), far: variantArrays(gltf.scene, v.id + '_far') };
  const plan = housePlan(track, info);
  // the temples of the square: dark old brick, dark brown tiles, no stretching
  // the rows behind the street stand on the land under them (the lowest of their four corners)
  if (heightAt) for (const h of plan.back) h.base = Math.min(...footprint(h).map(([x, y]) => heightAt(x, y)));
  const items = [...plan.houses, ...plan.back, ...plan.temples.map((t) => ({ ...t, width: 1, kitWidth: 1, depthScale: 1, wall: 'brick', roof: 'roof_brown', tint: 0.35 }))];
  const mat = houseMaterial({ alb, nrm }, lay.tile, L);

  // blocks of street: houses grouped by side and by distance round the lap
  const blocks = new Map();
  for (const h of items) {
    const key = h.side + ':' + Math.floor(h.s / BLOCK);
    if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(h);
  }
  const group = new THREE.Group(); group.name = 'houses-layer6';
  const meshes = [], boxes = [];
  let tris = 0, trisFar = 0;
  const wallLayer = (h) => L.indexOf(h.wall), roofLayer = (h) => L.indexOf(h.roof);
  for (const hs of blocks.values()) {
    const lods = {};
    for (const lod of ['near', 'far']) {
      const pos = [], nrm = [], uv = [], look = [], idx = [];
      for (const h of hs) {
        const a = kitArr[h.id][h.row ? 'far' : lod], base = pos.length / 3;   // (rows behind: always the simple version)
        const yaw = Math.atan2(-h.nx, h.ny);         // model +z (toward the road) = -n
        const c = Math.cos(yaw), s = Math.sin(yaw), sx = h.width / h.kitWidth, sz = h.depthScale;
        const ox = h.x, oy = h.base - BASE, oz = -h.y;
        for (let i = 0; i < a.pos.length; i += 3) {
          const x = a.pos[i] * sx, y = a.pos[i + 1], z = a.pos[i + 2] * sz;
          pos.push(ox + x * c + z * s, oy + y, oz - x * s + z * c);
          let nx = a.nrm[i] / sx, ny = a.nrm[i + 1], nz = a.nrm[i + 2] / sz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          nrm.push(nx * c + nz * s, ny, -nx * s + nz * c);
          const sl = a.slot[i / 3];
          const layer = sl === 'W' ? wallLayer(h) : sl === 'R' ? roofLayer(h) : slotLayer(sl, L);
          look.push(layer, h.tint, sl === 'W' ? 1 : 0, sl === 'R' ? 1 : 0);
        }
        for (let i = 0; i < a.uv.length; i += 2) uv.push(a.uv[i] * (Math.abs(a.nrm[(i / 2) * 3]) < 0.7 ? sx : sz), a.uv[i + 1]);
        for (const k of a.idx) idx.push(base + k);
        if (lod === 'near') tris += a.idx.length / 3; else trisFar += a.idx.length / 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('hsUv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('hsLook', new THREE.Float32BufferAttribute(look, 4));
      g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.solid = true; mesh.name = 'houses-' + lod;
      mesh.visible = lod === 'near';
      group.add(mesh); lods[lod] = mesh;
    }
    const sph = lods.near.geometry.boundingSphere;
    meshes.push({ ...lods, centre: sph.center.clone(), radius: sph.radius });
  }
  for (const h of [...plan.houses, ...plan.back]) {
    const v = info.variants.find((q) => q.id === h.id);
    boxes.push({ x: h.x, z: -h.y, nx: h.nx, nz: -h.ny, width: h.width, depth: h.depth, bottom: h.base - BASE, top: h.base - BASE + v.height + 2.5 });
  }
  for (const t of plan.temples) {     // (a temple's box: its plinth's square, centred on its spot)
    const v = info.temples.find((q) => q.id === t.id);
    boxes.push({ x: t.x - t.nx * t.half, z: -(t.y - t.ny * t.half), nx: t.nx, nz: -t.ny, width: 2 * t.half, depth: 2 * t.half, bottom: t.base - BASE, top: t.base - BASE + v.height });
  }
  scene.add(group);
  const tmp = new THREE.Vector3();
  function update(camera) {
    for (const b of meshes) {
      const d = tmp.copy(b.centre).distanceTo(camera.position) - b.radius;
      const far = d > FAR_LOD;
      b.near.visible = !far; b.far.visible = far;
    }
  }
  const stats = { houses: plan.houses.length, behind: plan.back.length, temples: plan.temples.length, blocks: meshes.length, tris, trisFar };
  console.log('houses:', stats);
  return { update, plan, kit: info, boxes, group, stats, solid: houseSolid(plan, info) };
}
