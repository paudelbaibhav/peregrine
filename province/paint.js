// How a province's ground and streets are painted (Dec 29). Two materials, both three.js' own standard one, so the sun, the shadows, the sky's light and the haze work as on everything else:
//   the ground   grass, earth, dust, gravel, fields, dead leaves and sand, and every side street, by two small moving maps (build.js paint): how far a spot is from a street, a house, a kerb, and what covers it
//   the streets  blacktop with its worn wheel lines, patches and cracks, kerbs in black and white, paved footpaths, the painted lines
// They read twelve grounds in two picture arrays; the maps are two more: four pictures in all, whatever the size of the province.
import * as THREE from 'three';
import { packedArrays } from '../texarray.js';
import { CLIMATE, C } from '../sky.js';
import { CROPS } from '../climate/season.js';
import { PAINT_LITE, S as SCENE } from '../scenery.js';
import { SEASON, v3 } from './season.js';

// what the ground is made of: [picture, how wide it lies in metres, its colour made lighter or darker]
const SETS = [['terrain/turf', 2.4], ['fill/tex/earth', 3.2], ['fill/tex/dryrocks', 2.6], ['road/gravel_ground', 3.0], ['terrain/field', 2.6], ['fill/tex/mud', 2.6], ['terrain/litter', 2.3], ['edges/tex/field', 3.0], ['road/asphalt', 2.8], ['road/asphalt_02', 4.2], ['edges/tex/concrete', 3.6], ['terrain/city', 2.2]];
export async function loadPictures(renderer) { return packedArrays(SETS.map((s) => `./${s[0]}_albedo.webp`), SETS.map((s) => `./${s[0]}_normal.webp`), 2048, renderer, 'the ground of the province', !!PAINT_LITE || SCENE.pictures.size <= 1024, { hao: false }); }

