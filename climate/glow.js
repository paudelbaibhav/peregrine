// Lamps as one sees them from afar (Dec 29): street lamps, head lamps, tail lamps. A lamp is far too small and far too bright to be drawn as a thing: what reaches the eye is a point with a
// halo, wider in fog and rain. One set of small cards turned to the camera, one draw call, added to the picture. The light that falls on the road is not made here (lamps.js; for the traffic
// a pool of light on the road before it, and on a wet road the long streak under each lamp).
import * as THREE from 'three';
import { HAZE_GLSL, CLIMATE } from '../sky.js';
import { hazeUniforms } from '../light.js';
import { DIRECT } from '../scenery.js';

const MOST = 900, POOLS = 60;
const OUT = `
  // (on the screen itself light can't be added twice over: here it comes in already as bright as it shows)
  ${DIRECT ? 'gl_FragColor = vec4( pow( 1.0 - exp( - c * 0.9 ), vec3( 0.4545 ) ), 1.0 );' : 'gl_FragColor = vec4( c, 1.0 );'}`;
export function createGlow({ scene }) {
  if (!CLIMATE) return null; const U = { ...hazeUniforms, gView: { value: new THREE.Vector2(1, 1) }, gMurk: { value: 0 }, gWet: { value: 0 } };
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), col = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); for (const a of [at, col, way]) a.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('iAt', at); quad.setAttribute('iCol', col); quad.setAttribute('iWay', way); quad.instanceCount = 0;      // iAt: place, how wide the lamp is (m); iCol: colour x strength, height over the road; iWay: where it shines, how narrow (0: all round)
  const base = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: DIRECT ? THREE.OneMinusDstColorFactor : THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false, fog: false, side: THREE.DoubleSide };
  const glow = new THREE.ShaderMaterial({ ...base, uniforms: U, vertexShader: `
attribute vec4 iAt, iCol, iWay; uniform vec2 gView; uniform float gMurk; varying vec2 vQ; varying vec3 vC; varying float vK;
${HAZE_GLSL()}
void main() {
  vec3 to = cameraPosition - iAt.xyz; float d = length( to ); to /= max( d, 1e-3 ); float face = iWay.w > 0.0 ? pow( max( dot( to, iWay.xyz ), 0.0 ), iWay.w ) : 1.0;
  float px = 2.0 * d / ( projectionMatrix[ 1 ][ 1 ] * gView.y ), core = max( iAt.w * 0.5, px * 0.9 ), wide = max( core * ( 5.0 + 9.0 * gMurk ), 0.9 * iAt.w + 0.35 ) * ( 0.7 + 0.5 * sqrt( face ) );
  vK = wide / core; vQ = position.xy * vK; vec3 T = hazeThrough( - to, d );
  vC = iCol.rgb * face * T * min( 1.0, pow( iAt.w * 0.5 / core, 1.1 ) * 1.6 ); vec4 v = viewMatrix * vec4( iAt.xyz + to * 0.25, 1.0 ); v.xy += position.xy * wide;
  gl_Position = max( vC.r, max( vC.g, vC.b ) ) < 0.002 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * v;
}`, fragmentShader: `
uniform float gMurk; varying vec2 vQ; varying vec3 vC; varying float vK;
void main() { float r = length( vQ ), e = max( 0.0, 1.0 - r / vK ); e *= e; if ( e <= 0.0 ) discard; vec3 c = vC * ( 1.0 * exp( - r * r * 0.9 ) + ( 0.030 + 0.05 * gMurk ) / ( 0.35 + r * r ) * e + 0.010 * gMurk * exp( - r * 0.35 ) * e ); ${OUT} }` });
  const G = new THREE.Mesh(quad, glow); G.name = 'fx-glow'; G.frustumCulled = false; G.renderOrder = 950; G.visible = false; scene.add(G);
  // the streak under a lamp on a wet road: a card that lies on the road from the lamp's foot to the eye
  const streak = new THREE.ShaderMaterial({ ...base, uniforms: U, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: `
attribute vec4 iAt, iCol, iWay; uniform float gWet; varying vec2 vQ; varying vec3 vC;
${HAZE_GLSL()}
void main() {
  vec3 foot = iAt.xyz - vec3( 0.0, iCol.w, 0.0 ), eye = cameraPosition; vec2 g = eye.xz - foot.xz; float D = length( g ), hc = max( eye.y - foot.y, 0.2 ), hl = max( iCol.w, 0.1 ), m = hl / ( hl + hc ); g /= max( D, 1e-3 ); vec3 to = normalize( eye - iAt.xyz ); float face = iWay.w > 0.0 ? pow( max( dot( to, iWay.xyz ), 0.0 ), iWay.w * 0.7 ) : 1.0;
  float a = m * 0.45, b = min( 1.0, m + ( 1.0 - m ) * 0.55 ), t = mix( a, b, position.y * 0.5 + 0.5 ), w = ( 0.05 + iAt.w * 0.45 ) * ( 0.8 + 0.6 * t ); vQ = vec2( position.x, ( t - m ) / max( t > m ? b - m : m - a, 1e-3 ) );
  vec3 P = foot + vec3( g.x * D * t, 0.03, g.y * D * t ) + vec3( - g.y, 0.0, g.x ) * position.x * w * 1.6; float graze = 1.0 - clamp( hc / max( D * ( 1.0 - m ), 0.1 ), 0.0, 1.0 );
  vC = iCol.rgb * face * gWet * hazeThrough( - to, D ) * ( 0.02 + 0.30 * pow( graze, 5.0 ) ) * min( 1.0, 30.0 / D + 0.1 ) * 0.16 * ( iCol.w > 5.0 ? smoothstep( 25.0, 75.0, D ) : 1.0 );      // (the streak of a street lamp near by is the surface's own: lamps.js)
  gl_Position = D > 160.0 || max( vC.r, vC.b ) < 0.001 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( P, 1.0 );
}`, fragmentShader: `
varying vec2 vQ; varying vec3 vC;
void main() { float e = exp( - vQ.x * vQ.x * 3.5 ) * ( 1.0 - smoothstep( 0.8, 1.0, abs( vQ.x ) ) ) * pow( max( 0.0, 1.0 - vQ.y * vQ.y ), 1.6 ); vec3 c = vC * e; ${OUT} }` });
  const K = new THREE.Mesh(quad, streak); K.name = 'fx-glow-wet'; K.frustumCulled = false; K.renderOrder = 940; K.visible = false; scene.add(K);
  // the pool of light that a pair of head lamps throws on the road
  const pg = new THREE.PlaneGeometry(1, 1, 6, 1).rotateX(-Math.PI / 2), pool = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({ ...base, uniforms: U, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `
attribute vec3 iLamp; varying vec2 vQ; varying vec3 vC;
${HAZE_GLSL()}
void main() { vQ = position.xz * 2.0; vec4 w = instanceMatrix * vec4( position, 1.0 ); vec3 r = w.xyz - cameraPosition; float d = length( r );      // (a flat card on a road that is not flat: drawn a twentieth nearer to the eye than it is, so the crown of the road does not cut it off)
  vC = iLamp * hazeThrough( r / d, d ); gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + r * 0.95, 1.0 ); }`, fragmentShader: `
uniform float gWet; varying vec2 vQ; varying vec3 vC;
void main() { float x = ( vQ.x + 1.0 ) * 0.5, y = vQ.y / ( 0.30 + 0.70 * x ), a = exp( - 5.0 * ( y - 0.32 ) * ( y - 0.32 ) ) + exp( - 5.0 * ( y + 0.32 ) * ( y + 0.32 ) ), f = smoothstep( 0.0, 0.14, x ) * pow( max( 0.0, 1.0 - x ), 1.7 ) * ( 1.0 - smoothstep( 0.75, 1.0, abs( y ) ) ); vec3 c = vC * a * f * ( 1.0 - 0.6 * gWet ); ${OUT} }` }), POOLS);
  const lampOf = new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 3), 3); lampOf.setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iLamp', lampOf); pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pool.name = 'fx-glow-pools'; pool.frustumCulled = false; pool.renderOrder = 930; pool.count = 0; pool.visible = false; scene.add(pool);
  // the shade under the player's car, where the sky can't look in: under a grey sky, in fog and in the shade its own patch (carlook.js) is too little to hold it to the road. (What else stands there: under.js)
  const sg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), under = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ ...base, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: U, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `
attribute vec4 iBox; varying vec2 vQ; varying vec4 vB;
${HAZE_GLSL()}
void main() { vec2 out_ = iBox.xy + 1.1 * iBox.z; vQ = position.xz * out_; vec4 w = instanceMatrix * vec4( position.x * out_.x, 0.0, position.z * out_.y, 1.0 ); vec3 r = w.xyz - cameraPosition; float d = length( r ); vB = vec4( iBox.xyz, iBox.w * hazeThrough( r / d, d ).g ); gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + r * 0.985, 1.0 ); }`, fragmentShader: `
varying vec2 vQ; varying vec4 vB;
void main() { vec2 q = abs( vQ ) - vB.xy + 0.12; float far_ = length( max( q, 0.0 ) ) / vB.z, in_ = min( max( q.x, q.y ), 0.0 ) / vB.z, s = far_ > 0.0 ? 0.62 * pow( max( 0.0, 1.0 - far_ / 1.1 ), 2.2 ) : 0.62 + 0.38 * ( 1.0 - exp( in_ * 5.0 ) ); s = 1.0 - s * vB.w; gl_FragColor = vec4( vec3( ${DIRECT ? 'pow( s, 0.4545 )' : 's'} ), 1.0 ); }` }), POOLS);
  const boxOf = new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 4), 4); boxOf.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('iBox', boxOf); under.instanceMatrix.setUsage(THREE.DynamicDrawUsage); under.name = 'fx-under'; under.frustumCulled = false; under.renderOrder = -2; under.count = 0; under.visible = false; scene.add(under);
  let n = 0, p = 0, z_ = 0; const M = new THREE.Matrix4(), V = new THREE.Vector3(), E = new THREE.Euler(), sent = (a, k) => { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; };
  return { mesh: G, begin() { n = p = z_ = 0; },
    // a lamp at x, y (up), z: colour, strength, how wide (m), height over the road, where it shines and how narrowly
    lamp(x, y, z, c, k, wide, high = 0, dx = 0, dy = 0, dz = 0, narrow = 0) { if (n >= MOST || k <= 0) return; at.setXYZW(n, x, y, z, wide); col.setXYZW(n, c[0] * k, c[1] * k, c[2] * k, high); way.setXYZW(n, dx, dy, dz, narrow); n++; },
    pool(x, y, z, yaw, pitch, long, wide, c, k) { if (p >= POOLS || k <= 0) return; const a = Math.cos(yaw), b = Math.sin(yaw); M.makeRotationY(yaw); M.scale(V.set(long, 1, wide)); M.setPosition(x + a * long / 2, y + 0.04 + pitch * long / 2, z - b * long / 2); pool.setMatrixAt(p, M); lampOf.setXYZ(p, c[0] * k, c[1] * k, c[2] * k); p++; },
    // long, wide: half the vehicle (m); high: how high over the road its floor and sides let the light in; k: how dark, 0 to 1
    shade(x, y, z, yaw, pitch, long, wide, high, k) { if (z_ >= POOLS) return; M.makeRotationFromEuler(E.set(0, yaw, pitch, 'YZX')); M.setPosition(x, y + 0.02, z); under.setMatrixAt(z_, M); boxOf.setXYZW(z_, long, wide, high, k); z_++; },
    end(renderer, murk, wet) { renderer.getDrawingBufferSize(U.gView.value); U.gMurk.value = murk; U.gWet.value = wet; quad.instanceCount = n; G.visible = n > 0; K.visible = n > 0 && wet > 0.05; if (n) { sent(at, n); sent(col, n); sent(way, n); } pool.count = p; pool.visible = p > 0; if (p) { sent(pool.instanceMatrix, p); sent(lampOf, p); } under.count = z_; under.visible = z_ > 0; if (z_) { sent(under.instanceMatrix, z_); sent(boxOf, z_); } }, count: () => [n, p, z_] };
}
