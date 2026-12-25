// How Lite paints the ground, the road, the walls, the stones, the houses and the farms (scenery.js paint: 'lite'): the same pictures, colours and rules as the
// full paint in terrain.js, roadmat.js, edgekitmat.js, rockwall.js, housemat.js and fillmesh.js, from a few readings instead of dozens (Dec 23).
//   one reading where the full paint takes two or three to hide the pictures' repeat, from the one side a surface faces most instead of three
//   the slow patches and wobbles come out of one small picture of random numbers (NOISE) instead of four sines each
//   no depth in brick joints, no rooms behind the windows, no second and third layer where one covers nearly all
// Each block below takes the place of the `#include <map_fragment>` part of its material and sets the same names, so the rest of the material is shared.
import * as THREE from 'three';
import { hazeUniforms } from './light.js';
import { PAINT_LITE } from './scenery.js';

// random numbers, 256 x 256, smooth between them. g is r again 37 across and 17 up, so a point in three dimensions needs one reading too
let noise = null;
export function noiseTexture() {
  if (noise) return noise; const n = 256, d = new Uint8Array(n * n * 2), r = new Uint8Array(n * n); let s = 90210;
  for (let i = 0; i < r.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; r[i] = s >>> 24; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x; d[2 * k] = r[k]; d[2 * k + 1] = r[((y + 17) & 255) * n + ((x + 37) & 255)]; }
  noise = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.UnsignedByteType); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.unpackAlignment = 1; noise.needsUpdate = true;
  return noise;
}
if (PAINT_LITE) hazeUniforms.pgRandom = { value: noiseTexture() };        // (light.js hands these to every material)

export const NOISE = `
#ifndef PG_RANDOM
#define PG_RANDOM
uniform sampler2D pgRandom;
float pgNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return textureLod( pgRandom, ( i + f + 0.5 ) / 256.0, 0.0 ).r; }
float pgNoise3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 q = textureLod( pgRandom, ( i.xy + vec2( 37.0, 17.0 ) * i.z + f.xy + 0.5 ) / 256.0, 0.0 ).rg; return mix( q.x, q.y, f.z ); }
float pgHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
vec3 pgLinear( vec3 c ) { return c * ( c * ( c * 0.305306011 + 0.682171111 ) + 0.012522878 ); }
#endif
`;
// the side a surface faces most: the picture's own two directions there, for a point P with normal N (world); s, u: those directions in the world
const SIDE = `
void pgFace( vec3 P, vec3 N, out vec2 uv, out vec3 s, out vec3 u ) {
  vec3 a = abs( N ) * vec3( 1.0, 1.15, 1.0 );
  if ( a.y >= a.x && a.y >= a.z ) { uv = P.xz; s = vec3( 1.0, 0.0, 0.0 ); u = vec3( 0.0, 0.0, 1.0 ); }
  else if ( a.x > a.z ) { uv = P.zy; s = vec3( 0.0, 0.0, 1.0 ); u = vec3( 0.0, 1.0, 0.0 ); }
  else { uv = P.xy; s = vec3( 1.0, 0.0, 0.0 ); u = vec3( 0.0, 1.0, 0.0 ); }
}
// (the picture's sharpness worked out from the point itself, never from uv: uv jumps where one side hands over to the next)
void pgFoot( vec3 px, vec3 py, vec3 s, vec3 u, out vec2 dx, out vec2 dy ) { dx = vec2( dot( px, s ), dot( px, u ) ); dy = vec2( dot( py, s ), dot( py, u ) ); }
`;

