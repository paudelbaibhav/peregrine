// Layer 3: the land round the track, made in Blender with the Peregrine Terrain add-on (blender/peregrine_terrain)
// and baked into terrain/: heights, two ground maps (which ground covers each spot) and five seamless ground
// textures. This file loads that bake and draws it. The road, walls and river come from trackmesh.js as before.
//
// Drawing: one three.js standard material (so the sun, shadows, sky light and haze work as on everything else),
// with its colour, roughness and bumps replaced by a blend of the five grounds:
// - each spot mixes the grounds the ground maps give it, sharpened by each texture's own height (stones poke
//   through soil, grass fills hollows), so borders look natural, not blurred;
// - every texture is read twice with shifted coordinates, picked by a slow noise, so it never repeats in a grid
//   (Inigo Quilez's "texture repetition" method 3: https://iquilezles.org/articles/texturerepetition/);
// - a large, slow colour variation, darker wet ground by the river and darker hollows break up big areas.
import { makeGround } from './ground.js';
import * as THREE from 'three';
import { packedArrays } from './texarray.js';
import { library, LIB_GLSL } from './engine/library.js';
import { hillMesh, HILLS_FILE } from './hills.js';
import { openFile } from './engine/files.js';
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { PAST, groundLite } from './litepaint.js';
import { DRY_PAINT } from './drynorth.js';
import { unpackLand, tileTriangles, plainer } from './landgrid.js';
import { inflateBrowser } from './pngread.js';

// the ground's two maps as numbers, rows from the south: opened once for whoever asks (the plants, and Lite's smaller pictures)
const opened = new Map(); export const splatPixels = (url) => { if (!opened.has(url)) opened.set(url, openFile(url, 'png').then((q) => q.value.px)); return opened.get(url); }; export const letSplatGo = () => opened.clear();
export const GROUNDS = ['grass', 'soil', 'rock', 'gravel', 'city', 'field', 'furrows', 'crag', 'dry', 'litter', 'turf'];   // field, furrows: step 7 (terraced farmland, splat B alpha)
// Dec 22, the bare hills: crag = the rock that comes out of the slopes, dry = November's straw-coloured hill grass (both already
// loaded for the walls, so nothing more to download), and bare soil is now his dry ground with stones. The set it used before
// (mountainside) is a scan with torn, stretched edges baked into the picture: those were the long smears down every steep slope
const OWN = { soil: { albedo: '../fill/tex/dryrocks_albedo.webp', normal: '../fill/tex/dryrocks_normal.webp', tile_m: 3 },
  crag: { albedo: '../edges/tex/cliff_albedo.webp', normal: '../edges/tex/cliff_normal.webp', tile_m: 6 },
  dry: { albedo: '../edges/tex/field_albedo.webp', normal: '../edges/tex/field_normal.webp', tile_m: 3 },
  litter: { albedo: 'litter_albedo.webp', normal: 'litter_normal.webp', tile_m: 2.3 }, turf: { albedo: 'turf_albedo.webp', normal: 'turf_normal.webp', tile_m: 2 } };      // (Dec 25, tools/polyhaven.py: dry leaves under the woods and cropped grass with roots and earth in patches, both only on the land past the lap)

// ---------------------------------------------------------------- the land's shape
export function gridMesh(G, H, under) {
  const pos = new Float32Array(G.nx * G.ny * 3);
  let k = 0;
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const x = G.minX + i * G.step, y = G.minY + j * G.step;
    pos[k++] = x; pos[k++] = H[j * G.nx + i] - (under && under(x, y) ? 3 : 0); pos[k++] = -y;
  }
  const idx = new Uint32Array((G.nx - 1) * (G.ny - 1) * 6);
  k = 0;
  for (let j = 0; j < G.ny - 1; j++) for (let i = 0; i < G.nx - 1; i++) {
    const a = j * G.nx + i, b = a + 1, c = a + G.nx, d = c + 1;   // faces up (x east, z south)
    // (Dec 22) nothing of it under the fine land. It used to lie there 3 m lower, and wherever the fine land had been cut deeper than
    // that (the pond's basin, the drops beside the mountain road) its 16 m facets stood out: those were the big smooth mounds
    if (under) { const x = G.minX + i * G.step, y = G.minY + j * G.step, s = G.step; if (under(x, y) && under(x + s, y) && under(x, y + s) && under(x + s, y + s)) continue; }
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('pgHill', new THREE.BufferAttribute(new Uint8Array(G.nx * G.ny * 4), 4, true));
  geo.setIndex(new THREE.BufferAttribute(k < idx.length ? idx.slice(0, k) : idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// the land near the track with its carved hills (hills.js): every point also carries what lies there
export function hillsMesh(N, near, H) {
  const m = hillMesh(N, near, H, SCENE.land.coarse), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3));
  geo.setAttribute('pgHill', new THREE.BufferAttribute(new Uint8Array(m.hill), 4, true));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(m.idx), 1));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  return geo;
}

