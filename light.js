// Layer 2, base light: a real sun for a real place and time, a physical sky, and haze that takes its colour
// from that sky. Everything later (surfaces, trees, props) is judged under this light, so it comes first.
//
//   sun   -> sun.js gives its height and compass bearing for Bhaktapur at the chosen time.
//            Its colour comes from the same air the sky uses, so a low sun is warmer, by itself.
//   sky   -> sky.js (Dec 22): Hillaire's atmosphere, the method behind Unreal's sky, for the clean air of a November day.
//   light -> the sun casts shadows in two cascades (sharp near the car, coarser further on);
//            the sky lights everything else through an environment map made from that same sky.
//   haze  -> aerial perspective from the same air: a far hill is dimmed by the air in between, blue light first, and
//            takes on the light that air scatters towards you, so it fades into exactly the sky behind it.
//   grade -> AgX tone mapping (Open Blend Eye's rule: a film-style view transform, never Standard).
import * as THREE from 'three';
import { createSky, sunThrough, HAZE_GLSL, CLIMATE } from './sky.js';
import { createFlow } from './climate/flow.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { PLACE, TIME, sunDirection } from './sun.js';
import { S as SCENE } from './scenery.js';

// Every number of the look in one place (the "plan file" of this layer).
export const LOOK = {
  exposure: 0.5,           // AgX exposure (sunlit grey road lands mid-grey)
  sunLux: 18.18,           // sun strength above the air (three.js light units); the air takes its share
  skyLight: 0.6,           // how strongly the sky lights the world: sun about 4x the sky on open flat ground, as on a clear day
                           // (0.4 until Dec 20: measured on the flat road, that gave 6:1, so shade on dark steep ground went black-blue)
  sky: {
    gain: 1.6,             // the sky you see, against the sun (1: as the air really scatters it)
    light: 5.2,            // the light it gives the land: set so shade is as bright as before Dec 22 (sun about 3x the
  },                       // sky on open flat ground; the clean air alone gives 8:1, too dark in the shade for him)
  haze: {
    dust: 1.0,             // the valley's dust, as a share of sky.js AIR.mie (0: perfectly clean air)
    sunGlow: 0.35,         // (the strength hazeSunColor carries for the leaves' glow, vegetation.js)
  },
  shadow: { range: SCENE.light.range, mapSize: 2048, radius: 1.5, bias: -0.0004, normalBias: 0.12 },
  groundAlbedo: 0.18,      // what the world below the horizon looks like to the sky light (dull ground)
  skyShare: 0.25,          // sky light on open flat ground, as a share of the sun's (the 4:1 above)
};

// ---------- haze in every material: one shader change for all of them ----------
// The haze is applied before tone mapping, in linear light, like real air. It replaces three.js' flat fog (sky.js HAZE_GLSL).
export const hazeUniforms = {
  airTex: { value: null },         // what the materials read about the air (sky.js AIR_TEX)
  hazeDust: { value: LOOK.haze.dust },
  hazeSunDir: { value: new THREE.Vector3(0, 1, 0) },
  hazeSunColor: { value: new THREE.Color() },
  ...(CLIMATE ? { hazeFog: { value: new THREE.Vector4(0, 100, 0, 0) } } : {}),      // what a world with weather adds: fog and the veil of rain (1 / m, m it reaches up)
};

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vHazeWorld;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vec4 hazeP = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    hazeP = batchingMatrix * hazeP;
  #endif
  #ifdef USE_INSTANCING
    hazeP = instanceMatrix * hazeP;
  #endif
  vHazeWorld = ( modelMatrix * hazeP ).xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  varying vec3 vHazeWorld;
${HAZE_GLSL()}
  vec3 applyHaze( vec3 col ) { return applyHazeAt( col, vHazeWorld ); }
