// Polish, part 1: lighting. Reflections of the world, not just the sky:
//   - the car: a live cube map round the car (128 px a side), one side redrawn every frame (all six every 6 frames)
//     and prefiltered for the paint's roughness, as racing games do. Grass and the car itself are left out of it.
//     The car is also lit by it (its sky light comes from the same picture), so it sits in the street's light.
//   - the river: a cube map captured once at the crossing (again whenever the time of day changes).
// In both, the sky dome is dimmed to the sky light's strength, so a reflected sky is as bright as the sky light that
// lights everything else (light.js LOOK.skyLight).
// The rest of the world uses the height-map reflections in worldlight.js.
import * as THREE from 'three';
import { wlUniforms } from './worldlight.js';

// Dec 21 (his report: the car goes black at the city's end): a single pixel that comes out as not-a-number or past
// half-float range in any material (a sun glint on wet paving, a degenerate normal) used to reach the car's cube
// map, where the prefilter spreads it over the whole picture before the guard below can drop it, leaving the car
// with no reflection and no sky light. Every built-in material now writes a clean, finite colour instead (the same
// cap the guard uses), so nothing bad reaches the capture in the first place.
if (!THREE.ShaderChunk.opaque_fragment.includes('pgFinite')) THREE.ShaderChunk.opaque_fragment += `
  { /* pgFinite */ vec3 pgC = gl_FragColor.rgb; if (any(isnan(pgC)) || any(isinf(pgC))) pgC = vec3(0.0); gl_FragColor.rgb = clamp(pgC, 0.0, 6e4); }`;


export const REFLECT = { carFaces: 1, carSize: 128, carNear: 0.25, carFar: 3000, carLift: 0.9, waterSize: 256 };

// materials that bring their own reflection: no height-map light on them (worldlight.js WL_OWN_ENV)
function ownEnv(m, env, extra = {}) {
  m.envMap = env; m.envMapIntensity = 1;
  m.defines = { ...(m.defines || {}), WL_OWN_ENV: '', ...extra };
  // a single bad value (not a number, or past half-float range) anywhere in the captured world would spread through
  // the whole prefiltered reflection and paint the car black: drop such a value and keep the rest of the light
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #if defined( RE_IndirectSpecular )
    if (any(isnan(radiance)) || any(isinf(radiance)) || max(radiance.r, max(radiance.g, radiance.b)) > 6e4) radiance = vec3(0.0);
  #endif
  #if defined( RE_IndirectDiffuse )
    if (any(isnan(iblIrradiance)) || any(isinf(iblIrradiance)) || max(iblIrradiance.r, max(iblIrradiance.g, iblIrradiance.b)) > 6e4) iblIrradiance = vec3(0.0);
  #endif`);
  };
  m.needsUpdate = true;
}

function captureWith(renderer, scene, skyK, hide, fn) {
  const hidden = hide.filter((o) => o.visible); for (const o of hidden) o.visible = false;
  const sh = renderer.shadowMap.autoUpdate, ao = wlUniforms.wlAOOn.value;
  renderer.shadowMap.autoUpdate = false; wlUniforms.wlAOOn.value = 0; wlUniforms.wlSkyScale.value = skyK;
  fn();
  renderer.shadowMap.autoUpdate = sh; wlUniforms.wlAOOn.value = ao; wlUniforms.wlSkyScale.value = 1;
  for (const o of hidden) o.visible = true;
}

export function createReflections({ renderer, scene, light }) {
  let skip = [];
  // ---------- the car
  const carRT = new THREE.WebGLCubeRenderTarget(REFLECT.carSize, { type: THREE.HalfFloatType, generateMipmaps: false });
  const carCam = new THREE.CubeCamera(REFLECT.carNear, REFLECT.carFar, carRT);
  scene.add(carCam);
  let car = null, face = 0, primed = false;
  function attachCar(model) {
    car = model;
    model.traverse((o) => { if (o.isMesh && o.material) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) ownEnv(m, carRT.texture); });
  }
  function updateCar() {
    if (!car) return;
    carCam.position.set(car.position.x, car.position.y + REFLECT.carLift, car.position.z);
    carCam.updateMatrixWorld();
    captureWith(renderer, scene, light.LOOK.skyLight, [car, ...skip], () => {
      if (!primed) { carCam.update(renderer, scene); primed = true; return; }
      if (carCam.coordinateSystem !== renderer.coordinateSystem) { carCam.coordinateSystem = renderer.coordinateSystem; carCam.updateCoordinateSystem(); }
      const prev = renderer.getRenderTarget();
      for (let n = 0; n < REFLECT.carFaces; n++) {      // sides redrawn a frame (?carfaces=6: all, every frame)
        renderer.setRenderTarget(carRT, face); renderer.render(scene, carCam.children[face]);
        face = (face + 1) % 6;
      }
      renderer.setRenderTarget(prev);
      carRT.texture.needsPMREMUpdate = true;
    });
  }

  // ---------- the river
  let waterRT = null, waterCam = null, waterAt = null, waterMat = null;
  function attachWater(material, at) {
    waterMat = material; waterAt = at;
    waterRT = new THREE.WebGLCubeRenderTarget(REFLECT.waterSize, { type: THREE.HalfFloatType, generateMipmaps: false });
    waterCam = new THREE.CubeCamera(0.3, 5000, waterRT);
    waterCam.position.copy(at); scene.add(waterCam);
    ownEnv(material, waterRT.texture, { WL_NO_SSAO: '' });
    captureWater();
  }
  function captureWater(before = null) {
    if (!waterCam) return;
    const water = waterMat ? scene.children.filter((o) => o.material === waterMat) : [];
    if (before) before(waterAt);
    captureWith(renderer, scene, light.LOOK.skyLight, [...water, ...(car ? [car] : []), ...skip], () => waterCam.update(renderer, scene));
  }
  return { attachCar, updateCar, attachWater, captureWater, setSkip(list) { skip = list; }, carRT };
}
