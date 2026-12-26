// The traffic as it is drawn (Dec 25): light copies of our own cars (cars/<id>_traffic.bin, tools/traffic/make_cars.mjs) in three sizes, each model and size one instanced draw, all with one material: every
// point carries what it is (paint, glass, trim, a lamp, the plate) and how much sky it sees, so there is not a picture among them but the plates. Where they are and what they do is traffic.js.
// Two small sizes throw the shadows. The files are fetched after the game is on the road, or when the first mission with traffic starts.
// The other players' cars (friends.js) are drawn by a second one of these: its models are places in the room ('p0' to 'p6'), each with whatever car sits in it (load), in any paint, with the driver's name on its plate, and they may lie on their side.
import * as THREE from 'three';
import { inflateBrowser } from './pngread.js';
import { Copies, shadowCopies } from './cull.js';
import { breathe } from './engine/breath.js';
import { COLOURS, PLATES } from './traffic.js';

export const DRAWN = { near: 26, middle: 90, most: 14, fine: 14, glow: { off: 0.03, day: 1.1, night: 7, tail: 1.2, brake: 3.4, blink: 3.6 }, shrink: 0.022 };      // m: the finest shape up to near, the plain one from middle on; m the shadow's shape lies inside the body's
export function readTraffic(u8) {      // the unpacked file -> the wheels' middles and the three shapes
  const D = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); if (D.getUint32(0, false) !== 0x50475443) throw new Error('not a traffic car');
  const n = D.getUint32(4, true), mids = [0, 1, 2, 3].map((i) => [0, 4, 8].map((k) => D.getFloat32(8 + 12 * i + k, true))), half = [56, 60, 64].map((o) => D.getFloat32(o, true)), sizes = []; let o = 68;
  for (let s = 0; s < n; s++) {
    const nv = D.getUint32(o, true), nt = D.getUint32(o + 4, true); o += 8; const P = new Float32Array(3 * nv), N = new Int8Array(4 * nv), A = new Uint8Array(4 * nv), C = new Uint8Array(4 * nv), I = new Uint16Array(3 * nt);
    for (let i = 0; i < nv; i++, o += 16) { for (let k = 0; k < 3; k++) { P[3 * i + k] = D.getInt16(o + 2 * k, true) / 5e3; N[4 * i + k] = D.getInt8(o + 8 + k); C[4 * i + k] = u8[o + 12 + k]; } A[4 * i] = u8[o + 6]; A[4 * i + 1] = u8[o + 7]; A[4 * i + 2] = u8[o + 11]; }
    for (let i = 0; i < I.length; i++, o += 2) I[i] = D.getUint16(o, true); sizes.push({ P, N, A, C, I });
  }
  return { mids, half, sizes };
}
function shapeOf({ P, N, A, C, I }) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('tcWhat', new THREE.BufferAttribute(A, 4)); g.setAttribute('tcCol', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
// (a plainer shape than the one that is seen would stick through its panels here and there and darken them: it lies a little inside. All its columns stay, or three.js would build the paint's shader once more for it)
function shadeOf({ P, N, A, C, I }) { const Q = P.slice(); for (let i = 0; i < Q.length / 3; i++) if (!A[4 * i + 2]) for (let k = 0; k < 3; k++) Q[3 * i + k] -= N[4 * i + k] / 127 * DRAWN.shrink; const g = shapeOf({ P: Q, N, A, C, I }); g.computeBoundingSphere(); return g; }
const NONE = { P: new Float32Array(9), N: new Int8Array(12), A: new Uint8Array(12), C: new Uint8Array(12), I: new Uint16Array(3) };

// the plates: private cars there wear red ones, white letters, the zone and the lot over the number. Made-up ones
function plates() {
  const W = 256, H = 64, c = document.createElement('canvas'); c.width = 2 * W; c.height = PLATES / 2 * H; const g = c.getContext('2d'), dev = (n) => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]), kinds = ['च', 'प', 'च', 'ज', 'च', 'प', 'ज', 'च'];
  const plate = (k, words, size = 34) => { const x = (k % 2) * W, y = Math.floor(k / 2) * H, d = 1; g.fillStyle = '#a3131a'; g.fillRect(x, y, W, H); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, W - 10, H - 10); g.fillStyle = '#f2efe8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + size + 'px "Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Mangal", system-ui, sans-serif'; g.fillText(words, x + W / 2, y + H / 2 + d, W - 24); };
  for (let k = 0; k < PLATES; k++) plate(k, `बा ${dev(31 + 7 * k)} ${kinds[k]} ${dev(1207 + 1093 * k)}`);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.plate = (k, words) => { plate(k, words, 40); t.needsUpdate = true; }; return t;
}
const VERT = `
attribute vec4 tcWhat, tcCol, tcPaint, tcMove; flat varying vec4 vTcA; varying vec4 vTcC; flat varying vec4 vTcP; flat varying float vTcPlate; uniform vec3 tcMids[ 32 ]; varying vec3 vTcAt;
mat2 tcTurn( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }`;
// (tcMove: how far the wheels have turned, how the front ones are steered, the model + 8 x the plate, the lamps as bits + how much of it shows)
const WHEELS = (p, n) => `{ int w = int( tcWhat.z + 0.5 ); if ( w > 0 ) { vec3 m = tcMids[ int( mod( tcMove.z, 8.0 ) + 0.5 ) * 4 + w - 1 ]; mat2 R = tcTurn( tcMove.x ), Q = tcTurn( - tcMove.y );
    ${p ? `${p} -= m; ${p}.xy = R * ${p}.xy; if ( w < 3 ) ${p}.xz = Q * ${p}.xz; ${p} += m;` : ''} ${n ? `${n}.xy = R * ${n}.xy; if ( w < 3 ) ${n}.xz = Q * ${n}.xz;` : ''} } }`;
