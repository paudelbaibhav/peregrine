// Layer 3: the land round the track, made in Blender with the Peregrine Terrain add-on (blender/peregrine_terrain)
// and baked into terrain/: heights, two ground maps (which ground covers each spot) and five seamless ground
// textures. This file loads that bake and draws it. The road, walls and river come from trackmesh.js as before.
//
// Drawing: one three.js standard material (so the sun, shadows, sky light and haze work as on everything else),
// with its colour, roughness and bumps replaced by a blend of the five grounds:
// - each spot mixes the grounds the ground maps give it, sharpened by each texture's own height (stones poke
//   through soil, grass fills hollows), so borders look natural, not blurred;
// - every texture is read twice with shifted coordinates, picked by a slow noise, so it never repeats in a grid
//   (Inigo Quilez's "texture repetition" method 3: https://iquilezles.org/articles/texturerepetition/);
// - a large, slow colour variation, darker wet ground by the river and darker hollows break up big areas.
import { makeGround } from './ground.js';
import * as THREE from 'three';
import { BASE } from './trackmesh.js';
import { packedArrays } from './texarray.js';

export const GROUNDS = ['grass', 'soil', 'rock', 'gravel', 'city', 'field', 'furrows'];   // field, furrows: step 7 (terraced farmland, splat B alpha)

async function loadPixels(url, size) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size).data;
  // rows bottom-up, so texture t grows to the north like the world (the PNGs are saved top = north)
  const out = new Uint8Array(size * size * 4), row = size * 4;
  for (let y = 0; y < size; y++) out.set(d.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  return out;
}

