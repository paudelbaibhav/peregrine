// Draws layer 6 (houses.js) in the browser: the Newari houses made in Blender (houses/houses.glb) placed along the
// city streets. Same approach as roadmat.js: one three.js standard material (so the sun, shadows, sky light and haze
// work as on everything else), its colour, roughness and bumps taken from one texture array (houses/tex/, packed by
// tools/houses/pack_house_textures.py from his Poly Haven 4K sets at 2048, squeezed into GPU-compressed arrays on
// load by bcpack.js on a few workers; parallax and anti-repeat in SURFACE below). Each part of a house carries a "slot" (wall, roof, wood, ...) and each house
// says which wall and roof it has, so the whole city is one material.
// Houses are merged into blocks of about 60 m of street, each block twice: near (full detail) and far (walls, roof,
// flat windows), swapped by distance. Only the blocks in view are drawn.
// For the chase camera (a later fix): every house block mesh has userData.solid = true, and `boxes` lists each
// house as a box (front on the wall line, depth, height) in three.js coordinates.
import { openModel } from './engine/shapes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BASE } from './trackmesh.js';
import { packedArrays } from './texarray.js';
import { library, LIB_GLSL } from './engine/library.js';
import { made } from './engine/made.js';
import { housePlan, footprint, houseSolid, allHouses } from './houses.js';
import { dress, setTrades } from './windows.js';
import { cityWalls, gapWalls, wallMesh } from './citywalls.js';
import { homeMesh } from './homemesh.js';
import { roadPlan } from './road.js';
import { windUniforms, WIND_GLSL } from './wind.js';
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { houseLite } from './litepaint.js';

const FAR_LOD = SCENE.houses.far;      // m: past this a block draws its far version
const BLOCK = SCENE.houses.block;         // m of street per block

// The three texture arrays the house material reads:
//   alb  colour + roughness  (2048, BC3 compressed)
//   nrm  normal x, y         (2048, BC5 compressed)
//   hao  height (lattice: cut-out), AO  (1024, BC5 compressed)
// (texarray.js packs them and keeps them between starts.) ?housetex=1024: half the size.
const houseTextures = async (dir, L, size, renderer, tiles) => !PAINT_LITE ? (() => { const lib = library(renderer), at = lib.take(L.map((n, i) => [`${dir}tex/${n}_albedo.webp`, `${dir}tex/${n}_normal.webp`, n === 'rooms' ? 12 : n === 'fronts' ? 8 : tiles[i]])); return { lib, at, mode: 'the shelf' }; })() : packedArrays(L.map((n) => `${dir}tex/${n}_albedo.webp`), L.map((n) => `${dir}tex/${n}_normal.webp`), size || 1024, renderer, 'houses', new URLSearchParams(location.search).get('housetex') === '1024', { skip: PAINT_LITE ? [L.indexOf('rooms')] : [] });

// slot -> texture layer (W and R come from the house; P, D ... are the same on every house)
function slotLayer(slot, L) {
  return { T: L.indexOf('plaster'), D: L.indexOf('wood'), P: L.indexOf('planks'), S: L.indexOf('stone'), F: L.indexOf('stone'),
    L: L.indexOf('lattice'), K: L.indexOf('black'), G: L.indexOf('gold'), U: L.indexOf('plaster_rough') }[slot];
}

// How the house surfaces look up close and far off (step 1 of the city plan, Dec 21):
//   PARALLAX  brick joints, tile laps and stone sink into the wall within `near` m of the camera (parallax occlusion
//             mapping on the height packed from each set's normal map; real relief per layer in layers.json "depth")
//   MACRO     breaks the repeat of a tiled texture across a long wall: a slow world-space wobble in brightness and
//             roughness, and each house's wall and roof textures start at their own offset
//   WEAR      (step 3) grime splashed up the foot of every wall (to about `grime` m, ragged), rain streaks down the
//             walls (strongest on render), faded paint (`paintKeep` of the colour where it is most faded), render
//             fallen off in patches showing the brick (patches where noise passes `peel`; more near the ground),
//             lichen and dirt on old roof tiles (`lichen` at most). All from world-space noise: no two walls alike.
export const SURFACE = { parallax: { near: 10, far: 24, steps: [6, 14] }, macro: { scales: [3.1, 11.0], bright: 0.13, rough: 0.08 },
  // WALLS (Dec 23): the small walls between the houses (citywalls.js), in this same material. The mud is washed out of their joints (`joint`: how dark
  // they lie), moss sits in what is left, black growth under the top and in runs down the face, damp from the street up to about `damp` m with a rim of
  // salt over it, and old lime plaster in patches; `sink`: how deep the joints go at least, m
  walls: { joint: 0.42, damp: 0.42, sink: 0.022 },
  wear: { grime: 0.9, streak: 0.16, paintKeep: 0.55, peel: 0.72, lichen: 0.5 } };

// OPENINGS (Dec 22): how a window, a door or a shop is drawn (windows.js says which is what). One flat pane; behind it, by depth:
//   glass     mirrors the sky, the house across and the sun (worldlight.js wlReflect); each pane a little out of true, dust in its corners
//   grille    iron bars 4 cm behind the glass, drawn as the share of a pixel they cover, so they fade instead of shimmering
//   curtain   a printed cloth 9 cm behind it, stirred by the wind and by the car's own air
//   room      a picture of a room made in Blender with its depth: the view ray walks into it (`steps`: from straight ahead to a slant, within `far` m), so a
//             table moves against the wall behind it. Lit by the light that reaches this very pane, and where the sun gets through
//             the opening it lies on the floor and the walls.
// stored: the pictures are kept `stored` times brighter than they are (pack_rooms.py GAIN); eye: how much brighter than true the inside
// is shown (an eye looking into a room opens up; a camera would show nearly black).
export const OPENINGS = { stored: 2.5, eye: 1.9, shopEye: 1.55, steps: [8, 30], near: 22, far: 48, shop: [2.6, 2.2, 2.4, 1.25], home: [3.0, 2.3, 3.0, 0.7], cam: 2.5, curtain: 0.09, grille: 0.04 };
// paint on wooden frames, shutters and doors (windows.js PAINTS: 1 green, 2 blue, 3 cream, 4 maroon, 5 turquoise, 6 bare teak, 7 dark oil; 0: no paint), linear
const PAINT = [[0.075, 0.04, 0.024], [0.06, 0.17, 0.1], [0.06, 0.19, 0.34], [0.5, 0.44, 0.33], [0.2, 0.035, 0.03], [0.07, 0.28, 0.27], [0.24, 0.13, 0.065], [0.075, 0.04, 0.024]];
// two materials of one colour each: black plastic and rubber (tanks, cables), and gilded copper (the temples' finials). They used to
// take two texture layers of 2048 x 2048, where the rooms and what hangs in the openings are now.
const PLAIN = ['black', 'gold'];

