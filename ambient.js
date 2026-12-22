// Ambient life (Dec 21, his ask: "birds, an aeroplane, dust and wind glare, random and natural, not a fixed loop").
// Looks only: the physics never reads any of it. Every event comes at random times and places (exponential waits,
// so no rhythm you can learn), and each reads the shared wind (wind.js), so it all moves together.
//  1. A small plane (a twin-engine high-wing STOL, the kind that flies the Nepal hills) crosses the sky now and then:
//     on average every 55 s, on a straight line at 52-66 m/s. (Dec 22: it used to pass anywhere overhead, where the chase
//     camera, which sees only some 12 degrees up, never looked. Now it crosses ahead, 110-230 m over the land there.)
//  1b. Airliners (Dec 22): three far white specks with long white trails that spread, break up and fade, on straight lines
//     through the part of the sky you can see. All a dummy: one ribbon each, hung in the sky some 25-50 km off and carried
//     along with the camera, behind the clouds (it reads the clouds' own map) and behind every hill.
//  2. Dust devils: on dry open ground in view, 40-220 m off, one every 25-70 s: a spinning column of dust 8-20 m high
//     that drifts with the wind and wanders, lasts 6-14 s and dies out. Made of the game's dust particles, each
//     released on the column's turning rim with its swirl and climb. (Sources: Ghost of Tsushima's wind as the one
//     thing that moves everything; Far Cry 6 and Horizon's weather as varied events, not loops.)
//  3. Butterflies over the open grass and the jungle's edge in sun: a few dozen within 6-45 m of the camera, each on
//     its own wandering flight, wings beating, settling now and then, scattering from the car.
//  4. Sun glare: looking toward the sun with nothing in the way, a soft flare of rings and a streak along the line
//     from the sun through the middle of the view, fading as the land or the edge of the view cuts the sun off.
import * as THREE from 'three';
import { windAt } from './wind.js';
import { CLOUDS_READ, cloudUniforms } from './clouds.js';

export const AMBIENT = {
  plane: { every: 55, first: [8, 25], ahead: [650, 1000], side: [700, 1000], height: [110, 230], speed: [52, 66] },
  jet: { count: 3, high: [6000, 9000], near: [26000, 52000], speed: 430, trail: 75000, reach: 105000, wait: [5, 45], shrink: 0.5 },   // m, m/s (nearly twice the real pace, so the eye sees it go)
  devil: { every: [25, 70], dist: [40, 220], life: [6, 14], height: [8, 20], radius: [1.2, 3.2], rate: 55, wander: 1.5 },
  fly: { count: 36, near: 6, far: 45, speed: [1.2, 2.6], scare: 7 },
  glare: { rings: [[0.0, 0.32, 0.55], [0.35, 0.06, 0.25], [0.55, 0.1, 0.18], [0.8, 0.045, 0.3], [1.25, 0.14, 0.12], [1.6, 0.07, 0.2]] },
};

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (R, [a, b]) => a + (b - a) * R();
const expWait = (R, mean) => -Math.log(1 - R() * 0.999) * mean;

// ---------------------------------------------------------------- the plane's model (boxes; ~15 m long, 19 m span)
function planeMesh() {
  const g = new THREE.Group(), pos = [], nrm = [], col = [], WHITE = [0.81, 0.79, 0.74], BLUE = [0.018, 0.08, 0.26], DARK = [0.016, 0.016, 0.016];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });      // (double, and shadowed: the start line's shader then does for it too)
  const put = (P, N, C, w, h, d, c, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = b.attributes.position, n = b.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c); } };
  const mesh = (P, N, C) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.Mesh(q, mat); m.castShadow = false; m.receiveShadow = true; g.add(m); return m; };
  const box = (...a) => put(pos, nrm, col, ...a);
  box(15, 1.8, 1.7, WHITE, 0, 0, 0);                 // fuselage along x
  box(14.5, 0.25, 1.72, BLUE, 0, -0.2, 0);           // cheat line
  box(2.4, 1.2, 1.5, WHITE, 7.6, -0.2, 0);           // nose
  box(1.9, 0.22, 19, WHITE, 0.8, 1.0, 0);            // high wing
  box(2.6, 0.9, 0.9, DARK, 2.0, 0.6, 3.4); box(2.6, 0.9, 0.9, DARK, 2.0, 0.6, -3.4);   // engines
  box(1.4, 3.0, 0.2, BLUE, -7.0, 1.6, 0);            // fin
  box(1.4, 0.15, 6.2, WHITE, -7.0, 0.4, 0);          // tailplane
  mesh(pos, nrm, col);                               // (one piece, Dec 22: it was nine)
  g.userData.props = [3.4, -3.4].map((z) => { const P = [], N = [], C = []; put(P, N, C, 0.12, 2.6, 0.12, DARK, 0, 0, 0); const m = mesh(P, N, C); m.position.set(3.4, 0.6, z); return m; });
  return g;
}

