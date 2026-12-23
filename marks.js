// Tyre marks on the ground (game-map/vfx/PLAN.md items 2, 3, 7): flat strips laid from each tyre's contact point,
// the way MotoGP did skid marks (Shawn Hargreaves): one fixed buffer of pieces made at the start, the oldest piece
// reused when it is full, so nothing is made while driving and it is one draw. Each piece joins the tyre's last piece,
// so a slide is one smooth strip. Lifted 2 cm and drawn with a depth offset so it never flickers on the road.
// The strip DARKENS what is under it (multiplies the lit road), so marks take the road's light and shade (a Forza
// complaint is marks that ignore the lighting). Kinds: 0 rubber (black, lasts minutes), 1 gravel rut (turned-up
// gravel, darker and lasting), 2 wet print (dark, dries in about a minute and a half), 3 tyre tracks through a dusty
// patch on the paving (faint, the tyres press and clear the dust).
import * as THREE from 'three';
import { DIRECT } from './scenery.js';

export const MARKS = { max: 6000, lift: 0.02, life: [900, 1200, 95, 420], fadeIn: 0.15,
  col: [[0.16, 0.16, 0.17], [0.62, 0.58, 0.53], [0.5, 0.5, 0.52], [0.8, 0.78, 0.75]], strength: [0.85, 0.75, 0.7, 0.6] };

// the buffer, no Three.js: 6 corners per piece (two triangles), each corner [x, y, z] in drawing coords + [birth, strength, kind, edge]
export function createMarkCore(max = MARKS.max) {
  return { max, pos: new Float32Array(max * 18), info: new Float32Array(max * 24), next: 0, used: 0, last: [null, null, null, null], dirtyFrom: Infinity, dirtyTo: -1 };
}
// piece: { x, y, z (physics, absolute), hx, hy (the tyre's heading), width, strength, kind, join }; toDraw(x, y, z) -> [X, Y, Z]
export function addMark(core, wheel, piece, time, toDraw) {
  const half = piece.width / 2, sx = -piece.hy * half, sy = piece.hx * half;   // to the tyre's left
  const L = toDraw(piece.x + sx, piece.y + sy, piece.z), R = toDraw(piece.x - sx, piece.y - sy, piece.z);
  const prev = core.last[wheel];
  core.last[wheel] = { L, R, kind: piece.kind, s: piece.strength };
  if (!piece.join || !prev || prev.kind !== piece.kind) return -1;      // the first point of a new strip
  const k = core.next;
  const c = [prev.L, prev.R, L, prev.R, R, L];
  const s0 = prev.s, s1 = piece.strength, sv = [s0, s0, s1, s0, s1, s1], edge = [0, 1, 0, 1, 1, 0];
  for (let v = 0; v < 6; v++) {
    core.pos.set(c[v], k * 18 + v * 3);
    core.info.set([time, sv[v] * MARKS.strength[piece.kind], piece.kind, edge[v]], k * 24 + v * 4);
  }
  core.dirtyFrom = Math.min(core.dirtyFrom, k); core.dirtyTo = Math.max(core.dirtyTo, k);
  core.next = (k + 1) % core.max; core.used = Math.min(core.max, core.used + 1);
  return k;
}
export function breakMark(core, wheel) { core.last[wheel] = null; }

const VERT = /* glsl */`
attribute vec4 aInfo;   // birth, strength, kind, edge (0/1 across)
uniform float uTime;
varying float vA, vEdge; varying vec3 vCol;
void main() {
  float age = uTime - aInfo.x;
  int kind = int( aInfo.z + 0.5 );
  float life = kind == 0 ? ${MARKS.life[0].toFixed(1)} : kind == 1 ? ${MARKS.life[1].toFixed(1)} : kind == 2 ? ${MARKS.life[2].toFixed(1)} : ${MARKS.life[3].toFixed(1)};
  float fall = kind == 2 ? 1.0 - smoothstep( 0.0, life, age ) : 1.0 - smoothstep( life * 0.6, life, age );
  vA = aInfo.y * fall * smoothstep( 0.0, ${MARKS.fadeIn.toFixed(2)}, age );
  vCol = kind == 0 ? vec3( ${MARKS.col[0].join(', ')} ) : kind == 1 ? vec3( ${MARKS.col[1].join(', ')} ) : kind == 2 ? vec3( ${MARKS.col[2].join(', ')} ) : vec3( ${MARKS.col[3].join(', ')} );
  vEdge = aInfo.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;
const FRAG = /* glsl */`
varying float vA, vEdge; varying vec3 vCol;
void main() {
  float e = vEdge * 2.0 - 1.0;
  float a = vA * ( 1.0 - e * e * e * e );                  // soft edges across the strip
  gl_FragColor = vec4( mix( vec3( 1.0 ), vCol, clamp( a, 0.0, 1.0 ) ), 1.0 );${DIRECT ? '\n  gl_FragColor.rgb = pow( gl_FragColor.rgb, vec3( 0.4545 ) );      // (on the screen\'s own scale, not on light)' : ''}
}`;

export function createMarks({ scene, BASE }) {
  const core = createMarkCore();
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(core.pos, 3), info = new THREE.BufferAttribute(core.info, 4);
  pos.setUsage(THREE.DynamicDrawUsage); info.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos); geo.setAttribute('aInfo', info);
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: { value: 0 } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,       // result = road x mark
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fx-marks'; mesh.frustumCulled = false; mesh.renderOrder = -1;   // before other see-through things
  scene.add(mesh);
  const toDraw = (x, y, z) => [x, z - BASE + MARKS.lift, -y];
  let time = 0;
  function add(wheel, piece) { return addMark(core, wheel, piece, time, toDraw); }
  function update(dt) {
    time += dt; mat.uniforms.uTime.value = time;
    if (core.dirtyTo >= 0) {
      pos.clearUpdateRanges(); info.clearUpdateRanges();
      pos.addUpdateRange(core.dirtyFrom * 18, (core.dirtyTo - core.dirtyFrom + 1) * 18);
      info.addUpdateRange(core.dirtyFrom * 24, (core.dirtyTo - core.dirtyFrom + 1) * 24);
      pos.needsUpdate = true; info.needsUpdate = true;
      core.dirtyFrom = Infinity; core.dirtyTo = -1;
    }
    geo.setDrawRange(0, core.used * 6);
  }
  // the replay (replayshow.js) lays its own rubber on a clean road, and gives the drive's back: put(take()) is as it was, put(null) is clean
  const take = () => ({ pos: core.pos.slice(0, core.used * 18), info: core.info.slice(0, core.used * 24), next: core.next, used: core.used, last: core.last.slice(), time });
  function put(k) { core.next = k ? k.next : 0; core.used = k ? k.used : 0; core.last = k ? k.last.slice() : [null, null, null, null]; core.dirtyFrom = Infinity; core.dirtyTo = -1; if (!k) return; core.pos.set(k.pos); core.info.set(k.info); time = k.time; if (k.used) { core.dirtyFrom = 0; core.dirtyTo = k.used - 1; } }
  return { core, mesh, add, break: (w) => breakMark(core, w), update, take, put, time: () => time };
}
