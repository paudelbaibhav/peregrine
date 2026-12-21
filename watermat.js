// The water at the river crossing in the browser (layer 7). Geometry: water.js; the whole system: waterway.js.
// The river, the pond and the water on the road and the bridge: one three.js standard material, so the sun, the sky
// light, sun glints and the haze work as on everything else, with:
// - flowing ripples: two ripple (normal) maps slid along each spot's flow and cross-faded every few seconds, so the
//   ripples move downstream at the water's own speed and never stretch (Valve's flow-map method, Vlachos, SIGGRAPH 2010);
//   on the still pond only a light wind ripple, slower and finer;
// - reflections of the world from a cube captured at the crossing (reflect.js), with Fresnel: glassy at a low angle,
//   clear from above;
// - colour from depth: shallow water shows the riverbed through it, deep water turns the grey-green of a silty
//   Himalayan river (light absorbed with depth, Beer-Lambert);
// - white water carried by the flow: streaks of foam drawn in the water's own frame (long along the flow, narrow across)
//   and moved with it by the same two-phase trick, as thick as each spot's white water (the plunge pool under the
//   waterfall, the drop off the bridge, the rapid out of the pond), plus a broken line where it meets the bank;
// - caustics: the sun focused by the moving surface into bright threads on the shallow bed, only where the sun
//   reaches (the water's own direct light), fading with depth. (Read for ideas, no code taken: Sierra Water and
//   FLOWSTATE by Rehan and contributors, MIT, which draw caustics on the bed from the surface's slopes.)
// The waterfall's sheet, its veil and the curtain off the bridge: a second material (fallMaterial below), white water
// moved by its time of flight.
// Ripple maps: three.js' example water normals (MIT licence), water/normal_a.webp and normal_b.webp.
import * as THREE from 'three';
import { buildCorridor, buildRiver, buildFalls } from './water.js';

export const WATER_COLOUR = {
  body: [0.030, 0.062, 0.055],   // linear: the colour light comes back from deep in the water (silty grey-green)
  absorb: [2.6, 1.6, 1.9],       // per metre, red goes first (Beer-Lambert)
  minAlpha: 0.10,                // even a few millimetres of water show a little of themselves
  ripple: 0.50,                  // how strong the ripples tilt the surface
  pondRipple: 0.10,              // the pond: a light wind ripple
  cycle: 4.0,                    // s, flow-map cross-fade period
  foam: [0.80, 0.82, 0.80],      // white water's colour (linear: aerated water scatters nearly white)
  caustic: 0.9,                  // how bright the caustic threads get against the bed's own light
};

