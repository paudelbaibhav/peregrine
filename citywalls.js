// The city's small walls (Dec 23, 2026): the compound walls that close the gaps between the houses, and the brick faces of the low
// platforms. Susheel: "the small walls are all the same, full new textured ... this single thin wall is just thin paper". They were one
// flat sheet with one small, clean brick picture (road.js 'compound'). Here each is built the way walls between old Newar houses are:
//   two skins of small fired bricks (21 x 10.5 x 5.5 cm) in mud mortar round a rubble core, 34 to 44 cm thick, often on a stone foot,
//   closed at the top against the rain by clay tiles, bricks on edge or lime, or by nothing any more, and then the bricks go one by one.
//   Rain takes the mud out of the joints and moss moves in, damp climbs from the street, lime plaster stays on in patches.
// Plain numbers, no three.js: housemat.js puts them into the houses' own blocks (their material, pictures and draw calls), the tests read
// them. The face stands on the wall line the car already meets (track.js wallOf): all thickness goes back from it, and nothing but a few
// fallen bricks lies in front of it, so what you hit is what you see and driving is as it was.
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const wallOf = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const wave = (x, seed) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hash(i + seed * 57.3) * (1 - u) + hash(i + 1 + seed * 57.3) * u) * 2 - 1; };   // slow, -1..1

export const CITYWALL = {
  brick: [0.21, 0.105, 0.055], joint: 0.012,      // m: an old Bhaktapur brick, long, deep, high, and its mud joint
  thick: [0.34, 0.44], height: [1.34, 2.02], foot: [0.24, 0.4],
  back: 0.022,                                    // m the bricks' face stands behind the wall line: room for what bulges
  stretch: 5.2,                                   // m: a longer wall was built (or rebuilt) in more than one go
  // how the top ends: gone (no coping left, bricks missing), tiles (a small clay roof), edge (bricks on edge across the wall), lime (a rounded lime cap)
  tops: { gone: 0.36, edge: 0.24, tiles: 0.22, lime: 0.18 },
};
// what a part is made of, for the houses' material (housemat.js, hsLook): z = 2 an old brick wall, z = 3 one plain piece, y's whole part says of what
export const PIECE = { brick: 0, mud: 1, lime: 2 };

