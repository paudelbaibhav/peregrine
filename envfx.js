// Environment effects (game-map/vfx/PLAN.md items 14-19 and 23): life in the world round the road. Effects only:
// nothing here changes the driving, and the physics never reads any of it. The logic lives in envfx_sim.js (plain
// numbers, checked in Node by test/envfx.mjs); this file draws it with three.js.
//
// What each effect does, and where the idea comes from (game-map/vfx/SOURCES-environment.md):
//  1. Prayer flags (lungta): strings of small cloth flags in the Tibetan order blue, white, red, green, yellow, tied
//     across the city streets to the house fronts at second-floor height every 25-60 m, and a few from the temple
//     roofs down across the square. Never lower than 4 m above the road. The cloth moves in the vertex shader, no
//     cloth simulation: a slow sway, a wave running down to the free edge, each flag out of step with its
//     neighbours, and a swing up about the string when the wind blows on its face. The wind is the shared wind
//     (wind.js), so a passing car pushes the flags as its nose arrives, pulls them into its wake and leaves a few
//     dying flaps. The shadows move too (the same movement in the shadow shader). Sources: GPU Gems 3 ch. 16
//     (Crysis vertex wind: main bending + edge flutter, per-leaf phase, "too much bending will ruin the illusion"),
//     Ghost of Tsushima "vorticles" (wind sources summed per sample), the SJSU car-wake study (push, pull, swirls).
//  2. Pigeons on the temple square: 40 birds pecking and walking about. Each one flies when the car would reach it
//     in under about 2 s (time to contact, each bird its own limit), or when the car is closer than 6 m, so a slow
//     car scares them late and a fast one early. They go up one by one (up to 0.3 s apart, a bird taking off
//     alerts its neighbours), flock (Reynolds' three rules, the car as the thing they fear), wheel round the
//     square at rooftop height, and land back on their spots 6-20 s later once the car is more than 40 m away.
//     Wings beat in the vertex shader (turned about the shoulder, as in three.js' gpgpu birds example). Sources:
//     Reynolds 1987 (boids), three.js webgl_gpgpu_birds, National Geographic road-bird flight distances.
//  3. Far birds: 9 big dark birds (kites, crows) soaring in slow circles 120-320 m off the road over the valley, a
//     few wing beats now and then. A fixed path, no simulation (my design).
//  4. Leaves and litter: 250 leaves and bits of paper lying in the gutters within 5-60 m of the camera (only in the
//     city and, outside it, next to leafy trees), new ones laid ahead as the camera moves on. The car's air (the
//     same shared wind) lifts the ones it passes close to; they tumble, flutter and fall back and lie on the road
//     where they land. Speeds capped so nothing flies off at 200 km/h. Source: Ghost of Tsushima (leaves read the
//     global wind and part as characters rush through), alpha-tested cut-outs (realtimecollisiondetection.net).
//  5. Falling leaves: one now and then (about every 3.5 s) from a leafy tree near the camera, the same leaves.
//  6. Rock slides: 4-6 fixed spots on steep far slopes 150-800 m from the track, above the mountain road, whose
//     fall line keeps well off the road. About once every 60-120 s, only at a spot in view and more than 150 m
//     from the camera, 6-15 rocks bounce down the slope (gravity on the land's height), each hard landing a 3-8 m
//     dust cloud from the game's puff(). No racing-game source found: my design (SOURCES-environment.md section 6).
//
// Cost: about 0.05-0.1 ms of JavaScript a frame (measured in Node), 5 draw calls (flags, their strings, birds,
// leaves, rocks) plus the flags in the shadow pass. Coordinates: physics x east, y north, z up (absolute heights);
// three.js x, y up, z = -north, heights relative to BASE.
import * as THREE from 'three';
import { windAt, windUniforms, WIND_GLSL, createWind, updateWind } from './wind.js';
import { ENVFX, createEnvSim } from './envfx_sim.js';
import { CELL } from './vegplace.js';
export { ENVFX };

const f3 = (v) => v.toFixed(4);

