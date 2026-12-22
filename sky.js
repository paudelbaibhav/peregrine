// The real sky (Dec 22, the far-scenery round), in place of the Preetham sky: Hillaire, "A Scalable and Production
// Ready Sky and Atmosphere Rendering Technique" (EGSR 2020), the method behind Unreal's sky and Fortnite's. The air is
// described by what is in it (clean air, ozone, a little dust), and three small tables follow from that:
//   transmittance   what is left of sunlight after its way through the air to a height, for a sun angle
//   multi-scatter   light that bounces in the air more than twice (Hillaire's closed form)
//   sky view        the sky's colour in every direction from here
// The haze on hills and mountains is worked out from the same air (hazeS below), so land and sky meet with no seam.
// Our own code, from the paper. The tables are made when the time of day changes, not every frame: the sky then costs
// one table read a pixel, less than the old one.
import * as THREE from 'three';

// what the air is made of, per metre at the height it is densest
export const AIR = {
  ground: 6360e3, top: 6460e3,                             // m: the Earth's radius, and where the air ends
  eye: 1420,                                               // m above the sea the sky is seen from (the valley floor is 1300)
  rayleigh: [5.802e-6, 13.558e-6, 33.1e-6], rayleighH: 8000,
  ozone: [0.65e-6, 1.881e-6, 0.085e-6], ozoneAt: 25000, ozoneHalf: 15000,
  // dust, at the valley floor (it thins by e every mieH m higher up). A clean November day after the monsoon: with the
  // clean air's own 1.2e-5 this is about 210 km of visibility; the old haze gave 39 km and read as pollution
  mie: 6.0e-6, mieAbs: 0.7e-6, mieH: 1500, mieFrom: 1300, mieG: 0.8,
  sat: 1.3,                                                // colour kept through the film-like grade, which greys a true sky (1: as measured)
  bounce: 0.2,                                             // the land's own brightness, seen by the air above it
};

const f = (x) => { const s = Number(x).toExponential(8); return s.includes('.') || s.includes('e') ? s : s + '.0'; };
const v3 = (a) => `vec3( ${a.map(f).join(', ')} )`;
const AIR_GLSL = () => /* glsl */`
const float PI_ = 3.14159265358979;
const float RG = ${f(AIR.ground)}, RT = ${f(AIR.top)};
const vec3 BR = ${v3(AIR.rayleigh)}, BO = ${v3(AIR.ozone)};
const float BM = ${f(AIR.mie)}, BMA = ${f(AIR.mieAbs)};
void airAt( float h, out vec3 scatR, out float scatM, out vec3 ext ) {
  float dr = exp( - h / ${f(AIR.rayleighH)} ), dm = exp( - ( h - ${f(AIR.mieFrom)} ) / ${f(AIR.mieH)} );
  float dz = max( 0.0, 1.0 - abs( h - ${f(AIR.ozoneAt)} ) / ${f(AIR.ozoneHalf)} );
  scatR = BR * dr; scatM = BM * dm;
  ext = scatR + ( BM + BMA ) * dm + BO * dz;
}
// distance along a ray from radius r, going up by mu = cos of the zenith angle, to a sphere (nearest hit ahead, -1: none)
float toSphere( float r, float mu, float R ) {
  float c = ( r - R ) * ( r + R ), disc = r * r * mu * mu - c;
  if ( disc < 0.0 ) return - 1.0;
  float s = sqrt( disc ), a = - r * mu - s, b = - r * mu + s;
  return a > 0.0 ? a : b > 0.0 ? b : - 1.0;
}
float phaseR( float c ) { return 3.0 / ( 16.0 * PI_ ) * ( 1.0 + c * c ); }
float phaseM( float c ) { const float g = ${f(AIR.mieG)}; float k = 3.0 / ( 8.0 * PI_ ) * ( 1.0 - g * g ) / ( 2.0 + g * g ); return k * ( 1.0 + c * c ) / pow( max( 1.0 + g * g - 2.0 * g * c, 1e-4 ), 1.5 ); }
vec2 transUV( float h, float mu ) { return vec2( 0.5 + 0.5 * sign( mu ) * sqrt( abs( mu ) ), sqrt( clamp( h / ( RT - RG ), 0.0, 1.0 ) ) ); }
`;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const TRANS = () => AIR_GLSL() + /* glsl */`
varying vec2 vUv;
void main() {
  float h = vUv.y * vUv.y * ( RT - RG ), x = vUv.x * 2.0 - 1.0, mu = sign( x ) * x * x, r = RG + max( h, 1.0 );
  vec3 od = vec3( 0.0 );
  float tg = mu < 0.0 ? toSphere( r, mu, RG ) : - 1.0;
  float len = toSphere( r, mu, RT );
  for ( int i = 0; i < 80; i ++ ) {
    float a = float( i ) / 80.0, b = float( i + 1 ) / 80.0; a *= a; b *= b;          // short steps low down, where the air is
    float t = 0.5 * ( a + b ) * len, dt = ( b - a ) * len, rr = sqrt( r * r + t * t + 2.0 * r * mu * t );
    vec3 sr, e; float sm; airAt( max( 0.0, rr - RG ), sr, sm, e ); od += e * dt;
  }
  gl_FragColor = vec4( tg > 0.0 ? vec3( 0.0 ) : exp( - od ), 1.0 );
}`;