export const MAPS = { n: 1024, steps: [0.5, 2.5, 12], cell: 64 };      // three rings of paint round the car, 1024 points a side: 512 m, 2.5 km and 12 km wide
// noise and the farms' plots: the ground's paint and what grows on it (field.js) must agree on them
export const PLOTS = `float pvH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float pvNo( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( pvH( i ), pvH( i + vec2( 1, 0 ) ), f.x ), mix( pvH( i + vec2( 0, 1 ) ), pvH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// the fields: plots of a farm each, turned a little from one patch of land to the next, a low bank between them. kind: rice (most of it, in October), cut stubble, ploughed, vegetables; tone: how ripe; bank: m to the plot's edge
void pvPlot( vec2 p, out float kind, out float tone, out float bank ) {
  float turn = floor( pvNo( floor( p / 420.0 ) * 0.7 + 2.0 ) * 4.0 ) * 0.35; vec2 fp = mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) ) * p; float row = floor( fp.y / 26.0 ); vec2 cell = vec2( ( fp.x + 31.0 * pvH( vec2( row, 7.0 ) ) ) / ( 38.0 + 26.0 * pvH( vec2( row, 3.0 ) ) ), fp.y / 26.0 ), id = floor( cell ), cf = fract( cell );
  kind = pvH( id + 0.5 ); tone = pvH( id + 17.5 ); bank = min( min( cf.x, 1.0 - cf.x ) * 48.0, min( cf.y, 1.0 - cf.y ) * 26.0 );
}
vec3 pvRipe( float tone ) { return mix( ${v3(SEASON.rice[0])}, ${v3(SEASON.rice[1])}, smoothstep( 0.25, 0.95, tone ) ); }
`;
const COMMON = `
${C('#define PG_SEASON_DECL')}
uniform highp sampler2DArray pvAlb, pvNrm; uniform float pvTile[ 12 ]; varying vec3 vPvW; varying vec3 vPvN;
${PLOTS}${CROPS}
vec3 pvLin( vec3 c ) { return c * ( c * ( c * 0.305306011 + 0.682171111 ) + 0.012522878 ); }
struct PvSum { vec3 c; float r; vec2 n; float w; };
vec2 pvDx, pvDy; float pvK, pvFar; vec3 pvTilt; float pvRough;${CLIMATE ? ' float pgHollow = 0.0, pgSoak = 0.0;' : ''}
// one ground, by weight. Read twice where it is near, moved by a slow noise, so its repeat is never seen; its light spots are its high ones, so grass fills the hollows and stones stand out of the earth
void pvAdd( inout PvSum o, int i, vec2 p, float w, vec3 tint ) {
  if ( w < 0.02 ) return; float T = 1.0 / pvTile[ i ]; vec2 uv = p * T, dx = pvDx * T, dy = pvDy * T; float L = float( i );
  vec4 a = textureGrad( pvAlb, vec3( uv, L ), dx, dy ); vec2 n = textureGrad( pvNrm, vec3( uv, L ), dx, dy ).rg * 2.0 - 1.0;
#ifndef PV_LITE
  float k = smoothstep( 0.35, 0.65, pvK ); vec2 u2 = mat2( 0.8, 0.6, -0.6, 0.8 ) * uv * 0.83 + vec2( 0.37, 0.71 );
  a = mix( a, textureGrad( pvAlb, vec3( u2, L ), dx * 0.83, dy * 0.83 ), k ); vec2 n2 = textureGrad( pvNrm, vec3( u2, L ), dx * 0.83, dy * 0.83 ).rg * 2.0 - 1.0; n = mix( n, mat2( 0.8, -0.6, 0.6, 0.8 ) * n2, k );
#endif
  if ( pvFar > 0.01 ) a = mix( a, textureGrad( pvAlb, vec3( uv * 0.21 + 0.4, L ), dx * 0.21, dy * 0.21 ), pvFar * 0.6 );
  float b = w * ( 0.55 + 0.9 * dot( a.rgb, vec3( 0.3, 0.6, 0.1 ) ) ); o.c += pvLin( a.rgb ) * tint * b; o.r += a.a * b; o.n += n * b; o.w += b;
}
void pvEnd( PvSum o, vec3 up, out vec3 alb, float bump ) { float w = max( o.w, 1e-3 ); alb = o.c / w; pvRough = clamp( o.r / w, 0.25, 1.0 ); vec2 n = o.n / w * bump * ( 1.0 - 0.75 * pvFar ); pvTilt = normalize( up + vec3( n.x, 0.0, -n.y ) ); }
`;
export const RINGS = `// the maps wrap round: a spot's place in them is its place in the world, counted over and over. pvRing: the middle of what each holds (x, y), how far that reaches, 1 / its width
void pvMaps( vec2 p, out vec4 A, out vec4 B, out float px ) {
  vec2 d0 = abs( p - pvRing[ 0 ].xy ), d1 = abs( p - pvRing[ 1 ].xy ); float k0 = smoothstep( pvRing[ 0 ].z, pvRing[ 0 ].z * 0.86, max( d0.x, d0.y ) ), k1 = smoothstep( pvRing[ 1 ].z, pvRing[ 1 ].z * 0.86, max( d1.x, d1.y ) );
  if ( k0 > 0.999 ) { vec3 u = vec3( p * pvRing[ 0 ].w, 0.0 ); A = textureLod( pvMapA, u, 0.0 ); B = textureLod( pvMapB, u, 0.0 ); px = 0.5; return; }
  vec3 u1 = vec3( p * pvRing[ 1 ].w, 1.0 ); 
  if ( k1 > 0.0 ) { A = textureLod( pvMapA, u1, 0.0 ); B = textureLod( pvMapB, u1, 0.0 ); px = 2.5; if ( k0 > 0.0 ) { vec3 u = vec3( p * pvRing[ 0 ].w, 0.0 ); A = mix( A, textureLod( pvMapA, u, 0.0 ), k0 ); B = mix( B, textureLod( pvMapB, u, 0.0 ), k0 ); } }
  if ( k1 < 1.0 ) { vec3 u = vec3( p * pvRing[ 2 ].w, 2.0 ); vec4 a = textureLod( pvMapA, u, 0.0 ), b = textureLod( pvMapB, u, 0.0 ); if ( k1 <= 0.0 ) { A = a; B = b; px = 12.0; } else { A = mix( a, A, k1 ); B = mix( b, B, k1 ); px = mix( 12.0, 2.5, k1 ); } }
  // past the last ring the hills are forest and the plain is fields
  { vec2 d2 = abs( p - pvRing[ 2 ].xy ); float k2 = smoothstep( pvRing[ 2 ].z * 0.97, pvRing[ 2 ].z * 0.80, max( d2.x, d2.y ) ), hill = smoothstep( 40.0, 90.0, vPvW.y ); A = mix( vec4( 1.0, 0.0, 1.0, 1.0 ), A, k2 ); B = mix( vec4( 0.06, hill, 0.75 * ( 1.0 - hill ), 0.0 ), B, k2 ); }
}`;
// ---------------------------------------------------------------- the ground
const GROUND = { common: `
uniform highp sampler2DArray pvMapA, pvMapB; uniform vec4 pvRing[ 3 ];
${COMMON}
${RINGS}`, map: `
  vec2 pvP = vec2( vPvW.x, - vPvW.z ); float pvD = length( vPvW - cameraPosition ); pvDx = dFdx( pvP ); pvDy = dFdy( pvP ); pvFar = smoothstep( 30.0, 160.0, pvD ); vec3 up = normalize( vPvN ); vec4 A, B; float px; pvMaps( pvP, A, B, px );
  float n1 = pvNo( pvP * 0.37 + 3.0 ), n2 = pvNo( pvP * 1.9 ), n3 = pvNo( pvP * 0.045 + 9.0 ), n4 = pvNo( pvP * 0.011 ); pvK = pvNo( pvP * 0.31 + 50.0 ); float fine = ( n1 - 0.5 ) * 0.7 + ( n2 - 0.5 ) * 0.5;
  float street = A.r * 16.0 - 8.0, hard = A.g, house = A.b * 6.0, kerb = A.a * 12.0, built = B.r, wood = B.g, crop = B.b, sand = B.a, near = 1.0 - smoothstep( 2.0, 5.0, px ), steep = smoothstep( 0.90, 0.72, up.y ), pvBed;
  built = clamp( built + 0.35 * fine * step( 0.02, built ) * near, 0.0, 1.0 ) * ( 1.0 - ( pvBed = step( 11.0, kerb ) * step( kerb, 11.65 ) * near ) );      // (the strip between the two sides is grass, also in the middle of the town)
  crop *= 1.0 - smoothstep( 0.35, 0.7, built ); wood *= 1.0 - built;
  // a street of earth or gravel has a ragged edge, blacktop a broken one
  float rag = mix( 0.85, 0.16, smoothstep( 0.4, 0.9, hard ) ), edge = street + rag * fine * near, on = 1.0 - smoothstep( - 0.10 - 0.35 * px, 0.10 + 0.35 * px, edge ), bt = smoothstep( 0.85, 0.95, hard ), cc = smoothstep( 0.55, 0.62, hard ) * ( 1.0 - smoothstep( 0.72, 0.80, hard ) ), gr = smoothstep( 0.2, 0.3, hard ) * ( 1.0 - smoothstep( 0.4, 0.5, hard ) ), ea = 1.0 - max( max( bt, cc ), gr );
  float shoulder = ( 1.0 - on ) * smoothstep( 2.6, 0.2, street + 1.1 * fine ) * ( 1.0 - 0.85 * pvBed ), dusty = max( shoulder * 0.85, smoothstep( 7.0, 1.0, kerb + 2.5 * fine ) );
  float kind, tone, bank; pvPlot( pvP, kind, tone, bank ); bank += 0.35 * fine; float bund = ( 1.0 - smoothstep( 0.35 + 0.2 * px, 0.75 + 0.4 * px, bank ) ) * ( 1.0 - 0.6 * smoothstep( 300.0, 900.0, pvD ) );
  float rice = step( kind, 0.80 ), stub = step( 0.80, kind ) * step( kind, 0.88 ), till = step( 0.88, kind ) * step( kind, 0.92 ), veg = step( 0.92, kind ); vec3 riceC = pvRipe( tone + 0.25 * ( n3 - 0.5 ) ) * ( 0.86 + 0.28 * n1 );${C(`
  // what stands there this month (climate/season.js): the crop takes the place of October's rice, earth and straw lie between and after it
  PgPlot plot = pgPlot( kind, tone, n3 ); float strawy = plot.straw, open_ = 1.0 - veg; riceC = plot.tint * ( 0.86 + 0.28 * n1 ); rice = plot.cover * open_; stub = open_ * ( 1.0 - plot.cover ); till = 0.0;`)}
  float bare = built * smoothstep( 0.30, 0.62, 0.55 * n1 + 0.45 * n3 + 0.25 * built ), grass = 1.0;
  // around a house: a skirt of cement or of trodden earth, damp and dark against the wall
  float skirt = smoothstep( 1.15, 0.85, house + 0.25 * fine ) * near * step( 0.02, built );
  float ground = 1.0 - on; PvSum o = PvSum( vec3( 0.0 ), 0.0, vec2( 0.0 ), 0.0 ); float cw = crop * ground * ( 1.0 - dusty ) * ( 1.0 - bund ), ww = wood * ground * ( 1.0 - 0.7 * dusty ), sw = sand * ground, bw = max( bare, dusty ) * ground * ( 1.0 - sw ), gw = max( 0.0, ground * ( 1.0 - max( bw, max( cw, max( ww, sw ) ) ) ) + bund * crop * ground * 0.8 );
  vec3 lush = mix( ${v3(SEASON.lush[0])}, ${v3(SEASON.lush[1])}, n3 ) * ( 0.80 + 0.42 * n4 );${C(` lush = mix( lush, vec3( 1.38, 1.16, 0.74 ) * ( 0.80 + 0.3 * n3 ), clamp( ( pgLand.x - 0.18 ) * 1.15 * ( 0.55 + 0.9 * n1 ), 0.0, 0.92 ) );`)} bw *= 1.0 - skirt * 0.8;
  pvAdd( o, 0, pvP, gw + cw * ( rice + 0.75 * veg ), mix( lush, mix( riceC, vec3( 0.55, 0.95, 0.45 ), veg ), clamp( cw / max( gw + cw, 1e-3 ), 0.0, 1.0 ) ) );
  pvAdd( o, 4, pvP, cw * ( stub + till + 0.3 * veg ), ${C('mix( vec3( 0.92, 0.80, 0.66 ) * ( 1.0 + 0.35 * pgLand.x ), vec3( 1.40, 1.24, 0.84 ), strawy )', `stub > 0.5 ? ${v3(SEASON.stubble)} : vec3( 0.80, 0.72, 0.62 )`)} );
  pvAdd( o, 6, pvP, ww * smoothstep( 0.25, 0.7, wood + 0.4 * ( n1 - 0.5 ) ), vec3( 1.12, 0.98, 0.74 ) );
  pvAdd( o, 1, pvP, bw * ( 0.55 + 0.6 * n3 ) + on * ea * 1.0, vec3( 1.20, 1.10, 0.98 ) * ( 0.86 + 0.3 * n1 ) );
  pvAdd( o, 2, pvP, bw * smoothstep( 0.35, 0.75, n1 + 0.3 * dusty ) * 0.9, vec3( 1.22, 1.14, 1.02 ) );
  pvAdd( o, 3, pvP, on * gr + shoulder * 0.5 * gr * ground, vec3( 0.86, 0.83, 0.80 ) );
  pvAdd( o, 7, pvP, sw + on * bt * smoothstep( 0.62, 0.95, n1 * 0.7 + 0.45 * smoothstep( - 1.1, - 0.1, street ) ) * 0.55, vec3( 0.92, 0.88, 0.84 ) );
  pvAdd( o, 9, pvP, on * bt, vec3( 1.75, 1.70, 1.62 ) * ( 0.85 + 0.3 * n3 ) );
  pvAdd( o, 10, pvP, on * cc + skirt * ground * step( 0.35, pvH( floor( pvP / 34.0 ) ) ), vec3( 0.82, 0.82, 0.80 ) );
  vec3 alb; pvEnd( o, up, alb, 1.25 );
  // two lines of wheels where nothing hard lies, the damp foot of a wall, wet sand by the water, a slow drift of colour over the plain
  alb *= 1.0 - 0.30 * smoothstep( 0.7, 0.0, house ) * near * built; alb *= mix( 1.0, 0.86, on * ( 1.0 - bt ) * smoothstep( - 0.5, - 1.0, street ) * smoothstep( - 1.9, - 1.4, street ) ); alb *= 0.88 + 0.24 * n4;
  // standing crops are dark between their stalks and lean in the wind's patches; far off they are one tone
  alb *= 1.0 - cw * rice * 0.35 * smoothstep( 0.55, 0.15, n2 ) * ( 1.0 - pvFar );
${C(`  pgSoak = 1.0 - on * max( bt, cc );      // (earth drinks the rain, blacktop carries it)
  // a flooded plot: brown water that mirrors the sky, still between the banks, the young rice standing in it
  { float w = cw * plot.wet * smoothstep( 0.30, 0.62, 0.55 * plot.wet + 0.35 * n1 + 0.10 * n2 ) * ( 1.0 - 0.55 * plot.cover * ( 1.0 - pvFar ) - 0.75 * plot.cover * pvFar ); alb = mix( alb, vec3( 0.060, 0.050, 0.036 ), w ); pvRough = mix( pvRough, 0.05, w ); pvTilt = normalize( mix( pvTilt, up, w ) ); pgHollow = w; }
`)}  // the wide road seen from afar, before its own stones stand there
  float pav = 1.0 - smoothstep( 0.0, 0.05, A.a ); alb = mix( alb, vec3( 0.070, 0.070, 0.072 ), pav * smoothstep( 1.0, 2.4, px ) ); alb = mix( alb, vec3( 0.20, 0.17, 0.13 ) * ( 0.7 + 0.6 * n1 ), steep * 0.75 * ( 1.0 - wood * smoothstep( 60.0, 300.0, pvD ) ) );
  // forest farther than its trees are drawn: the crowns seen from afar, darker in the gullies between them
  { float far = wood * ground * smoothstep( 420.0, 1000.0, pvD ), a = pvNo( pvP / 9.0 ), b = pvNo( pvP / 46.0 + 5.0 ), c = pvNo( pvP / 240.0 + 11.0 ); a = mix( a, 0.5, smoothstep( 1500.0, 4000.0, pvD ) ); alb = mix( alb, mix( vec3( 0.026, 0.047, 0.013 ), vec3( 0.066, 0.092, 0.028 ), 0.40 * a + 0.35 * b + 0.25 * c ), far ); pvRough = mix( pvRough, 1.0, far ); }
  diffuseColor.rgb *= alb;` };

