// What the month does to the fields, the leaves and the dust (Dec 29): a handful of numbers that every shader of the land reads (almanac.js seasonOf), and what they do there.
//   the plots    rice from its flooded mud in June to gold in October, stubble, then wheat and flowering mustard over the winter, gold again in April, bare cracked earth in May
//   the grass    green in the rains, straw in the dry months
//   the leaves   grey with the road's dust in winter and spring, washed by the rain, light green when the sal puts out new ones in April
import * as THREE from 'three';
import { hazeUniforms } from '../light.js';
import { CLIMATE } from '../sky.js';
export const SEASON = { pgCrop: { value: new THREE.Vector4(1, 0.7, 0, 0) }, pgWheat: { value: new THREE.Vector4(0, 0, 0, 0) }, pgLand: { value: new THREE.Vector4(0, 0, 0, 0) } };
//   pgCrop   the rice: how high, how ripe; water on the plots; stubble        pgWheat   the wheat: how high, how golden; mustard in flower; -
//   pgLand   dry grass, dust on everything, leaves gone, young light leaves
if (CLIMATE) Object.assign(hazeUniforms, SEASON);
export function setSeason(s) { SEASON.pgCrop.value.set(s.rice, s.ripe, s.water, s.stubble); SEASON.pgWheat.value.set(s.wheat, s.gold, s.mustard, 0); SEASON.pgLand.value.set(s.dry, s.dust, s.thin, s.fresh); }

// ---------- one plot of a farm (province/paint.js pvPlot gives its kind and tone): what stands on it this month. The ground's paint and the plants on it (field.js) both ask here, so they agree
//   high: how tall the crop is (1: ripe rice, to the hip), cover: how much of the earth it hides, tint: its colour, wet: water between its stalks, straw: cut stubble (else bare earth)
export const CROPS = CLIMATE ? `
uniform vec4 pgCrop, pgWheat, pgLand;
struct PgPlot { float high, cover, wet, straw, flower; vec3 tint; };
PgPlot pgPlot( float kind, float tone, float n3 ) {
  PgPlot o; float jit = 0.22 * ( tone - 0.5 ), main_ = step( kind, 0.80 ), stub = step( 0.80, kind ) * step( kind, 0.88 ), till = step( 0.88, kind ) * step( kind, 0.92 ), n = 0.25 * ( n3 - 0.5 );
  // not every farmer sows or cuts on the same day
  float R = main_ * smoothstep( 0.02, 0.98, pgCrop.x * 1.12 - 0.06 + jit * ( 1.0 - pgCrop.x ) * 2.0 ), W = step( kind, 0.63 ) * smoothstep( 0.02, 0.95, pgWheat.x + jit * 0.5 ), M = step( 0.63, kind ) * step( kind, 0.75 ) * smoothstep( 0.05, 0.6, pgWheat.z + jit * 0.5 );
  o.high = max( R, max( W * 0.86, M * 0.98 ) ); o.cover = smoothstep( 0.0, 0.42, o.high ); o.flower = M * smoothstep( 0.35, 0.9, pgWheat.z );
  vec3 rice = mix( mix( vec3( 0.34, 0.84, 0.62 ), vec3( 0.30, 0.70, 0.72 ), pgCrop.x ), vec3( 1.42, 1.26, 0.52 ), smoothstep( 0.25, 0.95, pgCrop.y * 0.9 + ( tone - 0.5 ) * 0.7 + n + 0.10 ) );
  rice = mix( rice, vec3( 1.10, 0.90, 0.58 ), 0.8 * smoothstep( 0.03, 0.5, ( 1.0 - pgCrop.x ) * pgCrop.y ) );      // (what is left standing late is brown)
  vec3 wheat = mix( vec3( 0.36, 0.84, 0.50 ), vec3( 1.62, 1.34, 0.70 ), smoothstep( 0.15, 0.85, pgWheat.y + ( tone - 0.5 ) * 0.3 ) ), mustard = mix( vec3( 0.44, 0.86, 0.46 ), vec3( 1.75, 1.62, 0.16 ), o.flower * 0.8 );
  o.tint = R > 0.02 ? rice : W > M ? wheat : mustard; o.wet = main_ * pgCrop.z * ( 1.0 - 0.75 * smoothstep( 0.5, 0.95, pgCrop.x ) ); o.straw = clamp( pgCrop.w * 1.25 + stub * smoothstep( 0.7, 1.0, pgCrop.x ), 0.0, 1.0 ) * ( 1.0 - till ); return o;
}` : '';

export function installSeason() {
  if (!CLIMATE) return; const C = THREE.ShaderChunk; if (!C.lights_physical_fragment.includes('PhysicalMaterial material;')) throw new Error('season: three.js physical chunk changed');
  // leaves, near and far
  C.lights_physical_fragment = `
#if defined( USE_FOG ) && ( defined( PG_FACING ) || defined( PG_CARD ) )
  { vec3 c = diffuseColor.rgb; float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), dusty = max( 0.0, pgLand.y - 0.22 ) * 1.28, dry_ = max( 0.0, pgLand.x - 0.18 ) * 1.22, clean = max( 0.0, 0.22 - pgLand.y ) * 4.5, up = 0.55 + 0.45 * abs( transformNormalByInverseViewMatrix( normal, viewMatrix ).y );
    c *= mix( vec3( 1.0 ), vec3( 0.80, 0.98, 0.78 ), clean ); c = mix( c, c * vec3( 1.42, 1.14, 0.86 ), 0.6 * dry_ ); c = mix( c, c * vec3( 1.55, 1.42, 0.80 ), 0.75 * pgLand.w );
    diffuseColor.rgb = mix( c, vec3( 0.30, 0.255, 0.19 ) * ( 0.35 + 2.6 * l ), 0.42 * dusty * up ); }
#endif
` + C.lights_physical_fragment;
  C.fog_pars_fragment = C.fog_pars_fragment.replace(/#endif\s*$/, `
  #ifndef PG_SEASON_DECL
  uniform vec4 pgLand;
  #endif
#endif`);
}
