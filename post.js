// Polish, part 2: post-processing. What a camera does to the finished picture. Research and plan:
// game-map/post/PLAN.md in the project files; notes: POST_NOTES.md.
//
// The chain (order matters):
//   1. the scene is drawn into a half-float picture with 4x MSAA (light kept in real values, not yet tone-mapped);
//      leaves, grass and signs use alpha-to-coverage there, so their cut-out edges are smoothed too
//   2. bloom: the picture halved 6 times and blurred back up (Jimenez, Call of Duty: Advanced Warfare), mixed in
//      at a few percent: only things far brighter than white visibly glow
//   3. sun glare: how much of the sun is uncovered (24 depth taps round it), then a soft halo and faint lens ghosts
//   4. one final pass: motion blur (each pixel's world point re-projected with last frame's camera, shutter fixed at
//      1/120 s, the car kept sharp by a car mask), + bloom + glare, then exposure and AgX (three's own), then the
//      colour grade (a 32^3 table made here from a few numbers), vignette and grain, then sRGB to the screen.
// No library: about the size of one, and every step can be tuned here. ?post=off draws the old way.
import * as THREE from 'three';
import { wheelBlurAngle } from './wheelblur.js';

export const POST = {
  msaa: 4,
  bloom: { levels: 6, strength: 0.045, clamp: 16 },   // strength: share mixed in; clamp: brightest value it takes (after exposure)
  glare: { halo: 16, haloSize: 0.017, wide: 1.6, wideSize: 0.085, ghosts: 0.03 },   // after exposure: 1 = white
  // motion blur: shutter time (s), samples, longest streak (share of screen width). Like Forza Horizon 6's Short / Long
  // setting: long = 1/50 s, the film look (movie cameras shoot 1/48-1/50 s); short = 1/120 s, the sharper video look (the start since Dec 22)
  blur: { on: true, mode: 'short', shutter: 1 / 120, samples: 14, maxShare: 0.06, wheelSamples: 16, wheelMaxAngle: 2.5 },
  vignette: 0.09,     // corner darkening
  grain: 0.012,       // noise strength (mostly to stop banding in the sky)
  heat: 1.4,          // heat shimmer far down the road: pixels of wobble at most (0 = off)
  grade: 3,           // 0 neutral, 1 clear Himalayan day, 2 warm postcard, 3 soft film (his pick, Dec 20), 4 mountain contrast
  // light shafts (the whole-map plan's look pass, from the Strada study): where the sun is low behind trees or a ridge,
  // the sky seen along each pixel's line toward the sun lights the haze (Mitchell, GPU Gems 3 ch. 13, screen-space light
  // scattering, on the depth buffer). H turns them off and on.
  shafts: { on: true, k: 0.1, fall: 1.8, reach: 0.8 },
  // temporal anti-aliasing (Dec 21, his shimmer report). Each frame the camera is moved by a fraction of a pixel (a
  // Halton 2,3 pattern of 8), and the new frame is blended into the last ones re-projected to where they now sit on
  // screen, so a bump, a far stone or a ripple smaller than a pixel is averaged over many frames instead of flickering.
  // Smearing (why it was left out at first) is held off the usual way: the old picture is clipped to the colours round
  // each pixel this frame (Salvi's variance clipping in YCoCg), re-projected from the nearest depth round the pixel,
  // the car moved with its own motion (it is not still while the camera chases it), read with a sharp Catmull-Rom
  // filter, trusted less the faster the picture moves, then a light sharpening (K turns it off and on, ?taa=off).
  taa: { on: true, feedback: 0.9, moving: 0.75, sharpen: 0.2 },
  // the share of the screen's pixels (each way) the scene is drawn at (quality.js moves it); the smoothing builds the full picture
  res: 1,
};

// ---------- colour grades: each a few numbers, turned into a 32^3 table (applied after AgX, in display values) ----------
// B cycles these
export const BLUR_MODES = { long: 1 / 50, short: 1 / 120 };
export function setBlurMode(mode) {
  POST.blur.mode = mode; POST.blur.on = mode !== 'off';
  if (POST.blur.on) POST.blur.shutter = BLUR_MODES[mode];
}

