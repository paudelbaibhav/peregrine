// Where trees and bushes stand in a province (Dec 29), a cell of 48 m at a time, always the same ones: sal forest where the forest is, a few shade trees between the houses, one now and then in the
// fields and rows of them along the banks, and what the town has planted: bushes and young trees in the fenced middle of the big road, saplings along its footpaths. Pure numbers: the page draws
// them (vegstream.js), the car meets the stems (solids.js), a worker shades the ground with them.
import { COVER } from './land.js';
import { hash, noise, sm } from './build.js';
import { SEASON } from './season.js';
export const CELL = 48;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// how big each kind's models are, for the shade: crown radius, height at scale 1 (vegetation/trees.json)
export const SIZE = { broad: [5.4, 13], sal: [6.2, 23], bush: [0.7, 1.05], pine: [4, 14] };
const FORM = { broad: [{}, { sy: 0.86, sxz: 1.32, tint: [0.92, 1.02, 0.80] }, { sy: 1.12, sxz: 0.95, tint: [0.80, 0.94, 0.72] }, { sy: 0.62, sxz: 1.50, tint: [0.98, 1.06, 0.84] }, { sy: 1.16, sxz: 1.02, tint: [0.84, 0.92, 0.88] }, { sy: 0.70, sxz: 1.36, tint: [0.80, 0.92, 0.80] }, { sy: 0.95, sxz: 1.10, tint: [0.66, 0.84, 0.66] }, { sy: 0.78, sxz: 1.18, tint: [0.72, 0.84, 0.74] }], bush: [{}, { sy: 1.35, sxz: 0.9, tint: [0.85, 0.95, 0.75] }] };

