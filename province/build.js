// What the workers make out of the numbers: pieces of land, the paint of the ground, the streets' stonework. Plain arrays in, plain arrays out; no graphics.
// Every piece has its own corner (ox, oy) and counts metres from there, so nothing trembles however far from the middle of the province it lies.
import { GARDENS } from './plants.js';
import { EDGE, COVER, KERB } from './land.js';

export const TILE = { grid: 32, small: 128, big: 4096 }, STREET = 256;
const hash = (x, y) => { let h = Math.imul(Math.round(x), 374761393) + Math.imul(Math.round(y), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export { hash, noise, sm };

// ---------------------------------------------------------------- a piece of land: size m, 32 x 32 squares, a skirt round it that hides the seam to a coarser neighbour
export function landTile(L, { x, y, size }, BASE) {
  const n = TILE.grid, s = size / n, w = n + 3, h = new Float64Array(w * w), low = new Uint8Array(w * w), q = L.newAt(), drop = Math.min(1.6, 0.16 + 0.035 * s);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const a = L.at(x + (i - 1) * s, y + (j - 1) * s, q); h[j * w + i] = a.h; low[j * w + i] = a.what === 1 || a.what === 2 || a.what === 3 || (a.e < 20 && a.e > 0 && a.kind !== undefined && a.what === 4 && a.e < 1.5) ? 1 : 0; }
  const m = n + 1, rim = 4 * n, N = m * m + rim, pos = new Float32Array(N * 3), nrm = new Int8Array(N * 4), idx = new Uint16Array(n * n * 6 + rim * 6); let lo = 1e9, hi = -1e9, k = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++, k++) { const c = (j + 1) * w + i + 1, z = h[c] - BASE - (low[c] ? drop : 0), gx = (h[c + 1] - h[c - 1]) / (2 * s), gy = (h[c + w] - h[c - w]) / (2 * s), l = 127 / Math.hypot(gx, gy, 1); pos[3 * k] = i * s; pos[3 * k + 1] = z; pos[3 * k + 2] = -j * s; nrm[4 * k] = -gx * l; nrm[4 * k + 1] = l; nrm[4 * k + 2] = gy * l; lo = Math.min(lo, z); hi = Math.max(hi, z); }
  let t = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; if ((i + j) & 1) { idx[t++] = a; idx[t++] = b; idx[t++] = d; idx[t++] = a; idx[t++] = d; idx[t++] = c; } else { idx[t++] = a; idx[t++] = b; idx[t++] = c; idx[t++] = b; idx[t++] = d; idx[t++] = c; } }
  const ring = []; for (let i = 0; i < n; i++) ring.push(i); for (let j = 0; j < n; j++) ring.push(j * m + n); for (let i = n; i > 0; i--) ring.push(n * m + i); for (let j = n; j > 0; j--) ring.push(j * m); const deep = 0.6 + 0.09 * s;
  ring.forEach((a, r) => { const v = m * m + r; pos[3 * v] = pos[3 * a]; pos[3 * v + 1] = pos[3 * a + 1] - deep; pos[3 * v + 2] = pos[3 * a + 2]; nrm.set(nrm.subarray(4 * a, 4 * a + 4), 4 * v); const b = ring[(r + 1) % rim], u = m * m + (r + 1) % rim; idx[t++] = a; idx[t++] = v; idx[t++] = b; idx[t++] = b; idx[t++] = v; idx[t++] = u; });
  return { ox: x, oy: y, pos, nrm, idx, lo: lo - deep, hi, size };
}

