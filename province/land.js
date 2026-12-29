// The shape of the land and the streets on it, worked out from the numbers wherever it is asked for (Dec 29). The car drives on the very same function that
// the ground is drawn from, so nothing floats and nothing sinks. No graphics; also run by the workers.
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
export const KERB = 0.16, SHAPE = { kerb: KERB, ramp: 0.04, bed: 0.10, camber: 0.02, streamDeep: 1.7, riverDeep: 2.6, bank: 5 };
export const EDGE = { median: 0, town: 1, wide: 2, open: 3 };
export const COVER = { grass: 0, crop: 1, wood: 2, built: 3, water: 4, sand: 5, wet: 6, scrub: 7, yard: 8 };

// lines cut into short pieces and put in boxes, so that the nearest is found among a few dozen. pieces: flat list [x0, y0, x1, y1] ...
function boxes(n, get, size, reach, B) {
  // (squares of 16 x 16 boxes, only those that hold something: a long road crosses few of all that lie in the box round it)
  const nx = Math.ceil((B[2] - B[0]) / size), ny = Math.ceil((B[3] - B[1]) / size), wide = (nx >> 4) + 1, block = new Int32Array(wide * ((ny >> 4) + 1)).fill(-1); let blocks = 0;
  const each = (k, f) => { const [x0, y0, x1, y1, r = reach] = get(k), i0 = Math.max(0, Math.floor((Math.min(x0, x1) - r - B[0]) / size)), i1 = Math.min(nx - 1, Math.floor((Math.max(x0, x1) + r - B[0]) / size)), j0 = Math.max(0, Math.floor((Math.min(y0, y1) - r - B[1]) / size)), j1 = Math.min(ny - 1, Math.floor((Math.max(y0, y1) + r - B[1]) / size));
    const long = Math.hypot(x1 - x0, y1 - y0) > size * 1.5; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (long) { const cx = B[0] + (i + 0.5) * size, cy = B[1] + (j + 0.5) * size, dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / (dx * dx + dy * dy))); if (Math.hypot(cx - x0 - t * dx, cy - y0 - t * dy) > r + size * 0.71) continue; } f(i, j); } }, no = (i, j) => block[(j >> 4) * wide + (i >> 4)] * 256 + (j & 15) * 16 + (i & 15);
  for (let k = 0; k < n; k++) each(k, (i, j) => { const q = (j >> 4) * wide + (i >> 4); if (block[q] < 0) block[q] = blocks++; }); const count = new Uint32Array(blocks * 256 + 1);
  for (let k = 0; k < n; k++) each(k, (i, j) => count[no(i, j) + 1]++); for (let b = 0; b < blocks * 256; b++) count[b + 1] += count[b]; const list = new Uint32Array(count[blocks * 256]), fillAt = count.slice(); for (let k = 0; k < n; k++) each(k, (i, j) => { list[fillAt[no(i, j)]++] = k; });
  return { at: count, list, box: (x, y) => { const i = Math.floor((x - B[0]) / size), j = Math.floor((y - B[1]) / size); return i < 0 || j < 0 || i >= nx || j >= ny || block[(j >> 4) * wide + (i >> 4)] < 0 ? -1 : no(i, j); } };
}

