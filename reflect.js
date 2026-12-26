// Polish, part 1: lighting. Reflections of the world, not just the sky:
//   - the car: a cube map round the car, all six sides painted anew every frame out of photos of the street
//     (carworld.js), and prefiltered for the paint's roughness. Grass and the car itself are left out of it.
//     The car is also lit by it (its sky light comes from the same picture), so it sits in the street's light.
//   - the river: a cube map captured at the crossing while loading, and again, a side a frame, each time you come near it.
//     (Dec 22: it used to be taken only once, before the sky had been moved there or a cloud drawn: more than half of the sky
//     was missing from it, so the water mirrored a dull grey.)
// In both, the sky dome is dimmed to the sky light's strength, so a reflected sky is as bright as the sky light that
// lights everything else (light.js LOOK.skyLight).
// The rest of the world uses the height-map reflections in worldlight.js.
import { breathe } from './engine/breath.js';
import * as THREE from 'three';
import { wlUniforms } from './worldlight.js';
import { createCarWorld } from './carworld.js';

// Dec 21 (his report: the car goes black at the city's end): a single pixel that comes out as not-a-number or past
// half-float range in any material (a sun glint on wet paving, a degenerate normal) used to reach the car's cube
// map, where the prefilter spreads it over the whole picture before the guard below can drop it, leaving the car
// with no reflection and no sky light. Every built-in material now writes a clean, finite colour instead (the same
// cap the guard uses), so nothing bad reaches the capture in the first place.
if (!THREE.ShaderChunk.opaque_fragment.includes('pgFinite')) THREE.ShaderChunk.opaque_fragment += `
  { /* pgFinite */ vec3 pgC = gl_FragColor.rgb; if (any(isnan(pgC)) || any(isinf(pgC))) pgC = vec3(0.0); gl_FragColor.rgb = clamp(pgC, 0.0, 6e4); }`;


export const REFLECT = { carSize: 128, carNear: 0.25, carFar: 3000, carLift: 0.9, waterSize: 256, waterFrom: 420 };

