// The new city (Dec 25): what stands along its streets. Pure numbers, no three.js: netside.js makes walls for the car of it, nayamesh.js draws it, worldmap.js shades the streets with it.
// From photos of Kathmandu's Gwarko flyover, New Road and the streets round Baneshwor: houses of a concrete frame shoulder to shoulder, four to six floors on a plot six to twelve metres wide, no two of a
// height or a colour; the ground floor all shops behind rolling shutters, their boards one beside the other; the floors over them standing out over the footpath; bare brick between grey posts where nobody
// looks; steel rods left standing on the roof for the floor that comes next year; black water tanks. Between them the new money: offices in ribbons of glass, a shopping centre, a few towers.
import { madePlan } from './engine/made.js';
import { gapField, rng } from './galli.js';

export const NAYA = {
  walk: 2.3, kerb: 0.12,                 // m of footpath from the paving to the shop fronts, its height
  floor0: 3.45, floor: 3.05,             // m of the ground floor, of the floors over it
  gap: [0.12, 0.5], alley: 0.07,         // m between two houses; share of them with a way in between
  reach: 0.95,                           // m the land may lie under or over a house's front corners
  lamp: 32, pole: 36,                    // m from one to the next
};
// kinds: [share, front m, depth m, floors]
const KIND = { shop: [0.66, [6, 11.5], [10, 13.5], [3, 6]], brick: [0.13, [6, 10.5], [9.5, 13], [3, 5]], office: [0.12, [13, 20], [13, 17], [5, 8]], frame: [0.05, [7.5, 11], [9, 12], [2, 5]], plot: [0.04, [7, 13], [10, 12], [0, 0]] };
// the few that everyone knows, where they stand: [road, m along it, side, kind, front, depth, floors, how far back from the street]
const MARKS = [
  ['Naya Sahar marg', 560, 1, 'tower', 27, 24, 17, 5], ['Naya Sahar marg', 705, -1, 'tower', 24, 24, 14, 5], ['Naya Sahar marg', 940, 1, 'mall', 38, 26, 5, 5], ['Naya Sahar marg', 420, -1, 'mall', 34, 24, 4, 5], ['Naya Sahar marg', 860, -1, 'tower', 25, 22, 12, 5],
  ['Naya Sahar marg', 250, 1, 'flats', 24, 15, 11, 5], ['Bazar marg', 640, 1, 'tower', 26, 23, 15, 5], ['Bazar marg', 820, -1, 'flats', 25, 15, 12, 6], ['Bazar marg', 420, 1, 'flats', 24, 15, 10, 6], ['Mandir road', 330, 1, 'flats', 23, 15, 11, 5], ['Naya Sahar marg', 1130, 1, 'flats', 26, 15, 13, 6], ['Mandir road', 420, -1, 'mall', 32, 22, 4, 4],
];
const lerp = (r, t) => r[0] + (r[1] - r[0]) * t;
const corners = (h, g = 0) => { const out = [], tx = -h.ny, ty = h.nx, w = h.width / 2 + g; for (const u of [-1, -0.5, 0, 0.5, 1]) for (const t of [0, 0.34, 0.67, 1]) out.push([h.x + tx * w * u + h.nx * (t * (h.depth + 2 * g) - g), h.y + ty * w * u + h.ny * (t * (h.depth + 2 * g) - g)]); return out; };

