// For engine/near.js: which pictures lie on each 2 x 2 m of a square, read off the shapes themselves. Follows the paint (terrain.js, roadmat.js, edgekitmat.js,
// rockwall.js, housemat.js, fillmesh.js): where a noise decides between two pictures, both are noted.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { NEAR, pack } from '../../engine/near.js';
import { ROAD_TEX, TEX_EXT } from '../../road.js';

function png(file) {      // 8 bits, 4 channels
  const f = fs.readFileSync(file), w = f.readUInt32BE(16), h = f.readUInt32BE(20); if (f[24] !== 8 || f[25] !== 6) throw new Error(file + ': 8 bits and 4 channels wanted');
  const z = []; for (let o = 8; o < f.length;) { const n = f.readUInt32BE(o); if (f.toString('latin1', o + 4, o + 8) === 'IDAT') z.push(f.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const r = zlib.inflateSync(Buffer.concat(z)), row = w * 4, out = new Uint8Array(h * row);
  for (let y = 0; y < h; y++) { const t = r[y * (row + 1)], s = y * (row + 1) + 1, d = y * row;
    for (let i = 0; i < row; i++) { const a = i > 3 ? out[d + i - 4] : 0, b = y ? out[d - row + i] : 0, c = y && i > 3 ? out[d - row + i - 4] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[d + i] = r[s + i] + (t === 1 ? a : t === 2 ? b : t === 3 ? (a + b) >> 1 : t === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0); } }
  return { w, h, d: out };
}
const GROUND = ['terrain/grass', 'fill/tex/dryrocks', 'terrain/rock', 'terrain/gravel', 'terrain/city', 'terrain/field', 'terrain/furrows', 'edges/tex/cliff', 'edges/tex/field'], SETS = [[0, 4, 5, 6], [1, 7, 8], [2, 9], [3, 10, 11, 12]];

export function nearMaker({ ROOT, S, meta, HOUSE, FILL, EDGE, pieces }) {
  const [A, B] = meta.splat.files.map((f) => png(path.join(ROOT, 'terrain', f))), G = meta.splat, names = [], idOf = new Map(), id = (p) => { let k = idOf.get(p); if (k === undefined) { idOf.set(p, (k = names.length)); names.push(p); } return k; };
  const jpg = (p) => id(p + '_albedo.webp'), ground = GROUND.map(jpg), road = ROAD_TEX.map((t) => id(`road/${t}_albedo.${TEX_EXT(t)}`)), house = HOUSE.map((n) => jpg('houses/tex/' + n)), fill = FILL.map((f) => jpg(f[0])), edge = EDGE.map((n) => jpg('edges/tex/' + n));
  const hs = (n) => house[HOUSE.indexOf(n)], cells = new Map(), n = S / NEAR.cell;
  const mark = (x, y, ids) => { const i = Math.floor(x / S), j = Math.floor(y / S), k = i + '_' + j; let c = cells.get(k); if (!c) cells.set(k, (c = new Array(n * n).fill(null))); const o = Math.floor((y - j * S) / NEAR.cell) * n + Math.floor((x - i * S) / NEAR.cell), s = (c[o] ??= new Set()); for (const q of ids) s.add(q); };
  const splat = (P, x, y, c) => { const i = Math.max(0, Math.min(P.w - 1, Math.floor((x - G.minX) / G.step + 0.5))), j = Math.max(0, Math.min(P.h - 1, Math.floor((y - G.minY) / G.step + 0.5))); return P.d[((P.h - 1 - j) * P.w + i) * 4 + c] / 255; };
  function groundAt(x, y, up, hill) {
    const L = [], hl = hill ? hill[3] : 0, city = splat(B, x, y, 0);
    for (let c = 0; c < 4; c++) if (splat(A, x, y, c) * (1 - hl) > 0.08) L.push(ground[c]); if (city > 0.08) L.push(ground[4]);
    if (hl > 0.08) { L.push(ground[0], ground[8]); if (hill[0] > 0.12 || up < 0.68) L.push(ground[7]); if (hill[2] > 0.1 || hill[0] > 0.1) L.push(ground[2]); if (up < 0.76) L.push(ground[1]); }
    if (up < 0.78) L.push(ground[7]); if (up < 0.88 && city < 0.5) L.push(ground[1]); if (splat(B, x, y, 3) < 0.9 && city < 0.9 && up > 0.6) L.push(ground[5], ground[6], ground[0]); return L;
  }
  const HOW = {
    terrain: (a, k, x, y) => groundAt(x, y, a.normal.d[3 * k + 1] / (a.normal.n ? 127 : 1), a.pgHill ? [0, 1, 2, 3].map((c) => a.pgHill.d[4 * k + c] / (a.pgHill.n ? 255 : 1)) : null),
    'road-layer5': (a, k) => SETS.flatMap((s, c) => (a.rdSurf.d[4 * k + c] / (a.rdSurf.n ? 255 : 1) > 0.03 ? s.map((q) => road[q]) : [])),
    'wall-layer5': (a, k) => { const q = Math.round(a.edKind.d[k]); return (q < 10 ? [] : q === 10 ? [0, 1, 3] : q === 11 || q === 13 ? [2, 3] : q === 12 ? [4, 6] : q === 15 ? [5] : [5, 3]).map((e) => edge[e]); },
    rockwall: () => [0, 1, 3, 6].map((e) => edge[e]),
    'houses-near': (a, k) => { const l = a.hsLook.d.subarray(4 * k, 4 * k + 4), s = a.hsLook.n ? 0 : 1; if (!s) throw new Error('hsLook is squeezed: say how to read it'); const q = Math.floor(l[0] + 0.5) % 16; if (l[2] < -0.5) return [hs('rooms'), hs('fronts')]; if (q >= house.length) return []; const L = [house[q]]; if (l[2] > 1.5 && l[2] < 2.5) L.push(hs('plaster_rough')); if (l[2] > 0.5 && l[2] < 1.5 && /plaster/.test(HOUSE[q])) L.push(hs('brick_old')); return L; },
    fill: (a, k) => [fill[Math.round(a.aLayer.d[k])]],
  };
  HOW['terrain-far'] = HOW.terrain;
  for (const p of pieces || []) mark(p.x, p.y, [edge[2], edge[3]]);
  return {
    // only(x, y): spots that count
    add(kind, a, index, only = null) {
      const how = HOW[kind]; if (!how) return; const P = a.position, at = (k, c) => P.d[3 * k + c], m = index ? index.length : P.d.length / 3; if (P.n) throw new Error('squeezed corners: say how to read them');
      for (let t = 0; t < m; t += 3) { const [i, j, k] = index ? [index[t], index[t + 1], index[t + 2]] : [t, t + 1, t + 2], x0 = at(i, 0), y0 = -at(i, 2), x1 = at(j, 0), y1 = -at(j, 2), x2 = at(k, 0), y2 = -at(k, 2);
        const far = Math.max(Math.hypot(x1 - x0, y1 - y0), Math.hypot(x2 - x0, y2 - y0), Math.hypot(x2 - x1, y2 - y1)), n = Math.min(only ? 200 : 60, Math.ceil(far / 1.4)), land = /^terrain/.test(kind); let ids = land ? null : new Set([...how(a, i), ...how(a, j), ...how(a, k)]); if (ids && !ids.size) continue;
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const p = n ? u / n : 0, q = n ? v / n : 0, x = x0 + (x1 - x0) * p + (x2 - x0) * q, y = y0 + (y1 - y0) * p + (y2 - y0) * q; if (only && !only(x, y)) continue; mark(x, y, land ? how(a, p + q < 0.5 ? i : p > q ? j : k, x, y) : ids); } }
    },
    of: (key) => { const c = cells.get(key); return c ? pack(names, S, c) : null; }, names,
  };
}