// The wide land round it (landgrid.js, Dec 25): squares of 512 m, each with its triangles in full and a plainer set for when it is far off; both have the same
// points along their rims, so they always meet. skip(x, y): no land there (under the fine land; in a tunnel's mouth). Returns the meshes and step(x, y), which picks the set
export const WIDE = { group: 2, far: 1100, plain: 1.1 };      // tiles of 64 points a side of a square; m from which the plainer set is drawn; how far that one may be off
export function wideLand(F, L, material, { skip, cut = null, near = SCENE.land.wide || 1 } = {}) {
  const { nx, ny, H, top } = L, g = WIDE.group * top, rim = (i, j) => i % g === 0 || j % g === 0, less = plainer(L, L.off, WIDE.plain, rim), full = SCENE.land.wideTol ? plainer(L, L.off, SCENE.land.wideTol, rim) : null, meshes = [];
  const at = (i, j) => H[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))], byte = (v) => Math.max(0, Math.min(255, Math.round(255 * v))), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const keep = (x, y) => !skip(F.minX + x * F.step, F.minY + y * F.step);
  for (let gj = 0; gj < (ny - 1) / g; gj++) for (let gi = 0; gi < (nx - 1) / g; gi++) {
    const sets = [[], []]; for (let b = 0; b < WIDE.group; b++) for (let a = 0; a < WIDE.group; a++) { const ti = gi * WIDE.group + a, tj = gj * WIDE.group + b; if (ti >= (nx - 1) / top || tj >= (ny - 1) / top) continue; tileTriangles(L, ti, tj, full ? (k) => full[k] : L.on, keep, sets[0]); tileTriangles(L, ti, tj, (k) => less[k], keep, sets[1]); }
    if (!sets[0].length) continue; const id = new Map(), pos = [], nrm = [], hill = [];
    const P = (k) => { let v = id.get(k); if (v !== undefined) return v; id.set(k, (v = pos.length / 3)); const i = k % nx, j = (k - i) / nx, gx = (at(i + 1, j) - at(i - 1, j)) / (2 * F.step), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * F.step), q = 1 / Math.hypot(gx, gy, 1), slope = Math.hypot(gx, gy);
      const bend = (at(i + 6, j) + at(i - 6, j) + at(i, j + 6) + at(i, j - 6)) / 4 - H[k];
      pos.push(F.minX + i * F.step, H[k], -(F.minY + j * F.step)); nrm.push(gx * -q, q, gy * q); hill.push(byte(sm(0.95, 1.5, slope) * 0.8), byte(sm(0.8, 5, bend)), byte(sm(0.55, 0.85, slope) * 0.55), byte(sm(0.1, 0.26, slope))); return v; };
    const idx = sets.map((s) => s.map(P)); const hole = cut && cut(F.minX + gi * g * F.step, F.minY + gj * g * F.step, F.minX + (gi + 1) * g * F.step, F.minY + (gj + 1) * g * F.step); if (hole) { idx[0] = carve({ pos, nrm, hill }, idx[0], hole); idx[1] = idx[0]; }
    const n = pos.length / 3, all = idx[0].concat(idx[1]), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nrm.map((v) => Math.round(v * 127))), 3, true)); geo.setAttribute('pgHill', new THREE.BufferAttribute(new Uint8Array(hill), 4, true));
    geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(all) : new Uint16Array(all), 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); geo.setDrawRange(0, idx[0].length);
    const m = new THREE.Mesh(geo, material); m.name = 'terrain-far'; m.receiveShadow = true; m.castShadow = SCENE.light.landShadow; m.userData.sets = [[0, idx[0].length], [idx[0].length, idx[1].length]]; m.userData.at = [F.minX + gi * g * F.step, F.minY + gj * g * F.step, g * F.step]; meshes.push(m);
  }
  return { meshes, step(x, y) { for (const m of meshes) { const [x0, y0, s] = m.userData.at, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(y0 - y, 0, y - y0 - s)), k = d > WIDE.far * near ? 1 : 0; if (m.userData.k !== k) { m.userData.k = k; m.geometry.setDrawRange(...m.userData.sets[k]); } } } };
}

// the land with a hole in it (a tunnel's mouth): every triangle that touches it is cut small, and the small ones inside are left out
function carve(M, idx, hole) {
  const { pos, nrm, hill } = M, out = [], mid = new Map(), between = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let m = mid.get(k); if (m !== undefined) return m; m = pos.length / 3; for (const [A, n] of [[pos, 3], [nrm, 3], [hill, 4]]) for (let c = 0; c < n; c++) A.push((A[a * n + c] + A[b * n + c]) / 2); mid.set(k, m); return m; };
  const at = (k) => [pos[3 * k], -pos[3 * k + 2], pos[3 * k + 1]], len = (a, b) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const touches = (a, b, c) => { const p = [a, b, c].map(at); for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4 - i; j++) { const u = i / 4, v = j / 4, w = 1 - u - v; if (hole(p[0][0] * u + p[1][0] * v + p[2][0] * w, p[0][1] * u + p[1][1] * v + p[2][1] * w, p[0][2] * u + p[1][2] * v + p[2][2] * w)) return true; } return false; };
  const cutUp = (a, b, c) => { const L = Math.max(len(a, b), len(b, c), len(c, a)); if (L < 0.45) { const p = [a, b, c].map(at); if (!hole(...[0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3))) out.push(a, b, c); return; } if (L < 9 && !touches(a, b, c)) { out.push(a, b, c); return; } const d = between(a, b), e = between(b, c), f = between(c, a); cutUp(a, d, f); cutUp(d, b, e); cutUp(f, e, c); cutUp(d, e, f); };
  for (let k = 0; k < idx.length; k += 3) { const p = at(idx[k]), q = at(idx[k + 1]), r = at(idx[k + 2]); if (touches(idx[k], idx[k + 1], idx[k + 2]) || (len(idx[k], idx[k + 1]) > 8 && hole.near && hole.near(p, q, r))) cutUp(idx[k], idx[k + 1], idx[k + 2]); else out.push(idx[k], idx[k + 1], idx[k + 2]); }
  return out;
}

