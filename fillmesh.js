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
import { makeFillPlan, fillLookup } from './fill.js';
import { riverPath, BASE } from './trackmesh.js';

// the array: [file, tile m]
export const FILL_TEX = [
  ['houses/tex/plaster', 3.0], ['houses/tex/plaster_rough', 2.5], ['houses/tex/wood', 1.5], ['houses/tex/planks', 1.6],
  ['houses/tex/stone', 2.0], ['houses/tex/dark', 4.0], ['houses/tex/gold', 1.0], ['fill/tex/thatch', 2.0],
  ['fill/tex/reed', 1.5], ['fill/tex/mud', 3.0], ['edges/tex/drystone', 2.0], ['edges/tex/rustic', 2.0], ['edges/tex/concrete', 2.0],
];
const L = { plaster: 0, rough: 1, wood: 2, planks: 3, stone: 4, dark: 5, gold: 6, thatch: 7, reed: 8, mud: 9, drystone: 10, rustic: 11, concrete: 12 };
// tints (multipliers on the texture, linear)
const T = {
  none: [1, 1, 1], red: [0.62, 0.22, 0.11], lime: [1.25, 1.22, 1.12], sky: [0.85, 0.98, 1.15], wood: [0.75, 0.62, 0.5],
  darkwood: [0.45, 0.36, 0.3], slate: [0.55, 0.57, 0.6], tin: [0.62, 0.56, 0.5], rust: [0.62, 0.36, 0.22], white: [1.35, 1.33, 1.28],
};