const OPENING_GLSL = (f, rooms, fronts) => { const O = OPENINGS, v4 = (a) => `vec4(${a.map(f).join(', ')})`; return `
${WIND_GLSL}
vec3 hsSkyCol = vec3(1.0), hsSunCol = vec3(1.0); float hsShine = 1.0;      // an opening's colour in sky light and in the sun, and how much it mirrors
// the share of [x - w/2, x + w/2] covered by bars of width b that stand every p metres: no line thinner than a pixel is ever drawn as one
float hsBars(float x, float p, float b, float w) {
  w = max(w, 1e-4); float a = (x - 0.5 * w) / p, c = (x + 0.5 * w) / p, k = b / p;
  return clamp(((floor(c) * k + min(fract(c), k)) - (floor(a) * k + min(fract(a), k))) * p / w, 0.0, 1.0);
}
// what is seen through the pane at uvm (m from its lower left corner)
void hsOpening(float room, vec2 uvm, vec4 lk, vec2 gx, vec2 gy, float dist, float pixel) {
  vec3 col, sunCol;
  float c1 = floor(-lk.z + 0.5), c2 = floor(-lk.w + 0.5), cur = floor(c1 / 1024.0), W = mod(c1, 1024.0) * 0.01, H = mod(c2, 512.0) * 0.01, flags = floor(c2 / 512.0), seed = lk.y;
  float state = mod(cur, 8.0), cloth = floor(cur / 8.0);
  bool glass = mod(flags, 2.0) > 0.5, lattice = mod(floor(flags / 2.0), 2.0) > 0.5, grille = mod(floor(flags / 4.0), 2.0) > 0.5, mirror = mod(floor(flags / 8.0), 2.0) > 0.5, atFloor = flags > 15.5, shop = room < 7.5;
  vec4 R = shop ? ${v4(O.shop)} : ${v4(O.home)};       // the room: width, height, depth, the height its picture was taken from
  vec3 n = normalize(vHsN), T = normalize(vec3(n.z, 0.0, -n.x)), d = vHsPos - cameraPosition;
  vec3 r = vec3(dot(d, T), d.y, max(-dot(d, vec3(n.x, 0.0, n.z)), 0.015 * length(d))); r /= r.z;      // metres sideways and up for each metre in
  vec3 S = vec3(dot(wlSunDir, T), wlSunDir.y, dot(wlSunDir, vec3(n.x, 0.0, n.z)));                      // toward the sun: right, up, out
  vec2 px = abs(gx) + abs(gy);                                                                          // a pixel's width on the pane, m
  float r1 = fract(seed * 17.31), r2 = fract(seed * 53.7), r3 = fract(seed * 91.3);

  // ---- the room
  float k = max(1.0, (W + 0.1) / R.x); R.xyz *= vec3(k, max(1.0, H / R.y), 1.0);
  vec2 off = vec2(shop ? 0.5 * (R.x - W) : (R.x - W) * (0.15 + 0.7 * r1), shop || atFloor ? 0.0 : min(0.75, R.y - H));
  vec2 p0 = off + uvm, g = mirror ? vec2(-1.0, 1.0) : vec2(1.0); if (mirror) p0.x = R.x - p0.x;
  vec3 e = vec3(r.xy * g, 1.0);
  vec3 tw = vec3((e.x > 0.0 ? R.x - p0.x : -p0.x) / (abs(e.x) < 1e-4 ? 1e-4 : e.x), (e.y > 0.0 ? R.y - p0.y : -p0.y) / (abs(e.y) < 1e-4 ? 1e-4 : e.y), R.z);
  float t = clamp(min(tw.x, min(tw.y, tw.z)), 0.0, R.z);
  vec2 cam = vec2(0.5 * R.x, R.w), cell = vec2(mod(room, 4.0), 3.0 - floor(room / 4.0));
  #define HS_PIC(z) ((cell + 0.012 + 0.976 * clamp((cam + (p0 + e.xy * (z) - cam) * (${f(O.cam)} / (${f(O.cam)} + (z)))) / R.xy, 0.0, 1.0)) * 0.25)
  // a pixel's width on the picture, worked out from the distance (no dFdx in here: graphics cards on Windows would then run this
  // whole function for every brick too, to have the neighbours' values)
  float pane = max(-dot(d, vec3(n.x, 0.0, n.z)), 0.1), foot = 1.2 * pixel * dist;
  #define HS_FOOT(z) (foot * (1.0 + (z) / pane) * (${f(O.cam)} / (${f(O.cam)} + (z))) * 0.244 / R.x)
  float slant = length(e.xy), walk = (1.0 - smoothstep(${f(O.near)}, ${f(O.far)}, dist)) * (1.0 - smoothstep(3.5, 7.0, slant));
  if (walk > 0.0) {       // into the picture's depth: the first spot where the ray meets what stands there. Where it dives behind an edge instead (the
    // depth jumps there) it passes behind and goes on: a picture has no backs, and without this, things seen at a slant smear into stripes
    #define HS_IN(zz) ((zz) - textureLod(lbHao, vec3(HS_PIC(zz), hsAt[int(${rooms})].x), 0.0).r * R.z - 0.012)
    float n0 = clamp(ceil(slant * t / 0.075), ${f(O.steps[0])}, ${f(O.steps[1])}), dz = t / n0, z0 = 0.0, was = -1.0;      // (a step is at most about 8 cm sideways)
    for (int i = 1; i <= ${O.steps[1]}; i++) {
      if (float(i) > n0) break;
      float z = dz * float(i), b = HS_IN(z);
      if (b > 0.0 && was <= 0.0) {
        float lo = z0, hi = z, bh = b; for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi), bm = HS_IN(m); if (bm > 0.0) { hi = m; bh = bm; } else lo = m; }
        if (bh < 0.07) { t = mix(t, hi, walk); break; }
      }
      was = b; z0 = z;
    }
  }
  vec2 q = HS_PIC(t); float fq = HS_FOOT(t);
  // looking past something onto a spot the picture never saw (it shows the thing in front there): a blurred guess, not a second copy of it
  if (walk > 0.0) { float ghost = 1.0 + 6.0 * walk * smoothstep(0.12, 0.35, t - textureLod(lbHao, vec3(q, hsAt[int(${rooms})].x), 0.0).r * R.z); fq *= ghost; }
  vec2 dx = vec2(fq, 0.0), dy = vec2(0.0, fq);
  vec3 pic = hsLinear(lbGet(0, q, hsAt[int(${rooms})], dx, dy).rgb) * ${f(1 / O.stored)};
  // shelves along a side wall, seen at a slant: the picture was taken from straight ahead and hardly saw them, so they'd stretch. They hold the
  // same goods as the back wall, which it saw face on: show those there
  if (walk > 0.0 && abs(e.x) > 0.3 && (room < 0.5 || abs(room - 4.5) < 1.0 || (abs(room - 6.0) < 0.5 && e.x < 0.0))) {
    float zs = ((e.x > 0.0 ? R.x - 0.29 : 0.29) - p0.x) / e.x, ys = p0.y + e.y * zs, zb = R.z - 0.3, along = (zs - 0.36) / (R.z - 0.7);
    vec2 q2 = (cell + 0.012 + 0.976 * clamp((cam + (vec2(0.12 + (R.x - 0.24) * clamp(along, 0.0, 1.0), clamp(ys, 0.0, R.y)) - cam) * (${f(O.cam)} / (${f(O.cam)} + zb))) / R.xy, 0.0, 1.0)) * 0.25;
    float on = walk * smoothstep(0.3, 0.65, abs(e.x)) * smoothstep(-0.01, 0.02, along) * smoothstep(0.78, 0.92, ys) * step(zs - 0.25, t) * step(0.0, zs);
    vec2 d2 = vec2(foot * (1.0 + zs / pane) * (${f(O.cam)} / (${f(O.cam)} + zb)) * 0.35 / R.x, 0.0), e2 = d2.yx;
    if (on > 0.0) pic = mix(pic, hsLinear(lbGet(0, q2, hsAt[int(${rooms})], d2, e2).rgb) * ${f(1 / O.stored)} * (0.75 + 0.5 * (1.0 - along)), on);
  }
  pic *= 1.0 + 0.22 * (vec3(r1, r2, r3) - 0.5); pic *= mix(shop ? ${f(O.shopEye)} : ${f(O.eye)}, 0.75, smoothstep(0.05, 0.7, dot(pic, vec3(0.3, 0.55, 0.15))));
  // the sun through the opening: from this spot back toward the sun, does the line leave through the hole?
  float inSun = 0.0; vec3 h = vec3(p0 + e.xy * t, t);
  if (S.z > 0.03) {
    vec2 o = h.xy + vec2(S.x * g.x, S.y) * (h.z / S.z); if (mirror) o.x = R.x - o.x; o -= off;
    float w = 0.02 + 0.01 * h.z; vec2 a = smoothstep(-w, w, o) * smoothstep(-w, w, vec2(W, H) - o); inSun = a.x * a.y;
    vec2 nn = lbGet(1, q, hsAt[int(${rooms})], dx, dy).rg * 2.0 - 1.0; vec3 N = vec3(nn, -sqrt(max(0.0, 1.0 - dot(nn, nn))));       // (N.z: toward the street is minus)
    inSun *= max(0.0, dot(N, vec3(S.x * g.x, S.y, -S.z))) / max(S.z, 0.12);
  }
  pic = mix(vec3(dot(pic, vec3(0.3, 0.55, 0.15))), pic, 0.86);      // (seen through the dust of a street)
  vec3 lit = pic * min(2.4, 0.4 / max(max(pic.r, max(pic.g, pic.b)), 0.04));      // (what the sun does to it: as bright as a sunlit thing of that colour, no whiter)
  if (lattice) pic *= 0.42, lit *= 0.35;
  col = pic; sunCol = 0.35 * pic + lit * inSun;        // (sun that comes in lights the rest of the room a little too)

  // ---- the curtain
  if (state > 0.5) {
    float air = dist < 40.0 && !glass ? length(windAtW(vHsPos).xz) : 0.0, zc = ${f(O.curtain)}, time = uWindBase.w;
    vec2 c = uvm + r.xy * zc; float u = c.x / W, v = c.y / H, sw = (0.012 + 0.012 * air) * (1.0 - v) * sin(time * (1.1 + r1) + c.x * 5.0 + r2 * 6.28), a = px.x + 0.004;
    c.x += sw; u += sw / W; float wob = 0.012 * sin(v * 9.0 + r3 * 20.0) + sw / W;
    float s = 0.0, uu = u;       // s: metres inside the cloth's edge
    if (state < 1.5) s = 1.0;
    else if (state < 2.5) { s = (0.36 + wob - u) * W; uu = u * 1.6; }
    else if (state < 3.5) { s = (u - 0.64 - wob) * W; uu = u * 1.6; }
    else if (state < 4.5) { s = (0.27 + wob - min(u, 1.0 - u)) * W; uu = u * 1.9; }
    else if (state < 5.5) s = (0.55 - v) * H;
    else if (state < 6.5) s = (abs(u - 0.5 - 0.1 * (r1 - 0.5)) - 0.035 - 0.05 * (1.0 - v) - wob) * W;
    else s = (0.52 + wob - u) * W;
    float cover = smoothstep(-a, a, s); if (cloth > 5.5 && cloth < 6.5) cover *= 0.62;
    if (cover > 0.0) {
      float reps = max(1.0, floor(W + 0.5)), m = abs(fract(uu * reps * 0.5 + r2) * 2.0 - 1.0);
      vec2 cq = vec2((cloth + 0.03 + 0.94 * m) / 8.0, 0.993 - 0.236 * clamp((state > 4.5 && state < 5.5 ? 0.55 - v : 1.0 - v) * H / 1.6, 0.0, 1.0)), ga = vec2(gx.x * reps / W / 8.0, gx.y * 0.25 / 1.6), gb = vec2(gy.x * reps / W / 8.0, gy.y * 0.25 / 1.6);
      vec3 cc = hsLinear(lbGet(0, cq, hsAt[int(${fronts})], ga, gb).rgb); float fold = (lbGet(1, cq, hsAt[int(${fronts})], ga, gb).r * 2.0 - 1.0) * (fract(uu * reps * 0.5 + r2) > 0.5 ? 1.0 : -1.0);
      cc = mix(vec3(dot(cc, vec3(0.3, 0.55, 0.15))), cc, 0.78) * (0.7 + 0.35 * r3);   // (washed and faded)
      cc *= (1.0 + 0.55 * fold * (S.x > 0.0 ? 1.0 : -1.0)) * mix(0.62, 0.9, smoothstep(0.0, 0.25, 1.0 - v)); if (lattice) cc *= 0.6;
      col = mix(col, cc * 0.75, cover); sunCol = mix(sunCol, cc * 0.8, cover);
    }
  }
  // ---- the grille
  if (grille) {
    vec2 c = uvm + r.xy * ${f(O.grille)}; float b = max(hsBars(c.y - 0.05, 0.125, 0.013, px.y), hsBars(c.x - 0.02, 0.42, 0.016, px.x));
    col = mix(col, vec3(0.03, 0.028, 0.027), b); sunCol = mix(sunCol, vec3(0.03, 0.028, 0.027), b);
  }
  // ---- the glass: dust in the corners and rain marks, old panes that are not quite flat
  hsRough = 1.0; hsShine = 0.0; hsN = vec3(0.0, 0.0, 1.0);
  if (glass) {
    vec2 b = min(uvm, vec2(W, H) - uvm); float corner = exp(-min(b.x, b.y) * 14.0), dn = hsNoise(vHsPos * vec3(9.0, 2.5, 9.0)), dust = clamp(0.025 + 0.06 * dn * r3 + 0.16 * corner * (0.4 + dn) * (0.4 + r2), 0.0, 0.4);
    col = mix(col * vec3(0.86, 0.9, 0.87), vec3(0.42, 0.37, 0.3), dust); sunCol = mix(sunCol * vec3(0.8, 0.84, 0.81), vec3(0.42, 0.37, 0.3), dust);
    hsRough = 0.055 + 0.5 * dust; hsShine = 1.0 - 0.7 * dust;
    float w = (1.0 - smoothstep(25.0, 70.0, dist)) * 0.011; hsN = vec3((hsNoise(vHsPos * 5.3) - 0.5) * w, (hsNoise(vHsPos * 4.1 + 31.0) - 0.5) * w, 1.0);
  }
  hsSkyCol = min(max(col, 0.0), 1.5); hsSunCol = min(max(sunCol, 0.0), 1.5); hsAo = 1.0;
}`; };

