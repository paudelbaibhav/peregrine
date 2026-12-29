// Steps 8-9 of the whole-map plan: builds and draws the pieces fill.js placed. Each piece is made here from plain shapes
// (boxes, roofs, cylinders, cones) at real sizes, from photos of mid-hill farms: a two-storey house 9 x 5 m with a
// verandah, red earth (rato mato) to the sill and white lime (kamero) above, small dark wooden windows, a hipped thatch,
// slate or a tin roof; a stone cattle shed with a thatch roof; straw stacks on stilts round a pole; a tea shop with a
// tin awning and a bench; a stone water mill; a chorten (white, gold spire) and a mani wall; a goat shed; a suspension
// bridge on two pairs of towers. Every piece stands on a stone plinth taken down into the lowest ground under it.
// One material for all (like the rock kit, edgekitmat.js): his house, kit and batch C textures in one array, painted
// from the three sides in world space, so no part needs UVs; each part carries a layer and a tint.
import * as THREE from 'three';
import { packedArrays } from './texarray.js';
import { library, LIB_GLSL } from './engine/library.js';
import { made } from './engine/made.js';
import { makeFillPlan, fillLookup } from './fill.js';
import { riverPath, BASE } from './trackmesh.js';
import { windUniforms, WIND_GLSL } from './wind.js';
import { dressVillage, VILLAGE } from './villagewindows.js';
import { PAINT_LITE, S as SCENE } from './scenery.js';
import { drawSide, rchouse, kiosk } from './netmesh.js';
import { NET_LAMP } from './litepaint.js';
import { farmLite } from './litepaint.js';
import { CITY_VERTEX, CITY_FACE } from './nayamesh.js';
import { LIT, LIT_COMMON } from './climate/windows.js';
import { TERAI } from './province/walls.js';

// the array: [file, tile m]
export const FILL_TEX = [
  ['houses/tex/plaster', 3.0], ['houses/tex/plaster_rough', 2.5], ['houses/tex/wood', 1.5], ['houses/tex/planks', 1.6],
  ['houses/tex/stone', 2.0], ['houses/tex/dark', 4.0], ['houses/tex/gold', 1.0], ['fill/tex/thatch', 2.0],
  ['fill/tex/reed', 1.5], ['fill/tex/mud', 3.0], ['edges/tex/drystone', 2.0], ['edges/tex/rustic', 2.0], ['edges/tex/concrete', 2.0],
  ['houses/tex/brick', 2.2], ['houses/tex/roof_red', 2.0], ['houses/tex/roof_brown', 2.0],
];
const L = { plaster: 0, rough: 1, wood: 2, planks: 3, stone: 4, dark: 5, gold: 6, thatch: 7, reed: 8, mud: 9, drystone: 10, rustic: 11, concrete: 12, brick: 13, tiles: 14, tilesB: 15 };
// tints (multipliers on the texture, linear)
const T = {
  none: [1, 1, 1], red: [0.62, 0.22, 0.11], lime: [1.25, 1.22, 1.12], sky: [0.85, 0.98, 1.15], wood: [0.75, 0.62, 0.5],
  darkwood: [0.45, 0.36, 0.3], slate: [0.55, 0.57, 0.6], tin: [0.62, 0.56, 0.5], rust: [0.62, 0.36, 0.22], white: [1.35, 1.33, 1.28],
  oldwood: [0.62, 0.55, 0.48], bamboo: [0.95, 0.82, 0.55],
};
// market cloth and tarps (linear multipliers on the plaster texture: faded, sun-bleached colours, not paint-box ones)
const CLOTH = [[1.05, 0.22, 0.14], [0.2, 0.38, 0.85], [1.1, 0.62, 0.12], [0.25, 0.6, 0.3], [0.95, 0.85, 0.3], [0.7, 0.2, 0.45]];
// produce: tomatoes, oranges, green chillies and beans, potatoes, onions, cauliflower, bananas, apples, aubergines
const PRODUCE = [[0.75, 0.08, 0.05], [1.2, 0.45, 0.06], [0.18, 0.45, 0.1], [0.55, 0.38, 0.22], [0.6, 0.25, 0.3], [1.2, 1.15, 0.95], [1.15, 0.95, 0.2], [0.8, 0.12, 0.1], [0.25, 0.1, 0.3]];
// prayer flags: blue, white, red, green, yellow (sky, air, fire, water, earth), in that order
const FLAGS = [[0.15, 0.3, 0.95], [1.3, 1.3, 1.25], [1.0, 0.12, 0.1], [0.12, 0.6, 0.25], [1.15, 0.95, 0.15]];
const fhash = (a, b) => { let h = Math.imul((a * 1000) | 0, 0x27d4eb2d) ^ Math.imul((b * 1000) | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- shapes
class Builder {
  constructor() { this.pos = []; this.nrm = []; this.lay = []; this.tint = []; this.free = []; this.cloth = null; this.open = null; }
  // cloth (Dec 22): while `cloth` is set, every corner's say in the wind: how many metres it hangs below what holds it
  // (0 = held), or below zero for a roof cloth: how much of the billow it takes (-1 = its middle). null: solid, never moves
  hang(cloth, f) { this.cloth = cloth; f(); this.cloth = null; }
  tri(a, b, c, layer, tint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) { this.pos.push(...p); this.nrm.push(nx, ny, nz); this.lay.push(layer); this.tint.push(...tint); this.free.push(this.cloth ? this.cloth(p) : 0); }
  }
  quad(a, b, c, d, layer, tint) { this.tri(a, b, c, layer, tint); this.tri(a, c, d, layer, tint); }
  // a box from (x0, y0, z0) to (x1, y1, z1), every face outward
  box(x0, y0, z0, x1, y1, z1, layer, tint = T.none, { bottom = false } = {}) {
    const p = (x, y, z) => [x, y, z];
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), layer, tint);   // +z
    this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), layer, tint);   // -z
    this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), layer, tint);   // +x
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), layer, tint);   // -x
    this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), layer, tint);   // top
    if (bottom) this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), layer, tint);
  }
  // a hipped roof over x0..x1, z0..z1 at height y, rising rh, ridge along x (both faces 0.08 thick on the eaves)
  hip(x0, z0, x1, z1, y, rh, layer, tint) {
    const zm = (z0 + z1) / 2, inset = (z1 - z0) / 2, r0 = [x0 + inset, y + rh, zm], r1 = [x1 - inset, y + rh, zm];
    const A = [x0, y, z1], B = [x1, y, z1], C = [x1, y, z0], D = [x0, y, z0];
    this.quad(A, B, r1, r0, layer, tint); this.quad(C, D, r0, r1, layer, tint);
    this.tri(B, C, r1, layer, tint); this.tri(D, A, r0, layer, tint);
    this.box(x0, y - 0.12, z0, x1, y, z1, layer, tint);                  // the eave's edge, thick as thatch or tiles
    this.quad([x0, y - 0.12, z0], [x1, y - 0.12, z0], [x1, y - 0.12, z1], [x0, y - 0.12, z1], L.planks, T.darkwood);   // its underside, boards on the rafters (the sky showed through here until Dec 22)
  }
  // a gable roof, ridge along x; the gable ends are filled with `wallLayer`
  gable(x0, z0, x1, z1, y, rh, layer, tint, wallLayer = layer, wallTint = tint, ox = 0.4) {
    const zm = (z0 + z1) / 2, A = [x0 - ox, y, z1], B = [x1 + ox, y, z1], C = [x1 + ox, y, z0], D = [x0 - ox, y, z0], R0 = [x0 - ox, y + rh, zm], R1 = [x1 + ox, y + rh, zm];
    this.quad(A, B, R1, R0, layer, tint); this.quad(C, D, R0, R1, layer, tint);
    this.tri([x0, y, z1], [x0, y + rh, zm], [x0, y, z0], wallLayer, wallTint); this.tri([x1, y, z0], [x1, y + rh, zm], [x1, y, z1], wallLayer, wallTint);
    // underside, so it is not see-through from below
    this.quad(R0, R1, B, A, layer, tint); this.quad(R1, R0, D, C, layer, tint);
  }
  // a one-slope roof from z0 (high) to z1 (low)
  shed(x0, z0, x1, z1, yHi, yLo, layer, tint) {
    const a = [x0, yHi, z0], b = [x1, yHi, z0], c = [x1, yLo, z1], d = [x0, yLo, z1];
    this.quad(d, c, b, a, layer, tint); this.quad(a, b, c, d, layer, tint);
  }
  cyl(cx, cz, y0, r, h, seg, layer, tint, { top = true, r1 = r } = {}) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, b = ((k + 1) / seg) * Math.PI * 2;
      const p = (t, rr, y) => [cx + Math.cos(t) * rr, y, cz + Math.sin(t) * rr];
      this.quad(p(b, r, y0), p(a, r, y0), p(a, r1, y0 + h), p(b, r1, y0 + h), layer, tint);
      if (top && r1 > 0) this.tri(p(b, r1, y0 + h), p(a, r1, y0 + h), [cx, y0 + h, cz], layer, tint);
    }
  }
  cone(cx, cz, y0, r, h, seg, layer, tint) { this.cyl(cx, cz, y0, r, h, seg, layer, tint, { r1: 0.001, top: false }); }
  dome(cx, cz, y0, r, seg, layer, tint) {
    const rings = 6;
    for (let i = 0; i < rings; i++) {
      const a0 = (i / rings) * Math.PI / 2, a1 = ((i + 1) / rings) * Math.PI / 2;
      this.cyl(cx, cz, y0 + Math.sin(a0) * r, Math.cos(a0) * r, (Math.sin(a1) - Math.sin(a0)) * r, seg, layer, tint, { r1: Math.cos(a1) * r + 0.001, top: i === rings - 1 });
    }
  }
}