// ---------------------------------------------------------------- the ground's paint: n x n points, `step` m apart, from (x, y). Two pictures of four numbers:
//   A  how far from a street's edge (+-8 m) | what the street is made of (0 earth, 1/3 gravel, 2/3 concrete, 1 blacktop) | how far from a house (0 to 6 m) | how far from the big road's kerb (0 to 12 m)
//   B  trodden and built on | wood | crops | sand and wet banks          (the rest: grass)
let ATQ = null, ZEB = null;
// where the photos show stripes to walk over: on one side of the road each, beside those that were measured on it (facts.stripes)
const ZEBRAS = [[108.1, -6648.6]];
const zebras = (P) => ZEB ||= ZEBRAS.map(([x, y]) => { let b = [1e9]; P.roads.forEach((R) => { for (let r = R.from; r <= R.to; r++) for (const side of [-1, 1]) { const d = side * R.g[r], e = Math.hypot(R.x[r] + R.ty[r] * d - x, R.y[r] - R.tx[r] * d - y); if (e < b[0]) b = [e, R, r, side]; } }); return b.slice(1); }).concat(P.facts.stripes.flatMap(([ri, r]) => [[P.roads[ri], r, -1], [P.roads[ri], r, 1]]));
const HARD = [0, 255, 85, 0, 170];
export function paint(L, homes, { x, y, n, step, high = null }) {
  const A = new Uint8Array(n * n * 4), B = new Uint8Array(n * n * 4), ln = L.newLines(), kb = L.newKerb(), pv = L.newPave(), size = n * step, house = new Float32Array(n * n).fill(6), C = L.P.cover, near = step < 6;
  if (near) for (const h of homes.around(x + size / 2, y + size / 2, size / 2 + 8)) {      // (a house reaches 6 m round itself)
    const c = Math.cos(h.a), s = Math.sin(h.a), hd = h.d / 2, hw = h.w / 2, R = Math.hypot(hd, hw) + 6, i0 = Math.max(0, Math.ceil((h.x - R - x) / step)), i1 = Math.min(n - 1, Math.floor((h.x + R - x) / step)), j0 = Math.max(0, Math.ceil((h.y - R - y) / step)), j1 = Math.min(n - 1, Math.floor((h.y + R - y) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x + i * step - h.x, dy = y + j * step - h.y, a = Math.abs(dx * c + dy * s) - hd, b = Math.abs(-dx * s + dy * c) - hw, d = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)); if (d < house[j * n + i]) house[j * n + i] = Math.max(0, d); } }
  const cov = (px, py) => { const i = Math.max(0, Math.min(C.w - 1, Math.floor((px - C.x0) / C.step))), j = Math.max(0, Math.min(C.h - 1, Math.floor((py - C.y0) / C.step))); return C.v[j * C.w + i]; }, w = [0, 0, 0, 0], add = (c, k) => { if (c === COVER.built || c === COVER.yard) w[0] += k; else if (c === COVER.wood) w[1] += k; else if (c === COVER.scrub) { w[1] += k * 0.45; } else if (c === COVER.crop) w[2] += k; else if (c === COVER.sand || c === COVER.water || c === COVER.wet) w[3] += k; };
  let k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const px = x + i * step, py = y + j * step, q = L.lines(px, py, ln), p = L.pave(px, py, pv); let e = 12, bed = false; if (p.off < 13) { if (near) { const g = L.kerb(px, py, kb); bed = g.run >= 0 && g.island && g.e > 0.15; e = g.run >= 0 ? (g.island ? (g.e > 0.3 ? 11.3 : 0) : Math.max(0, g.kind === EDGE.open ? g.e : g.e - g.w)) : p.off < 0 ? 0 : p.off; } else e = Math.max(0, p.off); }
    // how far the trodden dust reaches from the kerb: dirt up to the stalls, gravel, or grass right up to the blacktop (T.side: the photos); beside the wide road out of town mostly grass
    if (near && e > 0 && !bed && p.road >= 0 && p.off > -1) { const T = L.P.roads[p.road], r = Math.max(0, Math.min(T.n - 1, Math.round(p.s))), f = p.d > 0 ? T.side[r] : T.other[r]; if (f & 4) e *= 0.45; else if (f & 8) e = Math.min(11, e + 6.5); else if (f & 16) e *= 0.8; else if (p.road === 0 && Math.max(T.builtL[r], T.builtR[r]) < 150) e = Math.min(11, e + 3.2); }
    if (near && e > 0) for (const [gx, gy] of GARDENS) if (Math.abs(px - gx) < 62 && Math.abs(py - gy) < 62 && L.at(px, py, ATQ ||= L.newAt()).what === 1) e = 0;      // (the round road lies between no two rows of its own)
    A[4 * k] = Math.max(0, Math.min(255, (q.street + 8) * 15.94)); A[4 * k + 1] = q.line >= 0 ? HARD[L.P.lines[q.line].kind] : 0; A[4 * k + 2] = house[k] * 42.5; A[4 * k + 3] = Math.min(255, e * 21.25);
    // the cover comes in squares of 8 m: read four times round a spot that wanders, so no square shows
    const ox = 9 * (noise(px / 17, py / 17) - 0.5) + 4 * (noise(px / 5 + 9, py / 5) - 0.5), oy = 9 * (noise(px / 17 + 40, py / 17 + 7) - 0.5) + 4 * (noise(px / 5, py / 5 + 30) - 0.5); w[0] = w[1] = w[2] = w[3] = 0; for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) add(cov(px + ox + a, py + oy + b), 0.25);
    const wet = Math.min(q.stream, L.shore(px, py)), hs = house[k]; if (hs < 5) w[0] = Math.max(w[0], 1 - hs / 5); if (wet < 4) { const b = 1 - sm(-1, 4, wet); w[3] = Math.max(w[3], b); w[0] *= 1 - b; w[2] *= 1 - b; w[1] *= 1 - b; }
    if (p.off < 17 && !bed && p.road >= 0) { const T = L.P.roads[p.road], r = Math.max(0, Math.min(T.n - 1, Math.round(p.s))), f = p.d > 0 ? T.side[r] : T.other[r]; if (f & 32) { const k = f & 28 ? sm(13, 17, p.off) : sm(5, 8, p.off); w[2] *= k; w[0] = Math.max(w[0], f & 20 ? 0.45 * (1 - k) : 0); } }      // (no crop grows up to the road: gravel and short grass, as the photos show)
    if (bed) { w[0] = 0.10 + 0.55 * sm(0.62, 0.86, noise(px / 7 + 60, py / 7)); w[1] = w[2] = 0; }      // (the strip between the two sides is watered: grass, bare only here and there)
    for (let c = 0; c < 4; c++) B[4 * k + c] = Math.min(255, w[c] * 255);
  }
  let H = null; if (high !== null) { H = new Float32Array(n * n); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) H[k++] = L.height(x + i * step, y + j * step) - high; }
  return { A, B, H, n };
}