// ---------------------------------------------------------------- where they stand
// plan: housePlan()'s result; kinds: roadPlan()'s { left, right }. Returns one entry a wall:
//   { side, run: [i0, len], s, line: [[x, y, z]...] (along the wall line, z = the street there), nrm: [[nx, ny]...] a stretch's way back from the
//     road, open: [start, end] (true: a free end, no house there), builds: [...] (what it is like, stretch by stretch), platform }
export function cityWalls(track, plan, kinds, seed = 31) {
  const P = track.points, n = P.length, out = [];
  const spot = (i, sgn) => { const q = P[((i % n) + n) % n], d = sgn * wallOf(q, sgn); return [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d, roadH(q, d)]; };
  const inFront = (x, y) => plan.houses.find((h) => { const dx = x - h.x, dy = y - h.y; if (dx * dx + dy * dy > 120) return false;
    const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx; return t > -0.45 && t < h.depth && Math.abs(u) < h.width / 2; });
  for (const sgn of [1, -1]) {
    const K = sgn > 0 ? kinds.left : kinds.right; let last = null;
    const start = K.findIndex((k, i) => k !== K[(i - 1 + n) % n]); if (start < 0) continue;
    for (let c = 0; c < n;) {
      const i0 = (start + c) % n, kind = K[i0]; let len = 1; while (len < n && K[(i0 + len) % n] === kind) len++;
      c += len;
      if (kind === 'compound' || kind === 'platform') last = one(sgn, K, kind, i0, len, last);
      // two houses side by side that don't quite meet: the plan counts whole metres, so 1 to 4 m stood open there, with a wall the car hits and nothing to see
      if (kind === 'none') for (let k = 1; k < len - 1; k++) {
        const open = (j) => { const o = P[(i0 + j) % n], o2 = P[(i0 + j + 1) % n]; if (sgn > 0 ? o.openL || o2.openL : o.openR || o2.openR) return false; const a = spot(i0 + j, sgn), b = spot(i0 + j + 1, sgn); let t = 0; for (let f = 0.05; f < 1; f += 0.1) if (!inFront(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)) t++; return t * 0.1 * Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.12; };
        if (!open(k)) continue;
        let m = 1; while (k + m < len - 1 && open(k + m)) m++;
        if (k + m < len - 1) last = one(sgn, K, 'compound', i0 + k, m, last);
        k += m;
      }
    }
  }
  return out.sort((a, b) => b.side - a.side || a.run[0] - b.run[0]);

  function one(sgn, K, kind, i0, len, last) {
    const line = []; for (let k = 0; k <= len; k++) line.push(spot(i0 + k, sgn));
    // on to the house at each end, however far it stands (its side, not the nearest metre mark): no slit to look through
    const reach = (from, dir) => {
      const add = []; let a = spot(from, sgn), i = from;
      for (let k = 0; k < 3; k++) {
        const b = spot(i + dir, sgn), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        for (let t = 0; t <= L; t += 0.02) { const f = t / L, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, h = inFront(x, y);
          if (h) { const g = Math.min(1, (t + 0.14) / L); return { add: [...add, [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g]], house: h }; } }
        i += dir; if (k === 2 || (K[((i % n) + n) % n] !== 'none' && !(K[((i % n) + n) % n] === 'fence' && K[(((i + dir) % n) + n) % n] !== 'fence'))) break;
        add.push(b); a = b;
      }
      return { add: [], house: null };
    };
    let A = { add: [], house: null }, B = A;
    if (kind === 'compound') {
      A = reach(i0, -1); B = reach(i0 + len, 1);
      // the last point may already lie inside the next house: cut the line back to its side
      while (line.length > 2 && inFront(...line[line.length - 2])) line.pop(); while (line.length > 2 && inFront(...line[1])) line.shift();
      line.unshift(...A.add.reverse()); line.push(...B.add);
      for (const e of [0, 1]) { const a = e ? line.length - 2 : 1, b = e ? line.length - 1 : 0, p = line[a], q = line[b], h = inFront(...q); if (!h || inFront(...p)) continue;
        for (let f = 0; f <= 1; f += 0.01) { const m = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * f); if (inFront(...m)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, g = Math.min(1, f + 0.14 / L); line[b] = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * g); break; } } }
    }
    const pts = line.filter((p, k) => k === 0 || Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) > 0.03);
    if (pts.length < 2) return last;
    const w = { side: sgn, run: [i0 % n, len], s: P[i0 % n].s, line: pts, open: [!A.house, !B.house], platform: kind === 'platform' };
    w.length = pts.reduce((a, p, k) => a + (k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0);
    const R = rng(seed + i0 * 7 + (sgn > 0 ? 0 : 5000)), T = CITYWALL, near = [A.house, B.house].filter(Boolean);
    const count = w.platform ? 1 : Math.max(1, Math.round(w.length / T.stretch)); w.builds = [];
    for (let k = 0; k < count; k++) {
      const by = near.length ? near[k < count / 2 ? 0 : near.length - 1] : null;      // built like the house it leans on
      let r = R(), top = 'gone'; const odds = Object.entries(T.tops).filter(([o]) => o !== last && !(o === 'tiles' && w.length < 1.7)), sum = odds.reduce((a, o) => a + o[1], 0); r *= sum;
      for (const [o, p] of odds) { if (r < p) { top = o; break; } r -= p; }
      last = top;
      const plastered = by && /plaster/.test(by.wall), layer = by && by.wall === 'brick' && R() < 0.55 ? 'brick' : 'brick_old';
      w.builds.push({ top, layer, tint: by && !plastered ? by.tint : R(), height: T.height[0] + (T.height[1] - T.height[0]) * (0.15 + 0.85 * R()) * (w.length < 2 ? 0.85 : 1), thick: T.thick[0] + (T.thick[1] - T.thick[0]) * R(),
        foot: R() < 0.45 ? T.foot[0] + (T.foot[1] - T.foot[0]) * R() : 0, plaster: top === 'lime' ? 0.45 + 0.35 * R() : plastered ? 0.25 + 0.4 * R() : R() < 0.4 ? 0.12 + 0.25 * R() : 0,
        moss: 0.25 + 0.75 * R(), roof: ['roof_brown', 'roof_red', 'roof_red2'][Math.floor(R() * 3)], lean: 0.012 + 0.03 * R(), seed: Math.floor(R() * 1e6) });
    }
    out.push(w);
    return last;
  }
}

// the same walls across the ways left open between two houses of the alleys (galli.js): gaps: [{ x, y, nx, ny: back from the lane, width, base, rise }]
export function gapWalls(gaps = [], seed = 77) {
  const T = CITYWALL, tops = Object.keys(T.tops); return gaps.map((g, k) => { const R = rng(seed + k * 13), tx = g.ny, ty = -g.nx, w = g.width / 2 + 0.12, line = [[g.x - tx * w, g.y - ty * w, g.base], [g.x + tx * w, g.y + ty * w, g.base]], count = Math.max(1, Math.round(g.width / T.stretch));
    return { side: 1, run: [0, 1], s: k, line, open: [false, false], platform: false, length: 2 * w, builds: Array.from({ length: count }, () => ({ top: tops[Math.floor(R() * tops.length)], layer: R() < 0.4 ? 'brick' : 'brick_old', tint: R(), height: T.height[0] + (T.height[1] - T.height[0]) * (0.4 + 0.6 * R()) + g.rise, thick: T.thick[0] + (T.thick[1] - T.thick[0]) * R(),
      foot: R() < 0.45 ? T.foot[0] : 0, plaster: R() < 0.4 ? 0.15 + 0.4 * R() : 0, moss: 0.4 + 0.6 * R(), roof: ['roof_brown', 'roof_red', 'roof_red2'][Math.floor(R() * 3)], lean: 0.012 + 0.03 * R(), seed: Math.floor(R() * 1e6) })) }; });
}

