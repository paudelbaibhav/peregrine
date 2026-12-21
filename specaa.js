// Specular anti-aliasing (Dec 21, his shimmer report: far ground, brick paving and the water over the road sparkled
// like static). A bump or ripple smaller than a pixel can't be drawn, but its glint still lands on single pixels, and
// those flip on and off as the camera moves: that is the sparkle. The fix is the one shipped in most current engines:
// widen the highlight by exactly as much as the surface's normal changes inside one pixel, so the glint spreads into a
// soft sheen instead of popping pixel by pixel.
//   Tokuyoshi and Kaplanyan, "Improved Geometric Specular Antialiasing" (I3D 2019) / "Stable Geometric Specular
//   Antialiasing with Projected-Space NDF Filtering" (JCGT 2021): the variance of the shading normal across the pixel
//   (from its screen derivatives) is added to the squared roughness, capped.
// three.js' own version only looks at the mesh's smooth normal, before the bump maps; this one looks at the final
// normal (ground, road, house, rock and water bump maps included), so it applies to every standard material at once.
import * as THREE from 'three';

export const SPEC_AA = {
  sigma2: 0.5,     // screen-space filter width (variance of the pixel filter kernel)
  kappa: 0.22,     // most roughness^2 it may add (a glossy surface never turns matte up close)
};

const OLD = 'vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );\nfloat geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );\nmaterial.roughness = max( roughnessFactor, 0.045 );\nmaterial.roughness += geometryRoughness;\nmaterial.roughness = min( material.roughness, 1.0 );';
const NEW = `vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
{
  vec3 saDu = dFdx( normal ), saDv = dFdy( normal );
  float saVar = ${SPEC_AA.sigma2.toFixed(3)} * ( dot( saDu, saDu ) + dot( saDv, saDv ) );
  float saK = min( 2.0 * saVar, ${SPEC_AA.kappa.toFixed(3)} );
  float saR = max( roughnessFactor, 0.045 );
  material.roughness = sqrt( clamp( saR * saR + saK, 0.0, 1.0 ) );
  material.roughness = max( material.roughness, min( saR + geometryRoughness, 1.0 ) );
  material.roughness = min( material.roughness, 1.0 );
}`;

if (THREE.ShaderChunk.lights_physical_fragment.includes(OLD)) {
  THREE.ShaderChunk.lights_physical_fragment = THREE.ShaderChunk.lights_physical_fragment.replace(OLD, NEW);
} else {
  console.warn('specaa.js: three.js lights_physical_fragment changed; specular anti-aliasing not applied');
}
