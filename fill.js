// Steps 7-9 of the whole-map plan: what fills the land past the edges. A hill road in Nepal runs past farms: a two-storey
// house with a verandah, red earth below and white lime above, its cattle shed and straw stacks, terraced fields round
// it; a tea shop and a water mill by the river and a suspension bridge across it; a chorten and a mani wall on the pass;
// goat sheds by the pens. This file only decides where each piece stands (pure logic, the tests run it in Node);
// fillmesh.js builds and draws them.
// Rules (the plan's): every piece stands past the boundary of every part of the road near it (never reachable, so
// never breakable and never a surprise wall), on ground flat enough for its stone plinth, out of the river, out of the
// Himalaya view, out of the city, and a farm about every 400 m of the lap outside the city.
import { STRETCHES, SETPIECES } from './edges.js';
import { WORLD, NOWHERE } from './world.js';
import { inVista, vistas } from './vegplace.js';
import { makeWaterway } from './waterway.js';

// footprint radius (m), most the ground may fall across it (m, the plinth takes it up)
export const FILL_KINDS = {
  farmhouse: { r: 6.6, spread: 4.0 }, shed: { r: 3.6, spread: 2.0 }, stack: { r: 1.7, spread: 1.4 },
  teashop: { r: 4.6, spread: 2.2 }, mill: { r: 2.4, spread: 5.0 }, chorten: { r: 3.2, spread: 1.8 },
  maniwall: { r: 5.4, spread: 2.4 }, goatshed: { r: 2.8, spread: 1.8 }, bridge: { r: 0, spread: 99 },
  // Dec 21 (his drive): the gates at the city's two ends, the market stalls behind the fences, the village houses that
  // thin out past the gates and up the hillsides
  gate: { r: 0, spread: 99 }, chautari: { r: 4.6, spread: 1.6 }, stall: { r: 1.6, spread: 1.2 }, cottage: { r: 5.0, spread: 3.2 },
};
// how the village thins out past each gate: a house about every `gap` m at the gate, every `gapFar` m `reach` m out,
// none past it; on both sides, set back past the fence and the market, some up the hillside
export const CHAUTARI = { at: WORLD.chautari || [] };
export const MOUNTAIN_HOUSES = { gap: 140, up: [16, 22, 30, 40, 52], down: [45, 60, 80], spread: 4.0 };
export const VILLAGE = { gap: 26, gapFar: 120, reach: 420, offsets: [9, 13, 18, 25, 34, 46, 60, 78], hillShare: 0.35 };
export const FILL_RULES = {
  every: 400,            // m of lap between farms
  window: 130,            // m either way to look for the flattest good spot
  clear: 5,              // m past the boundary of every road part nearby, beyond the footprint
  offsets: [9, 14, 20, 28, 38],   // m past the boundary to try
  river: 12,             // m from the river's middle, at least (the mill: 7-14)
  city: 140,             // m from any city point
};