const plans = new WeakMap();
// { homes, walks: [{ R, side, a, b }], lamps, poles, signals, stops } or null where the world has no such streets
export function nayaPlan(track) { if (!plans.has(track)) plans.set(track, track.madeAhead ? madePlan('naya.plan', track, () => plan(track)) : plan(track)); return plans.get(track); }
function plan(track) {
  const net = track.net; if (!net || !track.ground) return null; const streets = net.roads.filter((R) => R.kind === 'street'); if (!streets.length) return null;
  const H = track.ground.plain || track.ground.height, R0 = rng(4711), homes = [], walks = [], CELL = 24, grid = new Map(), key = (i, j) => i * 4099 + j;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const R of streets) for (const p of R.points) { x0 = Math.min(x0, p.x - 80); y0 = Math.min(y0, p.y - 80); x1 = Math.max(x1, p.x + 80); y1 = Math.max(y1, p.y + 80); }
  const F = gapField([x0, y0, x1, y1], 1, 12); for (const R of net.roads) for (const p of R.points) if (!p.tunnel) F.stamp(p, p.ds, p.half + p.flare);
  const cells = (h, f) => { const r = Math.hypot(h.width / 2, h.depth) + 1; for (let i = Math.floor((h.x - r) / CELL); i <= Math.floor((h.x + r) / CELL); i++) for (let j = Math.floor((h.y - r) / CELL); j <= Math.floor((h.y + r) / CELL); j++) f(key(i, j)); };
  const keep = (h) => cells(h, (k) => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h); }), inside = (h, x, y, pad) => { const dx = x - h.x, dy = y - h.y, t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx; return t > -pad && t < h.depth + pad && Math.abs(u) < h.width / 2 + pad; };
  const hits = (h, pad) => { const near = new Set(); cells(h, (k) => { for (const o of grid.get(k) || []) near.add(o); }); const mine = corners(h); for (const o of near) if (mine.some(([x, y]) => inside(o, x, y, pad)) || corners(o).some(([x, y]) => inside(h, x, y, pad))) return true; return false; };
  const clear = (h, m) => corners(h).every(([x, y]) => F.at(x, y) > m);
  // its foot: level with the footpath before it, the walls going down to the lowest ground under it; nothing is built where the land drops away or stands up behind
  const stand = (h, z) => { let lo = Infinity, hi = -Infinity; for (const [x, y] of corners(h, 0.2)) { const g = H(x, y); lo = Math.min(lo, g); hi = Math.max(hi, g); } if (z - lo > 4.2 || hi - z > 3.4) return false; h.base = z; h.foot = lo - 0.5; h.high = hi; return true; };
  const front = (R, i, side, back) => { const q = R.points[Math.max(0, Math.min(R.points.length - 1, Math.round(i)))], d = side * (q.half + q.flare + NAYA.walk + back), nx = -Math.sin(q.heading) * side, ny = Math.cos(q.heading) * side; return { x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d, nx, ny, q }; };
  const level = (R, i, side, f) => (f.q.deck ? H(f.x, f.y) + 0.1 : f.q.h - side * (f.q.half + f.q.flare) * Math.tan(f.q.bank) + NAYA.kerb);
  const near = (R, m) => { let b = 0; R.points.forEach((p, i) => { if (Math.abs(p.s - m) < Math.abs(R.points[b].s - m)) b = i; }); return b; };
  // ---- the marks first, each moved along until it fits
  for (const [name, m, side, kind, width, depth, floors, back] of MARKS) { const R = net.byName[name]; if (!R) continue; for (let k = 0; k < 40; k++) { const i = near(R, m) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5, f = front(R, i, side, back), h = { kind, x: f.x, y: f.y, nx: f.nx, ny: f.ny, width, depth, floors, back, seed: homes.length * 7 + 3, R: R.name, i, side, row: 0 };
    if (i < 12 || i > R.points.length - 12 || !clear(h, NAYA.walk + back - 0.6) || hits(h, 2) || !stand(h, level(R, i, side, f))) continue; homes.push(h); keep(h); break; } }
  // ---- the rows along the streets
  for (const [ri, R] of streets.entries()) for (const side of [1, -1]) {
    const P = R.points, W = P.map((_, i) => front(R, i, side, 0)), L = [0]; for (let k = 1; k < W.length; k++) L.push(L[k - 1] + Math.hypot(W[k].x - W[k - 1].x, W[k].y - W[k - 1].y));
    const at = (a) => { let k = 0, e = L.length - 1; while (k < e - 1) { const m = (k + e) >> 1; if (L[m] <= a) k = m; else e = m; } const f = Math.min(1, Math.max(0, (a - L[k]) / (L[k + 1] - L[k] || 1))); return { k, x: W[k].x + (W[k + 1].x - W[k].x) * f, y: W[k].y + (W[k + 1].y - W[k].y) * f }; };
    const end = L[L.length - 1]; let a = 2 + 4 * R0(), before = null, tall = 4;
    while (a < end - 7) {
      let r = R0(), kind = 'shop'; for (const [k, v] of Object.entries(KIND)) { if (r < v[0]) { kind = k; break; } r -= v[0]; } if (kind === before && kind !== 'shop') kind = 'shop';
      let done = null; for (let t = 0; t < 4 && !done; t++) { const K = KIND[t < 2 ? kind : 'shop'], w = t < 3 ? lerp(K[1], R0()) : 5.6, depth = lerp(K[2], R0()) * (t > 2 ? 0.8 : 1); if (a + w > end) continue;
        const A = at(a), B = at(a + w), c = Math.hypot(B.x - A.x, B.y - A.y); let nx = -(B.y - A.y) / c, ny = (B.x - A.x) / c; if (nx * W[A.k].nx + ny * W[A.k].ny < 0) { nx = -nx; ny = -ny; } let out = 0; for (let k = A.k; k <= B.k; k++) out = Math.max(out, (W[k].x - A.x) * nx + (W[k].y - A.y) * ny);
        const f = W[(A.k + B.k) >> 1], near0 = 1 - Math.min(1, Math.hypot(f.x + 800, (f.y + 480) * 1.6) / 760), h = { kind: t < 2 ? kind : 'shop', x: (A.x + B.x) / 2 + nx * (out + 0.02), y: (A.y + B.y) / 2 + ny * (out + 0.02), nx, ny, width: c - lerp(NAYA.gap, R0()) * (R0() < 0.4 ? 1 : 0.3), depth, seed: homes.length * 7 + 3, R: R.name, i: (A.k + B.k) >> 1, side, row: 0 };
        h.floors = Math.max(K[3][0], Math.min(K[3][1], Math.round(lerp(K[3], 0.15 + 0.5 * near0 + 0.45 * (R0() - 0.35))))); if (h.floors === tall && R0() < 0.6) h.floors = Math.max(K[3][0], h.floors + (R0() < 0.5 ? -1 : 1));
        if (!clear(h, NAYA.walk - 0.35) || hits(h, 0.05) || !stand(h, level(R, h.i, side, f))) continue; done = h; }
      if (!done) { a += 2.5; continue; } homes.push(done); keep(done); before = done.kind; tall = done.floors; a += done.width + 0.4 + (R0() < NAYA.alley ? 2.2 + 2 * R0() : 0);
    }
    // the footpath: wherever there is room for one between the paving and what stands there
    let run = -1; for (let i = 0; i <= P.length; i++) { const q = P[i], s = q && { x: q.x - Math.sin(q.heading) * side * (q.half + q.flare + 1.2), y: q.y + Math.cos(q.heading) * side * (q.half + q.flare + 1.2) }, ok = q && !q.deck && i > 1 && i < P.length - 2 && F.at(s.x, s.y) > 0.85 && Math.abs(H(s.x, s.y) - q.h) < 1.2; if (ok && run < 0) run = i; if (!ok && run >= 0) { if (i - run > 8) walks.push({ R, side, a: run, b: i - 1 }); run = -1; } }
  }
  // ---- the rows behind, over a way three to six metres wide, facing the same street
  for (const f of homes.slice()) { if (f.kind === 'plot') continue; let off = f.depth; for (let r = 1; r <= 2; r++) { if (R0() < 0.3) break; off += 3 + 3.5 * R0(); const big = R0() < 0.05, h = { kind: big ? 'flats' : R0() < 0.3 ? 'brick' : R0() < 0.08 ? 'frame' : 'shop', x: f.x + f.nx * off, y: f.y + f.ny * off, nx: f.nx, ny: f.ny, width: big ? 20 : Math.min(f.width, lerp([6.5, 11], R0())), depth: big ? 14 : lerp([8.5, 12], R0()), floors: big ? 8 + Math.floor(4 * R0()) : 2 + Math.floor(3.6 * R0()), seed: homes.length * 7 + 3, R: f.R, i: f.i, side: f.side, row: r };
    const z = Math.max(H(h.x, h.y), H(h.x + h.nx * h.depth, h.y + h.ny * h.depth)) + 0.2; if (!clear(h, 3.2) || hits(h, 1.4) || !stand(h, z)) break; homes.push(h); keep(h); off += h.depth; } }
  for (const h of homes) h.top = h.base + (h.kind === 'plot' ? 2 : NAYA.floor0 + (h.floors - 1) * (h.kind === 'tower' || h.kind === 'office' || h.kind === 'mall' ? 3.5 : NAYA.floor) + 1);
  // ---- lamps on one side, poles with their bundles of cables on the other; lights where two big streets cross; a roof to wait for the bus under
  const lamps = [], poles = [], stops = [], signals = [];
  const post = (R, i, side, d) => { const q = R.points[i]; return { x: q.x - Math.sin(q.heading) * side * (q.half + q.flare + d), y: q.y + Math.cos(q.heading) * side * (q.half + q.flare + d), z: q.h - side * (q.half + q.flare) * Math.tan(q.bank) + NAYA.kerb, yaw: q.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2), R, i, side }; };
  for (const [wi, w] of walks.entries()) { const lit = (w.side > 0) === (net.roads.indexOf(w.R) % 2 === 0); let last = null; for (let i = w.a + 9; i < w.b - 5; i += lit ? NAYA.lamp : NAYA.pole) { if (lit) lamps.push(post(w.R, i, w.side, 0.38)); else { const p = post(w.R, i, w.side, 0.42); poles.push({ ...p, to: last }); last = p; } }
    if (w.b - w.a > 120 && wi % 3 === 0) { const i = w.a + 62, s = post(w.R, i, w.side, 1.35); stops.push(s); } }
  for (const R of streets) for (const m of R.mouths) if (m.to.kind === 'street' && R.points.length > 100) { const i = m.end ? R.points.length - 1 - 13 : 13, side = m.end ? 1 : -1, s = post(R, i, side, 0.45); if (F.at(s.x, s.y) > 0.3) signals.push({ ...s, dir: m.end ? 1 : -1 }); }
  for (const w of walks) for (let i = w.a; i <= w.b; i++) w.R.points[i][w.side > 0 ? 'walkL' : 'walkR'] = 1;      // (the wheels go up onto it: track.js groundAt)
  // (nothing of it in front of a gap in the footpath, and the bus roof keeps lamps away)
  const far = (p) => !stops.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 3.4); return { homes, walks, lamps: lamps.filter(far), poles, stops, signals };
}
export const blocksOf = (p, BASE) => (p ? p.homes.filter((h) => h.kind !== 'plot').map((h) => ({ x: h.x, y: h.y, nx: h.nx, ny: h.ny, width: h.width, depth: h.depth, pad: 0.1, top: h.top - BASE, albedo: [0.42, 0.39, 0.34] })) : []);