// ---------------------------------------------------------------- the airliners and their trails: one ribbon each
const SEG = 72;
function jetMesh(sunColor) {
  const J = AMBIENT.jet, p = [], idx = [];
  for (let k = 0; k < J.count; k++) {
    const v0 = p.length / 3;
    for (let i = 0; i <= SEG; i++) for (const s of [-1, 1]) p.push(Math.pow(i / SEG, 1.6), s, k);       // how far back (0 the plane, 1 the trail's end), side, which one
    for (let i = 0; i < SEG; i++) { const a = v0 + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const v1 = p.length / 3; p.push(-1, -1, k, -1, 1, k, -2, -1, k, -2, 1, k); idx.push(v1, v1 + 1, v1 + 2, v1 + 1, v1 + 3, v1 + 2);      // the plane itself: a speck
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const uniforms = { jAt: { value: Array.from({ length: J.count }, () => new THREE.Vector4()) }, jDir: { value: Array.from({ length: J.count }, () => new THREE.Vector4(1, 0, 0, 0)) }, jSun: { value: sunColor }, ...cloudUniforms };
  const m = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexShader: /* glsl */`
uniform vec4 jAt[ ${J.count} ], jDir[ ${J.count} ];      // the plane from the camera (m), how much is shown; its way (level), the trail's length (m)
varying vec2 vAt; varying vec3 vWay; varying float vShow, vKm;
void main() {
  int k = int( position.z + 0.5 ); vec4 A = jAt[ k ], D = jDir[ k ]; float u = position.x, s = position.y;
  vec3 p = A.xyz - D.xyz * max( u, 0.0 ) * D.w; p.y -= dot( p.xz, p.xz ) / 12722600.0;                 // over a round Earth
  float far_ = length( p ), px = far_ * 0.0009, w = u < 0.0 ? max( 26.0, px ) : max( px * 0.7, 26.0 ) + 330.0 * pow( u, 0.8 );
  vec3 way = p / far_, up = normalize( cross( D.xyz, way ) );
  if ( u < 0.0 ) p += D.xyz * ( u < - 1.5 ? - 1.0 : 1.0 ) * max( 38.0, px * 1.3 );
  p += up * s * w; vAt = vec2( u, s ); vWay = way; vShow = A.w; vKm = u * D.w * 0.001 + float( k ) * 37.0;
  gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + p * ${J.shrink.toFixed(2)}, 1.0 );      // hung nearer than it is, inside the camera's reach: the same size to the eye
}`, fragmentShader: /* glsl */`
varying vec2 vAt; varying vec3 vWay; varying float vShow, vKm; uniform vec3 jSun;
${CLOUDS_READ}
float jh( float x ) { return fract( sin( x * 127.1 ) * 43758.5453 ); }
float jn( float x ) { float i = floor( x ), f = x - i; return mix( jh( i ), jh( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
void main() {
  float u = vAt.x, s = vAt.y, a;
  if ( u < 0.0 ) a = 0.95 * ( 1.0 - s * s );                                                          // the plane: a glint
  else {
    float old = smoothstep( 0.0, 0.7, u ), puff = jn( vKm * 1.9 ) * 0.6 + jn( vKm * 5.3 + 9.0 ) * 0.4;   // fresh: two clean lines; old: one soft, broken, drifting band
    float two = exp( - pow( ( abs( s ) - 0.45 ) / 0.3, 2.0 ) ), one = exp( - pow( ( s + ( puff - 0.5 ) * 0.5 * old ) / 0.5, 2.0 ) );
    a = mix( two, one, smoothstep( 0.0, 0.12, u ) ) * smoothstep( 0.0, 0.006, u ) * pow( 1.0 - u, 1.3 ) * mix( 0.85, 0.75 * smoothstep( 0.12, 0.75, puff ), old );
    a *= 1.0 - smoothstep( 0.75, 1.0, abs( s ) );
  }
  a *= vShow * smoothstep( 0.012, 0.09, vWay.y ) * ( 1.0 - cloudsIn( normalize( vWay ) ).a );         // lost in the haze low down, and behind the clouds
  if ( a < 0.003 ) discard;
  gl_FragColor = vec4( jSun, a );
}` });
  m.onBeforeCompile = () => {};
  const mesh = new THREE.Mesh(g, m); mesh.name = 'envfx-trails'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = -1;
  return mesh;
}