#endif`;
THREE.ShaderChunk.fog_fragment = '';
THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze( gl_FragColor.rgb );
#endif
` + THREE.ShaderChunk.tonemapping_fragment;
// every material gets the haze uniforms (shared objects, so changing the time of day updates them all)
THREE.Material.prototype.onBeforeCompile = function (shader) { Object.assign(shader.uniforms, hazeUniforms); };

// ---------- the colour and strength of sunlight after its trip through the air (sky.js, the same air as the sky's) ----------
function sunThroughAir(dir) {
  // the sun fades out as it touches the horizon (from 6 degrees up to 1 degree below)
  const el = Math.asin(Math.max(-1, Math.min(1, dir[1]))) * 180 / Math.PI;
  const x = Math.max(0, Math.min(1, (el + 1) / 7)), fade = x * x * (3 - 2 * x);
  return sunThrough(dir).map((v) => v * fade);
}

export function createLight(renderer, scene, { place = PLACE, time = TIME } = {}) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = SCENE.light.kind === 'lite' ? THREE.PCFShadowMap : THREE.BasicShadowMap;   // plain depths: worldlight.js reads them for contact-hardening soft shadows (Lite: litelight.js, softened by the card itself)

  // the sky dome, always centred on the camera, and a copy of it with no sun disc and no clouds: the source of the sky light
  const air = createSky(renderer), sky = air.dome, plainSky = air.plain;
  scene.add(sky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -10;
  const envScene = new THREE.Scene();
  envScene.add(plainSky, ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, skyEnvRT = null; const flow = CLIMATE ? createFlow({ renderer, scene, air, pmrem, envScene, ground, LOOK, haze: hazeUniforms, place, exposure: () => LOOK.exposure }) : null;      // (a world whose sky changes while one drives: climate/)

  hazeUniforms.airTex.value = air.airTexture;

  // the sun: a light with cascaded shadows that follow the camera
  const sun = new SunLight(0xffffff, LOOK.sunLux);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOOK.shadow.mapSize, LOOK.shadow.mapSize);
  sun.shadow.camera.far = LOOK.shadow.range;
  sun.shadow.radius = LOOK.shadow.radius;
  sun.shadow.bias = LOOK.shadow.bias;
  sun.shadow.normalBias = LOOK.shadow.normalBias;
  sun.layers.enable(5);         // (post.js draws the car's mask on layer 5: a light missing there makes three.js look every shader up again)
  scene.add(sun);

  scene.fog = new THREE.Fog(0xffffff, 1, 2); // switches the haze on in every material (the numbers are unused)

  const state = { time: { ...time }, dir: [0, 1, 0] };
  // (re)apply every number in LOOK: change one in the console (__light.LOOK) and call __light.setTime({}) to see it
  function setTime(t) {
    Object.assign(state.time, t); if (flow) { flow.setTime(state.time); return; }
    renderer.toneMappingExposure = LOOK.exposure;
    hazeUniforms.hazeDust.value = LOOK.haze.dust;
    scene.environmentIntensity = LOOK.skyLight;
    const d = sunDirection(place, state.time);
    state.dir = d;
    const v = new THREE.Vector3(...d);
    air.update(d, LOOK.sunLux, LOOK.sky.gain, LOOK.sky.light);
    sun.position.copy(v); sun.updateMatrixWorld();
    const through = sunThroughAir(d);
    const peak = Math.max(...through, 1e-6);
    sun.color.setRGB(through[0] / peak, through[1] / peak, through[2] / peak);
    sun.intensity = LOOK.sunLux * peak;
    hazeUniforms.hazeSunDir.value.copy(v);
    hazeUniforms.hazeSunColor.value.setRGB(...through).multiplyScalar(LOOK.haze.sunGlow * LOOK.sunLux);
    // the ground below the horizon, as the sky light sees it: the sunlit valley floor, which throws light back up
    // into the shade (bounce light). Its brightness is what a dull ground in this sun and sky really sends back:
    // albedo x (sun + sky on flat ground) / pi. The whole sky light is scaled by skyLight, so the ground is set
    // 1/skyLight brighter here to come out right after that scale. (Until Dec 20 it was scaled down with the sky,
    // so too dark: slopes turned away from the sun went near black-blue, e.g. the hill at the valley hairpin.)
    const eFlat = sun.intensity * Math.max(0, d[1]) * (1 + LOOK.skyShare);
    const g = LOOK.groundAlbedo * eFlat / Math.PI / LOOK.skyLight;
    ground.material.color.setRGB(g * sun.color.r, g * sun.color.g, g * sun.color.b);
    // rebuild the sky light (only when the time of day changes, not every frame)
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    scene.environment = envRT.texture;
    scene.environmentIntensity = LOOK.skyLight;
    // the sky alone (black below the horizon), prefiltered the same way: worldlight.js lights each point from the
    // part of the sky it can see, and works out what the ground and the houses throw back itself
    if (skyEnvRT) skyEnvRT.dispose();
    const groundColor = ground.material.color.clone();
    ground.material.color.setRGB(0, 0, 0);
    skyEnvRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    ground.material.color.copy(groundColor);
    result.skyEnv = skyEnvRT.texture; result.skyEnvLod = (skyEnvRT.texture.mipmaps || []).length - 1;
    if (!(result.skyEnvLod > 0)) result.skyEnvLod = Math.log2(skyEnvRT.texture.image.width || 256);
    air.airUniforms.tSkyEnv.value = result.skyEnv; air.airUniforms.skyLod.value = result.skyEnvLod; air.paint();
    if (result.onTime) result.onTime();
  }
  const result = { sky, air, sun, setTime, update, state, LOOK, haze: hazeUniforms, scene, skyEnv: null, skyEnvLod: 8, onTime: null, flow };
  if (flow) flow.takes(result);
  setTime(state.time);

  // each frame: keep the sky round the camera
  function update(camera) { sky.position.copy(camera.position); }

  return result;
}
