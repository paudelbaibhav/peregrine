// The dark under whatever stands on the road (province/life.js draws it: a soft card under each thing, vehicle and walker). Under the sun it is small and the shadow does the rest; under a grey sky,
// in fog and at dusk there is no shadow, so it reaches further out and is deeper, as the sky is shut out all round (Dec 29). In fog it goes with the distance like everything else.
import * as THREE from 'three';
import { CLIMATE, HAZE_GLSL } from '../sky.js';
import { DIRECT } from '../scenery.js';
import { hazeUniforms } from '../light.js';
export const GREY = { value: 0 };      // 0: the sun is out, 1: no sun at all (climate/index.js)
export function deepUnder(sh) {      // -> true when it has done the work
  if (!CLIMATE) return false; Object.assign(sh.uniforms, hazeUniforms, { uGrey: GREY });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uGrey; varying vec2 vAt, vHalf; varying float vReach, vThin;\n${HAZE_GLSL()}`).replace('#include <begin_vertex>', `#include <begin_vertex>
  vHalf = 0.5 * vec2( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ); vReach = min( 0.75, 0.75 * min( vHalf.x, vHalf.y ) * min( vHalf.x, vHalf.y ) ) * mix( 0.12, 1.0, uGrey ); transformed.xz *= ( vHalf + vReach ) / vHalf; vAt = transformed.xz * 2.0 * vHalf;
  { vec3 r = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz - cameraPosition; float d = length( r ); vThin = hazeThrough( r / d, d ).g; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGrey; varying vec2 vAt, vHalf; varying float vReach, vThin;').replace('#include <color_fragment>', `#include <color_fragment>
  { float least = min( vHalf.x, vHalf.y ), in_ = least * mix( 0.85, 0.30, smoothstep( 0.55, 0.9, least ) ), d = length( max( abs( vAt ) - vHalf + in_, 0.0 ) ) / ( vReach + in_ ); diffuseColor.a = mix( 0.62, 0.78, uGrey ) * pow( max( 0.0, 1.0 - d ), mix( 1.0, 1.7, uGrey ) ) * vThin;${DIRECT ? ' diffuseColor.a = 1.0 - pow( 1.0 - diffuseColor.a, 0.62 );' : ''} }`); return true;
}
