// Polish, part 1: lighting. Everything the light layer (light.js: sun, sky, haze, tone mapping) didn't do yet:
//
//   1. shadows   -> contact-hardening soft shadows (PCSS): sharp where an object touches the ground, softer the further
//                   the shadow falls from it, from the size of the sun seen through hazy air (1 degree, sun + aureole).
//                   Past the range of the shadow maps (380 m), hills and houses still shade the land: a sun-visibility
//                   map worked out from the world height map (worldmap.js), so a valley falls into hill shadow to the horizon.
//   2. bounce    -> sky blocking + bounce light ("world AO", the top-down height-map method of Far Cry 4 / AC Unity):
//                   for each point, 6 compass directions are walked over the height map of land + houses; the sky light is
//                   cut by what stands in the way, and what stands in the way throws its own light back (brick walls
//                   red, sunlit road warm, shaded ground dim). Far hills (30 m to 1.5 km) and tree crowns come from maps
//                   worked out once per time of day.
//   3. AO        -> screen-space AO (ssao.js), applied here to the sky light and reflections only, never to sunlight.
//   4. reflect   -> a shiny surface whose reflection would point into a house or a hillside reflects that, not open sky
//                   (rough "height-map reflections"); the car and the river have their own live/captured reflections
//                   (reflect.js).
// Every number is in WL at the top. Every material gets this through three's shared shader chunks (as the haze does).
import * as THREE from 'three';
import { hazeUniforms } from './light.js';
import { AIR_TEX, AIR_SKY_GLSL, CLIMATE, C as MORE } from './sky.js';
import { S as SCENE } from './scenery.js';
import { PCF_ONE, LITE_LIGHT, liteMaps } from './litelight.js';

const LITE = SCENE.light.kind === 'lite', MID = SCENE.light.kind === 'mid';      // (scenery.js: Lite and Low light a surface with fewer readings; every other level as before)
export const WL = {
  sunAngle: 1.0,        // degrees: the sun's width seen through the valley's air, for the softness of shadows (disc 0.53 + aureole)
  blockerReach: 25,     // m: the furthest a shadow-casting object is looked for, for the softness
  minSoft: 1.2,         // shadow-map texels: the least softening, so edges never stair-step
  nearGI: [220, 320],   // m from the camera: the full per-point bounce light fades into the per-cell maps over this band
  adaptEV: 0.8,         // eye adaptation: up to this many stops brighter deep in a walled-in street (none in the open)
  adaptTime: 1.2,       // s for the eye to settle (about two thirds of the way)
};

// ---------------------------------------------------------------- shared uniforms (every material: light.js' hook)
export const wlUniforms = {
  wlOn: { value: 0 },
  wlHeight: { value: null }, wlVis: { value: null }, wlGround: { value: null },
  wlMap: { value: new THREE.Vector4(0, 0, 1, 1) },
  wlAO: { value: null }, wlAOOn: { value: 0 }, wlScreen: { value: new THREE.Vector2(1, 1) }, wlAOTexel: { value: new THREE.Vector2(1, 1) },
  wlSkyScale: { value: 1 },
  wlTunnel: { value: 0 },       // 1 while a tunnel is near the camera (else nothing asks whether a spot lies in one)
  wlLamp: { value: new THREE.Vector3(3.3, 3.05, 2.6) },      // the light its lamps throw on what stands in it
  wlAlbedo: { value: null }, wlSunDir: { value: new THREE.Vector3(0, 1, 0) }, wlSunE: { value: new THREE.Vector3() },
  wlDebug: { value: 0 },        // ?ldebug=N: 1 AO, 2 light from around (sky + bounce), 3 bounce source map, 4 sun/sky maps
  wlSunTan: { value: Math.tan(WL.sunAngle / 2 * Math.PI / 180) },
};
Object.assign(hazeUniforms, wlUniforms);

const DECL = `
#ifndef WL_DECL
#define WL_DECL
uniform float wlOn;
uniform sampler2D wlHeight;   // m above BASE: the land, raised to the roofs where houses stand (2 m cells)
uniform sampler2D wlVis;      // r sun reaches the ground, g open sky past 30 m, b sky left by tree crowns, a open sky within 30 m. Left half: as it stands;
                              // right half: without trees, for far away, where no trees are drawn (one picture: sky.js AIR_TEX says why)
uniform sampler2D wlGround;   // rgb: the light each spot throws back (radiance), 4 m cells
const float WL_TREES_TO = 900.0, WL_TREES_FROM = 650.0;   // m: trees are drawn out to 650 m (vegetation.js)
vec4 wlVisAt( vec2 uv, float dist ) {
  vec4 v = textureLod( wlVis, vec2( uv.x * 0.5, uv.y ), 0.0 );
  return dist > WL_TREES_FROM ? mix( v, textureLod( wlVis, vec2( uv.x * 0.5 + 0.5, uv.y ), 0.0 ), smoothstep( WL_TREES_FROM, WL_TREES_TO, dist ) ) : v;
}
uniform vec4 wlMap;           // west edge, south edge, 1 / width, 1 / height (m)
${AIR_TEX}
${AIR_SKY_GLSL}      // the sky alone (no ground), blurred: from the air's one picture (sky.js)
uniform sampler2D wlAO; uniform float wlAOOn; uniform vec2 wlScreen; uniform vec2 wlAOTexel;
uniform float wlSunTan;
uniform sampler2D wlAlbedo;   // colour of what stands at each spot (sqrt), a = 1 on a house
uniform vec3 wlSunDir; uniform vec3 wlSunE;
uniform float wlDebug;
vec3 wlDbg = vec3( - 1.0 );
vec2 wlUV( vec2 xz ) { return vec2( ( xz.x - wlMap.x ) * wlMap.z, ( - xz.y - wlMap.y ) * wlMap.w ); }
bool wlInMap( vec2 uv ) { return all( greaterThan( uv, vec2( 0.002 ) ) ) && all( lessThan( uv, vec2( 0.998 ) ) ); }
float wlH( vec2 xz ) { return texture( wlHeight, wlUV( xz ) ).r; }
// is this spot inside a tunnel (0..1)? Marked in the ground map's fourth number, and the land lies over it
uniform float wlTunnel; uniform vec3 wlLamp;
float wlUnder( vec3 P ) {
  if ( wlTunnel < 0.5 ) return 0.0;
  vec2 uv = wlUV( P.xz ); if ( ! wlInMap( uv ) || textureLod( wlGround, uv, 0.0 ).a > 0.5 ) return 0.0;
  return smoothstep( 1.5, 6.5, wlH( P.xz ) - P.y );
}
vec3 wlLampOn( vec3 N ) { return wlLamp * ( 0.62 + 0.38 * N.y ); }
float wlIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 wlDisk( int i, int n, float phi ) {
  float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ), th = float( i ) * 2.399963229728653 + phi;
  return vec2( cos( th ), sin( th ) ) * r;
}
#endif
`;

