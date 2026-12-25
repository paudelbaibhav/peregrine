// The water at the river crossing in the browser (layer 7). Geometry: water.js; the whole system: waterway.js.
// The river, the pond and the water on the road and the bridge: one three.js standard material, so the sun, the sky
// light, sun glints and the haze work as on everything else. (Dec 22, his "the river flow is still not that beautiful":
// how it moves was rebuilt; the old pattern was laid along each spot's own direction from the middle of the map, 1 km
// away, so it folded into stripes at every bend, and it was dragged further the longer the game was open.)
// - the current: from the falls to the pond it is a water simulation, baked (riverflow.js, tools/water): the water runs
//   round every boulder, quick over the ford, and turns back in the eddies. Further off, waterway.js' own flow.
// - foam and ripples ride on that current (riverfoam.js): their patterns are drawn at 'where this water came from'.
//   The foam is a net of threads round clear cells (water/foam.webp), closed where it is fresh, open where it is old.
// - standing waves, real ones in the mesh: fast water makes waves that stay in their place while the water runs through
//   them, a V of them behind each stone; two parts a quarter wave apart let them surge and shiver.
// - reflections of the world from a cube captured at the crossing (reflect.js), with Fresnel: glassy at a low angle,
//   clear from above;
// - colour from depth: shallow water shows the riverbed through it, deep water turns the grey-green of a silty
//   Himalayan river (light absorbed with depth, Beer-Lambert), paler where air is beaten into it;
// - caustics: the sun focused by the moving surface into bright threads on the shallow bed, only where the sun
//   reaches (the water's own direct light), fading with depth. (Read for ideas, no code taken: Sierra Water and
//   FLOWSTATE by Rehan and contributors, MIT, which draw caustics on the bed from the surface's slopes.)
// The waterfall's sheet, its veil and the curtain off the bridge: a second material (fallMaterial below), white water
// moved by its time of flight.
// Ripple maps: three.js' example water normals (MIT licence), water/normal_a.webp and normal_b.webp.
import { openBytes } from './engine/shapes.js';
import * as THREE from 'three';
import { S as SCENE, DIRECT } from './scenery.js';
import { SOLID_FIRST } from './direct.js';
import { buildRiver, buildFalls, wayOf } from './water.js';
import { RIVER_FILE, readRiver } from './riverflow.js';
import { riverStrip } from './rivers.js';
import { buildLongFall } from './cliffs.js';
import { BASE } from './trackmesh.js';
import { createRiverFoam, FOAM, FOAM_GLSL } from './riverfoam.js';

export const WATER_COLOUR = {
  body: [0.030, 0.062, 0.055],   // linear: the colour light comes back from deep in the water (silty grey-green)
  absorb: [2.6, 1.6, 1.9],       // per metre, red goes first (Beer-Lambert)
  silt: 0.36,                    // the fine rock dust a Himalayan river carries: even shallow running water is a little cloudy
  minAlpha: 0.10,                // even a few millimetres of water show a little of themselves
  ripple: 0.72,                  // how strong the ripples tilt the surface
  pondRipple: 0.10,              // the pond: a light wind ripple
  still: 1.0,                    // the standing waves' height over deep water, as a share of what the simulation says
  tile: 3.6,                     // m of river one square of the foam's pattern covers
  foam: [0.80, 0.82, 0.80],      // white water's colour (linear: aerated water scatters nearly white)
  airy: [0.17, 0.27, 0.25],      // water with air beaten into it: pale, milky green
  caustic: 0.9,                  // how bright the caustic threads get against the bed's own light
};