function geometryOf(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(p.pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('wDepth', new THREE.Float32BufferAttribute(p.depth, 1));
  g.setAttribute('wFlow', new THREE.Float32BufferAttribute(p.flow, 3));
  g.setAttribute('wAux', new THREE.Float32BufferAttribute(p.aux, 3));
  g.setIndex(p.idx);
  g.computeBoundingSphere();
  return g;
}

const NOISE = `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`;

export function waterMaterial(tex) {
  const uniforms = { uTime: { value: 0 }, uNa: { value: tex[0] }, uNb: { value: tex[1] } };
  const C = WATER_COLOUR, f = (v) => v.toFixed(3), cyc = C.cycle.toFixed(1);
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
attribute float wDepth; attribute vec3 wFlow; attribute vec3 wAux;
varying float vWDepth; varying vec3 vWFlow; varying vec3 vWAux; varying vec3 vWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWDepth = wDepth; vWFlow = wFlow; vWAux = wAux; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime; uniform sampler2D uNa; uniform sampler2D uNb;
varying float vWDepth; varying vec3 vWFlow; varying vec3 vWAux; varying vec3 vWPos;
float wAlpha; float wFoam; float wCaus; vec3 wT;
${NOISE}
// ripples at a spot, the maps slid by 'off' metres along the flow; 'sc' scales them (the pond's are finer)
vec2 wRipple(vec2 p, vec2 off, float sc) {
  vec2 a = texture2D(uNa, (p - off) / (4.6 * sc)).rg * 2.0 - 1.0;
  vec2 b = texture2D(uNb, (p - off * 1.3) / (9.5 * sc) + vec2(0.37, 0.11)).rg * 2.0 - 1.0;
  return a * 0.6 + b * 0.7;
}
// white water in the flow's own frame: q.x across the flow, q.y along it; long streaks, broken clots, fine bubbles
float wFoamTex(vec2 q, float fine) {
  return wNoise(q * vec2(1.3, 0.32)) * 0.5 + wNoise(q * vec2(3.7, 0.9) + 7.1) * 0.3 + mix(0.1, wNoise(q * vec2(11.0, 4.0) + 3.3), fine) * 0.2;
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
    float still = vWAux.z;
    vec2 dir = vWFlow.xy / max(length(vWFlow.xy), 1e-4), perp = vec2(-dir.y, dir.x);
    vec2 vel = dir * vWFlow.z * 1.45;                      // m/s (Dec 21: shown a little quicker than it runs, his "fast, high river")
    float ph0 = fract(uTime / ${cyc}), ph1 = fract(uTime / ${cyc} + 0.5);
    float k = abs(0.5 - ph0) / 0.5;                        // which of the two slides to show (each hides its jump)
    float sc = mix(1.0, 0.45, still);
    vec2 r = mix(wRipple(P, vel * ph0 * ${cyc}, sc), wRipple(P, vel * ph1 * ${cyc}, sc), k);
    float far = length(vWPos - cameraPosition);
    // how many metres one pixel covers here: detail finer than about two pixels is faded out, never drawn as sparkle
    float wPx = length(fwidth(P));
    float wFine = 1.0 - smoothstep(0.025, 0.09, wPx), wMid = 1.0 - smoothstep(0.08, 0.35, wPx);
    // (Dec 21) shallow running water over stones breaks up: the thinner it runs, the more it ripples and froths
    float white = clamp(vWAux.x + (1.0 - smoothstep(0.03, 0.22, vWDepth)) * smoothstep(0.3, 1.2, vWFlow.z) * 0.45 * (1.0 - still), 0.0, 1.0);
    float strength = mix(${f(C.ripple)} * (0.6 + 0.6 * clamp(vWFlow.z / 1.5, 0.0, 1.3)) * (1.0 + 1.4 * white), ${f(C.pondRipple)}, still);
    strength *= mix(1.0, 0.5, smoothstep(40.0, 300.0, far)) * mix(0.7, 1.0, wMid);
    // white water churns the surface: a fine, fast chop on top where it boils
    vec2 chop = vec2(wNoise(P * 3.1 - vel * uTime * 1.3) - 0.5, wNoise(P * 3.1 + 5.3 - vel * uTime * 1.3) - 0.5) * 1.6 * white * wFine;
    vec3 nW = normalize(vec3((r.x + chop.x) * strength, 1.0, -(r.y + chop.y) * strength));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    // white water: streaks in the flow's frame, moved with it by the same two slides
    vec2 q0 = vec2(dot(P, perp), dot(P, dir) - vWFlow.z * 1.45 * ph0 * ${cyc}), q1 = vec2(dot(P, perp), dot(P, dir) - vWFlow.z * 1.45 * ph1 * ${cyc} + 13.7);
    float ft = mix(wFoamTex(q0, wFine), wFoamTex(q1, wFine), k);
    float thr = mix(0.92, 0.18, clamp(white, 0.0, 1.0));
    float shore = vWAux.y * (1.0 - smoothstep(0.03, 0.22, vWDepth));
    float shoreN = wNoise(P * 1.7 - vel * uTime) * 0.6 + mix(0.2, wNoise(P * 4.3), wMid) * 0.4;
    wFoam = clamp(smoothstep(thr, thr + 0.22, ft) * (0.45 + 0.55 * white) + shore * 0.8 * smoothstep(0.45, 0.75, shoreN), 0.0, 1.0);
    wFoam *= (1.0 - smoothstep(120.0, 400.0, far)) * 0.6 + 0.4;   // far off, foam reads as a lighter tone, not specks
    // how much of its own colour the water shows: light absorbed on the way down and back up, never under minAlpha
    wT = exp(-2.0 * vWDepth * vec3(${C.absorb.map(f).join(', ')}));
    wAlpha = max(${f(C.minAlpha)}, 1.0 - (wT.r + wT.g + wT.b) / 3.0);
    // soft edge where it thins to nothing, ragged (Dec 21, his "no square-cut water"): where the sheet over the road
    // runs out, it breaks up into tongues and puddles on the uneven surface instead of ending in a straight line
    float wEdgeN = wNoise(P * 0.55 + 3.7) * 0.65 + wNoise(P * 1.9 - 1.3) * 0.35;
    float wEdge0 = 0.0008 + 0.0085 * wEdgeN * (1.0 - smoothstep(0.02, 0.05, vWDepth));
    wAlpha *= smoothstep(wEdge0, wEdge0 + 0.0025, vWDepth);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${C.foam.map(f).join(', ')}), wFoam);
    wAlpha = max(wAlpha, wFoam * 0.92);
    roughnessFactor = mix(mix(roughnessFactor, 0.025, still), 0.55, wFoam);
    // caustics on the bed: shallow, clear water only, moving with the ripples
    wCaus = wCaustic(P + vel * 0.4 * uTime, uTime) * smoothstep(0.05, 0.25, vWDepth) * (1.0 - smoothstep(0.8, 2.6, vWDepth))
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
#endif
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`);
  };
  m.customProgramCacheKey = () => 'peregrine-water-4';
  m.userData.uniforms = uniforms;
  return m;
}

// ---------------------------------------------------------------- the falling water
// A sheet of falling water: clear and glassy as it rolls over the brink, then white as air gets into it (a jet over a
// rough lip aerates within a metre or two), streaked along its fall, the streaks moving with the water at its own
// speed (each is drawn by the time it left the brink, so it stretches as gravity speeds it up), torn into strands and
// gaps toward the foot, its edges ragged. The sheet flutters a little out of its plane. Lit as everything else is.
export const FALL_LOOK = { white: [0.82, 0.84, 0.84], glass: [0.035, 0.07, 0.065], flutter: 0.18 };
export function fallMaterial(kind) {
  // kind: 0 the main sheet, 1 the veil in front (thinner, more broken), 2 the curtain off the bridge
  const uniforms = { uTime: { value: 0 } }, L = FALL_LOOK, f = (v) => v.toFixed(3);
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
${NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vF = wFall;
{ // flutter: the falling sheet bows in and out, more the further it has fallen
  float t = max(wFall.x, 0.0), id = uTime - wFall.x;
  float w = (wNoise(vec2(wFall.y * 6.0, id * 1.7)) - 0.5) + 0.5 * (wNoise(vec2(wFall.y * 17.0, id * 4.0)) - 0.5);
  transformed.xz += wDir * w * ${f(L.flutter)} * t * ${kind === 2 ? '0.3' : '1.0'};
}
vFPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
varying vec4 vF; varying vec3 vFPos;
float fAlpha;
${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float tau = vF.x; float t = max(tau, 0.0); float c = vF.y; float T = vF.z; float s = clamp(t / T, 0.0, 1.0);
    float id = uTime - tau;                                // when this bit of water left the brink (it keeps it all the way down)
    float W = ${kind === 2 ? '30.0' : '15.0'};             // metres across, so streaks are the same size on every sheet
    float st = wNoise(vec2(c * W * 6.0, id * 3.0)) * 0.35 + wNoise(vec2(c * W * 1.6, id * 1.1) + 4.0) * 0.4 + wNoise(vec2(c * W * 0.45, id * 0.37) + 9.0) * 0.25;
    float aer = smoothstep(-0.02, ${kind === 2 ? '0.06' : '0.32'}, t) ;   // white once air gets in
    float white = clamp((0.25 + 0.75 * aer) * (0.55 + 0.75 * st), 0.0, 1.0);
    // torn into strands and gaps as it falls (more on the veil), ragged at the edges, a little thinner at the sides
    float gapN = wNoise(vec2(c * W * 2.2, id * 2.4) + 1.7) * 0.7 + wNoise(vec2(c * W * 7.0, id * 6.0)) * 0.3;
    float tear = ${kind === 1 ? 'mix(0.42, 0.75, s)' : kind === 2 ? 'mix(0.25, 0.55, s)' : 'mix(0.05, 0.5, s * s)'};
    fAlpha = smoothstep(tear, tear + 0.2, gapN + 0.25 * st);
    float edge = min(c, 1.0 - c) * W, rag = 0.6 + 1.6 * wNoise(vec2(id * 2.0, c * 3.0));
    fAlpha *= smoothstep(0.0, rag, edge);
    fAlpha *= vF.w * ${kind === 1 ? '0.55' : '1.0'};
    fAlpha *= 1.0 - smoothstep(T - 0.12, T, t);           // gone into the white water at the foot
    fAlpha *= mix(0.55 + 0.25 * st, 0.96, aer);            // the glassy roll over the brink is see-through
    diffuseColor.rgb = mix(vec3(${L.glass.map(f).join(', ')}), vec3(${L.white.map(f).join(', ')}), white);
    roughnessFactor = mix(0.06, 0.6, white);
    // bumps along the streaks: the sheet's surface is corrugated across, smooth along the fall
    float e = 0.02, n0 = st, n1 = wNoise(vec2((c + e / W) * W * 6.0, id * 3.0)) * 0.35 + wNoise(vec2((c + e / W) * W * 1.6, id * 1.1) + 4.0) * 0.4 + wNoise(vec2((c + e / W) * W * 0.45, id * 0.37) + 9.0) * 0.25;
    normal = normalize(normal + vec3((n1 - n0) / e * 0.012, 0.0, 0.0));   // (view space: across the picture)
  }`)
      .replace('#include <opaque_fragment>', `
  // aerated water lets light through: lit from behind it glows (a share of the sky and sun light through the sheet)
  vec3 fBack = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * 0.25;
  vec3 fCol = totalDiffuse + fBack * diffuseColor.r;
  gl_FragColor = vec4((fCol + totalSpecular * 0.5) * fAlpha, fAlpha);`)
      .replace('#include <tonemapping_fragment>', `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze(gl_FragColor.rgb) - (1.0 - gl_FragColor.a) * applyHaze(vec3(0.0));
#endif
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`);
  };
  m.customProgramCacheKey = () => 'peregrine-fall-' + kind;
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