// ---------------------------------------------------------------- 1. shadows
{
  let S = THREE.ShaderChunk.shadowmap_pars_fragment;
  // contact-hardening soft shadows in place of the basic one-tap test (the renderer uses BasicShadowMap, so the
  // shadow map holds plain depths we can read). wlShadowM: the cascade's matrix, from which the cascade's size in
  // metres is read (an orthographic map: uv per metre = length of its first row, depth per metre = of its third).
  const basic = S.indexOf('#else\n\t\tfloat getShadow( sampler2D shadowMap');
  const basicEnd = S.indexOf('#endif', S.indexOf('return mix( 1.0, shadow, shadowIntensity );', basic)) ;
  if (basic < 0 || basicEnd < 0) throw new Error('worldlight: three.js shadow chunk changed');
  S = S.slice(0, basic) + `#else
		mat4 wlShadowM;
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			if ( inFrustum && shadowCoord.z <= 1.0 ) {
				float uvPerM = length( vec3( wlShadowM[ 0 ][ 0 ], wlShadowM[ 1 ][ 0 ], wlShadowM[ 2 ][ 0 ] ) );
				float zPerM = length( vec3( wlShadowM[ 0 ][ 2 ], wlShadowM[ 1 ][ 2 ], wlShadowM[ 2 ][ 2 ] ) );
				float texel = 1.0 / shadowMapSize.x;
				float phi = wlIGN( gl_FragCoord.xy ) * PI2;
				// 1. how far above this point do the things that shade it stand? (average blocker depth)
				float search = max( ${WL.blockerReach.toFixed(1)} * wlSunTan * uvPerM, 2.0 * texel );
				float sum = 0.0, n = 0.0;
				for ( int i = 0; i < ${SCENE.light.find || 1}; i ++ ) {
					float d = texture2D( shadowMap, shadowCoord.xy + wlDisk( i, ${SCENE.light.find || 1}, phi ) * search ).r;
					if ( d < shadowCoord.z ) { sum += d; n += 1.0; }
				}
				if ( n > 0.0 ) {
					// 2. the half-shadow grows with that distance, as wide as the sun looks from here
					float dist = ( shadowCoord.z - sum / n ) / zPerM;
					float pen = max( dist * wlSunTan * uvPerM, ${WL.minSoft.toFixed(2)} * texel );
					float lit = 0.0;
					for ( int i = 0; i < ${SCENE.light.taps}; i ++ ) lit += step( shadowCoord.z, texture2D( shadowMap, shadowCoord.xy + wlDisk( i, ${SCENE.light.taps}, phi + 1.7 ) * pen ).r );
					shadow = lit / ${SCENE.light.taps.toFixed(1)};
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	` + S.slice(basicEnd);
  if (LITE) S = PCF_ONE(S);
  // the cascades: tell getShadow which one it reads, then past the last cascade hand over to the far sun map
  S = S.replace('float cascadeShadow = getShadow(', '#ifndef SHADOWMAP_TYPE_PCF\n\t\t\t\t\t\twlShadowM = sunShadowMatrix[ cascadeOffset + i ];\n\t\t\t\t\t#endif\n\t\t\t\t\tfloat cascadeShadow = getShadow(');
  S = S.replace('\t\t\t\t}\n\t\t\t}\n\t\t\treturn shadow;\n\t\t}', `\t\t\t\t}
			}
			// past the shadow maps' reach: hills and houses still shade the land (the far sun map)
			float lastFar = sunShadowCascade[ cascadeOffset + SUN_LIGHT_CASCADES - 1 ].y;
			float wFar = smoothstep( lastFar * 0.7, lastFar * 0.95, viewDepth );
			if ( wFar > 0.0 && wlOn > 0.5 ) {
				vec2 fuv = wlUV( vSunShadowWorldPosition.xz );
				if ( wlInMap( fuv ) ) shadow = min( shadow, mix( 1.0, wlVisAt( fuv, viewDepth ).r * ( 1.0 - wlUnder( vSunShadowWorldPosition.xyz ) ), wFar ) );
			}
			return shadow;
		}`);
  if (!S.includes('wlShadowM = sunShadowMatrix') || !S.includes('lastFar')) throw new Error('worldlight: three.js sun shadow chunk changed');
  THREE.ShaderChunk.shadowmap_pars_fragment = DECL + S;
}

