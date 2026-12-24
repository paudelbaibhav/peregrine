// The driver in the car: loads the person (driver/), gives them the game's light, and lets them work the cabin. What the hands
// and feet do is driver.js; what the cabin's parts do is carlive.js and carview.js. Here the two are tied: the driver reads the
// wheel, the gears and the pedals from the cabin, and the lever, the handbrake and the clutch follow the hand and the foot.
//   ?driver=off: an empty seat
import { openModel } from './engine/shapes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { packedArrays } from './texarray.js';
import { Driver } from './driver.js';
import { seated } from './carlive.js';
import { CAR } from './car.js';

export const SEAT = { close: 4.5, sky: 0.85 };       // nearer than this (m) the whole person is drawn; the share of the sky's light the cabin lets in

// one material for all of it, two pictures: colour + shine, and the cloth's relief + metal + shade (packed like the houses')
const PARS = `uniform highp sampler2DArray drAlb, drNrm, drHao;
vec3 drLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
mat3 drFrame(vec3 eye, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye), a = cross(q1, n), b = cross(n, q0); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d); return mat3(T * k, B * k, n);
}`;
export function driverMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.name = 'Driver'; m.forceSinglePass = true; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = function (sh, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, sh, r);           // the game's sun, haze and shade
    Object.assign(sh.uniforms, { drAlb: { value: tex.alb }, drNrm: { value: tex.nrm }, drHao: { value: tex.hao } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <map_fragment>', 'vec3 drUv = vec3(vUv.x, 1.0 - vUv.y, 0.0); vec4 drA = texture(drAlb, drUv); vec2 drH = texture(drHao, drUv).rg; diffuseColor.rgb *= drLinear(drA.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp((drA.a - 0.25) / 0.75, 0.06, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = drH.r;')
      .replace('#include <normal_fragment_maps>', `{ vec3 n; n.xy = texture(drNrm, drUv).rg * 2.0 - 1.0; n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy))); mat3 f = drFrame(-vViewPosition, normal, drUv.xy); f[0] *= faceDirection; f[1] *= faceDirection; normal = normalize(f * n); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= drH.g; reflectedLight.indirectSpecular *= drH.g * drH.g;`);
  };
  m.customProgramCacheKey = () => 'peregrine-driver-1';
  return m;
}

export async function loadDriver({ dir, renderer, params }) {
  if (!dir || params.get('driver') === 'off') return null;
  try {
    const at = (f) => dir + f, json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
    const [gltf, spec, tex] = await Promise.all([openModel(new GLTFLoader(), at('driver.glb')), json(at('driver.json')), packedArrays([at('albedo.webp')], [at('normal.webp')], 2048, renderer, 'driver')]);
    const seat = seatDriver(gltf.scene, spec, driverMaterial(tex)); if (seat) seat.dispose = () => { for (const t of [tex.alb, tex.nrm, tex.hao]) if (t && t.dispose) t.dispose(); }; return seat;
  } catch (e) { console.error('The driver did not load, so the seat stays empty:', e); return null; }
}

export function seatDriver(root, spec, material) {
  const driver = new Driver(root, spec), mesh = {}; root.name = 'Driver';
  if (CAR.look.seat) { root.position.set(...seated([0, 0, 0])); root.rotation.z = (CAR.look.seat.tilt || 0) * Math.PI / 180; }       // where this car has them (carlive.js, seated)
  root.traverse((o) => { if (!o.isSkinnedMesh) return; mesh[o.name] = o; o.material = material; o.castShadow = o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.05, 0.8, -0.3), 0.95); });
  const { Driver_Body: near, Driver_Helmet: helmet, Driver_Far: far } = mesh;
  // close by, the light version throws the shadow of the whole person (helmet too, which the driver's own eye does not see)
  const hidden = material.clone(); hidden.defines = { ...material.defines }; hidden.onBeforeCompile = material.onBeforeCompile; hidden.customProgramCacheKey = material.customProgramCacheKey; hidden.colorWrite = hidden.depthWrite = false; hidden.depthFunc = THREE.NeverDepth; hidden.name = 'Driver_Shadow';
  const shade = new THREE.SkinnedMesh(far.geometry, hidden); shade.name = 'Driver_Shade'; shade.bind(far.skeleton, far.bindMatrix); shade.boundingSphere = far.boundingSphere; shade.castShadow = true; shade.receiveShadow = false; far.parent.add(shade);
  near.castShadow = helmet.castShadow = far.castShadow = false;                 // (from the chase camera the roof's shadow covers theirs)
  let now = '', last = null; const p = new THREE.Vector3();
  // 'cockpit': no helmet, the camera is in it. 'close': everything. 'chase': the light version
  function view(v) { const was = now; now = v; near.visible = v !== 'chase'; helmet.visible = v === 'close'; far.visible = v === 'chase'; shade.visible = v !== 'chase'; return was; }
  view('chase');
  // once a frame, from carview.js, between the cabin's numbers and its drawing
  function move(cabin, dt, { car, input, inside, camera, hands }) {
    view(inside ? 'cockpit' : camera && camera.position.distanceTo(root.getWorldPosition(p)) < SEAT.close ? 'close' : 'chase');
    const G = 9.81, hit = [0, 0]; if (last) {
      const far_ = Math.hypot(car.x - last.x, car.y - last.y) > Math.hypot(car.vx, car.vy) * dt * 2 + 3; if (far_) driver.reset();        // put back on the road (R, a new lap)
      else { const a = car.vx - last.vx - (car.ax || 0) * dt, b = car.vy - last.vy - (car.ay || 0) * dt; if (Math.hypot(a, b) > 0.8 + 12 * dt) { hit[0] = a; hit[1] = b; } }     // more than tyres can do: a knock
    }
    last = { x: car.x, y: car.y, vx: car.vx, vy: car.vy };
    driver.update(dt, { wheel: cabin.wheel, gear: car.gear, throttle: cabin.throttle, brake: cabin.brake, clutch: cabin.clutch, handbrake: !!input.handbrake, ax: (car.ax || 0) / G, ay: (car.ay || 0) / G, hit });
    hands.lever = driver.lever; hands.clutch = driver.clutchPedal; hands.pull = driver.pull; cabin.brake *= driver.onBrakePedal; cabin.throttle *= driver.onThrottle;
  }
  // the mirrors show the person from outside, so with the helmet on
  function mirror(on) { if (on) move.was = view('chase'); else view(move.was); }
  return { root, driver, view, move, mirror, shade, material };
}