function geometryOf(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(p.pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('wDepth', new THREE.Float32BufferAttribute(p.depth, 1));
  g.setAttribute('wFlow', new THREE.Float32BufferAttribute(p.flow, 3));
  g.setAttribute('wAux', new THREE.Float32BufferAttribute(p.aux, 3));
  g.setAttribute('wWave', new THREE.Float32BufferAttribute(p.wave, 3));
  g.setIndex(p.idx);
  g.computeBoundingSphere();
  return g;
}

const NOISE = `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`;

// The standing waves' sway: the angle between their two parts, and how high they stand, both wandering slowly from place
// to place. T goes round every 60 s and every turn below fits in it a whole number of times, so nothing ever builds up.
const SWAY = `
vec2 rvSway(vec2 P, float T) { float w = 0.1047198 * T;
  return vec2(0.85 * sin(P.x * 0.41 + P.y * 0.23 + w * 17.0) + 0.65 * sin(P.y * 0.53 - P.x * 0.29 - w * 25.0) + 0.3 * sin(P.x * 1.1 + P.y * 0.9 + w * 41.0),
    1.0 + 0.22 * sin(P.x * 0.33 - P.y * 0.47 + w * 13.0) + 0.16 * sin(P.x * 0.71 + P.y * 0.61 - w * 31.0)); }`;

// river: riverfoam.js createRiverFoam(), or null (the whole river then flows by waterway.js alone)
export function waterMaterial(tex, river = null) {
  const uniforms = { uTime: { value: 0 }, uTurn: { value: 0 }, uNa: { value: tex[0] }, uNb: { value: tex[1] }, rvPat: { value: tex[2] }, rvPh: { value: 0 }, ...(river ? river.uniforms : {}) };
  const C = WATER_COLOUR, f = (v) => v.toFixed(3), cyc = FOAM.cycle.toFixed(2);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...C.body), roughness: 0.04, metalness: 0,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // our own colour = (diffuse x alpha) + reflections, so blend as premultiplied
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTurn;
attribute float wDepth; attribute vec3 wFlow; attribute vec3 wAux; attribute vec3 wWave;
varying float vWDepth; varying vec3 vWFlow; varying vec3 vWAux; varying vec3 vWPos; varying vec3 vWWave;
${SWAY}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWFlow = wFlow; vWAux = wAux; vWWave = vec3(wWave.x, 0.0, 0.0); vWDepth = wDepth;
{ // the standing waves lift the water, less where it is thin, nothing at its edge; never down to the bed
  vec2 s = rvSway(vec2(position.x, -position.z), uTurn);
  float room = smoothstep(0.0, 0.06, wDepth) * mix(0.6, 1.0, smoothstep(0.05, 0.7, wDepth)) * wWave.x * ${f(C.still)} * s.y;
  float lift = max((wWave.y * cos(s.x) + wWave.z * sin(s.x)) * room, -0.55 * max(wDepth, 0.0));
  transformed.y += lift; vWDepth += lift; vWWave.yz = vec2(room, lift);
}
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime, uTurn, rvPh; uniform sampler2D uNa; uniform sampler2D uNb; uniform sampler2D rvPat;
${river ? 'uniform sampler2D rvWas, rvFlow, rvSlope; uniform vec4 rvO; uniform vec2 rvSize; uniform float rvSince;' : ''}
varying float vWDepth; varying vec3 vWFlow; varying vec3 vWAux; varying vec3 vWPos; varying vec3 vWWave;
float wAlpha; float wFoam; float wCaus; vec3 wT;
${NOISE}
${FOAM_GLSL}
${SWAY}
// ripples at a spot of the water itself (p: where that water came from); they also creep over it as small waves do,
// 'go' metres; 'sc' scales them (the pond's are finer)
vec2 wRipple(vec2 p, float go, float sc) {
  vec2 a = texture2D(uNa, (p + vec2(0.45, 0.2) * go) / (4.6 * sc)).rg * 2.0 - 1.0;
  vec2 b = texture2D(uNb, (p - vec2(0.3, 0.55) * go) / (9.5 * sc) + vec2(0.37, 0.11)).rg * 2.0 - 1.0;
  return a * 0.6 + b * 0.7;
}
// the foam's pattern there: x the order it goes in (mean 0, spread 1), y the bubbles
vec2 wNet(vec2 p) {
  vec3 a = texture2D(rvPat, p / ${f(C.tile)}).rgb; float b = texture2D(rvPat, p / ${f(C.tile * 3.7)} + 0.31).r;
  return vec2(((a.r - 0.5) * 0.82 + (b - 0.5) * 0.57) / 0.17, (a.g - 0.5) / 0.17);
}
// caustics: bright threads where a wavy surface focuses the sun (two warped sine nets, sharpened)
float wCaustic(vec2 p, float t) {
  vec2 q = p * 0.85;
  q += 0.55 * vec2(sin(q.y * 1.3 + t * 0.8), cos(q.x * 1.1 - t * 0.6));
  float a = abs(sin(q.x * 1.9 + sin(q.y * 1.7 + t * 0.9)) * sin(q.y * 2.1 + sin(q.x * 1.6 - t * 0.7)));
  vec2 r = p * 1.7 + vec2(3.1, 1.7);
  r += 0.45 * vec2(sin(r.y * 1.1 - t * 1.1), cos(r.x * 1.3 + t * 0.9));
  float b = abs(sin(r.x * 1.5 + sin(r.y * 1.9 - t)) * sin(r.y * 1.8 + sin(r.x * 1.2 + t * 1.2)));
  return pow(1.0 - a, 8.0) * 0.6 + pow(1.0 - b, 10.0) * 0.5;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vWDepth < 0.0008) discard;
  {
    vec2 P = vec2(vWPos.x, -vWPos.z);                     // east, north (metres), as the physics' ground
    float still = vWAux.z, share = vWWave.x;
    vec2 vel = vWFlow.xy / max(length(vWFlow.xy), 1e-4) * vWFlow.z * 1.3;   // m/s (Dec 21: shown a little quicker than it runs, his "fast, high river")
    // where this water came from, for each of the two layers of pattern, and how much each shows (riverfoam.js)
    vec2 ph = rvPhase(P, rvPh), w = 1.0 - abs(ph * 2.0 - 1.0);
    vec4 came = vec4(vel * ph.x, vel * ph.y) * ${cyc};
    float speed = vWFlow.z, stir = 0.3 * vWAux.x, fresh = vWAux.x * 0.45, old = vWAux.x * 0.5;
    vec2 tilt = vec2(0.0);
    ${river ? `if (share > 0.001) {
      vec2 g = P - rvO.xy, q = vec2(dot(g, rvO.zw), dot(g, vec2(-rvO.w, rvO.z)));
      vec4 F = texture2D(rvFlow, q / rvSize); q -= vec2(dot(F.xy, rvO.zw), dot(F.xy, vec2(-rvO.w, rvO.z))) * rvSince;   // (the drawing slides on between two passes)
      vec2 uvw = clamp(q / rvSize, 0.004, 0.996);
      vec4 d = texture2D(rvWas, uvw * vec2(1.0, 0.5)) + F.xyxy * rvSince, W = texture2D(rvWas, uvw * vec2(1.0, 0.5) + vec2(0.0, 0.5));
      came = mix(came, d, share); speed = mix(speed, length(F.xy), share); stir = mix(stir, F.w, share); fresh = mix(fresh, W.r, share); old = mix(old, W.g, share);
      w *= mix(vec2(1.0), 1.0 / (1.0 + W.ba * W.ba * 0.25), share);         // the layer that is less stretched by now shows more
      vec4 S = texture2D(rvSlope, q / rvSize); vec2 s = rvSway(P, uTurn);
      tilt = (S.xy * cos(s.x) + S.zw * sin(s.x)) * vWWave.y;
    }` : ''}
    w += 1e-5; float even = 1.0 / sqrt(dot(w, w));                   // two patterns laid over each other keep the contrast of one, so no pulse shows
    float sc = mix(1.0, 0.45, still);
    vec2 r = (wRipple(P - came.xy, ph.x * ${cyc}, sc) * w.x + wRipple(P - came.zw + 2.3, ph.y * ${cyc}, sc) * w.y) * even;
    float far = length(vWPos - cameraPosition);
    // how many metres one pixel covers here: detail finer than about two pixels is faded out, never drawn as sparkle
    float wPx = length(fwidth(P));
    float wFine = 1.0 - smoothstep(0.025, 0.09, wPx), wMid = 1.0 - smoothstep(0.08, 0.35, wPx);
    float strength = mix(${f(C.ripple)} * (0.45 + 0.55 * clamp(speed / 1.6, 0.0, 1.3) + 0.6 * stir + 0.5 * smoothstep(0.4, 1.6, speed) * (1.0 - smoothstep(0.06, 0.45, vWDepth))), ${f(C.pondRipple)}, still);
    strength *= mix(1.0, 0.5, smoothstep(40.0, 300.0, far)) * mix(0.7, 1.0, wMid);
    // the foam: 'cover' of the water, in the order its own pattern says (the middles of the cells open first)
    vec2 net = (wNet(P - came.xy) * w.x + wNet(P - came.zw + 5.1) * w.y) * even;
    float shore = min(vWAux.y, 1.0) * (1.0 - smoothstep(0.02, 0.16, vWDepth)) * smoothstep(0.1, 0.8, speed) * (1.0 - still);
    float cover = clamp(1.0 - exp(-1.25 * fresh - 0.34 * old - 0.22 * shore), 0.0, 0.985);
    float un = 1.0 - max(cover, 0.002), z = (pow(un, 0.135) - pow(1.0 - un, 0.135)) / 0.1975;   // (the bell curve's own scale: this share of the water lies above z)
    float edge = 0.16 + 0.5 * smoothstep(0.004, 0.03, wPx), thick = net.x - z;
    wFoam = mix(smoothstep(-edge, edge, thick), cover, smoothstep(0.03, 0.22, wPx)) * smoothstep(0.004, 0.03, cover);
    float body = clamp(fresh * 0.9, 0.0, 1.0);              // fresh foam is deep and white, old foam a skin the water shows through
    wFoam *= mix(0.72, 1.0, body);
    vec2 chop = vec2(net.y, net.x) * 0.10 * wFine * wFoam;   // the bubbles' own roughness
    vec3 nW = normalize(vec3(r.x * strength + chop.x - tilt.x, 1.0, -(r.y * strength + chop.y - tilt.y)));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    // how much of its own colour the water shows: light absorbed on the way down and back up, never under minAlpha
    wT = exp(-2.0 * vWDepth * vec3(${C.absorb.map(f).join(', ')}));
    wAlpha = max(${f(C.minAlpha)} + ${f(C.silt)} * smoothstep(0.0, 0.05, vWDepth) * smoothstep(0.2, 1.4, speed) * (1.0 - still), 1.0 - (wT.r + wT.g + wT.b) / 3.0);
    // air beaten into the water makes it pale and milky under and round the foam; the crests let light through
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.118, 0.082), clamp(vWAux.y - 1.0, 0.0, 1.0));      // (a great river from the snows: grey-green and milky, rivers.js green)
    float airy = clamp(0.5 * fresh + 0.16 * old, 0.0, 1.0) * smoothstep(0.02, 0.4, vWDepth);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${C.airy.map(f).join(', ')}), airy * 0.75) + vec3(0.012, 0.045, 0.036) * smoothstep(0.0, 0.16, vWWave.z);
    wAlpha = mix(wAlpha, 1.0, airy * 0.6);
    // soft edge where it thins to nothing, ragged (Dec 21, his "no square-cut water"): where the sheet over the road
    // runs out, it breaks up into tongues and puddles on the uneven surface instead of ending in a straight line
    float wEdgeN = wNoise(P * 0.55 + 3.7) * 0.65 + wNoise(P * 1.9 - 1.3) * 0.35;
    float wEdge0 = 0.0008 + 0.0085 * wEdgeN * (1.0 - smoothstep(0.02, 0.05, vWDepth));
    float wIn = smoothstep(wEdge0, wEdge0 + 0.0025, vWDepth);
    wAlpha *= wIn; wFoam *= smoothstep(wEdge0, wEdge0 + 0.02, vWDepth);
    float lit = mix(0.80, 1.0, smoothstep(-0.2, 1.6, thick)) + 0.05 * net.y * wFine;                  // thin at its edges, thick in the middle
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${C.foam.map(f).join(', ')}) * lit, wFoam);
    wAlpha = max(wAlpha, wFoam * mix(0.8, 0.97, body));
    roughnessFactor = mix(mix(roughnessFactor, 0.025, still), 0.55, wFoam);
    // caustics on the bed: shallow, clear water only
    wCaus = wCaustic(P, uTime) * smoothstep(0.05, 0.25, vWDepth) * (1.0 - smoothstep(0.8, 2.6, vWDepth))
          * (1.0 - wFoam) * (1.0 - smoothstep(60.0, 250.0, far)) * wFine;
  }`)
      .replace('#include <opaque_fragment>', `vec3 wSpec = (totalSpecular) * (1.0 - wFoam * 0.7);
  // the bed's caustic light: the sun's own light reaching this spot (as the water's direct light shows it), focused
  vec3 wSun = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.01));
  vec3 wBed = ${f(C.caustic)} * wCaus * wSun * 0.16 * wT;
  gl_FragColor = vec4(totalDiffuse * wAlpha + wSpec + wBed, clamp(wAlpha + dot(wSpec, vec3(0.3333)), 0.0, 1.0));`)
      // the haze over a see-through surface: only the water's own share gets the air's light
      .replace('#include <tonemapping_fragment>', `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze(gl_FragColor.rgb) - (1.0 - gl_FragColor.a) * applyHaze(vec3(0.0));