// ---------------------------------------------------------------- 2-4. bounce light, sky blocking, AO, reflections
THREE.ShaderChunk.lights_pars_begin = DECL + THREE.ShaderChunk.lights_pars_begin + (LITE ? LITE_LIGHT : `
const float WL_HPI = 1.5707963267948966;
const float WL_D0 = 2.0, WL_D1 = 3.6, WL_D2 = 6.2, WL_D3 = 10.5, WL_D4 = 17.5, WL_D5 = 29.0;
float wlStep( int s ) { return s == 0 ? WL_D0 : s == 1 ? WL_D1 : s == 2 ? WL_D2 : s == 3 ? WL_D3 : s == 4 ? WL_D4 : WL_D5; }
// light from one slice of sky (one compass direction), elevations a..b, onto a surface with A = n . dir, B = n . up:
// integral of max(0, n . w) cos(elevation). The whole open sky over flat ground sums to pi (worldmap.js sliceIntegral).
float wlSlice( float a, float b, float A, float B ) {
  float al = atan( B, A );
  float lo = max( max( a, al - WL_HPI ), - WL_HPI ), hi = min( min( b, al + WL_HPI ), WL_HPI );
  if ( hi <= lo ) return 0.0;
  float sh = sin( hi ), sl = sin( lo );
  return A * ( ( hi - lo ) * 0.5 + ( sin( 2.0 * hi ) - sin( 2.0 * lo ) ) * 0.25 ) + B * 0.5 * ( sh * sh - sl * sl );
}
// the highest the world rises over p, walking out along d: the tangent of that angle, and where
float wlHorizon( vec3 p, vec2 d, out vec2 hit ) {
  float best = - 1e4; hit = p.xz + d * WL_D0;
  for ( int s = 0; s < 6; s ++ ) {
    float t = wlStep( s );
    vec2 q = p.xz + d * t;
    float sl = ( wlH( q ) - p.y ) / t;
    if ( sl > best ) { best = sl; hit = q; }
  }
  return best;
}
// The light a spot throws back towards us. Land: the map (worked out per time of day). A house: its wall, facing us
// (facing: the way the wall faces, flat): lit by the sun if it faces the sun (less where the street in front of it is
// in shade), and by the low sky in front of it.
vec3 wlL( vec2 xz, vec2 facing, float skyK ) {
  vec2 uv = wlUV( xz );
  vec3 L = texture( wlGround, uv ).rgb;
  vec4 al = texture( wlAlbedo, uv );
  if ( al.a > 0.01 ) {
    vec3 n = vec3( facing.x, 0.0, facing.y );
    // (a street's shade covers only the foot of the wall across: at 31 degrees of sun over a 10 m street, a third of it)
    float sunOn = max( dot( n, wlSunDir ), 0.0 ) * mix( 0.6, 1.0, wlVisAt( clamp( wlUV( xz + facing * 3.0 ), 0.001, 0.999 ), 0.0 ).r );
    vec3 sky = PI * wlSky( normalize( n + vec3( 0.0, 0.35, 0.0 ) ) ) * skyK * 0.5;
    L = mix( L, al.rgb * al.rgb * ( wlSunE * sunOn + sky ) / PI, al.a );
  }
  return L;
}
// The light from all around (sky + bounce) reaching point P (world) with normal N, in place of the open sky's
// envIrr. skyK: the sky light's strength (light.js LOOK.skyLight). Near the camera: 6 directions walked over the
// height map. Far away, and for leaves and grass: the per-cell maps alone.
vec3 wlIndirect( vec3 P, vec3 N, vec3 envIrr, float skyK, float viewDist ) {
  vec2 uv = wlUV( P.xz );
  if ( wlOn < 0.5 || ! wlInMap( uv ) ) return envIrr;
  vec4 vis = wlVisAt( uv, viewDist );
  vec2 front = length( N.xz ) > 0.05 ? normalize( N.xz ) : vec2( 0.0 );
  vec3 Lhere = wlL( P.xz + N.xz * 3.0, front, skyK );          // the ground in front of us
  vec3 skyN = PI * wlSky( N ) * skyK;
  float open = 0.5 + 0.5 * N.y;                       // the share of what a surface sees that lies above the horizontal
  // (a leaf up in a crown is not "under the crown": only things near the ground get the crown map's full shade)
  float crownK = mix( vis.b, 1.0, 0.7 * smoothstep( 1.5, 4.0, P.y - wlH( P.xz ) ) );
  #ifdef PG_BARK
  crownK = mix( max( vis.b, 0.45 ), 1.0, 0.45 * smoothstep( 0.5, 11.0, P.y - wlH( P.xz ) ) );      // (a stem stands up through that shade: it lightens slowly from its foot to its limbs, no black sock)
  #endif
  #ifdef PG_FACING
  crownK = max( crownK, 0.45 );      // (a bush under the trees is lit through their leaves from every side: dim and green, never black)
  #endif
  float skyCell = vis.g * vis.a * crownK;
  vec3 cheap = skyN * skyCell + PI * Lhere * ( 1.0 - open * skyCell );
  ${MID ? 'return cheap;' : ''}float near = 1.0 - smoothstep( ${WL.nearGI[0].toFixed(1)}, ${WL.nearGI[1].toFixed(1)}, viewDist );
  #ifdef USE_ALPHATEST
    near = 0.0;
  #endif
  if ( near <= 0.0 ) return cheap;
  vec3 p = P + N * 0.5 + vec3( 0.0, 0.15, 0.0 );
  float skyW = 0.0, openW = 0.0; vec3 bounce = vec3( 0.0 );
  for ( int i = 0; i < 6; i ++ ) {
    float ph = ( float( i ) + 0.5 ) * PI2 / 6.0;
    vec2 d = vec2( cos( ph ), sin( ph ) );
    float A = dot( N.xz, d ), B = N.y;
    vec2 hit;
    float h = atan( wlHorizon( p, d, hit ) );
    openW += wlSlice( 0.0, WL_HPI, A, B );
    skyW += wlSlice( max( h, 0.0 ), WL_HPI, A, B );
    vec3 Lhit = wlL( hit, - d, skyK );
    // below the horizontal: the ground at our feet; between the horizontal and the horizon: whatever stands there
    bounce += Lhere * wlSlice( - WL_HPI, min( h, 0.0 ), A, B ) + Lhit * wlSlice( min( h, 0.0 ), max( h, 0.0 ), A, B );
  }
  float skyR = openW > 1e-4 ? clamp( skyW / openW, 0.0, 1.0 ) : 1.0;
  float farSky = vis.g * crownK;                      // hills past 30 m, and tree crowns
  // light bounces more than once between walls and ground: a geometric series on the part that is walled in
  // (average surface colour 0.2), as GTAO's multi-bounce does for AO
  bounce *= 1.0 / ( 1.0 - 0.2 * ( 1.0 - skyR ) );
  vec3 full = skyN * skyR * farSky + bounce * ( PI2 / 6.0 ) + PI * Lhere * open * skyR * ( 1.0 - farSky );
  return mix( cheap, full, near );
}
// A reflection that would point into a house or a hillside sees that, not open sky. R: world reflection direction.
vec3 wlReflect( vec3 P, vec3 N, vec3 R, vec3 envRad, float rough, float viewDist, float skyK ) {
  vec2 uv = wlUV( P.xz );
  if ( wlOn < 0.5 || ! wlInMap( uv ) || viewDist > ${WL.nearGI[1].toFixed(1)} ) return envRad;
  float lr = length( R.xz );
  if ( lr < 0.05 ) return envRad;
  vec2 d = R.xz / lr; vec3 p = P + N * 0.5 + vec3( 0.0, 0.15, 0.0 );
  // (what stands there is taken from between the steps, each weighed by how high it rises: with the single highest step the colour
  // jumped along a ragged line across the asphalt wherever another house took over, Dec 25, the new city's streets)
  float best = - 1e4, tw = 0.0, ws = 0.0;${MORE('\n  #ifdef USE_FOG\n  float pgLong = 1.0 + 1.7 * pgWet.x * smoothstep( 0.8, 0.95, N.y );      // (a wet road mirrors what stands on its far side too)\n  #else\n  const float pgLong = 1.0;\n  #endif')}
  for ( int s = 0; s < 6; s ++ ) { float t = wlStep( s )${MORE(' * pgLong')}, sl = ( wlH( p.xz + d * t ) - p.y ) / t, w = exp( 7.0 * clamp( sl, - 3.0, 3.0 ) ); best = max( best, sl ); tw += t * w; ws += w; }
  vec2 hit = p.xz + d * tw / ws; float h = atan( best );
  float elev = atan( R.y, lr ), w = 0.03 + 0.6 * rough * rough;
  float seen = smoothstep( - w, w, elev - h );
  return mix( wlL( hit, - d, skyK ), envRad, seen );
}
// screen-space AO (ssao.js), half size: the four nearest texels, weighted by how close their depth is to ours
float wlSSAO( float viewZ ) {
  if ( wlAOOn < 0.5 ) return 1.0;
  vec2 t = gl_FragCoord.xy * wlScreen / wlAOTexel - 0.5;
  vec2 f = fract( t ), b = ( floor( t ) + 0.5 ) * wlAOTexel;
  float sum = 0.0, ws = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 o = vec2( float( i - ( i / 2 ) * 2 ), float( i / 2 ) );
    vec2 a = texture( wlAO, b + o * wlAOTexel ).rg;
    float w = ( o.x > 0.5 ? f.x : 1.0 - f.x ) * ( o.y > 0.5 ? f.y : 1.0 - f.y ) + 1e-3;
    w *= exp( - abs( a.g - viewZ ) / ( 0.03 * viewZ + 0.05 ) );
    sum += a.r * w; ws += w;
  }
  return ws > 1e-4 ? sum / ws : 1.0;
}
`);

