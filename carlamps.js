// The car's own light on the world: headlights with a real beam (the low one cut off flat, a little higher on the right, so it
// does not blind), high beam, fog lamps, the red glow of tail and brake lights behind the car, the white of the reverse lamps, the
// amber of the turn signals, and the lamp in the cabin's roof.
//
// Not three.js lights: one more light there makes every material in the world a new shader and costs every pixel, on or off. This
// is one piece of code that every material already carries (as the haze and the bounce light do), skipped at once where no lamp
// reaches. By day the sun is hundreds of times stronger and nothing shows, as outside; in the jungle's shade and at night it does.
// What each lamp gives is plain numbers in carlive.js (LAMPS, lampLight; tested in test/carlive.mjs).
import * as THREE from 'three';
import './worldlight.js';      // (both add to the same piece of three.js, always in this order: otherwise chance decided at each start which came first, and every shader was another one)
import { hazeUniforms } from './light.js';
import { LAMPS, lampLight } from './carlive.js';
import { onCar } from './car.js';

const U = {
  clOn: { value: new THREE.Vector3() },                     // headlights reach the world, the rear lamps do, the cabin's lamp is on
  clInv: { value: new THREE.Matrix4() }, clCar: { value: new THREE.Matrix4() },          // world to car, car to world
  clHead: { value: new THREE.Vector3() },                   // low, high, fog
  clRear: { value: new THREE.Vector3() }, clTurn: { value: new THREE.Vector2() },          // tail + brake (red), reverse, dome; turn left, right
  clWhole: { value: new THREE.Vector4(1, 1, 1, 1) },       // front left, front right, rear left, rear right: 0 where a crash broke it (cardamage.js)
  // where this car's lamps are (carlive.js LAMPS): head and its reach; rear and how far behind it starts; front and how wide; roof lamp and how far ahead the front's starts; the cabin's box
  clAt: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
};
onCar(() => { const { head, rear, front, dome } = LAMPS, b = dome.box; [[...head.at, head.reach], [...rear.at, rear.behind], [...front.at, front.wide], [...dome.at, front.ahead], b.slice(0, 4), [b[4], 0, 0, 0]].forEach((v, i) => U.clAt.value[i].set(...v)); });
Object.assign(hazeUniforms, U);
const v3 = (a) => `vec3( ${a.map((x) => x.toFixed(4)).join(', ')} )`, f = (x) => x.toFixed(4);

THREE.ShaderChunk.lights_pars_begin += `
uniform vec3 clOn; uniform mat4 clInv; uniform mat4 clCar; uniform vec3 clHead; uniform vec3 clRear; uniform vec2 clTurn; uniform vec4 clWhole; uniform vec4 clAt[ 6 ];
// what a headlight sends towards d (metres from the lamp, car frame): a wide low beam under a sharp edge with its bright spot just
// below it, a narrow high beam above, a broad flat fog beam close to the ground
vec3 clBeam( vec3 d ) {
  float x = max( d.x, 0.05 ), h = d.z / x, v = d.y / x;
  float edge = - 0.010 + 0.24 * clamp( h - 0.01, 0.0, 0.10 );
  float under = 1.0 - smoothstep( edge - 0.016, edge + 0.008, v ), low = under * ( exp( - h * h * 5.5 ) * 0.30 * exp( v * 9.0 ) + exp( - h * h * 40.0 - ( v + 0.022 ) * ( v + 0.022 ) * 900.0 ) );
  float high = exp( - h * h * 45.0 - v * v * 170.0 ) + 0.16 * exp( - h * h * 9.0 - v * v * 45.0 );
  float fog = ( 1.0 - smoothstep( - 0.05, 0.0, v ) ) * exp( v * 4.0 ) * exp( - h * h * 1.3 );
  return vec3( low, high, fog ) * step( 0.0, d.x );
}
`;
// (at the end of the direct lights, where the surface, its normal and the running sum of light are all at hand)
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( RE_Direct )
  if ( clOn.x + clOn.y + clOn.z > 0.0 ) {
    vec3 clP = ( clInv * vec4( ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, 1.0 ) ).xyz;
    IncidentLight clL; clL.visible = true;
    if ( clOn.x > 0.0 && clP.x > clAt[ 0 ].x - 0.1 && clP.x < clAt[ 0 ].w ) {
      for ( int i = 0; i < 2; i ++ ) {
        vec3 d = clP - vec3( clAt[ 0 ].xy, i == 0 ? - clAt[ 0 ].z : clAt[ 0 ].z ); float r2 = dot( d, d );
        float e = ( i == 0 ? clWhole.x : clWhole.y ) * dot( clBeam( d ), clHead ) / ( r2 + 1.0 ) * ( 1.0 - smoothstep( clAt[ 0 ].w * 0.6, clAt[ 0 ].w, clP.x ) );
        if ( e > 1e-4 ) { clL.color = ${v3(LAMPS.white)} * e; clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz ); RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
      }
    }
    if ( clOn.y > 0.0 && abs( clP.x ) < ${f(LAMPS.rear.reach)} && abs( clP.z ) < 9.0 ) {
      for ( int i = 0; i < 2; i ++ ) {
        float s = i == 0 ? - 1.0 : 1.0, turn = i == 0 ? clTurn.x : clTurn.y;
        vec3 d = clP - vec3( clAt[ 1 ].xy, s * clAt[ 1 ].z ); float r2 = dot( d, d ), out_ = max( - d.x, 0.0 ) / sqrt( r2 + 1e-4 );
        vec3 c = ( ${v3(LAMPS.red)} * clRear.x + ${v3(LAMPS.white)} * clRear.y + ${v3(LAMPS.amber)} * turn ) * out_ / ( r2 + 0.12 ) * step( clP.x, clAt[ 1 ].w ) * ( i == 0 ? clWhole.z : clWhole.w );
        if ( turn > 0.0 && clP.x > - 1.0 ) { d = clP - vec3( clAt[ 2 ].xy, s * clAt[ 2 ].z ); r2 = dot( d, d ); c = ( i == 0 ? clWhole.x : clWhole.y ) * ${v3(LAMPS.amber)} * turn * max( ( d.x * 0.6 + s * d.z * 0.8 ) / sqrt( r2 + 1e-4 ), 0.0 ) / ( r2 + 0.12 ) * step( clAt[ 2 ].w, abs( clP.z ) + step( clAt[ 3 ].w, clP.x ) ); }
        if ( max( c.r, c.g ) > 1e-4 ) { clL.color = c; clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz ); RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
      }
    }
    if ( clOn.z > 0.0 && abs( clP.z ) < clAt[ 4 ].x && clP.y > clAt[ 4 ].y && clP.y < clAt[ 4 ].z && abs( clP.x - clAt[ 4 ].w ) < clAt[ 5 ].x ) {
      vec3 d = clP - clAt[ 3 ].xyz; clL.color = vec3( 1.0, 0.86, 0.66 ) * clRear.z / ( dot( d, d ) + 0.08 ); clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz );
      RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`;

// once a frame, after the car stands where it is drawn
export function placeLamps(model, lamps) {
  const L = lampLight(lamps); U.clHead.value.set(...L.head); U.clRear.value.set(L.red, L.white, L.dome); U.clTurn.value.set(...L.turn);
  U.clOn.value.set(L.head[0] + L.head[1] + L.head[2], L.red + L.white + L.turn[0] + L.turn[1], L.dome);
  U.clInv.value.copy(model.matrixWorld).invert(); U.clCar.value.copy(model.matrixWorld);
}
export const lampUniforms = U;