// the water of a square of 256 m: a flat sheet a little under the banks; the land itself cuts its edge
export function waterBlock(L, { i, j }, BASE) {
  const S = STREET, s = 8, n = S / s, ox = i * S, oy = j * S, lv = new Float32Array((n + 1) * (n + 1)).fill(NaN), id = new Int32Array((n + 1) * (n + 1)).fill(-1), pos = [], idx = []; let any = false;
  for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const v = L.waterAt(ox + a * s, oy + b * s, 8.5); if (v !== null) { lv[b * (n + 1) + a] = v; any = true; } } if (!any) return { ox, oy, water: null };
  const at = (a, b, h) => { const k = b * (n + 1) + a; if (id[k] < 0) { id[k] = pos.length / 3; pos.push(a * s, (lv[k] === lv[k] ? lv[k] : h) - BASE, -b * s); } return id[k]; };
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const c = [lv[b * (n + 1) + a], lv[b * (n + 1) + a + 1], lv[(b + 1) * (n + 1) + a + 1], lv[(b + 1) * (n + 1) + a]].filter((v) => v === v); if (!c.length) continue; const h = c[0], p = at(a, b, h), q = at(a + 1, b, h), r = at(a + 1, b + 1, h), t = at(a, b + 1, h); idx.push(p, q, r, p, r, t); }
  const N = pos.length / 3, nrm = new Int8Array(4 * N); for (let k = 0; k < N; k++) nrm[4 * k + 1] = 127; return { ox, oy, water: { pos: new Float32Array(pos), nrm, idx: new Uint16Array(idx) } };
}

