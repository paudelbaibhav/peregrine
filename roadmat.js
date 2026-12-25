// Draws layer 5 (road.js) in the browser: the painted road with its shoulders, the edges, and the rail posts.
// Same approach as terrain.js: one three.js standard material each (so the sun, shadows, sky light and haze work as
// on everything else), with colour, roughness and bumps replaced by our texture sets (road/, made by
// tools/road/make_road_textures.py) and painted details worked out in the shader:
// - yellow edge lines and a yellow dashed centre line on asphalt (Nepal's highways, M1/M2), slightly worn,
//   anti-aliased with screen-space derivatives so they don't shimmer at distance;
// - darker, smoother wheel paths on asphalt, two flattened ruts on gravel, dust blown in at the road edges;
// - shoulders: loose gravel on the mountain and by the river, a stone kerb and gutter in the city;
// - a ragged edge where asphalt turns to gravel (T3), wet dark stones at the ford.
// No new collision: road.js puts every edge face exactly on the wall line track.js already drives on.
import * as THREE from 'three';
import { packedArrays } from './texarray.js';
import { library, LIB_GLSL } from './engine/library.js';
import { made } from './engine/made.js';
import { WORLD } from './world.js';
import { loadEdgeTextures, kitUniforms, EK_GLSL } from './edgekitmat.js';
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { roadLite, NOISE, NET_PAINT } from './litepaint.js';
import { ROAD_TEX, VARIANT_OF, TEX_EXT, TILE, EDGE_KINDS, POST, BANNER, FORD_OPEN, roadPlan, buildRoadSurface, buildEdges } from './road.js';

async function loadPixels(url, size) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size).data;
  const out = new Uint8Array(size * size * 4), row = size * 4;   // rows bottom-up, as terrain.js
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
  t.generateMipmaps = true; t.anisotropy = SCENE.pictures.sharp;
  t.needsUpdate = true;
  return t;
}

const COMMON = PAINT_LITE ? `${NOISE}
vec4 pgReadOf(highp sampler2DArray t, vec2 uv, float layer, float pic, float k) { return texture(t, vec3(uv, pic)); }
vec4 pgRead(highp sampler2DArray t, vec2 uv, float layer, float k) { return texture(t, vec3(uv, layer)); }
float pgBand(float x, float c, float w) { float d = abs(x - c) - w * 0.5, fw = max(fwidth(x), 1e-4); return 1.0 - smoothstep(-fw, fw, d); }
` : `
float pgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pgHash(i), pgHash(i + vec2(1, 0)), f.x), mix(pgHash(i + vec2(0, 1)), pgHash(i + vec2(1, 1)), f.x), f.y);
}
vec4 pgReadOf(highp sampler2DArray t, vec2 uv, float layer, float pic, float k) {    // no visible repeat (terrain.js, IQ method 3); pic: which picture, shifted as layer's is
  k = fract(k + pgNoise(uv * 0.6 + layer * 17.0));
  float l = k * 8.0, f = fract(l), ia = floor(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec4 a = textureGrad(t, vec3(uv + oa, pic), dx, dy), b = textureGrad(t, vec3(uv + ob, pic), dx, dy);
  return mix(a, b, smoothstep(0.2, 0.8, f));
}
vec4 pgRead(highp sampler2DArray t, vec2 uv, float layer, float k) { return pgReadOf(t, uv, layer, layer, k); }
vec3 pgLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
// a band |x - c| < w/2, softened over one pixel so thin lines don't sparkle at distance
float pgBand(float x, float c, float w) { float d = abs(x - c) - w * 0.5, fw = max(fwidth(x), 1e-4); return 1.0 - smoothstep(-fw, fw, d); }
`;

// the same, from the picture shelf
const SHELF_READ = `
vec4 pgShelf(int t, vec2 uv, vec2 at, float layer, float k) {
  k = fract(k + pgNoise(uv * 0.6 + layer * 17.0));
  float l = k * 8.0, f = fract(l), ia = floor(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0)), dx = dFdx(uv), dy = dFdy(uv);
  return mix(lbGet(t, uv + oa, at, dx, dy), lbGet(t, uv + ob, at, dx, dy), smoothstep(0.2, 0.8, f));
}
`;

