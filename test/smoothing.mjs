// The smoothing's place in the picture (post.js TAA), worked out on the processor with the game's own numbers: with the camera
// still, each pixel must read its own history (it read half a pixel off until Dec 22: a soft picture that shook a little), and a
// still picture of thin lines and fine texture must come out close to the true one and hold still, at full size and at 75%.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../post.js', import.meta.url), 'utf8');
let bad = 0; const check = (n, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${more ? ': ' + more : ''}`); if (!ok) bad++; };
const num = (re) => +re.exec(src)[1], K = num(/exp\( -([\d.]+) \* dot\( o - off/), A = num(/\* \( ([\d.]+) \+ [\d.]+ \* wm \)/), B = num(/\* \( [\d.]+ \+ ([\d.]+) \* wm \)/), FB = num(/taa: \{ on: true, feedback: ([\d.]+)/);
check('the scene is read at the pixel less its shift, and the history from the point found there', /q = vUv \/ cTexel - jit/.test(src) && /at0 = q \* cTexel/.test(src) && /invViewProj \* vec4\( at0 \* 2\.0 - 1\.0/.test(src) && /tu\.jit\.value\.set\(\.\.\.JIT\[jitIdx\]\)/.test(src));
const N = 72, S = (x, y) => { x /= N; y /= N; let v = 0.35 + 0.25 * Math.sin(240 * x * y); if (Math.abs(y - 0.3 - 0.13 * x) < 0.005) v = 1; if (y > 0.6 + 0.21 * x) v = 0.08; if (Math.hypot(x - 0.7, y - 0.35) < 0.12) v = ((Math.floor(x * N / 1.7) + Math.floor(y * N / 1.7)) & 1) ? 0.9 : 0.1; return v; };
const truth = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) s += S(x + (a + 0.5) / 6, y + (b + 0.5) / 6); truth.push(s / 36); }
const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, M4 = [[-0.125, -0.375], [0.375, -0.125], [-0.375, 0.125], [0.125, 0.375]];
function run(res) {
  const n = Math.round(N * res), len = res < 0.999 ? 16 : 8; let H = null, err = 0, ne = 0, move = 0, prev = null;
  for (let f = 0; f < 70; f++) {
    const j = [hal(f % len + 1, 2) - 0.5, hal(f % len + 1, 3) - 0.5], C = new Float64Array(n * n), O = new Float64Array(N * N);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const m of M4) s += S((x + 0.5 + j[0] + m[0]) / res, (y + 0.5 + j[1] + m[1]) / res); C[y * n + x] = s / 4; }
    const at = (x, y) => C[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const qx = (x + 0.5) * res - j[0], qy = (y + 0.5) * res - j[1], cx = Math.floor(qx), cy = Math.floor(qy); let c0 = 0, ws = 0, wm = 0, m1 = 0, m2 = 0, lo = 9, hi = -9;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = at(cx + a, cy + b), dx = cx + 0.5 + a - qx, dy = cy + 0.5 + b - qy, w = Math.exp(-K * (dx * dx + dy * dy)); c0 += v * w; ws += w; wm = Math.max(wm, w); m1 += v / 9; m2 += v * v / 9; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      c0 /= ws; const i = y * N + x; if (!H) { O[i] = c0; continue; } const sd = Math.sqrt(Math.max(m2 - m1 * m1, 0)), h = Math.max(Math.max(lo, m1 - 1.25 * sd), Math.min(Math.min(hi, m1 + 1.25 * sd), H[i])), k = (1 - FB) * (A + B * wm); O[i] = c0 * k + h * (1 - k);
    }
    H = O; if (f > 40) { for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; if (x < 4 || y < 4 || x > N - 5 || y > N - 5) continue; err += (O[i] - truth[i]) ** 2; ne++; if (prev) move += Math.abs(O[i] - prev[i]); } prev = O; }
  }
  return { err: 255 * Math.sqrt(err / ne), move: 255 * move / ne };
}
const full = run(1), small = run(0.75);
check('at full size a still picture is close to the true one and holds still', full.err < 10 && full.move < 0.7, `off by ${full.err.toFixed(1)} of 255, moves ${full.move.toFixed(2)} a frame (before: 20 and 5)`);
check('drawn at 75% it still beats the old smoothing at full size', small.err < 16 && small.move < 0.7, `off by ${small.err.toFixed(1)}, moves ${small.move.toFixed(2)}`);
process.exit(bad ? 1 : 0);