// ---------------------------------------------------------------- the streets' stonework in a square of 256 m
// a corner: position, normal, and four numbers (aPv): what it is, metres across, metres along, how wide
export const STONE = { lane: 0, plate: 1, kerb: 2, path: 3, white: 4, yellow: 5, rim: 6, cycle: 7, wall: 8, stripe: 9 };
class Mesh { constructor(ox, oy, BASE) { this.p = []; this.n = []; this.v = []; this.i = []; this.c = 0; this.ox = ox; this.oy = oy; this.B = BASE; }
  put(x, y, z, nx, ny, nz, a, b, c, d) { this.p.push(x - this.ox, z - this.B, -(y - this.oy)); this.n.push(nx * 127, nz * 127, -ny * 127, 0); this.v.push(a, b, c, d); return this.c++; }
  tri(a, b, c) { const p = this.p, n = this.n, x = p[3 * b] - p[3 * a], y = p[3 * b + 1] - p[3 * a + 1], z = p[3 * b + 2] - p[3 * a + 2], u = p[3 * c] - p[3 * a], v = p[3 * c + 1] - p[3 * a + 1], w = p[3 * c + 2] - p[3 * a + 2], k = 4 * a; if ((y * w - z * v) * (n[k] + n[4 * b] + n[4 * c]) + (z * u - x * w) * (n[k + 1] + n[4 * b + 1] + n[4 * c + 1]) + (x * v - y * u) * (n[k + 2] + n[4 * b + 2] + n[4 * c + 2]) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }      // (whichever way round it was handed in, it faces where its corners do)
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  out() { return this.c ? { pos: new Float32Array(this.p), nrm: new Int8Array(this.n.map(Math.round)), pv: new Float32Array(this.v), idx: this.c > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) } : null; } }

