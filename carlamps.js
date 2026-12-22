// The car's own light on the world: headlights with a real beam (the low one cut off flat, a little higher on the right, so it
// does not blind), high beam, fog lamps, the red glow of tail and brake lights behind the car, the white of the reverse lamps, the
// amber of the turn signals, and the lamp in the cabin's roof.
//
// Not three.js lights: one more light there makes every material in the world a new shader and costs every pixel, on or off. This
// is one piece of code that every material already carries (as the haze and the bounce light do), skipped at once where no lamp
// reaches. By day the sun is hundreds of times stronger and nothing shows, as outside; in the jungle's shade and at night it does.
// First half: what each lamp gives (plain numbers, tested in test/carlive.mjs). Second half: the shader.
import * as THREE from 'three';
import { hazeUniforms } from './light.js';

// the lamps' places (metres, the model's frame: x forward, y up, z right) and strengths (three.js light units at 1 m; the sun is 18). Real lamps are
// some twenty times weaker against the sun: here they are set so that the beam still shows in the jungle's shade, where a camera would open up
export const LAMPS = {
  head: { at: [2.12, 0.676, 0.69], low: 2800, high: 7000, fog: 600, reach: 170 },
  rear: { at: [-2.25, 0.90, 0.70], tail: 0.28, brake: 2.4, reverse: 4.0, turn: 2.6, reach: 14 },
  front: { at: [1.95, 0.70, 0.86] },
  dome: { at: [0.02, 1.33, 0], give: 1.5 },
  red: [1, 0.045, 0.02], amber: [1, 0.38, 0.03], white: [1, 0.96, 0.88],
};

const U = {
  clOn: { value: new THREE.Vector3() },                     // headlights reach the world, the rear lamps do, the cabin's lamp is on
  clInv: { value: new THREE.Matrix4() }, clCar: { value: new THREE.Matrix4() },          // world to car, car to world
  clHead: { value: new THREE.Vector3() },                   // low, high, fog
  clRear: { value: new THREE.Vector3() }, clTurn: { value: new THREE.Vector2() },          // tail + brake (red), reverse, dome; turn left, right
};
Object.assign(hazeUniforms, U);
const v3 = (a) => `vec3( ${a.map((x) => x.toFixed(4)).join(', ')} )`, f = (x) => x.toFixed(4);

THREE.ShaderChunk.lights_pars_begin += `
uniform vec3 clOn; uniform mat4 clInv; uniform mat4 clCar; uniform vec3 clHead; uniform vec3 clRear; uniform vec2 clTurn;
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
    if ( clOn.x > 0.0 && clP.x > ${f(LAMPS.head.at[0] - 0.1)} && clP.x < ${f(LAMPS.head.reach)} ) {
      for ( int i = 0; i < 2; i ++ ) {
        vec3 d = clP - vec3( ${f(LAMPS.head.at[0])}, ${f(LAMPS.head.at[1])}, i == 0 ? - ${f(LAMPS.head.at[2])} : ${f(LAMPS.head.at[2])} ); float r2 = dot( d, d );
        float e = dot( clBeam( d ), clHead ) / ( r2 + 1.0 ) * ( 1.0 - smoothstep( ${f(LAMPS.head.reach * 0.6)}, ${f(LAMPS.head.reach)}, clP.x ) );
        if ( e > 1e-4 ) { clL.color = ${v3(LAMPS.white)} * e; clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz ); RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
      }
    }
    if ( clOn.y > 0.0 && abs( clP.x ) < ${f(LAMPS.rear.reach)} && abs( clP.z ) < 9.0 ) {
      for ( int i = 0; i < 2; i ++ ) {
        float s = i == 0 ? - 1.0 : 1.0, turn = i == 0 ? clTurn.x : clTurn.y;
        vec3 d = clP - vec3( ${f(LAMPS.rear.at[0])}, ${f(LAMPS.rear.at[1])}, s * ${f(LAMPS.rear.at[2])} ); float r2 = dot( d, d ), out_ = max( - d.x, 0.0 ) / sqrt( r2 + 1e-4 );
        vec3 c = ( ${v3(LAMPS.red)} * clRear.x + ${v3(LAMPS.white)} * clRear.y + ${v3(LAMPS.amber)} * turn ) * out_ / ( r2 + 0.12 ) * step( clP.x, - 2.36 );
        if ( turn > 0.0 && clP.x > - 1.0 ) { d = clP - vec3( ${f(LAMPS.front.at[0])}, ${f(LAMPS.front.at[1])}, s * ${f(LAMPS.front.at[2])} ); r2 = dot( d, d ); c = ${v3(LAMPS.amber)} * turn * max( ( d.x * 0.6 + s * d.z * 0.8 ) / sqrt( r2 + 1e-4 ), 0.0 ) / ( r2 + 0.12 ) * step( 0.93, abs( clP.z ) + step( 2.3, clP.x ) ); }
        if ( max( c.r, c.g ) > 1e-4 ) { clL.color = c; clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz ); RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
      }
    }
    if ( clOn.z > 0.0 && abs( clP.z ) < 0.74 && clP.y > 0.26 && clP.y < 1.42 && abs( clP.x + 0.45 ) < 1.5 ) {
      vec3 d = clP - ${v3(LAMPS.dome.at)}; clL.color = vec3( 1.0, 0.86, 0.66 ) * clRear.z / ( dot( d, d ) + 0.08 ); clL.direction = normalize( ( viewMatrix * ( clCar * vec4( - d, 0.0 ) ) ).xyz );
      RE_Direct( clL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`;

// what is lit now, from the cabin's lamps (carlive.js, each 0..1): the numbers the shader gets
export function lampLight(l) {
  const H = LAMPS.head, R = LAMPS.rear, z = (v) => (v > 0.02 ? v : 0);
  return { head: [z(l.head) * H.low, z(l.high) * H.high, z(l.fog) * H.fog], red: z(l.tail) * R.tail + z(l.brake) * R.brake, white: z(l.reverse) * R.reverse, turn: [z(l.left) * R.turn, z(l.right) * R.turn], dome: z(l.dome) * LAMPS.dome.give };
}
// once a frame, after the car stands where it is drawn
export function placeLamps(model, lamps) {
  const L = lampLight(lamps); U.clHead.value.set(...L.head); U.clRear.value.set(L.red, L.white, L.dome); U.clTurn.value.set(...L.turn);
  U.clOn.value.set(L.head[0] + L.head[1] + L.head[2], L.red + L.white + L.turn[0] + L.turn[1], L.dome);
  U.clInv.value.copy(model.matrixWorld).invert(); U.clCar.value.copy(model.matrixWorld);
}
export const lampUniforms = U;
