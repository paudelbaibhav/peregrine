// Rain on everything (Dec 29): water fills the pores of a surface, so it turns darker and smoother and begins to mirror; where the ground is flat and low it stands, and every drop sends out a ring.
// One change to three.js' own surface, for every material of the land at once (the player's car brings its own: carlook.js). Darkening and gloss: Lagarde, "Water drop" 2012-13, from Lekner's
// measurements: a rough dull surface loses half to two thirds of its light when soaked, a smooth one next to none.
import * as THREE from 'three';
import { hazeUniforms } from '../light.js';
import { CLIMATE } from '../sky.js';
import { S as SCENE } from '../scenery.js';
export const wetUniforms = { pgWet: { value: new THREE.Vector4(0, 0, 0, 0) } };      // how wet, how much water stands, how hard it rains, the time (s)
if (CLIMATE) Object.assign(hazeUniforms, wetUniforms);
const LITE = SCENE.light.kind === 'lite';

export function installWet() {
  if (!CLIMATE) return; const C = THREE.ShaderChunk;
  C.fog_pars_fragment = C.fog_pars_fragment.replace(/#endif\s*$/, `
  uniform vec4 pgWet;
  float pgH2( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
  float pgN2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( pgH2( i ), pgH2( i + vec2( 1, 0 ) ), f.x ), mix( pgH2( i + vec2( 0, 1 ) ), pgH2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  #ifdef PG_PUDDLES
  #define PG_SOAKED 0.33
  // the rings that drops send out: in every cell of a hand's breadth one drop after another, each at its own time and place
  vec2 pgRings( vec2 p, float t ) {
    vec2 g = vec2( 0.0 );
    for ( int k = 0; k < ${LITE ? 1 : 3}; k ++ ) { float s = 3.6 + 1.7 * float( k ); vec2 q = p * s + float( k ) * 7.3, i = floor( q ); float h = pgH2( i + 0.5 ), u = t * ( 1.1 + 0.5 * h ) + h * 9.0, n = floor( u ), f = u - n; vec2 o = vec2( pgH2( i + n * 1.7 ), pgH2( i.yx + n * 2.3 + 4.0 ) ) * 0.5 + 0.25, d = q - i - o; float r = length( d ), w = ( r - f * 0.55 ) * 26.0; g += d / max( r, 1e-3 ) * sin( w ) * exp( - w * w * 0.16 ) * ( 1.0 - f ) * ( 1.0 - smoothstep( 0.30, 0.48, r ) ); }
    return g;
  }
  #else
  #define PG_SOAKED 0.42
  #endif
#endif`);
  if (!C.lights_physical_fragment.startsWith('PhysicalMaterial material;')) throw new Error('wet: three.js physical chunk changed');
  C.lights_physical_fragment = `
#if defined( USE_FOG ) && ! defined( WL_OWN_ENV ) && ! defined( PG_DRY )
  if ( pgWet.x > 0.004 ) {
    vec3 pgN = transformNormalByInverseViewMatrix( normal, viewMatrix ); float pgUp = smoothstep( 0.05, 0.75, pgN.y ), pgPore = ( 1.0 - metalnessFactor ) * smoothstep( 0.25, 0.75, roughnessFactor );
    #if defined( USE_ALPHATEST ) || defined( PG_FACING )
      float pgW = pgWet.x * 0.55;
    #else
      float pgW = pgWet.x * mix( 0.42, 1.0, pgUp );
    #endif
    #ifdef PG_PUDDLES
      vec2 pgP = vHazeWorld.xz; float pgFar = length( vViewPosition ), pgLow = 0.62 * pgN2( pgP * 0.23 + 11.0 ) + 0.27 * pgN2( pgP * 0.9 ) + 0.11 * pgN2( pgP * 3.7 ), pgEdge = mix( 0.95, 0.53, sqrt( clamp( pgWet.y, 0.0, 1.0 ) ) ) - pgHollow;
      float pgPud = smoothstep( pgEdge, pgEdge + 0.09, pgLow ) * smoothstep( 0.93, 0.985, normalize( vPvN ).y ) * smoothstep( 0.02, 0.2, pgWet.y ), pgFilm = max( pgPud, 0.55 * pgWet.x * smoothstep( 0.1, 0.8, pgWet.z ) );
      diffuseColor.rgb *= mix( 1.0, 0.62, pgPud );
    #endif
    float pgLum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( pgLum ), diffuseColor.rgb, 1.18 ) * PG_SOAKED, pgW * pgPore );
    float pgGloss = mix( 0.62, 0.24, pgUp );
    #ifdef PG_PUDDLES
      pgGloss = mix( pgGloss, 0.60, pgSoak );
    #endif
    roughnessFactor = mix( roughnessFactor, min( roughnessFactor, pgGloss ), pgW * ( 1.0 - 0.35 * metalnessFactor ) );
    #ifdef PG_PUDDLES
      vec3 pgFlat = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); roughnessFactor = mix( roughnessFactor, 0.045, pgPud ); normal = normalize( mix( normal, pgFlat, max( pgPud, 0.45 * pgW ) ) );
      if ( pgWet.z > 0.01 && pgFar < 30.0 ) { vec2 g = pgRings( pgP, pgWet.w ) * pgFilm * 0.16 * smoothstep( 0.0, 0.4, pgWet.z ) * ( 1.0 - smoothstep( 12.0, 30.0, pgFar ) ); normal = normalize( normal + ( viewMatrix * vec4( g.x, 0.0, g.y, 0.0 ) ).xyz ); }
    #endif
  }
#endif
` + C.lights_physical_fragment + `
#if defined( USE_FOG ) && ! defined( WL_OWN_ENV ) && ! defined( PG_DRY )
  // (water mirrors half as much as stone's own polish; and the sky that lights the land is twice as bright here as the one that is seen, light.js)
  if ( pgWet.x > 0.004 ) { float k = mix( 1.0, 0.38, pgWet.x * ( 1.0 - metalnessFactor ) ); material.specularColor *= k; material.specularColorBlended *= k; material.specularF90 *= mix( 1.0, 0.50, pgWet.x ); }
#endif`;
}