// what grows in the fenced middle of the big road, 2 m of it (row r): by what the photos show there (T.strip, tools/province/facts.py). d across, along, how big; guard: an iron cage round its stem
const LEAFY = [{ sy: 1.0, sxz: 1.35, tint: [0.80, 0.96, 0.76] }, { sy: 1.08, sxz: 1.15, tint: [0.70, 0.88, 0.66] }, { sy: 0.92, sxz: 1.5, tint: [0.88, 1.0, 0.76] }], LOW = [{ sy: 0.94, sxz: 1.0, tint: [0.80, 0.96, 0.76] }, { sy: 1.05, sxz: 0.85, tint: [0.70, 0.88, 0.66] }, { sy: 0.8, sxz: 1.15, tint: [0.92, 1.02, 0.78] }];
const SHRUB = [{ tint: [1.0, 1.02, 0.62] }, { sy: 1.5, sxz: 0.85, tint: [0.86, 1.0, 0.7] }, { sy: 1.15, sxz: 1.05, tint: [0.80, 1.0, 0.66] }];
const ROUND = [{ sxz: 1.25, tint: [0.9, 1.0, 0.66] }, { sy: 0.92, sxz: 1.4, tint: [0.80, 0.98, 0.66] }, { sy: 1.12, sxz: 1.2, tint: [0.74, 0.95, 0.62] }];
export function bedPlants(T, ri, r) {
  const bed = T.g[r] - T.w[r] / 2, out = []; if (!T.dual || bed < 0.5) return out; const way = T.strip ? T.strip[r] : 0, H = (k, n) => hash(r * 7 + ri * 9176 + k * 331, n), far = bed - 0.75;
  const shrubs = (n, tall, flowers, forms = SHRUB) => { for (let k = 0; k < n; k++) { const h = H(k, 3), h2 = hash(r * 13 + ri * 71 + k * 577, 8), f = Math.floor(h2 * 3), scale = (0.62 + 0.5 * h2) * tall; out.push({ kind: 'bush', d: ((k + 0.5) / n - 0.5) * 2 * Math.max(0, far) + (h - 0.5) * 0.5 * Math.min(1, bed), along: (h2 - 0.5) * 1.6, scale, form: forms[f], bloom: f && flowers && noise(r / 15 + 40, ri * 5 + 7) > flowers && h < 0.7 ? (noise(r / 60, ri + 90) > 0.56 ? 'bloom_pink' : 'bloom_yellow') : null }); } };
  const tree = (every, often, scale, forms, kind = 'sal', guard = false, wide = 0.4) => { if (r % every || H(0, 9) > often) return; out.push({ kind, d: (H(0, 11) - 0.5) * Math.min(2 * wide, bed), along: (H(0, 13) - 0.5) * 1.2, scale: scale * (0.85 + 0.3 * H(0, 12)), form: forms[Math.floor(H(0, 14) * forms.length)], guard }); };
  if (way === 1) { shrubs(H(0, 37) < 0.55 ? Math.max(1, Math.round(bed * 0.7)) : 0, 0.72, 0.55); tree(4, 0.88, 0.115, LEAFY, 'sal', true, 0.15); }       // the town: shrubs lower than the fence, thin young trees every 8 or 9 m
  else if (way === 2) { if (H(0, 37) < 0.05) shrubs(1, 0.8, 0.5); tree(24, 0.85, 0.24, LOW, 'broad'); }                                               // cut grass, a tree every 50 m
  else if (way === 3) { tree(2, 0.90, 0.102, LEAFY); if (noise(r / 45, 21) > 0.62) shrubs(H(0, 38) < 0.5 ? 1 : 0, 1.0, 0.5); }                                                                                                // one row of slender trees, four metres high, their stems bare, short grass under them
  else if (way === 4) { tree(3, 0.72, 0.185, LOW, 'broad', false, 0.8); if (H(0, 37) < 0.16) shrubs(1, 1.0, 0.45); }                                  // the same, younger and leafy to the ground
  else if (way === 5) { shrubs(Math.min(3, 1 + Math.floor(bed * 0.7)), 1.1, 0.6); tree(12, 0.7, 0.2, LOW, 'broad'); }
  else if (way === 7) { tree(9, 0.75, 0.085, LEAFY, 'sal', true, 0.15); if (H(0, 37) < 0.08) shrubs(1, 0.7, 0.55); }                                  // grass, thin young trees far apart
  else if (way === 8) { if (r % 2 === 0 || H(0, 37) < 0.35) shrubs(1, 1.9, 0, ROUND); tree(24, 0.9, 0.235, LOW, 'broad'); if (H(0, 38) < 0.2) shrubs(1, 1.2, 0.6); }                  // round shrubs side by side, as high as a car's roof and a bit, a real tree now and then
  else if (way === 0) { const lush = noise(r / 24, ri * 9 + 3); if (lush > 0.42) shrubs(1 + Math.floor(bed * 0.5), 1.0, 0.64); else if (H(0, 37) < 0.2) shrubs(1, 1.0, 0.64); if (lush > 0.26) tree(5, 0.8, 0.2, LOW, 'broad'); }
  return out;
}
// the town's trees along the footpath on the side where they were seen: flat crowns like umbrellas on bare stems, in square iron guards, one every 8 m -> metres to the right of the road's middle, or null
export function footTree(T, ri, r) { if (!T.side || !(T.side[r] & 2) || r % 4 || hash(r + ri * 9176, 21) > 0.86) return null; const h = hash(r + ri * 9176, 22); return { kind: 'sal', d: T.g[r] + T.w[r] / 2 + 3.2, along: (h - 0.5) * 1.6, scale: (0.095 + 0.03 * hash(r, 23)) * (ri === 0 && T.strip && (T.strip[r] === 8 || T.strip[r] === 1) ? 1.62 : 1), form: { sy: 0.90 + 0.2 * h, sxz: 2.2 + 0.6 * hash(r, 24), tint: [0.60 + 0.15 * h, 0.80, 0.58] } }; }
// old trees by the road that the photos show one by one: x, y, how big (the yard in the east of the city)
export const OLD = [[1109.2, -6654.1, 1.02], [1120.3, -6648.8, 0.86], [1129.1, -6656.6, 0.72], [1139.3, -6651.3, 0.8], [1150.1, -6658.6, 0.98], [1159.2, -6653.9, 0.7], [1172.1, -6658.7, 0.66], [1185.2, -6653.5, 0.74], [3321, -7101, 0.62], [3328, -7093, 0.7], [3345, -7088, 0.6]];
export const GARDENS = [[-1040.4, 5321, 20.6]];      // x, y, how wide to its kerb
export function gardenPlants(R) { const o = []; for (const [r, step, k0] of [[R - 2.1, 0.85, 0], [R * 0.66, 1.0, 1], [R * 0.36, 1.0, 2]]) { const n = Math.floor(2 * Math.PI * r / step); for (let k = 0; k < n; k++) { const a = k / n * 6.28319, gap = k0 && Math.abs(((a * 4 / 6.28319) % 1) - 0.5) > 0.40; if (gap) continue; const h = hash(k + k0 * 900, 5); o.push({ kind: 'bush', x: Math.cos(a) * r, y: Math.sin(a) * r, scale: k0 ? 0.75 + 0.25 * h : 0.62 + 0.10 * h, form: k0 ? { tint: [0.9, 1.0, 0.68], sy: 1.1 } : { tint: [0.74, 0.95, 0.60], sy: 0.95 }, bloom: k0 && h < 0.7 ? (k0 === 1 ? 'bloom_pink' : 'bloom_yellow') : null }); } }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28319 + 0.4; o.push({ kind: 'broad', x: Math.cos(a) * R * 0.51, y: Math.sin(a) * R * 0.51, scale: 0.34 + 0.1 * hash(k, 77), form: { sy: 1.0, sxz: 0.95, tint: [0.88, 1.02, 0.72] } }); } return o; }
export function createPlants(L, homes, COUNT = { broad: 2, bush: 2, sal: 1 }) {
  const P = L.P, C = P.cover, q = L.newAt(), pv = L.newPave(), ln = L.newLines(), rows = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  P.roads.forEach((R, ri) => { for (let r = R.from; r <= R.to; r++) { const k = key(Math.floor(R.x[r] / CELL), Math.floor(R.y[r] / CELL)); let a = rows.get(k); if (!a) rows.set(k, (a = [])); a.push(ri, r); } });
  const cover = (x, y) => { const i = Math.floor((x - C.x0) / C.step), j = Math.floor((y - C.y0) / C.step); return i < 0 || j < 0 || i >= C.w || j >= C.h ? -1 : C.v[j * C.w + i]; };
  function cellTrees(ci, cj) {
    const out = [], x0 = ci * CELL, y0 = cj * CELL, mx = x0 + CELL / 2, my = y0 + CELL / 2, R = rng((ci * 73856093) ^ (cj * 19349663)); if (cover(mx, my) < 0) return out; const near = homes.around(mx, my, CELL / 2 + 6);
    const wall = (x, y) => { let d = 99; for (const h of near) { const dx = x - h.x, dy = y - h.y; if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue; const c = Math.cos(h.a), s = Math.sin(h.a), a = Math.abs(dx * c + dy * s) - h.d / 2, b = Math.abs(-dx * s + dy * c) - h.w / 2; d = Math.min(d, Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b))); } return d; };
    const free = (x, y, m, o) => { const p = L.pave(x, y, pv); if (p.off < o) return false; const s = L.lines(x, y, ln); return s.street > m && s.stream > 0.8 && L.shore(x, y) > 1; };
    const add = (kind, x, y, scale, f = null) => { const on = L.at(x, y, q).what; if (on === 1 || on === 4) return; const forms = FORM[kind] || [{}], k = f || forms[Math.floor(R() * forms.length)], t = k.tint || [1, 1, 1], b = 0.88 + 0.24 * R(); out.push({ x, y, z: L.height(x, y), yaw: R() * 6.283, scale, kind, v: Math.floor(R() * (COUNT[kind] || 1)), ...k, tint: [t[0] * b * SEASON.leaf[0], t[1] * b * SEASON.leaf[1], t[2] * b * SEASON.leaf[2]] }); };
    const town = homes.around(mx, my, 90).length > 9, deep = !town && [[70, 0], [-70, 0], [0, 70], [0, -70], [50, 50], [-50, -50]].filter(([a, b]) => cover(mx + a, my + b) === COVER.wood).length > 2, S = 5.0, n = Math.floor(CELL / S);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const x = x0 + (a + 0.1 + 0.8 * R()) * CELL / n, y = y0 + (b + 0.1 + 0.8 * R()) * CELL / n, roll = R(), pick = R(), sc = R(), c = cover(x + 6 * (noise(x / 9, y / 9) - 0.5), y + 6 * (noise(x / 9 + 30, y / 9) - 0.5)); if (c === COVER.water) continue;
      const lot = noise(x / 70 + 11, y / 70 + 5); let p = 0; if (c === COVER.wood) p = deep ? 0.62 + 0.25 * lot : 0.34; else if (c === COVER.scrub) p = 0.16; else if (c === COVER.built || c === COVER.yard) p = 0.055 + 0.20 * sm(0.45, 0.8, lot); else if (c === COVER.grass) p = 0.03 + 0.10 * sm(0.55, 0.85, lot); else if (c === COVER.crop) p = 0.0035 + 0.02 * sm(0.72, 0.85, lot); else p = 0.006;
      const off = c === COVER.wood || town ? L.pave(x, y, pv).off : 99, by = off < 26; if (by) p *= 0.45;      // (beside a big road the trees stand apart, low and open)
      if (roll >= p) continue; const big = by && c === COVER.wood ? (pick < 0.62 ? 'broad' : 'bush') : c === COVER.wood ? (deep && pick < 0.40 ? 'sal' : pick < 0.86 ? 'broad' : 'bush') : c === COVER.scrub ? (pick < 0.7 ? 'bush' : 'broad') : c === COVER.built || c === COVER.yard ? (pick < 0.74 ? 'broad' : 'bush') : pick < 0.6 ? 'broad' : 'bush';
      if (big === 'bush') { if (free(x, y, 0.7, 6.5) && wall(x, y) > 0.8) add('bush', x, y, 0.8 + 1.1 * sc); continue; }
      const crown = c === COVER.wood ? 1.8 : 2.4; if (!free(x, y, crown, 7) || wall(x, y) < crown) continue; const size = big === 'sal' ? 0.72 + 0.55 * sc : by || town ? 0.30 + 0.38 * sc * sc : c === COVER.wood ? 0.7 + 0.5 * sc : 0.36 + 0.52 * sc * sc; add(big, x, y, size);
    }
    // the thicket at a forest's edge
    if (cover(mx, my) === COVER.wood) for (let k = 0; k < 26; k++) { const x = x0 + R() * CELL, y = y0 + R() * CELL; if (noise(x / 14, y / 14 + 70) > 0.42 && cover(x, y) === COVER.wood && free(x, y, 0.8, 4)) add('bush', x, y, 0.7 + 1.0 * R()); }
    // ---- what the town planted
    const L_ = rows.get(key(ci, cj)); if (L_) for (let k = 0; k < L_.length; k += 2) { const ri = L_[k], r = L_[k + 1], T = P.roads[ri], h = hash(r * 7 + ri * 9176, 3), h2 = hash(r * 13 + ri * 71, 8), g = T.g[r], hw = T.w[r] / 2, put = (kind, d, scale, f) => { const x = T.x[r] + T.ty[r] * d + T.tx[r] * (h - 0.5), y = T.y[r] - T.tx[r] * d + T.ty[r] * (h - 0.5), a = L.at(x, y, q); if (a.what === 1 || a.what === 4) return; if (wall(x, y) < 0.8) return; add(kind, x, y, scale, f); };
      for (const b of bedPlants(T, ri, r)) { const x = T.x[r] + T.ty[r] * b.d + T.tx[r] * b.along, y = T.y[r] - T.tx[r] * b.d + T.ty[r] * b.along, a = L.at(x, y, q); if (a.what === 1 || a.what === 4 || wall(x, y) < 0.8) continue; add(b.kind, x, y, b.scale, b.form); }
      const f = footTree(T, ri, r); if (f) { const x = T.x[r] + T.ty[r] * f.d + T.tx[r] * f.along, y = T.y[r] - T.tx[r] * f.d + T.ty[r] * f.along, a = L.at(x, y, q); if (a.what !== 1 && a.what !== 4 && wall(x, y) > 0.9) add(f.kind, x, y, f.scale, f.form); }
      const b = Math.max(T.builtL[r], T.builtR[r]); if (r % 5 === 3) for (const side of [-1, 1]) { if (side > 0 && T.side && T.side[r] & 32) continue; const w = noise(r / 40 + side * 50, ri * 5); if (w > (T.strip && T.strip[r] ? 0.6 : 0.33)) { const lo = b > 60 ? 0.15 : 0.3; put('broad', side * (g + hw + (b > 60 ? 3.1 : 5.2)), lo + 0.22 * h2, { sy: 1.0, sxz: 0.9, tint: [0.84, 1.0, 0.68] }); } } }
    for (const [x, y, k] of OLD) if (x >= x0 && y >= y0 && x < x0 + CELL && y < y0 + CELL && wall(x, y) > 0.8) add('broad', x, y, k, { sy: 1.15, sxz: 0.95, tint: [0.80, 0.94, 0.72] });
    // the trees that the photos show by the road, and its thick rows (tools/province/street)
    for (const [t, x, y, k] of homes.trees || []) if (t !== 'P' && x >= x0 && y >= y0 && x < x0 + CELL && y < y0 + CELL && wall(x, y) > 0.8 && L.pave(x, y, pv).off > 1.2 && L.lines(x, y, ln).street > 0.6) add(t === 'C' ? 'pine' : t === 'S' ? 'sal' : 'broad', x, y, t === 'S' ? k * 0.72 : k, t === 'C' ? { sy: k > 0.6 ? 1.1 : 1.25, sxz: k > 0.6 ? 0.95 : 0.62, tint: [0.62, 0.80, 0.62] } : null);
    // the round garden in the middle of the crossing at Attariya: a clipped hedge along its fence, beds in flower, a few shade trees
    for (const [gx, gy, gr] of GARDENS) { if (gx + gr < x0 || gx - gr > x0 + CELL || gy + gr < y0 || gy - gr > y0 + CELL) continue; for (const b of gardenPlants(gr)) { const x = gx + b.x, y = gy + b.y; if (x < x0 || y < y0 || x >= x0 + CELL || y >= y0 + CELL) continue; const a = L.at(x, y, q); if (a.what === 1 || a.what === 4) continue; add(b.kind, x, y, b.scale, b.form); } }
    return out;
  }
  return { cellTrees };
}
