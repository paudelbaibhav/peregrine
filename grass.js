// Layer 4b: grass, made by the graphics card only round the camera (his rule: plants only where the player sees them).
//
// Nothing about grass is stored for the map. Two square grids of grass clumps travel with the camera, snapped to
// their own spacing so the clumps don't slide: a fine one close by and a coarser one further out. For every clump
// the vertex shader works out, from the clump's place in the world alone (so it is the same clump every lap):
//   - where it stands and how high (the terrain bake's height grid),
//   - whether grass grows there at all and how thick (the terrain's ground maps: grass yes; soil a little;
//     gravel, rock, river and town ground no), with slow patches so the grass is never an even carpet,
//   - how far it is from the road edge (no grass within ROAD_CLEAR m, thickening over the next metres),
//   - which of 8 stands it shows (tools/vegetation/make_grass.py), its size, turn, colour, and a little wind.
// Clumps that should not be there shrink to nothing, and the grass shrinks away with distance (by FAR m), where the
// ground texture already shows grass.
// Each clump is three crossed cards (not single blades: a lone blade is thinner than a pixel at a few metres and
// millions of blades choke a laptop; three.js forum, "Optimizing 3M instanced grass").
import { squeezePicture } from './engine/modelpics.js';
import * as THREE from 'three';
import { keepLeaves } from './leafcut.js';
import { BASE } from './trackmesh.js';
import { coverAt } from './hills.js';
import { S as SCENE } from './scenery.js';
import { made } from './engine/made.js';
import { wildAt } from './vegplace.js';

export const ROAD_CLEAR = 1.2, ROAD_FADE = 1.8, FAR = SCENE.grass[SCENE.grass.length - 1].to;   // (Dec 21, his drive: "need more grass": right up to the shoulder, and further out)
const PATCHES = SCENE.grass;              // n x n clumps, spacing m, size boost, fade in/out by distance (m)
// blocks: the grid is cut into blocks x blocks pieces, so what lies behind the camera or past the last blade isn't drawn

function clumpGeometry() {
  const pos = [], uv = [], nrm = [], idx = [];
  for (let c = 0; c < 3; c++) {
    const a = c * Math.PI / 3, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5, b = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u * 2 - 1) * dx, v, (u * 2 - 1) * dz); uv.push(u, v); nrm.push(0, 1, 0);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

// metres from the road edge on the terrain's fine grid, 2 m cells, 0.1 m units (0..25.5 m)
function roadTexture(meta, road, home) {
  const N = meta.near, step = 2, nx = Math.ceil((N.nx - 1) * N.step / step) + 1, ny = Math.ceil((N.ny - 1) * N.step / step) + 1;
  const d = made('grass.road', () => { const d = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = N.minX + i * step, y = N.minY + j * step, r = road(x, y);
      d[j * nx + i] = home && home.covers(x, y, 2) ? 0 : Math.max(0, Math.min(255, Math.round(r.edge * 10)));      // (none on the home's paving, homestead.js)
    }
    return d; });
  const t = new THREE.DataTexture(d, nx, ny, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;   // rows of 905 bytes: no 4-byte padding
  return { tex: t, rect: new THREE.Vector4(N.minX, N.minY, (nx - 1) * step, (ny - 1) * step) };
}
// the same past the fine grid, a point every 4 m (the wide land, Dec 25): how high the land lies and how far it is to a road
function wideTextures(meta, wide, road) {
  const F = meta.far, d = made('grass.road.wide', () => { const d = new Uint8Array(F.nx * F.ny * 2); for (let j = 0, k = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++, k += 2) { const x = F.minX + i * F.step, y = F.minY + j * F.step, r = road(x, y), w = wildAt(r, x, y); d[k] = Math.max(0, Math.min(255, Math.round(r.edge * 10))); d[k + 1] = Math.round(127 * w.tall + (w.tall ? 0 : 0)) + (w.sal > 0.3 ? 128 : 0); } return d; });      // (and what grows there: up to 127 the tall grass, 128 the green floor of the forest)
  const h = new THREE.DataTexture(wide, F.nx, F.ny, THREE.RedFormat, THREE.FloatType), t = new THREE.DataTexture(d, F.nx, F.ny, THREE.RGFormat, THREE.UnsignedByteType);
  h.minFilter = h.magFilter = THREE.NearestFilter; h.needsUpdate = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return { h, t };
}