function houseMaterial(tex, lay, L) {
  const nTex = lay.layers.length, tiles = [...lay.tile, 1, 1], depth = [...(lay.depth || lay.tile.map(() => 0)), 0, 0];
  const uniforms = { ...(tex.at ? { ...tex.lib.uniforms, hsAt: { value: tex.at } } : { hsAlb: { value: tex.alb }, hsNrm: { value: tex.nrm }, hsHao: { value: tex.hao } }), hsTile: { value: tiles }, hsDepth: { value: depth } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const nL = nTex + PLAIN.length, lat = L.indexOf('lattice').toFixed(1), rooms = L.indexOf('rooms').toFixed(1), fronts = L.indexOf('fronts').toFixed(1), plaster = L.indexOf('plaster').toFixed(1), plasterR = L.indexOf('plaster_rough').toFixed(1);
  const P = SURFACE.parallax, M = SURFACE.macro, W = SURFACE.wear, O = SURFACE.walls, f = (x) => x.toFixed(4), brick = L.indexOf('brick_old');
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);   // the haze uniforms (light.js)
    Object.assign(shader.uniforms, uniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 hsUv; attribute vec4 hsLook;
varying vec2 vHsUv; varying vec4 vHsLook; varying vec3 vHsPos; varying vec3 vHsN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHsUv = hsUv; vHsLook = hsLook; vHsPos = position; vHsN = normal;`);
    const lite = PAINT_LITE && houseLite(L, nTex, PAINT, W);
    shader.fragmentShader = (lite ? shader.fragmentShader.replace('#include <common>', '#include <common>' + lite.common).replace('#include <map_fragment>', lite.map + '\n  diffuseColor.rgb = clamp(col, 0.0, 4.0);') : shader.fragmentShader)
      .replace('#include <common>', lite ? '#include <common>' : `#include <common>
varying vec2 vHsUv; varying vec4 vHsLook; varying vec3 vHsPos; varying vec3 vHsN;
${LIB_GLSL}uniform vec2 hsAt[${nTex}];
uniform float hsTile[${nL}], hsDepth[${nL}];
float hsRough; vec3 hsN; float hsAo;
const vec3 hsPaint[${PAINT.length}] = vec3[](${PAINT.map((c) => `vec3(${c.map(f).join(', ')})`).join(', ')});
vec3 hsLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
float hsHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hsNoise(vec3 x) {          // value noise, 0..1
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsHash(i), hsHash(i + vec3(1, 0, 0)), f.x), mix(hsHash(i + vec3(0, 1, 0)), hsHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hsHash(i + vec3(0, 0, 1)), hsHash(i + vec3(1, 0, 1)), f.x), mix(hsHash(i + vec3(0, 1, 1)), hsHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('void main() {', (lite ? '' : OPENING_GLSL(f, rooms, fronts)) + 'void main() {')
      .replace('#include <map_fragment>', `
  // hsLook: x texture layer (+ 16 x room), y this house's own shade (0..1), z 1 on the main wall, w 1 on the roof, -(1 + paint) on painted wood;
  // both below zero on an opening (windows.js)
  // z 2: a small wall (citywalls.js): y its shade + 8 x its moss (0..7) + its plaster (0..7), w how far under its top, m / 5. z 3: one plain piece of it, y: 0.. a brick, 1.. mud, 2.. lime
  float layer = mod(floor(vHsLook.x + 0.5), 16.0);
  vec2 guX = dFdx(vHsUv), guY = dFdy(vHsUv); vec3 gvX = dFdx(vViewPosition), gvY = dFdy(vViewPosition);      // (all worked out here, outside every branch)
  vec3 col; hsRough = 1.0; hsAo = 1.0; hsN = vec3(0.0, 0.0, 1.0);
  if (vHsLook.z < -0.5) {
    hsOpening(floor((vHsLook.x + 0.5) / 16.0), vHsUv, vHsLook, guX, guY, length(vViewPosition), max(length(cross(gvX, vViewPosition)), length(cross(gvY, vViewPosition))) / dot(vViewPosition, vViewPosition));
    col = vec3(1.0);
  } else if (layer > ${(nTex - 0.5).toFixed(1)}) {
    col = layer < ${(nTex + 0.5).toFixed(1)} ? vec3(0.012) : vec3(0.55, 0.36, 0.09); hsRough = layer < ${(nTex + 0.5).toFixed(1)} ? 0.6 : 0.32;     // PLAIN
  } else {
  float t = vHsLook.y, oldWall = step(1.5, vHsLook.z), moss = 0.0, lime = 0.0;
  if (oldWall > 0.5 && vHsLook.z < 2.5) { float c = floor(t); lime = mod(c, 8.0) / 7.0; moss = floor(c / 8.0) / 7.0; t -= c; }
  float tile = hsTile[int(layer)];
  vec2 uvm = vHsUv;                                               // metres on the surface
  if (vHsLook.z > 0.5 || vHsLook.w > 0.5) uvm += vec2(fract(t * 13.7), fract(t * 7.31)) * tile;   // each house its own start
  vec2 uv = uvm / tile, gx = guX / tile, gy = guY / tile;
  // parallax occlusion: walk the view ray down into the height field, up close only
  float pDist = length(vViewPosition), relief = (vHsLook.z > 1.5 && vHsLook.z < 2.5 ? max(hsDepth[int(layer)], ${f(O.sink)}) : hsDepth[int(layer)]) * (1.0 - smoothstep(${f(P.near)}, ${f(P.far)}, pDist));
  if (relief > 0.0005) {
    vec3 n0 = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 q0 = -gvX, q1 = -gvY;
    vec2 s0 = guX, s1 = guY;
    vec3 q1p = cross(q1, n0), q0p = cross(n0, q0);
    vec3 Tm = q1p * s0.x + q0p * s1.x, Bm = q1p * s0.y + q0p * s1.y;
    float sc = inversesqrt(max(max(dot(Tm, Tm), dot(Bm, Bm)), 1e-12));
    vec3 V = normalize(vViewPosition);                            // toward the eye
    vec3 tv = vec3(dot(V, Tm * sc), dot(V, Bm * sc), dot(V, n0));
    if (tv.z > 0.08) {
      float steps = mix(${f(P.steps[1])}, ${f(P.steps[0])}, tv.z), dz = 1.0 / steps;
      vec2 dUv = -(tv.xy / tv.z) * (relief / tile) * dz;           // uv step per layer of depth
      float z = 0.0, hPrev = 1.0, zPrev = 0.0; vec2 p = uv, pPrev = uv;
      float h = lbGet(2, p, hsAt[int(layer)], gx, gy).r;
      for (int i = 0; i < 16; i++) {
        if (z >= 1.0 - h || float(i) >= steps) break;
        pPrev = p; zPrev = z; hPrev = h;
        p += dUv; z += dz;
        h = lbGet(2, p, hsAt[int(layer)], gx, gy).r;
      }
      float a = (1.0 - h) - z, b = (1.0 - hPrev) - zPrev;           // depth below the surface minus ray depth
      float w = a / (a - b + 1e-5);
      uv = mix(p, pPrev, clamp(w, 0.0, 1.0));
      if (any(isnan(uv)) || any(isinf(uv))) uv = uvm / tile;      // never sample at a bad spot
    }
  }
  vec4 A = lbGet(0, uv, hsAt[int(layer)], gx, gy), N = lbGet(1, uv, hsAt[int(layer)], gx, gy), Hh = lbGet(2, uv, hsAt[int(layer)], gx, gy);
  if (abs(layer - ${lat}) < 0.5 && Hh.r < 0.5) discard;           // the lattice's holes
  if (abs(layer - ${fronts}) < 0.5 && Hh.r < 0.5) discard;         // round a bunch of maize, a string of flowers
  col = hsLinear(A.rgb);
  if (vHsLook.w < -0.5) {                                         // painted wood: the grain shows through where hands and rain wore it
    vec3 paint = hsPaint[int(-vHsLook.w - 0.5)]; float lum = dot(col, vec3(0.3, 0.55, 0.15)), worn = smoothstep(0.5, 0.78, 0.6 * hsNoise(vHsPos * 2.3 + 7.0) + 0.4 * hsNoise(vHsPos * vec3(23.0, 5.0, 23.0)));
    col = mix(paint * (0.45 + min(lum * 9.0, 1.1)), col * 1.2, worn * 0.7); A.a = mix(0.62, A.a, worn);
  }
  // the long-wall repeat: a slow wobble in brightness and roughness across the world (not on the lattice, glass or gold)
  float macro = 0.0;
  if (vHsLook.z > 0.5 || vHsLook.w > 0.5 || abs(layer - ${L.indexOf('stone').toFixed(1)}) < 0.5 || abs(layer - ${L.indexOf('wood').toFixed(1)}) < 0.5 || abs(layer - ${L.indexOf('planks').toFixed(1)}) < 0.5) {
    macro = 0.6 * hsNoise(vHsPos / ${f(M.scales[0])}) + 0.4 * hsNoise(vHsPos / ${f(M.scales[1])} + 17.0) - 0.5;
    col *= 1.0 + ${f(2 * M.bright)} * macro;
  }
  if (vHsLook.z > 2.5) {                                          // one brick, a lump of mud, the lime cap: the grain of rough plaster in their own colours
    float what = floor(t), sh = fract(t), g = dot(col, vec3(0.3, 0.55, 0.15)) / 0.25, n = hsNoise(vHsPos * 9.0 + sh * 40.0);
    vec3 fired = mix(mix(vec3(0.075, 0.03, 0.022), vec3(0.135, 0.046, 0.026), smoothstep(0.0, 0.35, sh)), mix(vec3(0.19, 0.066, 0.03), vec3(0.15, 0.085, 0.052), smoothstep(0.75, 1.0, sh)), smoothstep(0.4, 0.85, sh));
    vec3 own = what < 0.5 ? fired * (0.72 + 0.56 * n) * (0.6 + 0.62 * fract(sh * 7.7)) : what < 1.5 ? vec3(0.13, 0.092, 0.058) * (0.75 + 0.5 * sh) : vec3(0.27, 0.235, 0.18) * (0.7 + 0.5 * n);
    float up = clamp(vHsN.y, 0.0, 1.0); col = own * mix(1.0, g, 0.75) * (1.0 - 0.3 * up); A.a = 0.95;
    float grow = hsNoise(vHsPos * 2.7 + 3.0) * 0.65 + hsNoise(vHsPos * 13.0) * 0.35;      // what lies open to the rain goes black, then green
    col *= mix(1.0, 0.42, smoothstep(0.38, 0.6, grow) * (0.35 + 0.65 * up)); col = mix(col, vec3(0.05, 0.054, 0.02), smoothstep(0.62, 0.74, grow) * (0.15 + 0.5 * up));
  } else if (oldWall > 0.5) {
    vec3 p = vHsPos; float under = vHsLook.w * 5.0, y = vHsUv.y, deep = 1.0 - smoothstep(0.34, 0.66, Hh.r);      // deep: 1 in the joints
    float n1 = hsNoise(p * 0.8 + t * 31.0), n2 = hsNoise(p * 2.9 + 5.0), n3 = hsNoise(p * 11.0);
    col *= (0.78 + 0.42 * t) * mix(1.0, ${f(O.joint)}, deep); col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.25, 1.02, 0.8), 0.16 + 0.2 * n1);      // sun, dust and the mud run out of the joints: no fresh red
    // lime plaster that has stayed on: ragged at the bricks' edges, thick enough to cast a line
    float on = 0.0;
    if (lime > 0.05) {
      float field = 0.55 * hsNoise(p * 0.9 + 60.0 + t * 17.0) + 0.3 * hsNoise(p * 2.6 + 9.0) + 0.15 * n3 + 0.1 * (Hh.r - 0.5) - 0.16 * smoothstep(0.7, 0.1, y), edge = 0.74 - 0.42 * lime;
      on = smoothstep(edge, edge + 0.018, field);
      if (field > edge - 0.05) {
        float bt = hsTile[${plasterR.replace('.0', '')}]; vec4 Pl = lbGet(0, uvm / bt, hsAt[int(${plasterR})], gx * tile / bt, gy * tile / bt); vec2 Pn = lbGet(1, uvm / bt, hsAt[int(${plasterR})], gx * tile / bt, gy * tile / bt).rg;
        vec3 pc = hsLinear(Pl.rgb) * mix(vec3(1.12, 1.06, 0.95), vec3(1.0, 0.86, 0.66), step(0.5, fract(t * 5.3))) * (0.75 + 0.4 * n1);
        col *= 1.0 - 0.45 * smoothstep(edge - 0.05, edge, field) * (1.0 - on);      // its shadow on the bricks under the broken edge
        col = mix(col, pc, on); A.a = mix(A.a, Pl.a, on); N.rg = mix(N.rg, Pn, on); Hh.g = mix(Hh.g, 1.0, on);
      }
    }
    float open = 1.0 - on;
    // damp: dark to an uneven line, and the salt it leaves over it
    float line = ${f(O.damp)} * (0.55 + 0.9 * n1), wet = 1.0 - smoothstep(line - 0.12, line + 0.08, y + 0.1 * n3);
    col *= mix(vec3(1.0), vec3(0.56, 0.54, 0.52), wet); col = mix(col, vec3(0.33, 0.29, 0.25), 0.4 * smoothstep(0.45, 0.75, n2) * smoothstep(line - 0.02, line + 0.08, y) * (1.0 - smoothstep(line + 0.08, line + 0.34, y)) * (1.0 - 0.6 * deep));
    // black growth under the top, running down where the rain does
    float runs = hsNoise(vec3((p.x + p.z) * 4.3, p.y * 0.35, (p.x - p.z) * 4.3)), black = smoothstep(0.55 - 0.25 * moss, 0.8, runs * 0.7 + n2 * 0.3 + 0.42 * (1.0 - smoothstep(0.0, 0.2 + 0.9 * runs * runs, under)));
    col = mix(col, col * 0.22 + vec3(0.006, 0.0055, 0.0045), 0.68 * black);
    // moss: in the joints first, most of it near the ground, under the top and away from the sun
    float shade = 0.5 - 0.5 * dot(normalize(vHsN), wlSunDir), where = max(1.0 - smoothstep(0.1, 0.65, y), 1.0 - smoothstep(0.0, 0.4, under));
    float field = moss * (0.22 * shade + 0.3 * where + 0.12) + 0.6 * n2 + 0.3 * n1 - 0.86 + 0.3 * deep * open, green = smoothstep(0.02, 0.22, field + 0.16 * (n3 - 0.5));
    col = mix(col, mix(vec3(0.05, 0.043, 0.017), vec3(0.108, 0.094, 0.034), n3), green * mix(0.38, 0.88, deep)); A.a = mix(A.a, 1.0, green); N.rg = mix(N.rg, vec2(0.5), 0.35 * green * deep);
  } else if (vHsLook.z > 0.5) {
    if (abs(layer - ${plaster}) < 0.5 || abs(layer - ${plasterR}) < 0.5) {
      // painted fronts: whitewash, cream, pale ochre, faded pink, sky blue (2000s Kathmandu)
      vec3 paint = t < 0.35 ? vec3(1.0, 0.97, 0.9) : t < 0.6 ? vec3(1.0, 0.88, 0.66) : t < 0.8 ? vec3(0.98, 0.72, 0.52) : t < 0.92 ? vec3(1.0, 0.74, 0.72) : vec3(0.7, 0.84, 1.0);
      // the paint has faded unevenly, and here and there the render has fallen off and the brick shows through
      float fade = hsNoise(vHsPos * 0.45 + 3.0);
      col *= mix(vec3(1.0), paint, ${f(W.paintKeep)} + ${f(1 - W.paintKeep)} * fade);
      float pn = 0.7 * hsNoise(vHsPos * 0.55 + 5.0) + 0.3 * hsNoise(vHsPos * 2.2);
      float low = 1.0 - smoothstep(0.3, 2.5, vHsUv.y);
      float peel = smoothstep(${f(W.peel)}, ${f(W.peel + 0.03)}, pn + 0.12 * low);
      if (peel > 0.0) {
        float bt = hsTile[${brick}];
        vec4 Bk = lbGet(0, uvm / bt, hsAt[${brick}], gx * tile / bt, gy * tile / bt);
        col = mix(col, hsLinear(Bk.rgb) * 0.8, peel); A.a = mix(A.a, Bk.a, peel);
      }
    } else col *= 0.86 + 0.28 * t;                                 // brick: a little lighter or darker per house
  }
  if (vHsLook.w > 0.5) col *= 0.9 + 0.2 * fract(t * 7.3);
  // WEAR: what weather and the street do to a house (step 3 of the city plan)
  float wear = 0.0;
  bool solidPart = abs(layer - ${lat}) > 0.5 && abs(layer - ${fronts}) > 0.5;
  vec3 nW = normalize(vHsN);
  if (solidPart && abs(nW.y) < 0.5) {
    // grime at the foot of the walls: splashed mud and dust, a ragged line up to about a metre
    float nz = hsNoise(vHsPos * vec3(1.7, 0.6, 1.7));
    float grime = 1.0 - smoothstep(0.12, ${f(W.grime)} + 0.7 * nz, vHsUv.y);
    col = mix(col, col * vec3(0.6, 0.56, 0.5), grime * 0.85); wear += 0.12 * grime;
    // rain streaks: thin dark runs down the walls, strongest on render and plaster
    float st = hsNoise(vec3((vHsPos.x + vHsPos.z) * 3.1, vHsPos.y * 0.16, 3.0 + layer));
    bool render = abs(layer - ${plaster}) < 0.5 || abs(layer - ${plasterR}) < 0.5;
    col *= 1.0 - smoothstep(0.58, 0.85, st) * (render ? ${f(W.streak)} : ${f(W.streak * 0.35)});
  }
  if (vHsLook.w > 0.5) {
    // old tiles: dark lichen and dirt in patches, more toward the eaves
    float ln = 0.6 * hsNoise(vHsPos * 0.8 + 9.0) + 0.4 * hsNoise(vHsPos * 3.0);
    float lich = smoothstep(0.52, 0.8, ln) * ${f(W.lichen)};
    col = mix(col, col * vec3(0.6, 0.58, 0.42), lich); wear += 0.1 * lich;
  }
  hsRough = clamp(A.a - ${f(2 * M.rough)} * macro + wear, 0.05, 1.0); hsAo = Hh.g;
  hsN = normalize(vec3(N.rg * 2.0 - 1.0, 1.0));
  }
  col = min(max(col, 0.0), 4.0); if (any(isnan(col))) col = vec3(0.1);   // (a bad value here would spread on screen)
  diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hsRough;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= hsAo * hsSkyCol; reflectedLight.indirectSpecular *= hsAo * hsShine;
  reflectedLight.directDiffuse *= hsSunCol; reflectedLight.directSpecular *= hsShine;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {   // tangent frame from the screen derivatives (no tangents in the mesh), UVs are metres
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vHsUv), st1 = dFdy(vHsUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B)), sc = det == 0.0 ? 0.0 : inversesqrt(det);
    normal = normalize(T * (hsN.x * sc) + B * (hsN.y * sc) + normal * hsN.z);
  }`);
  };
  return m;
}

// one house's geometry (near or far) as plain arrays: position, normal, uv (metres), slot per vertex
function variantArrays(root, name) {
  const obj = root.getObjectByName(name);
  const parts = [];
  obj.traverse((o) => { if (o.isMesh) parts.push(o); });
  const pos = [], nrm = [], uv = [], slot = [], idx = [];
  for (const p of parts) {
    const g = p.geometry, s = p.material.name.replace('slot_', '').split('.')[0];
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = pos.length / 3;
    for (let i = 0; i < P.count; i++) {      // (the kit's objects sit at the origin, untransformed)
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U.getX(i), 1 - U.getY(i));            // glTF turned v upside down; back to metres
      slot.push(s);
    }
    const I = g.index; for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
  }
  return { pos, nrm, uv, slot, idx };
}