{
  const M = THREE.ShaderChunk.lights_fragment_maps;
  if (LITE) THREE.ShaderChunk.lights_fragment_maps = liteMaps(M);
  else {
  const irr = '\t\t\tiblIrradiance += getIBLIrradiance( geometryNormal );';
  const rad = '\tradiance += iblRadiance;';
  if (!M.includes(irr) || !M.includes(rad)) throw new Error('worldlight: three.js lights chunk changed');
  THREE.ShaderChunk.lights_fragment_maps = `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && ! defined( WL_OWN_ENV )
  vec3 wlWP = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec3 wlWN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  float wlDist = length( geometryPosition );
#endif
` + M.replace(irr, `\t\t\t#ifdef WL_OWN_ENV
${irr}
\t\t\t#else
\t\t\t\tiblIrradiance += wlIndirect( wlWP, wlWN, getIBLIrradiance( geometryNormal ), envMapIntensity, wlDist );
\t\t\t\tfloat wlIn = wlUnder( wlWP ); iblIrradiance = mix( iblIrradiance, wlLampOn( wlWN ), wlIn );
\t\t\t\tif ( wlDebug > 1.5 && wlDebug < 2.5 ) wlDbg = iblIrradiance * 0.25;
\t\t\t\tif ( wlDebug > 2.5 && wlDebug < 3.5 ) wlDbg = texture( wlGround, wlUV( wlWP.xz ) ).rgb * 8.0;
\t\t\t\tif ( wlDebug > 3.5 ) wlDbg = wlVisAt( wlUV( wlWP.xz ), 0.0 ).rga;
\t\t\t#endif`).replace(rad, `\t#if ! defined( WL_OWN_ENV ) && defined( ENVMAP_TYPE_PMREM )
\t\tiblRadiance = wlReflect( wlWP, wlWN, transformDirectionByInverseViewMatrix( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), iblRadiance, material.roughness, wlDist, envMapIntensity );
		{ float wlIn2 = wlUnder( wlWP ); iblRadiance = mix( iblRadiance, wlLamp * 0.16, wlIn2 ); }
\t#endif
${rad}`) + `
#if defined( USE_ENVMAP ) && ! defined( WL_NO_SSAO ) && ! defined( USE_ALPHATEST )
  {
    float wlAo = wlSSAO( length( geometryPosition ) );
    if ( wlDebug > 0.5 && wlDebug < 1.5 ) wlDbg = vec3( wlAo );
    iblIrradiance *= wlAo;
    #ifdef STANDARD
      radiance *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), wlAo, material.roughness );
    #endif
  }
#endif
`;
  }
}