export async function makeGrass({ renderer = null, scene, camera = null, heightAt = null, meta, near, wide = null, splatA, splatB, maps = null, road, home = null, ground = null, cover = null, dir = './vegetation/' }) {
  let info;
  try { const r = await fetch(dir + 'grass.json'); if (!r.ok) return null; info = await r.json(); } catch { return null; }
  let cards = await new THREE.TextureLoader().loadAsync(dir + 'grass_cards.png');
  cards.colorSpace = THREE.SRGBColorSpace; cards.anisotropy = 4; if (renderer) cards = await squeezePicture(renderer, cards, dir + 'grass_cards.png');
  const N = meta.near, S = meta.splat;
  // the land's height, and how much grass grows there where the hills were carved (-1: ask the ground maps). (Dec 22: a point
  // every 2 m with the carved hills in it; the 4 m grid alone left the tufts hanging over the gullies)
  const fine = ground && ground.hills, hs = fine ? 2 : N.step, hx = fine ? (N.nx - 1) * (N.step / 2) + 1 : N.nx, hy = fine ? (N.ny - 1) * (N.step / 2) + 1 : N.ny;
  const hd = made('grass.height', () => { const hd = new Float32Array(hx * hy * 2); hd.step = 2;
  for (let j = 0, k = 0; j < hy; j++) for (let i = 0; i < hx; i++, k++) {
    if (!fine) { hd[2 * k] = near[k]; hd[2 * k + 1] = -1; continue; }
    const x = N.minX + i * hs, y = N.minY + j * hs; hd[2 * k] = ground.height(x, y) - BASE; const g = coverAt(fine, x, y) ? cover(x, y) : null; hd[2 * k + 1] = g ? Math.max(0, g.grass * 1.15 - g.crag) : -1;
    hd[2 * k] = Math.round(hd[2 * k] * 64) / 64; hd[2 * k + 1] = Math.round(hd[2 * k + 1] * 128) / 128;      // (to 1.5 cm: it packs to half)
  } return hd; });
  const hTex = new THREE.DataTexture(hd, hx, hy, THREE.RGFormat, THREE.FloatType);
  hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.needsUpdate = true;
  // the ground's own two maps where they are loaded (the same pixels; a second copy took 17 MB), else made here
  const sTex = maps && maps.pgSplatA ? [maps.pgSplatA.value, maps.pgSplatB.value] : [splatA, splatB].map((px) => {
    const t = new THREE.DataTexture(px, S.nx, S.ny, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  });
  const R = roadTexture(meta, road, home), W = wide ? wideTextures(meta, wide, road) : null, F = meta.far;
  const uniforms = {
    pgTime: { value: 0 },
    pgHeight: { value: hTex }, pgHRect: { value: new THREE.Vector4(N.minX, N.minY, hs, 0) },
    pgSplatA: { value: sTex[0] }, pgSplatB: { value: sTex[1] },
    pgSRect: { value: new THREE.Vector4(S.minX - S.step / 2, S.minY - S.step / 2, S.nx * S.step, S.ny * S.step) },
    pgRoad: { value: R.tex }, pgRRect: { value: R.rect },
    pgTileM: { value: info.tiles.map((t) => t.tile_m) },
    // each tuft's colour pulled to the ground's own grass colour (terrain bake), so grass and ground read as one field
    pgTileTint: { value: info.tiles.map((t) => new THREE.Vector3(...(t.tint || [1, 1, 1]))) },
    ...(W ? { pgWide: { value: W.h }, pgWideRoad: { value: W.t }, pgWRect: { value: new THREE.Vector4(F.minX, F.minY, F.step, 0) } } : {}),
    pgRoadClear: { value: new THREE.Vector2(ROAD_CLEAR, ROAD_FADE) },
  };
  const meshes = [];
  for (const P of PATCHES) {
    const m = new THREE.MeshStandardMaterial({ map: cards, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      THREE.Material.prototype.onBeforeCompile.call(m, sh);   // the haze (light.js)
      Object.assign(sh.uniforms, uniforms);
      keepLeaves(sh, 0.2, 0.85, 0.5);
      sh.uniforms.pgPatch = { value: new THREE.Vector4(P.step, P.boost, P.from, P.to) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec2 pgCell;
uniform float pgTime;
uniform highp sampler2D pgHeight; uniform vec4 pgHRect;
uniform sampler2D pgSplatA, pgSplatB, pgRoad; uniform vec4 pgSRect, pgRRect, pgPatch;
uniform float pgTileM[8]; uniform vec3 pgTileTint[8]; uniform vec2 pgRoadClear;
varying vec3 vPgTint; varying float vPgH;
float pgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pgNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pgHash(i), pgHash(i + vec2(1, 0)), f.x), mix(pgHash(i + vec2(0, 1)), pgHash(i + vec2(1, 1)), f.x), f.y); }
${W ? `uniform highp sampler2D pgWide; uniform sampler2D pgWideRoad; uniform vec4 pgWRect;
bool pgInNear(vec2 g) { vec2 f = (g - pgHRect.xy) / pgHRect.z, s = vec2(textureSize(pgHeight, 0) - 1); return f.x >= 0.0 && f.y >= 0.0 && f.x <= s.x && f.y <= s.y; }
float pgWideAt(vec2 g) {          // the same on the wide land: the cells are cut corner to corner, turned from one to the next (landgrid.js)
  vec2 f = (g - pgWRect.xy) / pgWRect.z; ivec2 sz = textureSize(pgWide, 0); if (f.x < 0.0 || f.y < 0.0 || f.x > float(sz.x - 1) || f.y > float(sz.y - 1)) return -1e4;
  ivec2 i = ivec2(floor(f)); vec2 u = fract(f); float a = texelFetch(pgWide, i, 0).r, b = texelFetch(pgWide, i + ivec2(1, 0), 0).r, c = texelFetch(pgWide, i + ivec2(0, 1), 0).r, d = texelFetch(pgWide, i + ivec2(1, 1), 0).r;
  if (((i.x + i.y) & 1) == 0) return u.x >= u.y ? a + u.x * (b - a) + u.y * (d - b) : a + u.y * (c - a) + u.x * (d - c);
  return u.x + u.y <= 1.0 ? a + u.x * (b - a) + u.y * (c - a) : d + (1.0 - u.x) * (c - d) + (1.0 - u.y) * (b - d);
}` : ''}
float pgGround(vec2 g) {          // terrain height (scene y) at ground point g = (east, north), bilinear on the fine grid
  vec2 f = (g - pgHRect.xy) / pgHRect.z; ivec2 sz = textureSize(pgHeight, 0);
  if (f.x < 0.0 || f.y < 0.0 || f.x > float(sz.x - 1) || f.y > float(sz.y - 1)) return ${W ? 'pgWideAt(g)' : '-1e4'};
  ivec2 i = ivec2(floor(f)); vec2 u = fract(f);
  float a = texelFetch(pgHeight, i, 0).r, b = texelFetch(pgHeight, i + ivec2(1, 0), 0).r;
  float c = texelFetch(pgHeight, i + ivec2(0, 1), 0).r, d = texelFetch(pgHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
  float pgStep = pgPatch.x;
  vec2 pgCellW = floor(cameraPosition.xz / pgStep) + pgCell;            // this clump's cell, fixed in the world
  vec2 pgR = vec2(pgHash(pgCellW), pgHash(pgCellW + 17.3));
  vec2 pgXZ = (pgCellW + 0.15 + 0.7 * pgR) * pgStep;                     // scene x, z
  vec2 pgG = vec2(pgXZ.x, -pgXZ.y);                                      // ground: east, north
  float pgY = pgGround(pgG);
  vec4 sa = texture(pgSplatA, (pgG - pgSRect.xy) / pgSRect.zw), sb = texture(pgSplatB, (pgG - pgSRect.xy) / pgSRect.zw);
  float pgTurf = texelFetch(pgHeight, clamp(ivec2((pgG - pgHRect.xy) / pgHRect.z + 0.5), ivec2(0), textureSize(pgHeight, 0) - 1), 0).g; ${W ? 'bool pgIn = pgInNear(pgG); if (!pgIn) pgTurf = -1.0;' : ''}
  float dens = clamp(sa.r * 1.15 + sa.g * 0.25 - sa.b * 1.5 - sa.a * 2.0 - sb.r * 2.0 - sb.g * 2.5, 0.0, 1.0);
  if (pgTurf >= 0.0) dens = clamp(pgTurf - sb.r * 2.0, 0.0, 1.0);          // (the carved hills)
  dens *= 1.0 - 0.8 * (1.0 - sb.a);                                       // step 7: few tufts on the harvested fields (field map, 1 - alpha)
  dens *= mix(0.45, 1.0, smoothstep(0.3, 0.7, 0.6 * pgNoise(pgG / 9.0) + 0.4 * pgNoise(pgG / 31.0 + 5.0)));
  float edge = texture(pgRoad, (pgG - pgRRect.xy) / pgRRect.zw).r * 25.5;${W ? ' if (!pgIn) edge = texture(pgWideRoad, ((pgG - pgWRect.xy) / pgWRect.z + 0.5) / vec2(textureSize(pgWideRoad, 0))).r * 25.5;\n  float pgWild = pgIn ? 0.0 : texelFetch(pgWideRoad, clamp(ivec2((pgG - pgWRect.xy) / pgWRect.z + 0.5), ivec2(0), textureSize(pgWideRoad, 0) - 1), 0).g * 255.0, pgSal = step(127.5, pgWild), pgTall = clamp((pgWild - 128.0 * pgSal) / 127.0, 0.0, 1.0); dens = max(dens, max(pgTall, 0.75 * pgSal));      // (the wild land: vegplace.js wildAt)' : '\n  float pgSal = 0.0, pgTall = 0.0;'}
  float pgCrop = 1.0;${W ? ' if (!pgIn) { dens *= smoothstep(0.35, 1.7, edge + 1.1 * (pgNoise(pgG * 0.45) - 0.5)); pgCrop = mix(0.38, 1.0, smoothstep(0.4, 3.8, edge)); } else' : ''}      // (past the lap the grass creeps in over the shoulder, low where wheels and hooves pass)
  dens *= smoothstep(pgRoadClear.x, pgRoadClear.x + pgRoadClear.y, edge);
  float dist = length(pgXZ - cameraPosition.xz);
  float fade = smoothstep(pgPatch.z - 4.0, pgPatch.z, dist) * (1.0 - smoothstep(pgPatch.w * 0.75, pgPatch.w, dist));
  if (pgPatch.z <= 0.0) fade = 1.0 - smoothstep(pgPatch.w * 0.75, pgPatch.w, dist);
  // grassy ground is nearly all covered. (Strictly below, never equal: on a graphics card the hash can come out exactly
  // 0 for about one clump in a thousand, and step(0, 0) = 1 put those clumps on the road.)
  float kp = smoothstep(0.05, 0.45, dens);
  kp = clamp(kp * mix(1.0, 2.1 * smoothstep(0.30, 0.68, 0.55 * pgNoise(pgG / 3.7 + 21.0) + 0.45 * pgNoise(pgG / 1.6 + 8.0)), 1.0 - kp), 0.0, 1.0);      // thin grass stands in drifts with bare ground between, not strewn one by one
  float keep = (kp > 0.001 && pgHash(pgCellW + 3.1) < kp) ? 1.0 : 0.0;
  keep *= step(-1e3, pgY);
  // what stands here: patches of one kind of grass run into the next over ten to forty metres, damp ground greener, crests drier
  float q = pgHash(pgCellW + 7.7), pgDamp = clamp(1.25 * (0.6 * pgNoise(pgG / 37.0 + 3.0) + 0.4 * pgNoise(pgG / 11.0 + 9.0)) - 0.12 + 0.35 * pgSal, 0.0, 1.0), z = pgNoise(pgG / 14.0 + 2.0), tile;
  if (pgTall > 0.3) { tile = q < 0.62 ? 2.0 : 3.0; keep *= step(pgHash(pgCellW + 5.5), 0.62); }
  else if (pgSal > 0.5) tile = q < 0.34 ? 7.0 : q < 0.62 ? 0.0 : q < 0.86 ? 1.0 : 5.0;
  else tile = q < 0.10 + 0.55 * pgDamp * pgDamp ? 0.0 : q < 0.42 + 0.20 * z ? 5.0 : q < 0.60 + 0.28 * z ? 4.0 : q < 0.90 ? 1.0 : q < 0.985 ? 6.0 : 7.0;
  float pgBig = pgHash(pgCellW + 9.9); float size = pgTileM[int(tile)] * (0.62 + 0.50 * pgBig + 0.45 * pgBig * pgBig * pgBig) * mix(0.72, 1.22, pgNoise(pgG / 5.5 + 11.0)) * pgPatch.y * mix(0.6, 1.0, dens) * keep * fade * pgCrop;
  float yaw = pgHash(pgCellW + 1.3) * 6.2831853;
  vec3 p = position;
  p.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * p.xz;
  // wind: two slow waves across the field, more at the tips
  float w = sin(pgTime * 1.6 + pgXZ.x * 0.21 + pgXZ.y * 0.17) * 0.6 + sin(pgTime * 3.3 + pgXZ.x * 0.7) * 0.25;
  // (Dec 21) gusts you can watch cross the field: bands of stronger wind travelling downwind at about 5 m/s, broken
  // up along their length so no two are alike (Ghost of Tsushima's wind over the grass); the grass leans with them
  float pgGph = dot(pgXZ, vec2(0.8, 0.6)) * 0.018 - pgTime * 0.09 + 1.7 * sin(dot(pgXZ, vec2(-0.6, 0.8)) * 0.011 + pgTime * 0.03);
  float pgGust = pow(0.5 + 0.5 * sin(pgGph * 6.2831853), 7.0) * smoothstep(0.25, 0.6, fract(sin(floor(pgGph) * 91.7) * 4375.85) + 0.3);
  w += pgGust * 1.4;
  p.xz += vec2(0.8, 0.6) * (w * 0.12 + pgGust * 0.18) * p.y * p.y;
  p.y *= 1.0 + 2.3 * pgTall * smoothstep(1.2, 5.0, edge); p.xz *= 1.0 + 0.75 * pgTall;      // (elephant grass: 2 to 3 m)
  p.y *= mix(1.0, mix(0.65, 0.95, pgTall), smoothstep(15.0, 60.0, dist));                   // further out: lower, so it reads as a field, not bushes
  vec3 transformed = vec3(pgXZ.x, pgY - 0.03, pgXZ.y) + p * size;
  vPgH = position.y;
  float t = clamp(0.65 * pgDamp + 0.35 * pgHash(pgCellW + 4.4), 0.0, 1.0);      // from bleached straw through olive to green, patch by patch and a little clump by clump
  vPgTint = (1.0 + 0.14 * pgGust) * pgTileTint[int(tile)] * mix(vec3(1.10, 0.95, 0.78), vec3(0.68, 0.90, 0.58), t) * (0.78 + 0.44 * pgHash(pgCellW + 6.6)) * mix(vec3(0.62, 0.60, 0.52), vec3(1.0), smoothstep(0.15, 0.75, dens));      // (poor thin grass on stony or shaded ground: browner and darker)
  vPgTint = mix(vPgTint, vPgTint * mix(vec3(0.74, 0.90, 0.56), vec3(1.05, 0.90, 0.66), smoothstep(0.2, 0.9, position.y)), pgTall);
  #ifdef USE_MAP
  vMapUv = (vec2(mod(tile, 2.0), floor(tile / 2.0)) + uv) * vec2(0.5, 0.25);
  #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPgTint; varying float vPgH;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;   // both sides of a card lit alike (no flip for the back face)')
        .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.a *= 1.0 - smoothstep(0.935, 0.965, vPgH);      // (nothing is drawn up there: in the picture's small copies the feet of the stand above showed through, as orange lines hanging over the tall grass)
  { float far_ = smoothstep(10.0, 34.0, length(vViewPosition)), foot_ = fract(sin(floor(vMapUv.x * 83.0) * 12.9898 + floor(vMapUv.y * 4.0) * 4.1) * 43758.5453); diffuseColor.a *= mix(1.0, smoothstep(0.0, 0.10, vPgH - 0.13 * foot_ * foot_), far_); }      // (further off a stand has no straight foot: it read as a pale box set on the ground)
  diffuseColor.rgb *= vPgTint * mix(0.50, 1.0, smoothstep(0.0, 0.38, vPgH));   // darker at the root, where blades shade each other`)
        // inside a clump the blades hide most of the sky from each other: only part of the sky light reaches them
        // and blades are matte: no mirror of the blue sky (without these, grass in shade glowed pale blue against the ground)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= 1.2;\n  #if defined( USE_ENVMAP )\n  reflectedLight.indirectDiffuse += dot(iblIrradiance, vec3(0.3, 0.5, 0.2)) * vec3(0.05, 0.05, 0.034) * smoothstep(-0.2, 0.6, vPgH);   // (Dec 22: a blade has a dull waxy skin; without it straw in the shade, lit by blue sky alone, went black. Doubled for the deep shade of the jungle)\n  #endif\n  reflectedLight.indirectSpecular *= 0.0; reflectedLight.directSpecular *= 0.3;');
    };
    m.customProgramCacheKey = () => 'pg-grass-' + P.n + '-' + P.step;
    const one = clumpGeometry(), B = P.blocks, b = P.n / B, half = b * P.step / 2;
    for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
      const geo = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(one.attributes)) geo.setAttribute(k, a); geo.setIndex(one.index);
      const cell = new Float32Array(b * b * 2); for (let j = 0, k = 0; j < b; j++) for (let i = 0; i < b; i++) { cell[k++] = bi * b + i - P.n / 2; cell[k++] = bj * b + j - P.n / 2; }
      geo.setAttribute('pgCell', new THREE.InstancedBufferAttribute(cell, 2)); geo.instanceCount = b * b;
      // where the block's middle stands from the camera, and the nearest and furthest of its ground
      const ox = (bi * b + b / 2 - P.n / 2) * P.step, oz = (bj * b + b / 2 - P.n / 2) * P.step, nearest = Math.hypot(Math.max(0, Math.abs(ox) - half), Math.max(0, Math.abs(oz) - half)), furthest = Math.hypot(Math.abs(ox) + half, Math.abs(oz) + half);
      if (nearest > P.to + P.step || furthest < P.from - 4 - P.step) continue;                       // (its shader draws none there: grass.js fade)
      const mesh = new THREE.Mesh(geo, m), ball = geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'tree-grass-' + P.step; mesh.matrixAutoUpdate = false;
      if (camera) mesh.intersectsFrustum = function (f) {
        const x = camera.position.x + ox, z = camera.position.z + oz, h = heightAt ? heightAt(x, -z) : camera.position.y;
        ball.center.set(x, h, z); ball.radius = half * 1.5 + 2.5 + (heightAt ? half * 0.8 : 60);     // (the ground's rise across the block, a tussock's height)
        return f.intersectsSphere(ball);
      };
      else mesh.frustumCulled = false;
      scene.add(mesh); meshes.push(mesh);
    }
  }
  return { meshes, uniforms, clumps: PATCHES.reduce((n, P) => n + P.n * P.n, 0), update(t) { uniforms.pgTime.value = t; } };
}