// ---------------------------------------------------------------- how one is built
// L: the houses' picture layers by name (housemat.js). base: the height three.js counts from. far: seen from afar, the shape alone.
// Returns { pos, nrm, uv, look, idx } in the world's own axes (x east, y up, z = -north).
export function wallMesh(w, L, base, far = false) {
  const pos = [], nrm = [], uv = [], look = [], idx = [], T = CITYWALL, layer = (name) => L.indexOf(name), rough = layer('plaster_rough');
  const line = w.line, m = line.length, at = [0]; for (let k = 1; k < m; k++) at.push(at[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
  const N = []; for (let k = 0; k < m - 1; k++) { const dx = line[k + 1][0] - line[k][0], dy = line[k + 1][1] - line[k][1], l = Math.hypot(dx, dy) || 1; N.push([-dy / l * w.side, dx / l * w.side]); }   // (the line runs with the lap: left of it is back from the road on the left side)
  const mitre = line.map((p, k) => { const a = N[Math.max(0, k - 1)], b = N[Math.min(m - 2, k)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1, c = Math.max(0.55, (x * a[0] + y * a[1]) / l); return [x / l / c, y / l / c]; });
  const seg = (a) => { let k = 0; while (k < m - 2 && at[k + 1] < a) k++; return k; };
  // a spot a metres along, o back from the wall line, y over the street
  const put = (a, o, y) => { const k = seg(a), f = (a - at[k]) / (at[k + 1] - at[k] || 1), p = line[k], q = line[k + 1], g = mitre[k], h = mitre[k + 1];
    return [p[0] + (q[0] - p[0]) * f + (g[0] + (h[0] - g[0]) * f) * o, y + p[2] + (q[2] - p[2]) * f - base, -(p[1] + (q[1] - p[1]) * f + (g[1] + (h[1] - g[1]) * f) * o)]; };
  const quad = (A, B, C, D, n, UV, K) => {        // A B C D round the edge, n roughly the way it faces, K four looks or one
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], u2 = [C[0] - B[0], C[1] - B[1], C[2] - B[2]];
    let x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x);
    if (l < 1e-9) { x = [u[1] * u2[2] - u[2] * u2[1], u[2] * u2[0] - u[0] * u2[2], u[0] * u2[1] - u[1] * u2[0]]; l = Math.hypot(...x); if (l < 1e-9) return; }
    const s = x[0] * n[0] + x[1] * n[1] + x[2] * n[2] < 0 ? -1 : 1, b = pos.length / 3; x = x.map((e) => e / l * s);
    [A, B, C, D].forEach((p, k) => { pos.push(...p); nrm.push(...x); uv.push(...UV[k]); look.push(...(K[0].length ? K[k] : K)); });
    if (s > 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const way = (a) => { const k = N[seg(a)]; return [k[0], 0, -k[1]]; }, neg = (v) => v.map((e) => -e);
  // one loose brick: centre (a, o, y), its size along, back and up, turned and tipped a little, its corners knocked about
  const brick = (R, a, o, y, [la, lo, ly], { yaw = 0, tip = 0, roll = 0, of = PIECE.brick, chip = 0.3, shade = R(), below = false, top = 0.05 } = {}) => {
    const k = seg(a), t = [N[k][1] * w.side, -N[k][0] * w.side], c = put(a, o, y, k), T3 = [t[0], 0, -t[1]], B3 = [N[k][0], 0, -N[k][1]], cy = Math.cos(yaw), sy = Math.sin(yaw);
    const X = T3.map((e, i) => e * cy + B3[i] * sy), Z = T3.map((e, i) => -e * sy + B3[i] * cy), broken = R() < chip ? Math.floor(R() * 4) : -1, v = [];
    for (let i = 0; i < 8; i++) { const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1, up = i & 4 ? 1 : -1; let x = sx * la / 2 + (R() - 0.5) * 0.007, z = sz * lo / 2 + (R() - 0.5) * 0.007, h = up * ly / 2 + (R() - 0.5) * 0.006;
      if (up > 0 && (i & 3) === broken) { x -= sx * (0.012 + 0.035 * R()); z -= sz * (0.008 + 0.02 * R()); h -= 0.01 + 0.02 * R(); }
      h += x * tip + z * roll; v.push([c[0] + X[0] * x + Z[0] * z, c[1] + h, c[2] + X[2] * x + Z[2] * z]); }
    const g = R() * 5, lk = [rough, of + 0.02 + 0.96 * shade, 3, top], up = [0, 1, 0], face = (p, q, r, s, n, du, dv) => quad(v[p], v[q], v[r], v[s], n, [[g, g], [g + du, g], [g + du, g + dv], [g, g + dv]], lk);
    face(4, 5, 7, 6, up, la, lo); face(0, 1, 5, 4, neg(Z), la, ly); face(2, 3, 7, 6, Z, la, ly); face(0, 2, 6, 4, neg(X), lo, ly); face(1, 3, 7, 5, X, lo, ly); if (below) face(0, 1, 3, 2, [0, -1, 0], la, lo);
  };
  if (w.platform) { platformFace(); return { pos, nrm, uv, look, idx }; }

  // stretches: from corner to corner of the line, and from one builder to the next
  const cuts = new Set([0, at[m - 1]]); for (let k = 1; k < m - 1; k++) if (N[k][0] * N[k - 1][0] + N[k][1] * N[k - 1][1] < 0.93) cuts.add(at[k]);
  const each = at[m - 1] / w.builds.length; for (let k = 1; k < w.builds.length; k++) { const a = k * each; if (![...cuts].some((c) => Math.abs(c - a) < 1)) cuts.add(a); }
  const ends = [...cuts].sort((a, b) => a - b);
  for (let e = 0; e < ends.length - 1; e++) stretch(ends[e], ends[e + 1], w.builds[Math.min(w.builds.length - 1, Math.floor((ends[e] + ends[e + 1]) / 2 / each))], e, e === 0 ? w.open[0] : null, e === ends.length - 2 ? w.open[1] : null);
  return { pos, nrm, uv, look, idx };

  function stretch(a0, a1, b, e, open0, open1) {
    const R = rng(b.seed + e * 911), len = a1 - a0, [bl, bd, bh] = T.brick, course = bh + T.joint, th = b.thick, gone = b.top === 'gone';
    const cols = Math.max(1, Math.round(len / (far ? 1.1 : bl + T.joint))), cw = len / cols, H0 = b.height + (e % 2 ? -0.09 * R() : 0);
    // where the top has fallen in: a dip or two, deepest in the middle
    const dips = gone ? Array.from({ length: 1 + (len > 3 ? 1 : 0) }, () => ({ a: a0 + len * (0.15 + 0.7 * R()), w: (0.7 + 0.8 * R()) * Math.min(1, len / 3), d: Math.min(0.62, H0 - 1.0) * (0.35 + 0.65 * R()) })) : [];
    const sag = (a) => 0.03 * wave(a * 0.55, b.seed % 97) + 0.012 * wave(a * 1.9, b.seed % 89);
    const topAt = (a) => { let h = H0 + sag(a); for (const d of dips) h -= d.d * (1 - smooth(0.25, 1, Math.abs(a - d.a) / d.w)); return gone ? Math.round(h / course) * course : h; };
    const heights = Array.from({ length: cols }, (_, k) => topAt(a0 + (k + 0.5) * cw) - (gone && !far && R() < 0.16 ? course : 0));
    for (let r = 0; r < 12 && gone; r++) for (let c = 0; c < cols; c++) for (const o of [c - 1, c + 1]) if (o >= 0 && o < cols && heights[o] - heights[c] > 2.2 * course) heights[c] = heights[o] - 2 * course;      // (it steps down by a brick or two at a time: mud holds no tower up)
    // the face: set back behind the foot's edge, leaning a little away from the street, never flat, never over the wall line
    const foot = b.foot, back = (a, y) => T.back + (y > foot + 0.001 && foot ? 0.03 : 0) + b.lean * clamp(y / 1.6, 0, 1.3) + 0.011 * (1 + wave(a * 1.1 + y * 0.7, b.seed % 71)) + 0.007 * (1 + wave(a * 3.1 - y * 2.3, b.seed % 53));
    const code = Math.round(b.plaster * 7) + 8 * Math.round(b.moss * 7) + clamp(b.tint, 0.01, 0.98), wl = layer(b.layer), stone = layer('stone');
    const lookAt = (y, h) => [wl, code, 2, clamp((h - y) / 5, 0, 0.45)], ua = (a) => a + (b.seed % 13) * 0.37;
    // bricks missing from the face: one, or two in a step, deeper than the joints
    const holes = []; if (!far) for (let k = 0, want = len < 1.2 || b.plaster > 0.3 ? 0 : Math.round(R() * Math.min(1.6, len * 0.5) + (gone ? 0.6 : 0)); k < want; k++) { const c = Math.floor(R() * cols), y = foot + 0.12 + Math.round(R() * (heights[c] - foot - 0.5) / course) * course; if (y + 0.2 < heights[c] && !holes.some((h) => Math.abs(h.y - y) < 0.2)) holes.push({ c, y, d: 0.06 + 0.06 * R(), h: course * (R() < 0.3 ? 2 : 1) - 0.006 }); }
    const low = Math.min(...heights), rows = new Set([-0.35]); if (foot) rows.add(foot);
    for (let y = foot ? foot + 0.4 : 0.35; y < low - 0.2; y += far ? 9 : 0.42) rows.add(y); for (const h of holes) { rows.add(h.y); rows.add(h.y + h.h); }
    const Y = [...rows].filter((y) => y < low - 0.03).sort((p, q) => p - q);
    for (let c = 0; c < cols; c++) {
      const p = a0 + c * cw, q = p + cw, mid = (p + q) / 2, k = seg(mid), h = heights[c], front = neg(way(mid)), rear = way(mid), ys = [...Y, h];
      const P = (a, o, y) => put(a, o, y, k);
      for (let r = 0; r < ys.length - 1; r++) {
        const y0 = ys[r], y1 = ys[r + 1], isFoot = foot && y1 <= foot + 0.001, lk = (y) => (isFoot ? [stone, b.tint, 0, 0] : lookAt(y, h)), e0 = y0 + (y0 === foot && foot ? 0.0011 : 0);
        const hole = holes.find((g) => g.c === c && Math.abs(g.y - y0) < 1e-6);
        if (hole) {
          const o = back(mid, y0), i = o + hole.d, sh = [rough, PIECE.brick + 0.12, 3, 0.2], mud = [rough, PIECE.mud + 0.2, 3, 0.2], g = [[0, 0], [cw, 0], [cw, hole.d], [0, hole.d]], s = 0.006;
          quad(P(p - s, i, y0 - s), P(q + s, i, y0 - s), P(q + s, i, y1 + s), P(p - s, i, y1 + s), front, [[ua(p), y0], [ua(q), y0], [ua(q), y1], [ua(p), y1]], mud);
          quad(P(p, back(p, y0), y0), P(q, back(q, y0), y0), P(q - s, i, y0), P(p + s, i, y0), [0, 1, 0], g, sh); quad(P(p, back(p, y1), y1), P(q, back(q, y1), y1), P(q - s, i, y1), P(p + s, i, y1), [0, -1, 0], g, sh);
          const t = [N[k][1] * w.side, 0, N[k][0] * w.side];
          quad(P(p, back(p, y0), y0), P(p + s, i, y0), P(p + s, i, y1), P(p, back(p, y1), y1), t, g, sh); quad(P(q, back(q, y0), y0), P(q - s, i, y0), P(q - s, i, y1), P(q, back(q, y1), y1), neg(t), g, sh);
          if (R() < 0.6) brick(R, p + cw * (R() < 0.5 ? 0.25 : 0.75), o + 0.045 + 0.03, y0 + bh / 2, [cw * 0.5, 0.06, bh], { yaw: (R() - 0.5) * 0.5, chip: 1, top: 0.2, shade: 0.3 * R() });      // half of the brick is still in there
          continue;
        }
        quad(P(p, isFoot ? T.back * 0.4 : back(p, e0), y0), P(q, isFoot ? T.back * 0.4 : back(q, e0), y0), P(q, isFoot ? T.back * 0.4 : back(q, y1), y1), P(p, isFoot ? T.back * 0.4 : back(p, y1), y1), front,
          [[ua(p), y0], [ua(q), y0], [ua(q), y1], [ua(p), y1]], [lk(y0), lk(y0), lk(y1), lk(y1)]);
        if (isFoot) quad(P(p, T.back * 0.4, y1), P(q, T.back * 0.4, y1), P(q, back(q, y1 + 0.002), y1), P(p, back(p, y1 + 0.002), y1), [0, 1, 0], [[ua(p), 0], [ua(q), 0], [ua(q), 0.06], [ua(p), 0.06]], [stone, b.tint, 0, 0]);
      }
      // its back, its top (mud and rubble between the two skins), and the step to the next column
      const mudTop = [rough, PIECE.mud + 0.3 + 0.4 * hash(c + b.seed), 3, 0.02], rk = (y) => lookAt(y, h);
      quad(P(p, th, -0.6), P(q, th, -0.6), P(q, th - 0.01, h), P(p, th - 0.01, h), rear, [[ua(p), -0.6], [ua(q), -0.6], [ua(q), h], [ua(p), h]], [rk(-0.6), rk(-0.6), rk(h), rk(h)]);
      quad(P(p, back(p, h), h), P(q, back(q, h), h), P(q, th - 0.01, h), P(p, th - 0.01, h), [0, 1, 0], [[ua(p), 0], [ua(q), 0], [ua(q), th], [ua(p), th]], mudTop);
      if (c < cols - 1 && Math.abs(heights[c + 1] - h) > 0.004) { const lo = Math.min(h, heights[c + 1]), hi = Math.max(h, heights[c + 1]), t = [N[k][1] * w.side, 0, N[k][0] * w.side];
        quad(P(q, back(q, lo), lo), P(q, th - 0.01, lo), P(q, th - 0.01, hi), P(q, back(q, hi), hi), h > heights[c + 1] ? t : neg(t), [[0, lo], [th, lo], [th, hi], [0, hi]], lookAt(hi, hi)); }
    }
    // both ends, closed: free ends show how thick it is
    for (const [a, c, s] of [[a0, 0, -1], [a1, cols - 1, 1]]) { const k = seg(clamp(a - s * 0.01, 0, at[m - 1])), h = heights[c], t = [N[k][1] * w.side * s, 0, N[k][0] * w.side * s];
      quad(put(a, back(a, 0), -0.35, k), put(a, th, -0.35, k), put(a, th - 0.01, h, k), put(a, back(a, h), h, k), t, [[0, -0.35], [th, -0.35], [th, h], [0, h]], [lookAt(-0.35, h), lookAt(-0.35, h), lookAt(h, h), lookAt(h, h)]); }

    const lk1 = (name) => [layer(name), b.tint, 0, 1];
    if (far) { if (b.top === 'tiles') tiles(1.1); else if (b.top === 'lime') lime(1.1); return; }
    if (gone) {
      // what is left of the top: single bricks along both skins, some gone, some loose, here and there one more course
      const there = [0, 1].map(() => Array.from({ length: cols }, () => R() > 0.13));
      for (let lift = 0; lift < 2; lift++) for (const s of [0, 1]) for (let c = 0; c < cols; c++) {
        const h = heights[c]; if (!there[s][c] || (lift && (c + 1 >= cols || !there[s][c + 1] || heights[c + 1] !== h || R() > 0.34))) continue;      // (a second course lies on two bricks)
        const a = a0 + (c + 0.5 + lift * 0.5 + (R() - 0.5) * 0.08) * cw, loose = R() < 0.14, o = s ? th - 0.02 - bd / 2 : back(a, h) + bd / 2 + 0.004 + 0.02 * R() * R(), l = R() < 0.18 ? bl * (0.45 + 0.3 * R()) : bl;
        brick(R, a, o + (loose && !s ? 0.02 : 0), h + bh / 2 + 0.002 + lift * course, [l, bd * (0.92 + 0.1 * R()), bh], { yaw: (R() - 0.5) * (loose ? 0.3 : 0.05), tip: (R() - 0.5) * (loose ? 0.08 : 0.025), chip: 0.5 });
        if (!lift && !s && R() < 0.4) brick(R, a, th / 2 + (R() - 0.5) * 0.05, h + 0.012, [bl * (0.4 + 0.5 * R()), bd * 0.9, bh * 0.8], { yaw: R() * 3, tip: (R() - 0.5) * 0.3, of: R() < 0.5 ? PIECE.mud : PIECE.brick });   // rubble in the core
      }
      // and what fell lies at its foot, close in, where no wheel comes
      for (const d of dips) for (let k = 0, c = Math.round(1 + 3.4 * R()); k < c; k++) { const flat = R() < 0.75, a = clamp(d.a + (R() - 0.5) * 1.1, a0 + 0.15, a1 - 0.15); brick(R, a, -0.075 - 0.13 * R(), flat ? bh / 2 : bd / 2 - 0.01, [bl * (R() < 0.45 ? 0.55 : 1), flat ? bd : bh, flat ? bh : bd], { yaw: (R() - 0.5) * 1.3, tip: (R() - 0.5) * 0.1, chip: 0.8 }); }
    } else if (b.top === 'edge') {
      // two courses stepped out, then bricks on edge across the wall, shoulder to shoulder, a few gone
      const pitch = bh + 0.008, k = Math.floor(len / pitch), deep = (th + 0.03) / 2;
      for (let c = 0; c < cols; c++) for (const s of [0, 1]) { const a = a0 + (c + 0.5) * cw; brick(R, a, s ? th + 0.012 - bd / 2 : bd / 2 + 0.006, topAt(a) + bh / 2, [cw - 0.008, bd, bh], { yaw: (R() - 0.5) * 0.02, below: true }); }
      for (let c = 0; c < k; c++) { const a = a0 + (c + 0.5) * len / k, h = topAt(a) + bh + 0.004; if (R() < 0.05) continue; const lean = (R() - 0.5) * 0.09;
        for (const s of [0, 1]) if (R() > 0.03) brick(R, a, 0.002 + deep / 2 + s * deep, h + 0.05, [bh * (0.93 + 0.09 * R()), deep - 0.006, 0.098 + 0.008 * R()], { yaw: (R() - 0.5) * 0.05, tip: lean, chip: 0.35 }); }
    } else if (b.top === 'tiles') { for (let c = 0; c < cols; c++) for (const s of [0, 1]) { const a = a0 + (c + 0.5) * cw; brick(R, a, s ? th + 0.01 - bd / 2 : bd / 2 + 0.008, topAt(a) + bh / 2, [cw - 0.008, bd, bh], { yaw: (R() - 0.5) * 0.02, below: true }); } tiles(0.13); }
    else lime(0.3);
    // bricks put back in later, or standing proud where their neighbours wore away
    for (let k = 0, c = b.plaster > 0.05 ? 0 : Math.round(len * 0.7 * R()); k < c; k++) { const i = Math.floor(R() * cols), a = a0 + (i + 0.5) * cw, y = foot + 0.1 + Math.floor(R() * (heights[i] - foot - 0.3) / course) * course; if (heights[i] - y < 0.2 || holes.some((g) => g.c === i && Math.abs(g.y - y) < 0.2)) continue; brick(R, a, back(a, y) + 0.05 - 0.009, y + bh / 2, [bl, 0.1, bh], { yaw: (R() - 0.5) * 0.02, chip: 0.2, top: clamp((heights[i] - y) / 5, 0, 0.45) }); }

    // a little roof of clay tiles, one row down each side, ends uneven, one or two slipped or gone
    function tiles(step) {
      const c = Math.max(1, Math.round(len / step)), d = len / c, rise = 0.15, over = 0.0, rl = lk1(b.roof), t0 = far ? 0 : bh;
      for (let i = 0; i < c; i++) { const p = a0 + i * d, q = p + d, k = seg((p + q) / 2), h = topAt((p + q) / 2) + t0 + 0.004 + (far ? 0 : 0.012 * (i % 2) + 0.008 * R()), n = N[k], mid = th / 2, r = h + rise;
        for (const s of [0, 1]) { const slip = !far && R() < 0.06 ? 0.04 + 0.04 * R() : 0; if (!far && R() < 0.035) continue;
          const eave = s ? th + 0.05 - slip * -1 : over + 0.002 + (far ? 0 : 0.014 * R()), y0 = h - (s ? slip * 0.5 : 0), out = s ? [n[0], 1.2, -n[1]] : [-n[0], 1.2, n[1]], tk = 0.018;
          const A = put(p + (far ? 0 : 0.003), eave, y0 + tk, k), B = put(q - (far ? 0 : 0.003), eave, y0 + tk, k), C = put(q, mid, r + tk, k), D = put(p, mid, r + tk, k), run = Math.hypot(mid, rise), g = (b.seed % 7) * 0.3;
          quad(A, B, C, D, out, [[g + p, g], [g + q, g], [g + q, g + run], [g + p, g + run]], rl);
          quad(put(p, eave, y0 - 0.028, k), put(q, eave, y0 - 0.028, k), B, A, s ? [n[0], 0, -n[1]] : [-n[0], 0, n[1]], [[0, 0], [d, 0], [d, tk], [0, tk]], [rough, PIECE.brick + 0.3 + 0.4 * R(), 3, 0.03]); }
        // the mud they lie in: shut under every joint and missing tile
        { const ha = topAt(p) + t0 - 0.004, hb = topAt(q) + t0 - 0.004, mud = [rough, PIECE.mud + 0.25, 3, 0.03], u = [[ua(p), 0], [ua(q), 0], [ua(q), 0.25], [ua(p), 0.25]]; if (!far) for (const s of [0, 1]) quad(put(p, s ? th + 0.02 : 0.03, ha), put(q, s ? th + 0.02 : 0.03, hb), put(q, mid, hb + rise), put(p, mid, ha + rise), s ? [n[0], 1.2, -n[1]] : [-n[0], 1.2, n[1]], u, mud); }
        // the ridge: a half round tile in mud
        if (!far) brick(R, (p + q) / 2, mid, r + 0.008, [d * 0.995, 0.085, 0.078], { tip: (R() - 0.5) * 0.05, chip: 0.15 }); }
      for (const [a, s] of [[a0, -1], [a1, 1]]) { const k = seg(clamp(a - s * 0.01, 0, at[m - 1])), h = topAt(a) + t0, t = [N[k][1] * w.side * s, 0, N[k][0] * w.side * s]; quad(put(a, 0.01, h, k), put(a, th / 2, h + rise, k), put(a, th / 2, h + rise, k), put(a, th + 0.04, h, k), t, [[0, 0], [th / 2, rise], [th / 2, rise], [th, 0]], [rough, PIECE.mud + 0.4, 3, 0.03]); }
    }
    // a cap of lime, rounded by hand, cracked off here and there down to the bricks
    function lime(step) {
      const c = Math.max(1, Math.round(len / step)), d = len / c, shape = [[0.004, -0.034], [0.012, 0.05], [th * 0.28, 0.098], [th * 0.68, 0.1], [th + 0.0, 0.05], [th + 0.012, -0.034]], ok = (k) => !far && hash(k + b.seed) < 0.12;
      const yAt = (a, j) => topAt(a) + shape[j][1] * (1 + 0.14 * wave(a * 2.2 + j, b.seed % 41)), oAt = (a, j) => Math.max(0.002, shape[j][0] + 0.006 * wave(a * 3.1 + j * 7, b.seed % 43));
      for (let i = 0; i < c; i++) { if (ok(i)) { for (let x = 0; x < 2; x++) brick(R, a0 + (i + 0.3 + 0.45 * x) * d, 0.02 + bd / 2 + 0.02 * R(), topAt(a0 + (i + 0.5) * d) + bh / 2, [Math.min(bl, d * 0.6), bd, bh], { yaw: (R() - 0.5) * 0.1, chip: 0.6 }); continue; }
        const p = a0 + i * d, q = p + d, k = seg((p + q) / 2); for (let j = 0; j < shape.length - 1; j++) { const n = N[k], f = (shape[j][0] + shape[j + 1][0]) / 2 - th / 2, up = [n[0] * f * 6, 1, -n[1] * f * 6], lk = [rough, PIECE.lime + 0.5, 3, 0.01 + 0.004 * Math.abs(j - 2)];
          quad(put(p, oAt(p, j), yAt(p, j), k), put(q, oAt(q, j), yAt(q, j), k), put(q, oAt(q, j + 1), yAt(q, j + 1), k), put(p, oAt(p, j + 1), yAt(p, j + 1), k), up, [[ua(p), j * 0.1], [ua(q), j * 0.1], [ua(q), j * 0.1 + 0.1], [ua(p), j * 0.1 + 0.1]], lk); }
        for (const [o, i] of [[0, 0.12], [shape.length - 1, th - 0.05]]) quad(put(p, oAt(p, o), yAt(p, o)), put(q, oAt(q, o), yAt(q, o)), put(q, i, yAt(q, o)), put(p, i, yAt(p, o)), [0, -1, 0], [[ua(p), 0], [ua(q), 0], [ua(q), 0.08], [ua(p), 0.08]], [rough, PIECE.lime + 0.2, 3, 0.05]); }      // its underside
      for (const [i, s] of [...Array(c + 1).keys()].flatMap((i) => [[i, -1], [i, 1]])) { const has = (j) => j >= 0 && j < c && !ok(j); if (!(s < 0 ? has(i) && !has(i - 1) : has(i - 1) && !has(i))) continue;      // its broken ends
        const a = a0 + i * d, k = seg(clamp(a - s * 0.01, 0, at[m - 1])), t = [N[k][1] * w.side * s, 0, N[k][0] * w.side * s]; for (let j = 0; j < 2; j++) { const z = shape.length - 1 - j; quad(put(a, oAt(a, j), yAt(a, j), k), put(a, oAt(a, z), yAt(a, z), k), put(a, oAt(a, z - 1), yAt(a, z - 1), k), put(a, oAt(a, j + 1), yAt(a, j + 1), k), t, [[0, 0], [th, 0], [th, 0.05], [0, 0.05]], [rough, PIECE.lime + 0.35, 3, 0.05]); } }
    }
  }

  // the low platforms (the temples' and the signs'): old brick, and a worn stone edge along its top
  function platformFace() {
    const b = w.builds[0], H = 0.45, R = rng(b.seed), total = at[m - 1], code = 8 * Math.round(b.moss * 3) + 0.6 + 0.35 * b.tint, wl = layer('brick'), up = 0.42, stone = layer('stone'), edge = 0.1;
    const cols = Math.max(1, Math.round(total / (far ? 2 : 0.5))), cw = total / cols, back = (a, y) => T.back + 0.009 * (1 + wave(a * 1.3 + y, b.seed % 71)), lk = (y) => [wl, code, 2, 0.08 + (H - edge - y) / 5];
    for (let c = 0; c < cols; c++) { const p = c * cw, q = p + cw, k = seg((p + q) / 2), f = neg(way((p + q) / 2));
      quad(put(p, back(p, 0), -0.3, k), put(q, back(q, 0), -0.3, k), put(q, back(q, H), H - edge, k), put(p, back(p, H), H - edge, k), f, [[p, up - 0.3], [q, up - 0.3], [q, up + H - edge], [p, up + H - edge]], [lk(-0.3), lk(-0.3), lk(H - edge), lk(H - edge)]);
      quad(put(p, 0.03, H - edge - 0.02, k), put(q, 0.03, H - edge - 0.02, k), put(q, 0.03, H - 0.006, k), put(p, 0.03, H - 0.006, k), f, [[p, 0], [q, 0], [q, edge], [p, edge]], [rough, PIECE.mud + 0.1, 3, 0.05]);      // earth in the joints of the edge stones
      quad(put(p, 0.03, H - 0.006, k), put(q, 0.03, H - 0.006, k), put(q, 0.36, H - 0.006, k), put(p, 0.36, H - 0.006, k), [0, 1, 0], [[p, 0], [q, 0], [q, 0.3], [p, 0.3]], [rough, PIECE.mud + 0.1, 3, 0.05]); }
    // edge stones 0.6 to 1.1 m long, each a little out of line
    for (let a = 0; a < total - 0.05;) { let l = far ? 3 : 0.6 + 0.5 * R(); if (total - a - l < 0.3) l = total - a; const p = a + 0.004, q = a + l - 0.004, o = far ? 0.004 : 0.003 + 0.012 * R(), y = H + (far ? 0.004 : 0.002 + 0.012 * R()), dy = far ? 0 : (R() - 0.5) * 0.008, d = 0.34, g = R() * 3, s = [stone, b.tint, 0, 0], tk = 0.012;
      const ks = [...new Set([p, ...at.filter((x) => x > p + 0.02 && x < q - 0.02), q])];
      for (let i = 0; i < ks.length - 1; i++) { const u = ks[i], v = ks[i + 1], k = seg((u + v) / 2), f = neg(way((u + v) / 2)), h = (x) => y + dy * (x - p) / l, vv = 0.42 + g * 0;
        quad(put(u, o, H - edge, k), put(v, o, H - edge, k), put(v, o, h(v) - tk, k), put(u, o, h(u) - tk, k), f, [[g + u, vv], [g + v, vv], [g + v, vv + edge], [g + u, vv + edge]], s);
        quad(put(u, o, h(u) - tk, k), put(v, o, h(v) - tk, k), put(v, o + tk, h(v), k), put(u, o + tk, h(u), k), [f[0], 1, f[2]], [[g + u, vv], [g + v, vv], [g + v, vv + tk], [g + u, vv + tk]], s);
        quad(put(u, o + tk, h(u), k), put(v, o + tk, h(v), k), put(v, d, h(v), k), put(u, d, h(u), k), [0, 1, 0], [[g + u, 0.02], [g + v, 0.02], [g + v, 0.02 + d], [g + u, 0.02 + d]], s);
        quad(put(u, o, H - edge, k), put(v, o, H - edge, k), put(v, 0.06, H - edge, k), put(u, 0.06, H - edge, k), [0, -1, 0], [[g + u, 0.1], [g + v, 0.1], [g + v, 0.15], [g + u, 0.15]], s); }
      a += l; }
    for (const [a, s] of [[0, -1], [total, 1]]) { const k = seg(clamp(a - s * 0.01, 0, total)), t = [N[k][1] * w.side * s, 0, N[k][0] * w.side * s]; quad(put(a, 0.01, -0.3, k), put(a, 0.8, -0.3, k), put(a, 0.8, H, k), put(a, 0.01, H, k), t, [[0, up - 0.3], [0.8, up - 0.3], [0.8, up + H], [0, up + H]], [lk(-0.3), lk(-0.3), lk(H), lk(H)]); }
  }
}
