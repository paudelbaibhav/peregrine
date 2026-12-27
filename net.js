// The road network past the first lap (Dec 25 2026, "make it a real world"): every other road of the land, how they join, and which one the car is on.
// Plain maths, no three.js: the game, the physics tests and the tools all read the same roads.
//   the roads' lines and heights      worlds/<name>/roads.js, written by tools/world/make_net.py from the plan of them all
//   the lap itself                    track.js, as it always was. A car that never leaves it is driven by exactly the same numbers
// Each road here looks like a lap to the rest of the game (points, length, the same fields a point of the lap has), so the same code drives on it, draws it and lights it.
// Indexes: a point of the lap keeps its own number; the points of the other roads follow after it (road.base + i). The same numbers plus `net.over`
// mean "above it": on the hill over a tunnel or on the ground under a bridge.
import { makeRivers } from './rivers.js';
import { SURFACES, OPEN, locateOn } from './track.js';
import { makeProfile } from './ride.js';

// half: half the paved width (m), bank: the most it leans in a bend (degrees), flare: how much wider each side of its mouth is where it meets another road
// new asphalt is the lap's own; the median is the highway's strip of grass between two kerbs (half its width, and how high it stands)
export const ROAD_KIND = {
  highway: { half: 8.6, bank: 5, flare: 0, mark: 1, median: { half: 0.75, h: 0.11, ramp: 0.12 } },
  main: { half: 5, bank: 4.5, flare: 7, mark: 2 },
  street: { half: 4.6, bank: 1.5, flare: 5, mark: 2 },
  lane: { half: 3.4, bank: 4, flare: 5, mark: 3 },
  alley: { half: 2.6, bank: 1, flare: 3.4, mark: 0 },
  sand: { half: 4.5, bank: 3, flare: 5, mark: 4 },
  dirt: { half: 3.6, bank: 3, flare: 4, mark: 5 },
  track: { half: 4.2, bank: 3, flare: 5, mark: 6 },      // the stony jeep road of the dry north and the gorge
};
export const SHOULDER = 2.6;           // m past the paving where the ground takes over (track.js LAND.shoulder)
export const TUNNEL = { half: 9.7, wall: 9.7, rise: 7.4, side: 2.6, walk: { d: 8.75, h: 0.8 } };      // m: half its width at the road, the top of its vault, how high its white walls go; the raised walk on the left: where it begins, how high
export const DECK = { wall: 0.55 };     // m from a bridge's paving to its railing
const CELL = 32, RAD = Math.PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const unpack = (v) => { const o = new Float64Array(v.length); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; o[i] = s / 100; } return o; };

// the smooth curve through the control points (uniform cubic B-spline): five points to a control step, about a metre apart
function curve(C, closed) {
  const n = C.length, at = closed ? (i) => C[((i % n) + n) % n] : (i) => (i < 0 ? 2 * C[0] - C[1] : i >= n ? 2 * C[n - 1] - C[n - 2] : C[i]), out = [], K = 5;
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < K; k++) { const t = k / K, a = (1 - t) ** 3 / 6, b = (3 * t ** 3 - 6 * t * t + 4) / 6, c = (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, d = t ** 3 / 6; out.push(a * at(i - 1) + b * at(i) + c * at(i + 1) + d * at(i + 2)); }
  if (!closed) out.push(C[n - 1]); return out;
}
function smooth(arr, w, closed) { const n = arr.length, h = w >> 1; let o = arr; for (let pass = 0; pass < 2; pass++) { const s = o; o = new Array(n); for (let i = 0; i < n; i++) { let t = 0; for (let k = -h; k <= h; k++) t += s[closed ? (i + k + n) % n : clamp(i + k, 0, n - 1)]; o[i] = t / (2 * h + 1); } } return o; }

