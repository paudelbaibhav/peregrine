// Step 11 of the whole-map plan: a cloud sky. The analytic sky (light.js) had flat painted wisps; these are fair-weather
// cumulus in a real layer 1.6-2.8 km over the valley (November over the Nepal mid-hills: a dry, mostly clear sky with
// small cumulus building over the ridges by midday), drawn by marching through that layer from the eye.
// Method: the cheap 2.5D form of the clouds in Horizon Zero Dawn (Schneider, "The real-time volumetric cloudscapes of
// Horizon Zero Dawn", SIGGRAPH 2015): a tiling coverage map says where clouds stand and how tall, a height profile gives
// the cumulus shape (flat base, rounded top), a detail map eats the edges; light comes from the sun through the cloud
// (Beer's law, two samples towards the sun), the "powder" darkening of thin edges facing away from it, a two-lobe
// Henyey-Greenstein phase (bright silver lining towards the sun) and the sky's own light from above. Far clouds fade
// into the same haze colour as the land (light.js hazeSky), so they sit in the same air.
// One dome round the camera, 30 km out, drawn after the solid world (hidden pixels never run), before water and effects.
//   ?clouds=off  none (the old painted wisps come back)   ?clouds=N  coverage 0-1 (default 0.36)
import * as THREE from 'three';

export const CLOUDS = {
  base: 1650, top: 2900,     // the layer above BASE (m): base about 2950 m above the sea, tops to about 4200 m
  coverage: 0.36,            // share of the sky under cloud (fair weather: 2-4 eighths)
  scale: 1 / 9000,           // the coverage map tiles every 9 km
  detail: 1 / 520,
  density: 0.022,            // extinction per metre inside a full cloud (cumulus: visibility in it about 50 m)
  steps: 32, sunSteps: 3,
  wind: [3.0, 1.2],          // m/s drift (light westerly aloft)
  far: 60000,                // nothing past 60 km
  haze: 26000,               // metres over which a far cloud fades into the haze colour
  sun: 1.0, sky: 1.0,        // light from each (1 = physical)
};

