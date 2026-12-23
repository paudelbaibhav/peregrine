// How damage looks on a surface: paint scraped to the primer and the bare metal, flaked off along the folds, scuffed plastic, and the
// web of cracks in a windscreen. Pieces of shader that carlook.js puts into the shaders the car has anyway: no shader more, no picture.
// Each point of a bent mesh carries aDamage (damageview.js): x how much it was scraped, y how sharply it is folded, z what is under the
// paint (0 metal, 1 plastic). A mesh without it reads 0 and looks as it always did.
import * as THREE from 'three';

export const damageU = { uCracks: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } };     // a crack's middle (the body's frame) and how far it has run (0..1)

export const DAMAGE_VERT = { pars: 'attribute vec4 aDamage; varying vec3 vDamage;\n', main: '\n vDamage = aDamage.xyz;' };
export const DAMAGE_PARS = 'varying vec3 vDamage; float vScraped = 0.0, vBare = 0.0;\n';
// after the colour is known, before the dirt. Needs vCarP and clNoise
export const DAMAGE_COLOUR = /* glsl */`
  if ( vDamage.x + vDamage.y > 0.004 ) {
    // scratches run along the car; how deep a place is scraped decides how many of them there are, until they are one bare field
    float line = clNoise( vec3( vCarP.x * 1.7, vCarP.y * 38.0, vCarP.z * 9.0 ) ) * 0.45 + clNoise( vec3( vCarP.x * 5.0, vCarP.y * 190.0, vCarP.z * 60.0 ) ) * 0.35 + clNoise( vec3( vCarP.x * 14.0, vCarP.y * 620.0, vCarP.z * 300.0 ) ) * 0.20;
    float spot = clNoise( vCarP * 31.0 ) * 0.6 + clNoise( vCarP * 87.0 ) * 0.4, s = vDamage.x;
    float coat = smoothstep( 0.0, 0.10, s * 1.2 - 0.78 * line - 0.20 * spot + 0.03 ), metal = smoothstep( 0.0, 0.10, s * 1.2 - 0.80 * line - 0.24 * spot - 0.10 );
    float fold = smoothstep( 0.35, 1.0, vDamage.y ), flake = smoothstep( 0.0, 0.05, fold * 0.36 - spot * 0.75 );      // paint cracks off where the sheet is folded
    coat = max( coat, flake ); metal = max( metal, flake * smoothstep( 0.3, 0.6, spot + fold * 0.3 ) );
    vec3 under = mix( vec3( 0.21, 0.205, 0.20 ), vec3( 0.055 ), vDamage.z ), bare = mix( vec3( 0.40, 0.41, 0.43 ), vec3( 0.12 ), vDamage.z );
    diffuseColor.rgb = mix( mix( diffuseColor.rgb * ( 1.0 - 0.25 * fold ), under, coat ), bare * ( 0.75 + 0.4 * line ), metal );
    vScraped = max( coat, metal ); vBare = metal * ( 1.0 - vDamage.z );
  }`;
export const DAMAGE_ROUGH = '\n roughnessFactor = mix( roughnessFactor, mix( 0.7, 0.42, vBare ), vScraped );';
export const DAMAGE_METAL = '\n metalnessFactor = mix( mix( metalnessFactor, 0.0, vScraped ), 0.9, vBare );';
export const DAMAGE_COAT = '\n #ifdef USE_CLEARCOAT\n material.clearcoat *= ( 1.0 - vScraped ) * ( 1.0 - 0.5 * smoothstep( 0.4, 1.0, vDamage.y ) );\n #endif';