function makeRoad(d, base) {
  const K = ROAD_KIND[d.kind], X = curve(unpack(d.x), d.closed), Y = curve(unpack(d.y), d.closed), H = curve(unpack(d.h), d.closed), n = X.length, surf = SURFACES[d.surf] || SURFACES.asphalt;
  const R = { name: d.name, kind: d.kind, K, closed: d.closed, joins: d.joins, base, points: [], length: 0, mouths: [], river: null, home: null, isRoad: true, stops: (d.stops || []).map((i) => i * 5), open: !!d.open }, P = R.points;
  const go = d.closed ? (i) => ((i % n) + n) % n : (i) => clamp(i, 0, n - 1); let s = 0;
  for (let i = 0; i < n; i++) {
    const o = go(i - 1), q = go(i + 1), dx = X[q] - X[o], dy = Y[q] - Y[o], p = { x: X[i], y: Y[i], h: H[i], s, heading: Math.atan2(dy, dx), i };
    p.ds = i === n - 1 && !d.closed ? 1 : Math.hypot(X[go(i + 1)] - X[i], Y[go(i + 1)] - Y[i]); s += p.ds; P.push(p);
  }
  R.length = d.closed ? s : P[n - 1].s; R.wrap = d.closed;
  const turnOf = (a, b) => { let h = b - a; while (h > Math.PI) h -= 2 * Math.PI; while (h < -Math.PI) h += 2 * Math.PI; return h; };
  let k = P.map((p, i) => turnOf(P[go(i - 1)].heading, P[go(i + 1)].heading) / Math.max(1e-6, P[go(i - 1)].ds + p.ds));
  const ks = smooth(k, 21, d.closed), lean = smooth(ks.map((v) => Math.sign(v) * Math.min(K.bank, 330 * Math.abs(v)) * RAD), 31, d.closed);
  const part = (list, i) => list.find(([a, b]) => i >= a * 5 && i <= b * 5);
  P.forEach((p, i) => { Object.assign(p, { k: ks[i], kSmooth: ks[i], radius: Math.abs(ks[i]) < 1e-9 ? Infinity : 1 / Math.abs(ks[i]), bank: lean[i], turn: null, ford: false, water: 0, seg: 0, surface: d.surf, half: K.half, flare: d.kind === 'alley' ? 0.95 * sm(0.018, 0.042, Math.max(...[-6, -3, 0, 3, 6].map((o) => Math.abs(ks[clamp(i + o, 0, ks.length - 1)])))) : 0, mark: 1,
    section: H[i] > 1328 ? 'mountain' : 'river', grip: surf.grip, slip: surf.slip, slide: surf.slide, roll: surf.roll, rough: surf.rough, joints: surf.joints, ruts: surf.ruts, tunnel: !!part(d.tunnels, i), deck: part(d.decks, i) ? part(d.decks, i)[2] || 'pillars' : false, median: K.median ? 1 : 0 }); });
  // a hanging bridge is only one car wide: the road narrows on the way to it
  for (const [a, b, look] of d.decks) if (look === 'hanging') P.forEach((p, i) => { p.thin = Math.max(p.thin || 0, (K.half - 2.55) * sm(-30, -4, Math.min(i - a * 5, b * 5 - i))); });
  R.profile = makeProfile(Math.max(200, R.length), 11 + base % 97);
  return R;
}
// what follows from the finished heights and leans: slopes, widths, and where walls stand
function finish(R) {
  const P = R.points, n = P.length, go = R.closed ? (i) => ((i % n) + n) % n : (i) => clamp(i, 0, n - 1);
  P.forEach((p, i) => { const a = P[go(i - 1)], c = P[go(i + 1)], L = Math.max(0.5, (go(i - 1) === i ? 0 : a.ds) + (go(i + 1) === i ? 0 : p.ds)); p.grade = (c.h - a.h) / L; p.dbank = (c.bank - a.bank) / L; p.vcurv = i && i < n - 1 || R.closed ? (c.h - 2 * p.h + a.h) / (p.ds * p.ds) : 0; });
  const v = smooth(P.map((p) => p.vcurv), 9, R.closed);
  P.forEach((p, i) => { p.vcurv = v[i]; if (p.thin) p.flare = Math.max(0, p.flare) - p.thin; p.width = 2 * (p.half + p.flare); p.wall = p.width / 2 + SHOULDER; const w = p.tunnel ? TUNNEL.wall : p.deck ? p.half - (p.thin || 0) + DECK.wall : OPEN, kind = p.tunnel ? 'tunnel' : p.deck ? 'deck' : 'none';
    p.wallL = p.tunnel ? TUNNEL.walk.d : w; p.wallR = p.tunnel ? w - 0.35 : w; p.wallH = p.wallHL = p.wallHR = p.tunnel ? 9 : p.deck ? 1.1 : 0; p.edge = p.edgeL = p.edgeR = kind; p.yardL = p.yardR = 0; });
}