export function createLand(P) {
  const G = P.ground, H = G.H, B = P.bounds;
  // (a long stretch: its heights lie in blocks of 256 m along the road, each 19 x 19 with its neighbours' edge; outside them NaN)
  function block(x, y) {
    const u = (x - G.x0) / 16, v = (y - G.y0) / 16, i = Math.floor(u), j = Math.floor(v), I = i >> 4, J = j >> 4; if (I < 0 || J < 0 || I >= G.nx || J >= G.ny) return NaN; const q = G.here[J * G.nx + I]; if (q < 0) return NaN; const a = u - i, b = v - j, a2 = a * a, a3 = a2 * a, b2 = b * b, b3 = b2 * b;
    const p0 = (1 - 3 * a + 3 * a2 - a3) / 6, p1 = (4 - 6 * a2 + 3 * a3) / 6, p2 = (1 + 3 * a + 3 * a2 - 3 * a3) / 6, p3 = a3 / 6, q0 = (1 - 3 * b + 3 * b2 - b3) / 6, q1 = (4 - 6 * b2 + 3 * b3) / 6, q2 = (1 + 3 * b + 3 * b2 - 3 * b3) / 6, q3 = b3 / 6, k = q * 361 + (j & 15) * 19 + (i & 15);
    const r = (k) => p0 * H[k] + p1 * H[k + 1] + p2 * H[k + 2] + p3 * H[k + 3]; return q0 * r(k) + q1 * r(k + 19) + q2 * r(k + 38) + q3 * r(k + 57);
  }
  // ---- the land without anything on it: a smooth surface through the 16 m grid
  function inner(x, y) {
    let u = (x - G.x0) / G.step, v = (y - G.y0) / G.step; u = Math.max(1, Math.min(G.w - 2.001, u)); v = Math.max(1, Math.min(G.h - 2.001, v)); const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, a2 = a * a, a3 = a2 * a, b2 = b * b, b3 = b2 * b;
    const p0 = (1 - 3 * a + 3 * a2 - a3) / 6, p1 = (4 - 6 * a2 + 3 * a3) / 6, p2 = (1 + 3 * a + 3 * a2 - 3 * a3) / 6, p3 = a3 / 6, q0 = (1 - 3 * b + 3 * b2 - b3) / 6, q1 = (4 - 6 * b2 + 3 * b3) / 6, q2 = (1 + 3 * b + 3 * b2 - 3 * b3) / 6, q3 = b3 / 6, k = (j - 1) * G.w + i - 1, w = G.w;
    const r = (k) => p0 * H[k] + p1 * H[k + 1] + p2 * H[k + 2] + p3 * H[k + 3]; return q0 * r(k) + q1 * r(k + w) + q2 * r(k + 2 * w) + q3 * r(k + 3 * w);
  }
  // ... and past the province's own edge the wide land (far.bin), the two run into each other over 900 m
  const [bx0, by0, bx1, by1] = Array.isArray(B) ? B : [B.minX, B.minY, B.maxX, B.maxY];
  function base(x, y) { if (G.sparse) { const h = block(x, y); return h === h ? h : P.far ? P.far[0].at(x, y) : 0; } if (!P.far) return inner(x, y); const d = Math.min(x - bx0, bx1 - x, y - by0, by1 - y) - 60; if (d > 900) return inner(x, y); const f = P.far[0].at(x, y); if (d <= 0) return f; const t = d / 900, k = t * t * (3 - 2 * t); return f * (1 - k) + inner(x, y) * k; }
  const grid = (g, x, y) => { const i = Math.floor((x - g.x0) / g.step), j = Math.floor((y - g.y0) / g.step); return i < 0 || j < 0 || i >= g.w || j >= g.h ? (G.sparse ? 1 : 0) : g.at(i, j); }, cover = (x, y) => grid(P.cover, x, y);
  function shore(x, y) { const g = P.shore, u = (x - g.x0) / g.step - 0.5, v = (y - g.y0) / g.step - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.w - 1 || j >= g.h - 1) return 32; const a = u - i, b = v - j; return g.unit * ((g.at(i, j) * (1 - a) + g.at(i + 1, j) * a) * (1 - b) + (g.at(i, j + 1) * (1 - a) + g.at(i + 1, j + 1) * a) * b); }

  // ---- the other roads and the streams: pieces of lines
  const segL = [], segR = P.lines; { let n = 0; for (const l of P.lines) n += l.n - 1; var S = new Float64Array(n * 4), SL = new Uint16Array(n); let k = 0; P.lines.forEach((l, q) => { for (let i = 0; i < l.n - 1; i++, k++) { const p = 2 * (l.at + i); S[4 * k] = P.lineP[p]; S[4 * k + 1] = P.lineP[p + 1]; S[4 * k + 2] = P.lineP[p + 2]; S[4 * k + 3] = P.lineP[p + 3]; SL[k] = q; } }); }
  const lineBox = boxes(SL.length, (k) => [S[4 * k], S[4 * k + 1], S[4 * k + 2], S[4 * k + 3], 9 + P.lines[SL[k]].half], 24, 9, B);
  const isWater = Uint8Array.from(P.lines, (l) => (l.kind === 9 ? 1 : 0));
  // the nearest street and the nearest stream: how far from its edge (m, + outside), which one, where on it
  const near = { street: 9, line: -1, seg: -1, t: 0, d: 9, stream: 9, water: -1 };
  function lines(x, y, o = near) {
    o.street = o.stream = 9; o.line = o.water = o.seg = -1; const b = lineBox.box(x, y); if (b < 0) return o;
    for (let q = lineBox.at[b]; q < lineBox.at[b + 1]; q++) { const k = lineBox.list[q], x0 = S[4 * k], y0 = S[4 * k + 1], dx = S[4 * k + 2] - x0, dy = S[4 * k + 3] - y0, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), ex = x - x0 - t * dx, ey = y - y0 - t * dy, d = Math.sqrt(ex * ex + ey * ey), l = SL[k], e = d - P.lines[l].half;
      if (isWater[l]) { if (e < o.stream) { o.stream = e; o.water = l; } } else if (e < o.street) { o.street = e; o.line = l; o.seg = k; o.t = t; o.d = d; } } return o;
  }

  // ---- the big roads: rows every 2 m
  const RB = 32; const rows = []; P.roads.forEach((R, q) => {      // (past its ends a road's rows go on into the crossing, as long as they keep its way: some turn back there)
    const walk = (i, e, k) => { const cx = R.tx[i], cy = R.ty[i]; while (i !== e) { const j = i + k, a = Math.max(0, Math.min(R.n - 2, k > 0 ? j - 1 : j)), dx = R.x[a + 1] - R.x[a], dy = R.y[a + 1] - R.y[a]; if (dx * cx + dy * cy < 0.75 * Math.hypot(dx, dy)) break; i = j; } return i; }; R.lo = walk(R.from, 0, -1); R.hi = walk(R.to, R.n - 1, 1);
    for (let i = R.lo; i < R.hi; i += 8) rows.push([q, i]); });
  const roadBox = boxes(rows.length, (k) => { const [q, i] = rows[k], R = P.roads[q], j = Math.min(R.hi, i + 8); return [R.x[i], R.y[i], R.x[j], R.y[j]]; }, RB, 62, B);
  // where a spot lies on road R, looked for between rows a and b: { s (rows), d (m to the right) }
  function onRoad(R, x, y, a, b) {
    let best = 1e18, bi = a; for (let i = a; i <= b; i++) { const e = (x - R.x[i]) ** 2 + (y - R.y[i]) ** 2; if (e < best) { best = e; bi = i; } }
    const at = (i) => { const j = i + 1, dx = R.x[j] - R.x[i], dy = R.y[j] - R.y[i], L2 = dx * dx + dy * dy, t = ((x - R.x[i]) * dx + (y - R.y[i]) * dy) / L2; return [t, dx, dy, L2]; };
    let i = Math.min(bi, b - 1, R.n - 2), [t, dx, dy, L2] = at(i); if (t < 0 && i > a) { i--; [t, dx, dy, L2] = at(i); if (t > 1) t = 1; } else if (t > 1 && i < b - 1) { i++; [t, dx, dy, L2] = at(i); if (t < 0) t = 0; } t = Math.max(0, Math.min(1, t));
    const px = R.x[i] + t * dx, py = R.y[i] + t * dy, q = Math.sqrt(L2); return { i, t, s: i + t, d: ((x - px) * dy - (y - py) * dx) / q, off: Math.hypot(x - px, y - py) };
  }
  const mid = (A, i, t) => A[i] + (A[Math.min(A.length - 1, i + 1)] - A[i]) * t;
  // the paving's height at a spot: the road it is on, or where two of them come together something between them, and no lean to the side there
  const seen = new Int32Array(P.roads.length * 2); const paveOut = { h: 0, w: 0, road: -1, s: 0, d: 0, half: 0, off: 1e9 };
  function pave(x, y, o = paveOut) {
    o.w = 0; o.road = -1; o.off = 1e9; const b = roadBox.box(x, y); if (b < 0) return o; const n = P.roads.length; for (let q = 0; q < n; q++) { seen[2 * q] = 1e9; seen[2 * q + 1] = -1; }
    for (let q = roadBox.at[b]; q < roadBox.at[b + 1]; q++) { const [r, i] = rows[roadBox.list[q]]; if (i < seen[2 * r]) seen[2 * r] = i; if (i + 8 > seen[2 * r + 1]) seen[2 * r + 1] = i + 8; }
    let sh = 0, sw = 0, lean = 0, bw = 0, other = 0; for (let r = 0; r < n; r++) { if (seen[2 * r + 1] < 0) continue; const R = P.roads[r], q = onRoad(R, x, y, Math.max(R.lo, seen[2 * r]), Math.min(R.hi, seen[2 * r + 1])), g = mid(R.g, q.i, q.t), w = mid(R.w, q.i, q.t), half = g + w / 2, out = Math.max(0, q.off - half), k = Math.max(0, 1 - out / 26), kk = Math.max(0, 1 - out / 60) ** 2 / (1 + (out / 9) ** 2) ** 2;
      if (kk <= 0) continue; const h = mid(R.h, q.i, q.t), e = Math.min(Math.abs(q.d), half); sh += h * kk; sw += kk; if (q.off - half < o.off) { if (bw) other = Math.max(other, bw); o.off = q.off - half; o.road = r; o.s = q.s; o.d = q.d; o.half = half; bw = k; lean = (R.dual ? -SHAPE.camber * (e - (g - w / 2)) : -SHAPE.camber * e) * (1 - sm(1, 7, out)); } else other = Math.max(other, k); }
    if (sw > 0) { o.h = sh / sw + lean * (1 - sm(0.2, 0.9, other)); o.w = sw; } return o;
  }

  // ---- the kerbs: how far outside the paving a spot lies (- inside), how wide the footpath is there
  const K = P.kerbs, KP = K.p; { let n = 0; for (const r of K.runs) n += r.n - (r.ring ? 0 : 1); var KS = new Uint32Array(n), KE = new Uint32Array(n), KR = new Uint16Array(n); let k = 0; K.runs.forEach((r, q) => { for (let i = 0; i < r.n - (r.ring ? 0 : 1); i++, k++) { KS[k] = r.at + i; KE[k] = r.at + (i + 1) % r.n; KR[k] = q; } }); }
  const REACH = 12, kerbBox = boxes(KS.length, (k) => [KP[2 * KS[k]], KP[2 * KS[k] + 1], KP[2 * KE[k]], KP[2 * KE[k] + 1]], 16, REACH, B), kerbOut = { e: 99, w: 0, kind: 3, island: false, run: -1, i: 0, t: 0 };
  function kerb(x, y, o = kerbOut) {
    o.e = 99; o.run = -1; o.island = false; const b = kerbBox.box(x, y); if (b < 0) return o; let best = REACH * REACH, bk = -1, bt = 0;
    for (let q = kerbBox.at[b]; q < kerbBox.at[b + 1]; q++) { const k = kerbBox.list[q], a = 2 * KS[k], c = 2 * KE[k], x0 = KP[a], y0 = KP[a + 1], dx = KP[c] - x0, dy = KP[c + 1] - y0, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), d = (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2; if (d < best) { best = d; bk = k; bt = t; } }
    if (bk < 0) return o; const a = KS[bk], c = KE[bk], dx = KP[2 * c] - KP[2 * a], dy = KP[2 * c + 1] - KP[2 * a + 1], px = KP[2 * a] + bt * dx, py = KP[2 * a + 1] + bt * dy, l = Math.hypot(dx, dy) || 1e-9; let nx = dy / l, ny = -dx / l;
    if (bt <= 0 || bt >= 1) { const v = bt <= 0 ? a : c; nx = K.out[2 * v]; ny = K.out[2 * v + 1]; } o.e = Math.sqrt(best) * ((x - px) * nx + (y - py) * ny >= 0 ? 1 : -1); o.w = (K.w[a] + (K.w[c] - K.w[a]) * bt) / 50; o.kind = K.kind[a]; o.run = KR[bk]; o.island = K.runs[o.run].island; o.i = a; o.t = bt; return o;
  }

  // ---- all of it together
  const kq = { ...kerbOut }, pq = { ...paveOut }, nq = { ...near };
  // what: 0 land, 1 paving, 2 kerb or footpath, 3 a middle strip, 4 a street
  // islands so wide that their middle is out of the kerbs' reach (the ring at Attariya)
  const DEEP = K.runs.filter((r) => r.island && r.ring).map((r) => { const X = [], Y = []; for (let k = r.at; k < r.at + r.n; k++) { X.push(KP[2 * k]); Y.push(KP[2 * k + 1]); } return { X, Y, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; }).filter((d) => d.x1 - d.x0 > 2 * REACH && d.y1 - d.y0 > 2 * REACH);
  function deepIsland(x, y) { for (const d of DEEP) { if (x < d.x0 || x > d.x1 || y < d.y0 || y > d.y1) continue; let c = false; for (let i = 0, j = d.X.length - 1; i < d.X.length; j = i++) if ((d.Y[i] > y) !== (d.Y[j] > y) && x < (d.X[j] - d.X[i]) * (y - d.Y[i]) / (d.Y[j] - d.Y[i]) + d.X[i]) c = !c; if (c) return true; } return false; }
  const out = { h: 0, what: 0, e: 99, street: 9, line: -1, water: 0, kind: 3 };
  function at(x, y, o = out, ramp = SHAPE.ramp, from = 0) {
    const p = pave(x, y, pq), n = lines(x, y, nq), k = p.off < 40 ? kerb(x, y, kq) : null; o.street = n.street; o.line = n.line; o.water = 0; o.what = n.street < 0 && P.lines[n.line].kind < 3 ? 4 : 0; o.e = 99; o.kind = 3;
    let h = base(x, y); const sh = shore(x, y), wet = Math.min(n.stream, sh); if (wet < SHAPE.bank) { const deep = sh < n.stream ? SHAPE.riverDeep : SHAPE.streamDeep, dry = n.line >= 0 && P.lines[n.line].cls !== 'path' ? sm(0.8, 4.5, n.street) : 1, c = (1 - sm(-1.2, SHAPE.bank, wet)) * dry; h -= deep * c; o.water = c; }
    if (p.w <= 0 || p.off > 40) { o.h = h; return o; }
    if (k.run < 0 && p.off < 0 && deepIsland(x, y)) { o.h = p.h + KERB - 0.03 + SHAPE.bed; o.what = 3; o.e = 12; return o; }
    const e = k.run < 0 ? (p.off < 0 ? -1 : p.off) : k.e + from; if (e <= 0 && (k.run >= 0 || p.off < 0)) { o.h = p.h; o.what = 1; o.e = e; return o; }
    if (k.run >= 0 && k.island) { o.h = p.h + (e < ramp ? KERB * e / ramp : KERB + (e > 0.17 ? -0.03 + SHAPE.bed * sm(0.2, 1.4, e) : 0)); o.what = 3; o.e = e; return o; }
    // past the kerb: a footpath in town and along the wide road, a shoulder of gravel elsewhere, then a slope down (or up) to the land; where a street comes in there is no step
    const town = k.run >= 0 && k.kind !== EDGE.open, mouth = n.line >= 0 && P.lines[n.line].kind < 3 ? sm(1.1, 0.1, n.street) : 0, w = k.run >= 0 ? k.w : 1.4, up = town ? KERB * (1 - mouth) : 0, top = p.h + (town ? (e < ramp ? up * e / ramp : up + 0.012 * Math.min(e, w)) : -0.045 * Math.min(e, w)), past = e - w;
    o.e = e; o.kind = k.run >= 0 ? k.kind : 3; if (past <= 0) { o.h = top; if (o.what !== 4) o.what = 2; return o; } const R = 5 + 3.2 * Math.abs(top - h); o.h = past >= R ? h : lerp(top, h, sm(0, R, past)); return o;
  }
  // the same for a tyre: it climbs a kerb over a hand's breadth or two, not in one step
  const drive = (x, y, o = out) => at(x, y, o, 0.34, 0.12);
  // how high the water stands where there is any (streams a little under the fields, rivers deeper), or null
  const wq = { ...near }; function waterAt(x, y, reach = 3) { const n = lines(x, y, wq), sh = shore(x, y), wet = Math.min(n.stream, sh); return wet > reach ? null : base(x, y) - 0.55 * (sh < n.stream ? SHAPE.riverDeep : SHAPE.streamDeep); }
  const hq = { ...out }, height = (x, y) => at(x, y, hq).h;
  return { P, base, cover, shore, lines, pave, kerb, at, drive, waterAt, height, onRoad, mid, SHAPE, segs: { S, SL }, newAt: () => ({ ...out }), newLines: () => ({ ...near }), newKerb: () => ({ ...kerbOut }), newPave: () => ({ ...paveOut }) };
}
