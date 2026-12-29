// The clouds (rebuilt Dec 22, the far-scenery round): fair-weather cumulus with real 3D shapes that drift, grow and
// fall apart, thin high cirrus, soft cloud shadows on the land, and clouds in the car's and the river's reflections.
//
// Shapes and light: the method of Horizon Zero Dawn and Nubis (Schneider, SIGGRAPH 2015 and 2017): a weather map says
// where clouds stand and how tall, a 128^3 Perlin-Worley noise gives the billows, a 32^3 one eats the edges; light is
// marched towards the sun through the cloud, with the light that scatters many times inside added as softer octaves
// (Wrenninge 2013; Hillaire, "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite", 2016).
//
// How they are drawn is our own, because of what he saw go wrong (cloud over trees, grain, flicker): the clouds are not
// drawn into the picture at all. They are traced slowly into a map of the whole sky, a small tile a frame, with far more
// steps than a frame could afford, and the sky itself (sky.js) reads that map. So:
//   - a cloud can never come in front of a tree, a house or a hill: it is part of the sky behind them
//   - tree edges against cloud are as clean as against blue sky, and there is no grain and no smearing to hide
//   - the car's and the river's reflections have the same clouds, for nothing
// A new map is finished about once a second. The picture fades from the last finished one to the newest, each moved to
// where its clouds are now (the wind since it was made, and how far the camera has driven, using each cloud's distance).
//   ?clouds=off  none    ?clouds=N  coverage 0-1
import * as THREE from 'three';
import { HAZE_GLSL, AIR_H, CLIMATE, domeMore } from './sky.js';
import { hazeUniforms } from './light.js';
import { S as SCENE } from './scenery.js';
import { made } from './engine/made.js';

export const CLOUDS = {
  base: 1700, top: 3300,     // the layer above BASE (m): bases about 3000 m above the sea (November over the mid-hills)
  coverage: 0.34, room: 0.30, // how much of the sky is cloud (fair weather: 2-3 eighths), and how much more of the weather map it stands on: the billows carve that much away from its edges
  weather: 36000,            // m, the weather map's tile
  slope: 0.75, carve: 1.15,  // how gently a cloud thins out to its edge (share of the weather map's range), and how deep the billows cut into it
  shape: 4300, detail: 340,  // m, the two noises' tiles
  density: 0.04,             // extinction per metre in the middle of a cloud
  wind: [25, 9.5],           // m/s, the drift aloft (scene x east, z south): a westerly. (Dec 22: was 10.5, 4: true, but nobody saw it move)
  churn: 4.5,                // m/s the billows climb through a cloud: this is what makes it change shape
  // the sky changes while you drive (Dec 22): the cloud cover swells and thins by this much round `coverage`, on three slow
  // beats that never line up (s), so no two laps have the same sky. The sun stays where it is: the look is 2:15 PM.
  swell: [[0.085, 143], [0.05, 61], [0.03, 23]],
  far: 60000,                // m, no cloud past this
  north: [1800, 4300],       // m north of us over which clouds thin out to none: the snow range keeps clear sky
  range: [2800, 4300],      // m: past this no cloud anywhere from west to east round by the north, where the range fills the skyline
  size: [4096, 1024],        // the sky map (quality.js)
  tiles: [16, 4],            // tiles a map is traced in, one a frame
  steps: Math.round(110 * SCENE.clouds.steps), sunSteps: SCENE.clouds.steps < 1 ? 4 : 6,
  shadow: 0.72,              // how dark a cloud's shadow is at most (0 none, 1 all the sun gone)
  shadowSize: 512, shadowSpan: 30000,   // the shadow map's cells, and the square of land it covers (m)
  cirrus: 0.55,              // the thin high ice cloud (0 none)
  cirrusPace: 4.5,           // how much faster than the cumulus it goes (it is the cloud the chase camera sees most: the rest is overhead)
};

