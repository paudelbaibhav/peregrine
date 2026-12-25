// Where the tea grows (worlds/<name>/tea.bin, written by tools/world/tea.py): read here for the picture (tea.js), the car (track.js, main.js), the big map's picture and the tests. Plain numbers, no three.js.
// drag: a car that drives into the hedges is held by them (a share of its speed each second)
export const TEA = { drag: 1.3, tall: 0.86, half: 0.66, cloth: 0.60, bucket: 32, cell: 32 };      // a hedge's height and half its width (m), how high the cloth lies, a bucket's side (m), the cloth's pieces (points of 4 m)

// ---------------------------------------------------------------- the file
export function readTea(raw, inflated) {      // raw: the whole file; inflated: what follows its head, unpacked
  const n0 = raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24, H = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n0))), b = inflated; let at = 0;
  const bytes = (n) => { const q = b.subarray(at, at + n); at += n; return q; }, sums = (n) => { const lo = bytes(n), hi = bytes(n), o = new Uint16Array(n); for (let i = 0, v = 0; i < n; i++) { v = (v + (lo[i] | hi[i] << 8)) & 65535; o[i] = v; } return o; };
  const m = bytes(H.nx * H.ny), u = sums(H.nx * H.ny), cb = bytes(H.nsx * H.nsy * 2), count = new Uint16Array(H.nsx * H.nsy).map((_, i) => cb[2 * i] | cb[2 * i + 1] << 8), px = sums(H.n), py = sums(H.n), an = bytes(H.n), len = bytes(H.n);
  return { ...H, m, u, count, px, py, an, len };
}
export const headOf = (raw) => 4 + (raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24);
// how many metres inside the tea a point lies (below 0: outside)
export function teaAt(T, x, y) {
  const fx = (x - T.x) / T.step, fy = (y - T.y) / T.step, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= T.nx - 1 || j >= T.ny - 1) return -9;
  const a = fx - i, b = fy - j, k = j * T.nx + i, m = T.m; return ((m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + T.nx] * (1 - a) + m[k + T.nx + 1] * a) * b - 64) / 8;
}