async function arrayTexture(urls, size) {
  const layers = await Promise.all(urls.map((u) => loadPixels(u, size)));
  const data = new Uint8Array(size * size * 4 * layers.length);
  layers.forEach((l, i) => data.set(l, i * size * size * 4));
  const t = new THREE.DataArrayTexture(data, size, size, layers.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- heights
function heightField(meta, near, far) {
  const bil = (G, H, x, y) => {
    const fx = Math.max(0, Math.min(G.nx - 1.001, (x - G.minX) / G.step)), fy = Math.max(0, Math.min(G.ny - 1.001, (y - G.minY) / G.step));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * G.nx + i;
    return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + G.nx] * (1 - u) * v + H[k + G.nx + 1] * u * v;
  };
  const N = meta.near, F = meta.far;
  const inNear = (x, y) => x >= N.minX && x <= N.minX + (N.nx - 1) * N.step && y >= N.minY && y <= N.minY + (N.ny - 1) * N.step;
  // metres above sea level, like trackmesh.js' heightAt (x east, y north)
  return (x, y) => BASE + (inNear(x, y) ? bil(N, near, x, y) : bil(F, far, x, y));
}

function gridMesh(G, H, under) {
  const pos = new Float32Array(G.nx * G.ny * 3);
  let k = 0;
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const x = G.minX + i * G.step, y = G.minY + j * G.step;
    pos[k++] = x; pos[k++] = H[j * G.nx + i] - (under && under(x, y) ? 3 : 0); pos[k++] = -y;
  }
  const idx = new Uint32Array((G.nx - 1) * (G.ny - 1) * 6);
  k = 0;
  for (let j = 0; j < G.ny - 1; j++) for (let i = 0; i < G.nx - 1; i++) {
    const a = j * G.nx + i, b = a + 1, c = a + G.nx, d = c + 1;   // faces up (x east, z south)
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- the ground material
function groundMaterial(meta, tex) {
  const S = meta.splat;
  const uniforms = {
    pgSplatA: { value: tex.splatA }, pgSplatB: { value: tex.splatB },
    pgAlb: { value: tex.alb }, pgNrm: { value: tex.nrm }, pgHao: { value: tex.hao },
    pgSplatRect: { value: new THREE.Vector4(S.minX - S.step / 2, S.minY - S.step / 2, S.nx * S.step, S.ny * S.step) },
    pgTile: { value: GROUNDS.map((g) => meta.grounds[g].tile_m) },
    pgDebug: { value: +(new URLSearchParams(globalThis.location?.search || '').get('pgdebug') || 0) }, // 1: show which ground is where
    pgLook: { value: new THREE.Vector4(1.6, 0.55, 0.9, 1.0) }, // x bump strength, y wet darkening, z cavity, w macro variation
    pgAlt: { value: new THREE.Vector2(meta.altLow ?? 0, meta.altHigh ?? 100) },   // (Dec 21) the valley floor and the high ground, drawing metres
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPgWorld; varying vec3 vPgUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPgWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vPgUp = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPgWorld; varying vec3 vPgUp;
uniform sampler2D pgSplatA, pgSplatB;
uniform highp sampler2DArray pgAlb, pgNrm, pgHao;
uniform vec4 pgSplatRect, pgLook;
uniform vec2 pgAlt;
uniform float pgDebug;
uniform float pgTile[7];
float pgRough; vec3 pgN;
float pgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pgHash(i), pgHash(i + vec2(1, 0)), f.x), mix(pgHash(i + vec2(0, 1)), pgHash(i + vec2(1, 1)), f.x), f.y);
}
// read a ground texture with no visible repeat: two copies at offsets chosen by a slow noise, blended
vec4 pgRead(highp sampler2DArray t, vec2 uv, float layer, float k) {
  k = fract(k + pgNoise(uv * 0.6 + layer * 17.0));              // changes every tile or two, so neighbours differ
  float l = k * 8.0, f = fract(l), ia = floor(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec4 a = textureGrad(t, vec3(uv + oa, layer), dx, dy), b = textureGrad(t, vec3(uv + ob, layer), dx, dy);
  return mix(a, b, smoothstep(0.2, 0.8, f));
}
vec3 pgLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', `
  vec2 pgW = vec2(vPgWorld.x, -vPgWorld.z);                      // east, north (metres)
  vec2 suv = (pgW - pgSplatRect.xy) / pgSplatRect.zw;
  vec4 sa = texture(pgSplatA, suv), sb = texture(pgSplatB, suv);
  float w[7]; w[0] = sa.r; w[1] = sa.g; w[2] = sa.b; w[3] = sa.a; w[4] = sb.r;
  float k = pgNoise(pgW * 0.11);
  vec3 pgUpN = normalize(vPgUp);
  // Dec 21: a slope steeper than about 40 degrees is bare rock whatever the ground map says (the mountain road's new
  // walls and drops: no grass hangs on a cliff), soil showing between on the way to it
  { float cl = smoothstep(0.80, 0.62, pgUpN.y), sl = smoothstep(0.9, 0.78, pgUpN.y) * (1.0 - cl);
    for (int i = 0; i < 5; i++) if (i != 2) w[i] *= 1.0 - cl;
    w[2] = max(w[2], cl); w[1] = max(w[1], sl * 0.6 * (1.0 - w[4])); }
  // step 7: terraced farmland where the field map (splat B alpha) says, harvested rice stubble or ploughed plots by plot
  float pgFld = (1.0 - sb.a) * (1.0 - w[4]) * smoothstep(0.55, 0.8, pgUpN.y);
  for (int i = 0; i < 5; i++) w[i] *= 1.0 - pgFld;
  float pgFur = smoothstep(0.58, 0.66, pgNoise(pgW / 31.0 + 3.1));
  w[5] = pgFld * (1.0 - pgFur); w[6] = pgFld * pgFur;
  // each terrace a step: a bank of grass and soil every ~1.9 m of height, along the contour
  float pgBand = fract(vPgWorld.y / 1.9 + 0.35 * pgNoise(pgW * 0.03));
  float pgRiser = pgFld * smoothstep(0.86, 0.93, pgBand) * (1.0 - smoothstep(0.985, 1.0, pgBand));
  w[0] += pgRiser * 0.9; w[5] *= 1.0 - pgRiser; w[6] *= 1.0 - pgRiser;
  // furrows run along the contour: their texture turned to the slope's own direction
  vec2 pgDown = pgUpN.xz * vec2(1.0, -1.0); pgDown = length(pgDown) > 0.02 ? normalize(pgDown) : vec2(0.0, 1.0);
  float pgSteep = smoothstep(0.82, 0.6, pgUpN.y);                 // 0 below ~35 degrees, 1 past ~53
  vec2 pgSideW = pow(abs(pgUpN.xz), vec2(4.0)); pgSideW /= max(pgSideW.x + pgSideW.y, 1e-4);
  // Dec 21 (his drive: "the mountains are all one colour and texture"): the land's own rules, not noise alone.
  // Height above the valley floor (0 by the river, 1 on the high ground), which way a slope faces (the sun is in the
  // south: south faces dry out golden, north faces stay dark green and wooded), wetness (the ground map's wet layer
  // and the low ground: lush, mossy green), steepness (bare grey rock, scree and dry tufts on the way), and broad
  // patches of a hillside drier or greener than the next. The grass is tinted by them; rock shows through high up.
  float pgAltT = clamp((vPgWorld.y - pgAlt.x) / max(pgAlt.y - pgAlt.x, 1.0), 0.0, 1.0);
  float pgHoriz = max(length(pgUpN.xz), 1e-3), pgSouth = clamp(pgUpN.z / pgHoriz, -1.0, 1.0) * smoothstep(0.995, 0.85, pgUpN.y);
  float pgPatch = pgNoise(pgW * 0.009 + 11.0) * 0.65 + pgNoise(pgW * 0.031 - 5.0) * 0.35;
  float pgWetL = clamp(sb.g * 1.4 + smoothstep(0.22, 0.0, pgAltT) * 0.7, 0.0, 1.0);
  float pgDry = clamp(0.35 + 0.45 * pgSouth + 0.35 * (pgPatch - 0.5) * 2.0 + 0.25 * pgAltT - 0.9 * pgWetL, 0.0, 1.0);
  vec3 pgLush = vec3(0.70, 1.02, 0.62), pgGold = vec3(1.14, 1.0, 0.70), pgShade = vec3(0.68, 0.86, 0.66);
  vec3 pgGrassTint = mix(pgLush, pgGold, pgDry);
  pgGrassTint = mix(pgGrassTint, pgShade, smoothstep(0.1, 0.7, -pgSouth) * (1.0 - pgWetL) * 0.8);
  // (Dec 21, his drive: the second half read black) the tints change the hue, never darken: each kept at the
  // brightness of the grass as it was, the shaded faces only a touch darker
  pgGrassTint *= mix(1.0, 0.93, smoothstep(0.1, 0.7, -pgSouth)) / dot(pgGrassTint, vec3(0.299, 0.587, 0.114));
  // high and stony: rock and scree break through the grass on the upper slopes, in drifts along the contour
  float pgScree = smoothstep(0.45, 0.95, pgAltT) * smoothstep(0.42, 0.72, pgNoise(vec2(pgW.x * 0.05, vPgWorld.y * 0.35) + pgPatch)) * smoothstep(0.98, 0.86, pgUpN.y);
  w[2] = max(w[2], pgScree * 0.85 * (1.0 - w[4]) * (1.0 - pgFld)); w[0] *= 1.0 - pgScree * 0.7;
  vec4 A[7], NR[7]; float hb[7]; float hmax = -1.0;
  for (int i = 0; i < 7; i++) {
    A[i] = vec4(0.0); NR[i] = vec4(0.5, 0.5, 0.0, 1.0); hb[i] = -1.0;
    if (w[i] < 0.02) continue;
    vec2 uv = pgW / pgTile[i];
    if (i == 6) uv = vec2(dot(pgW, vec2(pgDown.y, -pgDown.x)), dot(pgW, pgDown)) / pgTile[i];
    A[i] = pgRead(pgAlb, uv, float(i), k);
    NR[i] = vec4(pgRead(pgNrm, uv, float(i), k).rg, pgRead(pgHao, uv, float(i), k).rg);   // normal x, y | height, AO
    // steep faces (rock and bare soil): read from the sides too, so a cut face never shows the texture stretched
    // down it (a three-way projection, weighted by how much the ground faces each way)
    if ((i == 1 || i == 2) && pgSteep > 0.01) {
      vec2 ux = vec2(vPgWorld.z, vPgWorld.y) / pgTile[i], uz = vec2(vPgWorld.x, vPgWorld.y) / pgTile[i];
      vec4 Ax = pgRead(pgAlb, ux, float(i), k + 0.3), Az = pgRead(pgAlb, uz, float(i), k + 0.6);
      vec2 Hx = pgRead(pgHao, ux, float(i), k + 0.3).rg, Hz = pgRead(pgHao, uz, float(i), k + 0.6).rg;
      vec2 side = pgSideW.x * Hx + pgSideW.y * Hz; vec4 As = pgSideW.x * Ax + pgSideW.y * Az;
      A[i] = mix(A[i], As, pgSteep); NR[i].ba = mix(NR[i].ba, side, pgSteep); NR[i].rg = mix(NR[i].rg, vec2(0.5), pgSteep * 0.6);
    }
    hb[i] = w[i] + NR[i].b * 0.35;                                // height-aware blend
    hmax = max(hmax, hb[i]);
  }
  vec3 alb = vec3(0.0); vec3 nt = vec3(0.0); float rough = 0.0, ao = 0.0, ws = 0.0;
  for (int i = 0; i < 7; i++) {
    float b = max(hb[i] - (hmax - 0.18), 0.0);
    vec3 pgC = pgLinear(A[i].rgb); if (i == 0) pgC *= pgGrassTint; else if (i == 2) pgC *= mix(vec3(1.0), vec3(1.02, 1.03, 1.06), pgAltT) * mix(1.0, 0.9, pgWetL);
    alb += pgC * b; rough += A[i].a * b; ao += NR[i].a * b;
    nt += vec3(NR[i].rg * 2.0 - 1.0, 0.0) * b; ws += b;
  }
  alb /= ws; rough /= ws; ao /= ws; nt /= ws;
  // big slow colour drift (no two hills the same), wet ground by the river, darker hollows
  float macro = 0.6 * pgNoise(pgW * 0.004) + 0.4 * pgNoise(pgW * 0.019 + 7.0);
  alb *= mix(1.0, 0.8 + 0.4 * macro, pgLook.w);
  alb *= mix(1.0, 1.0 - pgLook.y, sb.g); rough *= mix(1.0, 0.6, sb.g);
  alb *= clamp(1.0 - (sb.b - 0.5) * pgLook.z, 0.65, 1.15);
  alb *= mix(1.0, ao, 0.7);
  if (pgDebug > 0.5) alb = 0.25 * (w[0] * vec3(0.1, 0.6, 0.1) + w[1] * vec3(0.6, 0.3, 0.1) + w[2] * vec3(0.2, 0.2, 0.8) + w[3] * vec3(0.9, 0.9, 0.9) + w[4] * vec3(0.9, 0.5, 0.0));
  diffuseColor.rgb *= alb;
  pgRough = clamp(rough, 0.3, 1.0);
  nt.xy *= pgLook.x; pgN = normalize(vec3(nt.xy, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pgRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 T = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    T = normalize(T - normal * dot(normal, T));
    vec3 B = cross(normal, T);
    normal = normalize(T * pgN.x + B * pgN.y + normal * pgN.z);
  }`);
  };
  m.customProgramCacheKey = () => 'peregrine-ground-4';
  m.userData.uniforms = uniforms;
  return m;
}

// ---------------------------------------------------------------- load
export async function loadBakedTerrain(dir = './terrain/', { texSize = 2048, renderer = null } = {}) {
  let meta;
  try { const r = await fetch(dir + 'terrain.json'); if (!r.ok) return null; meta = await r.json(); } catch { return null; }
  const bin = async (f) => new Float32Array(await (await fetch(dir + f)).arrayBuffer());
  const [near, far] = await Promise.all([bin(meta.near.file), bin(meta.far.file)]);
  const tl = new THREE.TextureLoader();
  const splat = (f) => tl.loadAsync(dir + f).then((t) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16; return t; });
  // the five grounds at 2048, compressed on the graphics card (texarray.js), as the houses
  const [splatA, splatB, tex] = await Promise.all([splat(meta.splat.files[0]), splat(meta.splat.files[1]),
    packedArrays(GROUNDS.map((g) => dir + meta.grounds[g].albedo), GROUNDS.map((g) => dir + meta.grounds[g].normal), texSize, renderer, 'ground')]);
  { const hs = []; for (let k = 0; k < near.length; k += 97) if (Number.isFinite(near[k])) hs.push(near[k]); hs.sort((a, b) => a - b);
    meta.altLow = hs[Math.floor(hs.length * 0.08)]; meta.altHigh = hs[Math.floor(hs.length * 0.97)]; }
  const material = groundMaterial(meta, { splatA, splatB, ...tex });
  const N = meta.near;
  const inside = (x, y) => x > N.minX + 20 && x < N.minX + (N.nx - 1) * N.step - 20 && y > N.minY + 20 && y < N.minY + (N.ny - 1) * N.step - 20;
  const meshes = [new THREE.Mesh(gridMesh(meta.near, near), material), new THREE.Mesh(gridMesh(meta.far, far, inside), material)];
  meshes[0].name = 'terrain'; meshes[1].name = 'terrain-far';
  for (const m of meshes) { m.receiveShadow = true; m.castShadow = true; }
  return { meta, meshes, material, heightAt: heightField(meta, near, far), ground: makeGround(meta, near, far) };
}
