// The effects' particles (game-map/vfx/PLAN.md sections 4-6): one small system of our own, three draws:
//   layer 0  soft puffs: tyre smoke, dust, mist, exhaust puffs, water rings (lit by the sun and sky, faded where they
//            meet the ground or a wall: "soft particles", NVIDIA 2007), drawn see-through over the picture
//   layer 1  bright bits added on top: sparks, flames, water drops (sparks and flames glow; drops are lit)
//   layer 2  small solid bits: thrown stones, crash bits (real little rocks and shards, lit and shadowed by the world)
// Moving them is plain maths on the CPU (a few thousand at most); drawing is one instanced quad per particle.
// With post-processing on, layers 0-1 are drawn into their own half-size picture and laid over the finished picture
// after motion blur (post.js), so a puff never takes the road's blur. Textures are drawn here on a canvas at start
// (no files, no licences).
// Coordinates in: physics style (x east, y north, z up, absolute heights). Drawn: three.js (x, y up, z = -north), y - BASE.
import { made } from './engine/made.js';
import * as THREE from 'three';
import { DIRECT } from './scenery.js';

export const PARTS = { maxSoft: 2600, maxBright: 1800, maxBits: 300, stretch: 0.035, soft: 0.6, nearFade: [0.6, 2.2] };

// ---------- the atlas: 4 variants across, 8 kinds down (64 px each) ----------
// rows: 0 smoke, 1 dust, 2 drop, 3 ring, 4 spark, 5 flame, 6 water sheet (torn strands), 7 fine mist
function noise2(seed) {
  const p = new Uint8Array(512); for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 256; i++) p[256 + i] = p[i];
  const g = (h, x, y) => ((h & 1) ? x : -x) + ((h & 2) ? y : -y);
  const f = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = f(xf), v = f(yf), a = p[X] + Y, b = p[X + 1] + Y;
    const l1 = g(p[a], xf, yf) + (g(p[b], xf - 1, yf) - g(p[a], xf, yf)) * u;
    const l2 = g(p[a + 1], xf, yf - 1) + (g(p[b + 1], xf - 1, yf - 1) - g(p[a + 1], xf, yf - 1)) * u;
    return l1 + (l2 - l1) * v;
  };
}
export function makeAtlasPixels(size = 64) {
  const W = size * 4, H = size * 8, px = new Uint8ClampedArray(W * H * 4);
  const put = (x, y, r, g, b, a) => { const k = (y * W + x) * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = a; };
  for (let v = 0; v < 4; v++) {
    const n = noise2(1234 + v * 77);
    const fbm = (x, y) => { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { s += a * n(x * f, y * f); a *= 0.5; f *= 2.03; } return s; };
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size * 2 - 1, y = (j + 0.5) / size * 2 - 1, r = Math.hypot(x, y);
      const ox = v * size + i;
      // smoke: a soft billowy puff, lighter on top (pseudo self-shadow), ragged edge
      { const e = fbm(x * 2.2 + 10, y * 2.2), d = Math.max(0, 1 - (r + e * 0.45) ** 2);
        const a = Math.pow(d, 1.4) * (0.75 + 0.5 * fbm(x * 4, y * 4 + 5));
        const shade = 0.72 + 0.28 * ((y + 1) / 2) + 0.12 * fbm(x * 3 + 3, y * 3);   // row 0 of the data is the bottom: y = +1 is the top
        put(ox, 0 * size + j, 255 * Math.min(1, shade), 255 * Math.min(1, shade), 255 * Math.min(1, shade), 255 * Math.max(0, Math.min(1, a))); }
      // dust: grainier, more broken
      { const e = fbm(x * 3 + 7, y * 3), d = Math.max(0, 1 - (r + e * 0.6) ** 2);
        const grain = 0.6 + 0.8 * Math.max(0, fbm(x * 9, y * 9 + 2));
        const a = Math.pow(d, 1.2) * grain * 0.85, shade = 0.78 + 0.22 * ((y + 1) / 2);
        put(ox, 1 * size + j, 255 * shade, 255 * shade, 255 * shade, 255 * Math.max(0, Math.min(1, a))); }
      // drop: a small bright bead
      { const a = Math.max(0, 1 - r * r) ** 2, hi = Math.max(0, 1 - Math.hypot(x + 0.3, y - 0.3) * 2.5);
        put(ox, 2 * size + j, 255 * (0.8 + 0.2 * hi), 255 * (0.85 + 0.15 * hi), 255, 255 * a); }
      // ring: a foam ring on the water
      { const k = Math.exp(-(((r - 0.7) / 0.13) ** 2)) * (0.6 + 0.6 * Math.max(0, fbm(x * 6, y * 6)));
        put(ox, 3 * size + j, 255, 255, 255, 255 * Math.min(1, k)); }
      // spark: a hot core streak (stretched along its flight by the shader)
      { const a = Math.exp(-((x / 0.35) ** 2) - ((y / 0.9) ** 2)), core = Math.exp(-((x / 0.15) ** 2) - ((y / 0.6) ** 2));
        put(ox, 4 * size + j, 255, 255 * (0.75 + 0.25 * core), 255 * (0.4 + 0.6 * core), 255 * Math.min(1, a)); }
      // water sheet: a thin fan torn into strands along its flight (texture y = the way it flies), see-through between
      // the strands, brightest at the torn edges (light catches the rims), holes punched through
      { const fan = Math.max(0, 1 - Math.abs(x) / (0.35 + 0.55 * (y + 1) / 2)) * Math.max(0, 1 - Math.abs(y) ** 3);
        const strands = 0.5 + 0.5 * Math.sin(x * 26 + 3 * fbm(x * 2, y * 0.6 + v) + v * 2.1);
        const tear = fbm(x * 5 + v * 3, y * 1.6);
        const a = fan * Math.pow(strands, 2.2) * Math.max(0, Math.min(1, (tear + 0.25) * 2.4)) * (0.6 + 0.4 * fbm(x * 12, y * 12));
        const rim = Math.min(1, Math.pow(strands, 6) * 1.5);
        put(ox, 6 * size + j, 255 * (0.82 + 0.18 * rim), 255 * (0.88 + 0.12 * rim), 255, 255 * Math.max(0, Math.min(1, a))); }
      // mist: fine, very soft, speckled
      { const d = Math.max(0, 1 - r * r), sp = 0.55 + 0.45 * Math.max(0, fbm(x * 14 + v, y * 14));
        put(ox, 7 * size + j, 255, 255, 255, 255 * Math.min(1, Math.pow(d, 1.8) * sp)); }
      // flame: a ragged flick
      { const e = fbm(x * 3, y * 3 + v), d = Math.max(0, 1 - (Math.hypot(x * 1.2, y * 0.8) + e * 0.5) ** 2);
        put(ox, 5 * size + j, 255, 255 * (0.55 + 0.45 * d), 255 * 0.25 * d, 255 * Math.min(1, d * 1.3)); }
    }
  }
  return { W, H, px };
}