export const GRADES = [
  { name: 'neutral (AgX only)', contrast: 1, sat: 1, warm: 0, cool: 0, lift: 0, gain: 1 },
  { name: 'clear Himalayan day', contrast: 1.08, sat: 1.12, warm: 0.025, cool: 0.02, lift: 0.0, gain: 1.02 },
  { name: 'warm postcard', contrast: 1.12, sat: 1.2, warm: 0.05, cool: 0.01, lift: 0.005, gain: 1.03 },
  { name: 'soft film', contrast: 0.96, sat: 0.95, warm: 0.03, cool: 0.03, lift: 0.025, gain: 0.99 },
  // the look pass (whole-map plan step 12, from the Strada study): more contrast round a low pivot so shade goes deep,
  // a cool tint in the shade, a little less colour, a stronger vignette
  { name: 'mountain contrast', contrast: 1.09, pivot: 0.345, sat: 0.94, warm: 0.02, cool: 0.045, lift: 0.0, gain: 1.0, vignette: 0.22 },
  // the plains (Dec 29): the same light as in photos of the road at Dhangadhi: shade really dark, white walls really white. curve: v -> k1 v + k2 v^2 + ... k5 v^5, before all else
  { name: 'plain daylight', contrast: 1, sat: 0.95, warm: 0.02, cool: 0.004, lift: 0.0, gain: 1.0, curve: [0.56, -2.8063, 16.068, -20.8875, 8.0656] },
];
export const curveOf = (k, v) => Math.min(1, Math.max(0, v * (k[0] + v * (k[1] + v * (k[2] + v * (k[3] + v * k[4]))))));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// one colour (display values 0..1) through a grade: contrast round mid-grey, saturation, warm highlights / cool shade
export function gradeColour(g, r, gr, b) {
  let c = [r, gr, b];
  if (g.curve) { const y = 0.2126 * r + 0.7152 * gr + 0.0722 * b, f = curveOf(g.curve, y) / Math.max(y, 0.004); c = c.map((v) => 0.55 * curveOf(g.curve, v) + 0.45 * Math.min(1, v * f)); }      // (half by the light, half by each colour: strong colours keep their own)
  const pv = g.pivot ?? 0.5;
  c = c.map((v) => (v - pv) * g.contrast + pv);                                   // contrast round mid-grey (or the grade's pivot)
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  c = c.map((v) => y + (v - y) * g.sat);                                           // saturation
  const hi = smooth(0.45, 0.95, y), lo = 1 - smooth(0.05, 0.45, y);
  c[0] += g.warm * hi - g.cool * lo * 0.5; c[1] += g.warm * hi * 0.45; c[2] += -g.warm * hi * 0.6 + g.cool * lo;
  c = c.map((v) => g.lift + v * (g.gain - g.lift));                                // lift blacks, gain whites
  return c.map((v) => Math.min(1, Math.max(0, v)));
}
export function makeGradeTable(g, n = 32) {
  const data = new Uint8Array(n * n * n * 4);
  for (let bz = 0; bz < n; bz++) for (let gy = 0; gy < n; gy++) for (let rx = 0; rx < n; rx++) {
    const c = gradeColour(g, rx / (n - 1), gy / (n - 1), bz / (n - 1)), i = 4 * (rx + n * (gy + n * bz));
    data[i] = Math.round(c[0] * 255); data[i + 1] = Math.round(c[1] * 255); data[i + 2] = Math.round(c[2] * 255); data[i + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// 13-tap downsample (Jimenez 2014); the first level uses the Karis average so one bright glint can't flicker
const DOWN = `
uniform sampler2D src; uniform vec2 texel; uniform float first, exposure, clampMax;
varying vec2 vUv;
vec3 tap( vec2 o ) {
  vec3 c = texture2D( src, vUv + o * texel ).rgb;
  // a NaN or infinite pixel (one bad value from any material) must not spread: through the bloom's halvings one such
  // pixel becomes a big dark square on screen. max/min drop a NaN on most cards; isnan catches the rest
  c = min( max( c, 0.0 ), 6.0e4 ); if ( any( isnan( c ) ) ) c = vec3( 0.0 );
  if ( first > 0.5 ) { c *= exposure; float l = max( max( c.r, c.g ), c.b ); if ( l > clampMax ) c *= clampMax / l; }
  return c;
}
float kw( vec3 c ) { return 1.0 / ( 1.0 + dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ); }
void main() {
  vec3 a = tap( vec2( -2, 2 ) ), b = tap( vec2( 0, 2 ) ), c = tap( vec2( 2, 2 ) );
  vec3 d = tap( vec2( -2, 0 ) ), e = tap( vec2( 0, 0 ) ), f = tap( vec2( 2, 0 ) );
  vec3 g = tap( vec2( -2, -2 ) ), h = tap( vec2( 0, -2 ) ), i = tap( vec2( 2, -2 ) );
  vec3 j = tap( vec2( -1, 1 ) ), k = tap( vec2( 1, 1 ) ), l = tap( vec2( -1, -1 ) ), m = tap( vec2( 1, -1 ) );
  vec3 g0 = ( j + k + l + m ) * 0.25, g1 = ( a + b + d + e ) * 0.25, g2 = ( b + c + e + f ) * 0.25;
  vec3 g3 = ( d + e + g + h ) * 0.25, g4 = ( e + f + h + i ) * 0.25;
  if ( first > 0.5 ) {
    float w0 = kw( g0 ) * 0.5, w1 = kw( g1 ) * 0.125, w2 = kw( g2 ) * 0.125, w3 = kw( g3 ) * 0.125, w4 = kw( g4 ) * 0.125;
    gl_FragColor = vec4( ( g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4 ) / ( w0 + w1 + w2 + w3 + w4 ), 1.0 );
  } else gl_FragColor = vec4( g0 * 0.5 + ( g1 + g2 + g3 + g4 ) * 0.125, 1.0 );
}`;
// 3x3 tent upsample, added onto the level above
const UP = `
uniform sampler2D src, add; uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D( src, vUv + vec2( -1, 1 ) * texel ).rgb + texture2D( src, vUv + vec2( 1, 1 ) * texel ).rgb
         + texture2D( src, vUv + vec2( -1, -1 ) * texel ).rgb + texture2D( src, vUv + vec2( 1, -1 ) * texel ).rgb
         + 2.0 * ( texture2D( src, vUv + vec2( 0, 1 ) * texel ).rgb + texture2D( src, vUv + vec2( 0, -1 ) * texel ).rgb
                 + texture2D( src, vUv + vec2( -1, 0 ) * texel ).rgb + texture2D( src, vUv + vec2( 1, 0 ) * texel ).rgb )
         + 4.0 * texture2D( src, vUv ).rgb;
  gl_FragColor = vec4( s / 16.0 + texture2D( add, vUv ).rgb, 1.0 );
}`;
// how much of the sun's disc is uncovered: 24 depth taps on its disc, 1x1 result
const SUNVIS = `
uniform sampler2D tDepth, tColor; uniform vec2 sunUv, radius;
varying vec2 vUv;
void main() {
  float v = 0.0;
  for ( int i = 0; i < 24; i ++ ) {
    float a = float( i ) * 2.39996, r = sqrt( ( float( i ) + 0.5 ) / 24.0 );
    vec2 p = sunUv + vec2( cos( a ), sin( a ) ) * r * radius;
    float inside = step( 0.0, p.x ) * step( p.x, 1.0 ) * step( 0.0, p.y ) * step( p.y, 1.0 );
    // (a cloud over the sun is part of the sky, with no depth: there the disc itself is no longer blinding, sky.js)
    v += inside * step( 0.99999, texture2D( tDepth, clamp( p, 0.0, 1.0 ) ).r ) * smoothstep( 40.0, 1200.0, texture2D( tColor, clamp( p, 0.0, 1.0 ) ).g );
  }
  gl_FragColor = vec4( v / 24.0, 0.0, 0.0, 1.0 );
}`;
// temporal anti-aliasing: blend this frame into the history re-projected to this frame
const TAA = `
uniform sampler2D tCur, tHist, tDepth, tMask; uniform mat4 invViewProj, prevViewProj, carDelta;
uniform vec2 texel, cTexel, jit; uniform float histOn, feedback, moving, near, far;     // texel: this picture's; cTexel: the drawn scene's
varying vec2 vUv;
float viewZ( float d ) { return ( near * far ) / ( ( far - near ) * d - far ); }
vec3 clean( vec3 c ) { c = min( max( c, 0.0 ), 6.0e4 ); return any( isnan( c ) ) ? vec3( 0.0 ) : c; }
// compared and blended in a squashed range, so one very bright pixel can't decide (Karis, SIGGRAPH 2014)
vec3 sq( vec3 c ) { return c / ( 1.0 + max( max( c.r, c.g ), c.b ) ); }
vec3 unsq( vec3 c ) { return c / max( 1.0 - max( max( c.r, c.g ), c.b ), 1.0e-4 ); }
vec3 ycc( vec3 c ) { return vec3( 0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b ); }
vec3 rgb( vec3 y ) { return vec3( y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z ); }
vec3 cur( vec2 uv ) { return ycc( sq( clean( texture2D( tCur, uv ).rgb ) ) ); }
// the history read with a 5-tap Catmull-Rom (sharp: a bilinear read blurs a little more every frame)
vec3 history( vec2 uv ) {
  vec2 sz = 1.0 / texel, p = uv * sz, t1 = floor( p - 0.5 ) + 0.5, f = p - t1;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2, t0 = ( t1 - 1.0 ) * texel, t3 = ( t1 + 2.0 ) * texel, t12 = ( t1 + w2 / w12 ) * texel;
  vec3 c = clean( texture2D( tHist, vec2( t12.x, t0.y ) ).rgb ) * ( w12.x * w0.y )
         + clean( texture2D( tHist, vec2( t0.x, t12.y ) ).rgb ) * ( w0.x * w12.y )
         + clean( texture2D( tHist, t12 ).rgb ) * ( w12.x * w12.y )
         + clean( texture2D( tHist, vec2( t3.x, t12.y ) ).rgb ) * ( w3.x * w12.y )
         + clean( texture2D( tHist, vec2( t12.x, t3.y ) ).rgb ) * ( w12.x * w3.y );
  float wsum = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max( c / wsum, 0.0 );
}
void main() {
  // The scene is drawn a fraction of a pixel to the side each frame (jit, in its own pixels), and may be smaller than this
  // picture (Dec 22): the pixel round q holds the scene at its middle + jit. This frame's colour here is what the 3 x 3
  // nearest pixels say, weighed by how near each one's own spot is, and the nearer the nearest is, the more it counts.
  vec2 q = vUv / cTexel - jit, c = floor( q ) + 0.5, off = q - c;
  vec3 m1 = vec3( 0.0 ), m2 = vec3( 0.0 ), lo = vec3( 1e9 ), hi = vec3( -1e9 ), c0 = vec3( 0.0 ); float dmin = 1.0, ws = 0.0, wm = 0.0; vec2 duv = vUv, at0 = q * cTexel;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 o = vec2( float( x ), float( y ) ), uv = ( c + o ) * cTexel;
    vec3 s = cur( uv ); float w = exp( -6.0 * dot( o - off, o - off ) );
    c0 += s * w; ws += w; wm = max( wm, w );
    m1 += s; m2 += s * s; lo = min( lo, s ); hi = max( hi, s );
    float d = texture2D( tDepth, uv ).r;
    if ( d < dmin ) { dmin = d; duv = uv; }
  }
  c0 /= ws; m1 /= 9.0; vec3 sd = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) );
  if ( histOn < 0.5 ) { gl_FragColor = vec4( unsq( rgb( c0 ) ), 1.0 ); return; }
  // where this pixel's point was last frame: the world point under it, moved back with the car if it is the car's
  vec4 w = invViewProj * vec4( at0 * 2.0 - 1.0, dmin * 2.0 - 1.0, 1.0 ); w /= w.w;
  vec2 mk = texture2D( tMask, duv ).rg;
  if ( mk.r > 0.5 && mk.g < - viewZ( dmin ) + 0.6 ) w = carDelta * w;
  vec4 pc = prevViewProj * w;
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  if ( pc.w <= 0.0 || puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0 ) { gl_FragColor = vec4( unsq( rgb( c0 ) ), 1.0 ); return; }
  vec3 h = ycc( sq( history( puv ) ) );
  // clip the history toward the box of this frame's colours round the pixel (variance clipping, gamma 1.25)
  vec3 bmin = max( lo, m1 - 1.25 * sd ), bmax = min( hi, m1 + 1.25 * sd );
  vec3 ctr = 0.5 * ( bmin + bmax ), ext = max( 0.5 * ( bmax - bmin ), 1.0e-5 );
  vec3 v = h - ctr, a = abs( v / ext );
  float mx = max( a.x, max( a.y, a.z ) );
  if ( mx > 1.0 ) h = ctr + v / mx;
  // trust the history less when the picture moves fast (fewer frames see the same thing)
  float px = length( ( vUv - puv ) / texel );
  float fb = 1.0 - ( 1.0 - mix( feedback, moving, smoothstep( 2.0, 24.0, px ) ) ) * ( 0.05 + 1.1 * wm );
  vec3 o = mix( c0, h, fb );
  gl_FragColor = vec4( unsq( rgb( o ) ), 1.0 );
}`;
// the car mask: its distance from the camera (m), so a tree in front of the car still counts as tree
const MASK_VERT = `
#include <skinning_pars_vertex>
varying float vD; void main() { vec3 transformed = position;     // (the driver's arms move with their bones)
#include <skinbase_vertex>
#include <skinning_vertex>
vec4 v = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
v = instanceMatrix * v;      // (the traffic's cars that go your way, trafficcars.js)
#endif
v = modelViewMatrix * v; vD = -v.z; gl_Position = projectionMatrix * v; }`;
// the small things of the cabin and the lamps: whatever has a bigger part of the car close behind it (up to 0.6 m, isCar below) is "car" there already
const ON_A_PANEL = /^(Needle|Lamp|Button|Meter|Screen|Horn_Pad|Pedal|Stalk)_|^car-\w*_(Stitch|DRL|Indicator|FogBeam|HeadBeam|Reflector)/;
export const SHELL_MASK_FRAG = 'varying float vD, vWheel; void main() { gl_FragColor = vec4( 1.0, vD, floor( vWheel + 0.5 ), 1.0 ); }';      // (the car as one thing: engine/carshell.js)
const MASK_FRAG = 'uniform float wheelId; varying float vD; void main() { gl_FragColor = vec4( 1.0, vD, wheelId, 1.0 ); }';

const FINAL = `
uniform sampler2D tColor, tDepth, tBloom, tSunVis, tMask, tParts; uniform highp sampler3D tGrade;
uniform float partsOn, heatK, heatTime, sharpen; uniform vec3 camPos;
uniform mat4 invViewProj, prevViewProj; uniform vec2 texel, sunUv; uniform vec3 sunColor;
uniform float near, far, aspect, blurScale, blurMax, bloomStrength, gradeOn, vignette, grain, frame;
uniform float haloK, haloSize, wideK, wideSize, ghostK, sunFront, shaftK, shaftFall, shaftReach;
uniform mat4 viewProj; uniform vec3 wheelC[ 4 ], wheelA[ 4 ]; uniform float wheelAng[ 4 ];
varying vec2 vUv;
float viewZ( float d ) { return ( near * far ) / ( ( far - near ) * d - far ); }   // negative, metres
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
bool isCar( vec2 uv, float d ) {
  vec2 m = texture2D( tMask, uv ).rg;
  return m.r > 0.5 && m.g < - viewZ( d ) + 0.6;
}
int wheelAt( vec2 uv ) { return int( texture2D( tMask, uv ).b + 0.5 ); }
// heat shimmer (game-map/vfx/PLAN.md item 20): far down a long road the hot air bends the light, so the picture
// wobbles by a pixel or two there, rising. Only far (45 m+), only where the view skims the ground, never on the car.
vec2 heatUv( vec2 uv ) {
  if ( heatK <= 0.0 ) return uv;
  float d = texture2D( tDepth, uv ).r;
  if ( d > 0.99999 ) return uv;
  float z = - viewZ( d );
  if ( z < 40.0 ) return uv;
  vec4 w = invViewProj * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); w /= w.w;
  vec3 dir = normalize( w.xyz - camPos );
  float graze = 1.0 - smoothstep( 0.015, 0.07, - dir.y );                     // looking along the ground, not down at it
  float m = smoothstep( 45.0, 140.0, z ) * ( 1.0 - smoothstep( 500.0, 900.0, z ) ) * graze * step( 0.0, - dir.y ) * step( 0.6, camPos.y - w.y );
  if ( m <= 0.0 || isCar( uv, d ) ) return uv;
  vec2 n = vec2( sin( w.x * 1.9 + heatTime * 2.3 + sin( w.z * 1.1 + heatTime * 1.7 ) ), sin( w.z * 2.3 - heatTime * 3.1 + sin( w.x * 0.7 ) ) );
  return uv + vec2( n.x, abs( n.y ) ) * texel * heatK * m;
}
// the scene's colour, with any NaN or infinite value dropped (see the bloom's tap)
vec3 sceneAt( vec2 uv ) { vec3 c = min( max( texture2D( tColor, uv ).rgb, 0.0 ), 6.0e4 ); return any( isnan( c ) ) ? vec3( 0.0 ) : c; }
void main() {
  vec2 uv0 = heatUv( vUv );
  float d = texture2D( tDepth, uv0 ).r;
  vec3 col = sceneAt( uv0 );
  // after the temporal smoothing: a light sharpening, held inside the neighbours' range so it never rings
  if ( sharpen > 0.0 ) {
    vec3 n1 = sceneAt( uv0 + vec2( texel.x, 0.0 ) ), n2 = sceneAt( uv0 - vec2( texel.x, 0.0 ) ), n3 = sceneAt( uv0 + vec2( 0.0, texel.y ) ), n4 = sceneAt( uv0 - vec2( 0.0, texel.y ) );
    vec3 avg = 0.25 * ( n1 + n2 + n3 + n4 ), mn = min( min( n1, n2 ), min( n3, n4 ) ), mxx = max( max( n1, n2 ), max( n3, n4 ) );
    col = clamp( col + sharpen * ( col - avg ), min( mn, col ), max( mxx, col ) );
  }
  // wheel spin blur: this pixel's point on the wheel turned about the wheel's own axis through the angle the wheel
  // turns while the shutter is open (its real spin rate x shutter), each turned point looked up where it lands
  int wid = isCar( vUv, d ) ? wheelAt( vUv ) : 0;
  if ( wid > 0 ) {
    int k = wid - 1;
    float ang = wheelAng[ k ];
    if ( ang > 0.02 ) {
      vec4 w = invViewProj * vec4( vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); w /= w.w;
      vec3 a = wheelA[ k ], r = w.xyz - wheelC[ k ];
      vec3 sum = col; float n = 1.0, j = ign( gl_FragCoord.xy + frame * 3.17 ) - 0.5;
      for ( int i = 0; i < WHEEL_SAMPLES; i ++ ) {
        float th = ( ( float( i ) + 0.5 + j ) / float( WHEEL_SAMPLES ) - 0.5 ) * ang;
        float c = cos( th ), s = sin( th );
        vec3 q = r * c + cross( a, r ) * s + a * dot( a, r ) * ( 1.0 - c );     // Rodrigues: r turned by th about a
        vec4 p = viewProj * vec4( wheelC[ k ] + q, 1.0 );
        vec2 uv = p.xy / p.w * 0.5 + 0.5;
        if ( wheelAt( uv ) != wid ) continue;          // that part of the wheel is hidden (behind the arch, the body)
        sum += sceneAt( uv ); n += 1.0;
      }
      col = sum / n;
    }
  }
  // motion blur: where this pixel's world point was on screen one frame ago, scaled to the shutter
  if ( blurScale > 0.0 && ! isCar( vUv, d ) ) {
    vec4 w = invViewProj * vec4( vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); w /= w.w;
    vec4 pc = prevViewProj * w;
    vec2 vel = ( vUv - ( pc.xy / pc.w * 0.5 + 0.5 ) ) * blurScale;
    float len = length( vel * vec2( aspect, 1.0 ) );
    if ( pc.w > 0.0 && len > 0.0005 ) {
      if ( len > blurMax ) vel *= blurMax / len;
      vec3 sum = col; float n = 1.0, j = ign( gl_FragCoord.xy + frame * 5.588238 ) - 0.5;
      for ( int i = 0; i < SAMPLES; i ++ ) {
        float t = ( float( i ) + 0.5 + j ) / float( SAMPLES ) - 0.5;
        vec2 uv = vUv + vel * t;
        float ds = texture2D( tDepth, uv ).r;
        if ( isCar( uv, ds ) ) continue;              // don't smear the car into the road behind it
        sum += sceneAt( uv ); n += 1.0;
      }
      col = sum / n;
    }
  }
  // the effects' particles (particles.js), drawn after the blur so a puff never takes the road's streak
  if ( partsOn > 0.5 ) { vec4 pp = texture2D( tParts, vUv ); col = col * ( 1.0 - pp.a ) + pp.rgb; }
  // bloom (built after exposure, so back to scene values) and the sun's glare
  vec3 bl = min( max( texture2D( tBloom, vUv ).rgb, 0.0 ), 6.0e4 ); if ( any( isnan( bl ) ) ) bl = vec3( 0.0 );
  col = mix( col, bl / ( float( LEVELS ) * toneMappingExposure ), bloomStrength );
  float vis = texture2D( tSunVis, vec2( 0.5 ) ).r * sunFront;
  if ( vis > 0.0 ) {
    vec2 q = ( vUv - sunUv ) * vec2( aspect, 1.0 );
    float r = length( q );
    vec3 g = sunColor * ( haloK * exp( - r / haloSize ) + wideK * exp( - r / wideSize ) );
    vec2 axis = vec2( 0.5 ) - sunUv;                 // ghosts along the line through the middle of the lens
    for ( int i = 0; i < 3; i ++ ) {
      float k = float( i ) == 0.0 ? 0.55 : float( i ) == 1.0 ? 1.25 : 1.8;
      float sz = float( i ) == 0.0 ? 0.035 : float( i ) == 1.0 ? 0.06 : 0.022;
      float rr = length( ( vUv - ( sunUv + axis * k ) ) * vec2( aspect, 1.0 ) );
      vec3 tint = float( i ) == 1.0 ? vec3( 0.55, 0.8, 1.0 ) : vec3( 1.0, 0.85, 0.6 );
      g += tint * ghostK * smoothstep( sz, sz * 0.7, rr );
    }
    col += g * vis / toneMappingExposure;
  }
  // light shafts: how much open sky this pixel's line toward the sun crosses (sky = nothing in the depth buffer)
  if ( shaftK > 0.0 && sunFront > 0.0 ) {
    vec2 dir = ( sunUv - vUv ) * shaftReach;
    float j = ign( gl_FragCoord.xy + frame * 1.73 ), acc = 0.0;
    for ( int i = 0; i < 20; i ++ ) {
      float t = ( float( i ) + j ) / 20.0;
      vec2 uv = vUv + dir * t;
      if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) break;
      acc += step( 0.99999, texture2D( tDepth, uv ).r ) * ( 1.0 - t );
    }
    float r = length( ( vUv - sunUv ) * vec2( aspect, 1.0 ) );
    col += sunColor * shaftK * ( acc / 10.0 ) * exp( - r * shaftFall ) * sunFront / toneMappingExposure;
  }
  // exposure + AgX (three's), then display values, the grade, vignette, grain
  col = AgXToneMapping( col );
  col = sRGBTransferOETF( vec4( col, 1.0 ) ).rgb;
  if ( gradeOn > 0.5 ) col = texture( tGrade, col * ( 31.0 / 32.0 ) + 0.5 / 32.0 ).rgb;
  vec2 v = ( vUv - 0.5 ) * vec2( aspect, 1.0 ) / length( vec2( aspect, 1.0 ) * 0.5 );
  float c2 = 1.0 / ( 1.0 + dot( v, v ) * 0.6 );
  col *= 1.0 - vignette * ( 1.0 - c2 * c2 ) / 0.61;          // exactly vignette darker in the corners
  float nz = ign( gl_FragCoord.xy + vec2( frame * 7.13, frame * 3.71 ) ) + ign( gl_FragCoord.yx * 1.31 + frame * 11.3 ) - 1.0;
  col += nz * grain * ( 0.35 + 0.65 * ( 1.0 - dot( col, vec3( 0.3333 ) ) ) );
  gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
}`;

// the size the scene is drawn at, in pixels
export function sceneSize(renderer, out) { renderer.getDrawingBufferSize(out); if (POST.res < 0.999) out.set(Math.max(1, Math.round(out.x * POST.res)), Math.max(1, Math.round(out.y * POST.res))); return out; }

export function createPost(renderer, { light } = {}) {
  const size = new THREE.Vector2(), draw2 = new THREE.Vector2();       // the screen's, and the drawn scene's
  const hdr = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, samples: POST.msaa, depthBuffer: true,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const down = [], up = [];
  for (let i = 0; i < POST.bloom.levels; i++) { down.push(rt(1, 1)); up.push(rt(1, 1)); }
  const sunRT = rt(1, 1);
  const taaRT = [rt(1, 1), rt(1, 1)]; let taaIdx = 0, taaHave = false;
  const partsRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let parts = null, heatTime = 0;
  const maskRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const maskMat = new THREE.ShaderMaterial({ vertexShader: MASK_VERT, fragmentShader: MASK_FRAG, uniforms: { wheelId: { value: 0 } } });
  const maskCam = new THREE.PerspectiveCamera();

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
  const taaMat = mat(TAA, { tCur: { value: hdr.texture }, tHist: { value: null }, tDepth: { value: hdr.depthTexture }, tMask: { value: null },
    invViewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: new THREE.Matrix4() }, carDelta: { value: new THREE.Matrix4() },
    texel: { value: new THREE.Vector2() }, cTexel: { value: new THREE.Vector2() }, jit: { value: new THREE.Vector2() }, histOn: { value: 0 }, feedback: { value: POST.taa.feedback }, moving: { value: POST.taa.moving }, near: { value: 0.1 }, far: { value: 1000 } });
  const downMat = mat(DOWN, { src: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 }, exposure: { value: 1 }, clampMax: { value: POST.bloom.clamp } });
  const upMat = mat(UP, { src: { value: null }, add: { value: null }, texel: { value: new THREE.Vector2() } });
  const sunMat = mat(SUNVIS, { tDepth: { value: hdr.depthTexture }, tColor: { value: hdr.texture }, sunUv: { value: new THREE.Vector2() }, radius: { value: new THREE.Vector2() } });
  const grades = GRADES.map((g) => makeGradeTable(g));
  const finalMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false,
    toneMapped: true,                // three then supplies AgXToneMapping and toneMappingExposure (we call it ourselves)
    defines: { SAMPLES: POST.blur.samples, LEVELS: POST.bloom.levels, WHEEL_SAMPLES: POST.blur.wheelSamples },
    uniforms: {
      tColor: { value: hdr.texture }, tDepth: { value: hdr.depthTexture }, tBloom: { value: null }, tSunVis: { value: sunRT.texture },
      tMask: { value: maskRT.texture }, tGrade: { value: grades[POST.grade] },
      invViewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: new THREE.Matrix4() },
      texel: { value: new THREE.Vector2() }, sunUv: { value: new THREE.Vector2() }, sunColor: { value: new THREE.Color(1, 1, 1) },
      near: { value: 0.1 }, far: { value: 1000 }, aspect: { value: 1 }, blurScale: { value: 0 }, blurMax: { value: POST.blur.maxShare },
      bloomStrength: { value: POST.bloom.strength }, gradeOn: { value: 1 }, vignette: { value: POST.vignette }, grain: { value: POST.grain },
      shaftK: { value: 0 }, shaftFall: { value: POST.shafts.fall }, shaftReach: { value: POST.shafts.reach },
      viewProj: { value: new THREE.Matrix4() },
      wheelC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, wheelA: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) },
      wheelAng: { value: [0, 0, 0, 0] },
      tParts: { value: null }, partsOn: { value: 0 }, sharpen: { value: 0 }, heatK: { value: 0 }, heatTime: { value: 0 }, camPos: { value: new THREE.Vector3() },
      frame: { value: 0 }, haloK: { value: 0 }, haloSize: { value: 0 }, wideK: { value: 0 }, wideSize: { value: 0 }, ghostK: { value: 0 }, sunFront: { value: 0 },
    },
  });
  const draw = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };

  let car = null, frame = 0, havePrev = false, havePrevTaa = false;
  // the sub-pixel camera shift for the temporal anti-aliasing (Halton 2, 3; 8 positions, 16 when the scene is drawn smaller)
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const JIT = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
  let jitIdx = 0, jittered = null; const jitVP = new THREE.Matrix4();
  const carPrev = new THREE.Matrix4(), carInv = new THREE.Matrix4(), carDelta = new THREE.Matrix4(); let carHave = false;
  const taaOn = () => POST.taa.on;
  // call before anything draws this frame's scene (the AO pass too, so its depth matches)
  function jitter(camera) {
    if (!taaOn() || jittered) return;
    sceneSize(renderer, draw2);
    const [jx, jy] = JIT[jitIdx = (jitIdx + 1) % (POST.res < 0.999 ? 16 : 8)];
    jittered = { cam: camera, e8: camera.projectionMatrix.elements[8], e9: camera.projectionMatrix.elements[9] };
    camera.projectionMatrix.elements[8] += 2 * jx / draw2.x; camera.projectionMatrix.elements[9] += 2 * jy / draw2.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function unjitter() {
    if (!jittered) return;
    const c = jittered.cam; c.projectionMatrix.elements[8] = jittered.e8; c.projectionMatrix.elements[9] = jittered.e9;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); jittered = null;
  }
  // The graphics card counts in 32 bits: 6 km from the middle of a province the matrices were off by a few millimetres, every picture in the same direction, and the smoothing dragged all leaves sideways with it.
  // So the shaders count from the camera: here() moves a matrix's zero there, before it is handed over
  const there = new THREE.Matrix4(), back = new THREE.Matrix4(), here = (m, camera) => m.multiply(there.makeTranslation(camera.position.x, camera.position.y, camera.position.z));
  const viewProj = new THREE.Matrix4(), prevViewProj = new THREE.Matrix4(), sunP = new THREE.Vector3(), sunDir = new THREE.Vector3(), camDir = new THREE.Vector3();
  const clearCol = new THREE.Color();

  function resize() {
    renderer.getDrawingBufferSize(size); sceneSize(renderer, draw2);
    if (hdr.width !== draw2.x || hdr.height !== draw2.y) { hdr.setSize(draw2.x, draw2.y); maskRT.setSize(draw2.x, draw2.y); }     // (the picture so far is kept: a change of res doesn't show)
    if (taaRT[0].width === size.x && taaRT[0].height === size.y) return;
    let w = size.x, h = size.y;
    for (let i = 0; i < POST.bloom.levels; i++) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); down[i].setSize(w, h); up[i].setSize(w, h); }
    taaRT[0].setSize(size.x, size.y); taaRT[1].setSize(size.x, size.y); taaHave = false;
    partsRT.setSize(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1));
  }

  // the car's meshes go on layer 5 too, so the mask can draw them alone
  // and each wheel's spinning part (Wheel_FL_Spin, ...: any car model with those nodes) is tagged 1-4 in the mask
  const WHEELS = ['FL', 'FR', 'RL', 'RR'], wheelNodes = [null, null, null, null], omega = [0, 0, 0, 0];
  // which car the mask is about (the garage shows another one than the car that is driven, ui/guest.js)
  function leadCar(model) { car = model; WHEELS.forEach((tag, i) => { wheelNodes[i] = model.getObjectByName(`Wheel_${tag}_Spin`) || null; }); carHave = false; }
  function attachCar(model) {
    leadCar(model);
    model.traverse((o) => {
      // glass is not part of the mask (Dec 22): the mask said "car" for the road seen through the windscreen, so in first person
      // the road was smoothed and blurred as if it moved with the car. What is behind the glass speaks for itself.
      if (seeThrough(o) || ON_A_PANEL.test(o.name)) return;
      o.layers.enable(5);
      if (!o.isMesh) return;
      let id = 0;
      for (let p = o; p && p !== model; p = p.parent) { const i = wheelNodes.indexOf(p); if (i >= 0) { id = i + 1; break; } }
      const before = o.onBeforeRender;
      o.onBeforeRender = function (...args) {
        if (args[4] === maskMat) { maskMat.uniforms.wheelId.value = id; maskMat.uniformsNeedUpdate = true; }
        return before.apply(this, args);
      };
    });
  }
  // the ghost of the best lap (ghostcar.js): in the mask too, so it stays as sharp as your own car, beside which it drives at nearly the same speed
  function attachGhost(mesh) { mesh.layers.enable(5); mesh.onBeforeRender = (...args) => { if (args[4] === maskMat) { maskMat.uniforms.wheelId.value = 0; maskMat.uniformsNeedUpdate = true; } }; }
  // each wheel's spin rate this frame (rad/s, from the physics: rolling, wheelspin or locked)
  function setWheelSpin(i, w) { omega[i] = w; }

  function render(scene, camera, dt) {
    resize();
    const prevTarget = renderer.getRenderTarget();
    // 1. the scene, in real light values (three tone-maps only when drawing to the screen), shifted by this frame's jitter
    jitter(camera);
    renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, camera);
    jitVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);   // (after the draw: the camera's matrices are this frame's)
    unjitter();
    const exposure = renderer.toneMappingExposure;
    // 1b. the effects' particles (particles.js) into their own half-size picture, faded against the scene's depth
    if (parts) {
      parts.setTarget({ depth: hdr.depthTexture, width: partsRT.width, height: partsRT.height, softOn: true });
      const ca = renderer.getClearAlpha(); renderer.getClearColor(clearCol);
      renderer.setRenderTarget(partsRT); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(parts.scene, camera);
      renderer.setClearColor(clearCol, ca);
    }
    // 4. the car mask (half size)
    if (car && (POST.blur.on || taaOn())) {
      maskCam.copy(camera); maskCam.layers.set(5); maskCam.layers.enable(9);
      const bg = scene.background, om = scene.overrideMaterial, sh = renderer.shadowMap.autoUpdate, fog = scene.fog;
      scene.background = null; scene.overrideMaterial = maskMat; scene.fog = null; renderer.shadowMap.autoUpdate = false;
      const ca = renderer.getClearAlpha(); renderer.getClearColor(clearCol);
      renderer.setRenderTarget(maskRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, maskCam);
      renderer.setClearColor(clearCol, ca);
      scene.background = bg; scene.overrideMaterial = om; scene.fog = fog; renderer.shadowMap.autoUpdate = sh;
    }
    // 1c. temporal anti-aliasing: this frame blended into the history, moved to where it now sits on screen
    let sceneTex = hdr.texture;
    camera.updateMatrixWorld();
    if (taaOn()) {
      const tu = taaMat.uniforms, outRT = taaRT[taaIdx], histRT = taaRT[1 - taaIdx];
      here(tu.invViewProj.value.copy(jitVP), camera).invert();
      here(tu.prevViewProj.value.copy(havePrevTaa ? prevViewProj : viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), camera);
      if (car) { car.updateMatrixWorld(); carInv.copy(car.matrixWorld).invert(); carDelta.multiplyMatrices(carHave ? carPrev : car.matrixWorld, carInv); carPrev.copy(car.matrixWorld); carHave = true; }
      else carDelta.identity();
      here(tu.carDelta.value.copy(carDelta), camera).premultiply(back.makeTranslation(-camera.position.x, -camera.position.y, -camera.position.z)); tu.tMask.value = maskRT.texture; tu.tHist.value = histRT.texture;
      tu.histOn.value = taaHave ? 1 : 0; tu.texel.value.set(1 / size.x, 1 / size.y); tu.cTexel.value.set(1 / hdr.width, 1 / hdr.height); tu.jit.value.set(...JIT[jitIdx]);
      tu.feedback.value = POST.taa.feedback; tu.moving.value = POST.taa.moving; tu.near.value = camera.near; tu.far.value = camera.far;
      draw(taaMat, outRT); sceneTex = outRT.texture; taaIdx = 1 - taaIdx; taaHave = true;
    }
    // 2. bloom
    let src = sceneTex;
    for (let i = 0; i < POST.bloom.levels; i++) {
      const u = downMat.uniforms;
      u.src.value = src; u.texel.value.set(1 / (i === 0 ? size.x : down[i - 1].width), 1 / (i === 0 ? size.y : down[i - 1].height));
      u.first.value = i === 0 ? 1 : 0; u.exposure.value = exposure; u.clampMax.value = POST.bloom.clamp;
      draw(downMat, down[i]); src = down[i].texture;
    }
    let acc = down[POST.bloom.levels - 1].texture;
    for (let i = POST.bloom.levels - 2; i >= 0; i--) {
      const u = upMat.uniforms, from = i + 1 === POST.bloom.levels - 1 ? down[i + 1] : up[i + 1];
      u.src.value = acc; u.add.value = down[i].texture; u.texel.value.set(1 / from.width, 1 / from.height);
      draw(upMat, up[i]); acc = up[i].texture;
    }
    // 3. the sun: where it is on screen, how much of it is uncovered
    const fu = finalMat.uniforms;
    let sunFront = 0;
    if (light && light.state) {
      sunDir.fromArray(light.state.dir).normalize();
      sunP.copy(sunDir).multiplyScalar(50000).add(camera.position).project(camera);
      const toSun = sunDir.dot(camera.getWorldDirection(camDir));
      sunFront = toSun > 0 ? Math.min(1, toSun * 4) : 0;
      sunMat.uniforms.sunUv.value.set(sunP.x * 0.5 + 0.5, sunP.y * 0.5 + 0.5);
      const rad = Math.tan(0.0047) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.5;   // sun disc radius, share of screen height
      sunMat.uniforms.radius.value.set(rad / camera.aspect * 0.8, rad * 0.8);
      draw(sunMat, sunRT);      // (a 24-sample pass on one pixel: always, or its shader was first built the first time you faced the sun, on the climb)
      fu.sunColor.value.copy(light.sun.color); if (light.glare != null) fu.sunColor.value.multiplyScalar(light.glare);      // (behind cloud, fog and at night the sun does not dazzle: climate/flow.js)
    }
    // 5. the final pass to the screen
    camera.updateMatrixWorld();
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    here(fu.invViewProj.value.copy(viewProj), camera).invert();
    here(fu.prevViewProj.value.copy(havePrev ? prevViewProj : viewProj), camera);
    fu.blurScale.value = POST.blur.on && havePrev && dt > 0 ? Math.min(4, POST.blur.shutter / dt) : 0;   // frame's motion -> shutter's motion
    fu.blurMax.value = POST.blur.maxShare;
    here(fu.viewProj.value.copy(viewProj), camera);
    for (let i = 0; i < 4; i++) {
      const nd = wheelNodes[i];
      fu.wheelAng.value[i] = nd ? wheelBlurAngle(omega[i], POST.blur.shutter, POST.blur.wheelMaxAngle, POST.blur.on) : 0;
      if (!nd) continue;
      nd.updateWorldMatrix(true, false);
      fu.wheelC.value[i].setFromMatrixPosition(nd.matrixWorld).sub(camera.position);
      fu.wheelA.value[i].setFromMatrixColumn(nd.matrixWorld, 2).normalize();   // it spins about its own z (main.js)
    }
    fu.tBloom.value = acc; fu.bloomStrength.value = POST.bloom.strength;
    fu.texel.value.set(1 / size.x, 1 / size.y);
    fu.sunUv.value.copy(sunMat.uniforms.sunUv.value); fu.sunFront.value = sunFront;
    fu.haloK.value = POST.glare.halo; fu.haloSize.value = POST.glare.haloSize; fu.wideK.value = POST.glare.wide;
    fu.wideSize.value = POST.glare.wideSize; fu.ghostK.value = POST.glare.ghosts;
    fu.near.value = camera.near; fu.far.value = camera.far; fu.aspect.value = camera.aspect;
    fu.tGrade.value = grades[POST.grade] || grades[0]; fu.gradeOn.value = POST.grade > 0 ? 1 : 0;
    fu.tParts.value = partsRT.texture; fu.partsOn.value = parts ? 1 : 0;
    fu.tColor.value = sceneTex; fu.sharpen.value = taaOn() ? POST.taa.sharpen : 0;
    heatTime += dt || 0; fu.heatTime.value = heatTime; fu.heatK.value = POST.heat; fu.camPos.value.set(0, 0, 0);
    fu.vignette.value = GRADES[POST.grade]?.vignette ?? POST.vignette; fu.grain.value = POST.grain;
    fu.shaftK.value = POST.shafts.on ? POST.shafts.k : 0; fu.frame.value = frame++ % 64;
    draw(finalMat, null);
    renderer.setRenderTarget(prevTarget);
    prevViewProj.copy(viewProj); havePrev = true; havePrevTaa = true;
  }
  // a jump (snapshot, reset): no blur on the next frame, and the smoothing starts over
  function cut() { havePrev = false; havePrevTaa = false; taaHave = false; carHave = false; }
  // only the motion blur (a still snapshot keeps its smoothing history)
  function cutBlur() { havePrev = false; }
  // the effects' particles (particles.js): drawn by post into their own picture
  function setParticles(p) { parts = p; }
  const wheelOf = (o) => { for (let p = o; p && p !== car; p = p.parent) { const i = wheelNodes.indexOf(p); if (i >= 0) return i + 1; } return 0; };
  return { render, attachCar, leadCar, wheelOf, attachGhost, setWheelSpin, cut, cutBlur, jitter, hdr, setParticles, gradeName: () => GRADES[POST.grade].name };
}

// leaves, grass and signs: smooth their cut-out edges with the picture's MSAA
// a mesh you look through: glass, lamp lenses
export const seeThrough = (o) => !!o.isMesh && [].concat(o.material).every((m) => m.transparent);

export function useAlphaToCoverage(scene) {
  scene.traverse((o) => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) if (m.alphaTest > 0 && !m.alphaToCoverage) { m.alphaToCoverage = true; m.needsUpdate = true; }
  });
}