// ---------------------------------------------------------------- the land (terrain.js)
// n: how many grounds there are; order: grass soil rock gravel city field furrows crag dry
// 0 on the lap's own land, 1 past it, over 50 m (pgNearRect: the near grid's edges)
export const PAST = 'smoothstep( -10.0, 40.0, max( max( pgNearRect.x - pgW.x, pgW.x - pgNearRect.z ), max( pgNearRect.y - pgW.y, pgW.y - pgNearRect.w ) ) )';
export const groundLite = (n) => ({ common: `
varying vec3 vPgWorld; varying vec3 vPgUp; varying vec4 vPgHill;
uniform sampler2D pgSplatA, pgSplatB; uniform highp sampler2DArray pgAlb, pgNrm;
uniform vec4 pgSplatRect, pgLook, pgNearRect; uniform vec2 pgAlt; uniform float pgTile[ ${n} ];
float pgRough; vec3 pgN;
${NOISE}${SIDE}
vec3 pgOwn( float i ) { return i < 0.5 ? vec3( 1.0 ) : i < 1.5 ? vec3( 1.10, 0.96, 0.78 ) : i < 6.5 ? vec3( 1.0 ) : i < 7.5 ? vec3( 1.78, 1.73, 1.68 ) : i < 8.5 ? vec3( 0.60, 0.61, 0.47 ) : i < 9.5 ? vec3( 1.0 ) : vec3( 1.14, 0.95, 0.80 ); }
void pgPaint( float i, vec2 uv, vec2 dx, vec2 dy, float w, inout vec3 alb, inout vec2 nt, inout float rough, inout float ws ) {
  float T = 1.0 / pgTile[ int( i + 0.5 ) ]; vec4 a = textureGrad( pgAlb, vec3( uv * T, i ), dx * T, dy * T );
  float b = w * ( 0.65 + 0.7 * dot( a.rgb, vec3( 0.3, 0.6, 0.1 ) ) );         // (a picture's light spots are its high ones: grass in the hollows, stones through the soil)
  alb += pgLinear( a.rgb ) * pgOwn( i ) * b; rough += a.a * b; nt += ( textureGrad( pgNrm, vec3( uv * T, i ), dx * T, dy * T ).rg * 2.0 - 1.0 ) * b; ws += b;
}`,
map: `
  vec2 pgW = vec2( vPgWorld.x, - vPgWorld.z ), suv = ( pgW - pgSplatRect.xy ) / pgSplatRect.zw; vec3 pgPx = dFdx( vPgWorld ), pgPy = dFdy( vPgWorld );
  vec4 sa = texture( pgSplatA, suv ), sb = texture( pgSplatB, suv ); vec3 pgUpN = normalize( vPgUp );
  float n1 = pgNoise( pgW * 0.37 + 3.0 ), n2 = pgNoise( pgW * 1.3 - 9.0 ), slow = pgNoise( pgW * 0.055 + 40.0 ), pgHl = vPgHill.a, up = pgUpN.y + 0.10 * ( n1 - 0.5 ) + 0.08 * ( n2 - 0.5 );
  // what lies here: terrain.js' own rules for the hills, the cliffs and the fields
  float crag = max( smoothstep( 0.30, 0.62, vPgHill.r + 0.45 * ( n1 - 0.5 ) ), smoothstep( 0.60, 0.50, up ) ), stones = clamp( vPgHill.b * 1.3 + 0.8 * smoothstep( 0.08, 0.3, vPgHill.r ), 0.0, 1.0 ) * ( 1.0 - crag ) * smoothstep( 0.25, 0.6, n1 + 0.2 * n2 );
  float torn = 0.85 * smoothstep( 0.75, 0.60, up ) * ( 1.0 - crag ) * ( 1.0 - 0.7 * vPgHill.g ), turf = ( 1.0 - crag ) * ( 1.0 - 0.9 * stones ) * ( 1.0 - 0.85 * torn ), dry = smoothstep( 0.35, 0.7, slow * 0.6 + n1 * 0.4 + 0.25 * ( 0.86 - up ) - 0.45 * vPgHill.g );
  float cl = smoothstep( 0.80, 0.62, pgUpN.y ) * ( 1.0 - pgHl ), sl = smoothstep( 0.9, 0.78, pgUpN.y ) * ( 1.0 - cl ) * ( 1.0 - pgHl ), fld = ( 1.0 - sb.a ) * ( 1.0 - sb.r ) * smoothstep( 0.55, 0.8, pgUpN.y ), keep = ( 1.0 - cl ) * ( 1.0 - fld );
  float grass = mix( sa.r, turf * ( 1.0 - 0.8 * dry ), pgHl ) * keep, soil = max( mix( sa.g, torn, pgHl ) * keep, sl * 0.6 * ( 1.0 - sb.r ) ), rock = mix( sa.b, stones, pgHl ) * keep, gravel = sa.a * ( 1.0 - pgHl ) * keep, city = sb.r * keep, straw = turf * dry * pgHl, bare = max( crag * pgHl, cl );
  // the land past the lap: dry leaves under the woods, cropped grass with earth in patches (terrain.js)
  float pgPast = ${PAST}, leaf = 0.0, patch_ = 0.0; if ( pgPast > 0.01 ) { float pgCov = 0.0;
    leaf = pgPast * 0.88 * smoothstep( 0.30, 0.55, pgCov * 0.9 + 0.5 * ( n1 - 0.5 ) + 0.25 * ( n2 - 0.5 ) ); patch_ = pgPast * 0.85 * ( 1.0 - smoothstep( 60.0, 95.0, length( vPgWorld - cameraPosition ) ) ) * smoothstep( 0.44, 0.60, 0.6 * pgNoise( pgW * 0.16 + 13.0 ) + 0.4 * n2 ) * ( 1.0 - leaf );
    float lw = leaf * ( grass + soil + straw ), pw = patch_ * ( grass + 0.8 * soil + straw ); grass *= ( 1.0 - leaf ) * ( 1.0 - patch_ ); soil *= ( 1.0 - leaf ) * ( 1.0 - 0.8 * patch_ ); straw *= ( 1.0 - leaf ) * ( 1.0 - patch_ ); leaf = lw; patch_ = pw; }
  // the two that cover most of it, and no more
  float i0 = 0.0, w0 = grass, i1 = 1.0, w1 = soil; if ( w1 > w0 ) { i0 = 1.0; w0 = soil; i1 = 0.0; w1 = grass; }
  #define PG_NEXT( k, w ) if ( w > w0 ) { i1 = i0; w1 = w0; i0 = k; w0 = w; } else if ( w > w1 ) { i1 = k; w1 = w; }
  PG_NEXT( 2.0, rock ) PG_NEXT( 3.0, gravel ) PG_NEXT( 4.0, city ) PG_NEXT( 5.0, fld ) PG_NEXT( 7.0, bare ) PG_NEXT( 8.0, straw ) PG_NEXT( 9.0, leaf ) PG_NEXT( 10.0, patch_ )
  // which way a slope faces and how high it lies: gold in the south and up high, green by the water and in the shade
  float altT = clamp( ( vPgWorld.y - pgAlt.x ) / max( pgAlt.y - pgAlt.x, 1.0 ), 0.0, 1.0 ), south = clamp( pgUpN.z / max( length( pgUpN.xz ), 1e-3 ), - 1.0, 1.0 ) * smoothstep( 0.995, 0.85, pgUpN.y );
  float wetL = clamp( sb.g * 1.4 + 0.55 * vPgHill.g * pgHl + smoothstep( 0.22, 0.0, altT ) * 0.7, 0.0, 1.0 ), dryT = clamp( 0.35 + 0.45 * south + 0.7 * ( slow - 0.5 ) + 0.25 * altT - 0.9 * wetL, 0.0, 1.0 );
  vec3 tint = mix( mix( vec3( 0.70, 1.02, 0.62 ), vec3( 1.14, 1.0, 0.70 ), dryT ), vec3( 0.68, 0.86, 0.66 ), smoothstep( 0.1, 0.7, - south ) * ( 1.0 - wetL ) * 0.8 ); tint /= dot( tint, vec3( 0.299, 0.587, 0.114 ) );
  vec3 s, u, alb = vec3( 0.0 ); vec2 uv, dx, dy, nt = vec2( 0.0 ); float rough = 0.0, ws = 0.0; pgFace( vPgWorld, pgUpN + vec3( 0.0, 0.12 * ( n2 - 0.5 ), 0.0 ), uv, s, u ); pgFoot( pgPx, pgPy, s, u, dx, dy );
  pgPaint( i0, uv, dx, dy, max( w0, 0.01 ), alb, nt, rough, ws ); if ( w1 > 0.14 * w0 ) pgPaint( i1, uv, dx, dy, w1, alb, nt, rough, ws );
  { float bareK = pgPast * clamp( bare / max( w0 + w1, 0.01 ), 0.0, 1.0 ), wash = bareK * clamp( 0.30 + 0.85 * smoothstep( 1.0, 0.45, bare ) + 0.9 * ( n1 - 0.42 ), 0.0, 0.92 ); alb /= ws; float lm = dot( alb, vec3( 0.3, 0.6, 0.1 ) ); alb = mix( alb * mix( 1.0, 0.86, bareK ), vec3( 1.20, 0.94, 0.66 ) * ( 0.055 + 0.46 * lm ), wash ); alb *= ws; }      // (earth over the rock: terrain.js)
  alb /= ws; rough /= ws; nt /= ws; alb *= mix( vec3( 1.0 ), tint, clamp( grass / max( w0 + w1, 0.01 ), 0.0, 1.0 ) );
  alb *= 0.84 + 0.32 * slow; alb *= ( 1.0 - pgLook.y * sb.g ) * clamp( 1.0 - ( sb.b - 0.5 ) * pgLook.z, 0.65, 1.15 ) * 0.93;
  float far = length( vPgWorld - cameraPosition ); alb *= mix( 1.0, 0.86, clamp( grass + straw, 0.0, 1.0 ) * smoothstep( 40.0, 140.0, far ) * smoothstep( 0.35, 0.65, n1 ) );       // (the bushes that are not drawn there)
  diffuseColor.rgb *= alb; pgRough = clamp( rough * mix( 1.0, 0.6, sb.g ), 0.3, 1.0 ); pgN = normalize( pgUpN + ( nt.x * s + nt.y * u ) * pgLook.x * 0.9 );` });