// ---------------------------------------------------------------- 1. the flags' shader (cloth in the wind)
const flagGLSL = () => /* glsl */`
attribute vec2 aFlag;
${WIND_GLSL}
#define FLAG_W ${f3(ENVFX.flag.w)}
#define FLAG_H ${f3(ENVFX.flag.h)}
// p: the flag's own point (x along the string, y up, top edge at y = 0); returns it moved, and its normal
vec3 pgFlag( vec3 p, out vec3 nrm ) {
  vec3 o = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 wl = transpose( mat3( instanceMatrix ) ) * windAtW( o );       // the wind in the flag's frame: x along, z on its face
  float t = uWindBase.w, sp = min( length( wl ), 20.0 );
  float r = max( 0.0, - p.y ), u = r / FLAG_H;                        // distance down from the string
  float sway = 0.10 * sin( t * 0.9 + aFlag.x * 6.2832 ) + 0.05 * sin( t * 2.3 + aFlag.x * 17.0 );
  float wn = clamp( wl.z, - 25.0, 25.0 );
  float th = ${f3(ENVFX.flag.maxLift)} * tanh( ${f3(ENVFX.flag.lift)} * wn * ( 1.0 + 0.12 * abs( wn ) ) ) + sway * ( 0.5 + 0.1 * min( sp, 5.0 ) );
  float c = cos( th ), s = sin( th );
  float lean = clamp( 0.04 * wl.x, - 0.3, 0.3 );                     // wind along the string leans it sideways
  float A = min( ${f3(ENVFX.flag.flapMax)}, ${f3(ENVFX.flag.flap0)} + ${f3(ENVFX.flag.flap1)} * sp );
  float amp = A * u;                                                  // the free edge moves most
  float k = 6.2832 * 1.1 / FLAG_H, om = 7.0 + 1.5 * min( sp, 14.0 );
  float ph = k * r + 2.0 * p.x / FLAG_W - om * t + aFlag.x * 40.0 + aFlag.y * 9.0;
  float wave = amp * sin( ph );
  vec3 down = vec3( lean, - c, s ), n0 = vec3( 0.0, s, c );
  float dw = amp * k * cos( ph ) + A / FLAG_H * sin( ph );
  nrm = normalize( n0 - dw * down );
  return vec3( p.x, 0.0, 0.0 ) + down * r + n0 * wave;
}
`;
function patchFlag(m, withNormal) {
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, windUniforms);       // the same uniform objects: updateWind() moves them all
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + flagGLSL());
    if (withNormal) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal; vec3 pgFlagPos = pgFlag( position, objectNormal );');
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', withNormal ? 'vec3 transformed = pgFlagPos;' : 'vec3 pgN; vec3 transformed = pgFlag( position, pgN );');
  };
  m.customProgramCacheKey = () => 'envfx-flag-' + (withNormal ? 'c' : 'd');
}
function buildFlags(sim, BASE) {
  const F = ENVFX.flag, list = sim.flags;
  if (!list.length) return [];
  const geo = new THREE.PlaneGeometry(F.w, F.h, 2, 4); geo.translate(0, -F.h / 2, 0);   // top edge on the string
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  patchFlag(mat, true);
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  mesh.name = 'envfx-flags';
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); patchFlag(depth, false);
  mesh.customDepthMaterial = depth;
  const aFlag = new Float32Array(2 * list.length), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), C = new THREE.Color();
  list.forEach((f, i) => {
    X.set(f.hx, 0, -f.hy); Z.crossVectors(X, Y);
    M.makeBasis(X, Y, Z).setPosition(f.x, f.z - BASE, -f.y);
    mesh.setMatrixAt(i, M);
    mesh.setColorAt(i, C.setRGB(f.col[0], f.col[1], f.col[2], THREE.SRGBColorSpace));
    aFlag[2 * i] = f.phase; aFlag[2 * i + 1] = (f.string * 0.37) % 1;
  });
  geo.setAttribute('aFlag', new THREE.InstancedBufferAttribute(aFlag, 2));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 2;   // the cloth moves up to ~0.4 m off its spot
  // the strings: thin three-sided cords along each hanging curve
  const pos = [], idx = [];
  for (const st of sim.strings) for (let k = 0; k < st.pts.length - 1; k++) {
    const a = st.pts[k], b = st.pts[k + 1], A = new THREE.Vector3(a[0], a[2] - BASE, -a[1]), B = new THREE.Vector3(b[0], b[2] - BASE, -b[1]);
    const d = B.clone().sub(A).normalize(), s1 = new THREE.Vector3(0, 1, 0).cross(d).normalize(), s2 = d.clone().cross(s1), r = 0.008, v0 = pos.length / 3;
    for (const P of [A, B]) for (let j = 0; j < 3; j++) { const ang = j * 2.094; pos.push(P.x + (s1.x * Math.cos(ang) + s2.x * Math.sin(ang)) * r, P.y + (s1.y * Math.cos(ang) + s2.y * Math.sin(ang)) * r, P.z + (s1.z * Math.cos(ang) + s2.z * Math.sin(ang)) * r); }
    for (let j = 0; j < 3; j++) { const j2 = (j + 1) % 3; idx.push(v0 + j, v0 + 3 + j, v0 + j2, v0 + j2, v0 + 3 + j, v0 + 3 + j2); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
  const rope = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 }));
  rope.name = 'envfx-flag-strings'; rope.receiveShadow = true;
  return [mesh, rope];
}