// ---------- the moving part (no Three.js needed) ----------
export function createParticleCore() {
  const mk = (max) => ({ max, n: 0, p: [] });
  return { soft: mk(PARTS.maxSoft), bright: mk(PARTS.maxBright), bits: mk(PARTS.maxBits), seq: 0, dropped: 0 };
}
// p: { layer, tex, x, y, z, vx, vy, vz, size, grow, life, col, alpha, drag, buoy, gravity, wind, floor, bounce, killBelow, stretch, hot, flat }
export function spawn(core, p) {
  const L = p.layer === 2 ? core.bits : p.layer === 1 ? core.bright : core.soft;
  if (L.p.length >= L.max) {          // full: the oldest makes room (caps are never exceeded)
    let o = 0; for (let k = 1; k < L.p.length; k++) if (L.p[k].age / L.p[k].life > L.p[o].age / L.p[o].life) o = k;
    L.p[o] = L.p[L.p.length - 1]; L.p.pop(); core.dropped++;
  }
  const q = { tex: 0, vx: 0, vy: 0, vz: 0, size: 0.3, grow: 0, life: 1, col: [1, 1, 1], alpha: 1, drag: 0, buoy: 0, gravity: 0, wind: 0,
    bounce: 0, stretch: 0, hot: 0, flat: 0, ...p, age: 0, id: core.seq++ };
  q.floor = p.floor ?? (q.gravity ? q.z - 0.4 : -1e9);
  q.rot = ((q.id * 2.399) % 6.283); q.rotv = ((q.id % 7) - 3) * 0.12;
  q.variant = q.id % 4;
  L.p.push(q);
  return q;
}
// windAt(x, y, z) -> [east, north, up] m/s (wind.js), or null
export function stepParticles(core, dt, windAt) {
  for (const L of [core.soft, core.bright, core.bits]) {
    const P = L.p;
    for (let k = P.length - 1; k >= 0; k--) {
      const q = P[k];
      q.age += dt;
      if (q.age >= q.life || (q.killBelow != null && q.z < q.killBelow && q.vz < 0)) { P[k] = P[P.length - 1]; P.pop(); continue; }
      if (q.drag > 0) {                 // drag pulls the particle to the air's speed (the wind, a passing car's wake)
        let ax = 0, ay = 0, az = 0;
        if (q.wind && windAt) { const w = windAt(q.x, q.y, q.z); ax = w[0]; ay = w[1]; az = w[2]; }
        const k2 = 1 - Math.exp(-q.drag * dt);
        q.vx += (ax - q.vx) * k2; q.vy += (ay - q.vy) * k2; q.vz += (az - q.vz) * k2;
      }
      q.vz += (q.buoy - 9.81 * q.gravity) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.z < q.floor) {
        if (q.bounce > 0 && q.vz < -0.5) { q.z = q.floor; q.vz = -q.vz * q.bounce; q.vx *= 0.6; q.vy *= 0.6; }
        else { q.z = q.floor; q.vz = 0; q.vx *= 0.8; q.vy *= 0.8; }
      }
      q.rot += q.rotv * dt;
    }
  }
}
export function counts(core) { return { soft: core.soft.p.length, bright: core.bright.p.length, bits: core.bits.p.length, dropped: core.dropped }; }