// ---------------------------------------------------------------- the road (roadmat.js): two sets for each surface instead of three to five
export const NET_LAMP = { netLamp: { value: 0.75 } };      // how bright the tunnel's lamps are (the picture's own light units)
// the roads past the lap, from photos of the new Mugling to Pokhara highway and the Prithvi highway (Dec 25): the highway's asphalt is new and dark, its lanes broken white lines, a white line at
// the outer edge, a yellow one beside the strip in the middle; that strip is short dry grass between kerbs painted in yellow and black blocks half a metre long; a pale concrete drain runs along the outside.
// A main road is older and greyer: one broken white line, and dust from both sides over its edges
export const NET_PAINT = `if (kindR > 0.5) {
    float pw_ = max(fwidth(s), 1e-3), white = 0.0, yel = 0.0, hwy = step(kindR, 1.5), lane = step(2.5, kindR);
    float dryR = clamp(-vRdRoad.z, 0.0, 1.0), bump = pgNoise(vec2(d * 5.0, s * 5.0)), slowR = pgNoise(vec2(d * 0.25, s * 0.012) + 9.0);
    if (hwy > 0.5) {
      alb *= mix(0.50, 0.66, slowR);
      white = pgBand(ad, 4.72, 0.13) * smoothstep(0.34, 0.33, fract(s / 9.0)) * smoothstep(0.0, 0.01, fract(s / 9.0)) + pgBand(ad, hw - 0.35, 0.14);
      yel = pgBand(ad, 1.08, 0.14);
    } else if (lane < 0.5) {
      alb *= mix(0.92, 1.2, slowR); white = pgBand(d, 0.0, 0.13) * smoothstep(0.38, 0.37, fract(s / 8.0)) * smoothstep(0.0, 0.02, fract(s / 8.0));
      float dusty = smoothstep(1.5 + 1.2 * (slowR - 0.5), 0.0, hw - ad) * onRoad * (0.55 + 0.45 * bump); alb = mix(alb, vec3(0.21, 0.175, 0.125), 0.5 * dusty); rough = mix(rough, 0.95, dusty);
      if (vRdRoad.z < -1.5) {      // the new city's streets: Kathmandu's dust greys the asphalt all over, trenches for pipes were dug across it and filled again, iron covers lie in the lanes
        float trench = max(pgBand(d, 2.1 * sign(pgNoise(vec2(floor(s / 60.0) * 3.1, 2.0)) - 0.5), 0.9) * step(0.62, pgNoise(vec2(floor(s / 60.0) * 7.3 + 1.0, 5.0))), pgBand(s, (floor(s / 47.0) + 0.5) * 47.0, 1.1)) * onRoad;
        alb *= mix(1.0, mix(0.72, 1.18, step(0.5, pgNoise(vec2(floor(s / 60.0) * 5.0, 9.0)))), trench); alb = mix(alb, vec3(0.205, 0.182, 0.150), (0.42 + 0.30 * slowR + 0.22 * smoothstep(2.4, 0.2, hw - ad)) * (0.75 + 0.5 * bump)); rough = max(rough, 0.93);
        float cs = (floor(s / 38.0) + 0.5) * 38.0, cr = length(vec2(d - 1.7 * sign(fract(cs * 0.0137) - 0.5), s - cs)), iron = smoothstep(0.34, 0.33, cr) * onRoad, rim = pgBand(cr, 0.40, 0.12) * onRoad;
        alb = mix(alb, vec3(0.055, 0.050, 0.046) * (0.8 + 0.5 * step(0.5, fract(d * 9.0)) * step(0.5, fract(s * 9.0))), iron); alb *= 1.0 + 0.35 * rim; rough = mix(rough, 0.62, iron); }
    }
    paint = clamp(white + yel, 0.0, 1.0) * wear * markR * onRoad; yellow = mix(vec3(0.60, 0.60, 0.57), vec3(0.62, 0.37, 0.03), step(white, yel)) * rdLook.y;
    // beside the paving: the drain's concrete by the highway; else the asphalt breaks off in bites, no edge drawn with a ruler (photos of the BP highway), then trodden dust with small stones, weeds coming in from the land
    float soft_ = 1.0 - hwy, sideR = d > 0.0 ? 7.0 : 1.0, chew = pgNoise(vec2(s * 0.31, sideR)), bite = soft_ * (0.08 + 0.85 * chew * chew * chew + 0.26 * pgNoise(vec2(s * 1.9, sideR + 3.0)) + 0.09 * pgNoise(vec2(s * 7.3, sideR + 9.0))) * step(100.0, vRdRoad.y);
    float past = ad - hw + bite, off_ = max(1.0 - onRoad, smoothstep(-0.02, 0.05, past) * soft_);
    if (lane > 0.5 && onRoad > 0.5) {      // a hill lane's asphalt: patched, darker where it was mended, pale where the wheels run, sand drifting over it
      float mend = smoothstep(0.60, 0.63, pgNoise(vec2(floor(d * 0.7 + 0.35) * 3.7 + 5.0, floor(s * 0.145 + 0.6 * pgNoise(vec2(s * 0.05, 3.0))) * 2.3))), run_ = pgBand(ad, 1.35, 0.7);
      alb *= mix(0.80, 1.16, slowR) * mix(1.0, 0.80, mend) * mix(1.0, 1.12, run_ * (1.0 - mend)); float drift = smoothstep(0.50, 0.80, 0.55 * pgNoise(vec2(d * 0.7, s * 0.21) + 3.0) + 0.45 * smoothstep(1.7, 0.0, hw - ad)) * (0.4 + 0.6 * bump); alb = mix(alb, vec3(0.185, 0.152, 0.108), 0.5 * drift); rough = mix(rough, 0.95, drift);
    }
    if (off_ > 0.01) {
      float conc = hwy * pgBand(ad, hw + 0.33, 0.62), joint = pgBand(fract(s / 2.0), 0.0, 0.012) + pgBand(ad, hw + 0.36, 0.05), fineV = pgNoise(vec2(d, s) * 21.0), midV = pgNoise(vec2(d * 1.2, s) * 3.1 + 5.0);
      vec4 looseA = RD_LOOSE_A; vec2 looseN = RD_LOOSE_N; vec3 looseC = pgLinear(looseA.rgb); float looseL = dot(looseC, vec3(0.3, 0.6, 0.1));      // (loose stones and earth from the gravel road's own scan, brown and darker than the asphalt's dust: the pale strip was turned down on Dec 20)
      vec3 dustC = mix(looseC * vec3(0.92, 0.80, 0.62), vec3(0.135, 0.108, 0.074) * (0.45 + 3.2 * looseL), 0.35 + 0.5 * midV) * mix(0.62, 0.95, bump), grassC = mix(vec3(0.078, 0.082, 0.032), vec3(0.170, 0.136, 0.070), smoothstep(0.2, 0.7, 0.6 * pgNoise(vec2(d, s) * 0.8) + 0.4 * pgNoise(vec2(d, s) * 5.0))) * (0.35 + 2.6 * looseL + 0.5 * fineV) * (0.75 + 0.5 * pgNoise(vec2(d * 2.0, s) * 13.0));
      grassC = mix(grassC, vec3(0.225, 0.180, 0.118) * (0.55 + 1.6 * looseL + 0.3 * fineV), dryR * 0.92);
      float gr = smoothstep(0.35, 0.75, past / 2.2 + 0.95 * (pgNoise(vec2(d * 1.7, s * 0.9)) - 0.5) + 0.45 * (slowR - 0.5) + 0.3 * (fineV - 0.5) + 0.12);
      vec3 beside = vRdRoad.y > 100.0 ? mix(mix(dustC, grassC, gr) * (0.7 + 0.5 * ao), vec3(0.36, 0.35, 0.32) * (0.82 + 0.25 * bump) * (1.0 - 0.45 * joint), conc) : vec3(0.30, 0.295, 0.28) * (0.8 + 0.3 * bump);
      alb = mix(alb, beside, off_); rough = mix(rough, 0.93, off_); nt.xy = mix(nt.xy, looseN * 1.3, off_ * (1.0 - conc)); nt.xy *= 1.0 - 0.7 * conc; paint *= 1.0 - off_;
    }
    if (vRdRoad.y < 100.0 && onRoad > 0.5) {      // on a bridge: a steel joint across every 32 m, its edges broken, and dirt washed against the kerb
      float jn = pgBand(fract(s / 32.0) * 32.0, 16.0, 0.16), rag = pgBand(fract(s / 32.0) * 32.0, 16.0, 0.8 + 0.5 * bump), dirtK = smoothstep(1.1, 0.05, hw - ad + 0.6 * (bump - 0.5)); alb = mix(alb, vec3(0.16, 0.155, 0.145) * (0.8 + 0.4 * bump), 0.28 * rag); alb = mix(alb, vec3(0.022), jn); alb = mix(alb, vec3(0.155, 0.125, 0.088) * (0.7 + 0.6 * bump), 0.65 * dirtK); paint *= 1.0 - max(jn, 0.8 * rag); rough = mix(rough, 0.95, dirtK); }
    alb *= 1.0 - 0.45 * soft_ * pgBand(past, -0.03, 0.05) * step(100.0, vRdRoad.y);      // (the broken lip's own shadow)
    if (kindR > 3.5) {      // an earth track or the river's sand, on the road and beside it alike: two wheel lines a jeep wide, dry leaves and small stones between them and along the edges, green coming in
      float sandy = step(kindR, 4.5), stony = step(5.5, kindR), fine = pgNoise(vec2(d, s) * 19.0), n2 = pgNoise(vec2(d * 1.7, s * 0.9) + 4.0), wob = (pgNoise(vec2(s * 0.09, 3.0)) - 0.5) * 0.5 + (pgNoise(vec2(s * 0.45, 8.0)) - 0.5) * 0.14, rag = 0.5 * pgNoise(vec2(d, s) * 2.3 + 6.0) + 0.3 * pgNoise(vec2(d, s) * 6.1) + 0.2 * fine, soil = (1.0 - sandy) * (1.0 - stony), off2 = d + wob;
      float line = smoothstep(0.60, 0.20, abs(abs(off2) - 0.84) + mix(0.30, 0.52, soil) * (rag - 0.5)), side = smoothstep(1.2, 2.2, ad), leaf = smoothstep(0.52, 0.66, 0.6 * pgNoise(vec2(d, s) * 6.5 + 1.0) + 0.4 * fine) * (0.4 + 0.6 * side) * (1.0 - 0.8 * line) * (1.0 - stony);
      vec3 earth = mix(vec3(0.215, 0.178, 0.125), vec3(0.305, 0.258, 0.186), slowR) * (0.74 + 0.42 * fine) * (1.0 + 0.16 * line), sandC = mix(vec3(0.365, 0.322, 0.250), vec3(0.455, 0.407, 0.320), slowR) * (0.74 + 0.42 * fine + 0.16 * n2) * (1.0 - 0.07 * line * (0.4 + 1.2 * n2) + 0.05 * sin(s * 9.0 + 5.0 * n2) * (1.0 - line));
      vec4 trA = RD_LOOSE_A; float trL = dot(pgLinear(trA.rgb), vec3(0.3, 0.6, 0.1)); trL = 0.05 + 0.13 * (1.0 - exp(-trL / 0.13)); earth *= mix(1.0, 0.42 + 4.2 * trL, 0.85 - 0.45 * line); nt.xy = mix(nt.xy, RD_LOOSE_N * 1.5, (0.8 - 0.4 * line) * (1.0 - sandy));      // (stones and crumbs from the gravel scan, pressed flat in the wheel lines)
      vec3 green = mix(vec3(0.082, 0.125, 0.03), vec3(0.18, 0.18, 0.062), n2) * (0.7 + 0.5 * fine); float in_ = smoothstep(0.42, 0.8, (ad - mix(1.15, 1.7, sandy)) / mix(1.9, 3.2, sandy) + 0.8 * (n2 - 0.5) + 0.7 * (rag - 0.5)) * (1.0 - line); in_ = max(in_, (1.0 - sandy) * smoothstep(0.60, 0.34, abs(off2) + 0.75 * (rag - 0.5)) * smoothstep(0.22, 0.62, pgNoise(vec2(s * 0.13, 9.0)) + 0.9 * (rag - 0.5)));      // (and tufts of grass down the middle, worn away here and there: no edge to them, it looked like a painted strip)
      green = mix(green, mix(vec3(0.185, 0.145, 0.078), vec3(0.120, 0.118, 0.048), n2) * (0.62 + 0.75 * fine), soil * smoothstep(0.30, 0.70, 0.6 * rag + 0.4 * pgNoise(vec2(d, s) * 0.7 + 17.0)));      // (half of it dry)
      if (soil > 0.5) nt.xy += vec2(sign(off2) * sign(abs(off2) - 0.84) * line * (1.0 - line) * 0.85, 0.0) * (1.0 - smoothstep(0.05, 0.3, pw_));      // (the wheels have worn two hollows)
      sandC = mix(sandC, vec3(0.300, 0.284, 0.252) * (0.62 + 0.40 * fine + 0.26 * n2) * mix(0.92, 1.10, slowR) * (1.0 + 0.10 * line), dryR);      // (in the wide bed of the dry north: the bed's own grey sand, rolled flat)
      if (stony > 0.5) {      // the jeep road of the dry north and the gorge: crushed stone and pale dust, pressed flat where the wheels run, loose stones thrown to the middle and the sides, no green (photos of the road to Jomsom)
        float pebble = smoothstep(0.42, 0.75, 0.55 * trL * 3.2 + 0.45 * pgNoise(vec2(d, s) * 9.0)) * (1.0 - 0.75 * line), hueR = smoothstep(0.3, 0.7, pgNoise(vec2(s * 0.006, 5.0)));
        earth = mix(vec3(0.255, 0.215, 0.160), vec3(0.330, 0.285, 0.220), slowR) * mix(vec3(1.0), vec3(1.07, 0.98, 0.85), hueR) * (0.80 + 0.36 * fine) * mix(0.70 + 1.55 * trL, 1.06, 0.62 * line) * (1.0 - 0.10 * (1.0 - line)); earth = mix(earth, vec3(0.275, 0.255, 0.225) * (0.60 + 1.9 * trL), 0.5 * pebble);
        green = vec3(0.235, 0.190, 0.108) * (0.6 + 0.6 * fine); in_ = 0.55 * smoothstep(0.55, 0.9, (ad - 3.4) / 2.6 + 0.8 * (n2 - 0.5)); }
      if (pw_ < 0.16) {      // stones as big as a fist lying in it, each with its lit and its shaded side: few where the wheels run, many on the ridge between and along the sides (Dec 25: the dry roads looked rolled out of dough)
        float dens = (0.03 + 0.11 * stony + 0.03 * dryR) * mix(1.0, 0.15, line) * mix(0.8, 1.7, smoothstep(1.6, 3.4, ad)) * smoothstep(0.30, 0.75, 0.6 * n2 + 0.4 * pgNoise(vec2(d * 0.6, s * 0.23) + 21.0)) * 2.6, nearP = 1.0 - smoothstep(0.05, 0.16, pw_);
        for (int L_ = 0; L_ < 2; L_++) { float sz = L_ == 0 ? 0.30 : 0.13; vec2 q_ = vec2(d, s) / sz + float(L_) * 7.3, id_ = floor(q_); vec3 h_ = fract(sin(vec3(dot(id_, vec2(12.99, 78.23)), dot(id_, vec2(39.35, 11.13)), dot(id_, vec2(73.16, 52.24)))) * 4375.85);
          float r_ = 0.10 + 0.27 * h_.x * h_.x * h_.y, tu_ = h_.y * 6.28; vec2 o_ = fract(q_) - (0.5 + 0.28 * (h_.xy * 2.0 - 1.0)); vec2 w_ = mat2(cos(tu_), -sin(tu_), sin(tu_), cos(tu_)) * o_ * vec2(1.0, 1.0 + 0.7 * h_.x); w_ += 0.16 * r_ / 0.3 * (vec2(pgNoise(q_ * 4.6), pgNoise(q_ * 4.6 + 5.0)) - 0.5); float far1_ = max(max(abs(w_.x), abs(w_.y)), 0.74 * (abs(w_.x) + abs(w_.y))); float on_ = step(h_.z, dens * (L_ == 0 ? 1.0 : 1.7)) * nearP, k_ = on_ * smoothstep(r_, r_ * 0.82, far1_), sh_ = on_ * smoothstep(r_ * 1.5, r_ * 0.8, far1_);
          vec3 st_ = mix(vec3(0.115, 0.112, 0.106), vec3(0.360, 0.325, 0.270), h_.x) * (0.75 + 0.5 * fine); earth *= 1.0 - 0.38 * sh_; sandC *= 1.0 - 0.38 * sh_; earth = mix(earth, st_, k_); sandC = mix(sandC, st_, k_); nt.xy = mix(nt.xy, o_ / r_ * 0.42, k_); }
      }
      vec3 track = mix(mix(earth, vec3(0.17, 0.115, 0.062) * (0.6 + 0.8 * fine), 0.8 * leaf), green, 0.85 * in_);
      if (soil > 0.5) {      // the forest's dry leaves, each one its own: big sal leaves lying flat, tan to rust, thick along both sides and on the ridge, few where the wheels run (photos of sal forest tracks)
        float thick = mix(0.62, 0.10, line) * mix(0.55, 1.0, max(side, smoothstep(0.55, 0.2, abs(off2)))) * smoothstep(0.18, 0.62, 0.6 * pgNoise(vec2(d * 0.9, s * 0.5) + 31.0) + 0.4 * rag), nearL = 1.0 - smoothstep(0.020, 0.085, pw_);
        track = mix(track, mix(vec3(0.200, 0.128, 0.066), vec3(0.120, 0.078, 0.044), fine) * (0.7 + 0.6 * rag), 0.62 * thick * (1.0 - 0.6 * nearL));
        if (nearL > 0.01) for (int L_ = 0; L_ < 3; L_++) { float sz = L_ == 0 ? 0.24 : L_ == 1 ? 0.19 : 0.15; vec2 q_ = mat2(0.8, -0.6, 0.6, 0.8) * vec2(d, s) / sz + float(L_) * 11.7, id_ = floor(q_); vec3 h_ = fract(sin(vec3(dot(id_, vec2(27.17, 61.71)), dot(id_, vec2(45.53, 19.19)), dot(id_, vec2(83.31, 37.77)))) * 4375.85);
          float tu_ = h_.x * 6.2832; vec2 o_ = fract(q_) - (0.5 + 0.16 * (h_.yz * 2.0 - 1.0)), w_ = mat2(cos(tu_), -sin(tu_), sin(tu_), cos(tu_)) * o_; float t_ = clamp(w_.x / 0.62 + 0.5, 0.0, 1.0), half_ = 0.155 * sqrt(max(4.0 * t_ * (1.0 - t_), 0.0)) * (0.75 + 0.5 * (1.0 - t_)), in2_ = half_ - abs(w_.y + 0.05 * sin(w_.x * 7.0 + h_.y * 6.0)), aa_ = pw_ / sz + 0.01;
          float on_ = step(fract(h_.z * 7.7), thick) * nearL, k_ = on_ * smoothstep(0.0, aa_, in2_) * step(abs(w_.x), 0.31), sh_ = on_ * smoothstep(-0.10, 0.02, in2_) * step(abs(w_.x), 0.35);
          vec3 lf_ = mix(mix(vec3(0.300, 0.205, 0.112), vec3(0.165, 0.092, 0.046), h_.y), vec3(0.225, 0.190, 0.140), step(0.8, h_.z)) * (0.80 + 0.35 * smoothstep(0.02, 0.0, abs(w_.y)) + 0.35 * t_); track *= 1.0 - 0.40 * sh_ * (1.0 - k_); track = mix(track, lf_, k_); nt.xy = mix(nt.xy, vec2(w_.y * 2.5, 0.12), 0.7 * k_); }
      } track = mix(track, mix(sandC, green * 1.5, 0.5 * smoothstep(0.75, 1.0, (ad - 3.4) / 3.0 + 0.5 * (n2 - 0.5))), sandy);
      float wash = sandy * smoothstep(0.45, 0.62, (ad - 2.6) / 3.0 + 0.9 * (pgNoise(vec2(d * 0.55, s * 0.28) + 7.0) - 0.5)); track = mix(track, mix(vec3(0.205, 0.175, 0.135), vec3(0.33, 0.29, 0.225), fine) * (0.8 + 0.4 * n2), 0.8 * wash);      // (pebbles come in from the sides in tongues: the sand has no edge)
      alb = mix(track, alb * track * 4.2, 0.12 + 0.03 * sandy); rough = 0.95; paint = 0.0; nt.xy *= mix(1.0, 0.55, max(line, sandy));
    }
    if (kindR > 5.5 && vRdRoad.y < 100.0) {      // the jeep road's bridges: grey planks across, each its own, a dark gap between two, and two lines of ribbed steel plate where the wheels run, rust at their joints and bolts
      float pk = s / 0.24, id = floor(pk), f = fract(pk), px = clamp(0.012 / 0.24 + 0.0, 0.0, 1.0), farP = smoothstep(0.03, 0.14, pw_), own = pgNoise(vec2(id * 3.7, 1.5)), own2 = pgNoise(vec2(id * 5.3, 8.5)), grain = pgNoise(vec2(d * 1.6 + id * 7.0, s * 70.0)), stain = pgNoise(vec2(d * 1.1, s * 0.6) + 2.0);
      vec3 wood = mix(vec3(0.155, 0.130, 0.100), vec3(0.265, 0.238, 0.200), own) * mix(vec3(1.0), vec3(1.08, 0.94, 0.78), own2 * 0.7) * (0.72 + 0.42 * grain) * (0.80 + 0.32 * stain); float gap = (1.0 - smoothstep(0.02, 0.07, min(f, 1.0 - f))) * (1.0 - farP); wood *= mix(1.0, 0.10, gap) * mix(1.0, 0.86, farP);
      float pl = smoothstep(0.375, 0.365, abs(ad - 0.86)), jt = fract(s / 2.4) * 2.4, seam = 1.0 - smoothstep(0.006, 0.02, abs(jt - 1.2)), tread = sin((d + s) * 62.0) * sin((d - s) * 62.0) * (1.0 - smoothstep(0.012, 0.035, pw_)), rust = smoothstep(0.46, 0.74, 0.6 * pgNoise(vec2(d * 3.0, s * 0.9) + 14.0) + 0.4 * pgNoise(vec2(d, s) * 11.0) + 0.24 * (1.0 - smoothstep(0.0, 0.35, abs(jt - 1.2))));
      vec3 steel = mix(vec3(0.200, 0.205, 0.210), vec3(0.185, 0.098, 0.052), 0.75 * rust) * (0.84 + 0.16 * tread + 0.14 * bump) * (1.0 - 0.8 * seam) * (1.0 - 0.35 * pgBand(abs(ad - 0.86), 0.37, 0.03));
      alb = mix(wood, steel, pl); alb = mix(alb, vec3(0.235, 0.195, 0.140) * (0.8 + 0.4 * bump), 0.30 * smoothstep(0.45, 0.8, stain + 0.25 * (bump - 0.5))); rough = mix(0.93, mix(0.52, 0.9, rust), pl); nt.xy = vec2(0.0, gap * sign(f - 0.5) * 0.5) * (1.0 - pl); }
    if (hwy > 0.5 && ad < 0.76 && markR > 0.02) {
      float block = step(0.5, fract(s)), far_ = smoothstep(0.35, 1.2, pw_);
      vec3 kerbC = mix(mix(vec3(0.60, 0.36, 0.03), vec3(0.025), block), vec3(0.31, 0.19, 0.03), far_) * (0.75 + 0.35 * bump), strip = mix(vec3(0.085, 0.10, 0.032), vec3(0.20, 0.17, 0.075), pgNoise(vec2(d * 2.0, s * 0.6))) * (0.65 + 0.7 * bump) * (0.35 + 4.0 * dot(pgLinear(RD_LOOSE_A.rgb), vec3(0.3, 0.6, 0.1))) * (0.7 + 0.6 * pgNoise(vec2(d * 2.0, s) * 15.0)); strip = mix(strip, vec3(0.16, 0.125, 0.08) * (0.6 + 0.8 * bump), smoothstep(0.55, 0.75, pgNoise(vec2(d * 1.5, s * 0.35) + 11.0))); if (vRdRoad.y < 100.0) strip = vec3(0.27, 0.262, 0.245) * (0.8 + 0.3 * bump) * (1.0 - 0.5 * pgBand(fract(s / 3.0), 0.0, 0.01));      // (concrete in the tunnel and on the bridges)
      float kb = smoothstep(0.50, 0.53, ad); alb = mix(strip, kerbC, kb); rough = mix(0.97, 0.7, kb); nt.xy *= 0.6; paint = 0.0;
    }
  }`;