// ---------------------------------------------------------------- the pieces (local: x along the front, z out of the front, y up from the floor)
function plinth(b, x0, z0, x1, z1, down, layer = L.drystone, tint = T.none) { b.box(x0, -down, z0, x1, 0.02, z1, layer, tint); }
// Where a house has a window or a door. Its frame, shutters and the room behind come from villagewindows.js, in the houses' own
// material (Dec 22): here only the spot is noted, in the piece's own axes. w x h: the frame's outer size; face 'x': in the side wall at x = z.
// Without the houses (?houses=off) there is a dark board in a frame there, as before.
function openingAt(b, k, x, y, z, face, w, h, front = face === 'z') {
  if (b.open) { b.open.push(face === 'z' ? { k, p: [x - w / 2, y, z], t: [1, 0], w, h, front } : { k, p: [z, y, x + w / 2], t: [0, -1], w, h, front }); return; }
  const f = k === 'tea' ? 0 : 0.1;
  if (face === 'z') { b.box(x - w / 2, y, z, x + w / 2, y + h, z + 0.08, L.wood, T.darkwood); if (k !== 'door') b.box(x - w / 2 + f, y + f, z + 0.08, x + w / 2 - f, y + h - f, z + 0.09, L.dark, T.none); }
  else { b.box(z, y, x - w / 2, z + 0.08, y + h, x + w / 2, L.wood, T.darkwood); b.box(z + 0.08, y + f, x - w / 2 + f, z + 0.09, y + h - f, x + w / 2 - f, L.dark, T.none); }
}
const windowAt = (b, x, y, z, face, w = 0.8, h = 0.85) => openingAt(b, 'win', x, y, z, face, w, h);
function farmhouse(b, p, down) {
  const W = 4.5, zb = -3.4, zf = 1.8, zv = 3.4, H1 = 2.4, H2 = 4.6, v = p.variant || 0;
  plinth(b, -W - 0.25, zb - 0.25, W + 0.25, zv + 0.1, down + 0.3);
  // walls: red earth to the sill, white lime above (upper storey all lime)
  b.box(-W, 0, zb, W, 1.0, zf, L.plaster, T.red);
  b.box(-W, 1.0, zb, W, H1, zf, L.rough, T.lime);
  b.box(-W, H1, zb, W, H2, zf, L.rough, T.lime);
  b.box(-W - 0.04, H1 - 0.12, zb - 0.04, W + 0.04, H1 + 0.06, zf + 0.04, L.wood, T.darkwood);       // floor beam band
  // verandah: plank floor, posts, upper balcony
  b.box(-W, 0, zf, W, 0.12, zv, L.planks, T.wood);
  for (const x of [-W + 0.15, -1.5, 1.5, W - 0.15]) b.box(x - 0.09, 0.12, zv - 0.25, x + 0.09, H2, zv - 0.07, L.wood, T.darkwood);
  b.box(-W, H1, zf, W, H1 + 0.14, zv - 0.05, L.planks, T.wood);
  b.box(-W, H1 + 0.14, zv - 0.15, W, H1 + 0.95, zv - 0.07, L.planks, T.darkwood);                   // balcony front
  // windows and door
  for (const x of [-2.8, 2.8]) windowAt(b, x, 1.1, zf, 'z');
  openingAt(b, 'door', 0, 0.12, zf, 'z', 1.1, 1.82);
  for (const x of [-3, 0, 3]) windowAt(b, x, H1 + 0.55, zf, 'z', 0.7, 0.75);
  windowAt(b, -1.2, 1.1, W, 'x'); windowAt(b, 1.0, H1 + 0.55, W, 'x', 0.6, 0.7);
  // roof: 0 thatch hipped, 1 slate hipped, 2 tin gable
  if (v === 0) b.hip(-W - 0.8, zb - 0.8, W + 0.8, zv + 0.5, H2, 2.6, L.thatch, T.none);
  else if (v === 1) b.hip(-W - 0.6, zb - 0.6, W + 0.6, zv + 0.35, H2, 2.0, L.drystone, T.slate);
  else b.gable(-W, zb - 0.6, W, zv + 0.4, H2, 1.3, L.concrete, (p.x * 7 % 2) > 1 ? T.rust : T.tin, L.rough, T.lime, 0.5);
}
// A Tharu house of the southern plain (photos on Wikimedia Commons: 'Basghara, a meeting place of Tharus', 'Rana Tharu House', 'Window of a Tharu house'): long and low, mud walls with a broad
// ochre band at the foot and round the windows, thin posts all round under a deep grey thatch that comes down in two steps
function tharu(b, p, down) {
  const W = 5.2, D = 2.5, V = 1.25, H = 2.35, v = (p.variant || 0) % 4, wall = [[1.25, 1.16, 0.98], [0.86, 0.66, 0.46], [1.32, 1.28, 1.16], [1.0, 0.8, 0.56]][v], band = [[0.8, 0.36, 0.13], [0.42, 0.24, 0.13], [0.72, 0.3, 0.12], [0.36, 0.2, 0.11]][v], old = [0.8, 0.78, 0.76];
  plinth(b, -W - V, -D - V, W + V, D + V, down + 0.3, L.plaster, [0.78, 0.6, 0.42]);
  b.box(-W, 0, -D, W, 0.62, D, L.plaster, band); b.box(-W, 0.62, -D, W, H + 0.5, D, L.rough, wall);
  for (const x of [-3.5, 3.4]) { b.box(x - 0.72, 0.62, D, x + 0.72, 1.98, D + 0.03, L.plaster, band); windowAt(b, x, 0.95, D + 0.03, 'z', 0.75, 0.75); } b.box(-1.02, 0.62, D, 1.02, 2.12, D + 0.03, L.plaster, band); openingAt(b, 'door', 0, 0.03, D + 0.03, 'z', 1.05, 1.85); windowAt(b, 0.2, 1.0, W, 'x', 0.6, 0.6);
  const X = W + V - 0.18, Z = D + V - 0.18, post = (x, z) => b.box(x - 0.065, 0, z - 0.065, x + 0.065, H - 0.32, z + 0.065, L.wood, T.oldwood);
  for (let k = 0; k <= 6; k++) { const x = -X + 2 * X * k / 6; post(x, Z); if (k % 2 === 0) post(x, -Z); } for (const s of [-1, 1]) post(s * X, 0);
  // the roof: a flat skirt over the veranda, then the steep body on it
  const x1 = W + V + 0.45, z1 = D + V + 0.45, x2 = W + 0.15, z2 = D + 0.15, y1 = H - 0.42, y2 = H + 0.55; const A = [-x1, y1, z1], B = [x1, y1, z1], C = [x1, y1, -z1], E = [-x1, y1, -z1], a = [-x2, y2, z2], bb = [x2, y2, z2], c = [x2, y2, -z2], e = [-x2, y2, -z2];
  for (const [q0, q1, q2, q3] of [[A, B, bb, a], [B, C, c, bb], [C, E, e, c], [E, A, a, e]]) { b.quad(q0, q1, q2, q3, L.thatch, old); b.quad([q0[0], q0[1] - 0.16, q0[2]], [q1[0], q1[1] - 0.16, q1[2]], q1, q0, L.thatch, old); b.quad([q3[0], q3[1] - 0.16, q3[2]], [q2[0], q2[1] - 0.16, q2[2]], [q1[0], q1[1] - 0.16, q1[2]], [q0[0], q0[1] - 0.16, q0[2]], L.wood, T.oldwood); }
  b.hip(-x2 - 0.22, -z2 - 0.22, x2 + 0.22, z2 + 0.22, y2 + 0.14, 2.35, L.thatch, old);
  if (v % 2 === 0) { const x = 3.2, z = D + V + 2.6; b.box(x - 0.95, 0.32, z - 0.5, x + 0.95, 0.4, z + 0.5, L.reed, [0.9, 0.85, 0.75]); for (const sx of [-0.88, 0.88]) for (const sz of [-0.44, 0.44]) b.box(x + sx - 0.04, -0.5, z + sz - 0.04, x + sx + 0.04, 0.42, z + sz + 0.04, L.wood, T.darkwood); }      // (a cot in the yard)
}
// A house of the dry north (photos of Kagbeni, loupiote.com: 'Traditional Mud Houses', 'Mud House - Kagbeni Village'): the ground floor, for the animals, of flat stones laid dry; over it thick
// mud walls that lean in a little, whitewashed or left as earth, with few windows in dark red frames; a flat mud roof with the winter's firewood stacked along its edge, the cut ends
// looking out; a wooden gallery on posts, a ladder to the roof, and a tall flag at a corner
function mudhouse(b, p, down) {
  const v = Math.abs(Math.round((p.variant || 0) * 7 + p.x * 3)), rn = (k) => { const x = Math.sin(v * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, W = 3.9 + 1.0 * rn(1), D = 3.1, H1 = 2.35, H2 = H1 + 2.35 + 0.3 * rn(2), wall = [[1.42, 1.36, 1.22], [1.30, 1.22, 1.05], [1.0, 0.80, 0.56], [1.36, 1.30, 1.16], [0.92, 0.70, 0.47]][v % 5], red = [0.50, 0.10, 0.055], stone = [0.92, 0.86, 0.78];
  const batter = (x0, z0, x1, z1, y0, y1, lean, layer, tint) => { const P = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, up = ([x, z]) => [x - Math.sign(x - cx) * lean, y1, z - Math.sign(z - cz) * lean]; for (let k = 0; k < 4; k++) { const A = P[k], B = P[(k + 1) % 4]; b.quad([A[0], y0, A[1]], [B[0], y0, B[1]], up(B), up(A), layer, tint); } };
  // firewood along a roof's edge: from a to b, `out` the way its cut ends look
  const wood = (ax, az, bx, bz, ox, oz, y, seed) => { const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len; for (let row = 0; row < 3; row++) for (let u = (row % 2) * 0.1, k = 0; u < len - 0.08; k++) { const q = rn(seed + row * 31 + k), w = 0.14 + 0.10 * q, h = 0.145, o = 0.10 * rn(seed + row * 17 + k * 3) - 0.02, y0 = y + row * h, c = 0.62 + 0.55 * rn(seed + k * 7 + row), t = [0.80 * c, 0.62 * c, 0.44 * c], F = (e, d, yy) => [ax + ux * e + ox * d, yy, az + uz * e + oz * d], e0 = u + 0.003, e1 = Math.min(len, u + w - 0.003); if (row < 2 || rn(seed + Math.floor(u / 1.7) * 5) > 0.35) { const m = (e0 + e1) / 2, top = y0 + h * 0.98, a = [F(e0, o, y0 + h * 0.12), F(m, o, y0 - 0.01), F(e1, o, y0 + h * 0.12), F(e1, o, y0 + h * 0.86), F(m, o, top + 0.01), F(e0, o, y0 + h * 0.86)], flip = ux * oz - uz * ox < 0; const quad = (...Q) => b.quad(...(flip ? Q.reverse() : Q), L.wood, t); quad(a[0], a[1], a[4], a[5]); quad(a[1], a[2], a[3], a[4]); const r = 0.42; b.quad(...(flip ? [F(e1, o, y0 + h * 0.75), F(e0, o, y0 + h * 0.75), F(e0, o - r, y0 + h * 0.75), F(e1, o - r, y0 + h * 0.75)] : [F(e0, o, y0 + h * 0.75), F(e1, o, y0 + h * 0.75), F(e1, o - r, y0 + h * 0.75), F(e0, o - r, y0 + h * 0.75)]), L.wood, mul3(t, 0.8)); } u += w; } };
  const mul3 = (t, k) => [t[0] * k, t[1] * k, t[2] * k];
  plinth(b, -W - 0.12, -D - 0.12, W + 0.12, D + 0.12, down + 0.3); batter(-W, -D, W, D, 0, H1, 0.05, L.drystone, stone); batter(-W + 0.05, -D + 0.05, W - 0.05, D - 0.05, H1, H2, 0.14, L.rough, wall); b.box(-W - 0.02, H1 - 0.1, -D - 0.02, W + 0.02, H1 + 0.06, D + 0.02, L.wood, T.darkwood);
  // the roof: beams' ends, twigs and mud with a low edge; the wood stacked on it
  b.box(-W - 0.12, H2 - 0.02, -D - 0.12, W + 0.12, H2 + 0.12, D + 0.12, L.reed, [0.62, 0.52, 0.40], { bottom: true }); b.box(-W - 0.06, H2 + 0.12, -D - 0.06, W + 0.06, H2 + 0.24, D + 0.06, L.mud, [1.1, 0.95, 0.76]); for (let x = -W + 0.35; x < W; x += 0.78) b.box(x - 0.06, H2 - 0.15, D - 0.1, x + 0.06, H2 - 0.02, D + 0.2, L.wood, T.oldwood);
  for (const [x0, z0, x1, z1] of [[-W + 0.06, D - 0.4, W - 0.06, D - 0.05], [-W + 0.06, -D + 0.05, W - 0.06, -D + 0.4], [-W + 0.05, -D + 0.05, -W + 0.4, D - 0.05], [W - 0.4, -D + 0.05, W - 0.05, D - 0.05]]) b.box(x0, H2 + 0.2, z0, x1, H2 + 0.5, z1, L.wood, [0.30, 0.24, 0.18]);
  wood(-W, D + 0.02, W, D + 0.02, 0, 1, H2 + 0.23, 100); wood(W + 0.02, D, W + 0.02, -D, 1, 0, H2 + 0.23, 300); wood(-W - 0.02, -D, -W - 0.02, D, -1, 0, H2 + 0.23, 500); wood(W, -D - 0.02, -W, -D - 0.02, 0, -1, H2 + 0.23, 700);
  // an upper room at the back on some
  if (v % 3 === 0) { const x0 = -W + 0.2, x1 = -0.2, z0 = -D + 0.2, z1 = 0.3, y = H2 + 0.24; batter(x0, z0, x1, z1, y, y + 2.1, 0.1, L.rough, wall); b.box(x0 - 0.12, y + 2.08, z0 - 0.12, x1 + 0.12, y + 2.24, z1 + 0.12, L.mud, [1.1, 0.95, 0.76], { bottom: true }); windowAt(b, (x0 + x1) / 2, y + 0.85, z1 - 0.03, 'z', 0.7, 0.8); }
  // openings: few, small, framed in red that is wider at the foot
  const trim = (x, y, w, h, z) => b.box(x - w / 2 - 0.2, y - 0.09, z - 0.02, x + w / 2 + 0.2, y + h + 0.17, z + 0.035, L.plaster, red); const zu = D - 0.05, zg = D - 0.02;
  openingAt(b, 'door', -0.9 + 1.6 * rn(5), 0.03, zg + 0.02, 'z', 1.0, 1.8); const gal = v % 2 === 0;
  const ups = gal ? [[-W * 0.55, 0.8, 0.8]] : [[-W * 0.58, 0.72, 0.82], [0, 0.72, 0.82], [W * 0.58, 0.72, 0.82]]; for (const [x, w, h] of ups) { trim(x, H1 + 0.75, w, h, zu - 0.03); windowAt(b, x, H1 + 0.75, zu + 0.01, 'z', w, h); } windowAt(b, 0.4, H1 + 0.9, W - 0.08, 'x', 0.6, 0.65);
  if (gal) { const x0 = -0.4, x1 = W + 0.1, z1 = D + 1.35; b.box(x0, H1 - 0.02, D - 0.1, x1, H1 + 0.1, z1, L.planks, T.oldwood, { bottom: true }); for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) { b.box(x - 0.08, -down, z1 - 0.2, x + 0.08, H1, z1 - 0.04, L.wood, T.oldwood); b.box(x - 0.045, H1 + 0.1, z1 - 0.14, x + 0.045, H1 + 0.95, z1 - 0.05, L.wood, T.oldwood); } b.box(x0, H1 + 0.92, z1 - 0.15, x1, H1 + 1.02, z1 - 0.03, L.wood, T.oldwood, { bottom: true }); for (let x = x0 + 0.3; x < x1; x += 0.27) b.box(x - 0.025, H1 + 0.1, z1 - 0.11, x + 0.025, H1 + 0.92, z1 - 0.06, L.wood, T.oldwood);
    trim(1.6, H1 + 0.15, 0.9, 1.75, zu - 0.03); openingAt(b, 'door', 1.6, H1 + 0.1, zu + 0.02, 'z', 0.9, 1.75); }
  // the ladder to the roof, and the flag: a long narrow one down a tall pole
  { const x = -W + 0.5, n = 13, y1 = H2 + 0.9; for (const s of [-0.2, 0.2]) b.quad([x + s - 0.035, 0, D + 1.15], [x + s + 0.035, 0, D + 1.15], [x + s + 0.035, y1, D + 0.12], [x + s - 0.035, y1, D + 0.12], L.wood, T.wood); for (let k = 1; k < n; k++) { const t = k / n, z = D + 1.15 - 1.03 * t; b.box(x - 0.24, y1 * t - 0.02, z - 0.03, x + 0.24, y1 * t + 0.025, z + 0.02, L.wood, T.wood); } }
  { const x = W - 0.3, z = -D + 0.3, y = H2 + 0.24, col = [[1.35, 1.33, 1.28], [0.16, 0.3, 0.9], [0.95, 0.12, 0.08]][v % 3]; b.cyl(x, z, y, 0.045, 5.4, 5, L.wood, T.oldwood); for (let k = 0; k < 8; k++) { const f = (t) => [x + 0.05 + 0.03 * Math.sin(t * 5), y + 1.5 + 3.6 * t, z + 0.10 * Math.sin(t * 7 + v)], g = (t) => [x + 0.5 + 0.06 * Math.sin(t * 6 + 1), y + 1.5 + 3.6 * t - 0.05, z + 0.20 * Math.sin(t * 7 + v + 0.8)], a = k / 8, c = (k + 1) / 8; b.quad(f(a), g(a), g(c), f(c), L.plaster, col); b.quad(f(c), g(c), g(a), f(a), L.plaster, mul3(col, 0.9)); } }
  // a yard wall of dry stones beside the door
  if (v % 4 !== 1) { const x = -W - 0.2, z1 = D + 2.7; for (let k = 0; k < 4; k++) { const z = D - 0.1 + k * 0.7, h = 0.75 + 0.25 * rn(k + 60); b.box(x - 0.25, -down, z, x + 0.25, h, z + 0.72, L.drystone, stone); } for (let k = 0; k < 3; k++) { const x2 = x + k * 0.8, h = 0.7 + 0.2 * rn(k + 70); b.box(x2, -down, z1 - 0.3, x2 + 0.82, h, z1 + 0.2, L.drystone, stone); } }
}
// the watch tower in the jungle (photo on Wikimedia Commons: the National Trust's tower at Chitwan, 'USAID Measuring Impact Conservation Enterprise'): four storeys in dark green, a balcony round each, a pitched roof and an open lookout on top
function machan(b, p, down) {
  const G = [0.42, 0.86, 0.56], g = [0.32, 0.66, 0.44], W = 2.05, B = 2.95, S = 3.05, floors = 4; plinth(b, -B, -B, B, B, down + 0.3, L.concrete, [0.8, 0.8, 0.78]);
  for (const x of [-B + 0.14, B - 0.14]) for (const z of [-B + 0.14, B - 0.14]) b.box(x - 0.13, 0, z - 0.13, x + 0.13, S * floors + 1.05, z + 0.13, L.wood, g);
  for (let f = 0; f < floors; f++) { const y = f * S; b.box(-W, y + 0.02, -W, W, y + S - 0.02, W, L.planks, f % 2 ? G : [0.36, 0.74, 0.48]); if (f) { b.box(-B, y - 0.16, -B, B, y + 0.02, B, L.planks, g, { bottom: true }); rail(b, B, y, g); }
    for (const x of [-1.1, 1.1]) windowAt(b, x, y + 0.95, W, 'z', 0.8, 1.05); windowAt(b, 0, y + 0.95, W, 'x', 0.9, 1.05); if (!f) openingAt(b, 'door', 0, 0.02, W, 'z', 0.95, 1.95); }
  // the ladder stair outside, floor to floor
  for (let f = 0; f < floors; f++) { const y = f * S, s = f % 2 ? 1 : -1, n = 10; for (let k = 0; k < n; k++) { const x = -s * 1.7 + s * 3.4 * k / n; b.box(Math.min(x, x + s * 0.36), y + S * k / n + 0.12, -B - 0.75, Math.max(x, x + s * 0.36), y + S * k / n + 0.2, -B - 0.04, L.planks, g, { bottom: true }); } }
  const top = S * floors; b.box(-B, top - 0.16, -B, B, top + 0.02, B, L.planks, g, { bottom: true }); rail(b, B, top, g); for (const x of [-B + 0.14, B - 0.14]) for (const z of [-B + 0.14, B - 0.14]) b.box(x - 0.09, top, z - 0.09, x + 0.09, top + 2.3, z + 0.09, L.wood, g);
  b.hip(-B - 0.55, -B - 0.5, B + 0.55, B + 0.5, top + 2.42, 1.7, L.thatch, [0.72, 0.7, 0.66]);
}
function rail(b, B, y, t) { for (const s of [-1, 1]) for (const h of [0.45, 0.98]) { b.box(-B, y + h, s * B - 0.05, B, y + h + 0.08, s * B + 0.05, L.wood, t, { bottom: true }); b.box(s * B - 0.05, y + h, -B, s * B + 0.05, y + h + 0.08, B, L.wood, t, { bottom: true }); }
  for (let k = 1; k < 6; k++) { const q = -B + 2 * B * k / 6; for (const s of [-1, 1]) { b.box(q - 0.035, y, s * B - 0.035, q + 0.035, y + 1, s * B + 0.035, L.wood, t); b.box(s * B - 0.035, y, q - 0.035, s * B + 0.035, y + 1, q + 0.035, L.wood, t); } } }
function shed(b, p, down) {
  const W = 2.5, D = 1.8, H = 1.8;
  plinth(b, -W - 0.1, -D - 0.1, W + 0.1, D + 0.1, down + 0.2);
  b.box(-W, 0, -D, W, H, -D + 0.4, L.drystone); b.box(-W, 0, -D, -W + 0.4, H, D, L.drystone); b.box(W - 0.4, 0, -D, W, H, D, L.drystone);
  b.box(-W + 0.4, 0, -D + 0.4, W - 0.4, 0.05, D, L.mud);
  for (const x of [-W + 0.2, W - 0.2]) b.box(x - 0.08, 0, D - 0.2, x + 0.08, H, D - 0.04, L.wood, T.darkwood);
  b.gable(-W, -D - 0.5, W, D + 0.5, H, 1.4, L.thatch, T.none, L.drystone, T.none, 0.35);
}
function stack(b, p, down) {
  plinth(b, -0.9, -0.9, 0.9, 0.9, down, L.drystone);
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) b.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.55, z + 0.06, L.wood, T.darkwood);
  b.cyl(0, 0, 0.55, 1.25, 1.7, 14, L.reed, T.none, { top: false, r1: 1.35 });
  b.cone(0, 0, 2.25, 1.38, 1.5, 14, L.reed, T.none);
  b.cyl(0, 0, 3.5, 0.06, 0.9, 6, L.wood, T.darkwood);
}
function teashop(b, p, down) {
  const W = 3.2, zb = -2.2, zf = 1.2, H = 2.6;
  plinth(b, -W - 0.2, zb - 0.2, W + 0.2, zf + 2.0, down + 0.25, L.stone, T.none);
  b.box(-W, 0, zb, W, 0.9, zf, L.plaster, T.red); b.box(-W, 0.9, zb, W, H, zf, L.rough, T.sky);
  b.box(-1.8, 0.8, zf, 1.8, 0.95, zf + 0.5, L.planks, T.wood);                                       // counter
  b.box(-1.8, 0, zf + 0.05, 1.8, 0.8, zf + 0.45, L.planks, T.darkwood);
  b.box(-2.6, 0, zf + 1.1, -0.6, 0.45, zf + 1.5, L.planks, T.wood);                                  // bench
  openingAt(b, 'tea', 0, 0, zf, 'z', 2.7, 2.2);                                                      // the shop's front, open above the counter
  for (const x of [-W + 0.1, W - 0.1]) b.box(x - 0.07, 0, zf + 1.85, x + 0.07, 2.2, zf + 1.98, L.wood, T.darkwood);
  b.shed(-W - 0.3, zb - 0.4, W + 0.3, zf + 2.1, H + 0.5, 2.15, L.concrete, T.tin);
}
function mill(b, p, down) {
  const W = 1.3;
  plinth(b, -W - 0.2, -W - 0.2, W + 0.2, W + 0.2, down + 0.2);
  b.box(-W, 0, -W, W, 1.7, W, L.drystone);
  openingAt(b, 'door', 0, 0, W, 'z', 0.86, 1.4);
  b.gable(-W, -W - 0.4, W, W + 0.4, 1.7, 1.1, L.thatch, T.none, L.drystone, T.none, 0.3);
  // the wooden chute that brings the water down to the wheel (toward the river, -x)
  b.box(-W - 4.0, 0.3, -0.2, -W, 0.55, 0.2, L.planks, T.darkwood);
}
// a street shrine as they stand in every lane of Patan and Bhaktapur (Dec 25): a stone foot worn round, a brick cell no higher than a child, a carved frame round its dark door,
// a stone inside red with powder, two small tiled roofs one over the other, a gilt point; marigolds over the door, a bell beside it
function shrine(b, p, down) {
  const dark = [0.5, 0.36, 0.28], red = [0.95, 0.10, 0.05], gold = [1.3, 0.62, 0.05];
  b.box(-0.60, -down, -0.50, 0.60, 0.16, 0.50, L.stone, T.slate); b.box(-0.52, 0.16, -0.44, 0.52, 0.34, 0.42, L.stone, T.none);
  for (const [x0, z0, x1, z1] of [[-0.44, -0.40, -0.25, 0.34], [0.25, -0.40, 0.44, 0.34], [-0.25, -0.40, 0.25, -0.06]]) b.box(x0, 0.34, z0, x1, 1.42, z1, L.brick, [1.05, 0.82, 0.74]); b.box(-0.25, 1.14, -0.06, 0.25, 1.42, 0.34, L.brick, [1.05, 0.82, 0.74]);
  b.box(-0.25, 0.34, -0.06, 0.25, 1.14, -0.05, L.dark, T.none); b.box(-0.11, 0.34, 0.0, 0.11, 0.66, 0.14, L.stone, red); b.box(-0.07, 0.66, 0.02, 0.07, 0.78, 0.12, L.stone, red); b.box(-0.13, 0.62, 0.0, 0.13, 0.66, 0.16, L.plaster, gold);
  for (const s of [-1, 1]) { b.box(Math.min(s * 0.24, s * 0.34), 0.34, 0.30, Math.max(s * 0.24, s * 0.34), 1.16, 0.40, L.wood, dark); b.box(Math.min(s * 0.30, s * 0.38), 0.34, 0.32, Math.max(s * 0.30, s * 0.38), 1.10, 0.37, L.wood, dark); }
  b.box(-0.46, 1.10, 0.29, 0.46, 1.20, 0.42, L.wood, dark); b.box(-0.36, 1.20, 0.30, 0.36, 1.27, 0.39, L.wood, dark); b.box(-0.30, 0.34, 0.28, 0.30, 0.40, 0.44, L.wood, dark);
  for (let k = 0; k < 9; k++) { const u = -0.32 + k * 0.08, y = 1.12 - 0.10 * (1 - (u / 0.32) ** 2) - 0.02; b.box(u - 0.032, y - 0.03, 0.41, u + 0.032, y + 0.03, 0.46, L.plaster, k % 3 ? gold : [1.3, 0.35, 0.03]); }
  for (const x of [-0.42, 0.42]) for (const z of [-0.38, 0.32]) b.box(x - 0.03, 1.18, z - 0.03, x + 0.03, 1.46, z + 0.03, L.wood, dark);
  b.hip(-0.74, -0.70, 0.74, 0.66, 1.52, 0.34, L.tiles, T.none); b.box(-0.27, 1.70, -0.28, 0.27, 2.06, 0.24, L.brick, [1.05, 0.82, 0.74]); b.box(-0.12, 1.86, 0.23, 0.12, 2.02, 0.26, L.wood, dark);
  b.hip(-0.48, -0.49, 0.48, 0.45, 2.12, 0.40, L.tiles, T.none); b.cyl(0, -0.02, 2.46, 0.085, 0.07, 10, L.gold, T.none); b.dome(0, -0.02, 2.53, 0.07, 10, L.gold, T.none); b.cone(0, -0.02, 2.58, 0.035, 0.22, 8, L.gold, T.none);
  b.box(0.50, 0.16, 0.36, 0.54, 1.02, 0.40, L.wood, dark); b.box(0.50, 0.98, 0.30, 0.54, 1.02, 0.52, L.wood, dark); b.cyl(0.52, 0.48, 0.82, 0.055, 0.13, 10, L.gold, [0.75, 0.62, 0.4], { r1: 0.03 });
}
function chorten(b, p, down) {
  plinth(b, -1.7, -1.7, 1.7, 1.7, down + 0.1, L.drystone);
  b.box(-1.6, 0, -1.6, 1.6, 0.8, 1.6, L.plaster, T.white); b.box(-1.3, 0.8, -1.3, 1.3, 1.35, 1.3, L.plaster, T.white);
  b.box(-1.0, 1.35, -1.0, 1.0, 1.75, 1.0, L.plaster, T.white);
  b.dome(0, 0, 1.75, 0.95, 14, L.plaster, T.white);
  b.box(-0.35, 2.6, -0.35, 0.35, 3.0, 0.35, L.plaster, T.white);
  for (let k = 0; k < 7; k++) b.cyl(0, 0, 3.0 + k * 0.17, 0.26 - k * 0.025, 0.12, 10, L.gold, T.none);
  b.cone(0, 0, 4.2, 0.12, 0.45, 8, L.gold, T.none);
}
function maniwall(b, p, down) {
  plinth(b, -5.2, -0.7, 5.2, 0.7, down + 0.1, L.drystone);
  b.box(-5, 0, -0.6, 5, 1.1, 0.6, L.drystone);
  b.box(-5.15, 1.1, -0.7, 5.15, 1.22, 0.7, L.stone, T.slate);
  // carved mani stones leaning on top, each a little turned
  for (let k = 0; k < 16; k++) { const x = -4.6 + k * 0.6; b.box(x - 0.22, 1.22, -0.12, x + 0.22, 1.22 + 0.35 + (k % 3) * 0.06, 0.12, L.stone, T.slate); }
  b.cyl(-5.4, 0, 0, 0.5, 1.3, 10, L.plaster, T.white); b.cone(-5.4, 0, 1.3, 0.5, 0.5, 10, L.plaster, T.white);
  b.cyl(5.4, 0, 0, 0.5, 1.3, 10, L.plaster, T.white); b.cone(5.4, 0, 1.3, 0.5, 0.5, 10, L.plaster, T.white);
}
// Dec 21: the chautari, the rest platform built round a big shade tree on a trail or at a pass, where porters set
// down their loads: two square tiers of dry stone with flat slab caps, a step up on the road's side, the tree (the
// vegetation layer's, vegplace.js) standing through a gap in the middle of the upper tier
function chautari(b, p, down) {
  plinth(b, -3.4, -3.4, 3.4, 3.4, down + 0.1, L.drystone);
  b.box(-3.2, 0, -3.2, 3.2, 0.55, 3.2, L.drystone); b.box(-3.3, 0.55, -3.3, 3.3, 0.66, 3.3, L.stone, T.slate);   // lower tier, capped
  // the upper tier round the trunk: four walls leaving a 1.4 m square for the tree's roots
  for (const [x0, z0, x1, z1] of [[-2.2, -2.2, 2.2, -0.7], [-2.2, 0.7, 2.2, 2.2], [-2.2, -0.7, -0.7, 0.7], [0.7, -0.7, 2.2, 0.7]]) {
    b.box(x0, 0.66, z0, x1, 1.1, z1, L.drystone); b.box(x0 - 0.06, 1.1, z0 - 0.06, x1 + 0.06, 1.18, z1 + 0.06, L.stone, T.slate); }
  b.box(-1.0, 0, 3.2, 1.0, 0.3, 3.75, L.stone, T.slate);                       // the step, on the road's side (+z)
  b.box(-0.7, 0.66, -0.7, 0.7, 0.8, 0.7, L.mud);                               // earth round the roots
}
function goatshed(b, p, down) {
  const W = 1.8, D = 1.4;
  plinth(b, -W - 0.1, -D - 0.1, W + 0.1, D + 0.1, down + 0.15, L.rustic);
  b.box(-W, 0, -D, W, 1.5, -D + 0.35, L.rustic); b.box(-W, 0, -D, -W + 0.35, 1.3, D, L.rustic); b.box(W - 0.35, 0, -D, W, 1.3, D, L.rustic);
  b.shed(-W - 0.3, -D - 0.3, W + 0.3, D + 0.6, 1.75, 1.2, L.thatch, T.none);
}