// ---------------------------------------------------------------- butterflies: two wing quads, flapped per instance
function flyGeometry() {
  const g = new THREE.BufferGeometry();
  // two wings hinged on the body line (x along the body); aSide: -1 / +1 for the wing, 0 at the hinge
  const p = [-0.03, 0, 0, 0.03, 0, 0, -0.035, 0, 0.055, 0.035, 0, 0.055, -0.03, 0, 0, 0.03, 0, 0, -0.035, 0, -0.055, 0.035, 0, -0.055];
  // (wing tips at z = +-0.055 m from the body; the shader turns each wing about x)
  const side = [0, 0, 1, 1, 0, 0, -1, -1];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]);
  return g;
}

// ---------------------------------------------------------------- the glare's sprites (drawn on a canvas)
function glareTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (kind === 0) { g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.12, 'rgba(255,236,200,0.6)'); g.addColorStop(1, 'rgba(255,220,180,0)'); }
  else { g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(200,230,255,0.06)'); g.addColorStop(0.86, 'rgba(255,240,210,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createAmbient({ scene, camera, track, heightAt, BASE, wind = null, puff = null, sunDir = () => [0, 1, 0], sun = null, seed = 21 }) {
  const R = rng(seed), A = AMBIENT, P = track.points;
  const ground = (x, y) => heightAt(x, y);
  const nearest = (x, y) => { let b = Infinity, bi = 0; for (let i = 0; i < P.length; i += 6) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < b) { b = d; bi = i; } } return { q: P[bi], d: Math.sqrt(b) }; };
  const W = (x, y, z) => (wind ? windAt(wind, x, y, z) : [1.5, 1.0, 0]);

  // 1. the plane
  const plane = planeMesh(); plane.visible = false; scene.add(plane);
  const pl = { t: pick(R, A.plane.first), on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, left: 0 };
  function launch(cam, fwd) {      // from one side of the view to the other, some way ahead, clear of the land on its way
    const C = A.plane, fa = Math.atan2(fwd[1], fwd[0]), s = R() < 0.5 ? 1 : -1, d = pick(R, C.ahead), o = pick(R, C.side), sp = pick(R, C.speed), ang = fa - s * (Math.PI / 2 + (R() - 0.4) * 0.8), dx = Math.cos(ang), dy = Math.sin(ang);
    pl.x = cam.x + Math.cos(fa) * d - Math.sin(fa) * s * o; pl.y = cam.y + Math.sin(fa) * d + Math.cos(fa) * s * o;
    let top = -Infinity; for (let k = 0; k <= 12; k++) top = Math.max(top, ground(pl.x + dx * o * k / 5, pl.y + dy * o * k / 5));
    pl.z = Math.max(top + 60, cam.z + pick(R, C.height)); pl.vx = dx * sp; pl.vy = dy * sp; pl.left = 2.6 * o / sp; pl.on = true;
    plane.visible = true; plane.rotation.set((R() - 0.5) * 0.1, ang, 0);
  }
  // 1b. the airliners
  const JR = rng(seed * 7 + 5), jets = jetMesh(new THREE.Color(1, 1, 1)); scene.add(jets);
  const jl = Array.from({ length: A.jet.count }, (_, k) => ({ k, on: false, wait: k ? pick(JR, A.jet.wait) * k * 0.6 : 0, first: true }));
  function stepJets(dt, fwd) {
    const J = A.jet, U = jets.material.uniforms; if (sun) U.jSun.value.copy(sun.color).lerp(new THREE.Color(1, 1, 1), 0.4).multiplyScalar(sun.intensity * 0.3); jets.visible = true;
    for (const j of jl) {
      const At = U.jAt.value[j.k], D = U.jDir.value[j.k];
      if (!j.on) {
        At.w = 0; j.wait -= dt; if (j.wait > 0) continue;
        // its nearest point somewhere in the half of the sky you look at, flying across it, more or less; it is already on its way
        const a = Math.atan2(fwd[1], fwd[0]) + (JR() - 0.5) * 2.0, s = JR() < 0.5 ? 1 : -1; j.way = a + s * (Math.PI / 2 + (JR() - 0.5) * 0.7); const n = pick(JR, J.near);
        j.x = Math.cos(a) * n; j.y = Math.sin(a) * n; j.z = pick(JR, J.high); j.at = j.first ? (JR() - 0.35) * 40000 : -50000 - 20000 * JR(); j.first = false; j.on = true; j.show = 0; j.len = J.trail * (0.55 + 0.45 * JR());
      }
      j.at += J.speed * dt; j.show = Math.min(1, j.show + dt / 6, Math.max(0, (J.reach - j.at) / 14000));
      const c = Math.cos(j.way), sn = Math.sin(j.way); At.set(j.x + c * j.at, j.z, -(j.y + sn * j.at), j.show); D.set(c, 0, -sn, j.len);
      if (j.at > J.reach) { j.on = false; j.wait = pick(JR, J.wait); }
    }
  }
  // 2. dust devils
  const dv = { t: pick(R, A.devil.every), list: [] };
  function devilAt(cam, fwd) {
    for (let k = 0; k < 12; k++) {
      const a = Math.atan2(fwd[1], fwd[0]) + (R() - 0.5) * 1.6, d = pick(R, A.devil.dist), x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
      const n = nearest(x, y); if (!n.q || n.q.section === 'city' || n.d < 12) continue;
      const h = ground(x, y), sl = Math.hypot(ground(x + 2, y) - ground(x - 2, y), ground(x, y + 2) - ground(x, y - 2)) / 4;
      if (sl > 0.35 || (track.river && Math.hypot(x - P[track.river.i].x, y - P[track.river.i].y) < 120)) continue;
      return { x, y, h, age: 0, life: pick(R, A.devil.life), top: pick(R, A.devil.height), r: pick(R, A.devil.radius), spin: (R() < 0.5 ? 1 : -1) * (4 + 3 * R()), a: 0, owe: 0, wx: (R() - 0.5) * A.devil.wander, wy: (R() - 0.5) * A.devil.wander };
    }
    return null;
  }
  // 3. butterflies
  const FC = [[0.95, 0.93, 0.85], [0.98, 0.82, 0.25], [0.92, 0.5, 0.15], [0.55, 0.65, 0.95], [0.97, 0.97, 0.97]];
  const flyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
  flyMat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlap = { value: 0 }; flyMat.userData.u = sh.uniforms;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; attribute float aPhase; uniform float uFlap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { float f = sin(uFlap * 18.0 + aPhase) * 1.1 + 0.35;
    transformed = vec3(transformed.x, abs(transformed.z) * sin(f), transformed.z * cos(f)); }`);
  };
  const flyGeo = flyGeometry(), flyPh = new Float32Array(A.fly.count).map(() => R() * 6.28);
  flyGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(flyPh, 1));
  const flies = new THREE.InstancedMesh(flyGeo, flyMat, A.fly.count); flies.frustumCulled = false; flies.name = 'ambient-butterflies';
  const C = new THREE.Color(); for (let k = 0; k < A.fly.count; k++) { flies.setColorAt(k, C.setRGB(...FC[k % FC.length])); }
  scene.add(flies);
  const fl = Array.from({ length: A.fly.count }, () => ({ live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, rest: 0 }));
  // 4. the glare
  const glare = new THREE.Group(); glare.renderOrder = 999;
  const tex = [glareTexture(0), glareTexture(1)];
  const sprites = A.glare.rings.map(([at, size, a], k) => {
    const m = new THREE.SpriteMaterial({ map: tex[k === 0 ? 0 : 1], color: k === 0 ? 0xfff2d8 : [0xffe0b0, 0xb0d8ff, 0xffffff, 0xd0ffd0, 0xffd0a0][k % 5], transparent: true, opacity: a, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const s = new THREE.Sprite(m); s.userData = { at, size, a }; glare.add(s); return s; });
  scene.add(glare);
  let glareVis = 0, out = {};

  const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
  function update(dt, carPose = null) {
    dt = Math.min(0.1, Math.max(0, dt)); if (!dt) return;
    const cam = { x: camera.position.x, y: -camera.position.z, z: camera.position.y + BASE };
    const f3 = new THREE.Vector3(); camera.getWorldDirection(f3); const fwd = [f3.x, -f3.z];
    // 1. plane
    if (!pl.on) { pl.t -= dt; if (pl.t <= 0) launch(cam, fwd); }
    else {
      pl.x += pl.vx * dt; pl.y += pl.vy * dt; pl.left -= dt;
      plane.position.set(pl.x, pl.z - BASE, -pl.y);
      for (const p of plane.userData.props) p.rotation.x += dt * 60;
      if (pl.left <= 0) { pl.on = false; plane.visible = false; pl.t = expWait(R, A.plane.every); }
    }
    stepJets(dt, fwd);
    // 2. dust devils
    dv.t -= dt;
    if (dv.t <= 0 && puff) { const d = devilAt(cam, fwd); if (d) dv.list.push(d); dv.t = pick(R, A.devil.every); }
    for (const d of dv.list) {
      d.age += dt; const w = W(d.x, d.y, d.h + 2); d.x += (w[0] * 0.6 + d.wx) * dt; d.y += (w[1] * 0.6 + d.wy) * dt; d.h = ground(d.x, d.y);
      const life = Math.sin(Math.PI * Math.min(1, d.age / d.life));       // grows, holds, dies away
      d.a += d.spin * dt; d.owe += A.devil.rate * life * dt;
      while (d.owe >= 1) {
        d.owe -= 1;
        const z = d.top * R() * R(), r = d.r * (0.5 + z / d.top * 1.4), a = d.a + R() * 6.283, sp = d.spin * r;
        puff(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r, d.h + 0.2 + z, { size: 0.9 + 1.4 * z / d.top, vx: -Math.sin(a) * sp * 0.6, vy: Math.cos(a) * sp * 0.6, vz: 1.6 + 1.6 * R(), life: 2.2 + R() * 1.6, opacity: 0.32 * (1 - 0.5 * z / d.top) });
      }
    }
    dv.list = dv.list.filter((d) => d.age < d.life);
    // 3. butterflies: kept in a ring round the camera outside the city
    const here = nearest(cam.x, cam.y), open = here.q && here.q.section !== 'city';
    flyMat.userData.u && (flyMat.userData.u.uFlap.value += dt);
    fl.forEach((b, k) => {
      if (!open) { b.live = false; }
      const dd = Math.hypot(b.x - cam.x, b.y - cam.y);
      if (open && (!b.live || dd > A.fly.far + 10)) {
        const a = R() * 6.283, r = A.fly.near + (A.fly.far - A.fly.near) * Math.sqrt(R()); b.x = cam.x + Math.cos(a) * r; b.y = cam.y + Math.sin(a) * r;
        const nn = nearest(b.x, b.y); if (nn.d < (nn.q.width / 2 + 2)) { b.live = false; return; }
        b.z = ground(b.x, b.y) + 0.4 + R(); b.turn = R() * 6.283; b.live = true; b.rest = 0;
      }
      if (!b.live) { M.makeScale(0, 0, 0); flies.setMatrixAt(k, M); return; }
      const g0 = ground(b.x, b.y);
      if (carPose && Math.hypot(carPose.x - b.x, carPose.y - b.y) < A.fly.scare) { b.rest = 0; b.vz = 1.5; b.turn += (R() - 0.5) * 3; }
      if (b.rest > 0) { b.rest -= dt; b.z = g0 + 0.25; }
      else {
        b.turn += (R() - 0.5) * 6 * dt; const sp = pick(R, A.fly.speed), w = W(b.x, b.y, b.z);
        b.vx = Math.cos(b.turn) * sp + w[0] * 0.3; b.vy = Math.sin(b.turn) * sp + w[1] * 0.3;
        b.vz += ((g0 + 0.6 + 0.8 * Math.sin(flyPh[k] + performance.now() * 0.0011)) - b.z) * 2 * dt + (R() - 0.5) * 6 * dt; b.vz *= 0.9;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt + Math.sin(performance.now() * 0.012 + flyPh[k]) * 0.01;
        if (R() < dt * 0.05) b.rest = 2 + 6 * R();
      }
      V.set(b.x, Math.max(b.z, g0 + 0.15) - BASE, -b.y); E.set(0, -b.turn, 0); Q.setFromEuler(E); S.setScalar(1.6);
      M.compose(V, Q, S); flies.setMatrixAt(k, M);
    });
    flies.instanceMatrix.needsUpdate = true;
    // 4. glare: the sun on screen, not behind the land
    const sd = sunDir(); const sunW = new THREE.Vector3(sd[0], sd[1], sd[2]).normalize();
    const ndc = camera.position.clone().addScaledVector(sunW, 1000).project(camera);
    let vis = ndc.z < 1 && Math.abs(ndc.x) < 1.15 && Math.abs(ndc.y) < 1.15 && sd[1] > 0 ? 1 : 0;
    if (vis) for (let t = 20; t < 3000; t *= 1.25) { const px = cam.x + sunW.x * t, py = cam.y - sunW.z * t, pz = cam.z + sunW.y * t; if (ground(px, py) > pz) { vis = 0; break; } }
    if (vis && out.over) for (let t = 1.5; t < 160; t += 2) { vis *= 1 - out.over(cam.x + sunW.x * t, cam.y - sunW.z * t, cam.z + sunW.y * t); if (vis < 0.02) { vis = 0; break; } }   // a house or a tree in the way
    vis *= 1 - Math.min(1, Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) - 0.85) / 0.3 * (Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) > 0.85 ? 1 : 0);
    glareVis += (Math.max(0, vis) - glareVis) * Math.min(1, dt * 6);
    glare.visible = glareVis > 0.01;
    if (glare.visible) {
      const fwd3 = f3, right = new THREE.Vector3().crossVectors(fwd3, camera.up).normalize(), up = new THREE.Vector3().crossVectors(right, fwd3).normalize();
      const dist = 10, hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist, ww = hh * camera.aspect;
      for (const s of sprites) {
        const { at, size, a } = s.userData, x = ndc.x * (1 - at), y = ndc.y * (1 - at);
        s.position.copy(camera.position).addScaledVector(fwd3, dist).addScaledVector(right, x * ww).addScaledVector(up, y * hh);
        s.scale.setScalar(size * hh * 2); s.material.opacity = a * glareVis;
      }
    }
  }
  return out = { over: null, update, plane, jets, jetList: jl, flies, glare, devils: dv, state: pl };
}