// ---------- drawing ----------
const VERT = /* glsl */`
attribute vec3 iPos; attribute vec3 iVel; attribute float iSize; attribute vec4 iCol; attribute vec4 iMisc;
uniform vec3 camRight, camUp, sunDir; uniform float stretchK;
varying vec2 vUv; varying vec4 vCol; varying float vViewZ, vHot, vRow, vVar, vFwd;
void main() {
  vec2 c = position.xy;
  float cr = cos( iMisc.y ), sr = sin( iMisc.y );
  vec2 cc = vec2( c.x * cr - c.y * sr, c.x * sr + c.y * cr );
  float mode = iMisc.w;                       // 0 lit, 1 hot; +2 stretched along its flight
  vHot = mod( mode, 2.0 );
  vec3 wp;
  if ( iMisc.z > 0.5 ) wp = iPos + vec3( cc.x, 0.0, cc.y ) * iSize;            // lying flat (rings on the water)
  else if ( mode > 1.5 ) {
    float sp = length( iVel );
    vec3 ax = sp > 0.01 ? iVel / sp : camUp;
    vec3 side = normalize( cross( ax, cameraPosition - iPos ) + 1e-5 );
    wp = iPos + side * c.x * iSize + ax * c.y * ( iSize + sp * stretchK );
  } else wp = iPos + ( camRight * cc.x + camUp * cc.y ) * iSize;
  vec4 mv = viewMatrix * vec4( wp, 1.0 );
  vViewZ = - mv.z;
  gl_Position = projectionMatrix * mv;
  vUv = c + 0.5; vCol = iCol;
  vRow = floor( iMisc.x ); vVar = floor( fract( iMisc.x ) * 8.0 + 0.5 );
  vFwd = max( 0.0, dot( normalize( iPos - cameraPosition ), sunDir ) );      // looking towards the sun through it
}`;
const FRAG = /* glsl */`
uniform sampler2D tAtlas, tDepth; uniform vec2 resolution; uniform float near, far, softOn, addLayer, softDist, nearA, nearB;
uniform vec3 sunRad, skyRad;
varying vec2 vUv; varying vec4 vCol; varying float vViewZ, vHot, vRow, vVar, vFwd;
float viewZ( float d ) { return ( near * far ) / ( ( far - near ) * d - far ); }
void main() {
  vec4 t = texture2D( tAtlas, vec2( ( vVar + vUv.x ) / 4.0, ( vRow + clamp( vUv.y, 0.01, 0.99 ) ) / 8.0 ) );
  float a = t.a * vCol.a;
  if ( softOn > 0.5 ) {
    float sceneZ = - viewZ( texture2D( tDepth, gl_FragCoord.xy / resolution ).r );
    a *= clamp( ( sceneZ - vViewZ ) / softDist, 0.0, 1.0 );                   // fades out where it meets the ground, gone behind things
  }
  a *= smoothstep( nearA, nearB, vViewZ );                                     // and right at the camera
  if ( a < 0.002 ) discard;
  float fwdK = ( vRow > 5.5 || ( vRow > 1.5 && vRow < 2.5 ) ) ? 2.6 : 0.9;          // water lets the sun through: bright against it
  vec3 rgb = vHot > 0.5 ? vCol.rgb * t.rgb : vCol.rgb * t.rgb * ( sunRad * ( 0.5 + fwdK * pow( vFwd, 4.0 ) ) + skyRad );
${DIRECT ? `  #ifdef TONE_MAPPING
  rgb = linearToOutputTexel( vec4( toneMapping( rgb ), 1.0 ) ).rgb;          // (drawn straight on the screen: the film look here, before it is thinned)
  #endif
