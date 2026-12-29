// Lite draws straight to the screen (quality.js `direct`): no half-float picture, no bloom, blur, smoothing or final pass, which together are five or six more
// looks at every pixel and 40 to 100 MB of pictures the size of the screen. The film look then has to come out of the materials themselves: exposure and AgX
// do already (three.js), and the colours the player picked (post.js GRADES, from a few numbers) are added here, right after them.
import * as THREE from 'three';
import { hazeUniforms } from './light.js';
import { DIRECT } from './scenery.js';


// The water, its spray and the smoke hand their colour over already thinned by how see-through they are, which is right while light is still light. On the screen's own scale it
// is not (half the light is three quarters of the brightness): they would glow. So they are brought to full strength first, given the film look, and thinned after it.
export const SOLID_FIRST = DIRECT ? '\n#ifdef TONE_MAPPING\n  gl_FragColor.rgb /= max( gl_FragColor.a, 0.004 );\n#endif\n' : '';      // (goes in right before the tone mapping, with the define PG_SEE_THROUGH)
const U = { pgGradeA: { value: new THREE.Vector4(0, 0.5, 1, 0) }, pgGradeB: { value: new THREE.Vector4(0, 0, 1, 0) }, pgGradeC: { value: new THREE.Vector4(0, 0, 0, 0) } };      // contrast (0: none of it), pivot, colour, lift; warm, cool, gain; the curve's five numbers in C and B.w
export function installDirect() {
  Object.assign(hazeUniforms, U);                        // (light.js hands these to every material; one that never gets them has 0 for its contrast, and stays as it is)
  THREE.ShaderChunk.colorspace_pars_fragment += `
#ifdef TONE_MAPPING
uniform vec4 pgGradeA, pgGradeB, pgGradeC;
vec3 pgCurve( vec3 v ) { return clamp( v * ( pgGradeC.x + v * ( pgGradeC.y + v * ( pgGradeC.z + v * ( pgGradeC.w + v * pgGradeB.w ) ) ) ), 0.0, 1.0 ); }
vec3 pgGrade( vec3 c ) {      // post.js gradeColour
  if ( pgGradeC.x > 0.0 ) { float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), f = pgCurve( vec3( l ) ).x / max( l, 0.004 ); c = 0.55 * pgCurve( c ) + 0.45 * min( vec3( 1.0 ), c * f ); }
  c = ( c - pgGradeA.y ) * pgGradeA.x + pgGradeA.y; float y = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), hi = smoothstep( 0.45, 0.95, y ), lo = 1.0 - smoothstep( 0.05, 0.45, y );
  c = y + ( c - y ) * pgGradeA.z; c += vec3( pgGradeB.x * hi - pgGradeB.y * lo * 0.5, pgGradeB.x * hi * 0.45, pgGradeB.y * lo - pgGradeB.x * hi * 0.6 );
  return clamp( pgGradeA.w + c * ( pgGradeB.z - pgGradeA.w ), 0.0, 1.0 );
}
#endif`;
  THREE.ShaderChunk.colorspace_fragment += `
#ifdef TONE_MAPPING
  if ( pgGradeA.x > 0.0 ) gl_FragColor.rgb = pgGrade( clamp( gl_FragColor.rgb, 0.0, 1.0 ) );
  #ifdef PG_SEE_THROUGH
    gl_FragColor.rgb *= clamp( gl_FragColor.a, 0.0, 1.0 );
  #endif
#endif`;
}
export function directGrade(g) { U.pgGradeA.value.set(g.contrast, g.pivot ?? 0.5, g.sat, g.lift); U.pgGradeB.value.set(g.warm, g.cool, g.gain, g.curve ? g.curve[4] : 0); if (g.curve) U.pgGradeC.value.set(g.curve[0], g.curve[1], g.curve[2], g.curve[3]); else U.pgGradeC.value.set(0, 0, 0, 0); }