// ---------------------------------------------------------------- 2-3. birds: one low-poly pigeon, wings in the shader
// x forward, y up, z right; ~57 triangles. aWing: 0 body, +1 right wing, -1 left wing
function pigeonGeometry() {
  const lin = (c) => c.map((v) => Math.pow(v, 2.2));
  const BODY = lin([0.44, 0.47, 0.54]), HEAD = lin([0.30, 0.33, 0.37]), WING = lin([0.33, 0.35, 0.40]), BEAK = lin([0.22, 0.2, 0.19]), TAIL = lin([0.26, 0.28, 0.32]);
  const ring = (x, yc, ry, rz) => { const out = []; for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; out.push([x, yc + Math.cos(a) * ry, Math.sin(a) * rz]); } return out; };
  const beak = [0.175, 0.068, 0], head = ring(0.13, 0.07, 0.025, 0.022), neck = ring(0.09, 0.05, 0.03, 0.028), chest = ring(0.035, 0.025, 0.055, 0.045),
    rear = ring(-0.08, 0.025, 0.04, 0.038), tail = [-0.15, 0.02, 0];
  const pos = [], col = [], wing = [];
  const tri = (a, b, c, color, w = 0) => { for (const p of [a, b, c]) { pos.push(p[0], p[1] + 0.035, p[2]); col.push(...color); wing.push(w); } };
  for (let k = 0; k < 5; k++) tri(beak, head[(k + 1) % 5], head[k], BEAK);
  const band = (A, B, color) => { for (let k = 0; k < 5; k++) { const k2 = (k + 1) % 5; tri(A[k], A[k2], B[k], color); tri(A[k2], B[k2], B[k], color); } };
  band(head, neck, HEAD); band(neck, chest, HEAD); band(chest, rear, BODY);
  for (let k = 0; k < 5; k++) tri(rear[k], rear[(k + 1) % 5], tail, TAIL);
  tri([-0.06, 0.03, 0], [-0.185, 0.02, 0.045], [-0.185, 0.02, -0.045], TAIL); tri([-0.06, 0.03, 0], [-0.185, 0.02, -0.045], [-0.185, 0.02, 0.045], TAIL);
  for (const sd of [1, -1]) {      // each wing: an inner panel and a swept outer tip
    const s0 = [0.07, 0.05, 0.035 * sd], s1 = [-0.035, 0.05, 0.035 * sd], m0 = [0.05, 0.05, 0.17 * sd], m1 = [-0.075, 0.05, 0.17 * sd], tip = [-0.05, 0.05, 0.32 * sd];
    tri(s0, m0, s1, WING, sd); tri(s1, m0, m1, WING, sd); tri(m0, tip, m1, WING, sd);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}
const birdGLSL = /* glsl */`
attribute float aWing; attribute vec3 aBird;      // aBird: wing-beat phase, beat size, folded (0-1)
vec3 pgWing( vec3 p, inout vec3 nrm ) {
  if ( aWing == 0.0 ) return p;
  float zs = 0.035, r = max( 0.0, abs( p.z ) - zs ), fold = aBird.z;
  float a = aBird.y * sin( aBird.x ) * 1.05 * ( 1.0 - fold );
  float c = cos( a ), s = sin( a ) * aWing;
  nrm = vec3( nrm.x, nrm.y * c + nrm.z * s, - nrm.y * s + nrm.z * c );
  return vec3( p.x - fold * 0.4 * r, p.y + r * sin( a ) + fold * 0.02, aWing * ( zs + r * cos( a ) * ( 1.0 - 0.95 * fold ) ) );   // folded: laid along the back
}
`;
function buildBirds(sim) {
  const n = sim.pigeons.length + sim.birds.length;
  if (!n) return null;
  const geo = pigeonGeometry();
  const aBird = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3); aBird.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBird', aBird);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(mat, shader);   // the haze uniforms (light.js)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + birdGLSL)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal ); vec3 pgWingPos = pgWing( position, objectNormal );')
      .replace('#include <begin_vertex>', 'vec3 transformed = pgWingPos;');
  };
  mat.customProgramCacheKey = () => 'envfx-birds';
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.name = 'envfx-birds'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const C = new THREE.Color();
  sim.pigeons.forEach((b, i) => { const v = ((i * 0.6180339) % 1); mesh.setColorAt(i, C.setRGB(0.85 + 0.3 * v, 0.85 + 0.3 * v, 0.88 + 0.28 * v)); });
  sim.birds.forEach((b, i) => mesh.setColorAt(sim.pigeons.length + i, C.setRGB(0.12, 0.11, 0.11)));
  return mesh;
}