const MULTI = () => AIR_GLSL() + /* glsl */`
uniform sampler2D tTrans; varying vec2 vUv;
void main() {
  float h = vUv.y * 60000.0, mu = vUv.x * 2.0 - 1.0, r = RG + max( h, 10.0 );
  vec3 sun = vec3( sqrt( max( 0.0, 1.0 - mu * mu ) ), mu, 0.0 ), L2 = vec3( 0.0 ), fms = vec3( 0.0 );
  for ( int a = 0; a < 8; a ++ ) for ( int b = 0; b < 8; b ++ ) {
    float c = 1.0 - 2.0 * ( float( a ) + 0.5 ) / 8.0, ph = 2.0 * PI_ * ( float( b ) + 0.5 ) / 8.0, s = sqrt( 1.0 - c * c );
    vec3 d = vec3( s * cos( ph ), c, s * sin( ph ) );
    float tg = toSphere( r, c, RG ), len = tg > 0.0 && c < 0.0 ? tg : toSphere( r, c, RT );
    vec3 T = vec3( 1.0 );
    for ( int i = 0; i < 24; i ++ ) {
      float t = ( float( i ) + 0.5 ) / 24.0 * len, dt = len / 24.0;
      vec3 p = vec3( 0.0, r, 0.0 ) + d * t; float rr = length( p ), hh = max( 0.0, rr - RG ), ms = dot( p / rr, sun );
      vec3 sr, e; float sm; airAt( hh, sr, sm, e );
      vec3 sc = sr + sm, Ts = exp( - e * dt ), I = ( 1.0 - Ts ) / e;
      vec3 Ls = sc * texture2D( tTrans, transUV( hh, ms ) ).rgb / ( 4.0 * PI_ );
      L2 += T * Ls * I; fms += T * sc * I; T *= Ts;
    }
    if ( tg > 0.0 && c < 0.0 ) { vec3 p = vec3( 0.0, r, 0.0 ) + d * tg; float ms = dot( normalize( p ), sun ); L2 += T * texture2D( tTrans, transUV( 0.0, ms ) ).rgb * max( ms, 0.0 ) * ${f(AIR.bounce)} / PI_; }
  }
  gl_FragColor = vec4( L2 / 64.0 / ( 1.0 - fms / 64.0 ), 1.0 );
}`;

