// The ghost on the road, and the light that marks a short run's finish (Dec 23). Both are light and nothing else: no collisions, no shadow, no
// sound, and the physics never reads them. Whatever is not really in the world has this one look: pale blue, see-through, brighter at its edges.
//
// What it costs: the car is 5,600 triangles in one piece (cars/<name>_ghost.bin, tools/ghost/make_ghost.mjs) drawn twice, first only its distance,
// so its far side does not show through its near side, then its light. One small shader that reads no picture and no lamp. Nothing at all while no
// clock runs, while the switch is off, or once the ghost is further off than SEEN.far.
import * as THREE from 'three';
import { locate, groundAt, laneOf } from './track.js';
import { cgHeightAt } from './crash.js';
import { ghostAt } from './ghost.js';

export const SEEN = { near: 2.2, clear: 7, far: 450, fade: 80 };      // m from your own car: gone at `near` (it would fill the picture), whole from `clear` on; from the camera: thinner over the last `fade` before `far`
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how much of the ghost shows. toCar: metres to your car; toEye: to the camera
export const shows = (toCar, toEye, near = SEEN.near, clear = SEEN.clear) => smooth(near, clear, toCar) * smooth(1, 4, toEye) * (1 - smooth(SEEN.far - SEEN.fade, SEEN.far, toEye));

const END = '\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}';      // (Lite draws straight to the screen: the film look comes from here, direct.js)
// One shader for all of them, so the ghost, the finish and the missions' boxes add a single one to the game (a point that belongs to the finish has wheel 9)
const VERT = `
attribute float wheel; attribute vec2 up; uniform vec3 mids[ 4 ]; uniform vec2 turn; varying vec3 vN, vV; varying vec3 vUp;
void main() {
  vec3 p = position, n = normal; int w = int( wheel + 0.5 );
  if ( w > 0 && w < 9 ) {              // a wheel rolls about its own axle, and the front two are steered
    vec3 m = w == 1 ? mids[ 0 ] : w == 2 ? mids[ 1 ] : w == 3 ? mids[ 2 ] : mids[ 3 ]; float c = cos( turn.x ), s = sin( turn.x ); mat2 R = mat2( c, s, - s, c );
    p -= m; p.xy = R * p.xy; n.xy = R * n.xy;
    if ( w < 3 ) { c = cos( turn.y ); s = sin( turn.y ); R = mat2( c, - s, s, c ); p.xz = R * p.xz; n.xz = R * n.xz; }
    p += m;
  }
  vec4 v = modelViewMatrix * vec4( p, 1.0 ); vV = - v.xyz; vN = normalMatrix * n; vUp = w == 9 ? vec3( up, 1.0 ) : vec3( n.y, 0.0, 0.0 ); gl_Position = projectionMatrix * v;
}`;
const FRAG = `
uniform float show, gain; uniform vec4 tint; varying vec3 vN, vV; varying vec3 vUp;      // vUp, the car: how far a face looks up; the finish: x 0 on the road, 1 at the curtain's top, below 0 the band on the road, y -1 to 1 across; z 1: the finish
void main() {
  float rim = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), a = 0.36 + 0.58 * pow( rim, 1.6 ) + 0.08 * max( vUp.x, 0.0 ); vec3 c = vec3( 0.15, 0.53, 1.0 ) * ( 0.8 + 0.9 * rim );
  if ( vUp.z > 0.5 ) { a = ( vUp.x < 0.0 ? 0.9 : 0.72 * ( 1.0 - vUp.x ) * ( 1.0 - 0.5 * vUp.x ) ) * ( 1.0 - smoothstep( 0.8, 1.0, abs( vUp.y ) ) ); c = mix( vUp.x < 0.0 ? vec3( 0.75, 0.92, 1.2 ) : vec3( 0.12, 0.50, 1.1 ), tint.rgb * ( vUp.x < 0.0 ? 1.4 : 1.0 ), tint.a ); a = min( 1.0, a * ( 1.0 + 0.3 * tint.a ) ); }      // tint: another colour for it (the missions' boxes, missionboxes.js)
  gl_FragColor = vec4( c * gain, a * show );` + END;
export const uniforms = () => ({ show: { value: 1 }, gain: { value: 1 }, tint: { value: new THREE.Vector4() }, turn: { value: new THREE.Vector2() }, mids: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
export const light = (U, o) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide, ...o });