// ---------- the weather map: made once on the CPU, tiling ----------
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
export function weatherMap(S = 512) {
  // R where cloud stands (even: the share of the map above 1 - c is c, so CLOUDS.coverage means what it says),
  // G how tall it grows, B and A the cirrus' streaks
  const even = (a) => { const o = Array.from(a.keys()).sort((p, q) => a[p] - a[q]), r = new Float32Array(a.length); o.forEach((k, i) => (r[k] = i / (a.length - 1))); return r; };
  const big = tilingNoise(S, 4, 2, 11), mid = tilingNoise(S, 27, 4, 5), cov = new Float32Array(S * S);
  for (let k = 0; k < cov.length; k++) cov[k] = 0.55 * big[k] + 0.75 * mid[k];     // fields of cloud with wide gaps, not an even spread
  const c = even(cov), t = even(tilingNoise(S, 9, 3, 4)), ci = even(tilingNoise(S, 5, 5, 21)), ci2 = even(tilingNoise(S, 3, 2, 8));
  const d = new Uint8Array(S * S * 4);
  for (let k = 0; k < S * S; k++) { d[k * 4] = c[k] * 255; d[k * 4 + 1] = t[k] * 255; d[k * 4 + 2] = ci[k] * 255; d[k * 4 + 3] = ci2[k] * 255; }
  return d;
}

// ---------- the two 3D noises, made on the graphics card at load (integer hashing: the same on every card) ----------
const NOISE_GLSL = /* glsl */`
uvec3 pcg3( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3( ivec3 c, int p, uint s ) { c = ( ( c % p ) + p ) % p; return vec3( pcg3( uvec3( c ) + uvec3( s, s * 7u, s * 13u ) ) ) * ( 1.0 / 4294967295.0 ); }
float worley( vec3 p, int f, uint s ) {              // 1 at a cell's point, falling to 0 between them
  p *= float( f ); ivec3 i = ivec3( floor( p ) ); vec3 u = fract( p ); float m = 1.0;
  for ( int a = - 1; a <= 1; a ++ ) for ( int b = - 1; b <= 1; b ++ ) for ( int c = - 1; c <= 1; c ++ ) {
    ivec3 o = ivec3( a, b, c ); vec3 q = vec3( o ) + h3( i + o, f, s ) - u; m = min( m, dot( q, q ) );
  }
  return 1.0 - sqrt( m );
}
float grad( ivec3 c, vec3 u, int f, uint s ) { return dot( h3( c, f, s ) * 2.0 - 1.0, u ); }
float perlin( vec3 p, int f, uint s ) {
  p *= float( f ); ivec3 i = ivec3( floor( p ) ); vec3 u = fract( p ), w = u * u * u * ( u * ( u * 6.0 - 15.0 ) + 10.0 );
  #define G( a, b, c ) grad( i + ivec3( a, b, c ), u - vec3( a, b, c ), f, s )
  return mix( mix( mix( G( 0, 0, 0 ), G( 1, 0, 0 ), w.x ), mix( G( 0, 1, 0 ), G( 1, 1, 0 ), w.x ), w.y ),
              mix( mix( G( 0, 0, 1 ), G( 1, 0, 1 ), w.x ), mix( G( 0, 1, 1 ), G( 1, 1, 1 ), w.x ), w.y ), w.z );
}
float remap( float v, float a, float b, float c, float d ) { return c + ( v - a ) / ( b - a ) * ( d - c ); }
`;
const SHAPE_FRAG = NOISE_GLSL + /* glsl */`
uniform float slice; varying vec2 vUv;
void main() {
  vec3 p = vec3( vUv, slice );
  float w0 = worley( p, 4, 1u ), w1 = worley( p, 8, 2u ), w2 = worley( p, 16, 3u ), w3 = worley( p, 32, 4u );
  float pe = 0.0, a = 1.0, n = 0.0; int f = 4;
  for ( int o = 0; o < 5; o ++ ) { pe += a * perlin( p, f, uint( 9 + o ) ); n += a; a *= 0.55; f *= 2; }
  pe = clamp( pe / n * 1.6 + 0.5, 0.0, 1.0 );
  float wf = w0 * 0.625 + w1 * 0.25 + w2 * 0.125;
  gl_FragColor = vec4( clamp( remap( pe, 0.0, 1.0, wf, 1.0 ), 0.0, 1.0 ), wf, w1 * 0.625 + w2 * 0.25 + w3 * 0.125, w2 * 0.7 + w3 * 0.3 );
}`;
const DETAIL_FRAG = NOISE_GLSL + /* glsl */`
uniform float slice; varying vec2 vUv;
void main() {
  vec3 p = vec3( vUv, slice );
  float a = worley( p, 3, 21u ), b = worley( p, 6, 22u ), c = worley( p, 12, 23u );
  gl_FragColor = vec4( a * 0.55 + b * 0.3 + c * 0.15, b, c, 1.0 );
}`;

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const fl = (x) => { const s = String(+x); return /[.e]/.test(s) ? s : s + '.0'; };

