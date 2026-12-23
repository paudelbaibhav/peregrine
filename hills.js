// The hills' own shape (Dec 22 2026: "the bare hills"): what tools/edges/carve_hills.mjs worked out on top of the land's
// 4 m grid, one value a metre: gullies and spurs cut by running water, ledges where harder beds of rock come out of the
// slope, loose stones under them. Only where no car can come: it is exactly zero on every road, verge, field, yard and in
// the river, so the ground the tyres touch is the one it always was.
// Plain maths, no three.js: the game, the tests and the tools all read the same hills.
//   terrain/hills.png   one pixel a metre over the near grid, rows from the north:  r, g = 32768 + centimetres (high, low byte)
//                       b = bare rock (0..248; its low 3 bits: how fine the cell is drawn)   a = 255 - (gully * 15 << 4 | loose stones * 15)  (so an untouched pixel is plain)
import { readPNG } from './pngread.js';
export const HILLS_FILE = 'hills.png';

// N: the near grid (meta.near). Returns { nx, ny, m: metres of relief, rock, gully, scree (0..1 as bytes), touched (a cell of 4 m) }
export function unpackHills(img, N) {
  const K = N.step, nx = (N.nx - 1) * K + 1, ny = (N.ny - 1) * K + 1; if (img.w !== nx || img.h !== ny) return null;
  const n = nx * ny, m = new Float32Array(n), rock = new Uint8Array(n), gully = new Uint8Array(n), scree = new Uint8Array(n), px = img.px;
  for (let k = 0, o = 0; k < n; k++, o += 4) { m[k] = (px[o] * 256 + px[o + 1] - 32768) / 100; rock[k] = px[o + 2] & 0xf8; const a = 255 - px[o + 3]; gully[k] = (a >> 4) * 17; scree[k] = (a & 15) * 17; }
  // how fine each 4 m cell is drawn: 0 as it was (two triangles), else a point every 4, 2 or 1 m (in the low bits of its corner's b)
  const cx = N.nx - 1, cy = N.ny - 1, fine = new Uint8Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) fine[j * cx + i] = px[4 * (j * K * nx + i * K) + 2] & 7;
  return { nx, ny, step: 1, minX: N.minX, minY: N.minY, m, rock, gully, scree, fine, cx, cy, K };
}
export async function loadHills(url, N, inflate) {
  const r = await fetch(url); if (!r.ok) return null;
  return unpackHills(await readPNG(new Uint8Array(await r.arrayBuffer()), inflate), N);
}

// the relief at a spot, and its slope, on the same triangles as it is drawn with (metres; r.h, r.gx, r.gy are added to)
export function addRelief(H, x, y, r) {
  const fx = x - H.minX, fy = y - H.minY; if (fx < 0 || fy < 0 || fx >= H.nx - 1 || fy >= H.ny - 1) return r;
  if (!H.fine[Math.floor(fy / H.K) * H.cx + Math.floor(fx / H.K)]) return r;
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * H.nx + i, m = H.m, a = m[k], b = m[k + 1], c = m[k + H.nx], d = m[k + H.nx + 1];
  if (u + v <= 1) { r.h += a + u * (b - a) + v * (c - a); r.gx += b - a; r.gy += c - a; } else { r.h += d + (1 - u) * (c - d) + (1 - v) * (b - d); r.gx += d - c; r.gy += d - b; }
  return r;
}
// what lies at a spot: { hill, rock, gully, scree } 0..1 (hill: 0 where the land was left as it was)
export function coverAt(H, x, y) {
  const i = Math.round(x - H.minX), j = Math.round(y - H.minY); if (i < 0 || j < 0 || i >= H.nx || j >= H.ny) return null;
  const k = j * H.nx + i, ci = Math.min(H.cx - 1, Math.floor(i / H.K)), cj = Math.min(H.cy - 1, Math.floor(j / H.K)); if (!H.fine[cj * H.cx + ci]) return null;
  return { hill: 1, rock: H.rock[k] / 255, gully: H.gully[k] / 255, scree: H.scree[k] / 255 };
}

