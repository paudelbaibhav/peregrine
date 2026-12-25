// The city's small walls (citywalls.js): thick, on the line the car meets, no slit between two houses, no two alike, and cheap.
//   node test/citywalls.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, wallOf, locate, groundAt, CAR_HALF as MX5_HALF, carBoxAhead } from '../track.js';
import { BASE } from '../trackmesh.js';
import { housePlan } from '../houses.js';
import { roadPlan } from '../road.js';
import { cityWalls, wallMesh, CITYWALL } from '../citywalls.js';
const HALF = spec.bodyHalf ?? MX5_HALF;
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const root = new URL('../', import.meta.url).pathname, kit = JSON.parse(fs.readFileSync(root + 'houses/houses.json')), L = [...JSON.parse(fs.readFileSync(root + 'houses/tex/layers.json')).layers, 'black', 'gold'];
const track = makeTrack(), P = track.points, n = P.length, plan = housePlan(track, kit), kinds = roadPlan(track, null, plan.cover), all = cityWalls(track, plan, kinds), walls = all.filter((w) => !w.platform);
const near = all.map((w) => wallMesh(w, L, BASE)), far = all.map((w) => wallMesh(w, L, BASE, true));
const at = (i, side) => { const q = P[((i % n) + n) % n], d = side * wallOf(q, side); return [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d]; };