// the file of make_ghost.mjs -> a geometry in metres and the wheels' middles
export function readGhost(buf) {
  const D = new DataView(buf); if (buf.byteLength < 60 || D.getUint32(0, false) !== 0x50474748) throw new Error('not a ghost file');
  const nv = D.getUint32(4, true), ni = 3 * D.getUint32(8, true), P = new Float32Array(3 * nv), N = new Int8Array(4 * nv), W = new Uint8Array(4 * nv), I = new Uint16Array(ni); if (buf.byteLength !== 60 + 12 * nv + 2 * ni) throw new Error('a ghost file that is cut short');
  for (let i = 0, o = 60; i < nv; i++, o += 12) { for (let k = 0; k < 3; k++) { P[3 * i + k] = D.getInt16(o + 2 * k, true) / 1e4; N[4 * i + k] = D.getInt8(o + 8 + k); } W[4 * i] = D.getInt16(o + 6, true); }
  for (let i = 0, o = 60 + 12 * nv; i < ni; i++, o += 2) I[i] = D.getUint16(o, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('wheel', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  return { geometry: g, mids: [0, 1, 2, 3].map((i) => new THREE.Vector3(D.getFloat32(12 + 12 * i, true), D.getFloat32(16 + 12 * i, true), D.getFloat32(20 + 12 * i, true))) };
}

// url: the car's ghost file, or null (a car without one has no ghost to see, only the gap in seconds). Stands in the scene as 'fx-ghost', so the corner shading and the paint's mirror leave it out, as they do every effect
export function createGhostCar({ scene, track, spec, base, url, wheelRadius = spec.wheelRadius }) {
  const root = new THREE.Group(); root.name = 'fx-ghost'; root.visible = false; scene.add(root);
  const U = uniforms(), solid = light(U, { colorWrite: false, depthWrite: true }), glow = light(U); let body = null;
  const ready = !url ? Promise.resolve(null) : fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }).then((b) => {
    const { geometry, mids } = readGhost(b); mids.forEach((m, i) => U.mids.value[i].copy(m));
    const a = new THREE.Mesh(geometry, solid); body = new THREE.Mesh(geometry, glow); a.renderOrder = 960; body.renderOrder = 961; root.add(a, body); return body;
  }).catch((e) => { console.warn('no ghost car', e); return null; });
  const at = { x: 0, y: 0, yaw: 0, roll: 0, steer: 0, speed: 0 }, up = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), M = new THREE.Matrix4(), tilt = new THREE.Quaternion(), roll = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), c0 = new THREE.Vector3(), c1 = new THREE.Vector3();
  const mid = spec.wheelbase * (1 - spec.frontWeight) - spec.wheelbase / 2; let hint = -1;      // (the model's middle is halfway between the axles, the noted place is the centre of gravity: main.js placeModel)
  const S = {
    dispose() { scene.remove(root); if (body) body.geometry.dispose(); solid.dispose(); glow.dispose(); },
    root, ready, at, on: true, seen: false, get mesh() { return body; },
    hide() { root.visible = false; S.seen = false; hint = -1; },
    // tape: the best lap (ghost.js) or null; t: seconds since GO; me: your car as it is drawn; eye: the camera's place
    update(tape, t, me, eye, exposure, dt) {
      if (!S.on || !body || !tape || !(tape.pose ? tape.pose(t, at) : ghostAt(tape, t, at))) return S.hide();      // (pose: one that goes by its own rule, story/companion.js; hintAt: which road it is on, so that it stands on a bridge and not on the ground under it)
      if (tape.hintAt) hint = tape.hintAt(); const loc = locate(track, at.x, at.y, hint), g = groundAt(track, loc); hint = loc.i;
      const x = at.x + Math.cos(at.yaw) * mid, y = at.y + Math.sin(at.yaw) * mid, show = shows(Math.hypot(at.x - me.x, at.y - me.y), Math.hypot(x - eye.x, -y - eye.z), tape.near, tape.clear); S.seen = true;
      U.turn.value.x -= at.speed / wheelRadius * dt; if (Math.abs(U.turn.value.x) > 1e3) U.turn.value.x %= 2 * Math.PI; U.turn.value.y = at.steer;
      root.visible = show > 0.01; if (!root.visible) return; U.show.value = show; U.gain.value = 1 / exposure;
      // on the road as the car stands on it (main.js placeModel): the ground's slope, the heading laid on it, then the roll about the centre of gravity
      const hx = g.slopeAlong * loc.tx - g.slopeSide * loc.ty, hy = g.slopeAlong * loc.ty + g.slopeSide * loc.tx, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
      up.set(-hx, 1, hy).normalize(); fwd.set(c, hx * c + hy * s, -s); fwd.addScaledVector(up, -fwd.dot(up)).normalize(); side.crossVectors(fwd, up); tilt.setFromRotationMatrix(M.makeBasis(fwd, up, side));
      root.position.set(x, g.height - base, -y); root.quaternion.copy(tilt);
      if (Math.abs(at.roll) > 1e-3) { const h = spec.cgHeight; root.quaternion.multiply(roll.setFromAxisAngle(X, at.roll)); c0.set(-mid, h, 0); c1.copy(c0).applyQuaternion(roll); root.position.add(c0.sub(c1).applyQuaternion(tilt)).addScaledVector(up, cgHeightAt(spec, at.roll) - h); }
    },
  };
  return S;
}

