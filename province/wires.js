// The wires between the poles (Dec 29): each a band that always faces the eye and is never drawn thinner than a point of the screen; what it is thinner than that, it is fainter by.
import * as THREE from 'three';
const SEG = 7;
// w: [x0, y0, z0, x1, y1, z1, how far it hangs, half its width] each
export function wireShape(w) {
  const n = w.length / 8, V = (SEG + 1) * 2, pos = new Float32Array(n * V * 3), dir = new Float32Array(n * V * 4), idx = new (n * V > 65535 ? Uint32Array : Uint16Array)(n * SEG * 6); let v = 0, t = 0;
  for (let k = 0; k < n; k++) { const o = 8 * k, dx = w[o + 3] - w[o], dy = w[o + 4] - w[o + 1], dz = w[o + 5] - w[o + 2], b = v; for (let s = 0; s <= SEG; s++) { const f = s / SEG, y = w[o + 1] + dy * f - 4 * w[o + 6] * f * (1 - f), tx = dx, ty = dy - 4 * w[o + 6] * (1 - 2 * f), tz = dz, l = Math.hypot(tx, ty, tz) || 1; for (const e of [-1, 1]) { pos[3 * v] = w[o] + dx * f; pos[3 * v + 1] = y; pos[3 * v + 2] = w[o + 2] + dz * f; dir[4 * v] = tx / l; dir[4 * v + 1] = ty / l; dir[4 * v + 2] = tz / l; dir[4 * v + 3] = e * w[o + 7]; v++; } }
    for (let s = 0; s < SEG; s++) { const a = b + 2 * s; idx[t++] = a; idx[t++] = a + 1; idx[t++] = a + 3; idx[t++] = a; idx[t++] = a + 3; idx[t++] = a + 2; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
export function wirePaint() {
  const m = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, side: THREE.DoubleSide, depthWrite: false }); m.forceSinglePass = true; m.name = 'province-wires'; const size = { value: new THREE.Vector2(1, 1) };
  m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); sh.uniforms.pwSize = size;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aDir; varying float vPwA; uniform vec2 pwSize;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 at = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, eye = cameraPosition - at; float d = length( eye ), px = 2.0 * d / ( projectionMatrix[ 1 ][ 1 ] * pwSize.y ), w = abs( aDir.w ), k = max( w, 0.62 * px ); vec3 s = normalize( cross( aDir.xyz, eye ) + 1e-6 ); at += s * sign( aDir.w ) * k; vPwA = min( 1.0, w / k * 1.25 ) * ( 1.0 - smoothstep( 260.0, 420.0, d ) ); mvPosition = viewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPwA;').replace('#include <map_fragment>', 'diffuseColor.a *= vPwA; if ( diffuseColor.a < 0.02 ) discard;'); };
  m.customProgramCacheKey = () => 'pv-wires-1'; m.onBeforeRender = (r) => { r.getDrawingBufferSize(size.value); }; m.userData.size = size; return m;
}