// 500. a wall, not a sheet of paper
{
  let thin = Infinity, low = Infinity, high = 0;
  for (const w of walls) for (const b of w.builds) { thin = Math.min(thin, b.thick); low = Math.min(low, b.height); high = Math.max(high, b.height); }
  let runs = 0, built = 0; for (const K of [kinds.left, kinds.right]) for (let i = 0; i < n; i++) if (K[i] === 'compound' && K[(i - 1 + n) % n] !== 'compound') runs++;
  for (const w of walls) { const K = w.side > 0 ? kinds.left : kinds.right; if (K[w.run[0]] === 'compound') built++; }
  check('500. Every small wall is a real wall', built === runs && thin >= 0.3 && low > 1.0 && high < 2.3, `${walls.length} walls (all ${runs} the road plan asks for, and ${walls.length - built} where two houses don't meet), ${(thin * 100).toFixed(0)} cm thick or more, ${low.toFixed(2)} to ${high.toFixed(2)} m high`);
}
// 501. what you hit is what you see: nothing stands in front of the wall line but fallen bricks at its very foot
{
  let out = 0, brick = 0, tall = 0, off = 0;
  all.forEach((w, k) => { const m = near[k]; let hint = w.run[0];
    // on the line: the face, 25 cm up, every half metre
    for (let i = 0; i < m.pos.length; i += 3) { const x = m.pos[i], y = -m.pos[i + 2], l = locate(track, x, y, hint), g = groundAt(track, l); hint = l.i;
      // measured square to the wall itself, for a wall that crosses the street's direction
      let best = Infinity, inn = 0; for (let j = 0; j < w.line.length - 1; j++) { const [ax, ay] = w.line[j], [bx, by] = w.line[j + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(x - ax - dx * f, y - ay - dy * f); if (d < best) { best = d; inn = w.side * (dx * (y - ay) - dy * (x - ax)) / Math.sqrt(L2); } }
      const front = -inn, up = m.pos[i + 1] + BASE - g.height; if (front > 0.02) { if (up < 0.16) { brick = Math.max(brick, front); } else if (best > 0.02) { out = Math.max(out, Math.min(front, best)); tall++; } } }
    for (const b of w.builds) off = Math.max(off, CITYWALL.back + 0.03 + b.lean * 0.3 + 0.036); });
  check('501. What you hit is the wall you see', tall === 0 && brick < 0.36 && off < 0.12, `nothing over 16 cm high stands before the line (${tall} corners${tall ? `, worst ${(out * 100).toFixed(1)} cm` : ''}), fallen bricks lie within ${(brick * 100).toFixed(0)} cm of it, the face is at most ${(off * 100).toFixed(0)} cm behind it at the car's height`);
}
// 502. no slit a car could look for a way through: what the car hits between two houses is there to see
{
  let worst = 0, spot = 0;
  for (const side of [1, -1]) { const K = side > 0 ? kinds.left : kinds.right, H = plan.houses.filter((h) => h.side === side), W = all.filter((w) => w.side === side); let run = 0;
    for (let i = 0; i < n; i++) { if (P[i].section !== 'city' || P[(i + 1) % n].section !== 'city') continue; if (side > 0 ? P[i].openL || P[(i + 1) % n].openL : P[i].openR || P[(i + 1) % n].openR) { run = 0; continue; } const a = at(i, side), b = at(i + 1, side), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 0; u < len; u += 0.05) { const x = a[0] + (b[0] - a[0]) * u / len, y = a[1] + (b[1] - a[1]) * u / len;
        const ok = K[i] === 'fence' || K[i] === 'platform' || K[(i - 1 + n) % n] === 'platform' || H.some((h) => { const dx = x - h.x, dy = y - h.y, t = dx * h.nx + dy * h.ny; return t > -0.45 && t < h.depth && Math.abs(-dx * h.ny + dy * h.nx) < h.width / 2; })
          || W.some((w) => w.line.some((q, k) => { if (!k) return false; const p = w.line[k - 1], dx = q[0] - p[0], dy = q[1] - p[1], f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - p[0] - dx * f, y - p[1] - dy * f) < 0.03; }));
        run = ok ? 0 : run + 0.05; if (run > worst) { worst = run; spot = P[i].s; } } } }
  check('502. No open slit between the houses', worst < 0.95, `the widest stretch of the city's wall line with nothing on it is ${worst.toFixed(2)} m (at metre ${spot.toFixed(0)}), half a car's width`);
}
// 503. no two alike
{
  const sums = near.map((m) => m.pos.length + ':' + m.idx.length + ':' + m.look.reduce((a, v, i) => (a * 31 + Math.round(v * 1000) + i) % 1e9, 7)), tops = {}; let same = 0;
  for (const w of walls) for (const b of w.builds) tops[b.top] = (tops[b.top] || 0) + 1;
  for (const side of [1, -1]) { const b = walls.filter((w) => w.side === side).flatMap((w) => w.builds); for (let k = 1; k < b.length; k++) if (b[k].top === b[k - 1].top && b[k].layer === b[k - 1].layer) same++; }
  check('503. No two walls alike', new Set(sums).size === near.length && Object.keys(tops).length === 4 && same <= 2, `${near.length} different walls; tops: ${Object.entries(tops).map(([k, v]) => `${v} ${k}`).join(', ')}; ${same} times the same kind twice in a row`);
}
// 504. the car against one: stopped at the face, at a slant and nearly square on, and never into the bricks
{
  let hits = 0, tries = 0, deep = 0; const long = walls.filter((w) => w.length > 4 && P[w.run[0]].section === 'city').filter((w, k) => k % 6 === 0).slice(0, 5);
  for (const w of long) for (const [ang, kmh] of [[25, 90], [75, 50]]) { tries++;
    const i = (w.run[0] + (w.run[1] >> 1)) % n, q0 = P[(i - (ang < 45 ? 5 : 1) + n) % n], d0 = w.side * (wallOf(P[i], w.side) - 3), car = createCar(spec), st = { hint: i }; let hit = false;
    car.x = q0.x - Math.sin(q0.heading) * d0; car.y = q0.y + Math.cos(q0.heading) * d0; car.yaw = q0.heading + w.side * ang * Math.PI / 180; car.vx = kmh / 3.6; car.gear = 3;
    for (let s = 0; s < 480; s++) { trackStep(track, car, { throttle: 0, brake: 0, steer: 0 }, 1 / 240, st); if (st.hitWall) hit = true;
      const c = Math.cos(car.yaw), sn = Math.sin(car.yaw); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const fx = carBoxAhead(car) + a * HALF.length, x = car.x + c * fx - sn * b * HALF.width, y = car.y + sn * fx + c * b * HALF.width;
        for (let j = 0; j < w.line.length - 1; j++) { const [ax, ay] = w.line[j], [bx, by] = w.line[j + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), f = ((x - ax) * dx + (y - ay) * dy) / l; if (f < 0 || f > l) continue; const inn = w.side * (dx * (y - ay) - dy * (x - ax)) / l; if (inn > 0 && inn < 0.4) deep = Math.max(deep, inn); } } }
    if (hit) hits++; }
  check('504. The car stops at the wall', hits === tries && deep < 0.05, `${tries} crashes (90 km/h at 25 deg, 50 km/h at 75 deg): ${hits} stopped, deepest a corner got past the line ${(deep * 100).toFixed(1)} cm (the bricks begin ${(CITYWALL.back * 100).toFixed(0)} to 9 cm behind it)`);
}
// 505. sound and cheap
{
  const tris = (l) => l.reduce((a, m) => a + m.idx.length / 3, 0), bad = [...near, ...far].filter((m) => [m.pos, m.nrm, m.uv, m.look].some((a) => a.some((v) => !Number.isFinite(v))) || m.pos.length / 3 * 4 !== m.look.length || Math.max(...m.idx) >= m.pos.length / 3).length;
  check('505. The walls are sound and cheap', bad === 0 && tris(near) < 110000 && tris(far) < 9000, `${(tris(near) / 1000).toFixed(1)} thousand triangles for all of them close up, ${(tris(far) / 1000).toFixed(1)} from afar, no draw call or picture of their own`);
}
process.exit(fails ? 1 : 0);
