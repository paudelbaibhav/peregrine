// A dust sheet pulled off a car: real cloth, worked out once when the scene loads (positions 24 times a second), so that any second of it can be drawn on its own.
// Its own axes: x forward, y up, z to the right, the car's floor at 0. start: Float32Array of (NS+1)*(NW+1) points, rows along the car from the nose to the tail
export function pullSheet({ NS, NW, start, height, halfWidth, hands, feet, from, to, pull, fps = 24, speed = 3.9, reach = 5.6 }) {
  const N = (NS + 1) * (NW + 1), P = Float64Array.from(start), O = Float64Array.from(start), id = (i, j) => i * (NW + 1) + j, C = [], mid = NW / 2;
  const tie = (a, b, k) => { const L = Math.hypot(start[a * 3] - start[b * 3], start[a * 3 + 1] - start[b * 3 + 1], start[a * 3 + 2] - start[b * 3 + 2]); C.push(a, b, L, k); };
  for (let i = 0; i <= NS; i++) for (let j = 0; j <= NW; j++) { const a = id(i, j); if (i < NS) tie(a, id(i + 1, j), 1); if (j < NW) tie(a, id(i, j + 1), 1); if (i < NS && j < NW) { tie(a, id(i + 1, j + 1), .35); tie(id(i + 1, j), id(i, j + 1), .35); } if (i < NS - 2) tie(a, id(i + 3, j), .10); if (j < NW - 2) tie(a, id(i, j + 3), .10); }
  const row = new Float64Array(NS + 1); for (let i = NS - 1; i >= 0; i--) { const a = id(i, mid), b = id(i + 1, mid); row[i] = row[i + 1] + Math.hypot(start[a * 3] - start[b * 3], start[a * 3 + 1] - start[b * 3 + 1]); }     // metres to the rear edge
  const dt = 1 / 240, frames = [], cells = new Map(), THICK = .034; let t = from - 1.6, next = from;
  const got = (t) => { const k = Math.max(0, t - pull); return Math.min(reach, k < .35 ? speed * k * k / .7 : speed * (k - .175)); };
  while (t < to + 1 / fps) {
    const grip = Math.min(1, Math.max(0, (t - from + 1.5) / 1.1)), fed = got(t), done = fed >= reach, H = hands(t), wind = .25 * Math.sin(t * 2.1);
    for (let a = 0; a < N; a++) { const n = a * 3, low = P[n + 1] < .10, keep = low ? .90 : .9925; for (let c = 0; c < 3; c++) { const v = (P[n + c] - O[n + c]) * keep; O[n + c] = P[n + c]; P[n + c] += Math.max(-.035, Math.min(.035, v)) + (c === 1 ? -9.81 * dt * dt : c === 2 ? wind * dt * dt * (low ? 0 : 1) : 0); } }
    for (let it = 0; it < 14; it++) {
      for (let c = 0; c < C.length; c += 4) { const a = C[c] * 3, b = C[c + 1] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6, L = C[c + 2]; let k = C[c + 3]; if (k < .2 && d > L) k = 0; const f = (d - L) / d * .5 * k; P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += dz * f; P[b] -= dx * f; P[b + 1] -= dy * f; P[b + 2] -= dz * f; }
      // the hands: the sheet runs through them, hand over hand, gathered in a bunch
      if (!done) for (let i = 0; i <= NS; i++) { const q = row[i] - fed; if (Math.abs(q) > .13) continue; for (let j = mid - 9; j <= mid + 9; j++) { const n = id(i, j) * 3, w = grip * .5 * (1 - Math.abs(q) / .16), z = (j - mid) / 9; P[n] += (H[0] + q - P[n]) * w; P[n + 1] += (H[1] + .025 * Math.cos(j * 2.4) - P[n + 1]) * w; P[n + 2] += (H[2] + z * .13 - P[n + 2]) * w; } }
      if (it % 2) for (let a = 0; a < N; a++) { const n = a * 3; let x = P[n], y = P[n + 1], z = P[n + 2]; const h = height(x);
        if (h > 0 && y < h + .02) { const w = halfWidth(x, Math.max(0, y)) + .02, side = w - Math.abs(z), up = h + .02 - y; if (side > 0) { if (up < side) y += up; else z = Math.sign(z || 1) * w; const g = fed > 0 ? .05 : .7; x += (O[n] - x) * g; z += (O[n + 2] - z) * g * (fed > 0 ? 0 : 1); } }
        const fx = x - feet[0], fz = z - feet[1], r = Math.hypot(fx, fz); if (y < 1.45 && r < .235) { x = feet[0] + fx / (r || 1) * .235; z = feet[1] + fz / (r || 1) * .235; }
        if (y < .012) { y = .012; x += (O[n] - x) * .35; z += (O[n + 2] - z) * .35; }
        P[n] = x; P[n + 1] = y; P[n + 2] = z; } }
    // the sheet lies on itself, not in itself
    cells.clear(); const key = (x, y, z) => (Math.floor(x / .06) + 500) * 1e6 + (Math.floor(y / .06) + 500) * 1e3 + Math.floor(z / .06) + 500;
    for (let a = 0; a < N; a++) { const n = a * 3, k = key(P[n], P[n + 1], P[n + 2]), l = cells.get(k); if (l) l.push(a); else cells.set(k, [a]); }
    for (let a = 0; a < N; a++) { const n = a * 3, ia = Math.floor(a / (NW + 1)), ja = a % (NW + 1); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) { const l = cells.get(key(P[n] + u * .06, P[n + 1] + v * .06, P[n + 2] + w * .06)); if (l) for (const b of l) { if (b <= a || Math.abs(Math.floor(b / (NW + 1)) - ia) < 3 && Math.abs(b % (NW + 1) - ja) < 3) continue; const m = b * 3, dx = P[m] - P[n], dy = P[m + 1] - P[n + 1], dz = P[m + 2] - P[n + 2], d = Math.hypot(dx, dy, dz) || 1e-6; if (d >= THICK) continue; const f = (THICK - d) / d * .3; for (const [q, s] of [[n, -1], [m, 1]]) { P[q] += s * dx * f; P[q + 1] += s * dy * f; P[q + 2] += s * dz * f; O[q] += s * dx * f * .8; O[q + 1] += s * dy * f * .8; O[q + 2] += s * dz * f * .8; } } } }
    t += dt; if (t >= next) { frames.push(Float32Array.from(P)); next += 1 / fps; }
  }
  return (A, t) => { const f = Math.max(0, Math.min(frames.length - 1.001, (t - from) * fps)), i = Math.floor(f), k = f - i, p = frames[i], q = frames[Math.min(i + 1, frames.length - 1)]; for (let n = 0; n < p.length; n++) A[n] = p[n] + (q[n] - p[n]) * k; };
}
