// Draws the rock and wall kit (whole-map plan, step 6): the kit's texture array (edges/tex, his Poly Haven 4K sets
// packed at 2048 and compressed on the card like the houses) and the boulder lines (edgekit.js), instanced, a near and
// a far version of each scanned boulder. Rocks are painted from the three sides in world space (no stretched texture
// on any face, and no two stones alike); mossier on shaded, north-facing and low faces. The road's edge material
// (roadmat.js) uses the same textures and painter for the rock faces, outcrops, terrace walls and goat pens.
import { createSpots } from './engine/spots.js';
import { openModel } from './engine/shapes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { packedArrays } from './texarray.js';
import { library, LIB_GLSL } from './engine/library.js';
import { made } from './engine/made.js';
import { placeKit } from './edgekit.js';
import { BASE } from './trackmesh.js';
import { meshCopies } from './cull.js';
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { kitLite } from './litepaint.js';

export const EDGE_TEX = ['rock', 'cliff', 'rockwall', 'mossy', 'drystone', 'rustic', 'field'];   // (Dec 22: 'retain' and 'concrete' were loaded and never painted, 25 MB)
export const KIT_LOD = { near: SCENE.kit.near, far: SCENE.kit.far, every: 8 };   // m: near version within, far version within, rebuild every

let texPromise = null;
// the kit's three arrays (alb, nrm, hao) and each layer's tile size, loaded once for both users
export function loadEdgeTextures(renderer, dir = './edges/tex/') {
  texPromise ??= (async () => {
    let meta = null;
    try { meta = await (await fetch(dir + 'layers.json')).json(); } catch { return null; }
    const tiles = EDGE_TEX.map((n) => meta.layers.find((l) => l.name === n)?.tile_m ?? 3);
    if (!PAINT_LITE) { const lib = library(renderer), at = lib.take(EDGE_TEX.map((n, i) => [`${dir}${n}_albedo.webp`, `${dir}${n}_normal.webp`, tiles[i]])); return { lib, at, tiles }; }
    const t = await packedArrays(EDGE_TEX.map((n) => `${dir}${n}_albedo.webp`), EDGE_TEX.map((n) => `${dir}${n}_normal.webp`), 2048, renderer, 'rock and wall kit', false, { hao: !PAINT_LITE, skip: PAINT_LITE ? [3] : [] });
    return { ...t, tiles };
  })();
  return texPromise;
}

export const kitUniforms = (t) => ({ ...(t.at ? { ...t.lib.uniforms, ekAt: { value: t.at } } : { ekAlb: { value: t.alb }, ekNrm: { value: t.nrm } }), ekTile: { value: t.tiles } });

// GLSL shared by the kit and the road's edges: read a layer from the three sides in world space
//   ekTri(layer, world position, world normal, k) -> colour (linear) and roughness, world normal, AO and height
export const EK_GLSL = PAINT_LITE ? kitLite(EDGE_TEX.length) : `
${LIB_GLSL}uniform vec2 ekAt[${EDGE_TEX.length}];
uniform float ekTile[${EDGE_TEX.length}];
float ekHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ekNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ekHash(i), ekHash(i + vec3(1, 0, 0)), f.x), mix(ekHash(i + vec3(0, 1, 0)), ekHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(ekHash(i + vec3(0, 0, 1)), ekHash(i + vec3(1, 0, 1)), f.x), mix(ekHash(i + vec3(0, 1, 1)), ekHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 ekLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
struct EkOut { vec3 alb; float rough; vec3 n; float ao; float h; };
EkOut ekTri(float layer, vec3 P, vec3 N, float k) {
  float t = ekTile[int(layer + 0.5)]; vec2 at = ekAt[int(layer + 0.5)];
  vec3 w = pow(abs(N), vec3(4.0)); w /= max(w.x + w.y + w.z, 1e-4);
  vec2 ux = P.zy / t + k, uy = P.xz / t + k * 1.7, uz = P.xy / t + k * 2.3;
  vec4 ax = lbRead(0, ux, at), ay = lbRead(0, uy, at), az = lbRead(0, uz, at);
  vec2 nx = lbRead(1, ux, at).rg * 2.0 - 1.0, ny = lbRead(1, uy, at).rg * 2.0 - 1.0, nz = lbRead(1, uz, at).rg * 2.0 - 1.0;
  vec2 hx = lbRead(2, ux, at).rg, hy = lbRead(2, uy, at).rg, hz = lbRead(2, uz, at).rg;
  EkOut o;
  vec4 a = ax * w.x + ay * w.y + az * w.z;
  o.alb = ekLinear(a.rgb); o.rough = a.a;
  vec2 ha = hx * w.x + hy * w.y + hz * w.z; o.h = ha.r; o.ao = ha.g;
  // each side's tangent-space normal swizzled into world space (the "whiteout" blend), then summed by weight
  vec3 tx = vec3(0.0, nx.y, nx.x) * sign(N.x), ty = vec3(ny.x, 0.0, ny.y) * sign(N.y), tz = vec3(nz.x, nz.y, 0.0) * sign(N.z);
  o.n = normalize(N + (tx * w.x + ty * w.y + tz * w.z) * 1.3);
  return o;
}`;