// (the sky dome's own strength in captured reflections: sky.js, wlSkyScale)
THREE.ShaderChunk.tonemapping_fragment = THREE.ShaderChunk.tonemapping_fragment + `
#ifdef WL_DECL
  if ( wlDebug > 0.5 && wlDbg.x >= 0.0 ) gl_FragColor = vec4( wlDbg, 1.0 );
#endif`;

// ---------------------------------------------------------------- the maps, on the graphics card
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const MAP_GLSL = `
uniform sampler2D wlHeight; uniform sampler2D wlCrown; uniform vec4 wlMap;
varying vec2 vUv;
vec2 wlUV( vec2 xz ) { return vec2( ( xz.x - wlMap.x ) * wlMap.z, ( - xz.y - wlMap.y ) * wlMap.w ); }
float H( vec2 xz ) { return texture( wlHeight, wlUV( xz ) ).r; }
float C( vec2 xz ) { return texture( wlCrown, wlUV( xz ) ).r * 63.75; }
vec2 here() { return vec2( wlMap.x + vUv.x / wlMap.z, - ( wlMap.y + vUv.y / wlMap.w ) ); }
`;
// r: does the sun reach the ground here (hills, houses, and tree crowns at 75 % shade); g: open sky past 30 m;
// a: open sky within 30 m (houses, banks); b: share of the sky the tree crowns leave
const VIS_FRAG = MAP_GLSL + `
uniform vec3 uSun; uniform float uTrees;${MORE(' uniform float uOnly; uniform sampler2D uOld;')}
float skyVis( vec3 P, float t0, float grow, int steps, float crowns ) {
  float v = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float ph = ( float( i ) + 0.5 ) * 6.2831853 / 12.0;
    vec2 d = vec2( cos( ph ), sin( ph ) );
    float best = 0.0, t = t0;
    for ( int s = 0; s < 24; s ++ ) {
      if ( s >= steps ) break;
      vec2 q = P.xz + d * t;
      best = max( best, ( H( q ) + crowns * C( q ) - P.y ) / t );
      t *= grow;
    }
    float c = cos( atan( best ) );
    v += c * c;                                        // open sky over flat ground, cos-weighted: cos^2 of the horizon
  }
  return v / 12.0;
}
void main() {
  vec2 xz = here();
  vec3 P = vec3( xz.x, H( xz ) + 0.3, xz.y );
  // the sun
  float lh = length( uSun.xz );
  vec2 sd = uSun.xz / max( lh, 1e-4 );
  float tanEl = uSun.y / max( lh, 1e-4 );
  float hard = uSun.y > 0.0 ? 1.0 : 0.0, leaf = 0.0, t = 3.0;
  for ( int i = 0; i < 64; i ++ ) {
    vec2 q = P.xz + sd * t;
    float ray = P.y + t * tanEl, hq = H( q );
    float edge = max( t * 0.0175, 0.6 );               // ~1 degree of the sun's width, and the 2 m cells
    hard = min( hard, smoothstep( - edge, edge, ray - hq ) );
    float c = C( q ) * uTrees;
    if ( c > 0.5 ) leaf = max( leaf, 0.75 * ( 1.0 - smoothstep( - edge, edge, ray - hq - c ) ) );
    t = t * 1.12 + 1.0;
    if ( t > 3000.0 || ray > 2600.0 ) break;
  }
  float sun = hard * ( 1.0 - leaf );
${MORE('  if ( uOnly > 0.5 ) { gl_FragColor = vec4( sun, texelFetch( uOld, ivec2( gl_FragCoord.xy ), 0 ).gba ); return; }      // (the sun has moved, the land has not: how open the sky is stays)\n')}  float far = skyVis( P, 30.0, 1.25, 18, 0.0 );
  float nearOpen = skyVis( P, 2.0, 1.5, 7, 0.0 );
  float nearCrowns = skyVis( P, 2.0, 1.5, 6, uTrees );
  float under = 1.0 - 0.7 * smoothstep( 1.0, 3.0, C( xz ) * uTrees );   // right under a crown: most of the sky is leaves
  float crowns = clamp( nearCrowns / max( nearOpen, 1e-3 ), 0.0, 1.0 ) * under;
  // (Dec 22) on a hillside light comes in under the crowns from the open valley side: never the near-black of a flat forest floor
  vec2 sl = vec2( H( xz + vec2( 4.0, 0.0 ) ) - H( xz - vec2( 4.0, 0.0 ) ), H( xz + vec2( 0.0, 4.0 ) ) - H( xz - vec2( 0.0, 4.0 ) ) ) / 8.0;
  crowns = max( crowns, 0.38 * smoothstep( 0.2, 0.55, length( sl ) ) );
  gl_FragColor = vec4( sun, far, crowns, nearOpen );
}`;
// the light each 4 m spot throws back (radiance): land lit by the sun and the sky it sees, walls of houses (seen from
// the street: about a third of the sun on average, the low sky), crowns of trees
const GROUND_FRAG = MAP_GLSL + `
uniform sampler2D wlVis; uniform sampler2D wlAlbedo;${MORE(' uniform float uHalf;')} uniform vec4 uTun[ 32 ]; uniform int uTuns; uniform sampler2D uWoods; uniform vec4 uWoodRect;
uniform vec3 uSun; uniform vec3 uSunE; ${MORE(`uniform float uSkyK;
${AIR_TEX}
${AIR_SKY_GLSL}
vec3 skyIrr( vec3 n ) { return 3.14159265 * wlSky( n ) * uSkyK; }`, `uniform samplerCube wlSkyEnv; uniform float wlSkyLod; uniform float uSkyK;
vec3 skyIrr( vec3 n ) { return 3.14159265 * textureLod( wlSkyEnv, n, wlSkyLod ).rgb * uSkyK; }`)}
void main() {
  vec2 xz = here();
  vec4 al = texture( wlAlbedo, vUv );
  vec3 a = al.rgb * al.rgb;
  vec4 v = texture( wlVis, ${MORE('vec2( vUv.x * uHalf, vUv.y )', 'vUv')} );
  float e = 2.0;
  vec3 n = normalize( vec3( H( xz - vec2( e, 0.0 ) ) - H( xz + vec2( e, 0.0 ) ), 2.0 * e, H( xz - vec2( 0.0, e ) ) - H( xz + vec2( 0.0, e ) ) ) );
  float sky = v.g * v.a * v.b;
  vec3 E;
  if ( al.a > 0.5 ) {                                   // a roof (its walls: wlL in the materials, facing the viewer)
    a = vec3( 0.2, 0.065, 0.025 );
    E = uSunE * max( uSun.y, 0.0 ) * v.r + skyIrr( vec3( 0, 1, 0 ) );
  } else if ( C( xz ) > 1.0 ) {
    a = vec3( 0.05, 0.07, 0.025 );
    E = uSunE * max( uSun.y, 0.0 ) * v.r + skyIrr( vec3( 0, 1, 0 ) ) * v.g;
  } else {
    E = uSunE * max( dot( n, uSun ), 0.0 ) * v.r + skyIrr( n ) * sky;
    // the second bounce: where houses or banks close in (1 - a), they light the ground back. Their walls, on average:
    // a dull colour (0.15), half of them facing the sun, two thirds of each sunlit wall above the street's shade
    vec3 wall = 0.15 * ( uSunE * sqrt( max( 0.0, 1.0 - uSun.y * uSun.y ) ) * 0.5 * 0.67 + 0.5 * skyIrr( vec3( 0.0, 1.0, 0.0 ) ) );
    E += wall * ( 1.0 - v.a );
  }
  float tun = 1e4; vec2 g = vec2( xz.x, - xz.y ); for ( int i = 0; i < 32; i ++ ) { if ( i >= uTuns ) break; vec2 A = uTun[ i ].xy, D = uTun[ i ].zw - A; tun = min( tun, length( g - A - D * clamp( dot( g - A, D ) / dot( D, D ), 0.0, 1.0 ) ) ); }
  gl_FragColor = vec4( a * E / 3.14159265, tun < 14.0 ? 0.0 : 1.0 + textureLod( uWoods, ( g - uWoodRect.xy ) / uWoodRect.zw, 0.0 ).r );      // (the fourth number: 0 where a tunnel runs under here, else 1 and how much of the land its woods cover: terrain.js WOODS)
}`;