export const roadLite = (ford) => ({ common: `
varying vec2 vRdUv; varying vec4 vRdRoad; varying vec4 vRdSurf; varying vec3 vRdTan;
uniform highp sampler2DArray rdAlb, rdNrm; uniform float rdTile[ 13 ]; uniform vec4 rdLook, rdPud; uniform vec3 rdOpen;
float rdRough; vec3 rdN;
${NOISE}
float pgBand( float x, float c, float w ) { float d = abs( x - c ) - w * 0.5, fw = max( fwidth( x ), 1e-4 ); return 1.0 - smoothstep( - fw, fw, d ); }
void rdPaint( float i, vec2 q, vec2 dx, vec2 dy, float w, inout vec3 alb, inout vec2 nt, inout float rough ) {
  float T = 1.0 / rdTile[ int( i + 0.5 ) ]; vec4 a = textureGrad( rdAlb, vec3( q * T, i ), dx * T, dy * T ); alb += pgLinear( a.rgb ) * w; rough += a.a * w; nt += ( textureGrad( rdNrm, vec3( q * T, i ), dx * T, dy * T ).rg * 2.0 - 1.0 ) * w;
}`,
map: `
  float d = vRdUv.x, s = vRdUv.y, hw = vRdRoad.x, ad = abs( d ); vec2 q = vRdUv, dx = dFdx( q ), dy = dFdy( q );
  float na = pgNoise( vec2( d * 0.45, s * 0.3 ) + 2.0 ), nb = pgNoise( vec2( d * 1.3, s * 1.1 ) ), slow = pgNoise( q * 0.045 + 5.0 ), mid = pgNoise( q * 0.14 );
  { float nz = na * 0.6 + nb * 0.4, dS = abs( s - rdOpen.x ); if ( rdOpen.y > 0.0 && dS < rdOpen.y - rdOpen.z * nz ) discard;
    if ( rdOpen.y > 0.0 && dS < rdOpen.y + ${ford.fray.toFixed(1)} && ad > mix( 0.4, hw + 3.2, smoothstep( rdOpen.y - 3.0, rdOpen.y + ${ford.fray.toFixed(1)}, dS ) ) + ( nz - 0.5 ) * 3.4 ) discard; }
  float onRoad = 1.0 - smoothstep( hw - 0.02, hw + 0.02, ad ); vec4 w = vRdSurf;
  float ag = w.x / max( w.x + w.w, 1e-3 ), t = w.x + w.w; if ( t > 0.02 ) { float r = smoothstep( 0.35, 0.65, ag + ( nb - 0.5 ) * 0.7 ); w.x = t * r; w.w = t * ( 1.0 - r ); }
  float city = w.y + w.z; if ( onRoad < 0.5 ) w = vec4( w.x, 0.0, city, w.w );
  float yardM = smoothstep( hw + 0.8, hw + 1.1, ad ) * city; if ( yardM > 0.0 ) { float slab = smoothstep( 0.7, 0.82, pgNoise( q * 0.3 + 7.0 ) ); w = mix( w, vec4( 0.0, city * ( 1.0 - slab ), city * slab, 0.0 ), yardM ); }
  // the surface that covers most here, in its two sets, one giving way to the other in patches; a second surface only where two meet
  float g = smoothstep( 0.42, 0.6, 0.65 * slow + 0.35 * mid ), rutM = 1.0 - smoothstep( 0.15, 0.45, abs( ad - 0.8 ) ), edgeM = smoothstep( hw - 2.5, hw - 0.4, ad );
  vec3 alb = vec3( 0.0 ); vec2 nt = vec2( 0.0 ); float rough = 0.0;
  if ( w.x > 0.02 ) { if ( g < 0.98 ) rdPaint( 0.0, q, dx, dy, w.x * ( 1.0 - g ), alb, nt, rough ); if ( g > 0.02 ) rdPaint( 4.0, q, dx, dy, w.x * g, alb, nt, rough ); }
  if ( w.y > 0.02 ) { if ( g < 0.98 ) rdPaint( 1.0, q, dx, dy, w.y * ( 1.0 - g ), alb, nt, rough ); if ( g > 0.02 ) rdPaint( 7.0, q, dx, dy, w.y * g, alb, nt, rough ); }
  if ( w.z > 0.02 ) rdPaint( 2.0, q, dx, dy, w.z, alb, nt, rough );
  if ( w.w > 0.02 ) { float k = clamp( g + 0.5 * rutM - 0.5 * edgeM, 0.0, 1.0 ); if ( k < 0.98 ) rdPaint( 10.0, q, dx, dy, w.w * ( 1.0 - k ), alb, nt, rough ); if ( k > 0.02 ) rdPaint( 11.0, q, dx, dy, w.w * k, alb, nt, rough ); }
  float ws = max( w.x + w.y + w.z + w.w, 1e-3 ); alb /= ws; nt /= ws; rough /= ws; alb *= 0.84 + 0.24 * mid;
  float lanes = abs( ad - hw * 0.5 ), patchy = 0.55 + 0.45 * na, wheel = smoothstep( 0.75, 0.15, abs( lanes - 0.85 ) ) * w.x * onRoad * rdLook.z * patchy; alb *= 1.0 - 0.08 * wheel; rough -= 0.06 * wheel;
  float dash = pgBand( d, 0.0, 0.15 ) * smoothstep( 0.40, 0.38, fract( s / 8.0 ) ) * smoothstep( 0.0, 0.02, fract( s / 8.0 ) ), wear = 0.75 + 0.25 * nb, paint = clamp( pgBand( ad, hw - 0.30, 0.15 ) + dash, 0.0, 1.0 ) * w.x * wear, ao = 1.0, kindR = floor( vRdRoad.w + 0.02 ), markR = clamp( ( vRdRoad.w - kindR ) / 0.9, 0.0, 1.0 );
  vec3 yellow = vec3( 0.62, 0.38, 0.03 ) * rdLook.y;
  #define RD_LOOSE_A textureGrad( rdAlb, vec3( q / rdTile[ 10 ], 10.0 ), dx / rdTile[ 10 ], dy / rdTile[ 10 ] )
  #define RD_LOOSE_N ( textureGrad( rdNrm, vec3( q / rdTile[ 10 ], 10.0 ), dx / rdTile[ 10 ], dy / rdTile[ 10 ] ).rg * 2.0 - 1.0 )
  ${NET_PAINT}
  alb = mix( alb, yellow, paint ); rough = mix( rough, 0.62, paint ); nt *= 1.0 - paint * 0.8;
  float rut = ( pgBand( d, 0.8, 0.7 ) + pgBand( d, - 0.8, 0.7 ) ) * w.w * onRoad * step( kindR, 3.5 );      // (a net track paints its own wheel lines)
  alb *= 1.0 - 0.14 * rut; nt *= 1.0 - 0.6 * rut;
  alb = mix( alb, vec3( 0.20, 0.19, 0.17 ), 0.12 * ( 1.0 - smoothstep( 0.0, 0.6, hw - ad ) ) * onRoad * ( 1.0 - city ) );
  alb *= 1.0 + 0.25 * pgBand( ad, hw + 0.125, 0.25 ) * city - 0.35 * pgBand( ad, hw + 0.42, 0.34 ) * city; alb *= 1.0 - 0.45 * max(vRdRoad.z, 0.0); rough *= 1.0 - 0.55 * max(vRdRoad.z, 0.0);
  float pudM = 0.0, zone = smoothstep( rdPud.x, rdPud.x + 40.0, s ) * ( 1.0 - smoothstep( rdPud.y - 10.0, rdPud.y, s ) ) + smoothstep( rdPud.z, rdPud.z + 10.0, s ) * ( 1.0 - smoothstep( rdPud.w - 40.0, rdPud.w, s ) );
  if ( zone > 0.0 ) { float pn = 0.7 * pgNoise( vec2( d * 0.42, s * 0.16 ) + 31.0 ) + 0.3 * pgNoise( vec2( d * 1.3, s * 0.6 ) + 5.0 ) + 0.12 * rutM * onRoad + 0.08 * ( 1.0 - onRoad ), ring = smoothstep( 0.55, 0.64, pn ) * zone;
    pudM = smoothstep( 0.64, 0.68, pn ) * zone; alb *= 1.0 - 0.32 * ring - 0.25 * pudM; rough = mix( mix( rough, rough * 0.55, ring ), 0.04, pudM ); nt *= 1.0 - 0.95 * pudM; }
  alb *= mix( 0.82, 1.0, max( onRoad, step( 3.5, kindR ) ) ) * ( 1.0 - 0.18 * yardM * ( 1.0 - smoothstep( 0.0, 0.8, vRdRoad.y - ad ) ) ) * 0.93; rough = mix( min( rough + 0.08, 1.0 ), rough, onRoad );
  diffuseColor.rgb *= alb; rdRough = clamp( rough, mix( 0.25, 0.04, pudM ), 1.0 ); rdN = normalize( vec3( nt * rdLook.x, 1.0 ) );` });