// ---------------------------------------------------------------- 4-5. leaves and litter: one texture sheet of 4 cut-outs
function leafAtlas() {
  const W = 64, c = document.createElement('canvas'); c.width = W * 4; c.height = W;
  const g = c.getContext('2d');
  const leaf = (k, fill, vein, narrow) => {
    g.save(); g.translate(k * W + W / 2, W / 2); g.rotate(-0.6);
    g.beginPath(); g.moveTo(0, -27); g.bezierCurveTo(20 * narrow, -14, 19 * narrow, 12, 0, 24); g.bezierCurveTo(-19 * narrow, 12, -20 * narrow, -14, 0, -27); g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = vein; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 30); g.stroke();   // midrib and stalk
    g.lineWidth = 1; for (let y = -16; y < 18; y += 7) { g.beginPath(); g.moveTo(0, y + 5); g.lineTo(11 * narrow, y - 2); g.moveTo(0, y + 5); g.lineTo(-11 * narrow, y - 2); g.stroke(); }
    g.restore();
  };
  leaf(0, '#b06f2c', '#6b4119', 1.0);     // autumn orange-brown
  leaf(1, '#76532f', '#4a321b', 0.75);    // dry brown, curled narrow
  leaf(2, '#9c9a3c', '#5d5c22', 0.9);     // yellow-green
  // paper: an off-white crumpled scrap with a printed stripe
  g.save(); g.translate(3 * W + W / 2, W / 2); g.rotate(0.2);
  g.fillStyle = '#d8d3c3'; g.beginPath(); g.moveTo(-22, -18); g.lineTo(20, -22); g.lineTo(24, 15); g.lineTo(3, 21); g.lineTo(-23, 17); g.closePath(); g.fill();
  g.fillStyle = '#b5413a'; g.fillRect(-20, -6, 42, 5); g.fillStyle = '#3d5d93'; g.fillRect(-18, 3, 30, 2);
  g.strokeStyle = 'rgba(90,85,75,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-15, -18); g.lineTo(4, 19); g.moveTo(-22, 2); g.lineTo(23, -4); g.stroke();
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function buildLeaves(sim) {
  const N = sim.leaves.length;
  const geo = new THREE.PlaneGeometry(1, 1);
  const aTile = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); aTile.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTile', aTile);
  const mat = new THREE.MeshStandardMaterial({ map: leafAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(mat, shader);   // the haze uniforms (light.js)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x = ( aTile + vMapUv.x ) / ${ENVFX.leaf.tiles.toFixed(1)};\n#endif`);
  };
  mat.customProgramCacheKey = () => 'envfx-leaves';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.name = 'envfx-leaves'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// ---------------------------------------------------------------- 6. rocks
function buildRocks() {
  const g = new THREE.IcosahedronGeometry(0.5, 0).toNonIndexed(), p = g.attributes.position;
  // a lumpy stone: every corner pushed in or out a little (the same corner the same way)
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 0.8 + 0.35 * (((Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1 + 1) % 1); p.setXYZ(i, x * f, y * f * 0.8, z * f); }
  g.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x766a5e, roughness: 1, metalness: 0, flatShading: true }), 32);
  mesh.name = 'envfx-rocks'; mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// ---------------------------------------------------------------- all of it