// Uploads the world map (worldmap.js) and keeps the light maps made from it in step with the sun.
// tunnels: [[[x, y], ...], ...] their middle lines, m east and north
export function createWorldLight({ renderer, light, map, tunnels = [], wood = null }) {
  const tun = []; for (const L of tunnels) { const m = Math.min(L.length - 1, Math.floor(32 / tunnels.length)); for (let k = 0; k < m; k++) { const a = L[Math.round(k * (L.length - 1) / m)], b = L[Math.round((k + 1) * (L.length - 1) / m)]; tun.push(new THREE.Vector4(a[0], a[1], b[0], b[1])); } }
  const uTun = Array.from({ length: 32 }, (_, k) => tun[k] || new THREE.Vector4());
  const noWood = new THREE.DataTexture(new Uint8Array(4), 1, 1); noWood.needsUpdate = true;
  const floatLinear = renderer.extensions.has('OES_texture_float_linear');
  const hTex = new THREE.DataTexture(map.height, map.nx, map.ny, THREE.RedFormat, THREE.FloatType);
  hTex.minFilter = hTex.magFilter = floatLinear ? THREE.LinearFilter : THREE.NearestFilter;
  hTex.needsUpdate = true;
  const cTex = new THREE.DataTexture(map.crown, map.nx, map.ny, THREE.RedFormat, THREE.UnsignedByteType);
  cTex.minFilter = cTex.magFilter = THREE.LinearFilter; cTex.unpackAlignment = 1; cTex.needsUpdate = true;
  const aTex = new THREE.DataTexture(map.albedo, map.cnx, map.cny, THREE.RGBAFormat, THREE.UnsignedByteType);
  aTex.minFilter = aTex.magFilter = THREE.LinearFilter; aTex.needsUpdate = true;
  const W = map.nx * map.step, Hh = map.ny * map.step;
  const mapV = new THREE.Vector4(map.minX, map.minY, 1 / W, 1 / Hh);

  const rt = (type) => new THREE.WebGLRenderTarget(map.cnx, map.cny, { type, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const visRT = rt(THREE.UnsignedByteType), bothRT = rt(THREE.UnsignedByteType), groundRT = rt(THREE.HalfFloatType);
  bothRT.setSize(map.cnx * 2, map.cny);
  const common = { wlHeight: { value: hTex }, wlCrown: { value: cTex }, wlMap: { value: mapV } };
  const visMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: VIS_FRAG, depthTest: false, depthWrite: false,
    uniforms: { ...common, uSun: { value: new THREE.Vector3() }, uTrees: { value: 1 }, ...(CLIMATE ? { uOnly: { value: 0 }, uOld: { value: null } } : {}) } });
  const groundMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GROUND_FRAG, depthTest: false, depthWrite: false,
    uniforms: { ...common, wlVis: { value: visRT.texture }, ...(CLIMATE ? { uHalf: { value: 1 } } : {}), wlAlbedo: { value: aTex }, uSun: { value: new THREE.Vector3() },
      uSunE: { value: new THREE.Vector3() }, ...(CLIMATE ? { airTex: hazeUniforms.airTex } : { wlSkyEnv: { value: null }, wlSkyLod: { value: 8 } }), uSkyK: { value: 1 }, uTun: { value: uTun }, uTuns: { value: tun.length }, uWoods: { value: wood ? wood.woods : noWood }, uWoodRect: { value: new THREE.Vector4(...(wood ? wood.woodRect : [0, 0, 1, 1])) } } });
  // (these two are not scene materials: keep the shared uniforms of light.js' hook out of them)
  visMat.onBeforeCompile = groundMat.onBeforeCompile = () => {};
  visMat.customProgramCacheKey = () => 'wl-vis'; groundMat.customProgramCacheKey = () => 'wl-ground';
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), visMat);
  quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // While the day goes on (climate/flow.js) only the sun's share changes: it is made anew beside the picture in use, a strip a frame, and then takes its place
  let front = bothRT, back = null, spareRT = null, fresh = 0, seq = 0; const sunAt = new THREE.Vector3();
  const slowly = !CLIMATE ? null : { parts: 8,
    aim() { if (!back) { back = rt(THREE.UnsignedByteType); back.setSize(map.cnx * 2, map.cny); spareRT = back; } seq = fresh; sunAt.set(...light.state.dir).normalize(); },
    sun(k, n) { const u = visMat.uniforms, prev = renderer.getRenderTarget(), tm = renderer.toneMapping, half = k * 2 < n ? 0 : 1, m = n / 2, j = k % m, y0 = Math.floor(map.cny * j / m), y1 = Math.floor(map.cny * (j + 1) / m); u.uOnly.value = 1; u.uOld.value = front.texture; u.uSun.value.copy(sunAt); u.uTrees.value = 1 - half; back.viewport.set(half * map.cnx, 0, map.cnx, map.cny); back.scissor.set(half * map.cnx, y0, map.cnx, y1 - y0); back.scissorTest = true; quad.material = visMat; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(back); renderer.render(qScene, qCam); u.uOnly.value = 0; renderer.setRenderTarget(prev); renderer.toneMapping = tm; },
    turn() { if (seq !== fresh) return; [front, back] = [back, front]; wlUniforms.wlVis.value = front.texture; wlUniforms.wlSunDir.value.copy(sunAt); },
    // what the ground throws back: in place, a strip a frame (the step from one round to the next is too small to be seen)
    ground(k, n) { const g = groundMat.uniforms, prev = renderer.getRenderTarget(), tm = renderer.toneMapping, y0 = Math.floor(map.cny * k / n), y1 = Math.floor(map.cny * (k + 1) / n); g.wlVis.value = front.texture; g.uHalf.value = 0.5; g.uSun.value.set(...light.state.dir).normalize(); g.uSunE.value.set(light.sun.color.r, light.sun.color.g, light.sun.color.b).multiplyScalar(light.sun.intensity); wlUniforms.wlSunE.value.copy(g.uSunE.value); quad.material = groundMat; groundRT.scissor.set(0, y0, map.cnx, y1 - y0); groundRT.scissorTest = true; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(groundRT); renderer.render(qScene, qCam); groundRT.scissorTest = false; renderer.setRenderTarget(prev); renderer.toneMapping = tm; } };
  if (light.flow) light.flow.world = slowly;

  // re-made whenever the time of day changes (light.setTime); a few milliseconds on the graphics card
  function refresh() {
    const d = light.state.dir, sun = new THREE.Vector3(...d);
    visMat.uniforms.uSun.value.copy(sun);
    const g = groundMat.uniforms;
    g.uSun.value.copy(sun);
    g.uSunE.value.set(light.sun.color.r, light.sun.color.g, light.sun.color.b).multiplyScalar(light.sun.intensity);
    if (!CLIMATE) { g.wlSkyEnv.value = light.skyEnv; g.wlSkyLod.value = light.skyEnvLod; } g.uSkyK.value = light.LOOK.skyLight;
    const prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    quad.material = visMat; if (CLIMATE) { visMat.uniforms.uOnly.value = 0; front = bothRT; back = spareRT; fresh++; bothRT.scissorTest = false; bothRT.viewport.set(0, 0, map.cnx * 2, map.cny); }
    visMat.uniforms.uTrees.value = 1; renderer.setRenderTarget(visRT); renderer.render(qScene, qCam);
    for (const half of [0, 1]) {
      bothRT.viewport.set(half * map.cnx, 0, map.cnx, map.cny); bothRT.scissor.copy(bothRT.viewport); bothRT.scissorTest = true;
      visMat.uniforms.uTrees.value = 1 - half; renderer.setRenderTarget(bothRT); renderer.render(qScene, qCam);
    }
    if (CLIMATE) { g.wlVis.value = visRT.texture; g.uHalf.value = 1; }
    quad.material = groundMat; renderer.setRenderTarget(groundRT); renderer.render(qScene, qCam);
    renderer.setRenderTarget(prev); renderer.toneMapping = tm;
    Object.assign(wlUniforms.wlHeight, { value: hTex });
    wlUniforms.wlVis.value = bothRT.texture; wlUniforms.wlGround.value = groundRT.texture;
    wlUniforms.wlMap.value.copy(mapV);
    wlUniforms.wlAlbedo.value = aTex;
    wlUniforms.wlSunDir.value.copy(sun);
    wlUniforms.wlSunE.value.copy(g.uSunE.value);
    wlUniforms.wlOn.value = 1;
  }
  // another piece of the world under the same maps (province/: it moves with the car)
  function move(m) { map.minX = m.minX; map.minY = m.minY; map.height.set(m.height); map.crown.set(m.crown); map.albedo.set(m.albedo); mapV.x = m.minX; mapV.y = m.minY; hTex.needsUpdate = cTex.needsUpdate = aTex.needsUpdate = true; refresh(); if (visCPU) readVis(); }
  // eye adaptation, from the world maps rather than from the picture (no read-back of each frame): how walled-in the
  // camera stands (near and far sky open at its spot) opens the exposure up by up to WL.adaptEV stops, as eyes and
  // cameras do walking from open land into a street in shade
  let visCPU = null, ev = 0, inTunnel = false;
  function readVis() {
    visCPU = new Uint8Array(map.cnx * map.cny * 4);
    renderer.readRenderTargetPixels(visRT, 0, 0, map.cnx, map.cny, visCPU);
  }
  function landAt(x, y) { const i = Math.floor((x - map.minX) / map.step), j = Math.floor((y - map.minY) / map.step); return i < 0 || j < 0 || i >= map.nx || j >= map.ny ? -1e4 : map.height[j * map.nx + i]; }
  function openAt(x, z) {
    const i = Math.floor((x - map.minX) / map.coarse), j = Math.floor((-z - map.minY) / map.coarse);
    if (!visCPU || i < 0 || j < 0 || i >= map.cnx || j >= map.cny) return 1;
    const k = (j * map.cnx + i) * 4;
    if (inTunnel) return 0.35;
    return (visCPU[k + 3] / 255) * (visCPU[k + 1] / 255) * (0.5 + 0.5 * visCPU[k + 2] / 255);
  }
  function adapt(camera, dt) {
    const near = (r, over) => tun.some((q) => { const px = camera.position.x, py = -camera.position.z, dx = q.z - q.x, dy = q.w - q.y, t = Math.max(0, Math.min(1, ((px - q.x) * dx + (py - q.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - q.x - dx * t, py - q.y - dy * t) < r && (!over || camera.position.y < landAt(px, py) - over); });
    wlUniforms.wlTunnel.value = tun.length && near(1600, 0) ? 1 : 0; inTunnel = wlUniforms.wlTunnel.value > 0 && near(12, 4);
    const want = WL.adaptEV * Math.min(1, Math.max(0, (0.85 - openAt(camera.position.x, camera.position.z)) / 0.5));
    ev += (want - ev) * (1 - Math.exp(-dt / WL.adaptTime));
    renderer.toneMappingExposure = light.LOOK.exposure * Math.pow(2, ev);
    return ev;
  }
  refresh();
  readVis();
  const before = light.onTime; light.onTime = () => { if (before) before(); refresh(); readVis(); };
  return { refresh, move, adapt, get inTunnel() { return inTunnel; }, visRT, groundRT, map, textures: { height: hTex, crown: cTex, albedo: aTex } };
}