#endif${SOLID_FIRST}
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`);
  };
  if (DIRECT) m.defines.PG_SEE_THROUGH = '';
  m.customProgramCacheKey = () => 'peregrine-water-6' + (river ? 'r' : '');
  m.userData.uniforms = uniforms;
  return m;
}

// ---------------------------------------------------------------- the falling water
// A sheet of falling water: clear and glassy as it rolls over the brink, then white as air gets into it (a jet over a
// rough lip aerates within a metre or two), streaked along its fall, the streaks moving with the water at its own
// speed (each is drawn by the time it left the brink, so it stretches as gravity speeds it up), torn into strands and
// gaps toward the foot, its edges ragged. The sheet flutters a little out of its plane. Lit as everything else is.
// The falls' own noise: 'when' goes round every 289 steps, and the clock (fallMaterial's uTime) every 2,890 s, which holds a whole
// number of those at every speed used below, so the strands never jump or go coarse, however long the game is open.
const FALL_CLOCK = 2890, FALL_NOISE = `
float fHash(vec2 p) { p = vec2(p.x, mod(p.y, 289.0)); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fNoise(float across, float when) { vec2 p = vec2(across, when), i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1, 0)), f.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), f.x), f.y); }`;
export const FALL_LOOK = { white: [0.82, 0.84, 0.84], glass: [0.035, 0.07, 0.065], flutter: 0.18 };
export function fallMaterial(kind, veil = kind === 1) {
  // kind: 0 the main sheet, 1 the veil in front (thinner, more broken), 2 the curtain off the bridge
  const uniforms = { uTime: { value: 0 }, uVeil: { value: veil ? 1 : 0 } }, L = FALL_LOOK, f = (v) => v.toFixed(3);   // (the sheet and its veil share one shader)
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
attribute vec4 wFall; attribute vec2 wDir;
varying vec4 vF; varying vec3 vFPos;
${FALL_NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vF = wFall;
{ // flutter: the falling sheet bows in and out, more the further it has fallen
  float t = max(wFall.x, 0.0), id = uTime - wFall.x;
  float w = (fNoise(wFall.y * 6.0, id * 1.7) - 0.5) + 0.5 * (fNoise(wFall.y * 17.0, id * 4.0) - 0.5);
  transformed.xz += wDir * w * ${f(L.flutter)} * t * ${kind === 2 ? '0.3' : '1.0'};
}
vFPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime, uVeil;
varying vec4 vF; varying vec3 vFPos;
float fAlpha;
${FALL_NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float tau = vF.x; float t = max(tau, 0.0); float c = vF.y; float T = vF.z; float s = clamp(t / T, 0.0, 1.0);
    float id = uTime - tau;                                // when this bit of water left the brink (it keeps it all the way down)
    float W = ${kind === 2 ? '30.0' : '15.0'};             // metres across, so streaks are the same size on every sheet
    // the water comes over the brink in bunches (long, slow), each made of strands (narrow, quick) and beads
    float st = fNoise(c * W * 6.0, id * 3.0) * 0.32 + fNoise(c * W * 1.6 + 4.0, id * 1.2) * 0.38 + fNoise(c * W * 0.45 + 9.0, id * 0.4) * 0.30;
    float bead = fNoise(c * W * 15.0, id * 13.0) * 0.6 + fNoise(c * W * 31.0, id * 24.0) * 0.4;       // comes apart into drops lower down
    float aer = smoothstep(-0.02, ${kind === 2 ? '0.06' : '0.32'}, t) ;   // white once air gets in
    float white = clamp((0.25 + 0.75 * aer) * (0.42 + 0.95 * st + 0.35 * (bead - 0.5) * s), 0.0, 1.0);
    // torn into strands and gaps as it falls (more on the veil), ragged at the edges, a little thinner at the sides
    float gapN = fNoise(c * W * 2.2 + 1.7, id * 2.4) * 0.6 + fNoise(c * W * 7.0, id * 6.0) * 0.25 + bead * 0.15;
    float tear = ${kind === 2 ? 'mix(0.25, 0.55, s)' : 'mix(mix(0.02, 0.30, s * s), mix(0.42, 0.75, s), uVeil)'};
    fAlpha = smoothstep(tear, tear + ${kind === 2 ? '0.2' : 'mix(0.34, 0.2, uVeil)'}, gapN + 0.25 * st);
    float edge = min(c, 1.0 - c) * W, rag = 0.6 + 1.6 * fNoise(c * 3.0, id * 2.0);
    fAlpha *= smoothstep(0.0, rag, edge);
    fAlpha *= vF.w * mix(1.0, 0.55, uVeil);
    fAlpha *= 1.0 - smoothstep(T - 0.12, T, t);           // gone into the white water at the foot
    fAlpha *= mix(0.55 + 0.25 * st, 0.97, aer);            // the glassy roll over the brink is see-through
    ${kind > 2 ? `// the long fall (cliffs.js): no sheet at all after the first few metres but plumes, white heads like comets with their tails above them, each falling a little apart from the next, thinner toward the sides
    // until it is only blown spray (photos of the falls on the road to Jomsom, Dec 25)
    { float side = abs(c - 0.5) * 2.0, x1 = c * 9.0, x2 = c * 21.0 + 3.0, x3 = c * 47.0, bow1 = abs(fract(x1 + 0.5) - 0.5), bow2 = abs(fract(x2 + 0.5) - 0.5);
      float p1 = fNoise(x1, id * 1.3 - bow1 * 0.9), p2 = fNoise(x2, id * 2.6 - bow2 * 0.8), p3 = fNoise(x3, id * 6.0), p4 = fNoise(c * 110.0, id * 15.0), body = p1 * 0.42 + p2 * 0.30 + p3 * 0.18 + p4 * 0.10;
      float core = 1.0 - smoothstep(0.10, 1.0, side + 0.35 * (p1 - 0.5)), low = smoothstep(0.0, 0.55, s);
      float solid = smoothstep(mix(0.20, 0.46, low) + 0.16 * uVeil, mix(0.46, 0.86, low) + 0.10 * uVeil, body + 0.42 * core - 0.05);
      fAlpha = solid * smoothstep(0.02, 0.45, core) * mix(0.97, 0.50, uVeil) * mix(0.6 + 0.3 * st, 1.0, aer) * (1.0 - smoothstep(T - 0.35, T, t));
      white = clamp((0.30 + 0.70 * aer) * (0.38 + 0.95 * smoothstep(0.22, 0.78, body) + 0.10 * (p4 - 0.5)), 0.0, 1.0); }` : ''}
    diffuseColor.rgb = mix(vec3(${L.glass.map(f).join(', ')}), vec3(${L.white.map(f).join(', ')}), white);
    roughnessFactor = mix(0.06, 0.6, white);
    // bumps along the streaks: the sheet's surface is corrugated across, smooth along the fall
    float e = 0.03, n1 = fNoise((c + e / W) * W * 6.0, id * 3.0) * 0.32 + fNoise((c + e / W) * W * 1.6 + 4.0, id * 1.2) * 0.38 + fNoise((c + e / W) * W * 0.45 + 9.0, id * 0.4) * 0.30;
    normal = normalize(normal + vec3((n1 - st) / e * 0.045, 0.0, 0.0));   // (view space: across the picture)
  }`)
      .replace('#include <opaque_fragment>', `
  // aerated water lets light through: lit from behind it glows (a share of the sky and sun light through the sheet)
  vec3 fBack = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * 0.25;
  vec3 fCol = totalDiffuse + fBack * diffuseColor.r;
  gl_FragColor = vec4((fCol + totalSpecular * 0.5) * fAlpha, fAlpha);`)
      .replace('#include <tonemapping_fragment>', `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze(gl_FragColor.rgb) - (1.0 - gl_FragColor.a) * applyHaze(vec3(0.0));
#endif${SOLID_FIRST}
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`);
  };
  if (DIRECT) m.defines.PG_SEE_THROUGH = '';
  m.customProgramCacheKey = () => 'peregrine-fall-2-' + (kind > 1 ? kind : 0);
  m.userData.uniforms = uniforms;
  return m;
}
function sheetGeometry(s) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('wFall', new THREE.Float32BufferAttribute(s.fall, 4));
  g.setAttribute('wDir', new THREE.Float32BufferAttribute(s.dir, 2));
  g.setIndex(s.idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// the rivers of the wide land (rivers.js): the same water, with the sky alone in it
function wideRivers(scene, track, heightAt, tex) {
  const N = track.net && track.net.rivers; if (!N) return null; const mat = waterMaterial(tex, null), big = N.list[0], meshes = N.list.map((r) => { const m = new THREE.Mesh(geometryOf(riverStrip(r, heightAt, BASE, r === big ? null : (x, y) => { const w = N.at(x, y); return w && w.river === big && w.level - heightAt(x, y) > 0.3 && Math.abs(w.d) < 84; })), mat); m.name = 'water-wide'; m.renderOrder = 2; m.receiveShadow = true; scene.add(m); return m; });
  return { mat, meshes };
}

// Adds the river, the pond and the falls to the scene. heightAt: the land (m above sea level) for the water's depth.
export async function loadWater({ scene, track, heightAt, renderer = null, still = null }) {
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(['./water/normal_a.webp', './water/normal_b.webp', './water/foam.webp'].map((u) => loader.loadAsync(u)));
  for (const t of tex) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = SCENE.pictures.sharp; }
  // the baked current between the falls and the pond (riverflow.js); without it, or without a graphics card that can
  // draw into such pictures, the river flows by waterway.js alone
  let data = null, foam = null;
  if (renderer && renderer.extensions.has('EXT_color_buffer_float')) try { data = readRiver(await openBytes(RIVER_FILE)); } catch { data = null; }
  if (!data) console.warn('the river: no baked current (water/river.bin) or no float pictures; it flows by waterway.js alone');
  if (data && !SCENE.light.kind.startsWith('lite')) foam = createRiverFoam({ renderer, way: wayOf(track), data, pattern: tex[2] });
  const mat = waterMaterial(tex, foam);
  // (Dec 21, his call: no road or bridge at the crossing; the car drives through the river itself, so there is no
  // separate sheet of water on the road any more, only the river, one body from the falls to the pond)
  if (still) scene.add(still.use('water-river', { material: mat }));      // (built ahead: engine/squares.js)
  const meshes = (still ? [] : [buildRiver(track, heightAt, data)]).map((p) => {
    const mesh = new THREE.Mesh(geometryOf(p), mat);
    mesh.name = p.name; mesh.renderOrder = 2; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  const wide = wideRivers(scene, track, heightAt, tex); if (wide) meshes.push(...wide.meshes);
  const falls = buildFalls(track), fallMats = [fallMaterial(0), fallMaterial(1), fallMaterial(2)];
  [falls.sheet, falls.veil].forEach((s, i) => {
    const mesh = new THREE.Mesh(sheetGeometry(s), fallMats[i]);
    mesh.name = s.name; mesh.renderOrder = 3 + i; mesh.receiveShadow = true;
    scene.add(mesh); meshes.push(mesh);
  });
  // the long fall past the Jharana road (cliffs.js)
  const long = buildLongFall(track); if (long) [long.sheet, long.veil].forEach((s, i) => { const mat = fallMaterial(3, i === 1), mesh = new THREE.Mesh(sheetGeometry(s), mat); fallMats.push(mat); mesh.name = s.name; mesh.renderOrder = 3 + i; mesh.receiveShadow = true; scene.add(mesh); meshes.push(mesh); });
  // t: seconds, any clock that only runs forward; eye: the camera's place (the foam rests while it is far away)
  const mid = track.points[track.river.i]; let was = null;
  function update(t, eye = null) {
    const dt = was == null ? 0 : Math.max(0, t - was); was = t;
    const u = mat.userData.uniforms, near = !eye || Math.hypot(eye.x - mid.x, -eye.z - mid.y) < FOAM.near;
    u.uTime.value = t; u.uTurn.value = t % 60;
    if (foam) { if (near) foam.update(dt); } else u.rvPh.value = (t / FOAM.cycle) % 1;
    if (wide) { const w = wide.mat.userData.uniforms; w.uTime.value = t; w.uTurn.value = t % 60; w.rvPh.value = (t / FOAM.cycle) % 1; }
    for (const m of fallMats) m.userData.uniforms.uTime.value = t % FALL_CLOCK;
  }
  // the car in the river (main.js, once a frame): east, north, m/s, or nothing when its wheels are dry
  const car = (x, y, speed) => { if (foam) foam.car(x, y, speed); };
  return { meshes, material: mat, wide: wide && wide.mat, long, falls, foam, data, update, car };
}