` : ''}  gl_FragColor = vec4( rgb * a, addLayer > 0.5 ? 0.0 : a );
}`;

export function createParticles({ BASE }) {
  const core = createParticleCore();
  const scene = new THREE.Scene();          // drawn on its own (post.js), not with the world
  const A = made('particles.atlas', () => makeAtlasPixels(64));
  const atlas = new THREE.DataTexture(A.px, A.W, A.H, THREE.RGBAFormat);
  atlas.flipY = false; atlas.needsUpdate = true; atlas.magFilter = THREE.LinearFilter; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.generateMipmaps = true;
  const uniforms = {
    tAtlas: { value: atlas }, tDepth: { value: null }, resolution: { value: new THREE.Vector2(1, 1) },
    near: { value: 0.1 }, far: { value: 1000 }, softOn: { value: 0 }, addLayer: { value: 0 }, softDist: { value: PARTS.soft },
    nearA: { value: PARTS.nearFade[0] }, nearB: { value: PARTS.nearFade[1] },
    camRight: { value: new THREE.Vector3() }, camUp: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunRad: { value: new THREE.Color(1, 1, 1) }, skyRad: { value: new THREE.Color(0.3, 0.3, 0.3) }, stretchK: { value: PARTS.stretch },
  };
  function layer(max, add) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
    const at = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    const attrs = { pos: at('iPos', 3), vel: at('iVel', 3), size: at('iSize', 1), col: at('iCol', 4), misc: at('iMisc', 4) };
    g.instanceCount = 0;
    const u = { ...uniforms, addLayer: { value: add ? 1 : 0 } };
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, depthTest: DIRECT,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: DIRECT });      // (straight on the screen: hidden by what stands in front, with no depth picture to read)
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = add ? 2 : 1;
    mesh.name = add ? 'fx-bright' : 'fx-soft';
    scene.add(mesh);
    return { g, m, attrs, mesh };
  }
  const soft = layer(PARTS.maxSoft, false), bright = layer(PARTS.maxBright, true);
  // solid bits: real little stones and shards in the world scene
  // a broken, uneven little stone (not a smooth ball): an icosahedron with its corners pushed in and out, then each
  // stone squashed and turned its own way; the road's own stone photo texture on it, tinted per stone
  const bitGeo = new THREE.IcosahedronGeometry(1, 1);
  { const P = bitGeo.getAttribute('position'), v = new THREE.Vector3(), key = (x) => Math.round(x * 1000);
    const bump = new Map();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k);
      const id = `${key(v.x)},${key(v.y)},${key(v.z)}`;
      if (!bump.has(id)) bump.set(id, 0.62 + 0.55 * Math.abs(Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7) * 43.7 % 1));
      v.multiplyScalar(bump.get(id)); v.y *= 0.62;      // flatter than tall, as gravel is
      P.setXYZ(k, v.x, v.y, v.z);
    }
    bitGeo.computeVertexNormals(); }
  const bitMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true });
  new THREE.TextureLoader().load('./road/stones_albedo.png', (t) => { t.colorSpace = THREE.SRGBColorSpace; bitMat.map = t; bitMat.needsUpdate = true; });
  const bits = new THREE.InstancedMesh(bitGeo, bitMat, PARTS.maxBits);
  bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bits.count = 0; bits.frustumCulled = false; bits.castShadow = false; bits.receiveShadow = true;
  bits.name = 'fx-bits';
  bits.setColorAt(0, new THREE.Color(1, 1, 1));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

  function fill(L, lay) {
    const P = L.p, a = lay.attrs;
    let n = 0;
    for (const q of P) {
      const f = q.age / q.life;
      const size = q.size + q.grow * q.age;
      let alpha = q.alpha;
      if (q.hot) alpha *= 1 - f * f;                                  // sparks and flames cool and go
      else alpha *= Math.min(1, q.age / 0.12) * (1 - f) * (1 - f * 0.3);   // puffs swell in, thin out
      a.pos.array.set([q.x, q.z - BASE, -q.y], n * 3);
      a.vel.array.set([q.vx, q.vz, -q.vy], n * 3);
      a.size.array[n] = size;
      const cool = q.hot ? 1 - 0.6 * f : 1;                           // hot things redden as they cool
      a.col.array.set([q.col[0] * cool, q.col[1] * cool * cool, q.col[2] * cool * cool * cool, alpha], n * 4);
      a.misc.array.set([q.tex + q.variant / 8, q.rot, q.flat, (q.hot ? 1 : 0) + (q.stretch ? 2 : 0)], n * 4);
      n++;
    }
    for (const k of Object.values(a)) { k.needsUpdate = true; k.clearUpdateRanges(); k.addUpdateRange(0, n * k.itemSize); }
    lay.g.instanceCount = n;
  }
  function update(dt, windAt, camera, light) {
    stepParticles(core, dt, windAt);
    fill(core.soft, soft); fill(core.bright, bright);
    let n = 0;
    for (const q of core.bits.p) {
      const s = q.size;
      E.set(q.rot * 3, q.rot * 2, q.rot); Q.setFromEuler(E);
      const f = q.age / q.life, sink = q.stone && q.z <= q.floor + 0.002 ? Math.min(1, f * 1.5) : 0;   // a landed stone settles into the gravel
      const k = q.stone ? 1 - 0.85 * sink : 1;
      M.compose(V.set(q.x, q.z - BASE + s * 0.4 - sink * s, -q.y), Q, S.set(s * k, s * (q.glass ? 0.25 : 0.8) * k, s * (q.glass ? 1 : 0.9) * k));
      bits.setMatrixAt(n, M); bits.setColorAt(n, C.setRGB(q.col[0], q.col[1], q.col[2]));
      if (q.glass) q.rotv = q.z > q.floor + 0.01 ? q.rotv : 0;
      n++;
    }
    bits.count = n; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    // camera axes and light for the shader
    camera.updateMatrixWorld();
    uniforms.camRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    uniforms.camUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    uniforms.near.value = camera.near; uniforms.far.value = camera.far;
    if (light && light.sun) {
      const d = light.state.dir;
      uniforms.sunDir.value.set(d[0], d[1], d[2]).normalize();
      const I = light.sun.intensity * Math.max(0, d[1] > 0 ? 1 : 0);
      // a white surface facing the sun: I / pi (three's Lambert); the sky on open ground about skyShare of the sun's
      uniforms.sunRad.value.copy(light.sun.color).multiplyScalar(I / Math.PI * 0.55);
      uniforms.skyRad.value.setRGB(0.72, 0.8, 1.0).multiplyScalar(I * 0.25 * Math.max(0.2, d[1]) / Math.PI * 1.4); if (light.skyRad) uniforms.skyRad.value.setRGB(...light.skyRad);      // (a grey sky, dusk and night: climate/flow.js)
    }
  }
  // post.js: draw layers 0-1 into its own picture, soft against the scene's depth
  function setTarget({ depth, width, height, softOn }) {
    for (const lay of [soft, bright]) {
      lay.m.uniforms.tDepth.value = depth; lay.m.uniforms.softOn.value = softOn ? 1 : 0;
      lay.m.uniforms.resolution.value.set(width, height);
      lay.m.depthTest = !softOn;            // without the post picture: the ordinary depth test
    }
  }
  return {
    core, scene, bits, update, setTarget,
    spawn: (p) => spawn(core, p),
    counts: () => counts(core),
  };
}
