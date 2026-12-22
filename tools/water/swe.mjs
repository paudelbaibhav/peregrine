// The shallow-water equations on a flat grid (depth and momentum; HLL fluxes, hydrostatic reconstruction by Audusse et
// al. 2004, second order in space, Manning friction): how a flood engineer works out where a river runs. For river_grid.mjs.
const G = 9.81;
export function makeSWE({ nx, ny, dx, S, D, solid, tx, ty, src, out, manning = 0.035, push = 2.2 }) {
  const N = nx * ny, b = new Float32Array(N), h = new Float32Array(N), hu = new Float32Array(N), hv = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N);
  const dh = new Float32Array(N), du = new Float32Array(N), dv = new Float32Array(N), near = new Uint8Array(N);
  for (let k = 0; k < N; k++) { b[k] = S[k] - D[k]; h[k] = solid[k] ? 0 : D[k]; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i < 1 || j < 1 || i > nx - 2 || j > ny - 2 || solid[k] || solid[k - 1] || solid[k + 1] || solid[k - nx] || solid[k + nx]) near[k] = 1; }
  const mm = (a, c) => (a * c <= 0 ? 0 : Math.abs(a) < Math.abs(c) ? a * 0.5 : c * 0.5);
  const slope = (q, k, st) => (near[k] ? 0 : mm(q[k] - q[k - st], q[k + st] - q[k]));
  const H = new Float32Array(N); let t = 0;
  // the flux through the face between cells a and c, st apart; un, ut: the speeds through and along the face
  function face(a, c, st, un, ut, dn, dtg) {
    if (solid[a] && solid[c]) return;
    const wall = solid[a] ? 1 : solid[c] ? 2 : 0;
    let hL, uL, vL, bL, hR, uR, vR, bR;
    if (wall !== 1) { const s = slope(h, a, st), sH = slope(H, a, st); hL = h[a] + s; bL = H[a] + sH - hL; uL = un[a] + slope(un, a, st); vL = ut[a] + slope(ut, a, st); }
    if (wall !== 2) { const s = slope(h, c, st), sH = slope(H, c, st); hR = h[c] - s; bR = H[c] - sH - hR; uR = un[c] - slope(un, c, st); vR = ut[c] - slope(ut, c, st); }
    if (wall === 1) { hL = hR; uL = -uR; vL = vR; bL = bR; } else if (wall === 2) { hR = hL; uR = -uL; vR = vL; bR = bL; }
    const bm = Math.max(bL, bR), hl = Math.max(0, hL + bL - bm), hr = Math.max(0, hR + bR - bm), cl = Math.sqrt(G * hl), cr = Math.sqrt(G * hr);
    const sl = Math.min(uL - cl, uR - cr, 0), sr = Math.max(uL + cl, uR + cr, 0), w = 1 / Math.max(sr - sl, 1e-6), ql = hl * uL, qr = hr * uR;
    const f0 = (sr * ql - sl * qr + sl * sr * (hr - hl)) * w, f1 = (sr * (ql * uL + 0.5 * G * hl * hl) - sl * (qr * uR + 0.5 * G * hr * hr) + sl * sr * (qr - ql)) * w, f2 = f0 * (f0 > 0 ? vL : vR);
    // (last term: the bed's own push inside the cell, its half of this face)
    if (wall !== 1) { dh[a] -= f0; dn[a] -= f1 + 0.5 * G * (hL * hL - hl * hl) + G * h[a] * (bL - b[a]); dtg[a] -= f2; }
    if (wall !== 2) { dh[c] += f0; dn[c] += f1 + 0.5 * G * (hR * hR - hr * hr) + G * h[c] * (bR - b[c]); dtg[c] += f2; }
  }
  // run T seconds; from `from` on, the mean and how much it swings are gathered
  function run(T, from = Infinity) {
    const end = t + T, start = t + from, m = { h: new Float64Array(N), u: new Float64Array(N), v: new Float64Array(N), q: new Float64Array(N), T: 0 }; let steps = 0;
    while (t < end) {
      let top = 1; for (let k = 0; k < N; k++) { if (solid[k] || h[k] < 0.01) { u[k] = v[k] = 0; } else { u[k] = hu[k] / h[k]; v[k] = hv[k] / h[k]; const s = Math.max(Math.abs(u[k]), Math.abs(v[k])) + Math.sqrt(G * h[k]); if (s > top) top = s; } H[k] = h[k] + b[k]; }
      const dt = Math.min(0.4 * dx / top, 0.1), r = dt / dx; dh.fill(0); du.fill(0); dv.fill(0);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; face(k, k + 1, 1, u, v, du, dv); }
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; face(k, k + nx, nx, v, u, dv, du); }
      for (let k = 0; k < N; k++) {
        if (solid[k]) { h[k] = hu[k] = hv[k] = 0; continue; }
        let a = h[k] + r * dh[k] + dt * src[k], x = hu[k] + r * du[k] + dt * src[k] * push * tx[k], y = hv[k] + r * dv[k] + dt * src[k] * push * ty[k];
        if (a < 0.01) { a = Math.max(a, 0); x = y = 0; } else { const s = Math.hypot(x, y) / a, f = 1 / (1 + dt * G * manning * manning * s / Math.pow(Math.max(a, 0.05), 4 / 3)), lim = s > 6 ? 6 / s : 1; x *= f * lim; y *= f * lim; }
        if (out[k]) a += (D[k] - a) * Math.min(1, dt * 2);
        h[k] = a; hu[k] = x; hv[k] = y;
      }
      t += dt; steps++;
      if (t > start) { m.T += dt; for (let k = 0; k < N; k++) { m.h[k] += h[k] * dt; m.u[k] += u[k] * dt; m.v[k] += v[k] * dt; m.q[k] += (u[k] * u[k] + v[k] * v[k]) * dt; } }
    }
    if (m.T) for (const a of ['h', 'u', 'v', 'q']) for (let k = 0; k < N; k++) m[a][k] /= m.T;
    return { ...m, steps };
  }
  return { run, h, hu, hv, u, v };
}