// houses: loadHouses()' result ({ plan, kit, ... }) or null; veg: loadVegetation()'s result or null;
// wind: the shared wind (wind.js createWind()) that main.js updates each frame, or null (then one of our own, moved
// by the player's car alone); puff(x, y, z, opts): the game's dust puff, or null.
export function createEnvFx({ scene, track, heightAt, BASE, houses = null, veg = null, wind = null, puff = null, seed = 1 }) {
  const ownWind = wind ? null : createWind();
  const W = wind || ownWind;
  // leafy trees round a spot, from the trees the vegetation layer has already worked out (no new placement work)
  const treesNear = veg && veg.stream && veg.kinds ? (x, y, r) => {
    const out = [], cells = veg.stream.cells('trees');
    for (const [key, c] of cells) {
      const [i, j] = key.split(',').map(Number);
      if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) > r + CELL * 0.71) continue;
      for (let k = 0; k < c.n; k++) {
        const kind = veg.kinds[c.g[k]] && veg.kinds[c.g[k]].kind;
        if (kind !== 'broad' || Math.hypot(c.x[k] - x, c.y[k] - y) > r) continue;
        out.push({ x: c.x[k], y: c.y[k], top: c.hc[k] + BASE + 0.35 * c.h[k], h: c.h[k], r: c.r[k] });
      }
    }
    return out;
  } : null;
  const sim = createEnvSim({ track, heightAt, houses, treesNear, wind: W, windAt, puff, seed });
  const objects = [...buildFlags(sim, BASE)];
  const birds = buildBirds(sim), leaves = buildLeaves(sim), rocks = buildRocks();
  if (birds) objects.push(birds);
  objects.push(leaves, rocks);
  for (const o of objects) scene.add(o);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YZX'), V = new THREE.Vector3(), S = new THREE.Vector3();
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), cam = { x: 0, y: 0, z: 0 };
  const inView = (x, y, z) => frustum.containsPoint(V.set(x, z - BASE, -y));
  let ms = 0;
  function update(dt, t, camera, car) {
    const t0 = performance.now();
    if (ownWind) updateWind(ownWind, Math.min(dt, 0.1), car ? [{ x: car.x, y: car.y, z: car.z, vx: car.vx, vy: car.vy, length: 4.5, width: 1.8 }] : []);
    camera.updateMatrixWorld();
    PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV);
    cam.x = camera.position.x; cam.y = -camera.position.z; cam.z = camera.position.y + BASE;
    sim.step(dt, cam, car || null, inView);
    // birds: pigeons, then the far birds
    if (birds) {
      const a = birds.geometry.attributes.aBird.array;
      let i = 0;
      const put = (b, sc) => {
        E.set(b.roll, b.yaw, b.pitch); Q.setFromEuler(E);
        M.compose(V.set(b.x, b.z - BASE, -b.y), Q, S.setScalar(sc)); birds.setMatrixAt(i, M);
        a[3 * i] = b.flap; a[3 * i + 1] = b.flapAmp; a[3 * i + 2] = b.fold || 0; i++;
      };
      for (const b of sim.pigeons) put(b, 1);
      for (const b of sim.birds) put(b, ENVFX.birds.scale);
      birds.instanceMatrix.needsUpdate = true; birds.geometry.attributes.aBird.needsUpdate = true;
    }
    // leaves: only the ones lying or flying now
    {
      const a = leaves.geometry.attributes.aTile.array;
      let i = 0;
      for (const L of sim.leaves) {
        if (!L.live) continue;
        if (L.flying) E.set(L.rx - Math.PI / 2, L.yaw, L.rz); else E.set(-Math.PI / 2, L.yaw, 0);
        Q.setFromEuler(E);
        M.compose(V.set(L.x, L.z - BASE + (L.flying ? 0 : 0.012), -L.y), Q, S.set(L.size, L.size, 1)); leaves.setMatrixAt(i, M);
        a[i] = L.tile; i++;
      }
      leaves.count = i; leaves.instanceMatrix.needsUpdate = true; leaves.geometry.attributes.aTile.needsUpdate = true;
    }
    // rocks
    {
      let i = 0;
      for (const r of sim.rocks) {
        if (r.age < 0 || i >= 32) continue;
        E.set(r.ax, r.ay, 0); Q.setFromEuler(E);
        M.compose(V.set(r.x, r.z - BASE, -r.y), Q, S.setScalar(r.size)); rocks.setMatrixAt(i, M); i++;
      }
      rocks.count = i; rocks.instanceMatrix.needsUpdate = true;
    }
    ms = ms * 0.95 + (performance.now() - t0) * 0.05;
  }
  return { update, objects, sim, stats: () => ({ ...sim.stats(), drawCalls: objects.length, cpuMs: +ms.toFixed(3) }) };
}
