// The river's water in the browser (layer 7). Geometry: water.js. Plan and research: game-map/river/PLAN.md.
// One three.js standard material, so the sun, the sky light, sun glints and the haze work as on everything else, with:
// - flowing ripples: two ripple (normal) maps slid along each spot's flow and cross-faded every few seconds, so the
//   ripples move downstream and never stretch (Valve's flow-map method, Vlachos, SIGGRAPH 2010);
// - reflections of the sky from the sky light the light layer already makes (no extra render of the scene: three.js'
//   own Water2 renders the whole scene twice more each frame), with Fresnel: glassy at a low angle, clear from above;
// - colour from depth: each point knows how deep the water is, so shallow water shows the gravel through it and deep
//   water turns the grey-green of a silty Himalayan river (light absorbed with depth, Beer-Lambert);
// - white water where the river spills off the crossing, a thin line where it meets the bank, soft edges.
// Ripple maps: three.js' example water normals (MIT licence), water/normal_a.webp and normal_b.webp.
import * as THREE from 'three';
import { buildCorridor, buildRiver } from './water.js';

export const WATER_COLOUR = {
  body: [0.030, 0.062, 0.055],   // linear: the colour light comes back from deep in the water (silty grey-green)
  absorb: [2.6, 1.6, 1.9],       // per metre, red goes first (Beer-Lambert)
  minAlpha: 0.10,                // even a few millimetres of water show a little of themselves
  ripple: 0.30,                  // how strong the ripples tilt the surface
  cycle: 4.0,                    // s, flow-map cross-fade period
};

function geometryOf(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(p.pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('wDepth', new THREE.Float32BufferAttribute(p.depth, 1));
  g.setAttribute('wFlow', new THREE.Float32BufferAttribute(p.flow, 3));
  g.setAttribute('wAux', new THREE.Float32BufferAttribute(p.aux, 2));
  g.setIndex(p.idx);
  g.computeBoundingSphere();
  return g;
}

function waterMaterial(tex) {
  const uniforms = { uTime: { value: 0 }, uNa: { value: tex[0] }, uNb: { value: tex[1] } };
  const C = WATER_COLOUR;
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
attribute float wDepth; attribute vec3 wFlow; attribute vec2 wAux;
varying float vWDepth; varying vec3 vWFlow; varying vec2 vWAux; varying vec3 vWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWDepth = wDepth; vWFlow = wFlow; vWAux = wAux; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime; uniform sampler2D uNa; uniform sampler2D uNb;
varying float vWDepth; varying vec3 vWFlow; varying vec2 vWAux; varying vec3 vWPos;
float wAlpha; float wFoam;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }
// ripples at a spot, the maps slid by 'off' metres along the flow
vec2 wRipple(vec2 p, vec2 off) {
  vec2 a = texture2D(uNa, (p - off) / 2.7).rg * 2.0 - 1.0;
  vec2 b = texture2D(uNb, (p - off * 1.3) / 6.1 + vec2(0.37, 0.11)).rg * 2.0 - 1.0;
  return a * 0.6 + b * 0.7;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vWDepth < 0.0008) discard;
  {
    vec2 P = vec2(vWPos.x, -vWPos.z);                     // east, north (metres), as the physics' ground
    vec2 vel = vWFlow.xy * vWFlow.z;                       // m/s
    float ph0 = fract(uTime / ${C.cycle.toFixed(1)}), ph1 = fract(uTime / ${C.cycle.toFixed(1)} + 0.5);
    float k = abs(0.5 - ph0) / 0.5;                        // which of the two slides to show (each hides its jump)
    vec2 r = mix(wRipple(P, vel * ph0 * ${C.cycle.toFixed(1)}), wRipple(P, vel * ph1 * ${C.cycle.toFixed(1)}), k);
    float far = length(vWPos - cameraPosition);
    float strength = ${C.ripple.toFixed(2)} * mix(1.0, 0.25, smoothstep(30.0, 250.0, far)) * (0.6 + 0.6 * clamp(vWFlow.z, 0.0, 1.0));
    vec3 nW = normalize(vec3(r.x * strength, 1.0, -r.y * strength));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    // white water: where the river spills off the crossing, and a thin broken line where it meets the bank
    vec2 fp = P - vel * uTime;
    float n1 = wNoise(fp * 1.7) * 0.6 + wNoise(fp * 4.3) * 0.4;
    float shore = vWAux.y * (1.0 - smoothstep(0.03, 0.22, vWDepth));
    wFoam = clamp((vWAux.x + shore * 0.8) * smoothstep(0.45, 0.75, n1 + 0.25 * vWAux.x), 0.0, 1.0);
    // how much of its own colour the water shows: light absorbed on the way down and back up, never under minAlpha
    vec3 T = exp(-2.0 * vWDepth * vec3(${C.absorb.map((v) => v.toFixed(2)).join(', ')}));
    wAlpha = max(${C.minAlpha.toFixed(2)}, 1.0 - (T.r + T.g + T.b) / 3.0);
    wAlpha *= smoothstep(0.0008, 0.004, vWDepth);           // soft edge where it thins to nothing
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), wFoam);
    wAlpha = max(wAlpha, wFoam * 0.85);
    roughnessFactor = mix(roughnessFactor, 0.6, wFoam);
  }`)
      .replace('#include <opaque_fragment>', `vec3 wSpec = (totalSpecular) * (1.0 - wFoam * 0.7);
  gl_FragColor = vec4(totalDiffuse * wAlpha + wSpec, clamp(wAlpha + dot(wSpec, vec3(0.3333)), 0.0, 1.0));`)
      // the haze over a see-through surface: only the water's own share gets the air's light
      .replace('#include <tonemapping_fragment>', `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze(gl_FragColor.rgb) - (1.0 - gl_FragColor.a) * applyHaze(vec3(0.0));
#endif
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`);
  };
  m.customProgramCacheKey = () => 'peregrine-water';
  m.userData.uniforms = uniforms;
  return m;
}

// Adds the river and the water on the road to the scene. heightAt: the land (m above sea level) for the river's depth.
export async function loadWater({ scene, track, heightAt }) {
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(['./water/normal_a.webp', './water/normal_b.webp'].map((u) => loader.loadAsync(u)));
  for (const t of tex) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; }
  const mat = waterMaterial(tex);
  const meshes = [buildCorridor(track), buildRiver(track, heightAt)].map((p) => {
    const mesh = new THREE.Mesh(geometryOf(p), mat);
    mesh.name = p.name; mesh.renderOrder = 2; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  return { meshes, material: mat, update(t) { mat.userData.uniforms.uTime.value = t; } };
}
