// Draws layer 6 (houses.js) in the browser: the Newari houses made in Blender (houses/houses.glb) placed along the
// city streets. Same approach as roadmat.js: one three.js standard material (so the sun, shadows, sky light and haze
// work as on everything else), its colour, roughness and bumps taken from one texture array (houses/tex/, packed by
// tools/houses/pack_house_textures.py from his Poly Haven 4K sets at 2048, squeezed into GPU-compressed arrays on
// load by bcpack.js on a few workers; parallax and anti-repeat in SURFACE below). Each part of a house carries a "slot" (wall, roof, wood, ...) and each house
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
function arrayFrom(layers, size, format = THREE.RGBAFormat, bytes = 4) {
  const data = new Uint8Array(size * size * bytes * layers.length);
  layers.forEach((l, i) => data.set(l, i * size * size * bytes));
  const t = new THREE.DataArrayTexture(data, size, size, layers.length);
  t.format = format; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 16;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
// half the size (2x2 average) of an RGBA picture, keeping two of its channels: the height (or the lattice's cut-out)
// and the AO, as a two-channel texture. They change slowly across a wall, so 1024 is plenty.
function halfTwo(rgba, size, a, b) {
  const h = size >> 1, out = new Uint8Array(h * h * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
    const p = (2 * y * size + 2 * x) * 4, q = p + size * 4;
    out[(y * h + x) * 2] = (rgba[p + a] + rgba[p + 4 + a] + rgba[q + a] + rgba[q + 4 + a] + 2) >> 2;
    out[(y * h + x) * 2 + 1] = (rgba[p + b] + rgba[p + 4 + b] + rgba[q + b] + rgba[q + 4 + b] + 2) >> 2;
  }
  return out;
}
function halfRGBA(rgba, size) {
  const h = size >> 1, out = new Uint8Array(h * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
    const p = (2 * y * size + 2 * x) * 4, q = p + size * 4;
    for (let c = 0; c < 4; c++) out[(y * h + x) * 4 + c] = (rgba[p + c] + rgba[p + 4 + c] + rgba[q + c] + rgba[q + 4 + c] + 2) >> 2;
  }
  return out;
}

// Block compression on a few workers (bcworker.js): one job a layer, all its mip levels back.
function compressLayers(layers, size, format) {
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), workers = [], jobs = layers.map((rgba, id) => ({ id, rgba }));
  const out = new Array(layers.length);
  return new Promise((resolve, reject) => {
    let done = 0;
    const next = (w) => {
      const j = jobs.shift();
      if (!j) return;
      w.postMessage({ id: j.id, rgba: j.rgba, size, format }, [j.rgba.buffer]);
    };
    for (let i = 0; i < Math.min(n, layers.length); i++) {
      const w = new Worker(new URL('./bcworker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => {
        out[e.data.id] = e.data.mips;
        if (++done === layers.length) { workers.forEach((x) => x.terminate()); resolve(out); } else next(w);
      };
      w.onerror = (e) => { workers.forEach((x) => x.terminate()); reject(e); };
      workers.push(w); next(w);
    }
  });
}
// all layers' mip levels -> one compressed array texture
function compressedArray(perLayer, size, format) {
  const mipmaps = perLayer[0].map((_, lv) => {
    const s = Math.max(1, size >> lv), len = perLayer[0][lv].length, data = new Uint8Array(len * perLayer.length);
    perLayer.forEach((m, i) => data.set(m[lv], i * len));
    return { data, width: s, height: s };
  });
  const t = new THREE.CompressedArrayTexture(mipmaps, size, size, perLayer.length, format, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}

// The three texture arrays the house material reads:
//   alb  colour + roughness  (2048, BC3 compressed)
//   nrm  normal x, y         (2048, BC5 compressed)
//   hao  height (lattice: cut-out), AO  (1024, two plain channels)
// About 180 MB of graphics memory with mips (1024 uncompressed took about 145 MB). Where the graphics card lacks
// either compressed format (most phones), or with ?housetex=1024, alb and nrm drop to plain 1024 as before.
async function houseTextures(dir, L, size, renderer) {
  const S = size || 1024, H = S >> 1;
  const can = renderer && renderer.extensions.has('WEBGL_compressed_texture_s3tc') && renderer.extensions.has('EXT_texture_compression_rgtc');
  const plain = !can || S < 2048 || new URLSearchParams(location.search).get('housetex') === '1024';
  const [albPx, nrmPx] = await Promise.all([
    Promise.all(L.map((n) => loadPixels(`${dir}tex/${n}_albedo.webp`, S))),
    Promise.all(L.map((n) => loadPixels(`${dir}tex/${n}_normal.webp`, S))),
  ]);
  const hao = arrayFrom(nrmPx.map((p) => halfTwo(p, S, 2, 3)), H, THREE.RGFormat, 2);
  if (plain) {
    const fit = (p) => (S === 1024 ? p : halfRGBA(p, S));   // (2048 sets: shown at 1024)
    return { alb: arrayFrom(albPx.map(fit), 1024), nrm: arrayFrom(nrmPx.map(fit), 1024), hao, mode: 'plain 1024' };
  }
  const t0 = performance.now();
  const a = await compressLayers(albPx, S, 'bc3'), n = await compressLayers(nrmPx, S, 'bc5');
  console.log(`houses: textures compressed in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return { alb: compressedArray(a, S, THREE.RGBA_S3TC_DXT5_Format), nrm: compressedArray(n, S, THREE.RED_GREEN_RGTC2_Format), hao, mode: `compressed ${S}` };
}

// slot -> texture layer (W and R come from the house; P, D ... are the same on every house)
function slotLayer(slot, L) {
  return { T: L.indexOf('plaster'), D: L.indexOf('wood'), P: L.indexOf('planks'), S: L.indexOf('stone'), F: L.indexOf('stone'),
    L: L.indexOf('lattice'), K: L.indexOf('dark'), G: L.indexOf('gold'), U: L.indexOf('plaster_rough') }[slot];
}

// How the house surfaces look up close and far off (step 1 of the city plan, Dec 21):
//   PARALLAX  brick joints, tile laps and stone sink into the wall within `near` m of the camera (parallax occlusion
//             mapping on the height packed from each set's normal map; real relief per layer in layers.json "depth")
//   MACRO     breaks the repeat of a tiled texture across a long wall: a slow world-space wobble in brightness and
//             roughness, and each house's wall and roof textures start at their own offset
//   WEAR      (step 3) grime splashed up the foot of every wall (to about `grime` m, ragged), rain streaks down the
//             walls (strongest on render), faded paint (`paintKeep` of the colour where it is most faded), render
//             fallen off in patches showing the brick (patches where noise passes `peel`; more near the ground),
//             lichen and dirt on old roof tiles (`lichen` at most). All from world-space noise: no two walls alike.
export const SURFACE = { parallax: { near: 10, far: 24, steps: [6, 14] }, macro: { scales: [3.1, 11.0], bright: 0.13, rough: 0.08 },
  wear: { grime: 0.9, streak: 0.16, paintKeep: 0.55, peel: 0.72, lichen: 0.5 } };

function houseMaterial(tex, lay, L) {
  const tiles = lay.tile, depth = lay.depth || tiles.map(() => 0);
  const uniforms = { hsAlb: { value: tex.alb }, hsNrm: { value: tex.nrm }, hsHao: { value: tex.hao }, hsTile: { value: tiles }, hsDepth: { value: depth } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const nL = tiles.length, lat = L.indexOf('lattice').toFixed(1), dark = L.indexOf('dark').toFixed(1), plaster = L.indexOf('plaster').toFixed(1), plasterR = L.indexOf('plaster_rough').toFixed(1);
  const P = SURFACE.parallax, M = SURFACE.macro, W = SURFACE.wear, f = (x) => x.toFixed(4), brick = L.indexOf('brick_old');
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 hsUv; attribute vec4 hsLook;
varying vec2 vHsUv; varying vec4 vHsLook; varying vec3 vHsPos; varying vec3 vHsN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHsUv = hsUv; vHsLook = hsLook; vHsPos = position; vHsN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vHsUv; varying vec4 vHsLook; varying vec3 vHsPos; varying vec3 vHsN;
uniform highp sampler2DArray hsAlb, hsNrm, hsHao;
uniform float hsTile[${nL}], hsDepth[${nL}];
float hsRough; vec3 hsN; float hsAo;
vec3 hsLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
float hsHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hsNoise(vec3 x) {          // value noise, 0..1
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsHash(i), hsHash(i + vec3(1, 0, 0)), f.x), mix(hsHash(i + vec3(0, 1, 0)), hsHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hsHash(i + vec3(0, 0, 1)), hsHash(i + vec3(1, 0, 1)), f.x), mix(hsHash(i + vec3(0, 1, 1)), hsHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <map_fragment>', `
  // hsLook: x texture layer, y this house's own shade (0..1), z 1 on the main wall, w 1 on the roof
  float layer = floor(vHsLook.x + 0.5);
  float t = vHsLook.y;
  float tile = hsTile[int(layer)];
  vec2 uvm = vHsUv;                                               // metres on the surface
  if (vHsLook.z > 0.5 || vHsLook.w > 0.5) uvm += vec2(fract(t * 13.7), fract(t * 7.31)) * tile;   // each house its own start
  vec2 uv = uvm / tile, gx = dFdx(uv), gy = dFdy(uv);
  // parallax occlusion: walk the view ray down into the height field, up close only
  float pDist = length(vViewPosition), relief = hsDepth[int(layer)] * (1.0 - smoothstep(${f(P.near)}, ${f(P.far)}, pDist));
  if (relief > 0.0005) {
    vec3 n0 = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 s0 = dFdx(uvm), s1 = dFdy(uvm);
    vec3 q1p = cross(q1, n0), q0p = cross(n0, q0);
    vec3 Tm = q1p * s0.x + q0p * s1.x, Bm = q1p * s0.y + q0p * s1.y;
    float sc = inversesqrt(max(max(dot(Tm, Tm), dot(Bm, Bm)), 1e-12));
    vec3 V = normalize(vViewPosition);                            // toward the eye
    vec3 tv = vec3(dot(V, Tm * sc), dot(V, Bm * sc), dot(V, n0));
    if (tv.z > 0.08) {
      float steps = mix(${f(P.steps[1])}, ${f(P.steps[0])}, tv.z), dz = 1.0 / steps;
      vec2 dUv = -(tv.xy / tv.z) * (relief / tile) * dz;           // uv step per layer of depth
      float z = 0.0, hPrev = 1.0, zPrev = 0.0; vec2 p = uv, pPrev = uv;
      float h = textureGrad(hsHao, vec3(p, layer), gx, gy).r;
      for (int i = 0; i < 16; i++) {
        if (z >= 1.0 - h || float(i) >= steps) break;
        pPrev = p; zPrev = z; hPrev = h;
        p += dUv; z += dz;
        h = textureGrad(hsHao, vec3(p, layer), gx, gy).r;
      }
      float a = (1.0 - h) - z, b = (1.0 - hPrev) - zPrev;           // depth below the surface minus ray depth
      float w = a / (a - b + 1e-5);
      uv = mix(p, pPrev, clamp(w, 0.0, 1.0));
      if (any(isnan(uv)) || any(isinf(uv))) uv = uvm / tile;      // never sample at a bad spot
    }
  }
  vec4 A = textureGrad(hsAlb, vec3(uv, layer), gx, gy), N = textureGrad(hsNrm, vec3(uv, layer), gx, gy), Hh = textureGrad(hsHao, vec3(uv, layer), gx, gy);
  if (abs(layer - ${lat}) < 0.5 && Hh.r < 0.5) discard;           // the lattice's holes
  vec3 col = hsLinear(A.rgb);
  // the long-wall repeat: a slow wobble in brightness and roughness across the world (not on the lattice, glass or gold)
  float macro = 0.0;
  if (vHsLook.z > 0.5 || vHsLook.w > 0.5 || abs(layer - ${L.indexOf('stone').toFixed(1)}) < 0.5 || abs(layer - ${L.indexOf('wood').toFixed(1)}) < 0.5 || abs(layer - ${L.indexOf('planks').toFixed(1)}) < 0.5) {
    macro = 0.6 * hsNoise(vHsPos / ${f(M.scales[0])}) + 0.4 * hsNoise(vHsPos / ${f(M.scales[1])} + 17.0) - 0.5;
    col *= 1.0 + ${f(2 * M.bright)} * macro;
  }
  if (vHsLook.z > 0.5) {
    if (abs(layer - ${plaster}) < 0.5 || abs(layer - ${plasterR}) < 0.5) {
      // painted fronts: whitewash, cream, pale ochre, faded pink, sky blue (2000s Kathmandu)
      vec3 paint = t < 0.35 ? vec3(1.0, 0.97, 0.9) : t < 0.6 ? vec3(1.0, 0.88, 0.66) : t < 0.8 ? vec3(0.98, 0.72, 0.52) : t < 0.92 ? vec3(1.0, 0.74, 0.72) : vec3(0.7, 0.84, 1.0);
      // the paint has faded unevenly, and here and there the render has fallen off and the brick shows through
      float fade = hsNoise(vHsPos * 0.45 + 3.0);
      col *= mix(vec3(1.0), paint, ${f(W.paintKeep)} + ${f(1 - W.paintKeep)} * fade);
      float pn = 0.7 * hsNoise(vHsPos * 0.55 + 5.0) + 0.3 * hsNoise(vHsPos * 2.2);
      float low = 1.0 - smoothstep(0.3, 2.5, vHsUv.y);
      float peel = smoothstep(${f(W.peel)}, ${f(W.peel + 0.03)}, pn + 0.12 * low);
      if (peel > 0.0) {
        float bt = hsTile[${brick}];
        vec4 Bk = textureGrad(hsAlb, vec3(uvm / bt, ${brick}.0), gx * tile / bt, gy * tile / bt);
        col = mix(col, hsLinear(Bk.rgb) * 0.8, peel); A.a = mix(A.a, Bk.a, peel);
      }
    } else col *= 0.86 + 0.28 * t;                                 // brick: a little lighter or darker per house
  }
  if (vHsLook.w > 0.5) col *= 0.9 + 0.2 * fract(t * 7.3);
  // WEAR: what weather and the street do to a house (step 3 of the city plan)
  float wear = 0.0;
  bool solidPart = abs(layer - ${lat}) > 0.5 && abs(layer - ${dark}) > 0.5 && abs(layer - ${L.indexOf('gold').toFixed(1)}) > 0.5;
  vec3 nW = normalize(vHsN);
  if (solidPart && abs(nW.y) < 0.5) {
    // grime at the foot of the walls: splashed mud and dust, a ragged line up to about a metre
    float nz = hsNoise(vHsPos * vec3(1.7, 0.6, 1.7));
    float grime = 1.0 - smoothstep(0.12, ${f(W.grime)} + 0.7 * nz, vHsUv.y);
    col = mix(col, col * vec3(0.6, 0.56, 0.5), grime * 0.85); wear += 0.12 * grime;
    // rain streaks: thin dark runs down the walls, strongest on render and plaster
    float st = hsNoise(vec3((vHsPos.x + vHsPos.z) * 3.1, vHsPos.y * 0.16, 3.0 + layer));
    bool render = abs(layer - ${plaster}) < 0.5 || abs(layer - ${plasterR}) < 0.5;
    col *= 1.0 - smoothstep(0.58, 0.85, st) * (render ? ${f(W.streak)} : ${f(W.streak * 0.35)});
  }
  if (vHsLook.w > 0.5) {
    // old tiles: dark lichen and dirt in patches, more toward the eaves
    float ln = 0.6 * hsNoise(vHsPos * 0.8 + 9.0) + 0.4 * hsNoise(vHsPos * 3.0);
    float lich = smoothstep(0.52, 0.8, ln) * ${f(W.lichen)};
    col = mix(col, col * vec3(0.6, 0.58, 0.42), lich); wear += 0.1 * lich;
  }
  hsRough = clamp(A.a - ${f(2 * M.rough)} * macro + wear, 0.05, 1.0); hsAo = Hh.g;
  // a window's or a shop's dark inside gets almost no light: the sun and the sky stop at the opening
  if (abs(layer - ${dark}) < 0.5) { col *= 0.3; hsAo = 0.12; hsRough = 1.0; }
  col = min(max(col, 0.0), 4.0); if (any(isnan(col))) col = vec3(0.1);   // (a bad value here would spread on screen)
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

export async function loadHouses({ scene, track, heightAt = null, dir = './houses/', renderer = null }) {
  const [info, lay] = await Promise.all([fetch(dir + 'houses.json').then((r) => r.json()), fetch(dir + 'tex/layers.json').then((r) => r.json())]);
  const L = lay.layers;
  const [gltf, tex] = await Promise.all([new GLTFLoader().loadAsync(dir + 'houses.glb'), houseTextures(dir, L, lay.size, renderer)]);
  const kitArr = {};
  for (const v of [...info.variants, ...(info.temples || [])]) kitArr[v.id] = { near: variantArrays(gltf.scene, v.id), far: variantArrays(gltf.scene, v.id + '_far') };
  const plan = housePlan(track, info);
  // the temples of the square: dark old brick, dark brown tiles, no stretching
  // the rows behind the street stand on the land under them (the lowest of their four corners)
  if (heightAt) for (const h of plan.back) h.base = Math.min(...footprint(h).map(([x, y]) => heightAt(x, y)));
  const items = [...plan.houses, ...plan.back, ...plan.temples.map((t) => ({ ...t, width: 1, kitWidth: 1, depthScale: 1, wall: 'brick', roof: 'roof_brown', tint: 0.35 }))];
  const mat = houseMaterial(tex, lay, L);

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
          look.push(layer, h.tint, sl === 'W' || sl === 'U' ? 1 : 0, sl === 'R' ? 1 : 0);   // (U: a later concrete storey, painted like a 2000s front)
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
  const stats = { textures: tex.mode, houses: plan.houses.length, behind: plan.back.length, temples: plan.temples.length, blocks: meshes.length, tris, trisFar };
  console.log('houses:', stats);
  return { update, plan, kit: info, boxes, group, stats, solid: houseSolid(plan, info), mat, tex, lay, L };   // (mat, L: the street props use the same material, propsmat.js)
}
