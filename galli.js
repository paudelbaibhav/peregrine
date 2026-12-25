// The old city's alleys (Dec 25, 2026: "gullies", the track Galli): brick houses close on both sides of a brick lane one car wide, rows of them behind, a court with a shrine
// here and there, and one house the lane goes round on both sides.
// From photos of Patan's and Bhaktapur's back streets (looked at only): fronts of dark brick straight up from the paving with a step of brick or stone at their foot, no yard; eaves
// on struts reaching out from both sides until only a strip of sky is left; cables in bundles from house to house and across; drain pipes, shop boards hanging out over the
// lane, cloth on lines, pots, a small red shrine where lanes meet.
// Plain maths, no three.js: which house stands where. The houses are the city's own (houses/houses.json), drawn with them (housemat.js), and what the car meets is each one's
// own footprint (netside.js puts it into the roads' boxes).
export const GALLI = {
  step: 0.5,                 // m from the paving to a house's front (its stone step lies there)
  gap: 0.34,                 // m a front may stand back at one end where the lane bends
  depth: [6.2, 8.8], least: 4.2,
  open: 0.045,               // share of the places along a lane left open: a gate wall, a way into a court
  shrines: 7, rows: 2, lane: [1.4, 3.4], // rows of houses behind, and the ways between them
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const WALLS = ['brick', 'brick_old', 'plaster', 'plaster_rough'], ODDS = { old: [0.66, 0.2, 0.07, 0.07], modern: [0, 0, 0.5, 0.5] }, ROOFS = ['roof_brown', 'roof_red', 'roof_red2'];

// the corners and the middle of the sides of a house's footprint, for asking whether something is in its way
const spots = (h, grow = 0) => { const out = [], tx = -h.ny, ty = h.nx, w = h.width / 2 + grow; for (const u of [-1, -0.5, 0, 0.5, 1]) for (const t of [0, 0.33, 0.66, 1]) out.push([h.x + tx * w * u + h.nx * (t * (h.depth + 2 * grow) - grow), h.y + ty * w * u + h.ny * (t * (h.depth + 2 * grow) - grow)]); return out; };

// a picture of how far every spot of a town is from its paving, `F` metres fine: stamped once from the roads' points, then read tens of thousands of times. reach: m it looks past an edge (99 beyond)
export function gapField([x0, y0, x1, y1], F, reach) {
  const fw = Math.ceil((x1 - x0) / F) + 1, fh = Math.ceil((y1 - y0) / F) + 1, A = new Float32Array(fw * fh).fill(99);
  const stamp = (p, ds, e) => { const c = Math.cos(p.heading), s = Math.sin(p.heading), r = reach + e; if (p.x < x0 - r || p.x > x1 + r || p.y < y0 - r || p.y > y1 + r) return;
    const j1 = Math.min(fh - 1, Math.ceil((p.y + r - y0) / F)), i1 = Math.min(fw - 1, Math.ceil((p.x + r - x0) / F)); for (let j = Math.max(0, Math.floor((p.y - r - y0) / F)); j <= j1; j++) for (let i = Math.max(0, Math.floor((p.x - r - x0) / F)); i <= i1; i++) {
      const dx = x0 + i * F - p.x, dy = y0 + j * F - p.y, t = Math.abs(dx * c + dy * s) - ds, d = Math.abs(dy * c - dx * s) - e, g = t > 0 ? Math.hypot(t, Math.max(0, d)) : d, k = j * fw + i; if (g < A[k]) A[k] = g; } };
  return { stamp, at: (x, y) => { const u = (x - x0) / F, v = (y - y0) / F, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= fw - 1 || j >= fh - 1) return 99; const f = u - i, g = v - j, k = j * fw + i; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + fw] * (1 - f) + A[k + fw + 1] * f) * g; } };
}