// the sky map: across = compass bearing, up = height above the horizon, finest where the camera looks
export const MAP_GLSL = /* glsl */`
const float CM_PI = 3.14159265358979;
vec2 cloudUV( vec3 d ) {
  float e = asin( clamp( d.y, 0.0, 1.0 ) ) / ( CM_PI * 0.5 );
  return vec2( atan( d.z, d.x ) / ( 2.0 * CM_PI ) + 0.5, ( - 0.35 + sqrt( 0.1225 + 2.6 * e ) ) / 1.3 );
}
vec3 cloudDir( vec2 uv ) {
  float e = ( 0.35 * uv.y + 0.65 * uv.y * uv.y ) * CM_PI * 0.5, a = ( uv.x - 0.5 ) * 2.0 * CM_PI;
  return vec3( cos( a ) * cos( e ), sin( e ), sin( a ) * cos( e ) );
}
// distance along d from height y0 to height h over a round Earth
float cloudReach( float y0, float dy, float h ) { const float R = 6361300.0; float r = R + y0, H = R + h; return - r * dy + sqrt( max( r * r * dy * dy + ( H - r ) * ( H + r ), 0.0 ) ); }
`;

const FIELD = () => /* glsl */`
uniform highp sampler3D nShape, nDetail; uniform sampler2D nWeather;
uniform float cTime, cCover; uniform vec2 cWind;
float rm( float v, float a, float b ) { return clamp( ( v - a ) / ( b - a ), 0.0, 1.0 ); }
// how much cloud at a point (0 none, 1 full), p in scene metres, y its height over the round Earth
float cloudAt( vec3 p, float y, bool fine ) {
  float h = ( y - ${fl(CLOUDS.base)} ) / ${fl(CLOUDS.top - CLOUDS.base)};
  if ( h <= 0.0 || h >= 1.0 ) return 0.0;
  vec2 q = p.xz - cWind * cTime;                                          // the weather moves with the wind
  vec4 w = textureLod( nWeather, q / ${fl(CLOUDS.weather)}, 0.0 );
  float c = min( 1.0, cCover + ${fl(CLOUDS.room)} * smoothstep( 0.0, 0.1, cCover ) ) * ( 1.0 - smoothstep( ${fl(CLOUDS.north[0])}, ${fl(CLOUDS.north[1])}, - p.z ) );
  float away = length( p.xz );                                            // none low down in front of the rest of the range either
  c *= 1.0 - smoothstep( ${fl(CLOUDS.range[0])}, ${fl(CLOUDS.range[1])}, away ) * smoothstep( - 0.55, - 0.05, - p.z / max( away, 1.0 ) );
  float cov = rm( w.r, 1.0 - c, 1.0 - c + ${fl(CLOUDS.slope)} );          // 0 at a cloud's outer edge, 1 in its heart: a long gentle slope, so the billows can carve deep into it
  if ( cov <= 0.0 ) return 0.0;
  // a cumulus: a flat base, a rounded top, taller where the weather map says so and where the cloud is thick
  float topH = mix( 0.22, 1.0, w.g * w.g ) * ( 0.25 + 0.75 * cov );
  float prof = smoothstep( 0.0, 0.07, h ) * ( 1.0 - smoothstep( topH * 0.30, topH, h ) );
  float D = cov * prof; if ( D <= 0.0 ) return 0.0;
  // the billows: they lean with the wind higher up, climb, and slip a little behind the weather, so a cloud keeps changing
  vec3 s = vec3( q.x + cWind.x * cTime * 0.12 - h * 260.0, y - ${fl(CLOUDS.churn)} * cTime, q.y - h * 110.0 );
  vec4 n = textureLod( nShape, s / ${fl(CLOUDS.shape)}, 0.0 );
  float N = 0.30 * rm( n.r * 0.65 + n.g * 0.35, 0.30, 0.90 ) + 0.16 * n.b;      // heads of 300 m to 1 km
  if ( ! fine ) return clamp( ( D - ( 1.0 - N - 0.42 ) * ${fl(CLOUDS.carve)} ) * 3.0, 0.0, 1.0 );
  float up = clamp( 0.35 + h * 5.0, 0.0, 1.0 );                               // wisps hang under the base, cauliflower stands above
  float m = textureLod( nShape, ( s.yzx + vec3( 0.0, 0.0, - 0.9 * cTime ) ) / ${fl(CLOUDS.shape * 0.27)}, 0.0 ).g;   // cauliflower: 80 to 300 m heads
  vec3 e = textureLod( nDetail, ( s + vec3( n.a * 90.0, - 1.6 * cTime, n.b * 90.0 ) ) / ${fl(CLOUDS.detail)}, 0.0 ).rgb;
  float e2 = textureLod( nDetail, ( s.zxy + vec3( e.g * 30.0, e.b * 30.0, - 2.4 * cTime ) ) / ${fl(CLOUDS.detail * 0.31)}, 0.0 ).r;   // a finer read of the same noise
  N += 0.22 * m + 0.20 * rm( mix( 1.0 - e.r, e.r, up ), 0.2, 0.8 ) + 0.12 * rm( mix( 1.0 - e2, e2, up ), 0.2, 0.8 );
  float d = D - ( 1.0 - N ) * ${fl(CLOUDS.carve)};
  // thin at its ragged rim, thick a hundred metres in
  return d <= 0.0 ? 0.0 : clamp( d * ( 1.4 + 8.0 * d ), 0.0, 1.0 );
}
float overEarth( vec3 p ) { return p.y + dot( p.xz, p.xz ) / 12722600.0; }
`;

