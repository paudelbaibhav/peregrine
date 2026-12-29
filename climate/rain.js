// Falling rain (Dec 29). Every drop is a card as long as the way it falls while a shutter stands open, seen from a moving car: so the faster one drives, the more it comes at the windscreen.
// The drops live in a box round the camera that they never leave: one that falls out below comes in again at the top, so a few thousand are enough. Where they strike, a small crown of water jumps up.
import * as THREE from 'three';
import { HAZE_GLSL, CLIMATE } from '../sky.js';
import { hazeUniforms } from '../light.js';
import { wlUniforms } from '../worldlight.js';
import { DIRECT } from '../scenery.js';
const MANY = { lite: [3000, 220], low: [5000, 420], medium: [9000, 700], high: [13000, 1000], ultra: [18000, 1400] }, BOX = [26, 15, 26], FAR = 0.72, WIDE = 2.6;
export function createRain({ scene, level = 'medium' }) {
  if (!CLIMATE) return null; const [N, K] = MANY[level] || MANY.medium;
  const U = { ...hazeUniforms, wlHeight: wlUniforms.wlHeight, wlMap: wlUniforms.wlMap, rT: { value: 0 }, rFall: { value: new THREE.Vector3(0, -8, 0) }, rGone: { value: new THREE.Vector3() }, rSmear: { value: new THREE.Vector3(0, -0.2, 0) }, rLight: { value: new THREE.Color(1, 1, 1) }, rMuch: { value: 0 }, rNear: { value: 0.4 }, rPx: { value: 1e-3 } };
  const quad = (n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new Float32Array(n * 4); let s = 77; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; for (let k = 0; k < r.length; k++) r[k] = rnd(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n; return g; };
  const COL = `gl_FragColor = vec4( ${DIRECT ? 'pow( 1.0 - exp( - c * 0.9 ), vec3( 0.4545 ) )' : 'c'}, a );`, base = { transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, uniforms: U };
  const drops = new THREE.Mesh(quad(N), new THREE.ShaderMaterial({ ...base, vertexShader: `
attribute vec4 iR; uniform vec3 rGone, rSmear; uniform float rMuch, rNear, rPx; varying float vA; varying vec2 vQ;
void main() {
  float far_ = step( ${(1 - FAR).toFixed(2)}, fract( iR.w * 37.3 ) ); vec3 B = vec3( ${BOX.map((v) => v.toFixed(1)).join(', ')} ) * mix( 1.0, ${WIDE.toFixed(1)}, far_ ); vec3 p = mod( iR.xyz * B + rGone * ( 0.88 + 0.24 * iR.w ) - cameraPosition, B ) - 0.5 * B + vec3( 0.0, 1.5 + 9.0 * far_, 0.0 ); float d = length( p );
  vec3 a = p, b = p + rSmear * ( 0.7 + 0.6 * iR.w ), side = cross( normalize( b - a ), normalize( - p ) ); float own = 0.0007 + 0.0009 * iR.z, w = max( own, d * rPx * 0.62 ), thin = own / w;
  vec3 P = cameraPosition + mix( a, b, position.y ) + normalize( side + 1e-5 ) * position.x * w; vQ = position.xy;
  vA = step( fract( iR.w * 91.7 ), rMuch ) * smoothstep( rNear, rNear + 0.6, d ) * mix( 0.22, 1.0, smoothstep( 1.0, 6.0, d ) ) * ( 1.0 - smoothstep( 0.36, 0.5, length( p.xz ) / B.x ) ) * clamp( thin * 4.2, 0.16, 1.0 );
  gl_Position = vA < 0.003 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( P, 1.0 );
}`, fragmentShader: `
uniform vec3 rLight; varying float vA; varying vec2 vQ;
void main() { float a = vA * ( 1.0 - vQ.x * vQ.x ) * smoothstep( 0.0, 0.15, vQ.y ) * smoothstep( 1.0, 0.7, vQ.y ) * 0.85; vec3 c = rLight; ${COL} }` }));
  const splash = new THREE.Mesh(quad(K), new THREE.ShaderMaterial({ ...base, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `
attribute vec4 iR; uniform sampler2D wlHeight; uniform vec4 wlMap; uniform float rT, rMuch, rNear, rPx; varying float vA; varying vec2 vQ; varying float vF;
void main() {
  float t = rT * 3.2 + iR.w * 7.0, n = floor( t ), f = t - n; vec2 B = vec2( 22.0 ), h = fract( iR.xy + n * vec2( 0.618, 0.3247 ) ), xz = mod( h * B - cameraPosition.xz, B ) - 0.5 * B + cameraPosition.xz; vec2 uv = vec2( ( xz.x - wlMap.x ) * wlMap.z, ( - xz.y - wlMap.y ) * wlMap.w );
  float y = textureLod( wlHeight, uv, 0.0 ).r, d = distance( vec3( xz.x, y, xz.y ), cameraPosition ), s = ( 0.016 + 0.026 * iR.z ) * ( 0.45 + 0.9 * f ); vec3 to = normalize( cameraPosition - vec3( xz.x, y, xz.y ) ), r = normalize( vec3( to.z, 0.0, - to.x ) );
  vec3 P = vec3( xz.x, y + 0.025, xz.y ) + r * position.x * s + vec3( 0.0, position.y * s * 1.5 * ( 1.0 - 0.5 * f ), 0.0 ); vQ = position.xy; vF = f; vA = step( fract( iR.z * 57.3 ), rMuch ) * ( 1.0 - f ) * smoothstep( rNear, rNear + 0.5, d ) * ( 1.0 - smoothstep( 7.0, 11.0, d ) );
  gl_Position = vA < 0.01 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( P, 1.0 );
}`, fragmentShader: `
uniform vec3 rLight; varying float vA; varying vec2 vQ; varying float vF;
void main() { float x = abs( vQ.x ), rim = exp( - 26.0 * pow( x - 0.25 - 0.6 * vQ.y, 2.0 ) ) * ( 1.0 - vQ.y ), dot_ = exp( - 30.0 * ( vQ.x * vQ.x + pow( vQ.y - 0.75 * vF, 2.0 ) ) ); float a = vA * clamp( rim * 0.8 + dot_ * 0.6, 0.0, 1.0 ) * 0.40; vec3 c = rLight * 1.1; ${COL} }` }));
  drops.name = 'fx-rain'; splash.name = 'fx-rain-splash'; for (const m of [drops, splash]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 960; scene.add(m); }
  const was = new THREE.Vector3(NaN), go = new THREE.Vector3(), fall = new THREE.Vector3();
  return { drops, splash,
    // much: how hard it rains; wind: m/s to the east and south; light: how bright a drop looks; inside: the eye sits in the car
    step(dt, { camera, much, wind, light, inside = false, height = 1080 }) {
      const on = much > 0.01; drops.visible = on; splash.visible = on && much > 0.06; if (was.x !== was.x || !on) was.copy(camera.position); if (!on) return;
      fall.set(wind[0], -(7.2 + 1.8 * much), wind[1]); U.rGone.value.addScaledVector(fall, dt); for (const k of ['x', 'y', 'z']) U.rGone.value[k] %= 26 * 15 * 50; U.rT.value += dt; U.rFall.value.copy(fall);
      if (dt > 0) { go.copy(camera.position).sub(was).multiplyScalar(1 / dt); if (go.length() > 90) go.set(0, 0, 0); } was.copy(camera.position); U.rSmear.value.copy(fall).sub(go).multiplyScalar(1 / 45); U.rMuch.value = Math.min(1, 0.12 + 0.88 * much); U.rNear.value = inside ? 2.0 : 0.35; U.rLight.value.setRGB(...light);
      U.rPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height; } };
}