// ---------------------------------------------------------------- Dec 21: the city gates, the market, the village
// A wooden gate across the road at each end of the city (a swagat dwar, the welcome gate a Newar town puts at its
// edge): two squared timber posts on stone footings, braced to a deep lintel with a carved band and a name board, a
// small tiled roof over it, strings of prayer flags from its top corners down to the fences.
function gate(b, p, down) {
  const L0 = -p.wr, L1 = p.wl, H = 4.9, post = 0.24;
  for (const x of [L0, L1]) {
    b.box(x - 0.5, -down - 0.3, -0.5, x + 0.5, 0.35, 0.5, L.drystone);                               // footing
    b.box(x - post, 0.35, -post, x + post, H + 0.55, post, L.wood, T.darkwood);                       // post
    b.box(x - post - 0.04, H - 0.9, -post - 0.04, x + post + 0.04, H - 0.75, post + 0.04, L.wood, T.oldwood);   // collar
    // braces from post to lintel, both faces
    const dir = x < 0 ? 1 : -1;
    for (const z of [-0.08, 0.08]) b.quad([x + dir * post, H - 1.6, z], [x + dir * post, H - 1.4, z], [x + dir * 1.35, H - 0.02, z], [x + dir * 1.15, H - 0.02, z], L.wood, T.darkwood);
  }
  // lintel: a deep beam, a carved band (dark recesses between raised blocks), a name board in the middle
  b.box(L0 - 0.55, H, -0.3, L1 + 0.55, H + 0.42, 0.3, L.wood, T.darkwood);
  for (let x = L0 - 0.45; x < L1 + 0.45; x += 0.32) { b.box(x, H + 0.1, 0.3, x + 0.2, H + 0.32, 0.36, L.wood, T.oldwood); b.box(x, H + 0.1, -0.36, x + 0.2, H + 0.32, -0.3, L.wood, T.oldwood); }
  b.box(-1.6, H - 0.62, 0.3, 1.6, H - 0.02, 0.38, L.dark, T.none);
  b.box(-1.5, H - 0.55, 0.38, 1.5, H - 0.09, 0.4, L.wood, T.red);                                     // painted board
  b.box(-1.6, H - 0.62, -0.38, 1.6, H - 0.02, -0.3, L.dark, T.none);
  b.box(-1.5, H - 0.55, -0.4, 1.5, H - 0.09, -0.38, L.wood, T.red);
  // the little roof, clay tiles, a gold finial at each end of the ridge
  b.gable(L0 - 0.4, -0.75, L1 + 0.4, 0.75, H + 0.42, 0.85, L.tiles, T.none, L.wood, T.darkwood, 0.35);
  for (const x of [L0 - 0.6, L1 + 0.6]) b.cone(x, 0, H + 1.27, 0.09, 0.4, 6, L.gold, T.none);
  // prayer flags: from each top corner, out along the road both ways, down to fence height
  for (const x of [L0 - 0.3, L1 + 0.3]) for (const z of [-1, 1]) flagLine(b, [x, H + 0.5, 0.2 * z], [x + (x < 0 ? -0.6 : 0.6), 1.3, 11 * z], 0.9, fhash(x, z));
}
// a string of prayer flags from a to b (local coords), hanging `sag` m in the middle
function flagLine(b, a, c, sag, seed) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(4, Math.floor(len / 0.34));
  const pt = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  for (let k = 0; k < n; k++) {
    const t0 = (k + 0.1) / n, t1 = (k + 0.85) / n, p0 = pt(t0), p1 = pt(t1);
    const hgt = 0.26 + 0.04 * fhash(seed, k), sway = (fhash(k, seed) - 0.5) * 0.08;
    const tint = FLAGS[k % 5].map((v) => v * (0.8 + 0.25 * fhash(seed + 1, k)));   // faded unevenly by the sun
    const q0 = [p0[0], p0[1] - hgt, p0[2] + sway], q1 = [p1[0], p1[1] - hgt, p1[2] + sway];
    const m0 = [(p0[0] + q0[0]) / 2, (p0[1] + q0[1]) / 2, (p0[2] + q0[2]) / 2], m1 = [(p1[0] + q1[0]) / 2, (p1[1] + q1[1]) / 2, (p1[2] + q1[2]) / 2];
    b.hang((v) => v === q0 || v === q1 ? hgt : v === m0 || v === m1 ? hgt / 2 : 0, () => {
      for (const [u0, u1, w1, w0] of [[p0, p1, m1, m0], [m0, m1, q1, q0]]) { b.quad(u0, u1, w1, w0, L.plaster, tint); b.quad(w0, w1, u1, u0, L.plaster, tint); }
    });
  }
  // the cord
  for (let k = 0; k < n; k++) { const p0 = pt(k / n), p1 = pt((k + 1) / n); b.quad([p0[0], p0[1] - 0.012, p0[2]], [p1[0], p1[1] - 0.012, p1[2]], [p1[0], p1[1] + 0.012, p1[2]], [p0[0], p0[1] + 0.012, p0[2]], L.dark, T.none); }
}
// A market stall: four poles, a plank table with what it sells, a cloth or tarp roof sloping to the road, a back cloth,
// a stool for the seller, a few baskets and sacks round it. Local: x along the road, z toward the road.
function stall(b, p, down) {
  const W = p.width / 2, D0 = -1.1, D1 = 1.0, Hb = 2.5, Hf = 2.05, cloth = CLOTH[p.cloth % CLOTH.length], v = p.variant;
  plinth(b, -W - 0.15, D0 - 0.3, W + 0.15, D1 + 0.25, down, L.mud);
  for (const [x, z, h] of [[-W, D0, Hb], [W, D0, Hb], [-W, D1, Hf], [W, D1, Hf]]) b.box(x - 0.05, 0, z - 0.05, x + 0.05, h, z + 0.05, L.wood, T.bamboo);
  // the roof: a tarp sloping toward the road, sagging between the poles, hanging a flap at the front
  const N = 6;
  for (let i = 0; i < N; i++) {
    const x0 = -W - 0.25 + (2 * W + 0.5) * i / N, x1 = -W - 0.25 + (2 * W + 0.5) * (i + 1) / N, sg = (u) => 0.12 * Math.sin(Math.PI * u);
    const u0 = i / N, u1 = (i + 1) / N;
    // the cloth in 4 rows from back to front: held along the poles' two edges, free to billow between them
    const back = D0 - 0.3, front = D1 + 0.35, at = (x, u, v) => [x, Hb + (Hf - Hb) * v + 0.05 - sg(u), back + (front - back) * v];
    b.hang((p) => -Math.sin(Math.PI * Math.min(1, Math.max(0, (p[2] - back) / (front - back)))), () => {
      for (let j = 0; j < 4; j++) { const v0 = j / 4, v1 = (j + 1) / 4, a = at(x0, u0, v0), e = at(x0, u0, v1), d = at(x1, u1, v1), c = at(x1, u1, v0); b.quad(a, e, d, c, L.plaster, cloth); b.quad(c, d, e, a, L.plaster, cloth.map((x) => x * 0.6)); }
    });
    const f0 = [x0, Hf + 0.05 - sg(u0), D1 + 0.35], f1 = [x1, Hf + 0.05 - sg(u1), D1 + 0.35], low = (f, h) => [f[0], f[1] - h, f[2]];
    // the flap along the front hangs free
    b.hang((p) => Math.max(0, (p[0] === x0 ? f0[1] : f1[1]) - p[1]), () => { for (const [h0, h1] of [[0, 0.14], [0.14, 0.28]]) { b.quad(low(f0, h1), low(f1, h1), low(f1, h0), low(f0, h0), L.plaster, cloth); b.quad(low(f0, h0), low(f1, h0), low(f1, h1), low(f0, h1), L.plaster, cloth); } });
  }
  b.box(-W, 0.3, D0 - 0.03, W, Hb, D0, L.plaster, cloth.map((x) => x * 0.75));                       // back cloth
  // the table: planks on trestles
  b.box(-W + 0.1, 0.78, -0.35, W - 0.1, 0.84, D1 - 0.05, L.planks, T.oldwood);
  for (const x of [-W + 0.3, W - 0.3]) b.box(x - 0.04, 0, -0.3, x + 0.04, 0.78, D1 - 0.1, L.wood, T.darkwood);
  // what it sells
  const G = (i) => PRODUCE[(i + v * 3) % PRODUCE.length];
  if (v === 2) {                                   // cloth: folded stacks on the table, bolts standing behind, scarves hung from the roof
    for (let x = -W + 0.35, k = 0; x < W - 0.35; x += 0.42, k++) for (let j = 0; j < 3 + (k % 3); j++)
      b.box(x - 0.17, 0.84 + j * 0.07, 0.05, x + 0.17, 0.9 + j * 0.07, 0.55, L.plaster, CLOTH[(k + j * 2) % CLOTH.length].map((c) => c * (0.7 + 0.4 * fhash(k, j))));
    for (let x = -W + 0.3, k = 0; x < W - 0.3; x += 0.28, k++) b.cyl(x, -0.75, 0, 0.11, 1.5 + 0.2 * fhash(k, 3), 8, L.plaster, CLOTH[(k + 3) % CLOTH.length]);
    for (let x = -W + 0.4, k = 0; x < W - 0.4; x += 0.55, k++) { const c = CLOTH[(k + 1) % CLOTH.length]; b.hang((p) => 2.0 - p[1], () => { for (let j = 0; j < 4; j++) { const y1 = 2.0 - j * 0.225, y0 = y1 - 0.225; b.quad([x - 0.2, y1, 0.6], [x + 0.2, y1, 0.6], [x + 0.2, y0, 0.6], [x - 0.2, y0, 0.6], L.plaster, c); b.quad([x - 0.2, y0, 0.6], [x + 0.2, y0, 0.6], [x + 0.2, y1, 0.6], [x - 0.2, y1, 0.6], L.plaster, c); } }); }
  } else if (v === 3) {                            // pots and baskets: clay pots on the table and the ground, doko baskets
    for (let x = -W + 0.35, k = 0; x < W - 0.3; x += 0.45, k++) b.dome(x, 0.25 + 0.3 * (k % 2), 0.84, 0.17 + 0.05 * fhash(k, 1), 8, L.tiles, [0.95, 0.75, 0.6]);
    for (let x = -W + 0.4, k = 0; x < W - 0.3; x += 0.7, k++) b.cyl(x, 1.45, 0, 0.12, 0.7, 10, L.reed, T.none, { r1: 0.32, top: false });
  } else if (v === 4) {                            // tea and snacks: a kettle on a stove, glasses, a bench in front
    b.box(-W + 0.3, 0.84, 0.0, -W + 0.9, 1.1, 0.5, L.concrete, T.slate); b.cyl(-W + 0.6, 0.25, 1.1, 0.16, 0.22, 10, L.concrete, T.tin);
    for (let x = -0.3, k = 0; x < W - 0.3; x += 0.16, k++) b.cyl(x, 0.6, 0.84, 0.035, 0.1, 6, L.plaster, T.sky);
    b.box(-W + 0.2, 0, 1.45, W - 0.2, 0.42, 1.75, L.planks, T.oldwood);
  } else {                                         // fruit (0) or vegetables (1): heaps in shallow baskets, sacks in front
    for (let x = -W + 0.38, k = 0; x < W - 0.3; x += 0.52, k++) for (const z of [0.15, 0.62]) {
      const c = G(k * 2 + (z > 0.3 ? 1 : 0) + v * 4).map((t) => t * (0.85 + 0.3 * fhash(k, z)));
      b.cyl(x, z, 0.84, 0.23, 0.06, 10, L.reed, T.none, { r1: 0.25 });
      b.dome(x, z, 0.89, 0.2, 9, L.plaster, c);
      for (let j = 0; j < 4; j++) { const a = j * 1.57 + fhash(k, j), rr = 0.13; b.dome(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 0.93, 0.055, 6, L.plaster, c); }
    }
    for (let x = -W + 0.5, k = 0; x < W - 0.4; x += 0.8, k++) { b.cyl(x, 1.35, 0, 0.22, 0.55, 8, L.reed, [0.8, 0.72, 0.55], { r1: 0.18 }); b.dome(x, 1.35, 0.55, 0.19, 7, L.plaster, G(k + 5)); }
  }
  b.box(W - 0.75, 0, -0.75, W - 0.4, 0.4, -0.4, L.wood, T.darkwood);                                 // the seller's stool
}
// A village house past the gate (Newar brick, two or three storeys, carved windows, a tiled or tin roof), smaller and
// plainer the further out it stands. Local: x along the front, z out of the front.
function cottage(b, p, down) {
  const v = p.variant % 4, W = v === 3 ? 3.4 : 4.0, zb = v === 3 ? -2.6 : -3.0, zf = 2.4, H1 = 2.5, storeys = v === 1 ? 3 : 2, Ht = H1 * storeys;
  plinth(b, -W - 0.3, zb - 0.3, W + 0.3, zf + 0.6, down + 0.3, L.stone);
  const wallL = v === 2 ? L.rough : L.brick, wallT = v === 2 ? T.lime : T.none;
  b.box(-W, 0, zb, W, 0.7, zf, L.plaster, T.red);                                                   // red earth skirting
  b.box(-W, 0.7, zb, W, Ht, zf, wallL, wallT);
  for (let k = 1; k < storeys; k++) b.box(-W - 0.05, k * H1 - 0.1, zb - 0.05, W + 0.05, k * H1 + 0.08, zf + 0.06, L.wood, T.darkwood);   // floor bands
  openingAt(b, 'door', 0, 0, zf, 'z', 1.2, 2.05);
  for (let k = 0; k < storeys; k++) for (const x of k === 0 ? [-2.4, 2.4] : [-2.4, 0, 2.4]) windowAt(b, x * W / 4, k * H1 + 0.85, zf, 'z', k === 1 ? 1.1 : 0.75, k === 1 ? 0.9 : 0.8);
  for (let k = 0; k < storeys; k++) windowAt(b, 0.4, k * H1 + 0.9, W, 'x', 0.7, 0.8);
  if (v === 0 || v === 1) b.gable(-W, zb - 0.7, W, zf + 0.75, Ht, 1.6, L.tiles, T.none, wallL, wallT, 0.5);
  else if (v === 2) b.hip(-W - 0.7, zb - 0.7, W + 0.7, zf + 0.7, Ht, 1.4, L.tilesB, T.none);
  else b.shed(-W - 0.35, zb - 0.4, W + 0.35, zf + 0.6, Ht + 0.9, Ht + 0.1, L.concrete, (p.x * 7 % 2) > 1 ? T.rust : T.tin);
  if (v !== 3) b.box(-W, H1, zf, W, H1 + 0.12, zf + 0.9, L.planks, T.oldwood);                        // a small balcony
}
// A wooden roadside fence along a line of points [{x, y, z}] (world: x east, y north, z ground above sea level):
// split-pole posts every ~2.2 m set in the ground, a little crooked, two rails and a low board, weathered.
export function fenceRun(b, pts, BASE, seed = 1) {
  if (pts.length < 2) return;
  const posts = []; let acc = 0, next = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (acc >= next || i === pts.length - 1) { posts.push({ ...pts[i], h: 1.1 + 0.12 * fhash(seed, i), lean: (fhash(i, seed) - 0.5) * 0.06 }); next = acc + 2.1 + 0.3 * fhash(i + 7, seed); }
  }
  const W = (p, up, lx = 0) => [p.x, p.z - BASE + up, -p.y];
  for (let k = 0; k < posts.length; k++) {
    const p = posts[k], s = 0.07 + 0.015 * fhash(k, seed), top = p.z - BASE + p.h, foot = p.z - BASE - 0.5;
    b.box(p.x - s, foot, -p.y - s, p.x + s, top, -p.y + s, L.wood, fhash(k, 3) < 0.5 ? T.darkwood : T.oldwood);
    if (k === 0) continue;
    const a = posts[k - 1];
    for (const [up, r, tint] of [[0.95, 0.045, T.oldwood], [0.52, 0.045, T.darkwood], [0.16, 0.06, T.oldwood]]) {
      const y0 = a.z - BASE + up * a.h / 1.15, y1 = p.z - BASE + up * p.h / 1.15;
      const nx = -(p.y - a.y), ny = p.x - a.x, nl = Math.hypot(nx, ny) || 1, ox = nx / nl * r, oy = ny / nl * r;
      b.quad([a.x - ox, y0 - r, -(a.y - oy)], [p.x - ox, y1 - r, -(p.y - oy)], [p.x - ox, y1 + r, -(p.y - oy)], [a.x - ox, y0 + r, -(a.y - oy)], L.wood, tint);
      b.quad([a.x + ox, y0 + r, -(a.y + oy)], [p.x + ox, y1 + r, -(p.y + oy)], [p.x + ox, y1 - r, -(p.y + oy)], [a.x + ox, y0 - r, -(a.y + oy)], L.wood, tint);
      b.quad([a.x - ox, y0 + r, -(a.y - oy)], [p.x - ox, y1 + r, -(p.y - oy)], [p.x + ox, y1 + r, -(p.y + oy)], [a.x + ox, y0 + r, -(a.y + oy)], L.wood, tint);
    }
  }
}
const BUILD = { shrine, farmhouse, shed, stack, teashop, mill, chorten, maniwall, goatshed, gate, stall, cottage, chautari, tharu, mudhouse, machan,
  rchouse: (b, p, down) => rchouse(b, p, down, L, openingAt), kiosk: (b, p, down) => kiosk(b, p, down, L) };      // (the roads past the lap: netmesh.js)

