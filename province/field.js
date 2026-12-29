// What grows close to the eye (Dec 29): the rice of October, standing in its plots to the hip, and the grass and weeds on the banks, beside the streets and round the houses. Two grids of clumps move
// with the camera, made by the graphics card alone from the ground's own paint (paint.js): where it paints a field, a field stands. The same way as the first world's grass (grass.js).
import * as THREE from 'three';
import { S as SCENE, PAINT_LITE } from '../scenery.js';
import { keepLeaves } from '../leafcut.js';
import { PLOTS, RINGS } from './paint.js';
import { C } from '../sky.js';
import { CROPS } from '../climate/season.js';
import { SEASON, v3 } from './season.js';

function clump(cards) { const pos = [], uv = [], nrm = [], idx = []; for (let c = 0; c < cards; c++) { const a = c * Math.PI / cards, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5, b = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push((u * 2 - 1) * dx, v, (u * 2 - 1) * dz); uv.push(u, v); nrm.push(0, 1, 0); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } return { pos, uv, nrm, idx }; }
const VERT = (rice) => `
  vec2 cellW = floor( cameraPosition.xz / pfGrid.x ) + pgCell, r2 = vec2( pvH( cellW ), pvH( cellW + 17.3 ) ), xz = ( cellW + 0.12 + 0.76 * r2 ) * pfGrid.x, g = vec2( xz.x, - xz.y ); float dist = length( xz - cameraPosition.xz ), on = 1.0;
  on *= step( max( abs( g.x - pvRing[ 0 ].x ), abs( g.y - pvRing[ 0 ].y ) ), pvRing[ 0 ].z - 1.0 );
  vec2 hp = g * 2.0; ivec2 hi = ivec2( floor( hp ) ), sz = textureSize( pfHigh, 0 ); vec2 hf = fract( hp ); 
  #define PF_H( a, b ) texelFetch( pfHigh, ( ( hi + ivec2( a, b ) ) % sz + sz ) % sz, 0 ).r
  float y0 = mix( mix( PF_H( 0, 0 ), PF_H( 1, 0 ), hf.x ), mix( PF_H( 0, 1 ), PF_H( 1, 1 ), hf.x ), hf.y );
  vec3 mu = vec3( g * pvRing[ 0 ].w, 0.0 ); vec4 A = textureLod( pvMapA, mu, 0.0 ), B = textureLod( pvMapB, mu, 0.0 ); float street = A.r * 16.0 - 8.0, house = A.b * 6.0, kerb = A.a * 12.0, kind, tone, bank; pvPlot( g, kind, tone, bank );
  float n1 = pvNo( g * 0.37 + 3.0 ), n3 = pvNo( g * 0.045 + 9.0 ), q = pvH( cellW + 7.7 ), built = clamp( B.r + 0.18 * ( n1 - 0.5 ), 0.0, 1.0 ) * ( 1.0 - step( 11.0, kerb ) * step( kerb, 11.65 ) ), crop = B.b * ( 1.0 - smoothstep( 0.35, 0.7, built ) ), field = step( 0.45, crop ) * step( kind, 0.80 ) * step( 0.55, bank ), size, high; vec3 tint;
  float fade = ( pfGrid.z <= 0.0 ? 1.0 : smoothstep( pfGrid.z - 4.0, pfGrid.z, dist ) ) * ( 1.0 - smoothstep( pfGrid.w * 0.78, pfGrid.w, dist ) ); on *= smoothstep( 0.1, 0.35, street ) * step( 0.25, kerb ) * smoothstep( 0.05, 0.4, house );
  ${rice ? `
  ${C('PgPlot plot = pgPlot( kind, tone, n3 ); field = step( 0.45, crop ) * step( kind, 0.92 ) * step( 0.55, bank ) * step( 0.03, plot.high ) * step( 0.12 + 0.6 * ( 1.0 - smoothstep( 0.0, 0.35, plot.high ) ), q + 0.12 );')} on *= field; size = pfGrid.y * ( 0.92 + 0.25 * r2.x ); high = ( 0.96 + 0.14 * n1 + 0.10 * ( q - 0.5 ) ) * mix( 0.86, 1.05, tone ); tint = pvRipe( tone + 0.25 * ( n3 - 0.5 ) ) * vec3( 0.86, 0.92, 0.9 ) * ( 0.86 + 0.28 * q );${C(' high *= plot.high; size *= mix( 0.45, 1.0, smoothstep( 0.0, 0.7, plot.high ) ); tint = plot.tint * vec3( 0.86, 0.92, 0.9 ) * ( 0.86 + 0.28 * q );')}
  vMapUv = vec2( uv.x, uv.y );` : `
  float grassy = 1.0 - max( field, built * smoothstep( 0.22, 0.50, 0.55 * n1 + 0.45 * n3 + 0.25 * built ) ), dry = smoothstep( 5.0, 0.5, street ) * ( 1.0 - smoothstep( 0.0, 0.5, crop ) ), pick = pvH( cellW + 3.1 ), wild = smoothstep( 0.42, 0.7, pvNo( g / 6.3 + 21.0 ) ); grassy *= 1.0 - 0.75 * B.a; grassy *= mix( 1.0, 0.8, B.g );
  grassy *= smoothstep( 0.18, 0.62, 0.5 * pvNo( g / 2.1 + 8.0 ) + 0.3 * n1 + 0.35 * grassy ); on *= step( pick, grassy ); float tile = q < 0.36 ? 0.0 : q < 0.66 ? 5.0 : q < 0.80 ? 1.0 : q < 0.93 ? 7.0 : 6.0, bank_ = step( 0.45, crop ) * ( 1.0 - step( 0.55, bank ) ); size = pfGrid.y * mix( 0.36, 0.66, wild ) * ( 0.7 + 0.6 * pvH( cellW + 9.9 ) ) * mix( 1.0, 0.6, dry ) * mix( 1.0, 0.75, bank_ ); high = size * mix( 0.8, 1.15, wild ); if ( tile > 5.5 && tile < 6.5 ) { if ( kerb < 10.0 || kerb > 11.0 ) tile = 5.0; else high *= 1.35; }
  { float bed = step( 11.0, kerb ) * step( kerb, 11.65 ), low = max( bed, 1.0 - smoothstep( 5.0, 9.5, kerb ) ); high *= mix( 0.85, 0.34, low ); size *= mix( 1.0, 0.75, low ); on *= mix( 1.0, smoothstep( 0.30, 0.42, street ), low ); }      // (short in the strip between the two sides and along the road, cut or eaten off, and clear of the kerb)
  tint = mix( ${v3(SEASON.blade[0])}, ${v3(SEASON.blade[1])}, clamp( 0.35 * dry + 0.6 * n3 * q${C(' + ( pgLand.x - 0.18 ) * 1.1 * ( 0.6 + 0.8 * q )')}, 0.0, 1.0 ) ) * ( 0.80 + 0.36 * pvH( cellW + 6.6 ) );${C(' tint = mix( tint, tint * vec3( 1.25, 1.05, 0.80 ), clamp( pgLand.x - 0.3, 0.0, 1.0 ) ); high *= 1.0 + 0.45 * clamp( ( 0.18 - pgLand.x ) * 5.0, 0.0, 1.0 ) - 0.35 * clamp( pgLand.x - 0.45, 0.0, 1.0 ); on *= step( 0.42 * clamp( pgLand.x - 0.4, 0.0, 1.0 ), pvH( cellW + 5.1 ) );')}
  vMapUv = ( vec2( mod( tile, 2.0 ), floor( tile / 2.0 ) ) + uv ) * vec2( 0.5, 0.25 );`}
  on *= fade; float yaw = pvH( cellW + 1.3 ) * 6.2831853; vec3 p = position; p.xz = mat2( cos( yaw ), sin( yaw ), - sin( yaw ), cos( yaw ) ) * p.xz * size; p.y *= high;
  float ph = dot( xz, vec2( 0.8, 0.6 ) ) * 0.018 - pgTime * 0.09 + 1.7 * sin( dot( xz, vec2( - 0.6, 0.8 ) ) * 0.011 + pgTime * 0.03 ), gust = pow( 0.5 + 0.5 * sin( ph * 6.2831853 ), 7.0 ), w = sin( pgTime * 1.6 + xz.x * 0.21 + xz.y * 0.17 ) * 0.6 + sin( pgTime * 3.3 + xz.x * 0.7 ) * 0.25 + 1.6 * gust;
  p.xz += vec2( 0.8, 0.6 ) * w * 0.07 * position.y * position.y * high; vec3 transformed = on > 0.02 ? vec3( xz.x, y0 - 0.02, xz.y ) + p * vec3( 1.0, on, 1.0 ) : vec3( 0.0, -1e5, 0.0 ); vPfT = tint * ( 1.0 + 0.10 * gust ); vPfH = position.y;`;

