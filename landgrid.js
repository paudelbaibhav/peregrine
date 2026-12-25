// The wide land (Dec 25 2026): a point every 4 m over 4.9 x 4.4 km, kept as the few points its shape asks for (tools/world/rtin.py: right-angled triangles, halved
// where the ground needs it). Here they are opened: the whole grid, for the wheels and for what stands on the land, and the same triangles for the picture.
// So the car drives on exactly what is drawn. Plain maths, no three.js.
export function unpackLand(raw, lo) {
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), nx = dv.getInt32(0, true), ny = dv.getInt32(4, true), top = dv.getInt32(8, true), n = dv.getInt32(12, true), G = new Float64Array(nx * ny), off = new Float32Array(nx * ny), bits = raw.subarray(16 + 2 * n);
  const on = (k) => (bits[k >> 3] >> (k & 7)) & 1; let q = 0; const next = () => { const v = raw[16 + q] | (raw[16 + n + q] << 8); q++; return v > 32767 ? v - 65536 : v; };
  for (let j = 0; j < ny; j += top) for (let i = 0; i < nx; i += top) G[j * nx + i] = lo + next() / 100;
  for (let s = top; s >= 2; s >>= 1) {
    const h = s >> 1; const set = (k, m) => { if (on(k)) { const r = next() / 100; G[k] = m + r; off[k] = r; } else G[k] = m; };
    for (let j = h, b = 0; j < ny; j += s, b++) for (let i = h, a = 0; i < nx; i += s, a++) { const k = j * nx + i, d = h * nx; set(k, (a + b) % 2 === 0 ? (G[k - d - h] + G[k + d + h]) / 2 : (G[k - d + h] + G[k + d - h]) / 2); }
    for (let j = 0; j < ny; j += s) for (let i = h; i < nx; i += s) { const k = j * nx + i; set(k, (G[k - h] + G[k + h]) / 2); }
    for (let j = h; j < ny; j += s) for (let i = 0; i < nx; i += s) { const k = j * nx + i, d = h * nx; set(k, (G[k - d] + G[k + d]) / 2); }
  }
  const H = new Float32Array(nx * ny); H.set(G); return { nx, ny, top, H, on, off };
}
// The triangles of one tile (ti, tj: `top` points a side). keep(x-point, y-point): false for a triangle that is left out (its middle, in points). use(k): which points count (a plainer land leaves some out)
export function tileTriangles(L, ti, tj, use, keep, out) {
  const { nx, top } = L, tri = (a, b, c) => {      // a, b: the ends of the long side, c: the right angle; counter-clockwise seen from above
    const ax = a % nx, ay = (a - ax) / nx, bx = b % nx, by = (b - bx) / nx, m = ((ay + by) >> 1) * nx + ((ax + bx) >> 1);
    if (Math.abs(ax - bx) + Math.abs(ay - by) > 1 && !((ax + bx) & 1) && !((ay + by) & 1) && use(m)) { tri(c, a, m); tri(b, c, m); return; }
    const cx = c % nx, cy = (c - cx) / nx; if (!keep || keep((ax + bx + cx) / 3, (ay + by + cy) / 3)) out.push(a, b, c);
  };
  const i = ti * top, j = tj * top, a = j * nx + i, b = a + top, c = a + top * nx, d = c + top;
  if ((ti + tj) % 2 === 0) { tri(d, a, b); tri(a, d, c); } else { tri(c, b, d); tri(b, c, a); }
}
// the height and the slope at (fx, fy) grid points: the cell is cut the way the triangles run (from corner to corner, turned from one cell to the next)
export function landAt(G, H, fx, fy) {
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * G.nx + i, a = H[k], b = H[k + 1], c = H[k + G.nx], d = H[k + G.nx + 1], s = G.step;
  if ((i + j) % 2 === 0) { if (u >= v) return { h: a + u * (b - a) + v * (d - b), gx: (b - a) / s, gy: (d - b) / s }; return { h: a + v * (c - a) + u * (d - c), gx: (d - c) / s, gy: (c - a) / s }; }
  if (u + v <= 1) return { h: a + u * (b - a) + v * (c - a), gx: (b - a) / s, gy: (c - a) / s }; return { h: d + (1 - u) * (c - d) + (1 - v) * (b - d), gx: (d - c) / s, gy: (d - b) / s };
}
// Which points a plainer land needs, from how far each one stands off the line between its neighbours (metres in `off`): only what is more than tol out, and what those need.
// hold(i, j): points that stay whatever they are (a tile's rim, so that a plain tile and a full one beside it meet)
export function plainer(L, off, tol, hold) {
  const { nx, ny, top } = L, use = new Uint8Array(nx * ny); for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) if (L.on(k) && (Math.abs(off[k]) > tol || hold(i, j))) use[k] = 1;
  for (let s = 2; s <= top; s <<= 1) { const h = s >> 1, d = h * nx;
    for (let j = 0; j < ny; j += s) for (let i = h; i < nx; i += s) if (use[j * nx + i]) { if (j) use[(j - h) * nx + i] = 1; if (j + h < ny) use[(j + h) * nx + i] = 1; }
    for (let j = h; j < ny; j += s) for (let i = 0; i < nx; i += s) if (use[j * nx + i]) { if (i) use[j * nx + i - h] = 1; if (i + h < nx) use[j * nx + i + h] = 1; }
    if (s < top) for (let j = h, b = 0; j < ny; j += s, b++) for (let i = h, a = 0; i < nx; i += s, a++) { const k = j * nx + i; if (use[k]) { if ((a + b) % 2 === 0) { use[k - d + h] = 1; use[k + d - h] = 1; } else { use[k - d - h] = 1; use[k + d + h] = 1; } } }
  }
  return use;
}
