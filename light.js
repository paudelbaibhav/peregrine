// Layer 2, base light: a real sun for a real place and time, a physical sky, and haze that takes its colour
// from that sky. Everything later (surfaces, trees, props) is judged under this light, so it comes first.
//
//   sun   -> sun.js gives its height and compass bearing for Bhaktapur at the chosen time.
//            Its colour comes from the same air the sky uses, so a low sun is warmer, by itself.
//   sky   -> three.js Sky (the Preetham daylight model, the usual analytic sky in games) with a few clouds.
//   light -> the sun casts shadows in two cascades (sharp near the car, coarser further on);
//            the sky lights everything else through an environment map made from that same sky.
//   haze  -> aerial perspective: the further away and the lower down, the more air sits between you and a
//            hill, so it fades towards the colour of the sky behind it (blue away from the sun, warm towards it).
//            Thick in the valley, thinning with height, so the Himalayas' tops stand clear above it.
//   grade -> AgX tone mapping (Open Blend Eye's rule: a film-style view transform, never Standard).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { PLACE, TIME, sunDirection } from './sun.js';

// Every number of the look in one place (the "plan file" of this layer).
export const LOOK = {
  exposure: 0.5,           // AgX exposure (sunlit grey road lands mid-grey)
  sunLux: 18,              // sun strength above the air (three.js light units); the air takes its share
  skyLight: 0.6,           // how strongly the sky lights the world: sun about 4x the sky on open flat ground, as on a clear day
                           // (0.4 until Dec 20: measured on the flat road, that gave 6:1, so shade on dark steep ground went black-blue)
  sky: { turbidity: 3.2, rayleigh: 1.6, mieCoefficient: 0.006, mieDirectionalG: 0.82 },
  clouds: { coverage: 0.22, density: 0.5, elevation: 0.55, scale: 0.00022 },
  haze: {
    density: 1.0e-4,       // how thick the haze is at the valley floor (per metre): about 30 km visibility
    falloff: 1 / 650,      // it thins by e (x0.37) every 650 m higher up
    tint: [0.92, 1.0, 1.12], // blue light is scattered out a little faster than red
    sunGlow: 0.35,         // extra forward glow of the haze when you look towards the sun
  },
  shadow: { range: 380, mapSize: 2048, radius: 1.5, bias: -0.0004, normalBias: 0.12 },
  groundAlbedo: 0.18,      // what the world below the horizon looks like to the sky light (dull ground)
  skyShare: 0.25,          // sky light on open flat ground, as a share of the sun's (the 4:1 above)
};

