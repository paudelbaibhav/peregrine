// The ghost's memory (Dec 23): where the car was, 20 times a second, all through the best lap, small enough for the browser's own store.
// Plain logic, no three.js (tested in Node); ghostcar.js draws it. The physics never reads any of it.
//
// What is written down: place, heading, roll (a car on its side) and the steering. Not the height: the road under a place is always the same, so
// the ghost stands on the same ground as the car (track.js). Between two notes it goes straight: at 1 g that is 3 mm beside the real path.
// Kept as whole numbers, each as its change of change from the note before: nearly all of them fit one letter and a half of text, so a lap
// of three and a half minutes is about 30 KB.
export const TAPE = { every: 12, dt: 1 / 20, unit: [0.002, 0.002, 1e-4, 1e-3, 4e-3], most: 12000, jump: 5 };
// every: physics steps between two notes (240 a second); unit: what 1 stands for (m, m, rad, rad, rad); most: notes, 10 minutes; jump: m between two notes that no car drives (R put it back)
const K = TAPE.unit.length;

// one that is written while driving: all its room is taken once, so a lap costs no memory
export function createTape() { return { data: new Float64Array(TAPE.most * K), n: 0, step: 0, full: false }; }
export function clearTape(t) { t.n = 0; t.step = 0; t.full = false; }
// after each physics step of a running clock, and once at GO (the first note)
export function record(t, car) {
  if (t.step++ % TAPE.every) return; if (t.n >= TAPE.most) { t.full = true; return; }
  const o = t.n++ * K, d = t.data; d[o] = car.x; d[o + 1] = car.y; d[o + 2] = car.yaw; d[o + 3] = car.tip ? car.tip.phi : 0; d[o + 4] = car.steer;
}

// ---------- as text: { v, time, n, d } with d in letters (base64)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function packTape(t, time) {
  if (t.full || t.n < 2) return null;
  // the change of change of every number, 5 bits a letter, the sixth says that more follow
  const out = [], was = new Float64Array(K), step = new Float64Array(K);
  for (let i = 0; i < t.n; i++) for (let k = 0; k < K; k++) {
    const q = Math.round(t.data[i * K + k] / TAPE.unit[k]), s = q - was[k], c = i ? s - step[k] : q; was[k] = q; step[k] = i ? s : 0;
    let z = c < 0 ? -2 * c - 1 : 2 * c; while (z > 31) { out.push(B64[32 + z % 32]); z = Math.floor(z / 32); } out.push(B64[z]);
  }
  return JSON.stringify({ v: 1, time, n: t.n, d: out.join('') });
}
const CODE = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) CODE[B64.charCodeAt(i)] = i;
export function unpackTape(text) {
  try {
    const o = JSON.parse(text); if (!o || o.v !== 1 || !(o.time > 0) || !(o.n > 1) || o.n > TAPE.most || typeof o.d !== 'string') return null;
    const data = new Float32Array(o.n * K), was = new Float64Array(K), step = new Float64Array(K); let at = 0;
    for (let i = 0; i < o.n; i++) for (let k = 0; k < K; k++) {
      let z = 0, m = 1, c; do { c = CODE[o.d.charCodeAt(at++)] ?? -1; if (c < 0) return null; z += (c & 31) * m; m *= 32; } while (c > 31);
      const v = z % 2 ? -(z + 1) / 2 : z / 2; if (i) { step[k] += v; was[k] += step[k]; } else was[k] = v; data[i * K + k] = was[k] * TAPE.unit[k];
    }
    return at === o.d.length && data.every(Number.isFinite) ? { time: o.time, n: o.n, data } : null;
  } catch { return null; }
}

// where the ghost is t seconds after GO, written into out: { x, y, yaw, roll, steer, speed (m/s) }; false before the start and once it is home
export function ghostAt(g, t, out) {
  if (!g || !(t >= 0) || t > g.time) return false;
  const f = t / TAPE.dt, i = Math.min(g.n - 2, Math.floor(f)), D = g.data, a = i * K, b = a + K; let u = Math.min(2, f - i);      // (past the last note, up to a twentieth of a second from the finish: straight on)
  const dx = D[b] - D[a], dy = D[b + 1] - D[a + 1], far = Math.hypot(dx, dy), jump = far > TAPE.jump; if (jump) u = 1;
  const turn = (p, q) => p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) * u;
  out.x = D[a] + dx * u; out.y = D[a + 1] + dy * u; out.yaw = turn(D[a + 2], D[b + 2]); out.roll = turn(D[a + 3], D[b + 3]); out.steer = D[a + 4] + (D[b + 4] - D[a + 4]) * u;
  out.speed = jump ? 0 : far / TAPE.dt; if (out.speed && dx * Math.cos(out.yaw) + dy * Math.sin(out.yaw) < 0) out.speed = -out.speed;
  return true;
}
// Is a recording worth keeping? The ghost is the best lap. A best lap from before the ghost has no recording: until it is beaten, the fastest
// lap driven since stands in for it.
export const better = (g, time) => !g || time < g.time;
