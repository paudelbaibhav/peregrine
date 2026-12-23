// The old wooden bridge at the river crossing, half drowned (his call, Dec 21: "the old bridge is almost drowned in the
// river... water flowing above the wooden bridge from the waterfall"). Only looks: the car drives on the road as before
// (track.js), whose surface here is the deck's top, and the river's water over it is track.js BRIDGE.
//   the deck      planks laid across the road, wall to wall, each its own board: a little high or low, worn and
//                 stained its own way, the joints staggered over the stringers below
//   underneath    two heavy edge beams and timber piers standing down into the river
//   the railing   old posts on both sides just outside the barrier line (the car meets the barrier there, track.js),
//                 some leaning, some snapped off, and rails between them with gaps where they have gone
// Wood: his Poly Haven worn_planks (CC0), the houses' 2048 pack (houses/tex/planks_*: colour + roughness, normal x, y +
// height + AO). Wet where the river reaches it: darker and glossier, green slime along the waterline.
import * as THREE from 'three';
import { BASE } from './trackmesh.js';
import { S as SCENE } from './scenery.js';
import { buildBridge, BRIDGE_LOOK } from './water.js';

export async function loadBridge({ scene, track, dir = './houses/tex/' }) {
  const g = buildBridge(track), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
  geo.setAttribute('bTint', new THREE.Float32BufferAttribute(g.tint, 3));
  geo.setIndex(g.idx); geo.computeBoundingSphere();
  const loader = new THREE.TextureLoader();
  const [alb, nrm] = await Promise.all([loader.loadAsync(dir + 'planks_albedo.webp'), loader.loadAsync(dir + 'planks_normal.webp')]);
  for (const t of [alb, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = SCENE.pictures.sharp; t.colorSpace = THREE.NoColorSpace; }
  const level = (track.river.level ?? track.points[track.river.i].h) - BASE;
  const mesh = new THREE.Mesh(geo, bridgeMaterial(alb, nrm, level));
  mesh.name = 'bridge-deck'; mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, tris: g.idx.length / 3 };
}

// the wood: colour + roughness and normal + AO from the planks pack; level = the river's height in the scene (y)
export function bridgeMaterial(alb, nrm, level) {
  const L = BRIDGE_LOOK;
  const uniforms = { bAlb: { value: alb }, bNrm: { value: nrm }, bLevel: { value: level } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 bTint; varying vec3 vBT; varying vec2 vBUv; varying vec3 vBPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBT = bTint; vBUv = uv / ${L.tile.toFixed(2)}; vBPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D bAlb, bNrm; uniform float bLevel;
varying vec3 vBT; varying vec2 vBUv; varying vec3 vBPos;
float bRough; float bWet;
vec3 bLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', `
  vec4 bA = texture2D(bAlb, vBUv), bN = texture2D(bNrm, vBUv);
  vec3 col = bLin(bA.rgb) * vBT.x;
  // wet where the river reaches (the deck under it, the spray a little above), slime along the waterline
  float above = vBPos.y - bLevel;
  bWet = 1.0 - smoothstep(0.0, 0.45, above);
  float slime = (1.0 - smoothstep(0.02, 0.25, abs(above + 0.05))) * smoothstep(0.35, 0.65, fract(sin(vBT.z * 12.9898) * 43758.5));
  col *= mix(1.0, 0.5, bWet);                                 // wet wood darkens (water fills the pores)
  col = mix(col, col * vec3(0.55, 0.75, 0.35), slime * 0.7);
  col = mix(col, col * 0.6, (1.0 - smoothstep(-1.5, 0.0, above)));    // the parts under the river, darker still
  diffuseColor.rgb *= col;
  bRough = mix(bA.a, bA.a * 0.35, bWet) * bN.a + 0.05;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(bRough, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 t = bN.rg * 2.0 - 1.0; vec3 q = vec3(t, sqrt(max(0.0, 1.0 - dot(t, t))));
    vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vBUv), du2 = dFdy(vBUv);
    vec3 dp2p = cross(dp2, normal), dp1p = cross(normal, dp1);
    vec3 T = dp2p * du1.x + dp1p * du2.x, B = dp2p * du1.y + dp1p * du2.y;
    float s = inversesqrt(max(dot(T, T), dot(B, B)));
    normal = normalize(mat3(T * s, B * s, normal) * vec3(q.xy * 0.8, q.z)); }`);
  };
  m.customProgramCacheKey = () => 'peregrine-bridge';
  return m;
}