// light scattered to the eye along a ray up to a distance (len < 0: to the edge of the air), and what gets through
const MARCH = /* glsl */`
uniform sampler2D tTrans, tMulti; uniform vec3 sunDir;
vec3 march( float h0, vec3 d, float len, int n, out vec3 T ) {
  float r = RG + h0; float tg = d.y < 0.0 ? toSphere( r, d.y, RG ) : - 1.0, full = tg > 0.0 ? tg : toSphere( r, d.y, RT );
  if ( len < 0.0 || len > full ) len = full;
  float c = dot( d, sunDir ), pr = phaseR( c ), pm = phaseM( c );
  vec3 L = vec3( 0.0 ); T = vec3( 1.0 );
  for ( int i = 0; i < 128; i ++ ) {
    if ( i >= n ) break;
    float a = float( i ) / float( n ), b = float( i + 1 ) / float( n ); a *= a; b *= b;
    float t = 0.5 * ( a + b ) * len, dt = ( b - a ) * len;
    vec3 p = vec3( 0.0, r, 0.0 ) + d * t; float rr = length( p ), hh = max( 0.0, rr - RG ), ms = dot( p / rr, sunDir );
    vec3 sr, e; float sm; airAt( hh, sr, sm, e );
    vec3 S = ( sr * pr + sm * pm ) * texture2D( tTrans, transUV( hh, ms ) ).rgb + ( sr + sm ) * texture2D( tMulti, vec2( ms * 0.5 + 0.5, clamp( hh / 60000.0, 0.0, 1.0 ) ) ).rgb;
    vec3 Ts = exp( - e * dt );
    L += T * S * ( 1.0 - Ts ) / e; T *= Ts;
  }
  return L;
}`;

// the sky view table: across = the angle from the sun's bearing, up = height above the horizon, finest at the horizon
const VIEW_UV = /* glsl */`
vec2 skyUV( vec3 d, vec2 sunH ) {
  float el = asin( clamp( d.y, - 1.0, 1.0 ) ), v = 0.5 + 0.5 * sign( el ) * sqrt( abs( el ) / 1.5707963 );
  float l = length( d.xz ), c = l > 1e-5 ? dot( d.xz / l, sunH ) : 1.0;
  return vec2( acos( clamp( c, - 1.0, 1.0 ) ) / 3.14159265, v );
}`;
const VIEW = () => AIR_GLSL() + MARCH + /* glsl */`
varying vec2 vUv; uniform float isTrans;
void main() {
  float x = vUv.y * 2.0 - 1.0, el = sign( x ) * x * x * 1.5707963, ph = vUv.x * PI_;
  // below the horizon the table holds the horizon's own light (the land covers it; the haze reads it)
  vec2 sh = normalize( sunDir.xz ); vec2 h = cos( ph ) * sh + sin( ph ) * vec2( - sh.y, sh.x );
  float e = max( el, 0.0005 );
  vec3 d = vec3( h.x * cos( e ), sin( e ), h.y * cos( e ) ), T;
  vec3 L = march( ${f(AIR.eye)}, d, - 1.0, 96, T );
  L = max( mix( vec3( dot( L, vec3( 0.2126, 0.7152, 0.0722 ) ) ), L, ${f(AIR.sat)} ), 0.0 );
  gl_FragColor = vec4( isTrans > 0.5 ? T : L, 1.0 );
}`;