const TRACE = () => /* glsl */`
varying vec2 vUv;
uniform vec3 cOrigin, cSunCol, cSkyUp, cGround; uniform vec2 cGrid; uniform float cGain;
${HAZE_GLSL()}
${MAP_GLSL}
${FIELD()}
float hg( float c, float g ) { float g2 = g * g; return ( 1.0 - g2 ) / ( 12.566 * pow( 1.0 + g2 - 2.0 * g * c, 1.5 ) ); }
float toSun( vec3 p ) {                                                   // cloud between a point and the sun (optical depth)
  float od = 0.0, t = 0.0, dt = 26.0;
  for ( int k = 0; k < SUNSTEPS; k ++ ) { t += dt * 0.5; vec3 q = p + hazeSunDir * t; od += cloudAt( q, overEarth( q ), k < 3 ) * dt; t += dt * 0.5; dt *= 1.9; }
  return od * ${fl(CLOUDS.density)};
}
void main() {
  vec3 rd = cloudDir( gl_FragCoord.xy / cGrid );
  float t0 = cloudReach( cOrigin.y, rd.y, ${fl(CLOUDS.base)} ), t1 = cloudReach( cOrigin.y, rd.y, ${fl(CLOUDS.top)} ), mid = mix( t0, t1, 0.3 );
  float cosT = dot( rd, hazeSunDir );
  vec3 L = vec3( 0.0 ); float T = 1.0, sum = 0.0, wsum = 0.0;
  if ( t0 < ${fl(CLOUDS.far)} ) {
    float len = min( t1 - t0, 16000.0 ), dt = len / float( STEPS );
    // a start that differs from pixel to pixel in a fixed even pattern, so steps never show as bands
    float jit = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    float t = t0 + jit * dt; bool inside = false; int empty = 0;
    // three octaves of scattering: each darkens less, spreads wider and adds less than the one before
    vec3 ph = vec3( mix( hg( cosT, - 0.2 ), hg( cosT, 0.75 ), 0.65 ), mix( hg( cosT, - 0.1 ), hg( cosT, 0.375 ), 0.65 ), hg( cosT, 0.15 ) );
    for ( int i = 0; i < STEPS * 3; i ++ ) {
      if ( t > t0 + len || T < 0.015 ) break;
      vec3 p = cOrigin + rd * t; float y = overEarth( vec3( p.x, p.y, p.z ) );
      float st = inside ? clamp( dt * 0.3, 8.0, 80.0 ) : dt;
      float d = cloudAt( p, y, inside );
      if ( d <= 0.0 ) { if ( inside && ++ empty > 9 ) { inside = false; } t += st; continue; }
      if ( ! inside ) { inside = true; empty = 0; t -= dt * 0.75; continue; }      // step back in and go finer
      empty = 0;
      float sig = d * ${fl(CLOUDS.density)}, od = toSun( p ), h = clamp( ( y - ${fl(CLOUDS.base)} ) / ${fl(CLOUDS.top - CLOUDS.base)}, 0.0, 1.0 );
      vec3 oct = vec3( exp( - od ), 0.5 * exp( - od * 0.33 ), 0.17 * exp( - od * 0.10 ) );
      float sunIn = dot( oct, ph );
      // the sky from above and the sunlit land from below, less of each deep inside
      float deep = exp( - d * 1.4 );
      vec3 amb = cSkyUp * ( 0.40 + 0.60 * smoothstep( 0.0, 0.45, h ) ) * mix( 0.55, 1.0, deep ) + cGround * ( 1.0 - h ) * 0.34;
      vec3 S = ( cSunCol * sunIn + amb ) * sig;
      float Ts = exp( - sig * st );
      vec3 add = ( S - S * Ts ) / max( sig, 1e-5 );
      L += T * add; float a = T * ( 1.0 - Ts ); sum += a * t; wsum += a; T *= Ts; t += st;
    }
  }
  float dist = wsum > 1e-4 ? sum / wsum : mid, alpha = 1.0 - T;
  // the air between: the same haze as the land's, and nothing left past the far limit
  vec3 th = hazeThrough( rd, dist ), air = hazeLight( rd );
  L = L * th + air * ( 1.0 - th ) * alpha;
  float edge = 1.0 - smoothstep( ${fl(CLOUDS.far * 0.7)}, ${fl(CLOUDS.far)}, t0 ); L *= edge; alpha *= edge;
  // cirrus, 8 km over the valley: thin ice streaks drawn out along the wind, behind the cumulus
  float tc = cloudReach( cOrigin.y, rd.y, 8000.0 );
  vec2 q = ( cOrigin + rd * tc ).xz - cWind * ${fl(CLOUDS.cirrusPace)} * cTime, wd = normalize( cWind ); q = vec2( dot( q, wd ) * 0.28, dot( q, vec2( - wd.y, wd.x ) ) );
  vec4 c1 = textureLod( nWeather, q / 26000.0, 0.0 ), c2 = textureLod( nWeather, q.yx * vec2( 1.0, 3.1 ) / 9000.0 + 0.37, 0.0 );
  float ci = ${fl(CLOUDS.cirrus)} * smoothstep( 0.52, 1.0, c1.a ) * smoothstep( 0.35, 1.0, c1.b * 0.75 + c2.b * 0.35 );
  ci = ( 1.0 - exp( - ci * 0.32 / max( rd.y, 0.12 ) ) ) * smoothstep( 0.04, 0.2, rd.y );
  vec3 cth = hazeThrough( rd, tc ), cl = ( cSunCol * ( 0.35 * hg( cosT, 0.7 ) + 0.075 ) + cSkyUp * 0.5 ) * cth + air * ( 1.0 - cth );
  L += ( 1.0 - alpha ) * ci * cl; alpha += ( 1.0 - alpha ) * ci;
  gl_FragColor = vec4( min( max( L, 0.0 ), 6.0e4 ), alpha );
}`;