// Adds the river, the pond, the water on the road and the bridge, and the falls to the scene. heightAt: the land (m above
// sea level) for the water's depth.
export async function loadWater({ scene, track, heightAt }) {
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(['./water/normal_a.webp', './water/normal_b.webp'].map((u) => loader.loadAsync(u)));
  for (const t of tex) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; }
  const mat = waterMaterial(tex);
  // (Dec 21, his call: no road or bridge at the crossing; the car drives through the river itself, so there is no
  // separate sheet of water on the road any more, only the river, one body from the falls to the pond)
  const meshes = [buildRiver(track, heightAt)].map((p) => {
    const mesh = new THREE.Mesh(geometryOf(p), mat);
    mesh.name = p.name; mesh.renderOrder = 2; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  const falls = buildFalls(track), fallMats = [fallMaterial(0), fallMaterial(1), fallMaterial(2)];
  [falls.sheet, falls.veil].forEach((s, i) => {
    const mesh = new THREE.Mesh(sheetGeometry(s), fallMats[i]);
    mesh.name = s.name; mesh.renderOrder = 3 + i; mesh.receiveShadow = true;
    scene.add(mesh); meshes.push(mesh);
  });
  return { meshes, material: mat, falls, update(t) { for (const m of [mat, ...fallMats]) m.userData.uniforms.uTime.value = t; } };
}
