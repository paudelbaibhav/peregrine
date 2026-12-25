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
//  3. Far birds: 24 big dark birds (kites) soaring in slow wandering circles over the valley, kept over the land under
//     them; one that is left behind turns up again ahead. Flocks (Dec 22): white egrets in a loose V and mynas in a bunch
//     cross the view some 150-300 m ahead, 28-60 m up, then a pause of random length. At the road: small groups that peck
//     on its edge and burst up 1-1.6 s before the car is there, and birds that burst out of a leafy tree ahead. All in the
//     pigeons' one mesh.
//  4. Leaves and litter: every 2 m of road has its own leaves (the same each lap), more under leafy trees and in drifts, few
//     where wheels run; laid 88 m ahead, growing in from nothing between 86 and 70 m, so none pops up. The car's nose shoves
//     them up and out, its wake (the shared wind) drags them along; they tumble, fall and lie where they land.
//  5. Falling leaves: a trickle from the trees near the camera that lands on the road, and (Dec 22) up to 1,400 more in the air
//     under trees, moved by the graphics card alone: they drift with the wind, flutter, and lift over the car.
//  5c. Fruit (Dec 22): as the car rushes by a market stall with fruit or vegetables some of it rolls off the tables while the car goes by, bounces,
//     and rolls out onto the road. The full table is back once the camera is 120 m off.
//  6. Rock slides: 4-6 fixed spots on steep far slopes 150-800 m from the track, above the mountain road, whose
//     fall line keeps well off the road. About once every 60-120 s, only at a spot in view and more than 150 m
//     from the camera, 6-15 rocks bounce down the slope (gravity on the land's height), each hard landing a 3-8 m
//     dust cloud from the game's puff(). No racing-game source found: my design (SOURCES-environment.md section 6).
//
// Cost: about 0.1-0.3 ms of JavaScript a frame (measured in Node), 5 draw calls (flags, their strings, birds,
// leaves, fruit) plus the flags and the fruit in the shadow pass. Coordinates: physics x east, y north, z up (absolute heights);
// three.js x, y up, z = -north, heights relative to BASE.
import * as THREE from 'three';
import { windAt, windUniforms, WIND_GLSL, createWind, updateWind } from './wind.js';
import { ENVFX, GONE, createEnvSim } from './envfx_sim.js';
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
// the tint of each kind over the pigeon's own greys (which are dark: a white bird needs far more than 1)
const COAT = { kite: [0.12, 0.11, 0.11], egret: [5.6, 5.5, 5.1], myna: [0.34, 0.25, 0.2], dove: [2.3, 2.1, 1.95] };
function buildBirds(sim) {
  const n = sim.pigeons.length + sim.birds.length + sim.flocks.reduce((a, f) => a + f.birds.length, 0) + sim.flush.road.reduce((a, g) => a + g.birds.length, 0) + sim.flush.tree.birds.length;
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
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// ---------------------------------------------------------------- 4-5. leaves and litter
// A real leaf shape, folded along its rib and curled (Dec 22). It used to be a square with a cut-out picture: a few steps off
// the picture's small copies average to "nothing here", so nearly every leaf vanished past some 6 m. A shape can't.
// The sheet holds the surface only: 6 leaf colours and 2 papers.
const TILES = ENVFX.leaf.tiles + ENVFX.leaf.papers;
function leafAtlas() {
  const W = 64, c = document.createElement('canvas'); c.width = W * TILES; c.height = W;
  const g = c.getContext('2d');
  [['#b27a38', '#6f461f'], ['#7d5a38', '#4c3420'], ['#aa9f45', '#6f6a28'], ['#c49642', '#83601f'], ['#94502f', '#5a2b18'], ['#7f8a47', '#515c2a']].forEach(([fill, vein], k) => {
    const x0 = k * W; g.fillStyle = fill; g.fillRect(x0, 0, W, W);
    for (let i = 0; i < 26; i++) { const r = (n) => { const v = Math.sin((i + 1) * n + k * 7.7) * 43758.5; return v - Math.floor(v); }; g.fillStyle = i % 3 ? 'rgba(255,225,150,0.10)' : 'rgba(60,30,10,0.16)'; const q = 4 + 9 * r(3.1); g.beginPath(); g.ellipse(x0 + q + (W - 2 * q) * r(1.7), q + (W - 2 * q) * r(2.3), q, q * 0.6, r(5.1) * 3, 0, 7); g.fill(); }   // sun spots and brown patches
    g.strokeStyle = vein; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 + W / 2, 0); g.lineTo(x0 + W / 2, W); g.stroke();
    g.lineWidth = 1.2; for (let y = 6; y < W; y += 9) { g.beginPath(); g.moveTo(x0 + W / 2, y + 6); g.lineTo(x0 + W - 5, y - 6); g.moveTo(x0 + W / 2, y + 6); g.lineTo(x0 + 5, y - 6); g.stroke(); }
  });
  [['#d8d3c3', '#b5413a', '#3d5d93'], ['#cfc8b2', '#5a6b4a', '#a08040']].forEach(([paper, a, b], k) => { const x0 = (ENVFX.leaf.tiles + k) * W; g.fillStyle = paper; g.fillRect(x0, 0, W, W); g.fillStyle = a; g.fillRect(x0 + 4, 20, W - 8, 9); g.fillStyle = b; g.fillRect(x0 + 6, 36, W - 20, 4); g.strokeStyle = 'rgba(90,85,75,0.6)'; g.beginPath(); g.moveTo(x0 + 12, 0); g.lineTo(x0 + 34, W); g.moveTo(x0, 33); g.lineTo(x0 + W, 26); g.stroke(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// lies in x-y, tip at y = 0.5, its top toward +z; the paper (squared off in the shader) uses the same corners
function leafGeometry() {
  const rows = [[-0.5, 0.02], [-0.26, 0.25], [0.02, 0.31], [0.28, 0.2], [0.5, 0.0]], p = [], uv = [], idx = [];
  rows.forEach(([y, w]) => { for (const s of [-1, 0, 1]) { p.push(s * w, y, 0.055 * Math.abs(s) * (w / 0.31) + (y > 0 ? 0.2 : 0.34) * y * y - 0.03); uv.push(0.5 + s * w * 1.45, y + 0.5); } });
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// The leaves in the air come first in the mesh and never change: aAir is their own spot in a box that travels with the
// camera (0-1 each way) and their place in the queue (0-1: shown when the wood is that thick). The rest (aAir.w < 0) are
// the simulation's, moved by their matrices as before.
const airUniforms = { uAirAt: { value: new THREE.Vector4(0, 0, 0, 0) }, uAirGone: { value: new THREE.Vector3() } };      // middle of the box, how many are shown (0-1); how far the wind has carried them
const airGLSL = () => /* glsl */`
attribute float aTile; attribute vec4 aAir;
uniform vec4 uAirAt; uniform vec3 uAirGone;
${WIND_GLSL}
vec3 pgLeaf( vec3 p, inout vec3 nrm ) {
  if ( aTile > ${(ENVFX.leaf.tiles - 0.5).toFixed(1)} ) { p.x = ( uv.x > 0.52 ? 0.42 : uv.x < 0.48 ? - 0.42 : 0.0 ) * ( 0.85 + 0.15 * sin( p.y * 9.0 ) ); p.y *= 0.72; }      // a scrap of paper
  if ( aAir.w < 0.0 ) return p;
  const vec3 box = vec3( ${ENVFX.air.box.map(f3).join(', ')} );
  float t = uWindBase.w, id = aAir.w * 91.7, own = fract( id * 7.13 );
  vec3 q = aAir.xyz * box + uAirGone * vec3( 0.6 + 0.8 * own, 0.0, 0.6 + 0.8 * own );
  q.y -= t * ( 0.75 + 0.7 * fract( id * 3.7 ) );                                   // falls 0.75 to 1.45 m a second
  q.x += 0.55 * sin( t * ( 1.1 + own ) + id ) ; q.z += 0.45 * sin( t * ( 0.9 + 0.7 * own ) + id * 1.7 );   // and swings as it falls
  vec3 rel = mod( q - uAirAt.xyz + box * 0.5, box ) - box * 0.5, at = uAirAt.xyz + rel, e = abs( rel ) / box;
  float size = ( 1.0 - smoothstep( 0.42, 0.5, max( e.x, e.z ) ) ) * ( 1.0 - smoothstep( 0.44, 0.5, e.y ) ) * smoothstep( aAir.w, aAir.w + 0.06, uAirAt.w * 1.06 );
  // round the car: over the bonnet and the roof with the air, never through the cabin
  for ( int i = 0; i < 4; i ++ ) {
    vec4 c = uCarPos[ i ], dd = uCarDir[ i ]; vec3 r = at - c.xyz; vec2 h = dd.xy;
    float along = dot( r.xz, h ), side = h.y * r.x - h.x * r.z, half_ = dd.z * 0.5, near_ = 1.0 - smoothstep( dd.w * 0.5, dd.w * 0.5 + 1.1, abs( side ) );
    if ( abs( along ) > 14.0 || near_ <= 0.0 ) continue;
    float fast = clamp( c.w / 12.0, 0.0, 1.0 ), over = near_ * ( 1.0 - smoothstep( half_ - 1.2, half_ + 3.5, along ) ) * smoothstep( - half_ - 4.0, - half_, along );
    float low = clamp( 1.55 + 0.35 * own - r.y, 0.0, 3.0 );                         // how much too low it is to clear the roof
    at.y += over * low * fast; r.y += over * low * fast;
    at.xz += vec2( h.y, - h.x ) * sign( side ) * over * 0.5 * fast * ( 0.3 + own );
    if ( abs( along ) < half_ && abs( side ) < dd.w * 0.5 && r.y < 1.05 && r.y > - 1.0 ) size = 0.0;
  }
  size *= smoothstep( 0.7, 1.8, distance( at, cameraPosition ) ) * ( 0.11 + 0.10 * own );
  float a = t * ( 1.2 + 2.6 * own ) + id * 5.0, b = 0.9 * sin( t * ( 1.7 + own ) + id * 2.0 ) + 0.5;      // it turns and rocks
  float ca = cos( a ), sa = sin( a ), cb = cos( b ), sb = sin( b );
  vec3 X = vec3( ca, 0.0, sa ), Y = vec3( - sa * cb, sb, ca * cb );
  vec3 Z = cross( X, Y ); nrm = X * nrm.x + Y * nrm.y + Z * nrm.z;
  return at + ( X * p.x + Y * p.y + Z * p.z ) * size;
}
`;
function buildLeaves(sim) {
  const AIR = ENVFX.air.count, N = AIR + sim.leaves.length;
  const geo = leafGeometry();
  const tile = new Float32Array(N), air = new Float32Array(4 * N).fill(-1);
  for (let i = 0; i < AIR; i++) { const r = (k) => { const v = Math.sin((i + 1) * (12.9898 + k * 78.233)) * 43758.5453; return v - Math.floor(v); }; air.set([r(1), r(2), r(3), (i + 0.5) / AIR], 4 * i); tile[i] = Math.floor(r(4) * ENVFX.leaf.tiles); }
  const aTile = new THREE.InstancedBufferAttribute(tile, 1); aTile.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTile', aTile); geo.setAttribute('aAir', new THREE.InstancedBufferAttribute(air, 4));
  const mat = new THREE.MeshStandardMaterial({ map: leafAtlas(), side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(mat, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, windUniforms, airUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + airGLSL())
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal ); vec3 pgLeafAt = pgLeaf( position, objectNormal );')
      .replace('#include <begin_vertex>', 'vec3 transformed = pgLeafAt;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x = ( aTile + vMapUv.x ) / ${TILES.toFixed(1)};\n#endif`);
  };
  mat.customProgramCacheKey = () => 'envfx-leaves';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.name = 'envfx-leaves'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const I = new THREE.Matrix4(); for (let i = 0; i < AIR; i++) mesh.setMatrixAt(i, I);
  return mesh;
}

// ---------------------------------------------------------------- 5c. fruit
function buildFruit(sim) {
  if (!sim.fruit.free.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }), sim.fruit.free.length);
  mesh.name = 'envfx-fruit'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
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
// tables: the market's fruit tables (fillmesh.js fruitTables);
// houses: loadHouses()' result ({ plan, kit, ... }) or null; veg: loadVegetation()'s result or null;
// wind: the shared wind (wind.js createWind()) that main.js updates each frame, or null (then one of our own, moved
// by the player's car alone); puff(x, y, z, opts): the game's dust puff, or null.
export function createEnvFx({ scene, track, heightAt, BASE, houses = null, veg = null, tables = [], wind = null, puff = null, seed = 1 }) {
  const ownWind = wind ? null : createWind();
  const W = wind || ownWind;
  // leafy trees round a spot, from the trees the vegetation layer has already worked out (no new placement work)
  const treesNear = veg && veg.stream && veg.kinds ? (x, y, r) => { if (track.under) return [];      // (in a tunnel: the trees stand on the hill)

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
  const sim = createEnvSim({ track, heightAt, houses, treesNear, tables, wind: W, windAt, puff, seed });
  const flags = buildFlags(sim, BASE), objects = [...flags], mids = sim.strings.map((st) => st.pts[st.pts.length >> 1]);
  const birds = buildBirds(sim), leaves = buildLeaves(sim), fruit = buildFruit(sim), rocks = ENVFX.rock.on ? buildRocks() : null;
  if (birds) objects.push(birds);
  objects.push(leaves); if (fruit) objects.push(fruit); if (rocks) objects.push(rocks);
  for (const o of objects) scene.add(o);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YZX'), V = new THREE.Vector3(), S = new THREE.Vector3();
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), cam = { x: 0, y: 0, z: 0, fx: 1, fy: 0 }, look = new THREE.Vector3(), tint = birds ? birds.instanceColor.array : null, AIR = ENVFX.air.count;
  const part = (attr, from, n) => { attr.clearUpdateRanges(); attr.addUpdateRange(from * attr.itemSize, n * attr.itemSize); attr.needsUpdate = true; };      // send only what changed
  const inView = (x, y, z) => frustum.containsPoint(V.set(x, z - BASE, -y));
  let ms = 0, sent = false;
  function update(dt, t, camera, car) {
    const t0 = performance.now();
    if (ownWind) updateWind(ownWind, Math.min(dt, 0.1), car ? [{ x: car.x, y: car.y, z: car.z, vx: car.vx, vy: car.vy, length: 4.5, width: 1.8 }] : []);
    camera.updateMatrixWorld();
    PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV);
    cam.x = camera.position.x; cam.y = -camera.position.z; cam.z = camera.position.y + BASE;
    camera.getWorldDirection(look); { const l = Math.hypot(look.x, look.z) || 1; cam.fx = look.x / l; cam.fy = -look.z / l; }
    sim.step(dt, cam, car || null, inView);
    // the flags are drawn only from where they can be seen, and cast shadows only close by (Dec 22: they were drawn from the whole map)
    if (flags.length) { let d = Infinity; for (const m of mids) d = Math.min(d, Math.hypot(m[0] - cam.x, m[1] - cam.y)); flags[0].visible = flags[1].visible = d < 420; flags[0].castShadow = d < 140; }
    // birds: pigeons, then the far birds
    if (birds) {
      const a = birds.geometry.attributes.aBird.array;
      let i = 0;
      const put = (b, sc, coat, k) => {
        const f = Math.abs(b.x - cam.x) + Math.abs(b.y - cam.y); if (f > 900) return;
        E.set(b.roll, b.yaw, b.pitch); Q.setFromEuler(E);
        M.compose(V.set(b.x, b.z - BASE, -b.y), Q, S.setScalar(sc)); birds.setMatrixAt(i, M);
        a[3 * i] = b.flap; a[3 * i + 1] = b.flapAmp; a[3 * i + 2] = b.fold || 0; const v = 0.85 + 0.3 * ((k * 0.6180339) % 1);
        tint[3 * i] = coat[0] * v; tint[3 * i + 1] = coat[1] * v; tint[3 * i + 2] = coat[2] * v; i++;
      };
      const PIGEON = [1, 1, 1.02]; sim.pigeons.forEach((b, k) => put(b, 1, PIGEON, k));
      sim.birds.forEach((b, k) => put(b, ENVFX.birds.scale, COAT.kite, k));
      for (const f of sim.flocks) if (f.on) f.birds.forEach((b, k) => put(b, b.scale, COAT[b.kind], k));
      for (const g of sim.flush.road) if (Math.abs(g.x - cam.x) + Math.abs(g.y - cam.y) < 260) g.birds.forEach((b, k) => { if (b.state !== GONE) put(b, b.scale, COAT[b.kind], k); });
      sim.flush.tree.birds.forEach((b, k) => { if (b.state !== GONE) put(b, b.scale, COAT.myna, k); });
      birds.count = i; part(birds.instanceMatrix, 0, i); part(birds.geometry.attributes.aBird, 0, i); part(birds.instanceColor, 0, i);
    }
    // leaves: the ones in the air under trees (the graphics card moves them), then the ones lying or flying now
    {
      const q = sim.camNear == null ? null : track.points[sim.camNear], U = airUniforms, box = ENVFX.air.box, want = Math.min(1, sim.trees / ENVFX.air.trees), w = windAt({ t: W.t, cars: [] }, cam.x, cam.y, cam.z);
      U.uAirAt.value.set(camera.position.x + cam.fx * ENVFX.air.ahead, (q ? Math.min(q.h - BASE, camera.position.y) : camera.position.y - 2) + box[1] / 2 - 1.5, camera.position.z - cam.fy * ENVFX.air.ahead, U.uAirAt.value.w + (want - U.uAirAt.value.w) * Math.min(1, dt * 1.2));
      U.uAirGone.value.x += w[0] * dt; U.uAirGone.value.z -= w[1] * dt;
      const a = leaves.geometry.attributes.aTile.array, near = ENVFX.leaf.far, fade = ENVFX.leaf.ahead - 2 - near;
      let i = AIR;
      for (const L of sim.leaves) {
        if (!L.live) continue;
        const d = Math.hypot(L.x - cam.x, L.y - cam.y), k = d > near ? 1 - (d - near) / fade : 1; if (k <= 0.02) continue;      // grows in far ahead
        if (L.flying) E.set(L.rx - Math.PI / 2, L.yaw, L.rz); else E.set(-Math.PI / 2 + 0.09 * Math.sin(L.k * 2.4), L.yaw, 0.09 * Math.sin(L.k * 5.1));
        Q.setFromEuler(E);
        M.compose(V.set(L.x, L.z - BASE + (L.flying ? 0 : 0.016), -L.y), Q, S.set(L.size * k, L.size * k, 1)); leaves.setMatrixAt(i, M);
        a[i] = L.tile; i++;
      }
      leaves.count = i;
      if (sent) { part(leaves.instanceMatrix, AIR, i - AIR); part(leaves.geometry.attributes.aTile, AIR, i - AIR); }
      else { leaves.instanceMatrix.needsUpdate = leaves.geometry.attributes.aTile.needsUpdate = true; sent = true; }
    }
    // fruit
    if (fruit) {
      let i = 0; const c = fruit.instanceColor.array;
      for (const f of sim.fruit.free) {
        if (!f.on) continue;
        E.set(f.ax, 0, f.ay); Q.setFromEuler(E);
        M.compose(V.set(f.x, f.z - BASE, -f.y), Q, S.setScalar(f.r)); fruit.setMatrixAt(i, M); c.set(f.col, 3 * i); i++;
      }
      fruit.count = i; fruit.visible = i > 0; if (i) { part(fruit.instanceMatrix, 0, i); part(fruit.instanceColor, 0, i); }
    }
    // rocks
    if (rocks) {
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