// ---------------------------------------------------------------- the streets' stonework
const STREET = { common: `
${COMMON}
flat varying float vPvK; varying vec3 vPvU; float pvMetal = 0.0;
float pvL( float x, float a, float w, float p ) { return smoothstep( w + p, w, abs( x - a ) ); }`, map: `
  vec2 pvP = vec2( vPvW.x, - vPvW.z ); float pvD = length( vPvW - cameraPosition ); pvDx = dFdx( pvP ); pvDy = dFdy( pvP ); pvFar = smoothstep( 30.0, 160.0, pvD ); vec3 up = normalize( vPvN ), alb = vec3( 0.0 ); float n1 = pvNo( pvP * 0.37 + 3.0 ), n2 = pvNo( pvP * 1.9 ), n3 = pvNo( pvP * 0.045 + 9.0 ); pvK = pvNo( pvP * 0.31 + 50.0 );
  PvSum o = PvSum( vec3( 0.0 ), 0.0, vec2( 0.0 ), 0.0 ); int kd = int( vPvK + 0.5 ); float x = vPvU.x, s = vPvU.y, w = vPvU.z, fw = max( fwidth( s ), 1e-3 );
  if ( kd < 2 ) {
    // blacktop: newer and older stretches, square patches where it was dug up, the two darker lines of the wheels in each lane, dust along the kerb
    float old = smoothstep( 0.46, 0.86, n3 + 0.25 * ( n1 - 0.5 ) ), dust = 0.0, wheel = 0.0; vec2 pc = floor( vec2( s / 7.0, x / 2.2 ) ); float patch_ = 0.0;
    if ( kd == 0 ) { float lanes = max( 1.0, floor( w / 3.3 + 0.35 ) ), lw = w / lanes, u = fract( x / lw ) * lw - 0.5 * lw; wheel = ( 1.0 - smoothstep( 0.10, 0.62, abs( abs( u ) - 0.82 ) ) ) * ( 0.65 + 0.35 * n1 ); float e = min( x, w - x ); dust = smoothstep( 1.0, 0.05, e + 0.5 * ( n1 - 0.5 ) );${CLIMATE ? ' pgHollow = 0.20 * smoothstep( 1.5, 0.1, e ) + 0.05 * wheel - 0.05;' : ''} vec2 pf = vec2( s, x ) - pc * vec2( 7.0, 2.2 ); float h = pvH( pc + 3.0 ); patch_ = step( 0.984, h ) * step( 0.4, pf.x ) * step( pf.x, 2.0 + 4.0 * fract( h * 91.0 ) ) * step( 0.2, pf.y ) * step( pf.y, 2.0 ); alb = vec3( 1.0 ) - vec3( 0.10, 0.10, 0.09 ) * pvL( u, 0.0, 0.28, 0.35 ); }
    else { dust = 0.35 * smoothstep( 0.45, 0.8, n1 ); alb = vec3( 1.0 ); }
    vec3 m = alb; pvAdd( o, 8, pvP, 1.0 - 0.75 * old + patch_, vec3( 2.0, 1.95, 1.88 ) ); if ( w > 6.0 ) old *= 0.30; pvAdd( o, 9, pvP, old * ( 1.0 - patch_ ), vec3( 1.62, 1.56, 1.46 ) ); pvAdd( o, 7, pvP, dust * 0.75 * smoothstep( 0.2, 0.7, 0.5 * n2 + 0.6 * dust ), vec3( 0.80, 0.76, 0.70 ) );
    pvEnd( o, up, alb, 0.85 ); alb *= m * ( 0.90 + 0.2 * n3 ); alb *= 1.0 - 0.15 * wheel; pvRough = mix( pvRough, 0.62, wheel * 0.5 ); alb = mix( alb, alb * 0.76, patch_ ); alb = mix( alb, vec3( dot( alb, vec3( 0.33 ) ) ) * vec3( 1.10, 1.03, 0.92 ), 0.35 ); alb *= mix( vec3( 0.68, 0.665, 0.64 ), vec3( 0.95 ), clamp( dust * 0.6, 0.0, 1.0 ) );      // (as dark as the photos have it, the dust along the kerb lighter)
  } else if ( kd == 2 || kd == 6 || kd == 8 ) {
    vec2 q = abs( up.y ) > 0.6 ? pvP : vec2( s, vPvW.y ); pvDx = dFdx( q ); pvDy = dFdy( q ); pvAdd( o, 10, q, 1.0, vec3( 1.10, 1.08, 1.02 ) ); pvEnd( o, up, alb, 0.6 ); 
    // cast stones a stride long, painted black and white by turns; the paint goes where feet and tyres rub it
    if ( kd == 2 ) { float t = s / 0.5, k = floor( t ), f = t - k, tw = fw, a = smoothstep( 0.0, tw, f ) * smoothstep( 0.0, tw, 1.0 - f ), bw = mod( k, 2.0 ); bw = mix( bw, 0.5, smoothstep( 0.7, 1.6, tw ) ); float worn = smoothstep( 0.60, 0.95, 0.55 * n2 + 0.45 * n1 + 0.22 * smoothstep( 0.10, 0.0, x ) ); vec3 c = mix( vec3( 0.030 ), vec3( 0.62, 0.61, 0.57 ), bw ) * ( 0.8 + 0.3 * n1 ); alb = mix( c, alb, worn * 0.75 ); alb *= mix( 0.55, 1.0, mix( a, 1.0, smoothstep( 0.02, 0.08, tw ) ) ); alb = mix( alb, vec3( 0.20, 0.165, 0.12 ), 0.55 * smoothstep( 0.05, 0.0, x ) ); pvRough = 0.75; }
  } else if ( kd == 3 ) {
    // blocks laid in patterns, red and grey, dust in their joints
    pvAdd( o, 11, pvP, 1.0, vec3( 1.02, 0.98, 0.94 ) ); pvAdd( o, 7, pvP, 0.55 * smoothstep( 0.45, 0.85, n1 + 0.2 * n2 ), vec3( 0.72, 0.68, 0.62 ) ); pvEnd( o, up, alb, 0.9 ); alb = mix( vec3( dot( alb, vec3( 0.34 ) ) ) * vec3( 1.02, 1.0, 0.96 ), alb, 0.22 ) * ( 0.82 + 0.3 * n3 );
    // the covers of the drain, a row of cast slabs; the yellow ribbed tiles for those who can't see
    if ( w > 1.9 ) { float slab = smoothstep( 1.24, 1.27, x ) * smoothstep( 2.18, 2.15, x ), j = abs( fract( s / 0.92 ) - 0.5 ) * 0.92, gap = smoothstep( 0.445, 0.455, j ) * ( 1.0 - smoothstep( 0.03, 0.12, fw ) ); vec3 cc = vec3( 0.235, 0.230, 0.215 ) * ( 0.75 + 0.35 * n2 ) * ( 0.85 + 0.3 * pvH( vec2( floor( s / 0.92 ), 4.0 ) ) ); alb = mix( alb, cc * ( 1.0 - 0.7 * gap ), slab );
      float tile = smoothstep( 0.72, 0.735, x ) * smoothstep( 1.09, 1.075, x ), rib = 0.80 + 0.20 * smoothstep( 0.2, 0.6, abs( fract( x / 0.075 ) - 0.5 ) * 2.0 ) * ( 1.0 - smoothstep( 0.01, 0.05, fw ) ); vec3 yc = mix( vec3( 0.50, 0.33, 0.10 ), vec3( 0.30, 0.25, 0.17 ), smoothstep( 0.45, 0.9, 0.6 * n1 + 0.4 * n2 ) ); alb = mix( alb, yc * rib * ( 0.85 + 0.2 * n2 ), tile * step( 0.12, pvH( vec2( floor( s / 0.3 ), 9.0 ) ) ) ); }
  } else if ( kd == 7 ) { float worn = smoothstep( 0.35, 0.80, 0.55 * n1 + 0.45 * n2 ); if ( worn > 0.72 ) discard; pvAdd( o, 8, pvP, 1.0, vec3( 1.6 ) ); pvEnd( o, up, alb, 0.6 ); alb = mix( vec3( 0.115, 0.285, 0.205 ), alb, 0.25 + 0.75 * worn ) * ( 0.85 + 0.25 * n2 ); }
  else {
    // the painted lines: thick paint, cracked and rubbed thin by wheels
    float worn = smoothstep( 0.52, 1.0, 0.25 * pvNo( pvP * 2.6 ) + 0.62 * pvNo( pvP * 31.0 ) + 0.22 * n1 ), keep = 1.0 - 0.72 * worn; if ( keep < 0.40 && pvD < 30.0 ) discard; pvAdd( o, 8, pvP, 1.0, vec3( 1.0 ) ); vec3 c; pvEnd( o, up, c, 0.5 ); alb = mix( c * 1.6, kd == 5 ? vec3( 0.52, 0.33, 0.055 ) : vec3( 0.56, 0.56, 0.53 ), keep ) * ( 0.82 + 0.25 * n2 ); pvRough = 0.7; }
  diffuseColor.rgb *= clamp( alb, 0.0, 0.9 );` };