export function streetBlock(L, { i, j }, BASE, level = {}) {
  const P = L.P, S = STREET, ox = i * S, oy = j * S, inside = (x, y) => x >= ox && x < ox + S && y >= oy && y < oy + S, stone = new Mesh(ox, oy, BASE), soil = new Mesh(ox, oy, BASE), marks = new Mesh(ox, oy, BASE), things = [], q = L.newAt(), pv = L.newPave(), H = (x, y) => L.pave(x, y, pv).h;
  const up = (x, y, f) => { const e = 0.4, a = (f(x + e, y) - f(x - e, y)) / (2 * e), b = (f(x, y + e) - f(x, y - e)) / (2 * e), l = 1 / Math.hypot(a, b, 1); return [-a * l, -b * l, l]; };
  // ---- the lanes, in rows 4 m apart, each a few strips wide so that it can lean
  for (const R of P.roads) { let last = -1; for (let r = R.from; r < R.to; r += 2) { const e = Math.min(R.to, r + 2); if (!inside((R.x[r] + R.x[e]) / 2, (R.y[r] + R.y[e]) / 2)) continue; const whole = !R.dual || Math.max(R.g[r] - R.w[r] / 2, R.g[e] - R.w[e] / 2) < 0.02;
    for (const side of whole ? [0] : [-1, 1]) { const cols = whole ? 4 : 3, row = (m) => { const A = [], g = R.g[m], hw = R.w[m] / 2, a = whole ? -(g + hw) : side * g - hw, b = whole ? g + hw : side * g + hw; for (let c = 0; c <= cols; c++) { const d = a + (b - a) * c / cols, x = R.x[m] + R.ty[m] * d, y = R.y[m] - R.tx[m] * d, n = up(x, y, H); A.push(stone.put(x, y, H(x, y), ...n, STONE.lane, whole ? d + g + hw : side < 0 ? d - a : b - d, m * R.ds, b - a)); } return A; }, A = row(r), B = row(e); for (let c = 0; c < cols; c++) stone.quad(A[c], A[c + 1], B[c + 1], B[c]); } last = r; } }
  // ---- crossings and mouths; the beds of the middle strips
  const tris = (T, M, kind, f) => { const seen = new Map(), at = (k) => { let v = seen.get(k); if (v === undefined) { const x = T.p[2 * k], y = T.p[2 * k + 1], n = up(x, y, f); seen.set(k, (v = M.put(x, y, f(x, y), ...n, kind, x, y, 0))); } return v; }; for (let t = 0; t < T.idx.length; t += 3) { const [a, b, c] = [T.idx[t], T.idx[t + 1], T.idx[t + 2]]; if (inside((T.p[2 * a] + T.p[2 * b] + T.p[2 * c]) / 3, (T.p[2 * a + 1] + T.p[2 * b + 1] + T.p[2 * c + 1]) / 3)) M.tri(at(a), at(b), at(c)); } }, full = (x, y) => L.at(x, y, q).h;
  tris(P.plates, stone, STONE.plate, H); tris(P.beds, soil, 0, full);
  // ---- the kerbs: a face to the paving, its top, the footpath behind, the edge of that, and a strip of ground that runs out under the land beside it
  const K = P.kerbs; for (const [ri, r] of K.runs.entries()) { let s = 0, prev = null, len = 0; for (let k = 0; k < r.n + (r.ring ? 1 : 0); k++) { const v = r.at + k % r.n, x = K.p[2 * v], y = K.p[2 * v + 1]; if (prev) len = Math.hypot(x - prev.x, y - prev.y); s += len; const now = { x, y, s, nx: K.out[2 * v] / 127, ny: K.out[2 * v + 1] / 127, w: K.w[v] / 50, kind: K.kind[v] };
    if (prev && inside((x + prev.x) / 2, (y + prev.y) / 2)) { const town = r.island || (now.kind !== EDGE.open && prev.kind !== EDGE.open);
      const row = (p) => { const z0 = H(p.x, p.y), t = [p.x + p.nx * 0.045, p.y + p.ny * 0.045], u = [p.x + p.nx * 0.17, p.y + p.ny * 0.17], l = Math.hypot(p.nx, p.ny) || 1, nx = p.nx / l, ny = p.ny / l, A = []; const at = (d) => { const x = p.x + nx * d, y = p.y + ny * d; return [x, y, full(x, y)]; };
        if (town) { const top = at(0.10); A.push(stone.put(p.x, p.y, z0 - 0.05, -nx, -ny, 0.1, STONE.kerb, 0, p.s, KERB)); A.push(stone.put(t[0], t[1], top[2] - 0.012, -nx, -ny, 0.1, STONE.kerb, KERB, p.s, KERB)); A.push(stone.put(t[0], t[1], top[2], 0, 0, 1, STONE.kerb, KERB, p.s, KERB)); A.push(stone.put(u[0], u[1], at(0.165)[2], 0, 0, 1, STONE.kerb, KERB + 0.12, p.s, KERB));
          if (!r.island) { const o = at(Math.max(0.3, p.w - 0.12)), e = at(p.w), c = p.kind === EDGE.wide ? STONE.path : STONE.path; A.push(stone.put(u[0], u[1], at(0.17)[2], 0, 0, 1, c, 0.17, p.s, p.w)); A.push(stone.put(o[0], o[1], o[2], 0, 0, 1, c, p.w - 0.12, p.s, p.w)); A.push(stone.put(o[0], o[1], o[2], 0, 0, 1, STONE.rim, 0, p.s, p.w)); A.push(stone.put(e[0], e[1], e[2], 0, 0, 1, STONE.rim, 0.12, p.s, p.w)); A.push(stone.put(e[0], e[1], e[2], nx, ny, 0, STONE.rim, 0.12, p.s, p.w)); A.push(stone.put(e[0], e[1], e[2] - 0.5, nx, ny, 0, STONE.rim, 0.6, p.s, p.w)); } }
        const from = town ? p.w - 0.02 : -0.05, G = []; if (!r.island) for (const d of [from, p.w * 0.5 + 0.8, p.w + 1.6, p.w + 3.4, p.w + 5.4]) { const a = at(Math.max(from, d)), n = up(a[0], a[1], full); G.push(soil.put(a[0], a[1], a[2] - (d > p.w + 5 ? 0.12 : town && d === from ? 0.03 : 0), ...n, 0, 0, 0, 0)); } return [A, G]; };
      const [A, GA] = row(prev), [B, GB] = row(now); for (let c = 0; c + 1 < A.length; c += 2) stone.quad(A[c], B[c], B[c + 1], A[c + 1]); for (let c = 0; c + 1 < GA.length; c++) soil.quad(GA[c], GB[c], GB[c + 1], GA[c + 1]); }
    prev = now; } }
  // ---- what is painted on it
  const mark = (R, side, m0, m1, d0, d1, kind, more = 0) => { const at = (m, d) => { const f = Math.min(R.n - 1.001, Math.max(0, m)), a = Math.floor(f), t = f - a, X = R.x[a] + (R.x[a + 1] - R.x[a]) * t + R.ty[a] * d, Y = R.y[a] + (R.y[a + 1] - R.y[a]) * t - R.tx[a] * d; return [X, Y, H(X, Y) + 0.004]; }; const c = at((m0 + m1) / 2, (d0 + d1) / 2); if (!inside(c[0], c[1])) return; const k = L.kerb(c[0], c[1]); if (k.run >= 0 && k.e > -0.12) return; const v = [[m0, d0], [m0, d1], [m1, d1 + more], [m1, d0 + more]].map(([m, d]) => { const p = at(m, d); return marks.put(p[0], p[1], p[2], 0, 0, 1, kind, d - d0, m * R.ds, Math.abs(d1 - d0)); }); marks.quad(...v); };
  // the road's width changes along it (the kerbs follow the houses): the lines go with it in a soft sweep, not in steps
  const sweep = (R, m) => { let g = 0, w = 0, n = 0; for (let k = Math.max(R.from, m - 6); k <= Math.min(R.to, m + 6); k++) { g += R.g[k]; w += R.w[k] / 2; n++; } return [g / n, w / n]; }, more = (hw) => Math.max(0, Math.min(1, (2 * hw - 10.5) / 2.5)), lanesOf = (hw) => (2 * hw > 9.4 ? 1.35 + 0.15 * more(hw) : 2 * hw > 7 ? Math.max(1.2, Math.min(1.75, 2 * hw - 6.3)) : 0);
  // the green fields of the lane for bicycles, 9 m long: where they were seen; elsewhere before the ways through the strip
  const GREEN = new Map(P.roads.map((R, ri) => { const o = new Uint8Array(R.n); for (const [q, r] of P.facts.green) if (q === ri) for (let k = -2; k <= 2; k++) o[r + k] = 1; return [R, o]; }));
  const cutNear = (R, m, side) => { const s = m * R.ds; if (m < R.from + 3 || m > R.to - 3) return true; for (let k = 0; k < R.open.length; k++) if (Math.abs(R.open[k] - s) < R.half[k] + 3.5) return true; for (const q of R.mouths) if ((side === 0 || q[2] === side) && Math.abs(q[1] - s) < q[3] + 4.5) return true; return false; };
  for (const R of P.roads) { const D = R.dual, step = D ? 4.5 : 4.5, lineAt = (d) => d; for (let m = R.from; m < R.to; m += 1) { if (!inside(R.x[m], R.y[m]) && !inside(R.x[Math.min(R.n - 1, m + 2)], R.y[Math.min(R.n - 1, m + 2)])) continue; const whole = !D || R.g[m] - R.w[m] / 2 < 0.03, [g, hw] = whole ? [R.g[m], R.w[m] / 2] : sweep(R, m), [g1, hw1] = whole ? [R.g[m + 1], R.w[m + 1] / 2] : sweep(R, m + 1), s = m * R.ds;
    // as in the photos: where the sides are parted, a yellow line along the middle strip, white strokes 2 m long between the lanes, a thin white line before the cycle lane at the kerb, which is painted green
    // before a crossing; where the road is one, white lines along its edges
    const wider = more(hw), cyc = whole ? 0 : lanesOf(hw), cyc1 = cyc ? lanesOf(hw1) || cyc : 0; for (const side of [-1, 1]) { const cut = cutNear(R, m, side), cut0 = cutNear(R, m, 0);
      if (whole) { if (!cut) { const o = side * (g + hw - 0.32); mark(R, side, m, m + 1, o - 0.05, o + 0.05, D ? STONE.yellow : STONE.white, side * (g1 + hw1 - g - hw)); } continue; }
      if (!cut0 && g - hw > 0.45) { const n = side * (g - hw + 0.34); mark(R, side, m, m + 1, n - 0.065, n + 0.065, STONE.yellow, side * (g1 - hw1 - g + hw)); }
      if (!cut0 && cyc) { const c = side * (g + hw - cyc), dc = side * (g1 + hw1 - cyc1) - c; const wide = 2 * hw > 9.4, bare = wide && R.edge[m]; if (!bare) mark(R, side, m, m + 1, c - 0.05, c + 0.05, STONE.white, dc);
        // the wide road: a second yellow line on the kerb's side of the lanes, a metre of nothing, then the bicycles' lane between two thin white ones; near Attariya two yellow ones and a bare edge
        if (wide) { const y = side * (g + hw - (bare ? 2.6 : 2.45) - 0.7 * wider), dy = side * (g1 + hw1 - g - hw); mark(R, side, m, m + 1, y - 0.065, y + 0.065, STONE.yellow, dy); if (bare) mark(R, side, m, m + 1, y - side * 1.0 - 0.05, y - side * 1.0 + 0.05, STONE.yellow, dy); else { const k = side * (g + hw - 0.24); mark(R, side, m, m + 1, k - 0.045, k + 0.045, STONE.white, dy); } }
        let near = 1e9; for (const o of R.open) near = Math.min(near, Math.abs(o - s)); if (GREEN.get(R)[m] || (!R.strip[m] && near < 34)) mark(R, side, m, m + 1, side * (g + hw - cyc + 0.12), side * (g + hw - 0.16), STONE.cycle, dc); }
      const run = 2 * hw - (cyc && 2 * hw > 9.4 ? 2.5 + 0.7 * wider : cyc) - 0.45, lanes = Math.max(1, Math.round(run / 3.1)); if (Math.floor(s / R.ds) % 3 === 0 && !cut0) for (let k = 1; k < lanes; k++) { const d = side * (g - hw + 0.45 + run * k / lanes); mark(R, side, m, m + 1, d - 0.055, d + 0.055, STONE.white); } }
    if (whole && !cutNear(R, m, 0) && Math.floor(m) % 5 === 0) mark(R, 0, m, m + 1.5, -0.06, 0.06, STONE.white); }
    // where people cross: at the ways through the middle strip, and at a few places of their own
    for (const [Z, t, side] of zebras(P)) if (Z === R && inside(R.x[t], R.y[t])) { const g = R.g[t], hw = R.w[t] / 2; for (let d = g - hw + 0.5; d < g + hw - 0.7; d += 1.0) mark(R, side, t, t + 1.5, side * d, side * (d + 0.5), STONE.white); }
    // over the long open places a broken white line shows where the middle is
    R.open.forEach((o, k) => { if (R.half[k] > 20) for (let m = Math.round((o - R.half[k] + 4) / R.ds); m * R.ds < o + R.half[k] - 5; m += 3) mark(R, 1, m, m + 1, -0.055, 0.055, STONE.white); });
    for (const o of R.open) { const m = Math.round((o + 11.5) / R.ds), seen_ = R.strip[Math.min(R.n - 1, m)]; if (seen_) continue; const t = Math.min(R.n - 2, Math.max(1, m)); if (!inside(R.x[t], R.y[t])) continue; for (const side of [-1, 1]) { const g = R.g[t], hw = R.w[t] / 2; for (let d = g - hw + 0.5; d < g + hw - 0.7; d += 1.0) mark(R, side, m, m + 1.5, side * d, side * (d + 0.5), STONE.white); } } }
  return { ox, oy, stone: stone.out(), soil: soil.out(), marks: marks.out(), things };
}
