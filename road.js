// The test road: one closed loop of smooth bends on the flat ground. Plain data, no graphics,
// so the physics tests and the browser use the same road.
//
// How it's drawn: walk round a circle and push the radius in and out with a few waves.
// Big slow waves make long sweeping bends, the faster ones make tighter corners.
// A shape made this way never crosses itself.

const WAVES = [ // [how many per lap, how far in/out (m), where it starts]
  [2, 150, 0.3], [3, 170, 0.4], [5, 90, 1.3], [7, 45, 2.1], [9, 20, 0.7],
];
// A few short bumps in or out make the tighter corners (where on the lap 0..2pi, how far (m), how wide).
const BUMPS = [[0.9, 120, 0.13], [2.2, -110, 0.12], [3.4, 140, 0.14], [4.6, -120, 0.12], [5.6, 110, 0.13]];

export function makeRoad({ lapLength = 8000, width = 11, step = 2 } = {}) {
  // 1. sample the shape finely
  const raw = [];
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    let r = 1000;
    for (const [k, amp, ph] of WAVES) r += amp * Math.sin(k * t + ph);
    for (const [at, amp, w] of BUMPS) { const d = Math.atan2(Math.sin(t - at), Math.cos(t - at)); r += amp * Math.exp(-((d / w) ** 2)); }
    raw.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  // 2. scale it to the lap length we want
  let len = 0;
  for (let i = 0; i < N; i++) { const a = raw[i], b = raw[(i + 1) % N]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const s = lapLength / len;
  for (const p of raw) { p[0] *= s; p[1] *= s; }
  // 3. resample at even spacing along the road
  const pts = [];
  let carry = 0;
  for (let i = 0; i < N; i++) {
    const a = raw[i], b = raw[(i + 1) % N];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (carry <= d) { const f = carry / d; pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f }); carry += step; }
    carry -= d;
  }
  // 4. heading and bend radius at each point
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[(i - 1 + n) % n], c = pts[i], q = pts[(i + 1) % n];
    c.heading = Math.atan2(q.y - p.y, q.x - p.x);
    const a = Math.hypot(c.x - p.x, c.y - p.y), b = Math.hypot(q.x - c.x, q.y - c.y), e = Math.hypot(q.x - p.x, q.y - p.y);
    const cross = (c.x - p.x) * (q.y - p.y) - (c.y - p.y) * (q.x - p.x);
    c.radius = Math.abs(cross) < 1e-9 ? Infinity : (a * b * e) / (2 * Math.abs(cross)); // circle through 3 points
  }
  return { points: pts, width, length: lapLength, step };
}

// Index of the road point nearest to (x, y), searching near a hint index first (fast while driving).
export function nearestPoint(road, x, y, hint = -1) {
  const n = road.points.length;
  let best = -1, bestD = Infinity;
  const scan = (i) => { const p = road.points[(i + n) % n]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bestD) { bestD = d; best = (i + n) % n; } };
  if (hint >= 0) for (let i = hint - 60; i <= hint + 60; i++) scan(i);
  if (hint < 0 || bestD > 400) for (let i = 0; i < n; i++) scan(i);
  return best;
}