// a tiling value-noise fbm, made once on the CPU: R coverage (big shapes), G detail, B a second detail, A cloud height
function tilingNoise(size, period, octaves, seed) {
  const out = new Float32Array(size * size);
  const hash = (i, j, p) => { i = ((i % p) + p) % p; j = ((j % p) + p) % p; let h = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0, a = 0.5, n = 0;
    for (let o = 0; o < octaves; o++) {
      const p = period << o, fx = (x / size) * p, fy = (y / size) * p, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
      const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const A = hash(i, j, p), B = hash(i + 1, j, p), C = hash(i, j + 1, p), D = hash(i + 1, j + 1, p);
      s += a * (A + (B - A) * su + (C - A) * sv + (A - B - C + D) * su * sv); n += a; a *= 0.5;
    }
    out[y * size + x] = s / n;
  }
  return out;
}
function noiseTexture() {
  const S = 256, cov = tilingNoise(S, 4, 5, 1), det = tilingNoise(S, 8, 4, 2), det2 = tilingNoise(S, 16, 3, 3), tall = tilingNoise(S, 3, 3, 4);
  const data = new Uint8Array(S * S * 4);
  // stretch each to the full 0-1 range (fbm bunches round 0.5)
  const span = (a) => { let lo = 1, hi = 0; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return (v) => (v - lo) / (hi - lo); };
  const c = span(cov), d = span(det), e = span(det2), t = span(tall);
  for (let k = 0; k < S * S; k++) { data[k * 4] = c(cov[k]) * 255; data[k * 4 + 1] = d(det[k]) * 255; data[k * 4 + 2] = e(det2[k]) * 255; data[k * 4 + 3] = t(tall[k]) * 255; }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vDir = w.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */`
uniform sampler2D cNoise;
uniform samplerCube hazeSky;
uniform vec3 cSunDir, cSunCol, cSkyUp;
uniform vec2 cWind;
uniform float cBase, cTop, cCover, cScale, cDetail, cDensity, cFar, cHaze, cTime;
varying vec3 vDir;

float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

// density at a point in the layer (0 empty, 1 full cloud)
float density(vec3 p, float lod) {
  vec2 q = p.xz + cWind * cTime;
  vec4 m = textureLod(cNoise, q * cScale, lod);
  // weather over a wider area (a 40 km tile): clouds bunch into fields with clear gaps between, not an even spread
  float region = textureLod(cNoise, q * cScale * 0.23 + vec2(0.37, 0.71), lod + 1.0).a;
  float c = cCover * (0.45 + 1.1 * region);
  // a November morning over the high Himalaya is clear: the cumulus build over the mid-hills, not over the snow range,
  // so the sky to the north (past 10 km) thins out and the peaks stay in view
  c *= 1.0 - 0.85 * smoothstep(10000.0, 24000.0, -p.z);
  float cov = smoothstep(1.0 - c, 1.0 - c + 0.18, m.r);
  if (cov <= 0.0) return 0.0;
  float hf = (p.y - cBase) / (cTop - cBase);
  // each cloud's own top: bigger where it is thicker, and some towers taller (A)
  float topH = cov * (0.3 + 0.7 * m.a * m.a) * (0.7 + 0.5 * region);
  float shape = smoothstep(0.0, 0.14, hf) * (1.0 - smoothstep(topH * 0.4, topH, hf));
  float d = cov * shape;
  if (d <= 0.0) return 0.0;
  // eat the edges with detail (more at the top: billows), sheared with height so towers lean in the wind
  vec4 e = textureLod(cNoise, (q + p.y * vec2(0.6, 0.2)) * cDetail, lod);
  float det = mix(e.g, e.b, hf);
  // and a finer pass on the billows: cauliflower tops, ragged sides
  float fine = textureLod(cNoise, (q - p.y * vec2(0.3, 0.5)) * cDetail * 3.1, lod).b;
  d = clamp((d - (1.0 - d) * (det * 0.9 + fine * 0.45) - det * 0.15) * 2.0, 0.0, 1.0);
  return d;
}

void main() {
  vec3 rd = normalize(vDir), ro = cameraPosition;
  if (rd.y < 0.004) discard;
  float t0 = (cBase - ro.y) / rd.y, t1 = min((cTop - ro.y) / rd.y, cFar * 1.4);
  if (t0 > cFar) discard;
  float dt = (t1 - t0) / float(STEPS);
  // jitter the start (a per-pixel hash, so no stripes): banding becomes fine grain the eye ignores
  vec3 h3 = fract(vec3(gl_FragCoord.xyx) * vec3(0.1031, 0.1030, 0.0973));
  h3 += dot(h3, h3.yzx + 33.33);
  float jit = fract((h3.x + h3.y) * h3.z);
  float cosT = dot(rd, cSunDir);
  float phase = mix(hg(cosT, -0.25), hg(cosT, 0.7), 0.72) * 12.566;       // x4pi: 1 means even in every direction
  float lod = clamp(log2(max(1.0, t0 / 9000.0)), 0.0, 4.0);            // far clouds read smoother map levels
  vec3 sunStep = cSunDir * ((cTop - cBase) * 0.22 / max(cSunDir.y, 0.25));
  float T = 1.0; vec3 L = vec3(0.0); float tSum = 0.0, wSum = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jit) * dt;
    vec3 p = ro + rd * t;
    float d = density(p, lod);
    if (d > 0.002) {
      // towards the sun: how much cloud stands between this point and it
      float od = 0.0;
      for (int k = 1; k <= SUNSTEPS; k++) od += density(p + sunStep * float(k), lod + 1.0);
      od *= length(sunStep) * cDensity;
      float beer = exp(-od), ms = 0.45 * exp(-od * 0.2);             // light scattered many times inside comes through too
      float powder = 1.0 - exp(-d * cDensity * 260.0);
      float hf = clamp((p.y - cBase) / (cTop - cBase), 0.0, 1.0);
      vec3 sun = cSunCol * max(beer, ms) * mix(1.0, powder, 0.6) * phase;
      vec3 sky = cSkyUp * (0.7 + 0.3 * hf) + cSunCol * 0.05 * (1.0 - hf);   // underneath: less sky, some light back from the sunlit land
      float sig = d * cDensity, a = 1.0 - exp(-sig * dt);
      L += T * a * (sun + sky);
      tSum += t * T * a; wSum += T * a;
      T *= 1.0 - a;
      if (T < 0.02) break;
    }
  }
  float alpha = 1.0 - T;
  if (alpha < 0.003) discard;
  // the haze between the eye and the cloud: the same air colour the land fades into
  float tc = wSum > 0.0 ? tSum / wSum : t0;
  float f = exp(-tc / cHaze);
  vec3 air = textureLod(hazeSky, normalize(vec3(rd.x, max(rd.y, 0.02) + 0.03, rd.z)), 3.0).rgb;
  vec3 col = L * f + air * alpha * (1.0 - f);
  float fade = smoothstep(0.004, 0.05, rd.y) * (1.0 - smoothstep(cFar * 0.8, cFar, t0));
  gl_FragColor = vec4(col * fade, alpha * fade);
}`;

export function createClouds({ scene, light, params }) {
  const q = params && params.get('clouds');
  if (q === 'off') return null;
  if (q && !isNaN(+q)) CLOUDS.coverage = Math.min(1, Math.max(0, +q));
  // the painted wisps of the analytic sky go: these replace them
  light.LOOK.clouds.coverage = 0; light.sky.material.uniforms.cloudCoverage.value = 0;
  const U = {
    cNoise: { value: noiseTexture() }, hazeSky: light.haze.hazeSky,
    cSunDir: { value: new THREE.Vector3(0, 1, 0) }, cSunCol: { value: new THREE.Color() }, cSkyUp: { value: new THREE.Color() },
    cWind: { value: new THREE.Vector2(...CLOUDS.wind) },
    cBase: { value: CLOUDS.base }, cTop: { value: CLOUDS.top }, cCover: { value: CLOUDS.coverage },
    cScale: { value: CLOUDS.scale }, cDetail: { value: CLOUDS.detail }, cDensity: { value: CLOUDS.density },
    cFar: { value: CLOUDS.far }, cHaze: { value: CLOUDS.haze }, cTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, defines: { STEPS: CLOUDS.steps, SUNSTEPS: CLOUDS.sunSteps },
    transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  // the dome stands 30 km out, past the rim of hills (farworld.js): land nearer than that hides the clouds behind it
  // by the ordinary depth test, so hidden pixels never run the march; the snow range beyond can stand behind clouds
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30500, 48, 24), mat);
  dome.name = 'clouds'; dome.frustumCulled = false; dome.renderOrder = -10;   // first of the see-through things
  scene.add(dome);
  // light from the sun and the sky (when the time of day changes)
  const skyDir = new THREE.Vector3(0, 1, 0);
  function relight() {
    const s = light.sun;
    U.cSunDir.value.copy(s.position).normalize();
    U.cSunCol.value.copy(s.color).multiplyScalar(s.intensity * CLOUDS.sun / Math.PI);
    // the sky's light from above: a cloud lit only by the sky is about as bright as the sky behind it
    U.cSkyUp.value.setRGB(0.55, 0.65, 0.85).multiplyScalar(s.intensity * 0.09 * CLOUDS.sky);
    void skyDir;
  }
  relight();
  const prev = light.onTime; light.onTime = () => { if (prev) prev(); relight(); };
  return {
    dome, U,
    update(camera, seconds) { dome.position.copy(camera.position); U.cTime.value = seconds; },
  };
}