// ---------------------------------------------------------------- the road and its shoulders
function roadMaterial(tex, look) {
  const uniforms = {
    ...(tex.at ? { ...tex.lib.uniforms, rdAt: { value: tex.at } } : { rdAlb: { value: tex.alb }, rdNrm: { value: tex.nrm } }),
    rdTile: { value: ROAD_TEX.map((t) => TILE[t]) },
    rdLook: { value: look },     // x bump, y paint brightness, z wear, w debug
    rdPud: { value: new THREE.Vector4(...(WORLD.puddles.length ? WORLD.puddles : [1e6, 1e6, 1e6, 1e6])) },   // m round the lap: the puddles before and after the crossing
    rdOpen: { value: new THREE.Vector3(-1e6, 0, 0) },   // (Dec 21) the river crossing: no road drawn within y m of s = x, a ragged z m edge
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 rdUv; attribute vec4 rdRoad; attribute vec4 rdSurf; attribute vec3 rdTan;
varying vec2 vRdUv; varying vec4 vRdRoad; varying vec4 vRdSurf; varying vec3 vRdTan;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRdUv = rdUv; vRdRoad = rdRoad; vRdSurf = rdSurf; vRdTan = rdTan;`);
    const lite = PAINT_LITE && roadLite(FORD_OPEN);
    shader.fragmentShader = (lite ? shader.fragmentShader.replace('#include <common>', '#include <common>' + lite.common).replace('#include <map_fragment>', lite.map) : shader.fragmentShader)
      .replace('#include <common>', lite ? '#include <common>' : `#include <common>
varying vec2 vRdUv; varying vec4 vRdRoad; varying vec4 vRdSurf; varying vec3 vRdTan;
${LIB_GLSL}uniform vec2 rdAt[13];
uniform float rdTile[13];
const int rdVar[13] = int[13](0, 1, 2, 3, 0, 0, 0, 1, 1, 2, 3, 3, 3);
uniform vec4 rdLook, rdPud; uniform vec3 rdOpen;
float rdRough; vec3 rdN;
${COMMON}${SHELF_READ}`)
      .replace('#include <map_fragment>', `
  float d = vRdUv.x, s = vRdUv.y, hw = vRdRoad.x, ad = abs(d);
  // Dec 21 (his call): no road at the river crossing, the car drives through the river over its bed; the gravel ends
  // in a ragged edge on each bank, never a straight line across
  { float nz = pgNoise(vec2(d * 0.45, s * 0.3) + 2.0) * 0.6 + pgNoise(vec2(d * 1.3, s * 1.1)) * 0.4;
    float dS = abs(s - rdOpen.x);
    if (rdOpen.y > 0.0 && dS < rdOpen.y - rdOpen.z * nz) discard;
    // (Dec 21, his "the perfect line boundary") the road doesn't end in a slab: over the last 24 m before the water
    // it frays from the sides inward into the gravel bar, unevenly, so the water's edge meets loose gravel, not a kerb
    if (rdOpen.y > 0.0 && dS < rdOpen.y + ${FORD_OPEN.fray.toFixed(1)}) {
      float keepW = mix(0.4, hw + 3.2, smoothstep(rdOpen.y - 3.0, rdOpen.y + ${FORD_OPEN.fray.toFixed(1)}, dS)) + (nz - 0.5) * 3.0 + (pgNoise(vec2(d, s) * 2.1) - 0.5) * 0.8;
      if (ad > keepW) discard;
    } }
  float onRoad = 1.0 - smoothstep(hw - 0.02, hw + 0.02, ad);
  float k = pgNoise(vec2(d, s) * 0.13);
  vec4 w = vRdSurf;
  // where asphalt meets gravel the edge is ragged, not a straight blend (T3)
  float rag = pgNoise(vec2(d * 0.9, s * 0.35)) - 0.5;
  float ag = w.x / max(w.x + w.w, 1e-3);
  float agR = smoothstep(0.35, 0.65, ag + rag * 0.7);
  if (w.x + w.w > 0.02) { float t = w.x + w.w; w.x = t * agR; w.w = t * (1.0 - agR); }
  // the shoulders: city kerb and gutter are stone slabs; elsewhere the road's own surface runs on to the rail
  // (his call, Dec 20: the pale loose-gravel strip beside the asphalt looked bad)
  float city = w.y + w.z;
  if (onRoad < 0.5) { w = vec4(w.x, 0.0, city, w.w); }
  // the city's front yards (track.js YARDS: past the kerb and gutter, up to the house fronts): brick paving like the
  // street, with stone slabs in patches by the doors (Bhaktapur's frontages are laid in brick)
  float yardM = smoothstep(hw + 0.8, hw + 1.1, ad) * city;
  if (yardM > 0.0) { float slab = smoothstep(0.7, 0.82, pgNoise(vec2(d, s) * 0.3 + 7.0)); w = mix(w, vec4(0.0, city * (1.0 - slab), city * slab, 0.0), yardM); }
  // Each surface is drawn from several sets (his Dec 20 downloads) in random patches that fade into each other:
  // every set has its own slow noise field, raised to a high power so one set holds a patch and gives way softly
  // at its edges. Patches are a few metres to about 20 m, never bands, never the same twice.
  // On gravel the rocky set gathers at the road's edges and the fine packed set in the tyre tracks.
  float pw[13]; float pSum[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float edgeM = smoothstep(hw - 2.5, hw - 0.4, ad), rutM = 1.0 - smoothstep(0.15, 0.45, abs(ad - 0.8));
  for (int i = 0; i < 13; i++) {
    float fi = float(i);
    float f = 0.65 * pgNoise(vec2(d, s) * 0.045 + vec2(17.3, 5.1) * fi) + 0.35 * pgNoise(vec2(d, s) * 0.14 + vec2(3.7, 11.9) * fi);
    if (i == 10) f += 0.3 * edgeM;
    if (i == 11) f += 0.3 * rutM;
    pw[i] = pow(clamp(f, 0.0, 1.0), 8.0);
    pSum[rdVar[i]] += pw[i];
  }
  vec3 alb = vec3(0.0), nt = vec3(0.0); float rough = 0.0, ao = 0.0, ws = 0.0;
  for (int i = 0; i < 13; i++) {
    int sf = rdVar[i];
    float wi = w[sf] * pw[i] / max(pSum[sf], 1e-6);
    if (wi < 0.01) continue;
    vec2 uv = vec2(d, s) / rdTile[i];
    vec4 A = pgShelf(0, uv, rdAt[i], float(i), k), N = pgShelf(1, uv, rdAt[i], float(i), k), HA = pgShelf(2, uv, rdAt[i], float(i), k);
    alb += pgLinear(A.rgb) * wi; rough += A.a * wi; ao += HA.g * wi; nt += vec3(N.rg * 2.0 - 1.0, 0.0) * wi; ws += wi;
  }
  alb /= ws; rough /= ws; ao /= ws; nt /= ws;
  float macro = 0.6 * pgNoise(vec2(d, s) * 0.02) + 0.4 * pgNoise(vec2(d, s) * 0.11 + 3.0);
  alb *= 0.88 + 0.24 * macro;
  // asphalt: wheel paths darker and polished, a faint oil line in each lane, lines painted on top
  float lanes = abs(abs(d) - hw * 0.5);                      // distance from each lane's centre
  // (soft-edged and broken up by noise: the first snapshots showed them as hard stripes)
  float patchy = 0.55 + 0.45 * pgNoise(vec2(d * 0.7, s * 0.05));
  float wheel = smoothstep(0.75, 0.15, abs(lanes - 0.85)) * w.x * onRoad * rdLook.z * patchy;
  alb *= 1.0 - 0.08 * wheel; rough -= 0.06 * wheel;
  alb *= 1.0 - 0.05 * smoothstep(0.5, 0.0, lanes) * w.x * onRoad * rdLook.z * patchy;
  float wear = 0.75 + 0.25 * pgNoise(vec2(d * 3.0, s * 0.7));          // paint worn in patches
  float kindR = floor(vRdRoad.w + 0.02), markR = clamp((vRdRoad.w - kindR) / 0.9, 0.0, 1.0);      // the roads past the lap (net.js ROAD_KIND.mark): 0 the lap, 1 the highway, 2 a main road, 3 a lane
  float edgeL = pgBand(ad, hw - 0.30, 0.15);
  float dash = pgBand(d, 0.0, 0.15) * smoothstep(0.40, 0.38, fract(s / 8.0)) * smoothstep(0.0, 0.02, fract(s / 8.0));   // 3 m dash, 5 m gap
  float paint = clamp(edgeL + dash, 0.0, 1.0) * w.x * wear;
  vec3 yellow = vec3(0.62, 0.38, 0.03) * rdLook.y;
  #define RD_LOOSE_A pgShelf(0, vec2(d, s) / rdTile[10], rdAt[10], 10.0, k)
  #define RD_LOOSE_N (pgShelf(1, vec2(d, s) / rdTile[10], rdAt[10], 10.0, k).rg * 2.0 - 1.0)
  ${NET_PAINT}  alb = mix(alb, yellow, paint); rough = mix(rough, 0.62, paint); nt.xy *= 1.0 - paint * 0.8;
  // gravel: two flattened ruts, darker and smoother
  float rut = (pgBand(d, 0.8, 0.7) + pgBand(d, -0.8, 0.7)) * w.w * onRoad * step(kindR, 3.5);   // where ride.js has them
  alb *= 1.0 - 0.14 * rut; nt.xy *= 1.0 - 0.6 * rut;
  // dust from the shoulders blown onto the last half metre of road (not in the city)
  float dust = (1.0 - smoothstep(0.0, 0.6, hw - ad)) * onRoad * (1.0 - city);
  alb = mix(alb, vec3(0.20, 0.19, 0.17), 0.15 * dust * (0.6 + 0.4 * pgNoise(vec2(d, s) * 2.0)));
  // city kerb: a slightly raised-looking stone strip at the road edge, then a darker gutter
  float kerb = pgBand(ad, hw + 0.125, 0.25) * city;
  float gutter = pgBand(ad, hw + 0.42, 0.34) * city;
  alb *= 1.0 + 0.25 * kerb - 0.35 * gutter;
  // the ford: wet, dark, shiny stones
  alb *= 1.0 - 0.45 * max(vRdRoad.z, 0.0); rough *= 1.0 - 0.55 * max(vRdRoad.z, 0.0);
  // Dec 21 (his drive: "leftover puddles with reflections"): either side of the crossing, water left standing in the
  // ruts and hollows of the gravel and on the shoulders, still and mirror-flat, with a dark wet ring round each
  float pudM = 0.0;
  {
    float zone = smoothstep(rdPud.x, rdPud.x + 40.0, s) * (1.0 - smoothstep(rdPud.y - 10.0, rdPud.y, s))
               + smoothstep(rdPud.z, rdPud.z + 10.0, s) * (1.0 - smoothstep(rdPud.w - 40.0, rdPud.w, s));
    if (zone > 0.0) {
      float pn = 0.7 * pgNoise(vec2(d * 0.42, s * 0.16) + 31.0) + 0.3 * pgNoise(vec2(d * 1.3, s * 0.6) + 5.0);
      pn += 0.12 * rutM * onRoad + 0.08 * (1.0 - onRoad);         // they gather in the ruts and off the crown
      float pud = smoothstep(0.64, 0.68, pn) * zone, ring = smoothstep(0.55, 0.64, pn) * zone;
      alb *= 1.0 - 0.32 * ring - 0.25 * pud;                     // wet ground round it, the water darker still
      rough = mix(rough, rough * 0.55, ring); rough = mix(rough, 0.02, pud);
      nt.xy *= 1.0 - 0.95 * pud; pudM = pud;                     // still water: flat as a mirror
    }
  }
  // shoulders a touch darker and rougher than the road (loose, not driven on); yards dusty, darker by the walls
  alb *= mix(0.82, 1.0, max(onRoad, step(3.5, kindR))); rough = mix(min(rough + 0.08, 1.0), rough, onRoad);
  float wallD = vRdRoad.y - ad;                                  // m to the house fronts
  alb *= 1.0 - 0.22 * yardM * (1.0 - smoothstep(0.0, 0.8, wallD)) * (0.6 + 0.4 * pgNoise(vec2(d, s) * 1.3));
  alb = mix(alb, alb * vec3(1.08, 1.0, 0.9), 0.35 * yardM * pgNoise(vec2(d, s) * 0.35 + 2.0));
  alb *= mix(1.0, ao, 0.6);
  if (rdLook.w > 0.5) alb = 0.25 * (w.x * vec3(0.1, 0.1, 0.1) + w.y * vec3(0.8, 0.3, 0.1) + w.z * vec3(0.4, 0.4, 0.8) + w.w * vec3(0.9, 0.9, 0.7));
  diffuseColor.rgb *= alb;
  rdRough = clamp(rough, mix(0.25, 0.02, pudM), 1.0);
  nt.xy *= rdLook.x; rdN = normalize(vec3(nt.xy, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rdRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 B = normalize((viewMatrix * vec4(vRdTan, 0.0)).xyz);      // along the road (texture +y)
    B = normalize(B - normal * dot(normal, B));
    vec3 T = cross(normal, B);                                       // to the left (texture +x)
    normal = normalize(T * rdN.x + B * rdN.y + normal * rdN.z);
  }`);
  };
  m.customProgramCacheKey = () => (PAINT_LITE ? 'peregrine-road-lite' : 'peregrine-road-5');
  m.userData.uniforms = uniforms;
  return m;
}

// ---------------------------------------------------------------- the edges
// kinds (road.js EDGE_KINDS): 0 rail, 1 retain, 2 parapet, 3 drystone, 4 gabion, 5 brickwall
function edgeMaterial(tex) {
  const uniforms = { edPic: { value: tex.alb }, edTile: { value: TILE.stones }, edText: { value: tex.text } };
  const K = tex.kit;     // the rock and wall kit's textures (edgekitmat.js) for the boundary plan's shapes, kinds 10 and up
  if (K) Object.assign(uniforms, kitUniforms(K));
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 edUv; attribute float edKind; varying vec2 vEdUv; varying float vEdKind; varying vec3 vEdObjN; varying vec3 vEdW;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vEdUv = edUv; vEdKind = edKind; vEdObjN = normal; vEdW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vEdUv; varying float vEdKind; varying vec3 vEdObjN; varying vec3 vEdW;
uniform highp sampler2DArray edPic;      // (0: the river stones' colour, 1: the way they face)
${K ? EK_GLSL : ''}
vec3 edWorldN; float edUseW;
uniform float edTile;
uniform sampler2D edText;
float edRough; float edMetal; vec3 edN;
${COMMON}`)
      .replace('#include <map_fragment>', `
  edUseW = 0.0; edWorldN = vec3(0.0, 1.0, 0.0);
  int kind = int(vEdKind + 0.5);
  float s = vEdUv.x, v = vEdUv.y, top = step(4.5, v); if (top > 0.5) v -= 5.0;
  vec2 uv = vec2(s, v);
  float k = pgNoise(uv * 0.13);
  vec4 St = pgRead(edPic, uv / edTile, 0.0, k), StN = pgReadOf(edPic, uv / edTile, 0.0, 1.0, k);
  vec3 stone = pgLinear(St.rgb); vec3 alb; float rough = St.a; vec2 nt = StN.rg * 2.0 - 1.0; float metal = 0.0;
  vec3 concrete = vec3(0.30, 0.29, 0.27) * (0.85 + 0.3 * pgNoise(uv * 3.0));
  if (kind == 0) {            // rail: galvanised steel, black-and-white panels along it (M2)
    float stripe = step(0.5, fract(s / 2.0));
    alb = mix(vec3(0.62, 0.62, 0.60), vec3(0.03), stripe) * (0.9 + 0.1 * pgNoise(uv * 8.0));
    rough = mix(0.38, 0.55, stripe); metal = mix(0.65, 0.0, stripe); nt = vec2(0.0);
  } else if (kind == 1) {     // retaining wall: river stones set in grey concrete (M1), plain concrete cap
    float sh = StN.b;
    float inStone = smoothstep(0.42, 0.55, sh);
    alb = mix(concrete, stone * 0.9, inStone); nt *= inStone; rough = mix(0.9, rough, inStone);
    if (top > 0.5) { alb = concrete * 1.15; nt = vec2(0.0); rough = 0.85; }
  } else if (kind == 2) {     // hairpin parapet: rubble stone in dark mortar, lime-washed stone cap
    vec4 B = pgRead(edPic, uv / (edTile * 2.2), 0.0, k + 0.37);
    alb = pgLinear(B.rgb) * 0.8; nt *= 1.4;
    if (top > 0.5 || v > 0.80) { alb = vec3(0.55, 0.54, 0.50) * (0.85 + 0.2 * pgNoise(uv * 4.0)); nt = vec2(0.0); rough = 0.8; }
  } else if (kind == 3) {     // dry-stone wall: bigger stones, no mortar, pale and dusty (R2)
    vec4 B = pgRead(edPic, uv / (edTile * 2.8), 0.0, k + 0.61);
    alb = mix(pgLinear(B.rgb), vec3(0.40, 0.37, 0.33), 0.25); nt *= 1.6;
  } else if (kind == 4) {     // gabion: river stones behind a 10 cm wire grid
    float wire = max(pgBand(fract(s * 10.0), 0.5, 0.08), pgBand(fract(v * 10.0), 0.5, 0.08));
    alb = mix(stone, vec3(0.38, 0.38, 0.37), wire); metal = 0.6 * wire; rough = mix(rough, 0.45, wire);
  } else if (kind >= 6 && kind <= 8) {   // racing banner (his call, Dec 20): printed panels with the game's name
    float P = ${BANNER.panel.toFixed(1)}, H = ${BANNER.height.toFixed(2)};
    float idx = floor(s / P), u = fract(s / P), vv = clamp(v / H, 0.0, 1.0);
    if (kind == 8) u = 1.0 - u;                         // the right side's print runs the other way, so it reads from the road
    float h = fract(sin(idx * 12.9898) * 43758.5453);
    vec3 bg = h < 0.3 ? vec3(0.42, 0.02, 0.02) : h < 0.55 ? vec3(0.015, 0.03, 0.12) : h < 0.8 ? vec3(0.012) : vec3(0.70, 0.70, 0.68);
    vec3 ink = h < 0.8 ? vec3(0.82, 0.82, 0.80) : vec3(0.42, 0.02, 0.02);
    float txt = texture2D(edText, vec2(u, vv)).r;
    // a chequered racing strip along the top and bottom
    float edge = step(vv, 0.09) + step(0.91, vv);
    float cheq = mod(floor(s / 0.09) + floor(vv / 0.045), 2.0);
    alb = mix(bg, ink, txt);
    alb = mix(alb, mix(vec3(0.012), vec3(0.75), cheq), edge);
    if (v < 0.0) alb = vec3(0.02);                       // below the road edge: the board's dark foot
    if (kind == 7 || top > 0.5) alb = vec3(0.05, 0.05, 0.055);   // plain back and top
    rough = 0.55; nt = vec2(0.0); metal = 0.0;
  } else if (kind == 9) {     // the top of the temple square's platform (layer 6): worn stone flags (its brick face: citywalls.js)
    vec4 B = pgRead(edPic, uv / (edTile * 3.0), 0.0, k + 0.2); alb = mix(pgLinear(B.rgb), vec3(0.30, 0.27, 0.24), 0.55); nt *= 0.6; rough = 0.85;
  } else if (kind >= 10) {    // the boundary plan's shapes (steps 2 and 6)
    ${K ? `// the rock and wall kit (step 6): rock faces, outcrops and river banks in scanned rock, terrace walls in dry stone,
    // goat pens in old rubble, read from the three sides in world space (no stretched face); moss and damp on shaded,
    // north-facing and low faces, darker earth at the foot
    vec3 Nw = normalize(vEdObjN);
    float lay = kind == 10 ? (v > 0.45 ? 1.0 : 0.0) : kind == 11 || kind == 13 ? 2.0 : kind == 12 ? (top > 0.5 && v > 0.62 ? 6.0 : 4.0) : 5.0;   // (v on a top: metres back from the face)
    EkOut r = ekTri(lay, vEdW, Nw, floor(s / 37.0) * 0.21);
    float moss = (kind == 12 || kind == 15 || lay > 5.5) ? 0.0 : clamp(0.5 * smoothstep(0.2, -0.6, Nw.z) + 0.35 * smoothstep(0.35, 0.0, v) + 0.45 * ekNoise(vEdW * 0.35) - 0.4, 0.0, 1.0);
    ${PAINT_LITE ? 'EkOut m = ekMoss(r);' : 'EkOut m = ekTri(3.0, vEdW, Nw, 0.37);'}
    alb = mix(r.alb, m.alb, moss) * mix(1.0, r.ao, 0.8); rough = mix(r.rough, m.rough, moss);
    alb *= mix(0.65, 1.0, smoothstep(-0.2, 0.25, v));                 // earth splashed on the foot
    edWorldN = normalize(mix(r.n, m.n, moss)); edUseW = 1.0; nt = vec2(0.0); metal = 0.0;` : `
    float g = kind == 10 ? 0.14 : kind == 11 ? 0.16 : kind == 12 ? 0.19 : kind == 13 ? 0.17 : kind == 14 ? 0.15 : kind == 15 ? 0.2 : 0.1;
    float grid = max(pgBand(fract(s), 0.5, 0.012), pgBand(fract(v), 0.5, 0.012));
    alb = vec3(g) * (1.0 - 0.25 * grid) * (top > 0.5 ? 1.12 : 1.0); rough = 0.9; nt = vec2(0.0); metal = 0.0;`}
  } else {                    // the stand-in walls of ?houses=off: rubble, dressed stone at the foot and the cap (the city's real walls: citywalls.js)
    alb = stone * vec3(0.9, 0.62, 0.5);
    if (v < 0.40 || top > 0.5 || v > 3.0) { alb = vec3(0.24, 0.23, 0.21) * (0.85 + 0.3 * pgNoise(uv * 2.5)); nt = StN.rg * 2.0 - 1.0; nt *= 0.5; rough = 0.85; }
  }
  diffuseColor.rgb *= alb;
  edRough = clamp(rough, 0.25, 1.0); edMetal = metal;
  edN = normalize(vec3(nt * 1.2, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = edRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = edMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 T = cross(up, normal); if (dot(T, T) < 1e-4) T = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    T = normalize(T); vec3 B = cross(normal, T);
    normal = normalize(T * edN.x + B * edN.y + normal * edN.z);
    if (edUseW > 0.5) normal = normalize((viewMatrix * vec4(edWorldN, 0.0)).xyz);
  }`);
  };
  m.customProgramCacheKey = () => 'peregrine-edges-2';
  return m;
}

// The banners' print: the game's name, white on black (the shader colours it), drawn once on a canvas.
function bannerText() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 270;   // 8 m x 1.05 m panel
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 170px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  g.fillText('PEREGRINE', c.width / 2, c.height / 2 + 6);
  // two speed slashes either side of the name
  g.save(); g.transform(1, 0, -0.35, 1, 0, 0);
  for (const x of [250, 300, 1850, 1900]) g.fillRect(x + 50, 95, 22, 90);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = SCENE.pictures.sharp; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---------------------------------------------------------------- build and add to the scene
// still: the world's squares (engine/squares.js), which hold the road's and the walls' shapes; without them they are built here
export async function loadRoad({ scene, track, heightAt, houses = null, dir = './road/', renderer = null, still = null }) {
  const plan = still ? null : roadPlan(track, heightAt, houses);
  // the 13 road layers at 2048 (his 4K sets, step 5 of the whole-map plan), compressed on the card like the houses
  const pairs = ROAD_TEX.map((t) => ['albedo', 'normal'].map((k) => `${dir}${t}_${k}.${TEX_EXT(t)}`).concat(TILE[t])), shelf = async () => { const lib = library(renderer), at = lib.take(pairs); return { lib, at }; };
  const [rt, ea] = await Promise.all([
    !PAINT_LITE ? shelf() : packedArrays(ROAD_TEX.map((t) => `${dir}${t}_albedo.${TEX_EXT(t)}`), ROAD_TEX.map((t) => `${dir}${t}_normal.${TEX_EXT(t)}`), 2048, renderer, 'road', false, { hao: !PAINT_LITE, skip: PAINT_LITE ? [3, 5, 6, 8, 9, 12] : [] }),
    arrayTexture(['albedo', 'normal'].map((k) => `${dir}stones_${k}.png`), 512),
  ]);
  const debug = +(new URLSearchParams(globalThis.location?.search || '').get('roaddebug') || 0);

  const surface = roadMaterial(rt, new THREE.Vector4(1.3, 1.0, 1.0, debug));
  if (track.river) surface.userData.uniforms.rdOpen.value.set(track.points[track.river.i].s, FORD_OPEN.half, FORD_OPEN.rag);
  const wall = edgeMaterial({ alb: ea, text: bannerText(), kit: await loadEdgeTextures(renderer) });
  if (still) { const road = still.use('road-layer5', { material: surface }), edges = still.use('wall-layer5', { material: wall }); scene.add(road, edges); return { plan, road, edges, posts: railPosts(scene, made('road.posts')) }; }
  const S = buildRoadSurface(track, plan, heightAt);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3));
  g.setAttribute('rdUv', new THREE.Float32BufferAttribute(S.uv, 2));
  g.setAttribute('rdRoad', new THREE.Float32BufferAttribute(S.road, 4));
  g.setAttribute('rdSurf', new THREE.Float32BufferAttribute(S.surf, 4));
  g.setAttribute('rdTan', new THREE.Float32BufferAttribute(S.tan, 3));
  g.setIndex(S.idx); g.computeVertexNormals();
  const road = new THREE.Mesh(g, surface);
  road.name = 'road-layer5'; road.receiveShadow = true;
  scene.add(road);

  const Ed = buildEdges(track, plan, heightAt);
  const ge = new THREE.BufferGeometry();
  ge.setAttribute('position', new THREE.Float32BufferAttribute(Ed.pos, 3));
  ge.setAttribute('normal', new THREE.Float32BufferAttribute(Ed.nrm, 3));
  ge.setAttribute('edUv', new THREE.Float32BufferAttribute(Ed.uv, 2));
  ge.setAttribute('edKind', new THREE.Float32BufferAttribute(Ed.kind, 1));
  ge.setIndex(Ed.idx);
  const edges = new THREE.Mesh(ge, wall);
  edges.name = 'wall-layer5'; edges.castShadow = true; edges.receiveShadow = true;
  scene.add(edges);

  return { plan, road, edges, posts: railPosts(scene, made('road.posts', () => Ed.posts)) };
}
function railPosts(scene, list) {
  // rail posts: white concrete, one black band near the top (M1, M2), one instanced mesh
  const box = new THREE.BoxGeometry(POST.size, POST.height + 0.3, POST.size, 1, 25, 1);   // 5 cm rows, so the band has crisp edges
  const col = [], p = box.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + (POST.height + 0.3) / 2;              // 0 at the foot (30 cm in the ground)
    const band = y > POST.height + 0.3 - 0.32 && y < POST.height + 0.3 - 0.12;
    col.push(...(band ? [0.03, 0.03, 0.03] : [0.62, 0.61, 0.58]));
  }
  box.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  box.translate(0, (POST.height + 0.3) / 2, 0);
  const posts = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  list.forEach((t, i) => {
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw);
    M.compose(V.set(t.x, t.y, t.z), Q, one); posts.setMatrixAt(i, M);
  });
  posts.name = 'wall-posts'; posts.castShadow = true; posts.receiveShadow = true;
  scene.add(posts);
  return posts;
}