function paintwork(U) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 }); m.name = 'traffic'; m.defines.WL_GLOSS = '';
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${WHEELS('', 'objectNormal')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WHEELS('transformed', '')}\n vTcA = vec4( tcWhat.x / 255.0, tcWhat.y, mod( tcMove.w, 1.0 ), floor( tcMove.w ) ); vTcC = vec4( tcCol.rgb, tcWhat.x / 255.0 ); vTcP = tcPaint; vTcPlate = floor( tcMove.z / 8.0 ); vTcAt = position;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
flat varying vec4 vTcA; varying vec4 vTcC; flat varying vec4 vTcP; flat varying float vTcPlate; varying vec3 vTcAt; uniform sampler2D tcPlates; uniform vec4 tcGlow; uniform vec2 tcMore; float tcRough, tcMetal, tcCoat; vec3 tcLight;
bool tcIs( float k ) { return abs( vTcA.y - k ) < 0.5; } bool tcOn( float b ) { return mod( floor( vTcA.w / b ), 2.0 ) > 0.5; }
vec3 tcLin( vec3 c ) { return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) ); }`)
      .replace('#include <map_fragment>', `
  if ( vTcA.z > 0.01 && vTcA.z < 0.97 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > vTcA.z ) discard;
  vec3 tcC = tcLin( vTcC.rgb ); tcRough = 0.75; tcMetal = 0.0; tcCoat = 0.0; tcLight = vec3( 0.0 ); float tcDust = 1.0 - smoothstep( 0.1, 0.75, vTcAt.y );
  if ( tcIs( 0.0 ) ) { float f = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); tcC = vTcP.rgb * mix( 1.0, 0.55 + 0.75 * f * f, vTcP.a ); tcRough = mix( 0.55, 0.42, vTcP.a ); tcMetal = 0.35 * vTcP.a; tcCoat = 1.0 - 0.6 * tcDust; }
  else if ( tcIs( 1.0 ) ) { tcC = vec3( 0.006, 0.008, 0.008 ); tcRough = 1.0; tcCoat = 1.0; tcDust *= 0.3; }
  else if ( tcIs( 3.0 ) ) { tcRough = 0.35; tcCoat = 0.7; }
  else if ( tcIs( 4.0 ) ) { tcC *= 0.9; tcRough = 0.38; tcMetal = 0.85; }
  else if ( tcIs( 5.0 ) ) { tcRough = 0.9; tcDust = 0.55; }
  else if ( tcIs( 6.0 ) ) { tcC = vec3( 0.6, 0.62, 0.65 ) * ( 0.45 + 0.55 * step( 0.0, sin( vTcAt.z * 260.0 ) ) ); tcRough = 0.25; tcMetal = 0.5; tcCoat = 1.0; tcDust *= 0.4; tcLight = vec3( 1.0, 0.97, 0.9 ) * tcGlow.x; }
  else if ( tcIs( 7.0 ) || tcIs( 8.0 ) ) { float rows = 0.5 + 0.5 * sin( vTcAt.y * 170.0 ), cells = 0.5 + 0.5 * sin( vTcAt.z * 190.0 ), lens = mix( 0.42, 1.0, smoothstep( 0.1, 0.7, rows ) ) * ( 0.7 + 0.3 * cells ) * smoothstep( 0.1, 0.7, vTcC.a ); tcC = vec3( 0.16, 0.004, 0.006 ) * ( 0.35 + 0.65 * lens ); tcRough = 0.4; tcCoat = 1.0; tcDust *= 0.4; tcLight = vec3( 1.0, 0.012, 0.008 ) * ( 0.12 + 0.88 * lens ) * ( tcOn( 1.0 ) ? tcGlow.z : tcIs( 7.0 ) ? tcGlow.y : 0.0 ); }
  else if ( tcIs( 9.0 ) || tcIs( 10.0 ) ) { tcC = vec3( 0.42, 0.16, 0.03 ); tcRough = 0.3; tcCoat = 1.0; tcLight = vec3( 1.0, 0.36, 0.03 ) * ( tcOn( tcIs( 9.0 ) ? 2.0 : 4.0 ) ? tcGlow.w : 0.0 ); }
  else if ( tcIs( 11.0 ) ) { vec2 q = vec2( mod( vTcPlate, 2.0 ), floor( vTcPlate / 2.0 ) ), e = clamp( vTcC.rg, 0.01, 0.99 ); tcC = texture2D( tcPlates, vec2( ( q.x + e.x ) * 0.5, 1.0 - ( q.y + 1.0 - e.y ) / ${(PLATES / 2).toFixed(1)} ) ).rgb; tcRough = 0.45; tcDust *= 0.5; }
  tcDust *= tcIs( 5.0 ) ? 0.34 : 0.2; tcC = mix( tcC, vec3( 0.26, 0.205, 0.145 ), tcDust ); tcRough = mix( tcRough, 0.92, tcDust ); tcMetal *= 1.0 - tcDust;      // (the road's dust, low on it)
  diffuseColor.rgb = tcC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tcRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tcMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = tcOn( 8.0 ) ? vec3( 0.0 ) : tcLight * tcMore.x;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat = tcCoat * smoothstep( 0.05, 0.6, vTcC.a ); if ( tcCoat > 0.35 && ( tcIs( 0.0 ) || tcIs( 1.0 ) ) ) { float k = tcMetal / 0.35; material.specularColor *= k; material.specularColorBlended *= k; material.specularF90 *= k; }      // (under the clear coat a plain paint has no shine of its own: two of them made it chalky)')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float a = vTcC.a, s = a * a; reflectedLight.indirectDiffuse *= a; reflectedLight.directDiffuse *= smoothstep( 0.0, 0.3, a ); reflectedLight.indirectSpecular *= s; clearcoatSpecularIndirect *= s; }`);
  };
  m.customProgramCacheKey = () => 'peregrine-traffic-1'; return m;
}
// name: of what hangs in the scene; most: how many of one model are drawn at once
export function createTrafficCars({ scene, camera, base, models, post = null, dir = './cars/', name = 'traffic', most = DRAWN.most }) {
  const U = { tcMids: { value: Array.from({ length: 32 }, () => new THREE.Vector3()) }, tcPlates: { value: plates() }, tcGlow: { value: new THREE.Vector4() }, tcMore: { value: new THREE.Vector2(1, 0) } }, mat = paintwork(U), stub = shapeOf(NONE), root = new THREE.Group(); root.name = name; scene.add(root);
  const M = new THREE.Matrix4(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), Z = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), n = most, inst = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const paint = COLOURS.map(([c]) => new THREE.Color(c)), byHex = new Map(COLOURS.map(([c], i) => [c, paint[i]])), kinds = {}; let time = 0;
  // the patch of dark under each, where the sky doesn't reach (as carlook.js does it for your car): one picture for all of them, stretched to their size
  const under = (() => { const W = 32, H = 64, d = new Uint8Array(4 * W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = Math.abs((j + 0.5) / H * 2 - 1) * 1.16, z = Math.abs((i + 0.5) / W * 2 - 1) * 1.3, bx = Math.max(0, x - 0.8), bz = Math.max(0, z - 0.72), v = 255 * (1 - 0.72 * Math.exp(-((bx / 0.16) ** 2) - ((bz / 0.2) ** 2))); d.set([v, v, v, 255], 4 * (j * W + i)); } const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), n); m.name = 'fx-traffic-under'; m.count = 0; m.frustumCulled = false; m.renderOrder = -2; root.add(m); return m; })();
  models.forEach((id, k) => {
    const K = kinds[id] = { k, ready: false, half: [2.2, 0.9], meshes: [], shades: [], copies: new Copies({ mat: new Float32Array(16 * n), ball: { center: new THREE.Vector3(0, 0.6, 0), radius: 2.7 } }) };
    // (3 and 4: the two finer sizes once more, for those that go your way: the smoothing and the blur take them as they take your own car, which stays put in the picture. Taken for a piece of the road they would smear)
    for (let s = 0; s < (post ? 5 : 3); s++) { const g = shapeOf(NONE), a = { tcPaint: inst(4), tcMove: inst(4) }; for (const q in a) g.setAttribute(q, a[q]); const m = new THREE.InstancedMesh(g, mat, n); m.name = `traffic-${id}-${s}`; m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); if (s > 2) post.attachGhost(m); K.meshes.push({ m, a }); }
    K.shades = shadowCopies(K.copies, [[shadeOf(NONE), mat]], { far: [[shadeOf(NONE), mat]], scene, camera, name: 'traffic-shadow', second: 0 });
  });
  // file: another one than its own, which may change while the game runs (what sits in a place of the room)
  async function load(id, file = `${id}_traffic`) {
    const K = kinds[id]; if (!K || (K.ready && K.file === file)) return true; if (K.coming && K.file === file) return K.coming; K.file = file;
    return K.coming = (async () => { try {
      const r = await fetch(`${dir}${file}.bin`); if (!r.ok) throw new Error(r.status); const T = readTraffic(await inflateBrowser(new Uint8Array(await r.arrayBuffer()))); await breathe(); if (K.file !== file) return false;
      T.mids.forEach((v, i) => U.tcMids.value[4 * K.k + i].set(...v)); K.half = T.half;
      for (let s = 0; s < K.meshes.length; s++) { if (K.file !== file) return false; const g = shapeOf(T.sizes[s % 3]), { m, a } = K.meshes[s]; for (const q in a) g.setAttribute(q, a[q]); m.geometry.dispose(); m.geometry = g; await breathe(); }
      K.shades.forEach((m, i) => { m.geometry.dispose(); m.geometry = shadeOf(T.sizes[i ? 2 : 1]); }); K.ready = true; return true;
    } catch (e) { console.warn('no traffic car', id, e); if (K.file === file) K.coming = null; return false; } })();
  }
  const S = {
    root, kinds, load, plate: (k, words) => U.tcPlates.value.userData.plate(k, words), get here() { return models.filter((id) => kinds[id].ready); },
    async loadAll(not = null) { for (const id of models) if (id !== not) { await load(id); await breathe(); } },
    // T: the traffic (traffic.js); back: seconds between its last step and this picture; dark: 0 by day, 1 in the dark
    update(T, dt, { back = 0, dark = 0, me = null } = {}) {
      time += dt; const L = T ? T.cars : [], blink = time % 0.72 < 0.38, G = DRAWN.glow; let any = false; for (const id in kinds) { kinds[id].copies.count = 0; for (const q of kinds[id].meshes) q.m.count = 0; } under.count = 0;
      if (L.length) { camera.getWorldPosition(eye); camera.getWorldDirection(look); U.tcGlow.value.set(G.day + (G.night - G.day) * dark, G.off + G.tail * dark, G.brake * 0.35 + G.brake * 0.65 * (1 - dark), G.blink); }
      for (const c of L) { const K = kinds[c.model]; if (!K || !K.ready || c.z == null || c.show < 0.02 || K.copies.count >= n) continue; any = true;
        const co = Math.cos(c.yaw), si = Math.sin(c.yaw), x = c.x - (c.vx * co - c.vy * si) * back, y = c.y - (c.vx * si + c.vy * co) * back; up.set(c.up[0], 1, -c.up[1]).normalize(); fwd.set(co, 0, -si); fwd.addScaledVector(up, -fwd.dot(up)).normalize(); side.crossVectors(fwd, up);
        M.makeBasis(fwd, up, side); M.setPosition(x, c.z - base, -y); const e = K.half; if (under.count < n) { const A = under.instanceMatrix.array, o = 16 * under.count++, m = M.elements; for (let k = 0; k < 16; k++) A[o + k] = m[k] * (k < 4 ? e[0] * 1.16 : k < 8 ? 1 : k < 12 ? e[1] * 1.3 : 1); A[o + 13] += 0.02; }
        if (Math.abs(c.pitch) > 1e-4) { fwd.addScaledVector(up, c.pitch).normalize(); up.crossVectors(side, fwd); M.makeBasis(fwd, up, side); M.setPosition(x, c.z - base, -y); }
        const over = (c.lean || 0) + (c.roll || 0);      // (a player's car leans out of a turn, and may lie on its side or its roof: it turns about its middle of gravity, as main.js places yours)
        if (over || c.lift) { const Cr = Math.cos(over), Sr = Math.sin(over), cr = Math.cos(c.roll || 0), sr = Math.sin(c.roll || 0), h = c.high || 0, u = h * (1 - cr) + (c.lift || 0), w = -h * sr; M.set(fwd.x, up.x * Cr + side.x * Sr, side.x * Cr - up.x * Sr, x + up.x * u + side.x * w, fwd.y, up.y * Cr + side.y * Sr, side.y * Cr - up.y * Sr, c.z - base + up.y * u + side.y * w, fwd.z, up.z * Cr + side.z * Sr, side.z * Cr - up.z * Sr, -y + up.z * u + side.z * w, 0, 0, 0, 1); }
        const dx = x - eye.x, dz = -y - eye.z, dy = c.z - base - eye.y, d = Math.hypot(dx, dy, dz), behind = dx * look.x + dy * look.y + dz * look.z < -4, size = d < DRAWN.near && !behind ? 0 : d < DRAWN.middle && !(behind && d > DRAWN.near) ? 1 : 2, along = post && me && size < 2 && me.v > 4 && c.v > 0.35 * me.v && Math.cos(c.yaw - me.yaw) > 0.7, { m, a } = K.meshes[along ? size + 3 : size], i = m.count++, lamps = (c.brake ? 1 : 0) + (blink && (c.blink === 1 || c.blink === 2) ? 2 : 0) + (blink && (c.blink === -1 || c.blink === 2) ? 4 : 0) + (c.road === 'parked' ? 8 : 0), p = c.paint || byHex.get(c.colour) || paint[0];
        M.toArray(m.instanceMatrix.array, 16 * i); a.tcPaint.array.set([p.r, p.g, p.b, c.flake], 4 * i); a.tcMove.array.set([-(c.spin % (2 * Math.PI)), c.steer, K.k + 8 * c.plate, lamps + (c.show > 0.98 ? 0 : Math.max(0.02, c.show))], 4 * i); K.copies.add(M);
      }
      if (any || S.was) { for (const id in kinds) { const K = kinds[id]; K.copies.changed(); for (const { m, a } of K.meshes) if (m.count) { m.instanceMatrix.needsUpdate = a.tcPaint.needsUpdate = a.tcMove.needsUpdate = true; } } under.instanceMatrix.needsUpdate = true; } S.was = any;
    },
  };
  return S;
}