// ---------------------------------------------------------------- the woods far off
// Past the last tree that is drawn (460 m on Lite, 880 m on High) a wooded hill would stand there bare. So the land itself wears its woods from there on: crown by crown while a
// crown is wider than a pixel, their own mean further off (worlds/<name>/woods.webp, how much of the land they cover: tools/worlds/make_map.mjs).
// It rides along in the light map's fourth number (worldlight.js GROUND_FRAG: 1 + cover), because the land may not read one picture more: 17 is past what a graphics card on Windows draws
export const WOODS = { common: `uniform vec4 pgWoodFar;
float pgWh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
`, map: `
  { float wd = length( vPgWorld - cameraPosition ), on = pgWoodFar.w * smoothstep( pgWoodFar.x, pgWoodFar.y, wd ); on = max( on, smoothstep( pgWoodFar.y, pgWoodFar.z, wd ) );
    if ( on > 0.0 ) { float cov = clamp( textureLod( wlGround, wlUV( vPgWorld.xz ), 0.0 ).a - 1.0, 0.0, 1.0 ); if ( cov > 0.02 ) {
      vec2 q = pgW / 6.5, c = floor( q ), o = vec2( pgWh( c ), pgWh( c + 31.7 ) ), f = fract( q ) - 0.35 - 0.3 * o; float px = max( length( dFdx( q ) ), length( dFdy( q ) ) ), r = 0.42 + 0.22 * o.y;
      float crown = step( pgWh( c + 5.3 ), cov * 1.15 ) * smoothstep( r, r * 0.7, length( f ) ), lit = clamp( 0.55 + 0.9 * ( f.x * 0.35 - f.y * 0.75 ) / r, 0.0, 1.0 ), flat_ = smoothstep( 0.35, 0.9, px );
      vec3 leaf = mix( vec3( 0.036, 0.058, 0.026 ), vec3( 0.092, 0.120, 0.046 ), mix( pgWh( c + 77.1 ), 0.5, flat_ ) ) * mix( mix( 0.55, 1.25, lit ), 0.86, flat_ );
      float k = on * mix( max( crown, 0.55 * cov ), 0.92 * cov, flat_ ); alb = mix( alb, leaf, k ); nt *= 1.0 - k; rough = mix( rough, 1.0, k ); } } }
  ` };