const hash = (a, b) => { let h = Math.imul(a * 2654435761 + b * 40503, 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// height(x, y): the baked land (above the sea); river: trackmesh.js riverPath(track)
export function makeFillPlan(track, height, river) {
  if (track.ground && track.ground.plain) height = track.ground.plain;      // (placed on the land before its hills were carved, which keep clear of every piece: hills.js)
  const P = track.points, n = P.length, R = FILL_RULES, V = vistas(track);
  const pieces = [];
  // spatial hash of the centre line: each point with the larger of its two boundary offsets
  const CELL = 40, grid = new Map(), key = (i, j) => i * 100003 + j;
  P.forEach((q, i) => { const k = key(Math.floor(q.x / CELL), Math.floor(q.y / CELL)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const near = (x, y, r) => { const out = [], a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((y - r) / CELL), d = Math.floor((y + r) / CELL);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const k of grid.get(key(i, j)) || []) out.push(k); return out; };
  const city = P.filter((q) => q.section === 'city');
  const rv = river.pts;
  const riverD = (x, y) => { let m = Infinity; for (const p of rv) m = Math.min(m, Math.hypot(p.x - x, p.y - y)); return m; };
  const way = makeWaterway(track);                      // the waterfall, the pool and the pond (waterway.js): kept clear
  const riverLevel = (x, y) => { let m = Infinity, l = 0; for (const p of rv) { const d = Math.hypot(p.x - x, p.y - y); if (d < m) { m = d; l = p.level; } } return l; };
  // from how many spots of the lap (every 6 m, within 240 m) a house's upper floor shows over the land between (Dec 22: a farm is there to
  // be seen; on the steeper hills the flattest shelf can lie out of sight under the road)
  const seenFrom = (x, y, z) => { let c = 0; for (let i = 0; i < n; i += 6) { const q = P[i], d = Math.hypot(q.x - x, q.y - y); if (d > 240) continue; let ok = true;
    for (let s = 12; ok && s < d - 9; s += 4) { const f = s / d; ok = height(q.x + (x - q.x) * f, q.y + (y - q.y) * f) < q.h + 1.3 + (z - q.h - 1.3) * f; } if (ok) c++; } return c; };
  // is a footprint (centre, radius) clear of every road part (and of the other pieces)? and how much does the land fall across it?
  function fits(x, y, r, spread, { riverMin = R.river, riverMax = Infinity, flood = 1.2, water = true, cityMin = R.city, ring = 0, level = 5, seen = 0 } = {}) {
    for (const k of near(x, y, r + 60)) { const q = P[k], w = Math.max(q.wallL ?? q.wall, q.wallR ?? q.wall); if (Math.hypot(q.x - x, q.y - y) - r < w + R.clear) return null; }
    if (track.net && (track.net.roadGap(x, y) < r + R.clear + 2.6 || (track.ground && carved(x, y, r)))) return null;      // the roads past the lap (net.js)
    if (track.home && track.home.covers(x, y, r + 8)) return null;      // the first house and its yard (homestead.js)
    for (const q of city) if (Math.abs(q.x - x) < cityMin && Math.hypot(q.x - x, q.y - y) < cityMin) return null;
    const rd = riverD(x, y); if (rd - r < riverMin || rd > riverMax) return null;
    if (inVista(V, x, y)) return null;
    if (water && way.wet(x, y, r + 5)) return null;
    for (const p of pieces) if (Math.hypot(p.x - x, p.y - y) < p.r + r + 1.5) return null;
    let lo = Infinity, hi = -Infinity;
    for (let a = 0; a < 12; a++) { const h = height(x + r * Math.cos(a * Math.PI / 6), y + r * Math.sin(a * Math.PI / 6)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const hc = height(x, y); lo = Math.min(lo, hc); hi = Math.max(hi, hc);
    if (hi - lo > spread) return null;
    if (lo < riverLevel(x, y) + flood) return null;             // above the river's flood line
    // (Dec 21) a farm needs gentle land round it for its fields, not a ledge between the new mountain walls and drops
    if (ring) { let ok = 0; for (let a = 0; a < 8; a++) { const hh = height(x + ring * Math.cos(a * 0.785), y + ring * Math.sin(a * 0.785)); if (Math.abs(hh - hc) / ring < 0.4) ok++; } if (ok < level) return null; }
    if (seen && seenFrom(x, y, hc + 5) < seen) return null;
    return { lo, hi, spread: hi - lo };
  }
  // is the drawn land another than the one the pieces are placed on, anywhere under this footprint?
  function carved(x, y, r) { for (let a = 0; a < 9; a++) { const e = a ? r : 0, u = x + e * Math.cos(a * 0.785), v = y + e * Math.sin(a * 0.785); if (Math.abs(track.ground.height(u, v) - height(u, v)) > 0.005) return true; } return false; }
  const side = (q, s) => (s > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));
  const at = (q, d) => [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d];
  function add(kind, x, y, yaw, f, extra = {}) { const K = FILL_KINDS[kind]; let lo = f.lo; for (let a = 0; a < 32; a++) for (const e of [0.9, 0.6]) lo = Math.min(lo, height(x + K.r * e * Math.cos(a * Math.PI / 16), y + K.r * e * Math.sin(a * Math.PI / 16)));
    const p = { kind, x, y, yaw, foot: lo - 0.35, top: f.hi, r: K.r, ...extra }; pieces.push(p); return p; }
  // the best spot in a window of the lap for a piece: flattest, nearer the road is better (it is there to be seen)
  function bestSpot(i0, kind, opts = {}) {
    const K = FILL_KINDS[kind]; let best = null;
    for (let di = -R.window; di <= R.window; di += 6) {
      const i = (i0 + di + n) % n, q = P[i]; if (q.section === 'city') continue;
      for (const s of [1, -1]) for (const off of opts.offsets || R.offsets) {
        const [x, y] = at(q, s * (side(q, s) + off + K.r)), f = fits(x, y, K.r, opts.spread ?? K.spread, opts);
        if (!f) continue;
        const score = f.spread + off * 0.06 + Math.abs(di) * 0.004;
        if (!best || score < best.score) best = { x, y, f, score, q, s };
      }
    }
    return best;
  }
  const faceRoad = (b) => Math.atan2(b.q.y - b.y, b.q.x - b.x);   // the front looks at the road
  // 1. farms: a house every ~400 m outside the city, its cattle shed and one or two straw stacks round it
  let farm = 0;
  for (let s0 = 700; s0 < n - 200; s0 += R.every) {
    const i0 = Math.round(s0);
    if (P[i0].section === 'city' || within(i0, STRETCHES.summit)) continue;
    if (WORLD.noFarms.some(([a, z]) => i0 > a && i0 < z)) continue;            // (Dec 21: the village houses and then the jungle hold this stretch)
    // (Dec 22: where the hills are too steep for that on five sides of eight, three will do: a house on its own shelf, as up there)
    const b = bestSpot(i0, 'farmhouse', { ring: 20, seen: 20 }) || bestSpot(i0, 'farmhouse', { ring: 20, level: 3, spread: 5.4, seen: 20 }); if (!b) continue;
    const yaw = faceRoad(b), house = add('farmhouse', b.x, b.y, yaw, b.f, { variant: farm % 3, s: i0 });
    farm++;
    const around = (kind, dmin, dmax, salt, tries = 14, opts = {}) => {
      const K = FILL_KINDS[kind];
      for (let t = 0; t < tries; t++) {
        const a = yaw + Math.PI * (0.35 + 1.3 * hash(farm * 7 + salt, t)), d = dmin + (dmax - dmin) * hash(salt, farm * 13 + t);
        const x = house.x + Math.cos(a) * d, y = house.y + Math.sin(a) * d, f = fits(x, y, K.r, opts.spread ?? K.spread, opts);
        if (f) return add(kind, x, y, kind === 'farmhouse' ? yaw + (hash(t, salt) - 0.5) * 0.5 : a + Math.PI / 2 + (hash(t, salt) - 0.5) * 0.4, f, { s: i0, variant: (farm + salt) % 3 });
      }
      return null;
    };
    if (hash(farm, 5) < 0.55) around('farmhouse', 17, 28, 4, 20, { seen: 15 }) || around('farmhouse', 15, 42, 4, 300, { seen: 15, spread: 5.4 });      // (then further along the slope, wherever it is level enough)   // a second house: a hamlet
    around('shed', 10, 16, 1) || around('shed', 10, 40, 1, 300);
    around('stack', 7, 12, 2) || around('stack', 7, 20, 2, 120);
    if (hash(farm, 9) < 0.6) around('stack', 7, 13, 3);
  }
  // 2. the river: a tea shop near the ford, a water mill on the bank downstream, a suspension bridge further down
  const ford = river.ford, fi = !ford ? -1 : P.indexOf(ford) >= 0 ? P.indexOf(ford) : P.reduce((b, q, i) => (Math.hypot(q.x - ford.x, q.y - ford.y) < Math.hypot(P[b].x - ford.x, P[b].y - ford.y) ? i : b), 0);
  if (fi >= 0) { const b = bestSpot(fi, 'teashop', { offsets: [6, 9, 13, 18], riverMin: 18 }); if (b) add('teashop', b.x, b.y, faceRoad(b), b.f, { s: fi }); }
  for (const p of rv) {
    if (p.u < 90) continue;
    const k = rv.indexOf(p), a = rv[Math.max(0, k - 1)], c = rv[Math.min(rv.length - 1, k + 1)], tx = c.x - a.x, ty = c.y - a.y, tl = Math.hypot(tx, ty) || 1;
    let done = false;
    for (const sgn of [1, -1]) for (const off of [18, 20, 22, 24]) {
      if (done) break;
      const x = p.x - (ty / tl) * sgn * off, y = p.y + (tx / tl) * sgn * off, f = fits(x, y, FILL_KINDS.mill.r, FILL_KINDS.mill.spread, { riverMin: 5, riverMax: 28, flood: 0.3 });
      if (f) { add('mill', x, y, Math.atan2(ty, tx), f, { s: fi }); done = true; }
    }
    if (done) break;
  }
  for (const p of rv) {
    if (p.u < 260) continue;
    const k = rv.indexOf(p), a = rv[Math.max(0, k - 1)], c = rv[Math.min(rv.length - 1, k + 1)], tx = c.x - a.x, ty = c.y - a.y, tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl, half = 30;
    const A = [p.x + nx * half, p.y + ny * half], B = [p.x - nx * half, p.y - ny * half];
    const fa = fits(A[0], A[1], 2.5, 8, { riverMin: 0, flood: 0, water: false }), fb = fits(B[0], B[1], 2.5, 8, { riverMin: 0, flood: 0, water: false });
    if (!fa || !fb) continue;
    // the deck stays clear of every road part along its whole length
    let clear = true;
    for (let t = 0; t <= 1; t += 0.05) { const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
      for (const kk of near(x, y, 40)) { const q = P[kk]; if (Math.hypot(q.x - x, q.y - y) < Math.max(q.wallL ?? q.wall, q.wallR ?? q.wall) + 6) clear = false; } }
    if (!clear) continue;
    pieces.push({ kind: 'bridge', x: p.x, y: p.y, yaw: Math.atan2(ny, nx), r: half, a: A, b: B, footA: fa.lo, footB: fb.lo, level: p.level, s: fi });
    break;
  }
  // 3. the pass: a chorten near the top of the summit stretch and a mani wall along the road before it
  // (Dec 21) and the chautari, the porters' rest platform round a big tree: one on the pass, one on the climb out of
  // the river (CHAUTARI.at, m round the lap), the front facing the road
  for (const s0 of CHAUTARI.at) { const c = bestSpot(Math.round(s0), 'chautari', { offsets: [4, 6, 8, 11] }); if (c) add('chautari', c.x, c.y, faceRoad(c), c.f, { s: Math.round(s0), tree: true }); }
  if (STRETCHES.summit !== NOWHERE) {
    const [a, z] = STRETCHES.summit; let top = a; for (let i = a; i <= z; i++) if (P[i].h > P[top].h) top = i;
    const c = bestSpot(top, 'chorten', { offsets: [7, 10, 14] }); if (c) add('chorten', c.x, c.y, faceRoad(c), c.f, { s: top });
    const m = bestSpot(Math.max(a, top - 140), 'maniwall', { offsets: [6, 9, 12] }); if (m) add('maniwall', m.x, m.y, m.q.heading, m.f, { s: top - 140 });
  }
  // 4. goat sheds: one behind each run of goat pens
  {
    let i = 0;
    while (i < n) {
      for (const s of [1, -1]) {
        if ((s > 0 ? P[i].edgeL : P[i].edgeR) !== 'pen') continue;
        let j = i; while (j < n && (s > 0 ? P[j].edgeL : P[j].edgeR) === 'pen') j++;
        const mid = P[Math.floor((i + j) / 2)];
        for (const off of [3, 6, 9]) { const [x, y] = at(mid, s * (side(mid, s) + off + FILL_KINDS.goatshed.r)), f = fits(x, y, FILL_KINDS.goatshed.r, FILL_KINDS.goatshed.spread); if (f) { add('goatshed', x, y, mid.heading, f, { s: Math.floor((i + j) / 2) }); break; } }
        i = j;
      }
      i++;
    }
  }
  // 5. Dec 21: the city's gates, the markets behind the fences past them, and the village thinning out
  {
    const ends = [];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n];
      if (a.section === 'city' && b.section !== 'city') ends.push({ i, dir: 1 });        // leaving the city going forward
      if (a.section !== 'city' && b.section === 'city') ends.push({ i: (i + 1) % n, dir: -1 }); }
    for (const e of ends) {
      // the gate: a few metres inside the paving's end, across the road; its posts just past each wall line
      const gi = (e.i - e.dir * 7 + n) % n, q = P[gi], wl = q.wallL ?? q.wall, wr = q.wallR ?? q.wall;
      const [lx, ly] = at(q, wl + 0.55), [rx, ry] = at(q, -(wr + 0.55));
      const road = q.h, foot = Math.min(height(lx, ly), height(rx, ry), road) - 0.4;
      pieces.push({ kind: 'gate', x: q.x, y: q.y, yaw: q.heading, r: 0, wl: wl + 0.55, wr: wr + 0.55, top: road - 0.3, foot, s: gi, variant: ends.indexOf(e) });
      // the village: houses thinning out with the distance from the gate (none inside the city's 140 m rule here)
      let next = 6, k = 0;
      for (let d = 6; d < VILLAGE.reach; d += 3) {
        if (d < next) continue;
        const i = (e.i + e.dir * d + n * 4) % n, qq = P[i];
        if (qq.section === 'city') break;
        const share = d / VILLAGE.reach;
        for (const sd of [1, -1]) {
          if (hash(i, sd + 3) < share * 0.6) continue;                 // fewer as it goes on
          const hill = hash(i, sd + 9) < VILLAGE.hillShare;
          const offs = hill ? VILLAGE.offsets.slice(4) : VILLAGE.offsets.slice(0, 5);
          for (const off of offs) {
            const r = FILL_KINDS.cottage.r, [x, y] = at(qq, sd * (side(qq, sd) + off + r));
            const f = fits(x, y, r, hill ? 4.5 : FILL_KINDS.cottage.spread, { riverMin: 14, cityMin: 30 });
            if (!f) continue;
            const yaw = Math.atan2(qq.y - y, qq.x - x) + (hash(i, sd) - 0.5) * 0.5;
            add('cottage', x, y, yaw, f, { variant: (k++) % 4, s: i });
            break;
          }
        }
        next = d + VILLAGE.gap + (VILLAGE.gapFar - VILLAGE.gap) * share * share + hash(i, 1) * 14;
      }
    }
    // the market: stalls behind the fence, facing the road, in rows with gaps (fruit, vegetables, cloth, pots and
    // baskets, a tea and snack stall), on both sides
    for (const sp of SETPIECES.filter((x) => x.market)) {
      let k = 0;
      for (const sd of [1, -1]) {
        for (let s0 = sp.from + 8; s0 < sp.to - 5;) {
          const i = Math.round(s0) % n, qq = P[i], h0 = hash(i, sd + 21);
          const width = 3.0 + 0.8 * hash(i, sd + 5);
          if (h0 > 0.16) {
            const back = 2.4 + 0.6 * hash(i, sd + 7), [x, y] = at(qq, sd * (side(qq, sd) + back));
            let lo = Infinity, hi = -Infinity;
            for (let a = 0; a < 8; a++) { const hh = height(x + 1.7 * Math.cos(a * 0.785), y + 1.7 * Math.sin(a * 0.785)); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
            const roadOk = near(x, y, 50).every((kk) => { const q2 = P[kk]; return Math.hypot(q2.x - x, q2.y - y) - Math.max(q2.wallL ?? q2.wall, q2.wallR ?? q2.wall) - 1.6 > 0.4; });
            const room = !pieces.some((o) => o.kind !== 'gate' && Math.hypot(o.x - x, o.y - y) < o.r + (o.kind === 'stall' ? 1.7 : 2.2));
            if (hi - lo < 1.6 && !way.wet(x, y, 4) && roadOk && room) {
              const yaw = Math.atan2(qq.y - y, qq.x - x);
              pieces.push({ kind: 'stall', x, y, yaw, r: 1.6, foot: lo - 0.3, top: Math.max(hi, height(x, y)), width, variant: k % 5, cloth: Math.floor(hash(i, sd + 13) * 6), s: i });
              k++;
            }
          }
          s0 += width + 0.6 + (h0 < 0.3 ? 2.5 : 0);
        }
      }
    }
  }
  // 6. Dec 21: small houses on the mountainsides: above the rock walls on the uphill side and further out on the
  // valley side, every couple of hundred metres, on a ledge of gentler land (a hill village's scattered houses)
  {
    let k = 0, last = -1e9;
    for (let i = 0; i < n; i += 9) {
      const q = P[i]; if (q.section !== 'mountain' || i - last < MOUNTAIN_HOUSES.gap + 90 * hash(i, 41)) continue;
      let placed = false;
      for (const sd of hash(i, 43) < 0.5 ? [1, -1] : [-1, 1]) {
        const up = (sd > 0 ? q.edgeL : q.edgeR) === 'rock';
        for (const off of up ? MOUNTAIN_HOUSES.up : MOUNTAIN_HOUSES.down) {
          const r = FILL_KINDS.cottage.r, [x, y] = at(q, sd * (side(q, sd) + off + r));
          const f = fits(x, y, r, MOUNTAIN_HOUSES.spread, { riverMin: 14, ring: 9 });
          if (!f) continue;
          add('cottage', x, y, Math.atan2(q.y - y, q.x - x) + (hash(i, sd + 44) - 0.5) * 0.7, f, { variant: (k++) % 4, s: i });
          placed = true; break;
        }
        if (placed) break;
      }
      if (placed) last = i;
    }
  }
  for (const p of pieces) if (p.r && p.kind !== 'gate' && p.kind !== 'bridge') { let lo = Infinity; for (let a = 0; a < 16; a++) lo = Math.min(lo, height(p.x + p.r * 0.9 * Math.cos(a * Math.PI / 8), p.y + p.r * 0.9 * Math.sin(a * Math.PI / 8))); if (lo < p.foot) p.foot = lo - 0.3; }      // (a plinth always reaches the ground)
  return track.net ? pieces.filter((p) => p.kind === 'gate' || p.kind === 'bridge' || track.net.roadGap(p.x, p.y) > p.r + 1) : pieces;      // (nothing on or against the roads past the lap)
}
function within(i, [a, b]) { return i >= a && i <= b; }

// for the trees and stones (vegplace.js): nothing grows inside a piece (2 m round it)
export function fillLookup(pieces, pad = 2) {
  const cell = 16, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const p of pieces) {
    if (p.kind === 'gate') continue;
    const segs = p.kind === 'bridge' ? [p.a, p.b] : [[p.x, p.y]], r = p.kind === 'bridge' ? 4 : p.r + pad;
    for (const [x, y] of segs) for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((y - r) / cell); j <= Math.floor((y + r) / cell); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y, r]);
    }
  }
  return (x, y) => { for (const [cx, cy, r] of grid.get(key(Math.floor(x / cell), Math.floor(y / cell))) || []) if (Math.hypot(x - cx, y - cy) < r) return true; return false; };
}
