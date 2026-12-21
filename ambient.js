// Ambient life (Dec 21, his ask: "birds, an aeroplane, dust and wind glare, random and natural, not a fixed loop").
// Looks only: the physics never reads any of it. Every event comes at random times and places (exponential waits,
// so no rhythm you can learn), and each reads the shared wind (wind.js), so it all moves together.
//  1. A small plane (a twin-engine high-wing STOL, the kind that flies the Nepal hills) crosses the sky now and then:
//     on average every 100 s, 500-1100 m over the land, on a straight line at 60-75 m/s, a slow propeller hum of
//     colour, never twice the same way.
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

export const AMBIENT = {
  plane: { every: 100, first: [25, 60], height: [500, 1100], speed: [60, 75], span: 19, reach: 3200 },
  devil: { every: [25, 70], dist: [40, 220], life: [6, 14], height: [8, 20], radius: [1.2, 3.2], rate: 55, wander: 1.5 },
  fly: { count: 36, near: 6, far: 45, speed: [1.2, 2.6], scare: 7 },
  glare: { rings: [[0.0, 0.32, 0.55], [0.35, 0.06, 0.25], [0.55, 0.1, 0.18], [0.8, 0.045, 0.3], [1.25, 0.14, 0.12], [1.6, 0.07, 0.2]] },
};

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (R, [a, b]) => a + (b - a) * R();
const expWait = (R, mean) => -Math.log(1 - R() * 0.999) * mean;

// ---------------------------------------------------------------- the plane's model (boxes; ~15 m long, 19 m span)
function planeMesh() {
  const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.45, metalness: 0.1 }),
    stripe = new THREE.MeshStandardMaterial({ color: 0x24508c, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 });
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  box(15, 1.8, 1.7, white, 0, 0, 0);                 // fuselage along x
  box(14.5, 0.25, 1.72, stripe, 0, -0.2, 0);         // cheat line
  box(2.4, 1.2, 1.5, white, 7.6, -0.2, 0);           // nose
  box(1.9, 0.22, 19, white, 0.8, 1.0, 0);            // high wing
  box(2.6, 0.9, 0.9, dark, 2.0, 0.6, 3.4); box(2.6, 0.9, 0.9, dark, 2.0, 0.6, -3.4);   // engines
  box(1.4, 3.0, 0.2, stripe, -7.0, 1.6, 0);          // fin
  box(1.4, 0.15, 6.2, white, -7.0, 0.4, 0);          // tailplane
  const props = [box(0.12, 2.6, 0.12, dark, 3.4, 0.6, 3.4), box(0.12, 2.6, 0.12, dark, 3.4, 0.6, -3.4)];
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.props = props;
  return g;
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

export function createAmbient({ scene, camera, track, heightAt, BASE, wind = null, puff = null, sunDir = () => [0, 1, 0], seed = 21 }) {
  const R = rng(seed), A = AMBIENT, P = track.points;
  const ground = (x, y) => heightAt(x, y);
  const nearest = (x, y) => { let b = Infinity, bi = 0; for (let i = 0; i < P.length; i += 6) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < b) { b = d; bi = i; } } return { q: P[bi], d: Math.sqrt(b) }; };
  const W = (x, y, z) => (wind ? windAt(wind, x, y, z) : [1.5, 1.0, 0]);

  // 1. the plane
  const plane = planeMesh(); plane.visible = false; scene.add(plane);
  const pl = { t: pick(R, A.plane.first), on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, left: 0 };
  function launch(cam) {
    const ang = R() * Math.PI * 2, off = (R() - 0.5) * 1400, sp = pick(R, A.plane.speed), dx = Math.cos(ang), dy = Math.sin(ang);
    pl.x = cam.x - dx * A.plane.reach + -dy * off; pl.y = cam.y - dy * A.plane.reach + dx * off;
    pl.z = ground(cam.x, cam.y) + pick(R, A.plane.height); pl.vx = dx * sp; pl.vy = dy * sp; pl.left = 2 * A.plane.reach / sp; pl.on = true;
    plane.visible = true; plane.rotation.set(0, -ang, 0);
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
  let glareVis = 0;

  const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
  function update(dt, carPose = null) {
    dt = Math.min(0.1, Math.max(0, dt)); if (!dt) return;
    const cam = { x: camera.position.x, y: -camera.position.z, z: camera.position.y + BASE };
    const f3 = new THREE.Vector3(); camera.getWorldDirection(f3); const fwd = [f3.x, -f3.z];
    // 1. plane
    if (!pl.on) { pl.t -= dt; if (pl.t <= 0) launch(cam); }
    else {
      pl.x += pl.vx * dt; pl.y += pl.vy * dt; pl.left -= dt;
      plane.position.set(pl.x, pl.z - BASE, -pl.y);
      for (const p of plane.userData.props) p.rotation.x += dt * 60;
      if (pl.left <= 0) { pl.on = false; plane.visible = false; pl.t = expWait(R, A.plane.every); }
    }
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
  return { update, plane, flies, glare, devils: dv, state: pl };
}