function material(part, pictures, extra, key, attr = '') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), uniforms = { pvAlb: { value: pictures.alb }, pvNrm: { value: pictures.nrm }, pvTile: { value: SETS.map((s) => s[1]) }, ...extra };
  if (CLIMATE) m.defines = { ...m.defines, PG_PUDDLES: '' };      // (rain stands on the ground and on the road: climate/wet.js)
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPvW; varying vec3 vPvN; ${attr ? 'attribute vec4 aPv; flat varying float vPvK; varying vec3 vPvU;' : ''}`).replace('#include <project_vertex>', `#include <project_vertex>\nvPvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vPvN = normalize( mat3( modelMatrix ) * objectNormal );${attr ? ' vPvK = aPv.x; vPvU = aPv.yzw;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT_LITE ? '#define PV_LITE' : ''}\n${part.common}`).replace('#include <map_fragment>', part.map).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pvRough;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize( ( viewMatrix * vec4( pvTilt, 0.0 ) ).xyz );'); };
  m.customProgramCacheKey = () => `pv-${key}${PAINT_LITE ? '-lite' : ''}-3`; m.name = `province-${key}`; m.userData.uniforms = uniforms; return m;
}

// the moving maps: three rings in two picture arrays; put() writes a square of points into one of them
export function createMaps(renderer) {
  const N = PAINT_LITE ? MAPS.n / 2 : MAPS.n, gl = renderer.getContext(), tex = () => { const t = new THREE.DataArrayTexture(null, N, N, 3); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t); return t; }, A = tex(), B = tex(), H = new THREE.DataTexture(new Float32Array(N * N), N, N, THREE.RedFormat, THREE.FloatType); H.minFilter = H.magFilter = THREE.NearestFilter; H.wrapS = H.wrapT = THREE.RepeatWrapping; H.needsUpdate = true; renderer.initTexture(H);      // (H: how high the land lies, for what grows on it: the nearest ring alone)
  const ring = MAPS.steps.map((s) => new THREE.Vector4(0, 0, N * s / 2 - MAPS.cell * s, 1 / (N * s)));
  const put = (t, layer, x, y, n, data) => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(t).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, layer, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, data); };
  const high = (x, y, n, data) => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(H).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, n, n, gl.RED, gl.FLOAT, data); };
  return { N, A, B, H, ring, put(layer, i, j, n, a, b, h = null) { const x = ((i % N) + N) % N, y = ((j % N) + N) % N; put(A, layer, x, y, n, a); put(B, layer, x, y, n, b); if (h) high(x, y, n, h); } };
}
export const groundPaint = (pictures, maps) => material(GROUND, pictures, { pvMapA: { value: maps.A }, pvMapB: { value: maps.B }, pvRing: { value: maps.ring } }, 'ground');
export const streetPaint = (pictures) => material(STREET, pictures, {}, 'street', 'aPv');
export const markPaint = (pictures) => { const m = material(STREET, pictures, {}, 'street', 'aPv'); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m; };