// the windscreen: rays from the middle, broken rings between them, white crushed glass at the heart. d: along the pane, from the middle
export const CRACK_PARS = /* glsl */`uniform vec4 uCracks[ 3 ]; uniform float uCracked; varying vec3 vCarP; varying float vGlassIn;
float ckHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float ckNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ckHash( i ), ckHash( i + vec2( 1, 0 ) ), f.x ), mix( ckHash( i + vec2( 0, 1 ) ), ckHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 ckWeb( vec2 d, float big, float seed ) {      // x: the line, y: crushed glass, z: which splinter
  float r = length( d ) + 1e-4, px = fwidth( r ) + 2e-4, R = 0.10 + 1.05 * big, a = atan( d.y, d.x ) / 6.28318 + 0.5 + 0.012 * ( abs( ckNoise( d * 5.0 + seed ) - 0.5 ) * 2.0 - 0.5 ) * smoothstep( 0.0, 0.3, r );
  const float N = 17.0; float k = a * N, i = floor( k ), line = 0.0;
  for ( float j = - 1.0; j < 2.0; j ++ ) { float n = mod( i + j, N ), at = i + j + 0.5 + 0.8 * ( ckHash( vec2( n, seed ) ) - 0.5 ), off = abs( k - at ) / N * 6.28318 * r, run = R * ( 0.35 + 0.65 * ckHash( vec2( n, seed + 7.0 ) ) );
    line = max( line, ( 1.0 - smoothstep( 0.0002, 0.0004 + 0.85 * px, off ) ) * ( 1.0 - smoothstep( run * 0.85, run, r ) ) ); }
  float ring = 0.0, q = pow( r / 0.028, 0.72 ), c = floor( q + 0.6 * ckHash( vec2( i, seed + 3.0 ) ) ), rr = 0.028 * pow( max( 0.0, c - 0.6 * ckHash( vec2( i, seed + 3.0 ) ) + 0.5 ), 1.0 / 0.72 ) * ( 1.0 + ( fract( k ) - 0.5 ) * 0.5 * ( ckHash( vec2( i + c, seed + 9.0 ) ) - 0.5 ) - 0.03 * ( 1.0 - 4.0 * ( fract( k ) - 0.5 ) * ( fract( k ) - 0.5 ) ) );
  ring = ( 1.0 - smoothstep( 0.0002, 0.0004 + 0.8 * px, abs( r - rr ) ) ) * step( ckHash( vec2( i * 3.1 + c, seed ) ), 0.56 - 0.3 * smoothstep( 0.1, 0.5 * R, r ) ) * smoothstep( 0.03, 0.05, r ) * ( 1.0 - smoothstep( 0.30 * R, 0.62 * R, r ) );
  float heart = ( 1.0 - smoothstep( 0.008, 0.045 + 0.07 * big, r * ( 0.7 + 0.6 * ckNoise( d * 40.0 ) ) ) ) * ( 0.35 + 0.65 * ckNoise( d * 300.0 ) );
  return vec3( max( line, ring ), heart, ckHash( vec2( i, c + seed ) ) * step( r, 0.6 * R ) );
}
float ckLine = 0.0, ckShard = 0.0;
`;
export const CRACK_COLOUR = /* glsl */`
  if ( uCracked > 0.5 ) {
  for ( int i = 0; i < 3; i ++ ) if ( uCracks[ i ].w > 0.0 ) {
    vec3 w = ckWeb( vec2( vCarP.z - uCracks[ i ].z, length( vCarP.xy - vec2( uCracks[ i ].x, uCracks[ i ].y ) ) * sign( vCarP.y - uCracks[ i ].y ) ), uCracks[ i ].w, float( i ) * 5.3 + 1.0 );
    ckLine = max( ckLine, max( w.x * ( 0.5 + 0.5 * w.z ), w.y * 0.95 ) ); ckShard = max( ckShard, w.z );
  }
  diffuseColor = mix( diffuseColor, vec4( vec3( 0.80, 0.86, 0.85 ), 0.9 ), ckLine ); if ( vGlassIn > 0.5 ) diffuseColor.a = ckLine * 0.86 + 0.05 * ckShard; else diffuseColor.a += 0.06 * ckShard;
  }`;
export const CRACK_ROUGH = '\n roughnessFactor = mix( roughnessFactor, 0.55, ckLine );';
// (from the seat the cracks are lit by the daylight behind them, not by the dark cabin)
export const CRACK_NORMAL = '\n if ( uCracked * vGlassIn > 0.5 ) normal = - normal; if ( ckShard > 0.0 ) normal = normalize( normal + ( vec3( fract( ckShard * 7.3 ), fract( ckShard * 13.7 ), fract( ckShard * 29.1 ) ) - 0.5 ) * 0.09 );';