export async function loadHouses({ scene, track, heightAt = null, dir = './houses/', renderer = null, still = null }) {
  const [info, lay] = await Promise.all([fetch(dir + 'houses.json').then((r) => r.json()), fetch(dir + 'tex/layers.json').then((r) => r.json())]);
  const L = [...lay.layers, ...PLAIN];
  const [gltf, tex] = await Promise.all([still ? null : openModel(new GLTFLoader(), dir + 'houses.glb'), houseTextures(dir, lay.layers, lay.size, renderer, lay.tile)]);
  if (still) return fromSquares({ scene, still, info, tex, lay, L });
  const kitArr = {};
  for (const v of [...info.variants, ...(info.temples || [])]) kitArr[v.id] = { near: variantArrays(gltf.scene, v.id), far: variantArrays(gltf.scene, v.id + '_far') };
  const plan = housePlan(track, info), kitOf = Object.fromEntries([...info.variants, ...(info.temples || [])].map((v) => [v.id, v]));
  // the temples of the square: dark old brick, dark brown tiles, no stretching
  // the rows behind the street stand on the land under them (the lowest of their four corners)
  if (heightAt) for (const h of [...plan.back, ...plan.behind]) h.base = Math.min(...footprint(h).map(([x, y]) => heightAt(x, y)));
  setTrades(plan.houses); setTrades(plan.alley);
  // the small walls between the houses and the platforms' faces, each in the block of the house nearest to it: no draw call of their own
  const walls = [...cityWalls(track, plan, roadPlan(track, null, plan.cover)), ...gapWalls(plan.gaps)];
  const items = [...allHouses(plan), ...plan.temples.map((t) => ({ ...t, width: 1, kitWidth: 1, depthScale: 1, wall: 'brick', roof: 'roof_brown', tint: 0.35 }))];
  const mat = houseMaterial(tex, lay, L);

  // blocks of street: houses grouped by side and by distance round the lap
  const blocks = new Map();
  for (const h of items) {
    const key = h.alley ? 'a' + Math.floor(h.x / BLOCK) + ':' + Math.floor(h.y / BLOCK) : h.side + ':' + Math.floor(h.s / BLOCK);
    if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(h);
  }
  const wallsOf = new Map();
  for (const w of walls) { const [x, y] = w.line[w.line.length >> 1]; let best = null, bd = Infinity; for (const [, hs] of blocks) for (const h of hs) { const d = (h.x - x) ** 2 + (h.y - y) ** 2; if (d < bd) { bd = d; best = hs; } } if (best) wallsOf.set(best, [...(wallsOf.get(best) || []), w]); }
  const group = new THREE.Group(); group.name = 'houses-layer6';
  const meshes = [];
  let tris = 0, trisFar = 0;
  const wallLayer = (h) => L.indexOf(h.wall), roofLayer = (h) => L.indexOf(h.roof);
  if (track.home) blocks.set('home', []);      // the first house, its garage and walls: one more block (homemesh.js)
  for (const [key, hs] of blocks) {
    const lods = {};
    for (const lod of ['near', 'far']) {
      const pos = [], nrm = [], uv = [], look = [], idx = [];
      for (const h of hs) for (const a of [kitArr[h.id][h.row ? 'far' : lod], dress(h, kitOf[h.id], L, h.row || lod === 'far')]) {   // the house, then what is in its openings (rows behind: always the simple version)
        const base = pos.length / 3;
        const yaw = Math.atan2(-h.nx, h.ny);         // model +z (toward the road) = -n
        const c = Math.cos(yaw), s = Math.sin(yaw), sx = h.width / h.kitWidth, sz = h.depthScale;
        const ox = h.x, oy = h.base - BASE, oz = -h.y;
        for (let i = 0; i < a.pos.length; i += 3) {
          const x = a.pos[i] * sx, y = a.pos[i + 1], z = a.pos[i + 2] * sz;
          pos.push(ox + x * c + z * s, oy + y, oz - x * s + z * c);
          let nx = a.nrm[i] / sx, ny = a.nrm[i + 1], nz = a.nrm[i + 2] / sz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          nrm.push(nx * c + nz * s, ny, -nx * s + nz * c);
          if (a.look) { const k = (i / 3) * 4; look.push(a.look[k], a.look[k + 1], a.look[k + 2], a.look[k + 3]); continue; }
          const sl = a.slot[i / 3];
          const layer = sl === 'W' ? wallLayer(h) : sl === 'R' ? roofLayer(h) : slotLayer(sl, L);
          look.push(layer, h.tint, sl === 'W' || sl === 'U' ? 1 : 0, sl === 'R' ? 1 : 0);   // (U: a later concrete storey, painted like a 2000s front)
        }
        for (let i = 0; i < a.uv.length; i += 2) uv.push(a.look ? a.uv[i] : a.uv[i] * (Math.abs(a.nrm[(i / 2) * 3]) < 0.7 ? sx : sz), a.uv[i + 1]);
        for (const k of a.idx) idx.push(base + k);
        if (lod === 'near') tris += a.idx.length / 3; else trisFar += a.idx.length / 3;
      }
      for (const w of wallsOf.get(hs) || []) { const a = wallMesh(w, L, BASE, lod === 'far'), from = pos.length / 3; for (const [to, v] of [[pos, a.pos], [nrm, a.nrm], [uv, a.uv], [look, a.look]]) for (const e of v) to.push(e); for (const k of a.idx) idx.push(from + k); if (lod === 'near') tris += a.idx.length / 3; else trisFar += a.idx.length / 3; }
      if (key === 'home') { const a = homeMesh(track.home, L, BASE, lod === 'far'); for (const [to, v] of [[pos, a.pos], [nrm, a.nrm], [uv, a.uv], [look, a.look], [idx, a.idx]]) for (const e of v) to.push(e); if (lod === 'near') tris += a.idx.length / 3; else trisFar += a.idx.length / 3; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('hsUv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('hsLook', new THREE.Float32BufferAttribute(look, 4));
      g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.solid = true; mesh.name = 'houses-' + lod;
      mesh.visible = lod === 'near'; mesh.userData.block = meshes.length;
      group.add(mesh); lods[lod] = mesh;
    }
    const sph = lods.near.geometry.boundingSphere;
    meshes.push({ ...lods, centre: sph.center.clone(), radius: sph.radius });
  }
  const boxes = houseBoxes(plan, info);
  scene.add(group);
  const update = farAndNear(meshes);
  const stats = { textures: tex.mode, houses: plan.houses.length, behind: plan.back.length + plan.behind.length, alleys: plan.alley.length, temples: plan.temples.length, blocks: meshes.length, tris, trisFar };
  console.log('houses:', stats); made('houses.plan', () => plan);
  return { update, plan, kit: info, boxes, group, stats, solid: houseSolid(plan, info), mat, tex, lay, L };   // (mat, L: the street props use the same material, propsmat.js)
}
// the same from the world's squares: the plan and the shapes were worked out ahead, only the paint is made here
function fromSquares({ scene, still, info, tex, lay, L }) {
  const plan = made('houses.plan'), mat = houseMaterial(tex, lay, L), group = new THREE.Group(), blocks = new Map(), meshes = []; group.name = 'houses-layer6';
  const each = (m) => { const k = m.userData.block, far = /far$/.test(m.name); let b = blocks.get(k); if (!b) blocks.set(k, (b = {})); b[far ? 'far' : 'near'] = m; if (!b.near || !b.far) { m.visible = !far; return; } b.centre = b.near.geometry.boundingSphere.center; b.radius = b.near.geometry.boundingSphere.radius; meshes.push(b); };
  const gone = (m) => { const b = blocks.get(m.userData.block); blocks.delete(m.userData.block); const i = meshes.indexOf(b); if (i >= 0) meshes.splice(i, 1); };
  still.use('houses-near', { material: mat, into: group, each, gone }); still.use('houses-far', { material: mat, into: group, each, gone }); scene.add(group);
  return { update: farAndNear(meshes), plan, kit: info, boxes: houseBoxes(plan, info), group, stats: { textures: tex.mode, houses: plan.houses.length }, solid: houseSolid(plan, info), mat, tex, lay, L };
}
function houseBoxes(plan, info) {
  const boxes = [];
  for (const h of allHouses(plan)) {
    const v = info.variants.find((q) => q.id === h.id);
    boxes.push({ x: h.x, z: -h.y, nx: h.nx, nz: -h.ny, width: h.width, depth: h.depth, bottom: h.base - BASE, top: h.base - BASE + v.height + 2.5 });
  }
  for (const t of plan.temples) {     // (a temple's box: its plinth's square, centred on its spot)
    const v = info.temples.find((q) => q.id === t.id);
    boxes.push({ x: t.x - t.nx * t.half, z: -(t.y - t.ny * t.half), nx: t.nx, nz: -t.ny, width: 2 * t.half, depth: 2 * t.half, bottom: t.base - BASE, top: t.base - BASE + v.height });
  }
  return boxes;
}
// each block of street shows its full or its simple version, by how far its nearest wall is
function farAndNear(meshes) {
  const tmp = new THREE.Vector3();
  return (camera) => {
    for (const b of meshes) {
      const far = tmp.copy(b.centre).distanceTo(camera.position) - b.radius > FAR_LOD;
      b.near.visible = !far; b.far.visible = far;
    }
  };
}