// ---------------------------------------------------------------- stones and walls (edgekitmat.js EK_GLSL and the three that paint with it)
export const kitLite = (n) => `
uniform highp sampler2DArray ekAlb, ekNrm; uniform float ekTile[ ${n} ];
${NOISE}${SIDE}
float ekNoise( vec3 p ) { return pgNoise3( p ); }
struct EkOut { vec3 alb; float rough; vec3 n; float ao; float h; };
EkOut ekTri( float layer, vec3 P, vec3 N, float k ) {
  float T = 1.0 / ekTile[ int( layer + 0.5 ) ]; vec2 uv, dx, dy; vec3 s, u; pgFace( P, N, uv, s, u ); pgFoot( dFdx( P ), dFdy( P ), s, u, dx, dy );
  vec4 a = textureGrad( ekAlb, vec3( uv * T + k * vec2( 1.0, 1.7 ), layer ), dx * T, dy * T ); vec2 n = textureGrad( ekNrm, vec3( uv * T + k * vec2( 1.0, 1.7 ), layer ), dx * T, dy * T ).rg * 2.0 - 1.0;
  EkOut o; o.alb = pgLinear( a.rgb ); o.rough = a.a; o.h = 0.5; o.ao = clamp( 0.55 + 1.5 * dot( o.alb, vec3( 0.3, 0.6, 0.1 ) ), 0.0, 1.0 ); o.n = normalize( N + ( n.x * s + n.y * u ) * 1.3 ); return o;
}
// moss without a picture of its own: the stone under it, green
EkOut ekMoss( EkOut r ) { float l = dot( r.alb, vec3( 0.3, 0.6, 0.1 ) ); r.alb = vec3( 0.055, 0.068, 0.026 ) * ( 0.5 + 4.0 * l ); r.rough = 0.95; return r; }`;
export const rockWallLite = `
  vec3 Nw = normalize( vRwN ); float bedN = ekNoise( vRwW * vec3( 0.05, 0.6, 0.05 ) );
  EkOut c = ekTri( bedN > 0.5 ? 1.0 : 0.0, vRwW, Nw, 1.7 ); vec3 alb = c.alb * mix( vec3( 1.06, 1.0, 0.92 ), vec3( 0.9, 0.93, 0.97 ), ekNoise( vRwW * vec3( 0.02, 0.35, 0.02 ) ) ); float n6 = ekNoise( vRwW * 0.6 );
  float moss = clamp( 0.6 * smoothstep( 0.55, 0.85, Nw.y ) + 0.35 * smoothstep( 0.3, - 0.5, dot( Nw, normalize( vec3( - 0.3, 0.2, 1.0 ) ) ) ) + 0.35 * n6 - 0.4, 0.0, 1.0 ), l = dot( c.alb, vec3( 0.3, 0.6, 0.1 ) );
  alb = mix( alb, vec3( 0.055, 0.068, 0.026 ) * ( 0.5 + 4.0 * l ), moss ); alb = mix( alb, vec3( 0.19, 0.155, 0.075 ) * ( 0.6 + 2.0 * l ), smoothstep( 0.72, 0.9, Nw.y ) * smoothstep( 0.35, 0.6, n6 ) );
  diffuseColor.rgb *= alb * mix( 1.0, c.ao, 0.85 ); rwRough = clamp( mix( c.rough, 0.95, moss ), 0.45, 1.0 ); rwN = c.n;`;