// The kit's own material for the instanced stones: standard lighting (sun, shadows, world light, haze all as usual),
// colour, roughness and normal from ekTri.
function kitMaterial(tex, wet = null) {
  const uniforms = { ...kitUniforms(tex),
    ekWetA: { value: new THREE.Vector4(...(wet ? wet.a : [0, 0, -1, -1e4])) }, ekWetB: { value: new THREE.Vector4(...(wet ? wet.b : [0, 0, -1, -1e4])) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEkW; varying vec3 vEkN; varying float vEkSeed;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 w = vec4(transformed, 1.0); vec3 n = objectNormal; float seed = 0.0;
  #ifdef USE_INSTANCING
    w = instanceMatrix * w; n = mat3(instanceMatrix) * n; seed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
  #endif
    vEkW = (modelMatrix * w).xyz; vEkN = normalize(mat3(modelMatrix) * n); vEkSeed = fract(seed); }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vEkW; varying vec3 vEkN; varying float vEkSeed;
uniform vec4 ekWetA, ekWetB;
float ekRough; vec3 ekWorldN;
${EK_GLSL}`)
      .replace('#include <map_fragment>', `
  vec3 Nw = normalize(vEkN);
  EkOut r = ekTri(2.0, vEkW, Nw, vEkSeed * 7.0);
  // moss and damp: on faces turned away from the sky and the sun (north), and low on the stone
  float moss = clamp(0.55 * smoothstep(0.2, -0.6, Nw.z) + 0.3 * smoothstep(0.6, -0.2, Nw.y) + 0.4 * ekNoise(vEkW * 0.7) - 0.35, 0.0, 1.0);
  ${PAINT_LITE ? 'EkOut m = ekMoss(r);' : 'EkOut m = ekTri(3.0, vEkW, Nw, vEkSeed * 5.0 + 0.3);'}
  vec3 alb = mix(r.alb, m.alb, moss); float rough = mix(r.rough, m.rough, moss);
  // each stone its own shade, and earth on its foot where it meets the ground
  alb *= 0.82 + 0.36 * vEkSeed;
  alb *= mix(1.0, r.ao * m.ao, 0.8);
  // Dec 21: wet stones at the water (his "wet rocks"): round the crossing up to a little over the river's level, and
  // everything in the waterfall's spray; darker, glossy, the moss slick
  float wetA = (1.0 - smoothstep(ekWetA.z * 0.85, ekWetA.z, length(vEkW.xz - ekWetA.xy))) * (1.0 - smoothstep(ekWetA.w + 0.4, ekWetA.w + 1.9, vEkW.y));
  float wetB = (1.0 - smoothstep(ekWetB.z * 0.6, ekWetB.z, length(vEkW.xz - ekWetB.xy))) * (1.0 - smoothstep(ekWetB.w, ekWetB.w + 3.0, vEkW.y));
  float wetM = clamp(max(wetA, wetB) * (0.75 + 0.25 * ekNoise(vEkW * 1.3)), 0.0, 1.0);
  // (Dec 22: gloss is wet stone against air; under the river's surface there is none, and drowned stones glittered through it)
  float inAir = smoothstep(ekWetA.w - 0.12, ekWetA.w + 0.04, vEkW.y); wetM *= mix(0.6, 1.0, inAir);
  alb *= 1.0 - 0.42 * wetM; rough = mix(rough, mix(0.95, 0.16, inAir), wetM);
  diffuseColor.rgb *= alb;
  ekRough = clamp(rough, mix(0.35, 0.12, wetM * inAir), 1.0);
  ekWorldN = normalize(mix(r.n, m.n, moss));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ekRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(ekWorldN, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => (PAINT_LITE ? 'peregrine-edgekit-lite' : 'peregrine-edgekit-4');
  return m;
}

// Builds the boulder lines into the scene. Returns { update(camX, camZ), pieces } (call update every frame).
export async function loadEdgeKit({ scene, camera, track, renderer, dir = './edges/', extra = null, wet = null, water = null }) {
  let rocks;
  try { rocks = (await (await fetch(dir + 'rocks/rocks.json')).json()).rocks; } catch { return null; }
  const height = track.ground ? track.ground.height : null;
  if (!height) return null;
  const tex = await loadEdgeTextures(renderer);
  if (!tex) return null;
  // extra(rocks, height): more pieces from elsewhere (the stones round the water, waterway.js)
  const pieces = made('edges.pieces', () => [...placeKit(track, rocks, height, water), ...(extra ? extra(rocks, height) : [])]);
  const loader = new GLTFLoader(), mat = kitMaterial(tex, wet), spots = createSpots(pieces, (p) => [p.x, p.y]);
  const models = {}, nearGeo = {};
  for (const name of Object.keys(rocks)) {
    const g = await openModel(loader, `${dir}rocks/${name}.glb`);
    const geo = {};
    g.scene.traverse((o) => { if (o.isMesh) geo[o.name.endsWith('far') ? 'far' : 'near'] = o.geometry; });
    const count = spots.most(KIT_LOD.far, (p) => p.model === name);
    nearGeo[name] = geo.near || geo.far;
    models[name] = {};
    for (const lod of ['near', 'far']) {
      if (!geo[lod]) continue;
      const im = new THREE.InstancedMesh(geo[lod], mat, Math.max(1, count));
      im.count = 0; im.castShadow = lod === 'near'; im.receiveShadow = true; im.name = `edgekit-${name}-${lod}`;
      scene.add(im); models[name][lod] = meshCopies(im, { scene, camera, shadow: geo.far });      // (only the copies in view: cull.js)
    }
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // a piece's matrix: the model stands with its foot at 0 (three.js y up), turned by yaw about the vertical
  const mats = pieces.map((p) => {
    Q.setFromAxisAngle(UP, p.yaw); S.set(p.sx, p.sz, p.sy); T.set(p.x, p.z - BASE, -p.y);
    return M.compose(T, Q, S).clone();
  });
  let lastX = Infinity, lastZ = Infinity;
  function update(cx, cz) {
    if (Math.hypot(cx - lastX, cz - lastZ) < KIT_LOD.every) return;
    lastX = cx; lastZ = cz;
    for (const name in models) for (const lod in models[name]) models[name][lod].count = 0;
    spots.near(cx, -cz, KIT_LOD.far).forEach((k) => {
      const p = pieces[k], d = Math.hypot(p.x - cx, -p.y - cz), lod = d < KIT_LOD.near ? 'near' : d < KIT_LOD.far ? 'far' : null;
      const im = lod && models[p.model][lod];
      if (!im) return;
      im.add(mats[k]);
    });
    for (const name in models) for (const lod in models[name]) models[name][lod].changed();
  }
  return { update, pieces, mat, nearGeo, rocks };
}