// kit: houses.json; taken: [{ x, y, nx, ny, width, depth }] what stands already (the city's own houses). Returns { fronts, back, open }: open: the gaps between two fronts, [{ x, y, nx, ny, width, base }]
export function galliPlan(track, kit, taken = [], seed = 31) {
  const net = track.net, none = { fronts: [], back: [], open: [] }; if (!net) return none; const lanes = net.roads.filter((R) => R.kind === 'alley'); if (!lanes.length) return none;
  const rand = rng(seed), fronts = [], back = [], open = [], CELL = 16, grid = new Map(), key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  const keep = (h) => { const r = Math.hypot(h.width / 2, h.depth) + 1; for (let i = Math.floor((h.x - r) / CELL); i <= Math.floor((h.x + r) / CELL); i++) for (let j = Math.floor((h.y - r) / CELL); j <= Math.floor((h.y + r) / CELL); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h); } };
  for (const h of taken) keep(h);
  // the welcome gate of a track that starts in an alley (netside.js): its two pillars stand between the houses
  for (const g of net.gates || []) { const R = net.byName[g.road]; if (!R || R.kind !== 'alley') continue; const q = R.points[Math.max(8, R.points.findIndex((p) => p.s >= g.m))]; for (const side of [1, -1]) { const d = side * (q.half + q.flare + 0.25), nx = -Math.sin(q.heading) * side, ny = Math.cos(q.heading) * side; keep({ x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d, nx, ny, width: 1.75, depth: 1.6 }); } }
  const inside = (h, x, y, pad) => { const dx = x - h.x, dy = y - h.y, t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx; return t > -pad && t < h.depth + pad && Math.abs(u) < h.width / 2 + pad; };
  const hits = (h, pad) => { const mine = spots(h); if (mine.some(([x, y]) => (grid.get(key(x, y)) || []).some((o) => inside(o, x, y, pad)))) return true; const near = new Set(mine.flatMap(([x, y]) => grid.get(key(x, y)) || [])); for (const o of near) if (spots(o).some(([x, y]) => inside(h, x, y, pad))) return true; return false; };
  // how far every spot of the town is from the paving, and from the lap's own edge: two fields half a metre fine, stamped once and
  // read tens of thousands of times (a place found with them is asked once more, exactly)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const R of lanes) for (const p of R.points) { x0 = Math.min(x0, p.x - 60); y0 = Math.min(y0, p.y - 60); x1 = Math.max(x1, p.x + 60); y1 = Math.max(y1, p.y + 60); }
  const box = [x0, y0, x1, y1];
  const roadF = gapField(box, 0.5, 6), lapF = gapField(box, 0.5, 8);
  for (const R of net.roads) for (let i = 0; i < R.points.length; i++) { const p = R.points[i]; if (!p.tunnel) roadF.stamp(p, p.ds, p.half + p.flare); }
  for (let i = 0; i < track.points.length; i += 2) { const p = track.points[i]; lapF.stamp(p, p.ds * 2, Math.max(p.wallL, p.wallR, p.width / 2)); }
  // (where one lane turns into another the corner houses stand back a step, or nobody would get round)
  const turns = lanes.flatMap((R) => R.mouths.filter((m) => m.to !== track).map((m) => m.to.points[m.at])), corner = (x, y) => turns.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 90);
  const clear = (h, m, l) => { return spots(h).every(([x, y]) => roadF.at(x, y) > m - 0.12 + (m < 1 && corner(x, y) ? 0.85 : 0) && lapF.at(x, y) > l); };
  const old = kit.variants.filter((v) => v.roof !== 'flat'), modern = kit.variants.filter((v) => v.roof === 'flat' && v.storeys < 5), narrow = old.slice().sort((a, b) => a.width - b.width).slice(0, 7);
  let roofs = 0;
  const dress = (v) => { const wo = ODDS[v.roof !== 'flat' ? 'old' : 'modern']; let r = rand(), w = 0; while (w < 3 && r > wo[w]) { r -= wo[w]; w++; } return { wall: WALLS[w], roof: ROOFS[roofs++ % 3 === 0 ? 0 : 1 + (rand() < 0.5 ? 0 : 1)], tint: rand() }; };
  for (const [ri, R] of lanes.entries()) for (const side of [1, -1]) {
    // the line the fronts stand on
    const P = R.points, W = P.map((q) => { const d = side * (q.half + Math.max(0, q.flare) + GALLI.step); return { x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d, nx: -Math.sin(q.heading) * side, ny: Math.cos(q.heading) * side, z: q.h - d * Math.tan(q.bank) }; });
    const L = [0]; for (let k = 1; k < W.length; k++) L.push(L[k - 1] + Math.hypot(W[k].x - W[k - 1].x, W[k].y - W[k - 1].y));
    const at = (a) => { let k = 0; while (k < L.length - 2 && L[k + 1] < a) k++; const f = Math.min(1, Math.max(0, (a - L[k]) / (L[k + 1] - L[k] || 1))), A = W[k], B = W[k + 1]; return { k, x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, z: A.z + (B.z - A.z) * f }; };
    const end = L[L.length - 1]; let a = 0, gap = null, last = null, to = -1;
    const close = (to) => { if (gap != null && to - gap > 0.9 && to - gap < 14) { const A = at(gap), B = at(to), c = Math.hypot(B.x - A.x, B.y - A.y), n = W[A.k], mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2; if (c > 0.8 && [0, 0.25, 0.5, 0.75, 1].every((f) => net.roadGap(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f) > 0.3)) { let nx = -(B.y - A.y) / c, ny = (B.x - A.x) / c; if (nx * n.nx + ny * n.ny < 0) { nx = -nx; ny = -ny; } open.push({ x: mx + nx * 0.35, y: my + ny * 0.35, nx, ny, width: c, base: Math.min(A.z, B.z), rise: Math.abs(A.z - B.z) }); } } gap = null; };
    while (a < end - 3) {
      let done = null; const wide = rand() < 0.1 ? modern : old, pool = [...wide.slice().sort(() => rand() - 0.5).slice(0, 5), ...narrow];
      if (rand() < GALLI.open && gap == null && a > 6) { gap = a; a += 2.6 + rand() * 2.2; continue; }
      for (const v of pool) {
        if (a + v.width > end) continue; const A = at(a), B = at(a + v.width), cx = B.x - A.x, cy = B.y - A.y, c = Math.hypot(cx, cy); let nx = -cy / c, ny = cx / c; if (nx * W[A.k].nx + ny * W[A.k].ny < 0) { nx = -nx; ny = -ny; }
        let far = 0, near = 0, z0 = Infinity, z1 = -Infinity; for (let k = A.k; k <= B.k + 1 && k < W.length; k++) { z0 = Math.min(z0, W[k].z); z1 = Math.max(z1, W[k].z); if (L[k] < a || L[k] > a + v.width) continue; const t = (W[k].x - A.x) * nx + (W[k].y - A.y) * ny; far = Math.max(far, t); near = Math.min(near, t); }
        if (far - near > GALLI.gap || z1 - z0 > 1.1) continue;
        const h = { id: v.id, alley: R.name, side, x: (A.x + B.x) / 2 + nx * far, y: (A.y + B.y) / 2 + ny * far, nx, ny, width: c, kitWidth: v.width, depth: GALLI.depth[0] + rand() * (GALLI.depth[1] - GALLI.depth[0]), base: z0, rise: z1 - z0, s: L[A.k], endGap: far - near };
        const free = () => clear(h, GALLI.step - 0.12, 1.5) && !hits(h, 0.04) && spots(h).every(([x, y]) => net.roadGap(x, y) > GALLI.step - 0.12);
        while (h.depth >= GALLI.least && !free()) h.depth -= 0.7; if (h.depth < GALLI.least) continue;
        Object.assign(h, dress(v), { depthScale: h.depth / kit.depth }); done = h; break;
      }
      if (!done) { gap ??= a; a += 0.8; continue; }
      close(a); if (last && a - to < 0.05) { last.next = true; done.prev = true; } fronts.push(done); keep(done); a += done.kitWidth + 0.02; last = done; to = a;
    }
  }
  // the rows behind: each a little house over a way, facing the lane; where nothing fits a court stays open
  const gable = kit.variants.filter((v) => v.roof === 'gable' && v.storeys > 2), all = kit.variants.filter((v) => v.storeys < 5);
  for (const f of fronts) { let off = f.depth; for (let r = 1; r <= GALLI.rows; r++) {
    if (rand() < 0.16) break; off += GALLI.lane[0] + rand() * (GALLI.lane[1] - GALLI.lane[0]); const pool = (rand() < 0.2 ? all : gable).filter((v) => v.width <= f.kitWidth + 1.4), v = pool[Math.floor(rand() * pool.length)] || gable[0], depth = kit.depth * (0.8 + 0.3 * rand());
    const h = { id: v.id, alley: f.alley, side: f.side, x: f.x + f.nx * off, y: f.y + f.ny * off, nx: f.nx, ny: f.ny, width: v.width, kitWidth: v.width, depth, depthScale: depth / kit.depth, base: f.base, rise: 0, s: f.s, row: r };
    if (!clear(h, 1.6, 3) || hits(h, 0.5) || !spots(h).every(([x, y]) => net.roadGap(x, y) > 1.6)) break; Object.assign(h, dress(v)); back.push(h); keep(h); off += depth; } }
  // in some of the wider ways a little shrine, the wall then a step further back (netside.js stands it there)
  let shrines = 0; for (const g of open) { if (g.width < 1.9 || g.width > 6 || shrines >= GALLI.shrines || open.some((o) => o.shrine && Math.hypot(o.x - g.x, o.y - g.y) < 42)) continue; const sx = g.x + g.nx * 0.17, sy = g.y + g.ny * 0.17; if (net.roadGap(sx, sy) < 0.75) continue; g.shrine = { x: sx, y: sy }; g.x += g.nx * 0.6; g.y += g.ny * 0.6; shrines++; }
  return { fronts, back, open };
}