// called: what is shown to the player for a road's (or a river's) name, if it is not the name itself
export function makeNet(track, data, called = {}) {
  const lapN = track.points.length, roads = []; let count = lapN;
  for (const d of data) { const R = makeRoad(d, count); count += R.points.length; roads.push(R); }
  const byName = Object.fromEntries(roads.map((r) => [r.name, r])), all = [track, ...roads];
  track.base = 0; track.closed = true;
  // ---------------------------------------------------------------- where a road runs into another: its last metres lie in the other's own plane, and its mouth opens out
  const nearestOf = (M, x, y) => { let b = 0, bd = Infinity; M.points.forEach((p, i) => { const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < bd) { bd = q; b = i; } }); return b; };
  roads.forEach(finish);
  for (const R of roads) R.joins.forEach((name, end) => {
    if (!name) return; const M = name === 'today' ? track : byName[name]; if (!M) throw new Error(`${R.name} ends at "${name}", which is not built`);
    const P = R.points, n = P.length, i0 = end ? n - 1 : 0, dir = end ? -1 : 1; let hint = nearestOf(M, P[i0].x, P[i0].y); const at = hint;
    let clear = 0;                                                        // points from the end to where the road is off the other's paving
    const plane = (k) => {                                                 // the other road's plane under point k: height, slope along this road (away from the end), lean
      const p = P[i0 + dir * k], l = locateOn(M, p.x, p.y, hint, true); hint = l.a; const q = M.points[l.a], r = M.points[(l.a + 1) % M.points.length], mix = (key) => q[key] + (r[key] - q[key]) * l.f, hw = M === track ? mix('width') / 2 : mix('half'), tb = Math.tan(mix('bank')), g = mix('grade');
      const gx = g * l.tx + tb * l.ty, gy = g * l.ty - tb * l.tx, tx = Math.cos(p.heading) * dir, ty = Math.sin(p.heading) * dir;
      return { off: Math.abs(l.d) - hw, h: mix('h') - clamp(l.d, -hw - 8, hw + 8) * tb, along: gx * tx + gy * ty, bank: -Math.atan(-gx * Math.sin(p.heading) + gy * Math.cos(p.heading)) };
    };
    const pl = []; for (let k = 0; k < Math.min(n - 1, 60); k++) { pl.push(plane(k)); if (pl[k].off <= 0) clear = k; else if (pl[k].off > 3) break; }
    // on the other's paving and 2 m past it exactly in its plane; from there the difference in height and slope runs out over `run` metres
    const e = Math.min(pl.length - 1, clear + 2), pe = P[i0 + dir * e], slope = (P[i0 + dir * (e + 3)].h - P[i0 + dir * Math.max(0, e - 3)].h) / (6 * pe.ds), dh = pl[e].h - pe.h, dg = pl[e].along - slope, db = pl[e].bank - pe.bank, run = clamp(30 + 14 * Math.abs(dh) + 700 * Math.abs(dg), 36, 130);
    for (let k = 0; k <= e; k++) { const p = P[i0 + dir * k]; p.h = pl[k].h; p.bank = pl[k].bank; }
    for (let k = e + 1, u = 0; k < n && u < 1; k++) { u = (k - e) / run; const p = P[i0 + dir * k], v = 1 - u; if (u < 1) { p.h += dh * v * v * (1 + 2 * u) + dg * run * u * v * v; p.bank += db * (1 - sm(0, 0.7, u)); } }
    for (let k = 0; k < Math.min(n, clear + 12); k++) { const p = P[i0 + dir * k]; p.mark = Math.min(p.mark, sm(1.5, 9, k - clear)); }
    const pc = P[i0 + dir * clear], lc = locateOn(M, P[i0 + dir * Math.min(n - 1, clear + 10)].x, P[i0 + dir * Math.min(n - 1, clear + 10)].y, at, true), square = Math.abs(-Math.sin(pc.heading) * lc.tx + Math.cos(pc.heading) * lc.ty);      // (1: it meets the other square on, 0: it runs on along it)
    const K = R.K, flare = K.flare * square * square; for (let k = 0; k < Math.min(n, clear + 14); k++) { const u = clamp((k - clear) / 11, 0, 1), p = P[i0 + dir * k]; p.flare = Math.max(p.flare, flare * (1 - Math.sqrt(1 - (1 - u) ** 2))); }
    R.mouths.push({ end, to: M, at, clear, i: i0 + dir * clear, side: Math.sign(lc.d) || 1 }); (M.crossings ??= []).push({ i: at, by: R, end });
  });
  // the highway's strip is open where a road comes in
  for (const R of roads) if (R.K.median) for (const c of R.crossings || []) for (let k = -26; k <= 26; k++) { const p = R.points[(c.i + k + R.points.length) % R.points.length]; p.median = Math.min(p.median, sm(12, 13.2, Math.abs(k))); }
  // the strip goes out through the tunnel and over the bridges too, but not where its kerb would start as a step
  roads.forEach(finish);

  // ---------------------------------------------------------------- which roads are near a spot
  const xs = [Infinity, -Infinity, Infinity, -Infinity]; for (const R of all) for (const p of R.points) { xs[0] = Math.min(xs[0], p.x); xs[1] = Math.max(xs[1], p.x); xs[2] = Math.min(xs[2], p.y); xs[3] = Math.max(xs[3], p.y); }
  const X0 = Math.floor(xs[0] / CELL) - 24, Y0 = Math.floor(xs[2] / CELL) - 24, NX = Math.ceil(xs[1] / CELL) + 24 - X0, NY = Math.ceil(xs[3] / CELL) + 24 - Y0, cells = new Array(NX * NY).fill(null), REACH = 64;
  all.forEach((R, ri) => R.points.forEach((p, i) => { if (i % 4) return; const ci = Math.floor(p.x / CELL) - X0, cj = Math.floor(p.y / CELL) - Y0, m = Math.ceil(REACH / CELL);
    for (let a = ci - m; a <= ci + m; a++) for (let b = cj - m; b <= cj + m; b++) { const d = Math.hypot((a + X0 + 0.5) * CELL - p.x, (b + Y0 + 0.5) * CELL - p.y); if (d > REACH) continue; const c = cells[b * NX + a] ??= []; const s = c.find((q) => q.r === ri && Math.abs(q.last - i) <= 60); if (s) { s.last = i; if (d < s.d) { s.d = d; s.i = i; } } else c.push({ r: ri, i, d, last: i }); } }));
  for (const c of cells) if (c) for (let a = c.length - 1; a > 0; a--) { const R = all[c[a].r], twin = c.findIndex((q, b) => b < a && q.r === c[a].r && R.closed && Math.abs(q.i - c[a].i) > R.points.length - 120); if (twin >= 0) { if (c[a].d < c[twin].d) c[twin] = c[a]; c.splice(a, 1); } }
  // (a cell with no road near takes its neighbours' nearest one, outward)
  const open = []; for (let k = 0; k < cells.length; k++) if (cells[k]) open.push(k);
  for (let h = 0; h < open.length; h++) { const k = open[h], a = k % NX, b = (k - a) / NX; for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = a + da, y = b + db; if (x < 0 || y < 0 || x >= NX || y >= NY || cells[y * NX + x]) continue; const s = cells[k].reduce((p, q) => (q.d < p.d ? q : p)), R = all[s.r], p = R.points[s.i]; cells[y * NX + x] = [{ r: s.r, i: s.i, d: Math.hypot((x + X0 + 0.5) * CELL - p.x, (y + Y0 + 0.5) * CELL - p.y), last: s.i, far: true }]; open.push(y * NX + x); } }
  const cellAt = (x, y) => cells[clamp(Math.floor(y / CELL) - Y0, 0, NY - 1) * NX + clamp(Math.floor(x / CELL) - X0, 0, NX - 1)];

  const over = count;                                                      // (index + over: above a tunnel, or under a bridge)
  function roadOf(i) { i = i >= over ? i - over : i; if (i < lapN) return track; let k = roads.length - 1; while (roads[k].base > i) k--; return roads[k]; }
  const SPAN = 26;                                                          // points either side of the last place that count as "going on"
  function locate(x, y, hint) {
    const list = cellAt(x, y), above = hint >= over; let cur = null, ci = -1; if (hint >= 0) { cur = roadOf(hint); ci = (above ? hint - over : hint) - cur.base; }
    if (track.home && track.home.holds(x, y)) return locateOn(track, x, y, cur === track ? ci : -1);
    if (list.length === 1 && list[0].r === 0 && !list[0].far) return locateOn(track, x, y, cur === track ? ci : list[0].i);
    let best = null, bm = Infinity, other = null, om = Infinity;
    const take = (R, i, now) => {
      const l = locateOn(R, x, y, i, true), p = R.points[l.a], q = R.points[Math.min(l.a + 1, R.points.length - 1)] || p, half = R === track ? (p.width + (q.width - p.width) * l.f) / 2 : p.half + p.flare + (q.half + q.flare - p.half - p.flare) * l.f;
      let m = Math.abs(l.d) - half + (l.past > 0 ? l.past * 2 + 0.01 : 0) - (now ? 0.35 : 0), off = false;
      // in a tunnel or on a bridge only a car that drove in along the road is on it; any other is on the ground over or under it
      if (R !== track && (p.tunnel || p.deck)) { const lim = p.tunnel ? TUNNEL.wall : p.half + DECK.wall, n = R.points.length, gap = Math.abs(l.a - ci), going = now && !above && Math.min(gap, R.closed ? n - gap : gap) <= SPAN; if (!(hint < 0 ? Math.abs(l.d) < lim : going) || Math.abs(l.d) > lim + 1.5) { off = true; m = Math.max(m, 0) + 6; } }
      if (R !== track) l.road = R; l.off = off; l.gap = Math.abs(l.d) - half; if (m < bm) { other = best; om = bm; bm = m; best = l; } else if (m < om) { om = m; other = l; }
      l.i += R.base + (off ? over : 0);
    };
    // deep in a tunnel, or out on a bridge, there is no other road, whatever runs over or under it
    const inside = cur && cur !== track && !above ? ((p) => p && (p.tunnel || p.deck) && [-8, 8].every((k) => { const q = cur.points[ci + k]; return q && (q.tunnel || q.deck); }))(cur.points[ci]) : false;
    let seen = false;
    for (const s of list) { const R = all[s.r]; if (inside && R !== cur) continue; const n = R.points.length, gap = Math.abs(s.i - ci), now = R === cur && Math.min(gap, R.closed ? n - gap : gap) < 110; if (now) seen = true; take(R, now ? ci : s.i, now); }
    if (cur && !seen && !list[0].far) take(cur, ci, true);
    // in a mouth both roads are there: their surfaces run into each other over 3 m, so there is never a step from one to the other
    if (!best) return locate(x, y, -1);      // (jumped here from deep on a bridge, whose own points alone were looked at)
    if (other && !best.off && !other.off && om < 14) {
      const A = best.road || track, B = other.road || track, sub = (R, M, l) => R.isRoad && R.mouths.some((m) => m.to === M && (m.end ? R.points.length - 1 - l.a : l.a) < m.clear + 30);
      if (sub(A, B, best) && other.gap < (cur === B ? 0.6 : -0.3)) return other;                    // (on the bigger road's own paving it is always the bigger road)
      const big = sub(A, B, best) ? other : sub(B, A, other) ? best : null; if (big && big.gap < 5.2 && (big === other || big.gap > 0)) { const w = 1 - sm(0, 5, big.gap); const k = big === best ? (1 - w) * (other.past > 0 ? 0 : 1 - sm(0, 3, other.gap)) : w; if (k > 0) best.join = { l: other, w: k, flat: big === other && B !== track ? 1 - sm(0.3, 1, best.gap) : 0 }; }      // (flat: on the smaller road's paving the bigger one's lean runs on under it, not the bank beside it: a car sank a metre there where the bank is high)
    }
    return best;
  }
  // m from a spot to the nearest paving of the new roads (0 on it; the lap is not counted): what is planted, built or dug beside a road asks this. deep: metres it looks round at the most
  function roadGap(x, y, all2 = false) {
    let g = Infinity; for (const s of cellAt(x, y)) { if (s.r === 0 && !all2) continue; if (s.far) { g = Math.min(g, s.d - 30); continue; } const R = all[s.r], l = locateOn(R, x, y, s.i, true), p = R.points[l.a], far = Math.hypot(x - l.cx, y - l.cy); if (p.tunnel && R.points[l.a - 24] && R.points[l.a - 24].tunnel && R.points[l.a + 24] && R.points[l.a + 24].tunnel) continue; g = Math.min(g, l.past > 0.3 ? far : Math.max(0, far - (R === track ? p.width / 2 : p.half + p.flare))); }
    return g;
  }
  // m from a spot to one road's paving (below 0: on it)
  const near = (R, x, y) => { const s = cellAt(x, y).find((q) => all[q.r] === R && !q.far); if (!s) return Infinity; const l = locateOn(R, x, y, s.i, true), p = R.points[l.a]; if (l.past > 0.3) return Math.hypot(x - l.cx, y - l.cy); return Math.abs(l.d) - (R === track ? p.width / 2 : p.half + p.flare); };
  const at = (R, i, x, y) => { const n = R.points.length, l = locateOn(R, x, y, R.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1), true), p = R.points[l.a]; return { d: l.d, a: l.a, h: p.h - l.d * Math.tan(p.bank) }; };
  // how high the highway's strip stands under a wheel at (s, d)
  const strip = (p, d) => { const M = ROAD_KIND.highway.median; return M.h * p.median * (1 - sm(M.half - M.ramp, M.half, Math.abs(d))); };

  // ---------------------------------------------------------------- the lap's own edge line: open where a road leaves it
  for (const R of roads) for (const m of R.mouths) if (m.to === track) for (let k = -70; k <= 70; k++) { const p = track.points[(m.at + k + lapN) % lapN], side = m.side;
    let g = Infinity; const w = side > 0 ? p.wallL : p.wallR; for (const d of [p.width / 2 + 0.3, (p.width / 2 + w) / 2, w, w + 1.5]) g = Math.min(g, roadGap(p.x - Math.sin(p.heading) * side * d, p.y + Math.cos(p.heading) * side * d));
    if (g < 1.2) { if (side > 0) p.openL = true; else p.openR = true; }
  }
  const rivers = makeRivers(), wet = (x, y, more = 0.4) => { const w = rivers && rivers.at(x, y); return !!w && (track.ground ? w.level - track.ground.height(x, y) > -more : Math.abs(w.d) < w.river.P[w.i].half + 4); };      // (in a river of the wide land, or on its very edge)
  const mid = (R, f) => R.points[Math.floor((R.points.length - 1) * f)], names = roads.map((R) => { const p = mid(R, 0.5); R.title = called[R.name] || R.name; return { text: R.title, x: p.x, y: p.y + 60 }; }); if (rivers) for (const r of rivers.list) if (r.reach > 40) names.push({ text: called[r.name] || r.name, x: r.P[Math.floor(r.P.length * 0.62)].x, y: r.P[Math.floor(r.P.length * 0.62)].y, river: true });      // (what the big map writes beside them)
  for (const R of roads) for (let i = 0; i < R.points.length; i++) if (R.points[i].tunnel && !(R.points[i - 1] || {}).tunnel) { let j = i; while (R.points[j + 1] && R.points[j + 1].tunnel) j++; const p = R.points[(i + j) >> 1]; names.push({ text: 'Tunnel', x: p.x + 90, y: p.y }); }
  return { roads, byName, all, count, names, over, locate, roadOf, roadGap, near, at, wet, rivers, strip, cellAt, bounds: null, blocks: null };
}