// slow brown green water: small ripples that drift, the sky in it, the banks' colour near them
export function waterPaint() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.10, metalness: 0 }), time = { value: 0 }; m.name = 'province-water';
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); sh.uniforms.pvTime = time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPvW;').replace('#include <project_vertex>', '#include <project_vertex>\nvPvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float pvTime; varying vec3 vPvW;\n${PLOTS}`).replace('#include <map_fragment>', `{ float n = pvNo( vPvW.xz * 0.09 ), k = pvNo( vPvW.xz * 0.6 + pvTime * 0.05 ); diffuseColor.rgb = mix( vec3( 0.050, 0.052, 0.030 ), vec3( 0.105, 0.088, 0.052 ), 0.6 * n + 0.3 * k ); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n  { vec2 p = vPvW.xz; float t = pvTime, e = 0.12, d = length( vPvW - cameraPosition ), f = 0.034 * exp( - d * 0.012 ); vec2 a = p * 1.3 + vec2( t * 0.35, t * 0.10 ), b = p * 3.1 - vec2( t * 0.22, t * 0.40 ); float h0 = pvNo( a ) + 0.45 * pvNo( b ), hx = pvNo( a + vec2( e * 1.3, 0.0 ) ) + 0.45 * pvNo( b + vec2( e * 3.1, 0.0 ) ), hz = pvNo( a + vec2( 0.0, e * 1.3 ) ) + 0.45 * pvNo( b + vec2( 0.0, e * 3.1 ) ); normal = normalize( ( viewMatrix * vec4( normalize( vec3( - ( hx - h0 ) / e * f, 1.0, - ( hz - h0 ) / e * f ) ), 0.0 ) ).xyz ); }`); };
  m.customProgramCacheKey = () => 'pv-water-1'; m.onBeforeRender = () => { time.value = performance.now() / 1000; }; return m;
}
