// The garage (Dec 23): a room of its own for the car that is being picked. Brick at the back, a polished floor, strips of light, and the car on a gold ring
// that turns. While it shows, the world outside is not drawn at all (main.js showCar), so it is the lightest picture of the whole game: a weak laptop rests here.
//
// It costs one shader, no lamp and one small picture (the name on the wall). Its light is worked out once, here, from the strips themselves, and kept in the shape's
// corners; the bricks and the floor's reflection are sums in the shader. The car stands in it with the game's own shaders: the sun turned down as the key
// light, and on every level that has a moving reflection the paint mirrors this room (reflect.js studio). Nothing here reads or moves the physics.
//   the room's own axes: x to the right as the camera sees it, y up from the floor, z towards the camera; the car stands at 0, 0
import * as THREE from 'three';
import { ROOM, roomShape } from './room.js';

export { ROOM } from './room.js';

const f = (x) => { const s = String(+x.toFixed(4)); return /[.e]/.test(s) ? s : s + '.0'; };
export const ROOM_FRAG = (R = ROOM) => /* glsl */`
uniform vec3 uCam, uCar, uPaint; uniform vec2 uTurn; uniform float uHere; uniform sampler2D tName;
varying vec3 vP; varying float vLit; varying float vKind;
float gHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float gNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( gHash( i ), gHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gHash( i + vec2( 0.0, 1.0 ) ), gHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
// old brick, painted dark at the foot with a gold line on top; q: metres along the wall and up it, w: how much of it one pixel covers
vec3 brick( vec2 q, vec2 w ) {
  const vec2 S = vec2( 0.235, 0.075 ); float row = floor( q.y / S.y ); vec2 p = vec2( q.x + 0.5 * S.x * mod( row, 2.0 ), q.y ), id = vec2( floor( p.x / S.x ), row ), in_ = p - id * S;
  vec2 e = min( in_, S - in_ ), m2 = smoothstep( vec2( 0.005 ) - w, vec2( 0.005 ) + w, e ); float m = m2.x * m2.y, v = gHash( id );
  vec3 c = mix( vec3( 0.20, 0.062, 0.036 ), vec3( 0.33, 0.125, 0.07 ), v ) * ( gHash( id + 7.3 ) > 0.88 ? 0.55 : 1.0 );
  c = mix( vec3( 0.17, 0.155, 0.135 ), c, m ) * ( 0.72 + 0.5 * gNoise( q * vec2( 0.7, 1.1 ) ) );
  float foot = 1.0 - smoothstep( 1.05 - w.y, 1.05 + w.y, q.y ), line = smoothstep( 1.05 - w.y, 1.05 + w.y, q.y ) - smoothstep( 1.11 - w.y, 1.11 + w.y, q.y ), wear = gNoise( q * 3.1 );
  c = mix( c, vec3( 0.040, 0.043, 0.050 ) * ( 0.7 + 0.5 * m ), foot * ( 0.88 + 0.12 * wear ) );
  return mix( c, vec3( 0.75, 0.36, 0.05 ), line * ( 0.75 + 0.25 * wear ) );
}
// what the polished floor sees of the back wall at the height y, softer the further it is: the long strip, and the bricks as one tone
float mirrored( float y, float soft ) {
  float d = ( y - ${f(R.strips[0][0][1])} ) / soft; return ${f(R.strips[0][3] * R.strips[0][2])} / ( 1.7725 * soft ) * exp( - d * d ) + 0.30 * exp( - abs( y - 3.5 ) * 1.1 );
}
void main() {
  vec3 col;
  if ( vKind > 1.5 ) col = vec3( 1.0, 0.95, 0.88 ) * vLit;
  else if ( vKind > 0.5 ) {
    bool back = abs( vP.x ) < ${f(R.side - 0.01)}; vec2 q = back ? vP.xy : vec2( vP.z, vP.y ), w = fwidth( q ) * 0.6 + 0.0015; vec3 a = brick( q, w );
    if ( back ) { vec2 n = vec2( ( vP.x + 6.9 ) / 12.4, ( vP.y - 1.55 ) / 1.55 ); if ( n.x > 0.0 && n.x < 1.0 && n.y > 0.0 && n.y < 1.0 ) a = mix( a, vec3( 0.52, 0.47, 0.40 ), texture2D( tName, n ).r * ( 0.42 + 0.4 * gNoise( vP.xy * 5.0 ) ) ); }
    col = a * vLit * 0.3183;
  } else {
    vec2 q = vP.xz, w = fwidth( q ) + 0.002, cell = abs( fract( q / 4.0 + 0.5 ) - 0.5 ) * 4.0; float joint = 1.0 - min( smoothstep( 0.004, 0.004 + w.x, cell.x ), smoothstep( 0.004, 0.004 + w.y, cell.y ) );
    vec3 a = vec3( 0.105, 0.108, 0.112 ) * ( 0.7 + 0.35 * gNoise( q * 0.8 ) + 0.25 * gNoise( q * 4.0 ) ) * ( 1.0 - 0.6 * joint );
    // under the car no lamp reaches the floor; the car as a box, turned with it
    vec2 c = vec2( q.x * uTurn.x - q.y * uTurn.y, q.x * uTurn.y + q.y * uTurn.x ); float d = length( max( abs( c ) - vec2( uCar.x - 0.35, uCar.z - 0.2 ), 0.0 ) ), dark = 1.0 - 0.93 * uHere * exp( - d * d / 0.22 );
    col = a * vLit * 0.3183 * dark;
    // the polish: the way the light comes back, up to the wall, unless the car is in it
    vec3 V = normalize( vP - uCam ), r = vec3( V.x, abs( V.y ), V.z ); float F = 0.035 + 0.55 * pow( 1.0 - r.y, 5.0 );
    float t = r.z < -0.02 ? ( ${f(R.wall)} - vP.z ) / r.z : 60.0; float see = mirrored( r.y * t, 0.05 + 0.045 * t ) * step( t, 50.0 );
    vec3 o = vec3( c.x, 0.0, c.y ), k = vec3( r.x * uTurn.x - r.z * uTurn.y, r.y, r.x * uTurn.y + r.z * uTurn.x ); k = mix( k, vec3( 1e-4 ), vec3( lessThan( abs( k ), vec3( 1e-4 ) ) ) );
    vec3 t0 = ( vec3( - uCar.x, 0.12, - uCar.z ) - o ) / k, t1 = ( vec3( uCar.x, uCar.y, uCar.z ) - o ) / k, lo = min( t0, t1 ), hi = max( t0, t1 ); float hit = max( 0.0, min( hi.x, min( hi.y, hi.z ) ) - max( 0.0, max( lo.x, max( lo.y, lo.z ) ) ) );
    float body = uHere * smoothstep( 0.0, 1.8, hit ); col += F * mix( vec3( 1.0, 0.95, 0.88 ) * see, uPaint * 0.4, body );
    // the ring
    float g = abs( length( q ) - ${f(R.ring)} ), gw = max( w.x, w.y ) * 0.5; col += vec3( 1.0, 0.50, 0.09 ) * ( 2.6 * ( 1.0 - smoothstep( 0.02 - gw * 0.5, 0.02 + gw, g ) ) + 0.10 * exp( - g * 5.0 ) * dark );
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// the name on the wall: a stencil, painted once
function nameOf(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 128; do { size -= 4; g.font = `800 ${size}px system-ui, "Segoe UI", Roboto, sans-serif`; } while (size > 40 && g.measureText(text).width > 1000); g.fillText(text, 512, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

// name: on the wall; car: { long, wide, high } half its length, half its width, its height; paint: its colour (THREE.Color)
export function createShowroom({ name = 'PEREGRINE', car = { long: 2.3, wide: 0.92, high: 1.4 } } = {}) {
  const S = roomShape(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); geo.setAttribute('aLit', new THREE.Float32BufferAttribute(S.lit, 1)); geo.setAttribute('aKind', new THREE.Float32BufferAttribute(S.kind, 1)); geo.setIndex(S.idx);
  const U = { uCam: { value: new THREE.Vector3() }, uCar: { value: new THREE.Vector3(car.long, car.high, car.wide) }, uPaint: { value: new THREE.Color(0.2, 0.02, 0.02) }, uTurn: { value: new THREE.Vector2(1, 0) }, uHere: { value: 1 }, tName: { value: nameOf(name) } };
  const mat = new THREE.ShaderMaterial({ name: 'garage', side: THREE.DoubleSide, uniforms: U, vertexShader: 'attribute float aLit, aKind; varying vec3 vP; varying float vLit; varying float vKind;\nvoid main() { vP = position; vLit = aLit; vKind = aKind; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: ROOM_FRAG() });
  const mesh = new THREE.Mesh(geo, mat), inv = new THREE.Matrix4(); mesh.name = 'garage-room'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.visible = false;
  mesh.onBeforeRender = (r, s, cam) => { U.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.copy(mesh.matrixWorld).invert()); };
  return { mesh, uniforms: U, fit(c) { U.uCar.value.set(c.long, c.high, c.wide); },
    // is there a car on the ring? (none while another one is on its way: then no shadow either)
    stands(on) { U.uHere.value = on ? 1 : 0; },
    // the floor's middle (three.js axes), and the compass angle from the car to the camera (the physics': 0 east, against the clock)
    place(x, y, z, toCamera) { mesh.position.set(x, y, z); mesh.rotation.set(0, toCamera + Math.PI / 2, 0); mesh.updateMatrixWorld(true); },
    // how the car stands in the room: its own compass angle
    turn(yaw, toCamera) { const a = yaw - toCamera - Math.PI / 2; U.uTurn.value.set(Math.cos(a), Math.sin(a)); } };
}