// The finish of a short run: a band of light across the road and a low curtain that thins out upwards. The whole lap has its line painted on the road already.
export const FINISH = { high: 2.2, band: 0.5, lift: 0.05, from: 500, near: 14 };      // m: the curtain's height, half the band along the road, over the road; seen from this far, and gone when you are this near
export const TURNS = { at: [-44, -34, -24, -14, 12, 22], half: 1.5, wing: 1.3, wide: 0.75 };      // the arrows: m before and after a turn; half their width, how far their wings lie back, how broad a wing is (m)
export function createFinish({ scene, track, base, runs }) {
  const root = new THREE.Group(); root.name = 'fx-finish'; scene.add(root); const U = uniforms(), mat = light(U, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), L = track.length, at = {};
  // a spot beside a point of a track's way (routes.js): along it, d metres to its left
  const onWay = (q, along, d) => { const x = q.x + Math.cos(q.yaw) * along - Math.sin(q.yaw) * d, y = q.y + Math.sin(q.yaw) * along + Math.cos(q.yaw) * d; return [x, groundAt(track, locate(track, x, y, (q.R === track ? 0 : q.R.base) + q.i)).height - base + FINISH.lift, -y]; };
  // the arrows of light on the road where a track turns off onto another one: only those of the track whose clock runs
  const T = uniforms(), tmat = light(T, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), arrows = {};
  for (const r of runs) if (r.route) { const W = r.route, P = [], V = [], I = [], A = TURNS; for (const t of W.turns) if (t.side) for (const o of A.at) { const k = W.points.findIndex((q) => q.s >= t.s + o), q = W.points[k]; if (!q) continue; const mid = q.R === track || Math.abs(o) < 8 ? 0 : laneOf(q.R), b = P.length / 3;
      for (const [u, v] of [[-A.wing, A.half], [0, 0], [-A.wing, -A.half], [-A.wing + A.wide, A.half], [A.wide, 0], [-A.wing + A.wide, -A.half]]) { P.push(...onWay(q, u, mid + v)); V.push(-1, 0); } I.push(b, b + 1, b + 4, b, b + 4, b + 3, b + 1, b + 2, b + 5, b + 1, b + 5, b + 4); }
    if (!I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('wheel', new THREE.BufferAttribute(new Uint8Array(P.length / 3).fill(9), 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(P.length).fill(1), 3)); g.setIndex([...I, ...I.slice().reverse()]);
    const m = new THREE.Mesh(g, tmat); m.visible = false; m.renderOrder = 958; m.updateMatrix(); m.matrixAutoUpdate = false; root.add(m); arrows[r.id] = m; }
  for (const r of runs) if (r.route || r.len < L - 1e-6) {
    const E = r.route && r.route.points.at(-1), s = (r.from + r.len) % L, n = track.points.length, i = track.points.reduce((b, p, k) => (Math.abs(p.s - s) < Math.abs(track.points[b].s - s) ? k : b), 0), P = [], V = [], I = [], half = E ? (E.R === track ? track.points[E.i].width / 2 : E.R.K.half) + 0.6 : track.points[i].width / 2 + 0.6, cuts = 10;
    const spot = (along, d) => { if (E) return onWay(E, along, d); const p = track.points[(i + n) % n], x = p.x + Math.cos(p.heading) * along - Math.sin(p.heading) * d, y = p.y + Math.sin(p.heading) * along + Math.cos(p.heading) * d; return [x, groundAt(track, locate(track, x, y, i)).height - base + FINISH.lift, -y]; };
    for (let k = 0; k <= cuts; k++) { const e = 2 * k / cuts - 1, d = e * half, a = spot(-FINISH.band, d), b = spot(FINISH.band, d), c = spot(0, d), o = P.length / 3; P.push(...a, ...b, ...c, c[0], c[1] + FINISH.high, c[2]); V.push(-1, e, -1, e, 0, e, 1, e); if (k) I.push(o - 4, o, o - 3, o, o + 1, o - 3, o - 2, o + 2, o - 1, o + 2, o + 3, o - 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('wheel', new THREE.BufferAttribute(new Uint8Array(P.length / 3).fill(9), 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(P.length).fill(1), 3)); g.setIndex([...I, ...I.slice().reverse()]);      // (both faces, or the same shader would be built twice)
    const m = new THREE.Mesh(g, mat); m.visible = false; m.renderOrder = 959; m.updateMatrix(); m.matrixAutoUpdate = false; root.add(m); at[r.id] = m;
  }
  // id: the run whose clock runs, or null; left: metres to its finish
  return { root, at, arrows, update(id, left, exposure) { for (const k in arrows) arrows[k].visible = k === id; if (id && arrows[id]) { T.gain.value = 1 / exposure; T.show.value = 0.85; } for (const k in at) at[k].visible = k === id && left != null && left < FINISH.from && left > 0; if (id && at[id] && at[id].visible) { U.gain.value = 1 / exposure; U.show.value = smooth(0, FINISH.near, left) * (1 - smooth(FINISH.from - 100, FINISH.from, left)); } } };
}