// the suspension bridge, built straight in world space (x east, y up = height above BASE, z south)
function bridge(b, p) {
  const A = [p.a[0], p.footA - BASE, -p.a[1]], B = [p.b[0], p.footB - BASE, -p.b[1]];
  const dx = B[0] - A[0], dz = B[2] - A[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, sx = -uz, sz = ux, half = 0.75;
  const towerH = 5.0, deckA = A[1] + 0.6, deckB = B[1] + 0.6, sag = 1.6, csag = 3.2;
  const at = (t, side, y) => [A[0] + dx * t + sx * side, y, A[2] + dz * t + sz * side];
  // towers: two concrete legs and a beam each end
  for (const [E, t] of [[A, 0], [B, 1]]) {
    for (const side of [-half - 0.2, half + 0.2]) { const c = at(t, side, 0); b.box(c[0] - 0.25, E[1] - 0.6, c[2] - 0.25, c[0] + 0.25, E[1] + towerH, c[2] + 0.25, L.concrete, T.none, { bottom: true }); }
    const c0 = at(t, -half - 0.45, 0), c1 = at(t, half + 0.45, 0);
    b.box(Math.min(c0[0], c1[0]) - 0.2, E[1] + towerH - 0.4, Math.min(c0[2], c1[2]) - 0.2, Math.max(c0[0], c1[0]) + 0.2, E[1] + towerH, Math.max(c0[2], c1[2]) + 0.2, L.concrete, T.none);
  }
  const N = 32, topA = A[1] + towerH - 0.2, topB = B[1] + towerH - 0.2;
  const deckY = (t) => deckA + (deckB - deckA) * t - sag * 4 * t * (1 - t), cableY = (t) => topA + (topB - topA) * t - csag * 4 * t * (1 - t);
  for (let k = 0; k < N; k++) {
    const t0 = k / N, t1 = (k + 1) / N;
    // deck planks
    const a = at(t0, -half, deckY(t0)), bb = at(t0, half, deckY(t0)), c = at(t1, half, deckY(t1)), d = at(t1, -half, deckY(t1));
    b.quad(d, c, bb, a, L.planks, T.wood); b.quad(a, bb, c, d, L.planks, T.wood);
    for (const side of [-half - 0.05, half + 0.05]) {
      // main cables and the hand cable, as thin bars
      for (const [yf, r] of [[cableY, 0.05], [(t) => deckY(t) + 1.0, 0.03]]) {
        const p0 = at(t0, side, yf(t0)), p1 = at(t1, side, yf(t1));
        b.quad([p0[0], p0[1] - r, p0[2]], [p1[0], p1[1] - r, p1[2]], [p1[0], p1[1] + r, p1[2]], [p0[0], p0[1] + r, p0[2]], L.dark, T.slate);
        b.quad([p0[0], p0[1] + r, p0[2]], [p1[0], p1[1] + r, p1[2]], [p1[0], p1[1] - r, p1[2]], [p0[0], p0[1] - r, p0[2]], L.dark, T.slate);
      }
      // hangers
      if (k % 2 === 0) { const q = at(t0, side, 0); b.box(q[0] - 0.015, deckY(t0), q[2] - 0.015, q[0] + 0.015, cableY(t0), q[2] + 0.015, L.dark, T.slate); }
    }
  }
}

// one piece's parts in world space. `sink`: where its openings go, if the houses' material is there to draw them: sink(place, piece, openings)
export function buildPiece(b, p, sink = null) {
  if (p.kind === 'bridge') return bridge(b, p);
  const sub = new Builder(), down = Math.max(0.3, p.top - p.foot); if (sink) sub.open = [];
  BUILD[p.kind](sub, p, down);
  // local x along the front, z out of the front; the piece's yaw (fill.js) is the direction its front looks, in map
  // terms (x east, y north): the front's normal (local +z) goes there
  const fx = Math.cos(p.yaw), fy = Math.sin(p.yaw), floor = p.top - BASE + 0.3;
  const place = (from, pos, nrm) => {
    for (let i = 0; i < from.pos.length; i += 3) {
      const lx = from.pos[i], ly = from.pos[i + 1], lz = from.pos[i + 2];
      // local z -> (fx, fy) on the map, local x -> (-fy, fx) (a turn, not a mirror: faces stay outward)
      const mx = p.x + lz * fx - lx * fy, my = p.y + lz * fy + lx * fx;
      pos.push(mx, floor + ly, -my);
      const nx = from.nrm[i], ny = from.nrm[i + 1], nz = from.nrm[i + 2];
      const wx = nz * fx - nx * fy, wy = nz * fy + nx * fx;
      nrm.push(wx, ny, -wy);
    }
  };
  place(sub, b.pos, b.nrm);
  b.lay.push(...sub.lay); b.tint.push(...sub.tint); b.free.push(...sub.free);
  if (sink && sub.open.length) sink(place, p, sub.open);
}

// the windows, doors and rooms of these houses, in the houses' own material
function openingGeometry(list, L, far) {
  const pos = [], nrm = [], uv = [], look = [], idx = [];
  for (const [place, p, open] of list) { const a = dressVillage(p, open, L, far), base = pos.length / 3; place(a, pos, nrm); for (const v of a.uv) uv.push(v); for (const v of a.look) look.push(v); for (const k of a.idx) idx.push(base + k); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('hsUv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('hsLook', new THREE.Float32BufferAttribute(look, 4));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
// Drawn in as few calls as it takes: one mesh a block in full, only while one of its houses is within VILLAGE.near m; the flat panes of all
// the others in one single mesh, whose list of triangles is written anew when a block comes near or falls behind; and the same mesh with every
// house in it for the reflections (reflect.js shows it there and hides the other two). The corner shading leaves them all out (main.js).
function villageWindows(scene, blocks, houses) {
  const make = (g, name, shadow) => { const m = new THREE.Mesh(g, houses.mat); m.name = name; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
  const near = blocks.map(([k, open], i) => { const m = make(openingGeometry(open, houses.L, false), `fill-windows-${k}`, true); m.userData.block = i; return m; }), all = openingGeometry(blocks.flatMap(([, open]) => open), houses.L, true), parts = [];
  let at = 0; for (const [, open] of blocks) { const n = open.reduce((a, [, p, o]) => a + dressVillage(p, o, houses.L, true).idx.length, 0); parts.push([at, at += n]); }
  const w = made('fill.windows', () => ({ homes: blocks.map(([, open]) => open.map(([, p]) => [p.x, p.top - BASE + 2.5, -p.y])), parts, all: { a: Object.fromEntries(Object.entries(all.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])), i: (all.attributes.position.count > 65535 ? Uint32Array : Uint16Array).from(all.index.array) } }));
  return showWindows(scene, w, houses, null, near);
}
function showWindows(scene, w, houses, still, near = []) {
  const make = (g, name, shadow) => { const m = new THREE.Mesh(g, houses.mat); m.name = name; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
  const list = w.homes.map((homes, i) => ({ near: near[i] || null, homes: homes.map((p) => new THREE.Vector3(...p)), part: w.parts[i] }));
  if (still) scene.add(still.use('fill-windows-near', { material: houses.mat, each(m) { m.visible = false; list[m.userData.block].near = m; }, gone(m) { list[m.userData.block].near = null; } }));
  const all = new THREE.BufferGeometry(); for (const [k, [d, n]] of Object.entries(w.all.a)) all.setAttribute(k, new THREE.BufferAttribute(d, n)); all.setIndex(new THREE.BufferAttribute(w.all.i, 1)); all.computeBoundingSphere();
  const full = all.index.array, some = new THREE.BufferGeometry(), index = new THREE.BufferAttribute(new full.constructor(full.length), 1);
  for (const n of Object.keys(all.attributes)) some.setAttribute(n, all.attributes[n]); some.setIndex(index); some.boundingSphere = all.boundingSphere;
  const far = make(some, 'fill-windows-far', false), mirror = make(all, 'fill-windows-mirror', false); mirror.visible = false;
  let was = null;
  const update = (camera) => {
    let now = ''; list.forEach((b, i) => { if (!b.near) return; b.near.visible = b.homes.some((h) => h.distanceToSquared(camera.position) < VILLAGE.near * VILLAGE.near); if (b.near.visible) now += i + ' '; });
    if (now === was) return; was = now;
    let n = 0; for (const b of list) if (!b.near || !b.near.visible) { index.array.set(full.subarray(...b.part), n); n += b.part[1] - b.part[0]; }
    index.needsUpdate = true; some.setDrawRange(0, n);
  };
  return { list, far, mirror, update };
}

// ---------------------------------------------------------------- the material
// city: the same pictures on the new city's walls, whose windows, glass, shutters and shops are worked out in the paint (nayamesh.js)
function fillMaterial(tex, city = false) {
  const uniforms = { ...(tex.at ? { ...tex.lib.uniforms, fkAt: { value: tex.at } } : { fkAlb: { value: tex.alb }, fkNrm: { value: tex.nrm } }), fkTile: { value: FILL_TEX.map((f) => f[1]) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms, windUniforms, NET_LAMP);
    if (city) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + CITY_VERTEX.common).replace('#include <project_vertex>', '#include <project_vertex>\n' + CITY_VERTEX.out);
    else shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aLayer; attribute vec3 aTint; varying vec3 vFkW; varying vec3 vFkN; flat varying float vFkL; varying vec3 vFkT; flat varying float vFkG;
attribute float aFree;
${WIND_GLSL}
// cloth in the shared wind: hanging pieces swing up about what holds them and ripple to their free edge, roof cloths billow
vec3 fkCloth( vec3 p, inout vec3 n ) {
  if ( aFree == 0.0 || aFree > 50.0 ) return p;
  vec3 w = windAtW( ( modelMatrix * vec4( p, 1.0 ) ).xyz ); float t = uWindBase.w, sp = min( length( w ), 20.0 ), own = dot( p.xz, vec2( 0.37, 0.53 ) );
  if ( aFree < 0.0 ) { p.y -= aFree * ( 0.045 * sin( t * 1.7 + own ) + 0.028 * sin( t * 4.1 + p.x * 1.9 + p.z * 1.3 ) + 0.018 * max( sp - 2.0, 0.0 ) * ( 1.0 + 0.5 * sin( t * 11.0 + p.x * 2.0 ) ) ); return p; }
  float sgn = dot( n, vec3( 0.93, 0.21, 0.37 ) ) < 0.0 ? - 1.0 : 1.0; vec3 d = n * sgn;          // (both faces of the cloth move the same way)
  float wn = clamp( dot( w, d ), - 25.0, 25.0 ), th = 1.2 * tanh( 0.11 * wn * ( 1.0 + 0.12 * abs( wn ) ) ) + 0.10 * sin( t * 1.1 + own ) + 0.05 * sin( t * 2.7 + own * 2.0 + p.x );
  float amp = min( 0.075, 0.014 + 0.0065 * sp ) * min( aFree / 0.28, 1.6 ), ph = 21.0 * aFree - ( 7.0 + 1.4 * min( sp, 14.0 ) ) * t + dot( p.xz, vec2( 5.0, 6.3 ) );
  p += d * ( aFree * sin( th ) + amp * sin( ph ) ); p.y += aFree * ( 1.0 - cos( th ) );
  n = normalize( n * cos( th ) - vec3( 0.0, sin( th ) * sgn, 0.0 ) + vec3( 0.0, amp * 14.0 * cos( ph ) * sgn, 0.0 ) );
  return p;
}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal ); vec3 fkAt = fkCloth( position, objectNormal );')
      .replace('#include <begin_vertex>', 'vec3 transformed = fkAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFkW = (modelMatrix * vec4(position, 1.0)).xyz; vFkN = normalize(mat3(modelMatrix) * objectNormal); vFkL = aLayer; vFkT = aTint; vFkG = aFree > 150.0 ? 9.0 : aFree > 50.0 ? 1.0 : 0.0;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${PAINT_LITE ? 'uniform highp sampler2DArray fkAlb, fkNrm;' + farmLite.common : `${LIB_GLSL}uniform vec2 fkAt[${FILL_TEX.length}];`}
uniform float fkTile[${FILL_TEX.length}];
varying vec3 vFkW; varying vec3 vFkN; flat varying float vFkL; varying vec3 vFkT; flat varying float vFkG; uniform float netLamp;
float fkRough; vec3 fkWorldN;
vec3 fkLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', PAINT_LITE ? farmLite.map : `
  vec3 N = normalize(vFkN), P = vFkW; float layer = vFkL, t = fkTile[int(layer + 0.5)]; vec2 at = fkAt[int(layer + 0.5)];
  vec3 w = pow(abs(N), vec3(4.0)); w /= max(w.x + w.y + w.z, 1e-4);
  vec2 ux = P.zy / t, uy = P.xz / t, uz = P.xy / t;
  vec4 a = lbRead(0, ux, at) * w.x + lbRead(0, uy, at) * w.y + lbRead(0, uz, at) * w.z;
  vec2 nx = lbRead(1, ux, at).rg * 2.0 - 1.0, ny = lbRead(1, uy, at).rg * 2.0 - 1.0, nz = lbRead(1, uz, at).rg * 2.0 - 1.0;
  float ao = lbRead(2, ux, at).g * w.x + lbRead(2, uy, at).g * w.y + lbRead(2, uz, at).g * w.z;
  vec3 tx = vec3(0.0, nx.y, nx.x) * sign(N.x), ty = vec3(ny.x, 0.0, ny.y) * sign(N.y), tz = vec3(nz.x, nz.y, 0.0) * sign(N.z);
  fkWorldN = normalize(N + (tx * w.x + ty * w.y + tz * w.z) * 1.2);
  vec3 alb = fkLinear(a.rgb) * vFkT * mix(1.0, ao, 0.7);
  if (vFkG > 0.5) alb = mix(alb, vFkT * 0.42, 0.7);      // (the tunnel's lining: painted, only a little of the picture's stains)
  diffuseColor.rgb *= clamp(alb, 0.0, 0.9);
  fkRough = clamp(a.a, 0.3, 1.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fkRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(fkWorldN, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vFkG * netLamp * vec3(1.0, 0.93, 0.80);      // (the tunnel's lamps: its brightness is painted in, netmesh.js)`);
    if (city) shader.fragmentShader = shader.fragmentShader.replace('float fkRough; vec3 fkWorldN;', 'float fkRough; vec3 fkWorldN;' + CITY_FACE.common + LIT_COMMON).replace('float roughnessFactor = fkRough;', (city === 'terai' ? LIT(TERAI(CITY_FACE.map)) : CITY_FACE.map) + '\n  float roughnessFactor = fkRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cyMetal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += cyGlow;');
  };
  m.customProgramCacheKey = () => (city ? (city === 'terai' ? 'peregrine-terai-4' : 'peregrine-city-1') : 'peregrine-fill') + (PAINT_LITE ? '-lite-2' : '-3'); m.name = city ? 'naya' : '';
  return m;
}

// the tables that sell fruit and vegetables, for the fruit that rolls off them (envfx_sim.js): the spot, the way the front
// looks, the table's top (m above sea level) and the colours of what lies on it, as stall() lays it out
export function fruitTables(pieces) {
  return pieces.filter((p) => p.kind === 'stall' && p.variant < 2).map((p) => {
    const cols = []; for (let x = -p.width / 2 + 0.38, k = 0; x < p.width / 2 - 0.3; x += 0.52, k++) for (const j of [0, 1]) { const i = (k * 2 + j + p.variant * 7) % PRODUCE.length; if ([0, 1, 2, 7].includes(i)) cols.push(PRODUCE[i].map((c) => c * 0.46)); }   // (what rolls well and reads as fruit at a glance: tomatoes, oranges, green ones, apples)
    return { x: p.x, y: p.y, yaw: p.yaw, width: p.width, z: p.top + 0.3 + 0.86, cols };
  }).filter((t) => t.cols.length);
}

// the plan only (for the trees, which load before the textures): call early
export function planFill(track) {
  if (!track.ground) return null;
  const pieces = made('fill.pieces', () => makeFillPlan(track, track.ground.height, riverPath(track)));
  return { pieces, lookup: fillLookup(pieces) };
}

// the houses' paint alone, for a world whose houses come from elsewhere (province/)
export async function loadCityPaint(renderer) { const pairs = FILL_TEX.map((f) => [`./${f[0]}_albedo.webp`, `./${f[0]}_normal.webp`, f[1]]), tex = !PAINT_LITE ? { lib: library(renderer), at: library(renderer).take(pairs, { fine: false }) } : await packedArrays(FILL_TEX.map((f) => `./${f[0]}_albedo.webp`), FILL_TEX.map((f) => `./${f[0]}_normal.webp`), 2048, renderer, 'the houses of the province', true, { hao: false }); return fillMaterial(tex, 'terai'); }

// builds the pieces into the scene in blocks of ~250 m, each its own mesh (culled by view as usual)
const NEAR_ONLY = new Set(['lamp', 'signal', 'busstop', 'blocks', 'cutwall', 'rail', 'pole', 'kmstone', 'post', 'tube']);
export async function loadFill({ scene, renderer, plan, track = null, roadPlan = null, houses = null, still = null }) {
  if (!plan) return null;
  // the wooden fences (Dec 21): every stretch the road plan marks 'fence' (the city's ends where the houses thin out,
  // and the set pieces past the gates), standing 12 cm behind the wall line the car meets
  const fences = [];
  if (track && roadPlan && !still) {
    const P = track.points, n = P.length, land = track.ground ? track.ground.height : null;
    for (const [kinds, sgn] of [[roadPlan.left, 1], [roadPlan.right, -1]]) {
      let run = [];
      const flush = () => { if (run.length > 1) fences.push(run); run = []; };
      for (let c = 0; c <= n; c++) {
        const i = c % n, q = P[i];
        if (kinds[i] !== 'fence') { flush(); continue; }
        const w = (sgn > 0 ? q.wallL ?? q.wall : q.wallR ?? q.wall) + 0.12, d = sgn * w;
        const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
        const roadZ = q.h - d * Math.tan(q.bank);
        const z = q.section === 'city' || !land ? roadZ : Math.min(roadZ + 0.3, land(x, y));
        run.push({ x, y, z });
      }
      flush();
    }
  }
  const pairs = FILL_TEX.map((f) => [`./${f[0]}_albedo.webp`, `./${f[0]}_normal.webp`, f[1]]), tex = !PAINT_LITE ? { lib: library(renderer), at: library(renderer).take(pairs, { fine: false }) } : await packedArrays(FILL_TEX.map((f) => `./${f[0]}_albedo.webp`), FILL_TEX.map((f) => `./${f[0]}_normal.webp`), 2048, renderer, 'farms and set pieces', true, { hao: !PAINT_LITE });   // (Dec 22: at 1024: never nearer than the fence they stand behind, where that is still finer than the screen; 150 MB less on the card)
  const mat = fillMaterial(tex), blocks = new Map(), meshes = [], windows = [];
  // rails, poles, wires and stones: thinner than a pixel past `near` metres, so they are left out there
  const small = new Set(), reachOf = (m) => { const n = m.userData.near ? Math.min(m.userData.near, SCENE.houses.small) : SCENE.houses.farms; if (n) { m.userData.near = n; small.add(m); } }, updateWith = (v) => (camera) => { const c = camera.position; for (const m of small) { const B = m.geometry.boundingSphere, r = m.userData.near + B.radius; m.visible = (B.center.x - c.x) ** 2 + (B.center.z - c.z) ** 2 < r * r; } if (v) v.update(camera); };
  if (still) {      // (built ahead, in the world's squares: engine/squares.js)
    scene.add(still.use('fill', { material: mat, each(m) { reachOf(m); }, gone(m) { small.delete(m); } })); const w = made('fill.windows'), village = w && houses ? showWindows(scene, w, houses, still) : null;
    return { meshes, village, update: updateWith(village), pieces: plan.pieces, material: mat, cityMaterial: () => fillMaterial(tex, true) };
  }
  for (const p of plan.pieces) { const k = `${Math.floor(p.x / 250)},${Math.floor(p.y / 250)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(p); }
  fences.forEach((run, fi) => { const p0 = run[Math.floor(run.length / 2)], k = `${Math.floor(p0.x / 250)},${Math.floor(p0.y / 250)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push({ kind: 'fencerun', run, seed: fi + 1 }); });
  // what stands beside the roads past the lap (netside.js), a square of the world at a time: what is seen from far, and what is not
  if (track && track.side) for (const p of track.side.items) { const k = `net-${NEAR_ONLY.has(p.kind) ? 'small-' : ''}${Math.floor(p.x / 256)},${Math.floor(p.y / 256)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(p); }
  for (const [k, list] of blocks) {
    const b = new Builder(), open = [], sink = houses ? (...a) => open.push(a) : null;
    for (const p of list) { if (p.kind === 'fencerun') fenceRun(b, p.run, BASE, p.seed); else if (p.R || !BUILD[p.kind] && p.kind !== 'bridge') drawSide(b, p, L); else buildPiece(b, p, sink); }
    const g = builderGeometry(b);
    const mesh = new THREE.Mesh(g, mat); mesh.name = `fill-${k}`; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.solid = true; if (k.startsWith('net-small')) mesh.userData.near = 900;
    reachOf(mesh); scene.add(mesh); meshes.push(mesh);
    if (open.length) windows.push([k, open]);
  }
  const village = windows.length ? villageWindows(scene, windows, houses) : null;
  return { meshes, village, update: updateWith(village), pieces: plan.pieces, material: mat, cityMaterial: () => fillMaterial(tex, true) };
}
// what a Builder has gathered, as a mesh's shape for this material
export function builderGeometry(b) {
  const g = new THREE.BufferGeometry(), set = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); set('position', b.pos, 3); set('normal', b.nrm, 3); set('aLayer', b.lay, 1); set('aTint', b.tint, 3); set('aFree', b.free, 1); g.computeBoundingSphere(); return g;
}
export { Builder, L as LAYERS };