// ---------- haze in every material: one shader change for all of them ----------
// The haze is applied before tone mapping, in linear light, like real air. It replaces three.js' flat fog.
export const hazeUniforms = {
  hazeSky: { value: null },
  hazeDensity: { value: LOOK.haze.density },
  hazeFalloff: { value: LOOK.haze.falloff },
  hazeTint: { value: new THREE.Vector3(...LOOK.haze.tint) },
  hazeSunDir: { value: new THREE.Vector3(0, 1, 0) },
  hazeSunColor: { value: new THREE.Color() },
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
  uniform samplerCube hazeSky;
  uniform float hazeDensity;
  uniform float hazeFalloff;
  uniform vec3 hazeTint;
  uniform vec3 hazeSunDir;
  uniform vec3 hazeSunColor;
  vec3 applyHaze( vec3 col ) {
    vec3 ray = vHazeWorld - cameraPosition;
    float dist = length( ray );
    vec3 rd = ray / max( dist, 1e-3 );
    // air between the eye and the point: density falls off with height, integrated along the ray
    float k = hazeFalloff * rd.y;
    float path = abs( k ) > 1e-5 ? ( 1.0 - exp( - dist * k ) ) / k : dist;
    float depth = hazeDensity * exp( - hazeFalloff * cameraPosition.y ) * path;
    vec3 seen = exp( - depth * hazeTint );                 // how much of the object still gets through
    // the light the air adds: the sky's own colour just above the horizon in that direction (blurred)
    vec3 airlight = textureLod( hazeSky, normalize( vec3( rd.x, max( rd.y, 0.02 ) + 0.03, rd.z ) ), 3.0 ).rgb;
    // plus haze glowing round the sun (forward scattering, Henyey-Greenstein g = 0.7)
    float mu = dot( rd, hazeSunDir );
    airlight += hazeSunColor * 0.0398 * 0.51 / pow( 1.49 - 1.4 * mu, 1.5 );
    return col * seen + airlight * ( 1.0 - seen );
  }
#endif`;
THREE.ShaderChunk.fog_fragment = '';
THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = applyHaze( gl_FragColor.rgb );
#endif
` + THREE.ShaderChunk.tonemapping_fragment;
// every material gets the haze uniforms (shared objects, so changing the time of day updates them all)
THREE.Material.prototype.onBeforeCompile = function (shader) { Object.assign(shader.uniforms, hazeUniforms); };

// ---------- the colour and strength of sunlight after its trip through the air ----------
// Same constants as the Sky shader (Preetham), so the sun on the ground matches the sun in the sky.
function sunThroughAir(dir) {
  // (real air, rayleigh 1: the sky's look setting would make a 20-degree sun far too orange)
  const { turbidity, mieCoefficient } = LOOK.sky, rayleigh = 1;
  const totalRayleigh = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
  const mieConst = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
  const c = 0.2 * turbidity * 10e-18;
  const zen = Math.acos(Math.max(0, dir[1]));
  const inv = 1 / (Math.cos(zen) + 0.15 * Math.pow(93.885 - zen * 180 / Math.PI, -1.253)); // air mass
  const t = [0, 1, 2].map((i) => Math.exp(-(totalRayleigh[i] * rayleigh * 8.4e3 + 0.434 * c * mieConst[i] * mieCoefficient * 1.25e3) * inv));
  // the sun fades out as it touches the horizon (from 6 degrees up to 1 degree below)
  const el = Math.asin(Math.max(-1, Math.min(1, dir[1]))) * 180 / Math.PI;
  const x = Math.max(0, Math.min(1, (el + 1) / 7)), fade = x * x * (3 - 2 * x);
  return t.map((v) => v * fade);
}

// the sky dome can be dimmed to the sky light's strength (worldlight.js: in the car's and the river's reflections)
function skyScaled(s) {
  s.material.defines = { ...(s.material.defines || {}), WL_SKY: '' };
  s.material.fragmentShader = 'uniform float wlSkyScale;\n' + s.material.fragmentShader;
}

export function createLight(renderer, scene, { place = PLACE, time = TIME } = {}) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;   // plain depths: worldlight.js reads them for contact-hardening soft shadows

  // the sky dome, always centred on the camera
  const sky = new Sky();
  sky.scale.setScalar(60000);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  skyScaled(sky);
  const U = sky.material.uniforms;
  Object.assign(U.turbidity, { value: LOOK.sky.turbidity }); U.rayleigh.value = LOOK.sky.rayleigh;
  U.mieCoefficient.value = LOOK.sky.mieCoefficient; U.mieDirectionalG.value = LOOK.sky.mieDirectionalG;
  U.cloudCoverage.value = LOOK.clouds.coverage; U.cloudDensity.value = LOOK.clouds.density;
  U.cloudElevation.value = LOOK.clouds.elevation; U.cloudScale.value = LOOK.clouds.scale;

  // a copy of the sky with no sun disc and no clouds: the source of the sky light and of the haze colour
  const plainSky = new Sky();
  plainSky.scale.setScalar(1000);
  skyScaled(plainSky);
  const PU = plainSky.material.uniforms;
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) PU[k].value = U[k].value;
  PU.showSunDisc.value = 0; PU.cloudCoverage.value = 0;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -10;
  const envScene = new THREE.Scene();
  envScene.add(plainSky, ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, skyEnvRT = null;

  // the haze colour source: the plain sky in a small cube, blurred by its mipmaps
  const hazeRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const hazeCam = new THREE.CubeCamera(1, 5000, hazeRT);
  const skyOnly = new THREE.Scene(); // (the sky without the ground disc)
  hazeUniforms.hazeSky.value = hazeRT.texture;

  // the sun: a light with cascaded shadows that follow the camera
  const sun = new SunLight(0xffffff, LOOK.sunLux);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOOK.shadow.mapSize, LOOK.shadow.mapSize);
  sun.shadow.camera.far = LOOK.shadow.range;
  sun.shadow.radius = LOOK.shadow.radius;
  sun.shadow.bias = LOOK.shadow.bias;
  sun.shadow.normalBias = LOOK.shadow.normalBias;
  scene.add(sun);

  scene.fog = new THREE.Fog(0xffffff, 1, 2); // switches the haze on in every material (the numbers are unused)

  const state = { time: { ...time }, dir: [0, 1, 0] };
  // (re)apply every number in LOOK: change one in the console (__light.LOOK) and call __light.setTime({}) to see it
  function setTime(t) {
    Object.assign(state.time, t);
    renderer.toneMappingExposure = LOOK.exposure;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) U[k].value = PU[k].value = LOOK.sky[k];
    U.cloudCoverage.value = LOOK.clouds.coverage; U.cloudDensity.value = LOOK.clouds.density;
    hazeUniforms.hazeDensity.value = LOOK.haze.density; hazeUniforms.hazeFalloff.value = LOOK.haze.falloff;
    hazeUniforms.hazeTint.value.set(...LOOK.haze.tint);
    scene.environmentIntensity = LOOK.skyLight;
    const d = sunDirection(place, state.time);
    state.dir = d;
    const v = new THREE.Vector3(...d);
    U.sunPosition.value.copy(v); PU.sunPosition.value.copy(v);
    sun.position.copy(v); sun.updateMatrixWorld();
    const air = sunThroughAir(d);
    const peak = Math.max(...air, 1e-6);
    sun.color.setRGB(air[0] / peak, air[1] / peak, air[2] / peak);
    sun.intensity = LOOK.sunLux * peak;
    hazeUniforms.hazeSunDir.value.copy(v);
    hazeUniforms.hazeSunColor.value.setRGB(...air).multiplyScalar(LOOK.haze.sunGlow * LOOK.sunLux);
    // the ground below the horizon, as the sky light sees it: the sunlit valley floor, which throws light back up
    // into the shade (bounce light). Its brightness is what a dull ground in this sun and sky really sends back:
    // albedo x (sun + sky on flat ground) / pi. The whole sky light is scaled by skyLight, so the ground is set
    // 1/skyLight brighter here to come out right after that scale. (Until Dec 20 it was scaled down with the sky,
    // so too dark: slopes turned away from the sun went near black-blue, e.g. the hill at the valley hairpin.)
    const eFlat = sun.intensity * Math.max(0, d[1]) * (1 + LOOK.skyShare);
    const g = LOOK.groundAlbedo * eFlat / Math.PI / LOOK.skyLight;
    ground.material.color.setRGB(g * sun.color.r, g * sun.color.g, g * sun.color.b);
    // rebuild the sky light and the haze colour (only when the time of day changes, not every frame)
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    scene.environment = envRT.texture;
    scene.environmentIntensity = LOOK.skyLight;
    envScene.remove(plainSky); skyOnly.add(plainSky);
    hazeCam.update(renderer, skyOnly);
    skyOnly.remove(plainSky); envScene.add(plainSky);
    // the sky alone (black below the horizon), prefiltered the same way: worldlight.js lights each point from the
    // part of the sky it can see, and works out what the ground and the houses throw back itself
    if (skyEnvRT) skyEnvRT.dispose();
    const groundColor = ground.material.color.clone();
    ground.material.color.setRGB(0, 0, 0);
    skyEnvRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    ground.material.color.copy(groundColor);
    result.skyEnv = skyEnvRT.texture; result.skyEnvLod = (skyEnvRT.texture.mipmaps || []).length - 1;
    if (!(result.skyEnvLod > 0)) result.skyEnvLod = Math.log2(skyEnvRT.texture.image.width || 256);
    if (result.onTime) result.onTime();
  }
  const result = { sky, sun, setTime, update, state, LOOK, haze: hazeUniforms, scene, skyEnv: null, skyEnvLod: 8, onTime: null };
  setTime(state.time);

  // each frame: keep the sky round the camera and let the clouds drift
  function update(camera, seconds) {
    sky.position.copy(camera.position);
    U.time.value = seconds;
  }

  return result;
}