// ... and what that means for what grows and lies there, as the ground is painted (terrain.js has the same rules): up = how level
// it is (1 flat, 0 a wall), north = how much it faces away from the sun (there it stays damp and green). Shares of grass, bare earth and rock, and the bare rock alone
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function hillGround(c, up, north = 0) {
  const crag = Math.max(sm(0.3, 0.62, c.rock), sm(0.6, 0.5, up)), stones = Math.min(1, c.scree * 1.3 + 0.8 * sm(0.08, 0.3, c.rock)) * (1 - crag), torn = 0.85 * sm(0.75, 0.6, up + 0.11 * north) * (1 - crag) * (1 - 0.7 * c.gully);
  return { grass: (1 - crag) * (1 - 0.9 * stones) * (1 - 0.85 * torn), soil: torn, rock: Math.max(crag, 0.7 * stones), crag };
}

// The land near the track as one mesh: the 4 m grid where nothing was carved, 2 m or 1 m where it was, and no crack between
// them (a coarse cell beside a finer one is drawn as a fan through every point on its rim). Returns { pos, idx, hill }:
// hill = 4 bytes a point: rock, gully, scree, 255 where the ground was carved.
// coarse: metres between the points at the least (scenery.js: Low 2, Lite 4), 0 as carved. Where the car can come nothing was carved, so nothing changes there
export function hillMesh(N, near, H, coarse = 0) {
  const { nx, ny, K, cx, cy, fine } = H, id = new Int32Array(nx * ny).fill(-1), pos = [], hill = [], idx = [];
  const base = (i, j) => { const a = Math.min(N.nx - 2, Math.floor(i / K)), b = Math.min(N.ny - 2, Math.floor(j / K)), u = i / K - a, v = j / K - b, k = b * N.nx + a, p = near[k], q = near[k + 1], r = near[k + N.nx], s = near[k + N.nx + 1];
    return u + v <= 1 ? p + u * (q - p) + v * (r - p) : s + (1 - u) * (r - s) + (1 - v) * (q - s); };
  const P = (i, j) => { const k = j * nx + i; if (id[k] >= 0) return id[k]; pos.push(N.minX + i, base(i, j) + H.m[k], -(N.minY + j));
    let on = 0; for (const a of [Math.floor((i - 1) / K), Math.floor(i / K)]) for (const b of [Math.floor((j - 1) / K), Math.floor(j / K)]) on += a >= 0 && b >= 0 && a < cx && b < cy && fine[b * cx + a] ? 1 : 0;
    hill.push(H.rock[k], H.gully[k], H.scree[k], on === 4 || (on && H.m[k]) ? 255 : 0); return (id[k] = pos.length / 3 - 1); };
  const F = (a, b) => (a < 0 || b < 0 || a >= cx || b >= cy ? 0 : fine[b * cx + a] && Math.min(K, Math.max(coarse, fine[b * cx + a]))) || K;            // metres between the points of a cell
  for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) {
    const s = F(a, b), i0 = a * K, j0 = b * K;
    for (let q = 0; q < K; q += s) for (let p = 0; p < K; p += s) {
      const i = i0 + p, j = j0 + q;
      const S = q === 0 ? Math.min(s, F(a, b - 1)) : s, T = q + s === K ? Math.min(s, F(a, b + 1)) : s, W = p === 0 ? Math.min(s, F(a - 1, b)) : s, E = p + s === K ? Math.min(s, F(a + 1, b)) : s;
      if (S === s && T === s && W === s && E === s) { const A = P(i, j), B = P(i + s, j), C = P(i, j + s), D = P(i + s, j + s); idx.push(A, B, C, B, D, C); continue; }
      const rim = []; for (let t = 0; t < s; t += S) rim.push(P(i + t, j)); for (let t = 0; t < s; t += E) rim.push(P(i + s, j + t)); for (let t = s; t > 0; t -= T) rim.push(P(i + t, j + s)); for (let t = s; t > 0; t -= W) rim.push(P(i, j + t));
      const m = P(i + s / 2, j + s / 2); for (let t = 0; t < rim.length; t++) idx.push(m, rim[t], rim[(t + 1) % rim.length]);
    }
  }
  return { pos, idx, hill };
}