// materials that bring their own reflection: no height-map light on them (worldlight.js WL_OWN_ENV)
const owned = new WeakSet();      // (once for a material, however many parts of a car wear it: the lines below went in once for each part, and so every car had shaders of its own)
function ownEnv(m, env, extra = {}) {
  m.envMap = env; m.envMapIntensity = 1; if (owned.has(m)) return; owned.add(m);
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

export function createReflections({ renderer, scene, light, track, base }) {
  // The blur for rough paint is made here, once the picture is taken. Left to three.js it is made in the middle of drawing the first car part, and its count
  // of pictures in use then starts from whatever was drawn before: past the 16 a Windows graphics card allows, though no material asks for more than 15.
  const rough = new THREE.PMREMGenerator(renderer), blurred = (rt) => { rt.soft = rough.fromCubemap(rt.texture, rt.soft || null); return rt.soft.texture; };
  // pieces: what a crash may have knocked off the car (cardamage.js): it lies on the road, but the paint shows the street without it
  let skip = [], pieces = [], cheap = { hide: [], show: [], far: [], range: null, ahead: null };
  // ---------- the car
  const carRT = new THREE.WebGLCubeRenderTarget(REFLECT.carSize, { type: THREE.HalfFloatType, generateMipmaps: false });
  // What the car's picture leaves out or draws simpler (Dec 22, the optimization round). It is 128 pixels a side, but it used
  // to draw the whole jungle in full: 13 million triangles for one side. hide: full trees, undergrowth, pebbles; show: the
  // same trees as flat cards (vegstream.js mirror); far: the hills (never above 45 degrees, so not in the sides that look up
  // or down); range: the Himalaya, only in a side that looks at it (ahead: the compass bearings it spans, degrees).
  const LOOKS = new THREE.Vector3();
  function leftOut(cam) {
    cam.getWorldDirection(LOOKS); if (Math.abs(LOOKS.y) > 0.7) return cheap.range ? [...cheap.far, cheap.range] : cheap.far;
    if (!cheap.range || !cheap.ahead) return [];
    const at = Math.atan2(LOOKS.x, -LOOKS.z) * 180 / Math.PI, [a, b] = cheap.ahead;
    return Math.abs((((at - (a + b) / 2) % 360) + 540) % 360 - 180) > (b - a) / 2 + 50 ? [cheap.range] : [];
  }
  const carCam = new THREE.CubeCamera(REFLECT.carNear, REFLECT.carFar, carRT);
  scene.add(carCam);
  let car = null;
  function attachCar(model) {
    car = model; lend(model);
  }
  // another car mirrors the same room (the garage, ui/guest.js)
  function lend(model) {
    const soft = carRT.soft ? carRT.soft.texture : blurred(carRT);
    model.traverse((o) => { if (o.isMesh && o.material) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) ownEnv(m, soft); });
  }
  // all six sides, every frame, out of photos of the street (carworld.js). allowed: a piece of the world may be drawn in this frame
  const middle = new THREE.Vector3(), farther = () => (cheap.range ? [...cheap.far, cheap.range] : cheap.far);
  function see(cam, target, side, near) {
    for (const o of cheap.show) o.visible = true;
    captureWith(renderer, scene, light.LOOK.skyLight, [car, ...pieces, ...skip, ...cheap.hide], () => {
      const off = (near ? farther() : leftOut(cam)).filter((o) => o.visible), prev = renderer.getRenderTarget(); for (const o of off) o.visible = false;
      renderer.setRenderTarget(target, side); renderer.render(scene, cam); renderer.setRenderTarget(prev);
      for (const o of off) o.visible = true;
    });
    for (const o of cheap.show) o.visible = false;
  }
  const world = createCarWorld({ renderer, track, base, far: REFLECT.carFar, draw: see });
  // The flat trees of these photos move on with the car a little every frame (vegstream.js), but a photo is taken in one frame of four: their
  // new places would reach the graphics card all at once, up to 6 MB. So they are handed over in every frame, drawing nothing: three.js
  // sends a thing's numbers before it looks whether its material is to be seen
  const errand = new THREE.Scene(), post = new THREE.OrthographicCamera(); errand.matrixWorldAutoUpdate = false;
  function handOver() {
    const L = cheap.show, was = renderer.autoClear, prev = renderer.getRenderTarget(); if (!L.length) return; errand.children = L; renderer.autoClear = false;
    for (const o of L) { o.visible = true; o.material.visible = false; } renderer.setRenderTarget(carRT, 0);
    try { renderer.render(errand, post); } finally { for (const o of L) { o.visible = false; o.material.visible = true; } renderer.setRenderTarget(prev); renderer.autoClear = was; }
  }
  // the world itself in all directions, to hold the photos against (tests only: six whole views)
  function truth(cam, rt) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); cam.updateMatrixWorld(true); for (let k = 0; k < 6; k++) see(cam.children[k], rt, k, false); }
  function updateCar(allowed = true, warm = false) {
    if (!car) return;
    if (carCam.coordinateSystem !== renderer.coordinateSystem) { carCam.coordinateSystem = renderer.coordinateSystem; carCam.updateCoordinateSystem(); }
    carCam.position.copy(middle.set(car.position.x, car.position.y + REFLECT.carLift, car.position.z)); carCam.updateMatrixWorld();
    handOver(); world.update(middle, carRT, carCam.children, allowed, warm);
    blurred(carRT);
  }

  // the garage (ui/showroom.js): the paint mirrors the room it stands in. A still picture, painted once when the car comes in; everything but the room is hidden then
  function studio(at) {
    if (!car) return; if (carCam.coordinateSystem !== renderer.coordinateSystem) { carCam.coordinateSystem = renderer.coordinateSystem; carCam.updateCoordinateSystem(); }
    carCam.position.set(at.x, at.y + REFLECT.carLift, at.z); carCam.updateMatrixWorld(true); const prev = renderer.getRenderTarget(), was = car.visible, sh = renderer.shadowMap.autoUpdate; car.visible = false; renderer.shadowMap.autoUpdate = false;
    carCam.children.forEach((cam, k) => { renderer.setRenderTarget(carRT, k); renderer.clear(); renderer.render(scene, cam); }); renderer.setRenderTarget(prev); car.visible = was; renderer.shadowMap.autoUpdate = sh; blurred(carRT);
  }

  // ---------- the car's mirrors (carview.js): the road behind, the car in it, trees as flat cards as in the paint
  function behind(cam, target) {
    for (const o of cheap.show) o.visible = true;
    const off = [...skip, ...cheap.hide, ...leftOut(cam)].filter((o) => o.visible); for (const o of off) o.visible = false;
    const sh = renderer.shadowMap.autoUpdate, ao = wlUniforms.wlAOOn.value, prev = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; wlUniforms.wlAOOn.value = 0;
    renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = sh; wlUniforms.wlAOOn.value = ao; for (const o of off) o.visible = true; for (const o of cheap.show) o.visible = false;
  }

  // ---------- the river
  let waterRT = null, waterCam = null, waterAt = null, waterMat = null;
  function attachWater(material, at) {
    waterMat = material; waterAt = at;
    waterRT = new THREE.WebGLCubeRenderTarget(REFLECT.waterSize, { type: THREE.HalfFloatType, generateMipmaps: false });
    waterCam = new THREE.CubeCamera(0.3, 5000, waterRT);
    waterCam.position.copy(at); scene.add(waterCam);
    ownEnv(material, blurred(waterRT), { WL_NO_SSAO: '' });
  }
  // coming back to the river: its picture taken anew from REFLECT.waterFrom m away, one side a frame, as light as the car's
  let ready = true, side = 6;
  function updateWater(camera) {
    if (!waterCam) return;
    const d = camera.position.distanceTo(waterAt); if (d > REFLECT.waterFrom * 1.4) ready = true; else if (ready && d < REFLECT.waterFrom) { ready = false; side = 0; }
    if (side > 5) return;
    const water = scene.children.filter(isWater);
    for (const o of cheap.show) o.visible = true;
    captureWith(renderer, scene, light.LOOK.skyLight, [...water, ...(car ? [car] : []), ...skip, ...cheap.hide], () => {
      const off = leftOut(waterCam.children[side]).filter((o) => o.visible), prev = renderer.getRenderTarget(); for (const o of off) o.visible = false;
      renderer.setRenderTarget(waterRT, side); renderer.render(scene, waterCam.children[side]); renderer.setRenderTarget(prev);
      for (const o of off) o.visible = true;
    });
    for (const o of cheap.show) o.visible = false;
    if (++side === 6) blurred(waterRT);
  }
  function isWater(o) { return o.material === waterMat || o.userData.paint === waterMat; }      // (a mesh, or the group that the world's squares put its pieces in: engine/squares.js)
  function captureWater(before = null) {
    if (!waterCam) return;
    scene.updateMatrixWorld();                 // (main.js works these out once a frame, and this runs before the first)
    const water = waterMat ? scene.children.filter(isWater) : [];
    if (light.sky) light.sky.position.copy(waterAt), light.sky.updateMatrixWorld();
    if (before) before(waterAt);
    captureWith(renderer, scene, light.LOOK.skyLight, [...water, ...(car ? [car] : []), ...skip], () => { waterCam.update(renderer, scene); blurred(waterRT); });
  }
  // the same at the start, one side at a time, so that the page goes on in between (engine/breath.js)
  // sees: the things of the world. What has come to the scene since (the car, its loose parts, boxes and marks) stays out of it
  async function firstWater(sees) {
    if (!waterCam) return; scene.updateMatrixWorld(); if (light.sky) light.sky.position.copy(waterAt), light.sky.updateMatrixWorld();
    if (waterCam.coordinateSystem !== renderer.coordinateSystem) { waterCam.coordinateSystem = renderer.coordinateSystem; waterCam.updateCoordinateSystem(); } waterCam.updateMatrixWorld();
    const water = waterMat ? scene.children.filter(isWater) : [];
    for (let k = 0; k < 6; k++) { captureWith(renderer, scene, light.LOOK.skyLight, [...water, ...(car ? [car] : []), ...skip, ...scene.children.filter((o) => !sees.has(o))], () => { const prev = renderer.getRenderTarget(); renderer.setRenderTarget(waterRT, k); renderer.render(scene, waterCam.children[k]); renderer.setRenderTarget(prev); }); await breathe(); }
    blurred(waterRT);
  }
  // another picture quality: the car's own picture of the world, finer or coarser. roots: where things may wear it
  function resize(size, roots) {
    if (size === carRT.width) return; carRT.setSize(size, size); const was = carRT.soft; carRT.soft = null; if (!was) return; const next = blurred(carRT);
    for (const root of roots) if (root) root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.envMap === was.texture) m.envMap = next; }); was.dispose();
  }
  return { resize, attachCar, lend, firstWater, updateCar, studio, behind, attachWater, captureWater, updateWater, setSkip(list) { skip = list; }, leave(o) { skip = [...skip, o]; }, setPieces(list) { pieces = list; }, setCheap(c) { cheap = { ...cheap, ...c }; }, leftOut, carRT, ofCar: (rt) => !!rt && (rt === carRT || world.owns(rt)), world, truth };
}