export async function createField({ renderer, scene, maps, height }) {
  if (new URLSearchParams(globalThis.location?.search || '').get('grass') === 'off') return null;
  const load = (u) => new THREE.TextureLoader().loadAsync(u), [grass, rice] = await Promise.all([load('./vegetation/grass_cards.png'), load(new URL('./rice.webp', import.meta.url).href)]); for (const t of [grass, rice]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
  const time = { value: 0 }, uniforms = { pvMapA: { value: maps.A }, pvMapB: { value: maps.B }, pvRing: { value: maps.ring }, pfHigh: { value: maps.H }, pgTime: time }, meshes = [], lite = !!PAINT_LITE, G = SCENE.grass;
  const make = (isRice, P, cards) => {
    const m = new THREE.MeshStandardMaterial({ map: isRice ? rice : grass, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }); m.name = isRice ? 'province-rice' : 'province-grass'; const grid = { value: new THREE.Vector4(P.step, P.boost, P.from, P.to) };
    m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); Object.assign(sh.uniforms, uniforms, { pfGrid: grid }); keepLeaves(sh, 0.2, 0.85, 0.5);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 pgCell; uniform highp sampler2DArray pvMapA, pvMapB; uniform vec4 pvRing[ 3 ]; uniform highp sampler2D pfHigh; uniform vec4 pfGrid; uniform float pgTime; varying vec3 vPfT; varying float vPfH;\n${PLOTS}${CROPS}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <uv_vertex>', '').replace('#include <begin_vertex>', VERT(isRice));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfT; varying float vPfH;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal ); nonPerturbedNormal = normal;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n  ${isRice ? '' : 'diffuseColor.a *= 1.0 - smoothstep( 0.935, 0.965, vPfH );'} diffuseColor.rgb *= vPfT * mix( 0.42, 1.0, smoothstep( 0.0, ${isRice ? '0.72' : '0.40'}, vPfH ) );`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= 0.1; reflectedLight.directSpecular *= 0.25; reflectedLight.indirectDiffuse *= mix( 0.75, 1.15, smoothstep( 0.1, 0.8, vPfH ) );'); };
    m.customProgramCacheKey = () => `pv-field-${isRice ? 'rice' : 'grass'}-3`; const one = clump(cards), B = P.blocks, b = Math.round(P.n / B), half = b * P.step / 2;
    for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
      const ox = (bi * b + b / 2 - P.n / 2) * P.step, oz = (bj * b + b / 2 - P.n / 2) * P.step, nearest = Math.hypot(Math.max(0, Math.abs(ox) - half), Math.max(0, Math.abs(oz) - half)), furthest = Math.hypot(Math.abs(ox) + half, Math.abs(oz) + half); if (nearest > P.to + P.step || furthest < P.from - 4 - P.step) continue;
      const g = new THREE.InstancedBufferGeometry(); for (const [n, a, s] of [['position', one.pos, 3], ['uv', one.uv, 2], ['normal', one.nrm, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(one.idx); const cell = new Float32Array(b * b * 2); for (let j = 0, k = 0; j < b; j++) for (let i = 0; i < b; i++) { cell[k++] = bi * b + i - P.n / 2; cell[k++] = bj * b + j - P.n / 2; } g.setAttribute('pgCell', new THREE.InstancedBufferAttribute(cell, 2)); g.instanceCount = b * b;
      const mesh = new THREE.Mesh(g, m), ball = (g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)); mesh.name = isRice ? 'tree-grass-rice' : 'tree-grass-pv'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.onBeforeRender = () => { time.value = performance.now() / 1000; };
      let cx = 0, cz = 0, h = 0; mesh.intersectsFrustum = function (f) { const c = scene.userData.eye; if (!c) return false; if (Math.abs(c.x - cx) + Math.abs(c.z - cz) > 3) { cx = c.x; cz = c.z; h = height(cx + ox, -(cz + oz)); } ball.center.set(c.x + ox, h, c.z + oz); ball.radius = half * 1.5 + 3; return f.intersectsSphere(ball); };
      scene.add(mesh); meshes.push(mesh); } };
  const R = lite ? [[{ n: 72, step: 0.62, boost: 1.5, from: 0, to: 22, blocks: 4 }, 2], [{ n: 80, step: 1.5, boost: 2.6, from: 19, to: 58, blocks: 4 }, 2]] : [[{ n: Math.min(110, G[0].n * 0.55), step: G[0].step * 1.25, boost: 0.95, from: 0, to: G[0].to * 0.72, blocks: 5 }, 3], [{ n: Math.round(G[1].n * 0.62 / 8) * 8, step: G[1].step * 1.15, boost: 1.5, from: G[0].to * 0.72 - 3, to: Math.min(128, G[1].to), blocks: 8 }, 2]];
  for (const [P, c] of R) make(true, { ...P, n: Math.round(P.n / P.blocks) * P.blocks }, c); for (const P of lite ? [G[0]] : [{ ...G[0] }, { ...G[1], n: Math.round(G[1].n * 0.55 / 10) * 10, blocks: 8, to: Math.min(90, G[1].to) }]) make(false, { ...P, n: Math.round(P.n / P.blocks) * P.blocks }, lite ? 2 : 3);
  return { meshes, time };
}