const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 w = modelMatrix * vec4( position, 1.0 ); vDir = w.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w;     // behind everything, whatever its distance
}`;
// (clouds.js puts the clouds in at the two CLOUDS_ places)
const DOME_FRAG = /* glsl */`
#include <common>
uniform sampler2D tView, tTrans; uniform vec3 sunDir; uniform float skyGain, sunOn, sunE, skyFill, wlSkyScale;
varying vec3 vDir;
${VIEW_UV}
//CLOUDS_PARS
void main() {
  vec3 d = normalize( vDir );
  vec3 col = texture2D( tView, skyUV( d, normalize( sunDir.xz ) ) ).rgb * skyGain;
  float c = dot( d, sunDir );
  bool capture = wlSkyScale < 0.999;                 // drawn into the car's or the river's reflection (reflect.js)
  if ( capture ) col *= skyFill * wlSkyScale;        // as bright as the sky light that lights everything else
  if ( capture || sunOn < 0.5 ) col = mix( vec3( dot( col, vec3( 0.2126, 0.7152, 0.0722 ) ) ), col, ${f(1 / AIR.sat)} );   // the light keeps the measured colour
  if ( sunOn > 0.5 && c > 0.999 ) {
    vec2 tuv = vec2( 0.5 + 0.5 * sqrt( max( sunDir.y, 0.0 ) ), sqrt( ${f(AIR.eye / (AIR.top - AIR.ground))} ) );
    vec3 sunL = texture2D( tTrans, tuv ).rgb * sunE; float a = acos( min( c, 1.0 ) ) / 0.004625;
    // in a reflection the disc is drawn 2 degrees wide and softer, or it would fall between the little picture's pixels
    if ( capture ) col += sunL * ${f(0.5 / 9.57e-4)} * ( 1.0 - smoothstep( 3.2, 4.3, a ) );
    else {                                           // the sun's disc: 0.53 degrees across, darker towards its edge
      vec3 disc = sunL / 6.72e-5 * ( 0.4 + 0.6 * sqrt( max( 0.0, 1.0 - a * a ) ) );
      col += min( disc, vec3( 2.5e3 ) ) * ( 1.0 - smoothstep( 0.97, 1.03, a ) );
    }
  }
  //CLOUDS_MAIN
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- the haze (light.js puts it in every material) ----------
// Between the eye and a hill: what gets through is exp(-air on the way), dust and clean air each thinning with height at
// their own rate; what the air adds is the light it would send from that direction if it went on for ever (kept in a
// small picture made from the sky table: sky / (1 - what gets through the whole sky)), times the share scattered on the way. At a
// great distance that is exactly the sky, so the farthest hill meets the sky with no seam.
export const HAZE_GLSL = () => /* glsl */`
${AIR_TEX}
  uniform float hazeDust;
  uniform vec3 hazeSunDir;
  uniform vec3 hazeSunColor;
  float hazePath( float y0, float dy, float dist, float H ) {       // metres of ground-level air along the ray
    float k = dy / H, x = dist * k;
    return exp( - y0 / H ) * ( abs( x ) > 1e-3 ? ( 1.0 - exp( - x ) ) / k : dist * ( 1.0 - 0.5 * x ) );
  }
  vec3 hazeThrough( vec3 rd, float dist ) {
    float y0 = cameraPosition.y;
    return exp( - ${v3(AIR.rayleigh.map((b) => b * Math.exp(-AIR.mieFrom / AIR.rayleighH)))} * hazePath( y0, rd.y, dist, ${f(AIR.rayleighH)} )
      - ${f(AIR.mie + AIR.mieAbs)} * hazeDust * hazePath( y0, rd.y, dist, ${f(AIR.mieH)} ) );
  }
  vec3 hazeLight( vec3 rd ) {
    float l = length( rd.xz ); vec2 s = hazeSunDir.xz + vec2( 1e-5 );
    vec2 uv = vec2( acos( clamp( dot( rd.xz, s ) / max( l * length( s ), 1e-6 ), - 1.0, 1.0 ) ) / 3.14159265, sqrt( asin( clamp( rd.y, 0.0, 1.0 ) ) / 1.5707963 ) );
    return textureLod( airTex, ( uv * 511.0 + 0.5 ) / vec2( 512.0, 576.0 ), 0.0 ).rgb;
  }
  vec3 applyHazeAt( vec3 col, vec3 P ) {
    vec3 ray = P - cameraPosition; float dist = length( ray ); vec3 rd = ray / max( dist, 1e-3 );
    vec3 T = hazeThrough( rd, dist );
    return col * T + hazeLight( rd ) * ( 1.0 - T );
  }`;
// One picture holds everything the materials read about the air, because a graphics card on Windows allows a material only
// 16 pictures (the baked ground and the edge kit are near that): 512 x 576,
//   colour, lower 512 rows: the haze's light; across = bearing from the sun, 0 to 180 degrees, up = height above the horizon
//   colour, top 64 rows, left: the blurred sky in every direction, folded into a square (worldlight.js wlSky)
//   alpha, lower 512 rows: how much sun the clouds let through (clouds.js cloudShade)
export const AIR_TEX = `#ifndef AIR_TEX
#define AIR_TEX
  uniform sampler2D airTex;
#endif`;
export const AIR_SKY_GLSL = /* glsl */`
vec3 wlSky( vec3 n ) {
  n /= abs( n.x ) + abs( n.y ) + abs( n.z ); vec2 p = n.xz;
  if ( n.y < 0.0 ) p = ( 1.0 - abs( p.yx ) ) * vec2( p.x >= 0.0 ? 1.0 : - 1.0, p.y >= 0.0 ? 1.0 : - 1.0 );
  return textureLod( airTex, ( ( p * 0.5 + 0.5 ) * 62.0 + 1.0 + vec2( 0.0, 512.0 ) ) / vec2( 512.0, 576.0 ), 0.0 ).rgb;
}`;
const AIR_PAINT = () => /* glsl */`
uniform sampler2D tView, tViewT, csA, csB; uniform samplerCube tSkyEnv; uniform float skyLod, csFade, csOn, csSpan; uniform vec2 csGoneA, csGoneB;
uniform vec3 sunDir; uniform float skyGain; varying vec2 vUv;
${VIEW_UV}
void main() {
  vec2 px = vUv * vec2( 512.0, 576.0 ); vec3 col = vec3( 0.0 ); float shade = 1.0;
  if ( px.y < 512.0 ) {
    vec2 q = clamp( ( px - 0.5 ) / 511.0, 0.0, 1.0 ), s = normalize( sunDir.xz + vec2( 1e-5 ) );
    float el = max( q.y * q.y * 1.5707963, 0.0 ), a = q.x * 3.14159265; vec2 h = cos( a ) * s + sin( a ) * vec2( - s.y, s.x );
    vec2 uv = skyUV( vec3( h.x * cos( el ), sin( el ), h.y * cos( el ) ), s );
    col = textureLod( tView, uv, 0.0 ).rgb * skyGain / max( 1.0 - textureLod( tViewT, uv, 0.0 ).rgb, 0.02 );
    if ( csOn > 0.5 ) { vec2 c = px / 512.0; shade = mix( textureLod( csA, c - csGoneA / csSpan, 0.0 ).r, textureLod( csB, c - csGoneB / csSpan, 0.0 ).r, csFade ); }
  } else if ( px.x < 64.0 ) {
    vec2 p = ( px - vec2( 0.0, 512.0 ) - 1.0 ) / 62.0 * 2.0 - 1.0; vec3 n = vec3( p.x, 1.0 - abs( p.x ) - abs( p.y ), p.y );
    if ( n.y < 0.0 ) n.xz = ( 1.0 - abs( n.zx ) ) * vec2( n.x >= 0.0 ? 1.0 : - 1.0, n.z >= 0.0 ? 1.0 : - 1.0 );
    col = textureLod( tSkyEnv, normalize( n ), skyLod ).rgb;
  }
  gl_FragColor = vec4( col, shade );
}`;

export function createSky(renderer) {
  const rt = (w, h, type = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const trans = rt(256, 128), multi = rt(32, 32), view = rt(256, 256), viewT = rt(256, 256);
  const sunDir = { value: new THREE.Vector3(0, 1, 0) }, gain = { value: 1 }, sunE = { value: 1 }, fill = { value: 1 }, lightGain = { value: 1 };
  const T = { value: trans.texture }, M = { value: multi.texture };
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const mTrans = mat(TRANS(), {}), mMulti = mat(MULTI(), { tTrans: T }), mView = mat(VIEW(), { tTrans: T, tMulti: M, sunDir, isTrans: { value: 0 } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad);
  const draw = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };

  const domeMat = (sun, g) => new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    uniforms: { tView: { value: view.texture }, tTrans: T, sunDir, skyGain: g, sunE, sunOn: { value: sun ? 1 : 0 }, skyFill: fill, wlSkyScale: { value: 1 } } });
  const geo = new THREE.SphereGeometry(1, 48, 24);
  // the dome of the game's sky (drawn after the solid world, so hidden sky costs nothing), and a plain one (no sun, no
  // clouds) that the sky light is made from
  const dome = new THREE.Mesh(geo, domeMat(true, gain)); dome.scale.setScalar(1000); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky';
  const plain = new THREE.Mesh(geo, domeMat(false, lightGain)); plain.scale.setScalar(1000); plain.frustumCulled = false;
  // the air's picture (AIR_TEX above): painted when the time of day changes, and once a frame while clouds drift
  const airRT = rt(512, 576), mAir = mat(AIR_PAINT(), { tView: { value: view.texture }, tViewT: { value: viewT.texture }, sunDir, skyGain: gain, tSkyEnv: { value: null }, skyLod: { value: 0 },
    csA: { value: null }, csB: { value: null }, csFade: { value: 0 }, csOn: { value: 0 }, csSpan: { value: 1 }, csGoneA: { value: new THREE.Vector2() }, csGoneB: { value: new THREE.Vector2() } });
  mAir.onBeforeCompile = () => {};
  function paint() { const prev = renderer.getRenderTarget(); draw(mAir, airRT); renderer.setRenderTarget(prev); }

  let first = true;
  // dir: towards the sun; E: the sun's strength above the air; k: the sky's own gain; kl: the gain of the light it gives
  function update(dir, E, k, kl) {
    sunDir.value.set(...dir).normalize(); gain.value = E * k; lightGain.value = E * kl; fill.value = kl / k; sunE.value = E;
    const prev = renderer.getRenderTarget();
    if (first) { draw(mTrans, trans); draw(mMulti, multi); first = false; }
    mView.uniforms.isTrans.value = 0; draw(mView, view); mView.uniforms.isTrans.value = 1; draw(mView, viewT);
    renderer.setRenderTarget(prev);
  }
  return { dome, plain, update, airTexture: airRT.texture, airUniforms: mAir.uniforms, paint, tables: { trans, multi, view, viewT }, sunDir, gain };
}

// ---------- the sun's colour on the ground, after its way through the same air (worked out here on the CPU) ----------
export function sunThrough(dir, h = AIR.eye) {
  const r = AIR.ground + h, mu = dir[1], len = -r * mu + Math.sqrt(r * r * mu * mu + (AIR.top - r) * (AIR.top + r)), od = [0, 0, 0], N = 400;
  if (mu < 0 && r * Math.sqrt(1 - mu * mu) < AIR.ground) return [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const a = (i / N) ** 2, b = ((i + 1) / N) ** 2, t = 0.5 * (a + b) * len, dt = (b - a) * len, hh = Math.sqrt(r * r + t * t + 2 * r * mu * t) - AIR.ground;
    const dr = Math.exp(-hh / AIR.rayleighH), dm = Math.exp(-(hh - AIR.mieFrom) / AIR.mieH), dz = Math.max(0, 1 - Math.abs(hh - AIR.ozoneAt) / AIR.ozoneHalf);
    for (let k = 0; k < 3; k++) od[k] += (AIR.rayleigh[k] * dr + (AIR.mie + AIR.mieAbs) * dm + AIR.ozone[k] * dz) * dt;
  }
  return od.map((x) => Math.exp(-x));
}
