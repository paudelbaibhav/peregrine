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
  diffuseColor.a *= 1.0 + lcMip * leafK;
  #ifdef ALPHA_TO_COVERAGE
  diffuseColor.a = clamp( ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 1e-4 ) + 0.5, 0.0, 1.0 );
  if ( diffuseColor.a <= 0.0 ) discard;
  #else
  if ( diffuseColor.a < alphaTest ) discard;
  #endif
}
#endif`;

// call from a material's onBeforeCompile
export function keepLeaves(sh, k = LEAF_K) {
  sh.uniforms.leafK = { value: k };
  sh.fragmentShader = 'uniform float leafK;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', CUT);
}
// for a material with no shader change of its own (keeps the haze's hook, light.js)
export function leafMaterial(m, k = LEAF_K) {
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); keepLeaves(sh, k); };
  m.customProgramCacheKey = () => 'pg-leafcut';
}