// how far the clouds are in each direction, coarse: only for moving a finished map to where its clouds are now
const DIST = () => /* glsl */`
uniform vec3 cOrigin; varying vec2 vUv;
${MAP_GLSL}
${FIELD()}
void main() {
  vec3 rd = cloudDir( vUv );
  float t0 = cloudReach( cOrigin.y, rd.y, ${fl(CLOUDS.base)} ), t1 = min( cloudReach( cOrigin.y, rd.y, ${fl(CLOUDS.top)} ), t0 + 16000.0 ), dt = ( t1 - t0 ) / 40.0;
  float T = 1.0, sum = mix( t0, t1, 0.3 ) * 0.02, w = 0.02;
  for ( int i = 0; i < 40; i ++ ) { float t = t0 + ( float( i ) + 0.5 ) * dt; vec3 p = cOrigin + rd * t; float a = T * ( 1.0 - exp( - cloudAt( p, overEarth( p ), false ) * ${fl(CLOUDS.density)} * dt ) ); sum += a * t; w += a; T -= a; }
  gl_FragColor = vec4( sum / w, 0.0, 0.0, 1.0 );
}`;

// how much sun reaches the ground plane (height BASE) through the clouds, seen along the sun's own direction
const SHADE = () => /* glsl */`
uniform vec3 hazeSunDir;
${MAP_GLSL}
${FIELD()}
varying vec2 vUv;
void main() {
  vec3 p0 = vec3( ( vUv.x - 0.5 ) * ${fl(CLOUDS.shadowSpan)}, 0.0, ( vUv.y - 0.5 ) * ${fl(CLOUDS.shadowSpan)} );
  float t0 = ${fl(CLOUDS.base)} / max( hazeSunDir.y, 0.08 ), t1 = ${fl(CLOUDS.top)} / max( hazeSunDir.y, 0.08 ), dt = ( t1 - t0 ) / 18.0, od = 0.0;
  for ( int i = 0; i < 18; i ++ ) { vec3 p = p0 + hazeSunDir * ( t0 + ( float( i ) + 0.5 ) * dt ); od += cloudAt( p, p.y, false ) * dt; }
  gl_FragColor = vec4( exp( - od * ${fl(CLOUDS.density * 0.55)} ), 0.0, 0.0, 1.0 );
}`;

