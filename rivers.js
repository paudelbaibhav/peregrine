// The rivers of the wide land (Dec 25): the great river Karnali along the south, and the khola that runs from the pond's shelf down the old valley and the gorge into it.
// Only their lines and levels are kept (worlds/<id>/roads.js RIVERS, written by tools/world/make_net.py); the land they run in is dug by tools/world/make_land.py, and the water's
// edge is wherever that land rises out of it. Drawn with the same water as the river of the lap (watermat.js). Plain maths but for loadRivers().
import { WORLD } from './world.js';
const CELL = 64;
function unpack(d) { const f = (L) => { let v = 0; return L.map((q) => (v += q) / 100); }, x = f(d.x), y = f(d.y), z = f(d.z), half = f(d.half); return { ...d, P: x.map((q, i) => ({ x: q, y: y[i], z: z[i], half: half[i] })) }; }
export function makeRivers(data = WORLD.rivers) {
  if (!data || !data.length) return null; const R = data.map(unpack), grid = new Map(), key = (i, j) => i * 100003 + j;
  R.forEach((r, k) => r.P.forEach((p, i) => { const m = r.reach + 12; for (let a = Math.floor((p.x - m) / CELL); a <= Math.floor((p.x + m) / CELL); a++) for (let b = Math.floor((p.y - m) / CELL); b <= Math.floor((p.y + m) / CELL); b++) { const q = key(a, b); if (!grid.has(q)) grid.set(q, []); grid.get(q).push([k, i]); } }));
  // the river at a spot: its level there, the metres from its middle, the way it runs; null where none is near
  function at(x, y) {
    let best = null, bd = Infinity; for (const [k, i] of grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) || []) { const p = R[k].P[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 - R[k].reach ** 2; if (d < bd) { bd = d; best = [k, i]; } }
    if (!best) return null; const r = R[best[0]], P = r.P; let i = best[1]; const q = P[Math.min(P.length - 1, i + 1)], o = P[Math.max(0, i - 1)], L = Math.hypot(q.x - o.x, q.y - o.y) || 1, tx = (q.x - o.x) / L, ty = (q.y - o.y) / L, dx = x - P[i].x, dy = y - P[i].y, along = dx * tx + dy * ty, d = -dx * ty + dy * tx;
    if (Math.abs(d) > r.reach || Math.abs(along) > 14) return null; return { river: r, i, d, level: P[i].z + (q.z - o.z) / L * along, tx, ty };
  }
  // metres of water standing over the land at a spot (height: the land there); 0 where it is dry
  const deep = (x, y, height) => { const w = at(x, y); return w ? Math.max(0, w.level - height) : 0; };
  return { list: R, at, deep };
}
// one river as a strip across its bed; heightAt: the land, m above the sea
// skip(x, y): left out there (where it has run into another river)
export function riverStrip(r, heightAt, BASE, skip = null) {
  const p = { name: 'water-' + r.name, pos: [], depth: [], flow: [], aux: [], wave: [], idx: [] }, P = r.P, cols = Math.ceil(r.reach / r.across), W = 2 * cols + 1, rows = [];
  const every = r.reach > 40 ? 1 : 1 / 3; for (let i = 0; i <= P.length - 1; i += every) rows.push(i);
  for (const i of rows) {
    const a = Math.min(P.length - 2, Math.floor(i)), f = i - a, A = P[a], B = P[a + 1], mix = (k) => A[k] + (B[k] - A[k]) * f, o = P[Math.max(0, a - 1)], q = P[Math.min(P.length - 1, a + 2)], h0 = [B.x - o.x, B.y - o.y], h1 = [q.x - A.x, q.y - A.y], tx0 = h0[0] * (1 - f) + h1[0] * f, ty0 = h0[1] * (1 - f) + h1[1] * f, L = Math.hypot(tx0, ty0), tx = tx0 / L, ty = ty0 / L, z = mix('z'), half = mix('half');
    const fall = Math.max(0, (o.z - q.z) / Math.max(1, Math.hypot(q.x - o.x, q.y - o.y)));
    for (let c = -cols; c <= cols; c++) { const d = c * r.across, x = mix('x') - ty * d, y = mix('y') + tx * d, under = z - heightAt(x, y), depth = under > (r.reach > 40 ? 9 : 3) ? -1.5 : Math.max(-1.5, Math.min(5, under)), mid = Math.max(0, 1 - (d / (half * 1.15)) ** 2);
      p.pos.push(x, z - BASE, -y); p.depth.push(depth); p.flow.push(tx, ty, r.speed * (0.3 + 0.7 * Math.sqrt(mid)) * Math.min(1, Math.max(0, depth) / 0.5 + 0.2)); p.aux.push(Math.min(0.55, fall * 7) + (r.reach > 40 ? 0.02 : 0.05), 1 + r.green, 0); p.wave.push(0, 0, 0); }
  }
  for (let k = 0; k + 1 < rows.length; k++) for (let c = 0; c + 1 < W; c++) { const a = k * W + c, b = a + W; if (Math.max(p.depth[a], p.depth[a + 1], p.depth[b], p.depth[b + 1]) > -0.4 && !(skip && skip(p.pos[3 * a], -p.pos[3 * a + 2]))) p.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return p;
}