// ---------------------------------------------------------------- the ground material
export function groundMaterial(meta, tex) {
  const S = meta.splat;
  const uniforms = {
    pgSplatA: { value: tex.splatA }, pgSplatB: { value: tex.splatB },
    ...(tex.at ? { ...tex.lib.uniforms, pgAt: { value: tex.at } } : { pgAlb: { value: tex.alb }, pgNrm: { value: tex.nrm } }),
    pgSplatRect: { value: new THREE.Vector4(S.minX - S.step / 2, S.minY - S.step / 2, S.nx * S.step, S.ny * S.step) },
    pgNearRect: { value: new THREE.Vector4(meta.near.minX, meta.near.minY, meta.near.minX + (meta.near.nx - 1) * meta.near.step, meta.near.minY + (meta.near.ny - 1) * meta.near.step) },
    pgTile: { value: GROUNDS.map((g) => (OWN[g] || meta.grounds[g]).tile_m) },
    pgDebug: { value: +(new URLSearchParams(globalThis.location?.search || '').get('pgdebug') || 0) }, // 1: show which ground is where
    pgLook: { value: new THREE.Vector4(1.6, 0.55, 0.9, 1.0) }, // x bump strength, y wet darkening, z cavity, w macro variation
    pgWoodFar: { value: ((T) => new THREE.Vector4(Math.min(T.thinFrom, T.far - T.fade - 1), T.far - T.fade, T.far, T.thinFrom < T.far ? 1 - T.thin : 0))({ fade: 60, ...SCENE.trees }) },
    pgAlt: { value: new THREE.Vector2(meta.altLow ?? 0, meta.altHigh ?? 100) },   // (Dec 21) the valley floor and the high ground, drawing metres
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pgHill; varying vec4 vPgHill;\nvarying vec3 vPgWorld; varying vec3 vPgUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPgHill = pgHill; vPgWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vPgUp = normalize(mat3(modelMatrix) * objectNormal);');
    const lite = PAINT_LITE && groundLite(GROUNDS.length);
    const wooded = (s) => s.replace('uniform vec4 pgSplatRect', WOODS.common + 'uniform vec4 pgSplatRect').replace('diffuseColor.rgb *= alb;', DRY_PAINT + WOODS.map + 'diffuseColor.rgb *= alb;').replace('pgCov = 0.0;', 'pgCov = clamp( textureLod( wlGround, wlUV( vPgWorld.xz ), 0.0 ).a - 1.0, 0.0, 1.0 );');
    shader.fragmentShader = (lite ? shader.fragmentShader.replace('#include <common>', '#include <common>' + lite.common).replace('#include <map_fragment>', lite.map) : shader.fragmentShader)
      .replace('#include <common>', lite ? '#include <common>' : `#include <common>
varying vec3 vPgWorld; varying vec3 vPgUp; varying vec4 vPgHill;
uniform sampler2D pgSplatA, pgSplatB;
${LIB_GLSL}uniform vec2 pgAt[${GROUNDS.length}];
uniform vec4 pgSplatRect, pgLook, pgNearRect;
uniform vec2 pgAlt;
uniform float pgDebug;
#define PG_N ${GROUNDS.length}
uniform float pgTile[PG_N];
float pgRough; vec3 pgN; float pgAway;
float pgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pgHash(i), pgHash(i + vec2(1, 0)), f.x), mix(pgHash(i + vec2(0, 1)), pgHash(i + vec2(1, 1)), f.x), f.y);
}
// read a ground texture with no visible repeat: two copies at offsets chosen by a slow noise, blended. Further off, where
// a tile is a few pixels and all its detail averages out to one flat colour, the same picture four times as large comes in
vec4 pgRead(int t, vec2 uv, vec2 dx, vec2 dy, float layer, float k) {
  vec2 at = pgAt[int(layer + 0.5)];
  k = fract(k + pgNoise(uv * (layer == 7.0 ? 0.13 : 0.6) + layer * 17.0));   // changes every tile or two, so neighbours differ (rock's beds: far slower, or the change-overs draw rings)
  float l = k * 8.0, f = fract(l), ia = floor(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  vec4 a = lbGet(t, uv + oa, at, dx, dy), b = lbGet(t, uv + ob, at, dx, dy), v = mix(a, b, smoothstep(0.2, 0.8, f));
  return pgAway > 0.01 ? mix(v, lbGet(t, uv * 0.23 + ob.yx, at, dx * 0.23, dy * 0.23), pgAway * 0.6) : v;
}
// one ground seen from one side: s, u = the two world directions its picture runs along. Adds colour, roughness, height, shade
// and the way its bumps lean, in the world's own directions, by weight
struct PgSum { vec4 a; vec2 h; vec3 n; };
void pgSide(inout PgSum o, float layer, vec2 uv, vec3 s, vec3 u, float k, float w) {
  vec2 dx = dFdx(uv), dy = dFdy(uv), n = pgRead(1, uv, dx, dy, layer, k).rg * 2.0 - 1.0;
  o.a += w * pgRead(0, uv, dx, dy, layer, k); o.h += w * pgRead(2, uv, dx, dy, layer, k).rg; o.n += w * (n.x * s + n.y * u);
}
vec3 pgLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', `
  vec2 pgW = vec2(vPgWorld.x, -vPgWorld.z);                      // east, north (metres)
  vec2 suv = (pgW - pgSplatRect.xy) / pgSplatRect.zw;
  vec4 sa = texture(pgSplatA, suv), sb = texture(pgSplatB, suv);
  float w[PG_N]; w[0] = sa.r; w[1] = sa.g; w[2] = sa.b; w[3] = sa.a; w[4] = sb.r; w[7] = 0.0; w[8] = 0.0; w[9] = 0.0; w[10] = 0.0;
  float k = pgNoise(pgW * 0.11), pgN1 = pgNoise(pgW * 0.37 + 3.0), pgN2 = pgNoise(pgW * 1.3 - 9.0);
  pgAway = smoothstep(35.0, 170.0, length(vPgWorld - cameraPosition));
  vec3 pgUpN = normalize(vPgUp);
  // the hills (Dec 22): what lies on a slope follows from its shape, not from a map with a point every 2 m. Rock where a bed
  // comes out or it is too steep to hold anything; loose stones under the ledges; bare earth where it is steep and torn;
  // grass on all the rest, dry and pale on the open spurs, greener down in the gullies
  float pgHl = vPgHill.a, pgCr = 0.0, pgTurf = 1.0;
  {
    float up = pgUpN.y + 0.10 * (pgN1 - 0.5) + 0.08 * (pgN2 - 0.5), away = 1.0 - w[4];
    float crag = max(smoothstep(0.30, 0.62, vPgHill.r + 0.45 * (pgN1 - 0.5) + 0.3 * (pgN2 - 0.5)), smoothstep(0.60, 0.50, up));
    float stones = clamp(vPgHill.b * 1.3 + 0.8 * smoothstep(0.08, 0.3, vPgHill.r), 0.0, 1.0) * (1.0 - crag) * smoothstep(0.25, 0.6, pgN1 + 0.2 * pgN2 + 0.3 * vPgHill.b);
    float torn = 0.85 * smoothstep(0.75, 0.60, up + 0.11 * max(0.0, -pgUpN.z) + 0.16 * (pgNoise(pgW * 0.09 + 21.0) - 0.4)) * (1.0 - crag) * (1.0 - 0.7 * vPgHill.g);
    float turf = (1.0 - crag) * (1.0 - 0.9 * stones) * (1.0 - 0.85 * torn), dry = smoothstep(0.35, 0.7, pgNoise(pgW * 0.055 + 40.0) * 0.6 + pgN1 * 0.4 + 0.25 * (0.86 - up) - 0.45 * vPgHill.g);
    pgCr = crag * pgHl; pgTurf = mix(1.0, turf, pgHl);
    w[0] = mix(w[0], turf * (1.0 - 0.8 * dry), pgHl); w[1] = mix(w[1], torn, pgHl); w[2] = mix(w[2], stones, pgHl); w[3] = mix(w[3], 0.0, pgHl); w[7] = crag * pgHl; w[8] = turf * dry * pgHl;
  }
  // Dec 21: elsewhere too a slope steeper than about 40 degrees is bare rock whatever the ground map says (the drops and
  // walls near the road and by the falls: no grass hangs on a cliff), soil showing between on the way to it
  { float cl = smoothstep(0.80, 0.62, pgUpN.y) * (1.0 - pgHl), sl = smoothstep(0.9, 0.78, pgUpN.y) * (1.0 - smoothstep(0.80, 0.62, pgUpN.y)) * (1.0 - pgHl);
    for (int i = 0; i < 5; i++) w[i] *= 1.0 - cl;
    w[7] = max(w[7], cl); w[1] = max(w[1], sl * 0.6 * (1.0 - w[4])); }
  // step 7: terraced farmland where the field map (splat B alpha) says, harvested rice stubble or ploughed plots by plot
  float pgFld = (1.0 - sb.a) * (1.0 - w[4]) * smoothstep(0.55, 0.8, pgUpN.y);
  for (int i = 0; i < 5; i++) w[i] *= 1.0 - pgFld;
  float pgFur = smoothstep(0.58, 0.66, pgNoise(pgW / 31.0 + 3.1));
  w[5] = pgFld * (1.0 - pgFur); w[6] = pgFld * pgFur;
  // each terrace a step: a bank of grass and soil every ~1.9 m of height, along the contour
  float pgBand = fract(vPgWorld.y / 1.9 + 0.35 * pgNoise(pgW * 0.03));
  float pgRiser = pgFld * smoothstep(0.86, 0.93, pgBand) * (1.0 - smoothstep(0.985, 1.0, pgBand));
  w[0] += pgRiser * 0.9; w[5] *= 1.0 - pgRiser; w[6] *= 1.0 - pgRiser;
  // furrows run along the contour: their texture turned to the slope's own direction
  vec2 pgDown = pgUpN.xz * vec2(1.0, -1.0); pgDown = length(pgDown) > 0.02 ? normalize(pgDown) : vec2(0.0, 1.0);
  // Dec 21 (his drive: "the mountains are all one colour and texture"): the land's own rules, not noise alone.
  // Height above the valley floor (0 by the river, 1 on the high ground), which way a slope faces (the sun is in the
  // south: south faces dry out golden, north faces stay dark green and wooded), wetness (the ground map's wet layer
  // and the low ground: lush, mossy green), steepness (bare grey rock, scree and dry tufts on the way), and broad
  // patches of a hillside drier or greener than the next. The grass is tinted by them; rock shows through high up.
  float pgAltT = clamp((vPgWorld.y - pgAlt.x) / max(pgAlt.y - pgAlt.x, 1.0), 0.0, 1.0);
  float pgHoriz = max(length(pgUpN.xz), 1e-3), pgSouth = clamp(pgUpN.z / pgHoriz, -1.0, 1.0) * smoothstep(0.995, 0.85, pgUpN.y);
  float pgPatch = pgNoise(pgW * 0.009 + 11.0) * 0.65 + pgNoise(pgW * 0.031 - 5.0) * 0.35;
  float pgWetL = clamp(sb.g * 1.4 + 0.55 * vPgHill.g * pgHl + smoothstep(0.22, 0.0, pgAltT) * 0.7, 0.0, 1.0);
  float pgDry = clamp(0.35 + 0.45 * pgSouth + 0.35 * (pgPatch - 0.5) * 2.0 + 0.25 * pgAltT - 0.9 * pgWetL, 0.0, 1.0);
  vec3 pgLush = vec3(0.70, 1.02, 0.62), pgGold = vec3(1.14, 1.0, 0.70), pgShade = vec3(0.68, 0.86, 0.66);
  vec3 pgGrassTint = mix(pgLush, pgGold, pgDry);
  pgGrassTint = mix(pgGrassTint, pgShade, smoothstep(0.1, 0.7, -pgSouth) * (1.0 - pgWetL) * 0.8);
  // (Dec 21, his drive: the second half read black) the tints change the hue, never darken: each kept at the
  // brightness of the grass as it was, the shaded faces only a touch darker
  pgGrassTint *= mix(1.0, 0.93, smoothstep(0.1, 0.7, -pgSouth)) / dot(pgGrassTint, vec3(0.299, 0.587, 0.114));
  // high and stony: rock and scree break through the grass on the upper slopes, in drifts along the contour
  float pgScree = smoothstep(0.45, 0.95, pgAltT) * smoothstep(0.42, 0.72, pgNoise(vec2(pgW.x * 0.05, vPgWorld.y * 0.35) + pgPatch)) * smoothstep(0.98, 0.86, pgUpN.y);
  pgScree *= 1.0 - pgHl; w[2] = max(w[2], pgScree * 0.85 * (1.0 - w[4]) * (1.0 - pgFld)); w[0] *= 1.0 - pgScree * 0.7;
  // the land past the lap (Dec 25): dry leaves lie under the woods, cropped grass with roots and earth comes in patches, so no slope is one soft colour close by
  { float pgPast = ${PAST}, pgNear = 1.0 - smoothstep(60.0, 95.0, length(vPgWorld - cameraPosition)); if (pgPast > 0.01) { float pgCov = 0.0; /*cover*/
    float leaf = pgPast * 0.88 * smoothstep(0.30, 0.55, pgCov * 0.9 + 0.5 * (pgN1 - 0.5) + 0.25 * (pgN2 - 0.5)), patch_ = pgPast * 0.85 * pgNear * smoothstep(0.44, 0.60, 0.6 * pgNoise(pgW * 0.16 + 13.0) + 0.4 * pgN2) * (1.0 - leaf);
    w[9] = leaf * (w[0] + w[1] + w[8]); w[10] = patch_ * (w[0] + 0.8 * w[1] + w[8]); w[0] *= (1.0 - leaf) * (1.0 - patch_); w[1] *= (1.0 - leaf) * (1.0 - 0.8 * patch_); w[8] *= (1.0 - leaf) * (1.0 - patch_); } }
  // each ground is painted from above on gentle land and from the side on steep land, the change-over a ragged line a few degrees
  // wide: a picture laid from above runs down a steep slope in long smears, and two of them mixed over a wide band go soft
  float pgTop = smoothstep(0.66, 0.74, pgUpN.y + 0.10 * (pgN2 - 0.5)), pgEast = smoothstep(0.42, 0.58, abs(pgUpN.x) / max(abs(pgUpN.x) + abs(pgUpN.z), 1e-4) + 0.2 * (pgN1 - 0.5));
  PgSum g[PG_N]; float hb[PG_N]; float hmax = -1.0;
  for (int i = 0; i < PG_N; i++) {
    g[i] = PgSum(vec4(0.0), vec2(0.0), vec3(0.0)); hb[i] = -1.0;
    if (w[i] < 0.02) continue;
    float L = float(i), T = 1.0 / pgTile[i], tp = i == 7 ? pgTop * 0.999 : pgTop;
    if (tp > 0.01) {
      if (i == 6) pgSide(g[i], L, vec2(dot(pgW, vec2(pgDown.y, -pgDown.x)), dot(pgW, pgDown)) * T, vec3(pgDown.y, 0.0, pgDown.x), vec3(pgDown.x, 0.0, -pgDown.y), k, tp);
      else pgSide(g[i], L, pgW * T, vec3(1, 0, 0), vec3(0, 0, -1), k, tp);
    }
    if (tp < 0.99) {
      if (pgEast > 0.01) pgSide(g[i], L, vec2(vPgWorld.z, vPgWorld.y) * T, vec3(0, 0, 1), vec3(0, 1, 0), k + 0.3, (1.0 - tp) * pgEast);
      if (pgEast < 0.99) pgSide(g[i], L, vec2(vPgWorld.x, vPgWorld.y) * T, vec3(1, 0, 0), vec3(0, 1, 0), k + 0.6, (1.0 - tp) * (1.0 - pgEast));
    }
    hb[i] = w[i] + g[i].h.x * 0.35;                                // height-aware blend
    hmax = max(hmax, hb[i]);
  }
  vec3 alb = vec3(0.0); vec3 nt = vec3(0.0); float rough = 0.0, ao = 0.0, ws = 0.0;
  // (Dec 25: past the lap, further off than a stone's throw, a stone or a tuft is smaller than a pixel: one ground runs into the next over metres, or a hillside is painted in patches)
  float pgWide = ${PAST}, pgBlend = 0.18 + 0.50 * pgWide * smoothstep(35.0, 180.0, length(vPgWorld - cameraPosition));
  for (int i = 0; i < PG_N; i++) {
    float b = max(hb[i] - (hmax - pgBlend), 0.0); if (b <= 0.0) continue;
    vec3 pgC = pgLinear(g[i].a.rgb);
    if (i == 0) pgC *= pgGrassTint;
    else if (i == 1) pgC *= vec3(1.10, 0.96, 0.78);                 // (the valley's red-brown earth: as light as the soil before it)
    else if (i == 2) pgC *= mix(vec3(1.0), vec3(1.02, 1.03, 1.06), pgAltT) * mix(1.0, 0.9, pgWetL);
    else if (i == 7) {                                             // Helambu's gneiss: grey, bed by bed warmer or cooler, rust where water seeps out, lichen on its sunny tops
      float bed = pgNoise(vec2(vPgWorld.y * 0.55 + 0.06 * (pgW.x - pgW.y), 3.0)), seep = smoothstep(0.62, 0.8, pgNoise(vec2(dot(pgW, vec2(0.7, 0.7)) * 0.5, vPgWorld.y * 0.09)));
      pgC *= 1.75 * mix(vec3(1.10, 1.0, 0.88), vec3(0.93, 0.98, 1.04), bed); pgC = mix(pgC, pgC * vec3(1.18, 0.94, 0.70), 0.7 * seep);
      // on the hills past the lap earth washes over the rock from above and out of its cracks, most at its edges: ribs of rock in a brown slope, not white patches on it
      { float wash = pgWide * clamp(0.30 + 0.85 * smoothstep(1.0, 0.45, w[7]) + 0.9 * (pgNoise(vec2(dot(pgW, vec2(pgDown.y, -pgDown.x)) * 0.33, dot(pgW, pgDown) * 0.05 + vPgWorld.y * 0.04)) - 0.42), 0.0, 0.92); float lm = dot(pgC, vec3(0.3, 0.6, 0.1)); pgC = mix(pgC * mix(1.0, 0.86, pgWide), vec3(1.20, 0.94, 0.66) * (0.055 + 0.46 * lm), wash); }
      pgC = mix(pgC, vec3(0.13, 0.135, 0.075), 0.55 * smoothstep(0.6, 0.85, pgUpN.y + 0.25 * pgN2) * smoothstep(0.45, 0.7, pgN1));
    } else if (i == 8) pgC *= mix(vec3(0.62, 0.60, 0.50), vec3(0.56, 0.62, 0.42), pgWetL);   // straw, under shrubs and dust: never as pale as cut hay
    else if (i == 10) pgC *= vec3(1.12, 0.96, 0.84) * mix(vec3(1.0), pgGrassTint, 0.6);
    alb += pgC * b; rough += g[i].a.a * b; ao += g[i].h.y * b; nt += g[i].n * b; ws += b;
  }
  alb /= ws; rough /= ws; ao /= ws; nt /= ws;
  // big slow colour drift (no two hills the same), wet ground by the river, darker hollows
  float macro = 0.6 * pgNoise(pgW * 0.004) + 0.4 * pgNoise(pgW * 0.019 + 7.0);
  alb *= mix(1.0, 0.8 + 0.4 * macro, pgLook.w);
  // past the last tufts and bushes (grass.js FAR, vegplace.js SCRUB) their places go on as dark olive dots, one in most
  // 2.4 m squares, so a hillside stays shaggy as far as you see it; smaller than a pixel they turn into their own mean
  { vec2 q = pgW / 2.4, c = floor(q), o = vec2(pgHash(c), pgHash(c + 31.7)); float r = 0.14 + 0.2 * pgHash(c + 77.1), wide = max(length(dFdx(q)), length(dFdy(q)));
    float dot1 = smoothstep(r, r * 0.55, length(fract(q) - 0.36 - 0.28 * o)) * step(0.3, pgHash(c + 5.3)), many = smoothstep(0.25, 0.6, pgNoise(pgW * 0.06 + 13.0) * 0.6 + pgN1 * 0.4);
    float turf = clamp(w[0] + w[8], 0.0, 1.0) * (1.0 - pgFld) * smoothstep(100.0, 150.0, length(vPgWorld - cameraPosition));
    alb *= mix(vec3(1.0), vec3(0.42, 0.50, 0.36), turf * many * mix(dot1, 0.13, smoothstep(0.3, 0.8, wide))); }
  alb *= mix(1.0, 1.0 - pgLook.y, sb.g); rough *= mix(1.0, 0.6, sb.g);
  alb *= clamp(1.0 - (sb.b - 0.5) * pgLook.z, 0.65, 1.15);
  alb *= mix(1.0, ao, 0.7);
  if (pgDebug > 0.5) alb = 0.25 * (w[0] * vec3(0.1, 0.6, 0.1) + w[1] * vec3(0.6, 0.3, 0.1) + w[2] * vec3(0.2, 0.2, 0.8) + w[3] * vec3(0.9, 0.9, 0.9) + w[4] * vec3(0.9, 0.5, 0.0) + w[7] * vec3(0.6, 0.6, 0.65) + w[8] * vec3(0.8, 0.75, 0.3));
  diffuseColor.rgb *= alb;
  pgRough = clamp(rough, 0.3, 1.0);
  pgN = normalize(pgUpN + nt * pgLook.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pgRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(pgN, 0.0)).xyz);`);
    shader.fragmentShader = wooded(shader.fragmentShader);
  };
  m.customProgramCacheKey = () => (PAINT_LITE ? 'peregrine-ground-lite2' : 'peregrine-ground-8');
  m.userData.uniforms = uniforms;
  return m;
}

// ---------------------------------------------------------------- load
// still: the world's squares (engine/squares.js), which hold the land's shape cut and ready; without them it is built here
export async function loadBakedTerrain(dir = './terrain/', { mouths = null, texSize = 2048, renderer = null, still = null, woods = null } = {}) {
  let meta;
  try { const r = await fetch(dir + 'terrain.json'); if (!r.ok) return null; meta = await r.json(); } catch { return null; }
  const bin = async (f) => new Float32Array(await (await fetch(dir + f)).arrayBuffer());
  const wideRaw = meta.far.low === undefined ? null : async () => unpackLand(await inflateBrowser(new Uint8Array(await (await fetch(dir + meta.far.file)).arrayBuffer())), meta.far.low);
  const [near, farIn, hills] = await Promise.all([bin(meta.near.file), wideRaw ? wideRaw() : bin(meta.far.file), openFile(dir + HILLS_FILE, 'hills', meta.near).then((q) => q.value, () => null)]);
  if (!hills) console.warn('terrain: no carved hills (terrain/hills.png)');
  const tl = new THREE.TextureLoader();
  // Lite: the ground's two maps at half their size on the graphics card (40 MB less there); the plants read them in full all the same
  const half = async (f) => { const { nx, ny } = meta.splat, px = await splatPixels(dir + f), w = nx >> 1, h = ny >> 1, out = new Uint8Array(w * h * 4), kx = nx / w, ky = ny / h;
    for (let j = 0, o = 0; j < h; j++) { const y = (j + 0.5) * ky - 0.5, y0 = Math.floor(y), v = y - y0, a = y0 * nx, b = Math.min(ny - 1, y0 + 1) * nx; for (let i = 0; i < w; i++) { const x = (i + 0.5) * kx - 0.5, x0 = Math.floor(x), u = x - x0, x1 = Math.min(nx - 1, x0 + 1); for (let c = 0; c < 4; c++) out[o++] = (px[(a + x0) * 4 + c] * (1 - u) + px[(a + x1) * 4 + c] * u) * (1 - v) + (px[(b + x0) * 4 + c] * (1 - u) + px[(b + x1) * 4 + c] * u) * v + 0.5; } }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = SCENE.pictures.sharp; t.needsUpdate = true; return t; };
  const splat = (f) => (PAINT_LITE && wideRaw) ? half(f) : tl.loadAsync(dir + f).then((t) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = SCENE.pictures.sharp; return t; });
  const shelf = async () => { const lib = library(renderer), at = lib.take(GROUNDS.map((g) => ['albedo', 'normal'].map((k) => (OWN[g] ? './terrain/' + OWN[g][k]  : dir + meta.grounds[g][k])).concat((OWN[g] || meta.grounds[g]).tile_m))); return { lib, at }; };
  // the five grounds at 2048, compressed on the graphics card (texarray.js), as the houses
  const [splatA, splatB, tex] = await Promise.all([splat(meta.splat.files[0]), splat(meta.splat.files[1]),
    PAINT_LITE ? packedArrays(GROUNDS.map((g) => (OWN[g] ? './terrain/' + OWN[g].albedo : dir + meta.grounds[g].albedo)), GROUNDS.map((g) => (OWN[g] ? './terrain/' + OWN[g].normal : dir + meta.grounds[g].normal)), texSize, renderer, 'ground', false, { hao: !PAINT_LITE, skip: PAINT_LITE ? [6] : [] }) : shelf()]);
  { const hs = []; for (let k = 0; k < near.length; k += 97) if (Number.isFinite(near[k])) hs.push(near[k]); hs.sort((a, b) => a - b);
    meta.altLow = hs[Math.floor(hs.length * 0.08)]; meta.altHigh = hs[Math.floor(hs.length * 0.97)]; }
  const wood = woods ? await Promise.all([fetch(woods + 'map.json').then((r) => r.json()), tl.loadAsync(woods + 'woods.webp')]).then(([m, t]) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; return { woods: t, woodRect: m.woods }; }, () => null) : null;
  const material = groundMaterial(meta, { splatA, splatB, ...tex });
  const N = meta.near;
  const inside = (x, y) => x > N.minX + 20 && x < N.minX + (N.nx - 1) * N.step - 20 && y > N.minY + 20 && y < N.minY + (N.ny - 1) * N.step - 20;
  const far = wideRaw ? farIn.H : farIn, F = meta.far, inNear = (x, y) => x > N.minX && x < N.minX + (N.nx - 1) * N.step && y > N.minY && y < N.minY + (N.ny - 1) * N.step;
  const wide = wideRaw ? wideLand(F, farIn, material, { skip: inNear, cut: mouths && ((x0, y0, x1, y1) => (mouths.near(x0, y0, x1, y1) ? (x, y, h) => mouths.inside(x, y, h + meta.BASE) : null)) }) : null;
  if (still) { const ground = makeGround(meta, near, far, hills); return { meta, wood, wide, farGrid: wide ? far : null, meshes: [still.use('terrain', { material }), ...(wide ? wide.meshes : [still.use('terrain-far', { material })])], material, heightAt: ground.height, ground, hills }; }
  const meshes = [new THREE.Mesh(hills ? hillsMesh(meta.near, near, hills) : gridMesh(meta.near, near), material), ...(wide ? wide.meshes : [new THREE.Mesh(gridMesh(meta.far, far, inside), material)])];
  meshes[0].name = 'terrain'; if (!wide) meshes[1].name = 'terrain-far';
  for (const m of meshes) { m.receiveShadow = true; m.castShadow = SCENE.light.landShadow; }      // (Lite: the far sun map has the hills' shade; worldlight.js)
  // (Dec 22) one ground for everyone: what stands on the land is set on the same triangles as the land is drawn with
  const ground = makeGround(meta, near, far, hills);
  return { meta, wood, wide, farGrid: wide ? far : null, meshes, material, heightAt: ground.height, ground, hills };
}
