// Leaves that stay on the tree with distance (Dec 22, the far-scenery round).
// Leaf pictures are cut out with a threshold (alphaTest). Further away the graphics card reads smaller, averaged copies
// of the picture (mip levels), where a leaf's solid edge has been mixed with the empty space beside it, so fewer pixels
// pass the threshold: measured with tools/headless/bench_trees.mjs, a tree at 149 m kept only 17-63 % of what it
// showed at 15 m, and bright cloud showed through the bare crown, which reads as cloud in front of the tree.
// The fix is the one from Castano ("Computing Alpha Mipmaps", 2010) in the cheap form Golus gives ("Anti-aliased Alpha
// Test: The Esoteric Alpha To Coverage"): raise the alpha by the mip level before the cut, and centre the soft edge
// on the threshold (three.js starts it there, which shaves half a pixel off every leaf).
//   k: how much alpha gains per mip level; per picture, measured (trees.json leafK, cardK)
import * as THREE from 'three';

export const LEAF_K = 0.25;    // Golus' value, for pictures with none of their own

const CUT = /* glsl */`
#ifdef USE_ALPHATEST
{
  vec2 lcT = vMapUv * vec2( textureSize( map, 0 ) ), lcX = dFdx( lcT ), lcY = dFdy( lcT );
  float lcMip = max( 0.0, 0.5 * log2( max( max( dot( lcX, lcX ), dot( lcY, lcY ) ), 1e-8 ) ) );
  diffuseColor.a *= 1.0 + lcMip * ( vMapUv.y < leafFar.x ? leafFar.y : leafK );
  #ifdef PG_FACING
  // a leafy branch end seen along its edge is only streaks: it fades out, and the one that crosses it takes over
  { vec3 e = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ); diffuseColor.a *= smoothstep( 0.10, 0.40, abs( dot( e, normalize( vViewPosition ) ) ) ); }
  #endif
  // A small copy of a picture full of gaps (Dec 25, "make the trees real"): the leaves and the gaps between them have run together into one even patch,
  // which from the road looked like a big flat paddle. So the patch is broken up again into specks of leaf and shade about two pixels wide, fixed on the
  // branch end itself: a patch that is 70 % leaf keeps 7 specks of 10. Two sizes of speck cross over as the tree comes nearer, so none of them jumps.
  float lcSolid = diffuseColor.a, lcOn = 0.0;
  #ifdef PG_SPECKS
  { float o = max( 0.0, lcMip ) + ( vMapUv.y < leafFar.x ? PG_SPECKS - 0.6 : PG_SPECKS ), o0 = floor( o ), of = o - o0; vec2 c0 = lcT / exp2( o0 );
    c0 *= leafGrain; float g = mix( lcGrain( c0, o0 ), lcGrain( c0 * 0.5, o0 + 1.0 ), smoothstep( 0.15, 0.85, of ) ); 
    #ifdef PG_CARD
    lcOn = leafSoft * smoothstep( 0.0, 0.10, 1.0 - diffuseColor.r / max( diffuseColor.g, 1e-4 ) );      // (a whole tree on one card has no leaf of its own to show at any size; its stem stays whole: wood is redder than it is green)
    #ifndef ALPHA_TO_COVERAGE
    lcOn *= 0.3;      // (Lite has no half covered points: there, holes a point wide turn a far ridge of trees into a sieve)
    #endif
    #else
    lcOn = leafSoft * smoothstep( 0.4, 2.2, lcMip );
    #endif
        lcSolid = clamp( ( diffuseColor.a - 0.06 - 0.88 * g ) * 3.6 + 0.5, 0.0, 1.0 ) * smoothstep( 0.02, 0.16, diffuseColor.a ); diffuseColor.rgb *= mix( 1.0, 1.42 - 0.84 * g, lcOn ); }
  #endif
  #ifdef ALPHA_TO_COVERAGE
  { float sharp = clamp( ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 1e-4 ) + 0.5, 0.0, 1.0 ); diffuseColor.a = mix( sharp, lcSolid, lcOn ); }
  if ( diffuseColor.a <= 0.0 ) discard;
  #else
  if ( mix( diffuseColor.a, lcSolid - 0.5 + alphaTest, lcOn ) < alphaTest ) discard;
  #endif
}
#endif`;

// a smooth random field over the picture's own points (value noise, one new value a cell)
const GRAIN = /* glsl */`
float lcH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float lcGrain( vec2 p, float o ) { p += o * 17.0; vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float g = mix( mix( lcH( i ), lcH( i + vec2( 1, 0 ) ), f.x ), mix( lcH( i + vec2( 0, 1 ) ), lcH( i + vec2( 1, 1 ) ), f.x ), f.y ); return clamp( ( g - 0.5 ) * 1.5 + 0.5, 0.0, 1.0 ); }
`;

// call from a material's onBeforeCompile
//   specks: size of a far leaf speck, in powers of two of a pixel
//   grain: how the specks are drawn out, across and along the branch end (needles: long thin ones)
//   far: below this height on the sheet lie the boughs that hang on trees further off (trees2/sprays.py), and their own k: they are drawn with their gaps, which must stay
//   soft (0 to 1): how far a distant leaf picture may show its gaps as part-covered pixels (the trees' own, full of small gaps)
export function keepLeaves(sh, k = LEAF_K, soft = 0, specks = 1.0, grain = [1, 1], far = [-1, 0]) {
  sh.uniforms.leafK = { value: k }; sh.uniforms.leafSoft = { value: soft }; sh.uniforms.leafFar = { value: new THREE.Vector2(...far) }; sh.uniforms.leafGrain = { value: new THREE.Vector2(...grain) };
  sh.fragmentShader = (soft > 0 ? '#define PG_SPECKS ' + specks.toFixed(2) + '\n' : '') + 'uniform float leafK; uniform float leafSoft; uniform vec2 leafGrain; uniform vec2 leafFar;\n' + GRAIN + sh.fragmentShader.replace('#include <alphatest_fragment>', CUT);
}
// for a material with no shader change of its own (keeps the haze's hook, light.js)
export function leafMaterial(m, k = LEAF_K) {
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); keepLeaves(sh, k); };
  m.customProgramCacheKey = () => 'pg-leafcut';
}