// ---------------------------------------------------------------- shapes
class Builder {
  constructor() { this.pos = []; this.nrm = []; this.lay = []; this.tint = []; }
  tri(a, b, c, layer, tint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) { this.pos.push(...p); this.nrm.push(nx, ny, nz); this.lay.push(layer); this.tint.push(...tint); }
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
function windowAt(b, x, y, z, face, w = 0.8, h = 0.85) {
  // a dark wooden frame standing 6 cm proud of the wall, the opening darker inside
  if (face === 'z') { b.box(x - w / 2, y, z, x + w / 2, y + h, z + 0.08, L.wood, T.darkwood); b.box(x - w / 2 + 0.1, y + 0.1, z + 0.08, x + w / 2 - 0.1, y + h - 0.1, z + 0.09, L.dark, T.none); }
  else { b.box(z, y, x - w / 2, z + 0.08, y + h, x + w / 2, L.wood, T.darkwood); b.box(z + 0.08, y + 0.1, x - w / 2 + 0.1, z + 0.09, y + h - 0.1, x + w / 2 - 0.1, L.dark, T.none); }
}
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
  b.box(-0.5, 0, zf, 0.5, 1.85, zf + 0.08, L.wood, T.darkwood);
  for (const x of [-3, 0, 3]) windowAt(b, x, H1 + 0.55, zf, 'z', 0.7, 0.75);
  windowAt(b, -1.2, 1.1, W, 'x'); windowAt(b, 1.0, H1 + 0.55, W, 'x', 0.6, 0.7);
  // roof: 0 thatch hipped, 1 slate hipped, 2 tin gable
  if (v === 0) b.hip(-W - 0.8, zb - 0.8, W + 0.8, zv + 0.5, H2, 2.6, L.thatch, T.none);
  else if (v === 1) b.hip(-W - 0.6, zb - 0.6, W + 0.6, zv + 0.35, H2, 2.0, L.drystone, T.slate);
  else b.gable(-W, zb - 0.6, W, zv + 0.4, H2, 1.3, L.concrete, (p.x * 7 % 2) > 1 ? T.rust : T.tin, L.rough, T.lime, 0.5);
}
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
  b.box(-0.1, 1.0, zf, 0.9, 2.0, zf + 0.06, L.dark, T.none);
  for (const x of [-W + 0.1, W - 0.1]) b.box(x - 0.07, 0, zf + 1.85, x + 0.07, 2.2, zf + 1.98, L.wood, T.darkwood);
  b.shed(-W - 0.3, zb - 0.4, W + 0.3, zf + 2.1, H + 0.5, 2.15, L.concrete, T.tin);
}
function mill(b, p, down) {
  const W = 1.3;
  plinth(b, -W - 0.2, -W - 0.2, W + 0.2, W + 0.2, down + 0.2);
  b.box(-W, 0, -W, W, 1.7, W, L.drystone);
  b.box(-0.35, 0, W, 0.35, 1.2, W + 0.05, L.dark, T.none);
  b.gable(-W, -W - 0.4, W, W + 0.4, 1.7, 1.1, L.thatch, T.none, L.drystone, T.none, 0.3);
  // the wooden chute that brings the water down to the wheel (toward the river, -x)
  b.box(-W - 4.0, 0.3, -0.2, -W, 0.55, 0.2, L.planks, T.darkwood);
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
function goatshed(b, p, down) {
  const W = 1.8, D = 1.4;
  plinth(b, -W - 0.1, -D - 0.1, W + 0.1, D + 0.1, down + 0.15, L.rustic);
  b.box(-W, 0, -D, W, 1.5, -D + 0.35, L.rustic); b.box(-W, 0, -D, -W + 0.35, 1.3, D, L.rustic); b.box(W - 0.35, 0, -D, W, 1.3, D, L.rustic);
  b.shed(-W - 0.3, -D - 0.3, W + 0.3, D + 0.6, 1.75, 1.2, L.thatch, T.none);
}
const BUILD = { farmhouse, shed, stack, teashop, mill, chorten, maniwall, goatshed };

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

// one piece's parts in world space
export function buildPiece(b, p) {
  if (p.kind === 'bridge') return bridge(b, p);
  const sub = new Builder(), down = Math.max(0.3, p.top - p.foot);
  BUILD[p.kind](sub, p, down);
  // local x along the front, z out of the front; the piece's yaw (fill.js) is the direction its front looks, in map
  // terms (x east, y north): the front's normal (local +z) goes there
  const fx = Math.cos(p.yaw), fy = Math.sin(p.yaw), floor = p.top - BASE + 0.3;
  for (let i = 0; i < sub.pos.length; i += 3) {
    const lx = sub.pos[i], ly = sub.pos[i + 1], lz = sub.pos[i + 2];
    // local z -> (fx, fy) on the map, local x -> (-fy, fx) (a turn, not a mirror: faces stay outward)
    const mx = p.x + lz * fx - lx * fy, my = p.y + lz * fy + lx * fx;
    b.pos.push(mx, floor + ly, -my);
    const nx = sub.nrm[i], ny = sub.nrm[i + 1], nz = sub.nrm[i + 2];
    const wx = nz * fx - nx * fy, wy = nz * fy + nx * fx;
    b.nrm.push(wx, ny, -wy);
  }
  b.lay.push(...sub.lay); b.tint.push(...sub.tint);
}

// ---------------------------------------------------------------- the material
function fillMaterial(tex) {
  const uniforms = { fkAlb: { value: tex.alb }, fkNrm: { value: tex.nrm }, fkHao: { value: tex.hao }, fkTile: { value: FILL_TEX.map((f) => f[1]) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLayer; attribute vec3 aTint; varying vec3 vFkW; varying vec3 vFkN; flat varying float vFkL; varying vec3 vFkT;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFkW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFkN = normalize(mat3(modelMatrix) * objectNormal); vFkL = aLayer; vFkT = aTint;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray fkAlb, fkNrm, fkHao;
uniform float fkTile[${FILL_TEX.length}];
varying vec3 vFkW; varying vec3 vFkN; flat varying float vFkL; varying vec3 vFkT;
float fkRough; vec3 fkWorldN;
vec3 fkLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
      .replace('#include <map_fragment>', `
  vec3 N = normalize(vFkN), P = vFkW; float layer = vFkL, t = fkTile[int(layer + 0.5)];
  vec3 w = pow(abs(N), vec3(4.0)); w /= max(w.x + w.y + w.z, 1e-4);
  vec2 ux = P.zy / t, uy = P.xz / t, uz = P.xy / t;
  vec4 a = texture(fkAlb, vec3(ux, layer)) * w.x + texture(fkAlb, vec3(uy, layer)) * w.y + texture(fkAlb, vec3(uz, layer)) * w.z;
  vec2 nx = texture(fkNrm, vec3(ux, layer)).rg * 2.0 - 1.0, ny = texture(fkNrm, vec3(uy, layer)).rg * 2.0 - 1.0, nz = texture(fkNrm, vec3(uz, layer)).rg * 2.0 - 1.0;
  float ao = texture(fkHao, vec3(ux, layer)).g * w.x + texture(fkHao, vec3(uy, layer)).g * w.y + texture(fkHao, vec3(uz, layer)).g * w.z;
  vec3 tx = vec3(0.0, nx.y, nx.x) * sign(N.x), ty = vec3(ny.x, 0.0, ny.y) * sign(N.y), tz = vec3(nz.x, nz.y, 0.0) * sign(N.z);
  fkWorldN = normalize(N + (tx * w.x + ty * w.y + tz * w.z) * 1.2);
  vec3 alb = fkLinear(a.rgb) * vFkT * mix(1.0, ao, 0.7);
  diffuseColor.rgb *= clamp(alb, 0.0, 0.9);
  fkRough = clamp(a.a, 0.3, 1.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fkRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(fkWorldN, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => 'peregrine-fill';
  return m;
}

// the plan only (for the trees, which load before the textures): call early
export function planFill(track) {
  if (!track.ground) return null;
  const pieces = makeFillPlan(track, track.ground.height, riverPath(track));
  return { pieces, lookup: fillLookup(pieces) };
}

// builds the pieces into the scene in blocks of ~250 m, each its own mesh (culled by view as usual)
export async function loadFill({ scene, renderer, plan }) {
  if (!plan) return null;
  const tex = await packedArrays(FILL_TEX.map((f) => `./${f[0]}_albedo.webp`), FILL_TEX.map((f) => `./${f[0]}_normal.webp`), 2048, renderer, 'farms and set pieces');
  const mat = fillMaterial(tex), blocks = new Map(), meshes = [];
  for (const p of plan.pieces) { const k = `${Math.floor(p.x / 250)},${Math.floor(p.y / 250)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(p); }
  for (const [k, list] of blocks) {
    const b = new Builder();
    for (const p of list) buildPiece(b, p);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute('aLayer', new THREE.Float32BufferAttribute(b.lay, 1));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(b.tint, 3));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat); mesh.name = `fill-${k}`; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.solid = true;
    scene.add(mesh); meshes.push(mesh);
  }
  return { meshes, pieces: plan.pieces };
}
export { Builder };
