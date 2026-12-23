// The light on a surface, for Lite (scenery.js): the same sun, sky, haze and maps as worldlight.js, with a tenth of its readings (Dec 23). A laptop chip without
// memory of its own has every pixel pay for every picture it looks up; the full light looks up about 110 before a surface has any colour. Here it is seven:
//   the sun's shadow    one reading of the shadow map that the card softens over four points by itself; past the map's reach the far sun map, as everywhere
//   the sky and bounce  worldlight.js' own per-cell maps alone (what it uses past 320 m and for leaves): how open the sky is here, and what the ground throws back
//   reflections         the blurred sky, dimmed where the sky is closed in; only what is marked WL_GLOSS (the car, the river) reads the sharper sky
// No corner shading, no walk over the height map.

// one reading in place of three.js' five (its soft shadow type: the map answers "how much of me is lit", not a depth)
export function PCF_ONE(S) {
  const a = S.indexOf('shadow = (\n', S.indexOf('float getShadow( sampler2DShadow')), b = S.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) throw new Error('litelight: three.js shadow chunk changed');
  return S.slice(0, a) + 'shadow = texture( shadowMap, shadowCoord.xyz );' + S.slice(b + 8);
}

export const LITE_LIGHT = `
vec4 wlHereVis = vec4( 1.0 ); vec3 wlHereL = vec3( 0.0 ); float wlHereSky = 1.0;
vec3 wlIndirect( vec3 P, vec3 N, float skyK, float viewDist ) {
  vec2 uv = wlUV( P.xz ); vec3 skyN = PI * wlSky( N ) * skyK;
  if ( wlOn > 0.5 && wlInMap( uv ) ) { wlHereVis = wlVisAt( uv, viewDist ); wlHereL = textureLod( wlGround, uv, 0.0 ).rgb; }
  wlHereSky = wlHereVis.g * wlHereVis.a * mix( wlHereVis.b, 1.0, 0.35 );
  return skyN * wlHereSky + PI * wlHereL * ( 1.0 - ( 0.5 + 0.5 * N.y ) * wlHereSky );
}`;

// three.js' own sky readings go (they were made and thrown away), ours come in
export function liteMaps(M) {
  const irr = '\t\t\tiblIrradiance += getIBLIrradiance( geometryNormal );', rad = '\t\tvec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
  if (!M.includes(irr) || !M.includes(rad)) throw new Error('litelight: three.js lights chunk changed');
  return `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
  vec3 wlWP = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec3 wlWN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  float wlDist = length( geometryPosition );
#endif
` + M.replace(irr, '\t\t\tiblIrradiance += wlIndirect( wlWP, wlWN, envMapIntensity, wlDist );').replace(rad, `
#ifdef WL_GLOSS
${rad}
		iblRadiance *= mix( 0.25, 1.0, wlHereSky );
#else
		vec3 wlR = transformDirectionByInverseViewMatrix( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
		vec3 iblRadiance = mix( wlHereL, wlSky( normalize( wlR + vec3( 0.0, 0.05, 0.0 ) ) ) * envMapIntensity * wlHereSky, smoothstep( - 0.15, 0.1, wlR.y ) );
#endif`);
}