// ---------------------------------------------------------------- farms, sheds, tea shops (fillmesh.js)
export const farmLite = { common: `${NOISE}${SIDE}`, map: `
  vec3 N = normalize( vFkN ), P = vFkW; float layer = vFkL, T = 1.0 / fkTile[ int( layer + 0.5 ) ]; vec2 uv, dx, dy; vec3 s, u; pgFace( P, N, uv, s, u ); pgFoot( dFdx( P ), dFdy( P ), s, u, dx, dy );
  vec4 a = textureGrad( fkAlb, vec3( uv * T, layer ), dx * T, dy * T ); vec2 n = textureGrad( fkNrm, vec3( uv * T, layer ), dx * T, dy * T ).rg * 2.0 - 1.0;
  fkWorldN = normalize( N + ( n.x * s + n.y * u ) * 1.2 ); diffuseColor.rgb *= clamp( pgLinear( a.rgb ) * vFkT * 0.9, 0.0, 0.9 ); fkRough = clamp( a.a, 0.3, 1.0 );` };

// ---------------------------------------------------------------- the houses (housemat.js). L: the names of the picture layers; paint: the colours on wood
export const houseLite = (L, nTex, paint, wear) => { const at = (n) => L.indexOf(n).toFixed(1), v3 = (c) => `vec3( ${c.map((x) => x.toFixed(4)).join(', ')} )`; return { common: `
varying vec2 vHsUv; varying vec4 vHsLook; varying vec3 vHsPos; varying vec3 vHsN;
uniform highp sampler2DArray hsAlb, hsNrm, hsHao; uniform float hsTile[ ${nTex + 2} ];
float hsRough; vec3 hsN; float hsAo; vec3 hsSkyCol = vec3( 1.0 ), hsSunCol = vec3( 1.0 ); float hsShine = 1.0;
const vec3 hsPaint[ ${paint.length} ] = vec3[]( ${paint.map(v3).join(', ')} );
${NOISE}`,
map: `
  float layer = mod( floor( vHsLook.x + 0.5 ), 16.0 ), t = vHsLook.y; vec2 gx = dFdx( vHsUv ), gy = dFdy( vHsUv ); vec3 col; hsRough = 1.0; hsAo = 1.0; hsN = vec3( 0.0, 0.0, 1.0 );
  if ( vHsLook.z < - 0.5 ) {
    // an opening: a dim room as one colour, lighter toward its floor, a curtain in some, bars, and the sky in the glass
    float c1 = floor( - vHsLook.z + 0.5 ), c2 = floor( - vHsLook.w + 0.5 ), cur = floor( c1 / 1024.0 ), W = mod( c1, 1024.0 ) * 0.01, H = mod( c2, 512.0 ) * 0.01, flags = floor( c2 / 512.0 ), r1 = fract( t * 17.31 ), r2 = fract( t * 53.7 );
    bool glass = mod( flags, 2.0 ) > 0.5, shop = floor( ( vHsLook.x + 0.5 ) / 16.0 ) < 7.5; float v = clamp( vHsUv.y / max( H, 0.1 ), 0.0, 1.0 ), uu = clamp( vHsUv.x / max( W, 0.1 ), 0.0, 1.0 ), px = abs( gx.x ) + abs( gy.x );
    vec3 room = mix( vec3( 0.060, 0.046, 0.034 ), vec3( 0.030, 0.026, 0.024 ), v ) * ( shop ? 2.2 : 1.0 ) * ( 0.7 + 0.6 * r1 ); if ( shop ) room *= 0.6 + 0.9 * pgNoise( vec2( uu * 7.0 + t * 90.0, v * 6.0 ) );
    float cloth = mod( cur, 8.0 ) > 0.5 ? smoothstep( 0.0, 0.03, abs( uu - 0.5 ) - 0.5 + ( mod( cur, 8.0 ) < 1.5 ? 0.5 : 0.24 ) ) : 0.0; vec3 cc = mix( vec3( 0.32, 0.22, 0.14 ), vec3( 0.16, 0.24, 0.30 ), r2 ) * ( 0.75 + 0.25 * sin( uu * 60.0 ) ) * mix( 1.0, 0.6, v );
    col = mix( room, cc * 0.6, cloth ); if ( mod( floor( flags / 4.0 ), 2.0 ) > 0.5 ) col = mix( col, vec3( 0.03 ), max( 1.0 - smoothstep( 0.0, px + 0.008, abs( fract( vHsUv.y / 0.125 ) - 0.5 ) * 0.125 ), 0.0 ) * clamp( 0.013 / ( px + 1e-4 ), 0.0, 1.0 ) );
    hsSkyCol = col; hsSunCol = col; hsShine = glass ? 0.85 : 0.0; hsRough = glass ? 0.12 : 1.0; col = vec3( 1.0 );
  } else if ( layer > ${(nTex - 0.5).toFixed(1)} ) { col = layer < ${(nTex + 0.5).toFixed(1)} ? vec3( 0.012 ) : vec3( 0.55, 0.36, 0.09 ); hsRough = layer < ${(nTex + 0.5).toFixed(1)} ? 0.6 : 0.32; }
  else {
    float oldWall = step( 1.5, vHsLook.z ), moss = 0.0, lime = 0.0; if ( oldWall > 0.5 && vHsLook.z < 2.5 ) { float c = floor( t ); lime = mod( c, 8.0 ) / 7.0; moss = floor( c / 8.0 ) / 7.0; t -= c; }
    float tile = hsTile[ int( layer ) ]; vec2 uvm = vHsUv; if ( vHsLook.z > 0.5 || vHsLook.w > 0.5 ) uvm += vec2( fract( t * 13.7 ), fract( t * 7.31 ) ) * tile;
    vec3 p = vec3( uvm / tile, layer ); vec4 A = textureGrad( hsAlb, p, gx / tile, gy / tile ); vec2 N = textureGrad( hsNrm, p, gx / tile, gy / tile ).rg;
    if ( ( abs( layer - ${at('lattice')} ) < 0.5 || abs( layer - ${at('fronts')} ) < 0.5 ) && textureGrad( hsHao, p, gx / tile, gy / tile ).r < 0.5 ) discard;
    col = pgLinear( A.rgb ); float lum = dot( col, vec3( 0.3, 0.55, 0.15 ) ), slow = pgNoise3( vHsPos * 0.45 + 3.0 ), mid = pgNoise3( vHsPos * 1.7 );
    if ( vHsLook.w < - 0.5 ) { col = mix( hsPaint[ int( - vHsLook.w - 0.5 ) ] * ( 0.45 + min( lum * 9.0, 1.1 ) ), col * 1.2, 0.6 * smoothstep( 0.5, 0.78, mid ) ); A.a = 0.68; }
    if ( vHsLook.z > 2.5 ) { float what = floor( t ), sh = fract( t ); vec3 own = what < 0.5 ? mix( vec3( 0.11, 0.04, 0.025 ), vec3( 0.17, 0.075, 0.042 ), sh ) : what < 1.5 ? vec3( 0.13, 0.092, 0.058 ) : vec3( 0.27, 0.235, 0.18 ); col = own * ( 0.4 + 2.4 * lum ) * ( 0.75 + 0.5 * mid ); A.a = 0.95; }
    else if ( oldWall > 0.5 ) {
      col *= ( 0.6 + 0.35 * t ); col = mix( col, vec3( dot( col, vec3( 0.3, 0.55, 0.15 ) ) ) * vec3( 1.25, 1.02, 0.8 ), 0.26 ); col = mix( col, vec3( 0.40, 0.36, 0.29 ) * ( 0.75 + 0.4 * slow ), smoothstep( 0.0, 0.03, slow * 0.6 + mid * 0.4 - 0.74 + 0.42 * lime ) * step( 0.05, lime ) );
      col *= mix( 0.62, 1.0, smoothstep( 0.1, 0.5, vHsUv.y ) ); col = mix( col, col * 0.3, 0.6 * smoothstep( 0.5, 0.8, mid * 0.6 + 0.42 * ( 1.0 - smoothstep( 0.0, 0.7, vHsLook.w * 5.0 ) ) ) ); col = mix( col, vec3( 0.075, 0.066, 0.025 ), 0.7 * moss * smoothstep( 0.35, 0.6, mid + 0.2 * slow ) );
    } else if ( vHsLook.z > 0.5 ) {
      if ( abs( layer - ${at('plaster')} ) < 0.5 || abs( layer - ${at('plaster_rough')} ) < 0.5 ) { vec3 paint = t < 0.35 ? vec3( 1.0, 0.97, 0.9 ) : t < 0.6 ? vec3( 1.0, 0.88, 0.66 ) : t < 0.8 ? vec3( 0.98, 0.72, 0.52 ) : t < 0.92 ? vec3( 1.0, 0.74, 0.72 ) : vec3( 0.7, 0.84, 1.0 ); col *= mix( vec3( 1.0 ), paint, ${wear.paintKeep.toFixed(3)} + ${(1 - wear.paintKeep).toFixed(3)} * slow ); col *= 1.0 - 0.10 * smoothstep( 0.55, 0.85, mid ); }
      else col *= 0.86 + 0.28 * t;
    }
    if ( vHsLook.w > 0.5 ) { col *= 0.9 + 0.2 * fract( t * 7.3 ); col = mix( col, vec3( 0.12, 0.12, 0.09 ), 0.35 * smoothstep( 0.55, 0.8, mid ) ); }
    col *= 0.9 + 0.22 * slow; if ( abs( vHsN.y ) < 0.5 && oldWall < 0.5 ) col = mix( col, col * vec3( 0.6, 0.56, 0.5 ), 0.85 * ( 1.0 - smoothstep( 0.12, ${wear.grime.toFixed(2)} + 0.7 * mid, vHsUv.y ) ) );
    hsRough = clamp( A.a, 0.3, 1.0 ); vec2 nn = N * 2.0 - 1.0; hsN = normalize( vec3( nn, sqrt( max( 0.05, 1.0 - dot( nn, nn ) ) ) ) ); hsAo = clamp( 0.7 + lum, 0.0, 1.0 );
  }` }; };
