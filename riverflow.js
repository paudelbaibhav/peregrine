// The river's current from the plunge pool to the pond, worked out once by a water simulation and baked (water/river.bin,
// made by tools/water/river_grid.mjs and bake_river.py). Plain maths, no three.js: the grid's place, reading the file,
// and looking a spot up. watermat.js and riverfoam.js draw it.
// The grid is a rectangle lying along the river: X runs downstream from the falls, Y to the river's left.
export const RIVER_GRID = { nx: 640, ny: 224, step: 0.25, u0: -48, u1: 108, right: 34, channels: 10 };
import { WORLD } from './world.js';
export const RIVER_FILE = WORLD.files.river;

// where the grid lies: o = its corner (east, north), ex / ey = its two directions
export function riverGrid(way) {
  const R = RIVER_GRID, a = way.frame.at(R.u0), b = way.frame.at(R.u1), L = Math.hypot(b.x - a.x, b.y - a.y);
  const ex = [(b.x - a.x) / L, (b.y - a.y) / L], ey = [-ex[1], ex[0]], o = [a.x - ey[0] * R.right, a.y - ey[1] * R.right];
  return { o, ex, ey, size: [R.nx * R.step, R.ny * R.step],
    toWorld: (X, Y) => [o[0] + ex[0] * X + ey[0] * Y, o[1] + ex[1] * X + ey[1] * Y],
    toGrid: (x, y) => [(x - o[0]) * ex[0] + (y - o[1]) * ex[1], (x - o[0]) * ey[0] + (y - o[1]) * ey[1]] };
}
// a number that changes when the river it was baked for changes: the water's levels, the bed, the stones
export function riverMark(way, height, stones) {
  const G = riverGrid(way); let h = 0; const add = (v) => { h = (Math.imul(h, 31) + Math.round(v * 20)) >>> 0; };
  for (let X = 5; X < G.size[0]; X += 10) for (let Y = 5; Y < G.size[1]; Y += 6) { const [x, y] = G.toWorld(X, Y); add(height(x, y)); }
  for (let u = -40; u < 100; u += 7) add(way.surface(u));
  for (const p of stones) { const [X, Y] = G.toGrid(p.x, p.y); if (X > 0 && Y > 0 && X < G.size[0] && Y < G.size[1]) { add(X); add(Y); add(p.sx); } }
  return h;
}

// ---- the file: a head of five numbers ('RIV1', nx, ny, channels, the river's mark), then half floats, a channel at a time
// (what each holds: tools/water/bake_river.py). Returns { nx, ny, mark, half: [Uint16Array per channel] }, or null
export function readRiver(buf) {
  const h = new Uint32Array(buf, 0, 5), [magic, nx, ny, ch, mark] = h, N = nx * ny;
  if (magic !== 0x52495631 || nx !== RIVER_GRID.nx || ny !== RIVER_GRID.ny || ch !== RIVER_GRID.channels || buf.byteLength !== 20 + N * ch * 2) return null;
  return { nx, ny, mark, half: Array.from({ length: ch }, (_, c) => new Uint16Array(buf, 20 + c * N * 2, N)) };
}
export function fromHalf(h) { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15); }
// channel c at a spot (metres in the grid), smoothly between the cells
export function riverAt(data, c, X, Y) {
  const { nx, ny } = data, s = RIVER_GRID.step, fx = Math.max(0, Math.min(nx - 1.001, X / s - 0.5)), fy = Math.max(0, Math.min(ny - 1.001, Y / s - 0.5)), i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, k = j * nx + i, q = data.half[c];
  return (fromHalf(q[k]) * (1 - a) + fromHalf(q[k + 1]) * a) * (1 - b) + (fromHalf(q[k + nx]) * (1 - a) + fromHalf(q[k + nx + 1]) * a) * b;
}
// how much of the baked river counts at a spot: 1 inside, fading to 0 at the rectangle's sides and into the still pond
export function riverShare(X, Y) {
  const R = RIVER_GRID, W = R.nx * R.step, H = R.ny * R.step, sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  return sm((X - 0.3) / 2) * sm((W - 4 - X) / 26) * sm((Y - 0.3) / 3) * sm((H - 0.3 - Y) / 3);
}