// ---------- what other shaders read: the clouds in a direction (sky.js), and the sun left on the land (every material) ----------
export const cloudUniforms = {
  cmA: { value: null }, cmB: { value: null }, cmDA: { value: null }, cmDB: { value: null }, cmFade: { value: 0 }, cmOn: { value: 0 },
  cmFromA: { value: new THREE.Vector3() }, cmFromB: { value: new THREE.Vector3() }, cmGoneA: { value: new THREE.Vector2() }, cmGoneB: { value: new THREE.Vector2() },
};
export const CLOUDS_READ = MAP_GLSL + /* glsl */`
uniform sampler2D cmA, cmB, cmDA, cmDB; uniform float cmFade, cmOn; uniform vec3 cmFromA, cmFromB; uniform vec2 cmGoneA, cmGoneB;
// a finished map, moved to now: gone = how far the wind has carried its clouds, from = where it was made
vec4 cloudFrom( sampler2D map, sampler2D dist, vec3 from, vec2 gone, vec3 d ) {
  float t = cloudReach( cameraPosition.y, d.y, ${fl(CLOUDS.base + 500)} );
  vec3 g = vec3( gone.x, 0.0, gone.y ), q = normalize( cameraPosition + d * t - g - from );
  t = textureLod( dist, cloudUV( q ), 0.0 ).r;                            // how far the cloud there really is
  q = normalize( cameraPosition + d * t - g - from );
  return textureLod( map, cloudUV( q ), 0.0 );
}
vec4 cloudsIn( vec3 d ) {
  if ( cmOn < 0.5 || d.y < 0.004 ) return vec4( 0.0 );
  vec4 c = mix( cloudFrom( cmA, cmDA, cmFromA, cmGoneA, d ), cloudFrom( cmB, cmDB, cmFromB, cmGoneB, d ), cmFade );
  return c * smoothstep( 0.004, 0.03, d.y );
}`;
Object.assign(hazeUniforms, { csOn: { value: 0 } });
{
  // every lit material: the sun, less the cloud that stands in its way (in the shader part all of them already carry the
  // haze in; the shadows are in the alpha of the air's one picture, sky.js AIR_TEX, painted once a frame)
  THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace(/#endif\s*$/, `
  uniform float csOn;
  float cloudShade( vec3 P ) {
    if ( csOn < 0.5 ) return 1.0;
    vec2 q = ( P.xz - hazeSunDir.xz * ( P.y / max( hazeSunDir.y, 0.08 ) ) ) / ${fl(CLOUDS.shadowSpan)} + 0.5, e = abs( q - 0.5 );
    float s = textureLod( airTex, clamp( q, 0.001, 0.999 ) * vec2( 1.0, 512.0 / ${AIR_H}.0 ), 0.0 ).a;
    return mix( s, 1.0, max( smoothstep( 0.44, 0.49, max( e.x, e.y ) ), ${fl(1 - CLOUDS.shadow)} ) );
  }
#endif`);
  const L = THREE.ShaderChunk.lights_fragment_begin, at = 'getSunLightInfo( sunLight, directLight );';
  if (!L.includes(at)) throw new Error('clouds: three.js sun light chunk changed');
  THREE.ShaderChunk.lights_fragment_begin = L.replace(at, at + '\n\t\t#ifdef USE_FOG\n\t\tdirectLight.color *= cloudShade( vHazeWorld );\n\t\t#endif');
}

// how much cloud there is at a time (s), 0-1. A cover chosen in the address (?clouds=N) stays as it is.
export const coverAt = (t, mid = CLOUDS.coverage) => Math.min(1, Math.max(0, mid + CLOUDS.swell.reduce((a, [k, T], i) => a + k * Math.sin(t * 2 * Math.PI / T + i * 2.1 - 0.6), 0)));

export function createClouds({ renderer, light, params }) {
  const q = params && params.get('clouds');
  if (q === 'off') return null;
  const fixed = q && !isNaN(+q); if (fixed) CLOUDS.coverage = Math.min(1, Math.max(0, +q));
  let [W, H] = CLOUDS.size; const [TX, TY] = CLOUDS.tiles, TILES = TX * TY, SS = CLOUDS.shadowSize;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad);
  const mat = (frag, uniforms, defines = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false }); m.onBeforeCompile = () => {}; return m; };
  const draw = (m, target, layer = 0) => { quad.material = m; renderer.setRenderTarget(target, layer); renderer.render(qs, qc); };

  // the noises
  const noise = (n, frag) => {
    const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping;
    const m = mat(frag, { slice: { value: 0 } });
    for (let z = 0; z < n; z++) { m.uniforms.slice.value = (z + 0.5) / n; draw(m, rt, z); }
    m.dispose(); return rt.texture;
  };
  const before = renderer.getRenderTarget();
  const nShape = noise(128, SHAPE_FRAG), nDetail = noise(32, DETAIL_FRAG);
  const wx = new THREE.DataTexture(made('clouds.weather', () => weatherMap()), 512, 512, THREE.RGBAFormat); wx.wrapS = wx.wrapT = THREE.RepeatWrapping;
  wx.magFilter = wx.minFilter = THREE.LinearFilter; wx.needsUpdate = true;

  // three maps in turn: two shown, one being made; the same for the shadows
  const skyRT = (w, h, format) => new THREE.WebGLRenderTarget(w, h, { format, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, wrapS: THREE.RepeatWrapping });
  const shadeRT = () => new THREE.WebGLRenderTarget(SS, SS, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const maps = [0, 1, 2].map(() => ({ sky: skyRT(W, H, THREE.RGBAFormat), dist: skyRT(W >> 3, H >> 3, THREE.RedFormat), shade: shadeRT(), from: new THREE.Vector3(), at: 0 }));
  const field = { nShape: { value: nShape }, nDetail: { value: nDetail }, nWeather: { value: wx }, cTime: { value: 0 }, cCover: { value: CLOUDS.coverage }, cWind: { value: new THREE.Vector2(...CLOUDS.wind) } };
  const air = { airTex: hazeUniforms.airTex, hazeDust: hazeUniforms.hazeDust, hazeSunDir: hazeUniforms.hazeSunDir, hazeSunColor: hazeUniforms.hazeSunColor };
  const uT = { ...field, ...air, cOrigin: { value: new THREE.Vector3() }, cSunCol: { value: new THREE.Color() }, cSkyUp: { value: new THREE.Color() }, cGround: { value: new THREE.Color() }, cGrid: { value: new THREE.Vector2(W, H) } };
  const trace = mat(TRACE(), uT, { STEPS: CLOUDS.steps, SUNSTEPS: CLOUDS.sunSteps }), shade = mat(SHADE(), { ...field, hazeSunDir: air.hazeSunDir }), reach = mat(DIST(), { ...field, cOrigin: uT.cOrigin });

  // light on the clouds: the sun above most of the haze, the sky over them, the sunlit land under them
  function relight() {
    const s = light.sun, k = s.intensity * 1.72;
    if (light.flow && light.flow.A) {      // (a world with weather: the sky over them may be grey, dusk or night)
      const A = light.flow.A, b = light.LOOK.sunLux * A.boost, c = A.cover; uT.cSunCol.value.copy(s.color).lerp(new THREE.Color(1, 1, 1), 0.12).multiplyScalar(k); const g = light.LOOK.sky.gain / 1.6 * b;
      uT.cSkyUp.value.setRGB(...A.sky.map((v, i) => g * (0.46 * v * (1 - c) + 0.13 * A.under[i] * c + 1.5 * A.nightSky[i]))); uT.cGround.value.setRGB(...A.under.map((v) => v * g * 0.17 / Math.PI)); return;
    }
    uT.cSunCol.value.copy(s.color).lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(k);
    uT.cSkyUp.value.setRGB(0.039, 0.065, 0.117).multiplyScalar(s.intensity * light.LOOK.sky.gain / 1.6);
    uT.cGround.value.copy(s.color).multiplyScalar(s.intensity * Math.max(0, light.state.dir[1]) * 0.17 / Math.PI);
  }
  relight();
  if (light.flow) { light.flow.relight = relight; domeMore.skWx.value = wx; }
  const prevTime = light.onTime; light.onTime = () => { if (prevTime) prevTime(); relight(); all(cam, time); };

  let painted = 0;      // (Lite: the air's picture for the haze, 300,000 points, is painted anew every so many frames: it drifts too slowly to tell)
  let a = 0, b = 1, c = 2, tile = 0, time = 0, primed = false; const cam = new THREE.Vector3();
  function begin(m, origin, t) { m.from.copy(origin); m.at = t; tile = 0; }
  function tiles(m, from, n) {      // n tiles of the map being made
    uT.cOrigin.value.copy(m.from); field.cTime.value = m.at; field.cCover.value = fixed ? CLOUDS.coverage : coverAt(m.at);
    const w = W / TX, h = H / TY, prev = renderer.getRenderTarget();
    for (let k = from; k < from + n; k++) {
      const x = (k % TX) * w, y = Math.floor(k / TX) * h;
      m.sky.viewport.set(x, y, w, h); m.sky.scissor.set(x, y, w, h); m.sky.scissorTest = true;
      draw(trace, m.sky);
      if (k === TILES - 1) draw(shade, m.shade);      // (these two are small: each whole, in the last two frames)
      if (k === TILES - 2) draw(reach, m.dist);
    }
    renderer.setRenderTarget(prev);
  }
  // everything at once: at load, and when the time of day changes
  function all(origin, t) {
    cam.copy(origin);
    for (const i of [a, b]) { const m = maps[i]; begin(m, origin, i === a ? t - 1 : t); tiles(m, 0, TILES); }
    begin(maps[c], origin, t); primed = true;
  }
  const U = cloudUniforms, S = hazeUniforms;
  function show(t) {
    const A = maps[a], B = maps[b], [wx_, wz] = CLOUDS.wind, f = tile / TILES;
    U.cmA.value = A.sky.texture; U.cmDA.value = A.dist.texture; U.cmB.value = B.sky.texture; U.cmDB.value = B.dist.texture;
    U.cmFromA.value.copy(A.from); U.cmFromB.value.copy(B.from); U.cmGoneA.value.set(wx_ * (t - A.at), wz * (t - A.at)); U.cmGoneB.value.set(wx_ * (t - B.at), wz * (t - B.at));
    U.cmFade.value = f; U.cmOn.value = 1;
    const P = light.air.airUniforms; P.csA.value = A.shade.texture; P.csB.value = B.shade.texture; P.csGoneA.value.copy(U.cmGoneA.value); P.csGoneB.value.copy(U.cmGoneB.value); P.csFade.value = f; P.csSpan.value = CLOUDS.shadowSpan; P.csOn.value = S.csOn.value = 1;
    if (painted++ % SCENE.clouds.paint === 0) light.air.paint();
  }
  // once a frame, before the picture is drawn
  function update(camera, seconds) {
    time = seconds;
    if (!primed || camera.position.distanceTo(cam) > 400) all(camera.position, seconds);      // the first frame, or a jump
    else if (!frozen && tile === 0) { begin(maps[c], camera.position, seconds); }
    cam.copy(camera.position);
    if (!frozen) {
      tiles(maps[c], tile, 1); tile++;
      if (tile === TILES) { [a, b, c] = [b, c, a]; tile = 0; }                                 // the newest is finished: fade on to it
    }
    show(seconds);
  }
  let frozen = false;
  renderer.setRenderTarget(before);
  // the sky reads the maps (sky.js leaves the two places for it)
  const sky = light.sky.material;
  Object.assign(sky.uniforms, cloudUniforms);
  sky.fragmentShader = sky.fragmentShader.replace('//CLOUDS_PARS', CLOUDS_READ).replace('//CLOUDS_MAIN', '{ vec4 cl = cloudsIn( d ); col = col * ( 1.0 - cl.a ) + cl.rgb; }');
  sky.needsUpdate = true;
  return { update, all, maps, uniforms: uT, still(v = true) { frozen = v; }, relight,
    // another picture quality: the same sky, finer or coarser, traced anew before the next picture
    resize([w, h]) { if (w === W && h === H) return; W = w; H = h; uT.cGrid.value.set(W, H); for (const m of maps) { m.sky.setSize(W, H); m.dist.setSize(W >> 3, H >> 3); } primed = false; } };
}
