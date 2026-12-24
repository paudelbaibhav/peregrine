// The first house as it is seen (Dec 24, 2026): a brick house with carved dark wood and a tiled roof the way old houses of the Kathmandu valley are built, its
// garage, gate, terrace and walls. Where everything stands is homestead.js; here are only the shapes. The house's parts are those of the city's house kit
// (tools/houses/make_house_kit.py: frames with ears, carved heads, the sanjhyal bay, struts, beams and friezes), its windows and doors are filled as the city's
// are (windows.js), the small walls are built brick by brick as the city's are (citywalls.js). Plain numbers, no three.js: housemat.js draws them in the houses'
// own material and pictures, as one more block of houses.
//   homeMesh(home, L, base, far) -> { pos, nrm, uv, look, idx } in the world's own axes (x east, y up, z = -north)
import { dress, choose, rng } from './windows.js';
import { wallMesh } from './citywalls.js';
import { PLAN } from './homestead.js';

// what the house is built of. THE ONE PLACE for its looks
export const LOOKS = {
  brick: 'brick', brickTint: 0.99, wood: 0.32, oil: 7, roof: 'roof_red2', roofTint: 0.45, lean: 'brick_old',
  floors: [2.5, 2.35, 2.05],            // m: the storeys, ground to top
  pitch: 27, eave: 1.05, verge: 0.75,   // the roof: degrees, and how far it stands out in front and at the ends
  shutters: 4,                          // the garage doors' paint (windows.js PAINTS: 1 green, 2 blue, 4 maroon, 6 teak, 7 dark oil)
};
const FRIEZE = [0.86, 1.2], CLEAN = [1.23, 2.82];      // m up the stone picture: its carved band (tools/houses/make_house_kit.py FRIEZE_V x its tile), and the plain courses between two of them

// collects faces: points [u, v, h] of the home (h over the yard), uv in metres, look for the houses' material
class Faces {
  constructor(L) { this.L = L; this.pos = []; this.nrm = []; this.uv = []; this.look = []; this.idx = []; this.holes = []; this.openings = []; }
  lk(slot) { const L = this.L, A = LOOKS, n = (x) => L.indexOf(x);
    return { W: [n(A.brick), A.brickTint, 1, 0], D: [n('wood'), A.wood, 0, -(1 + A.oil)], F: [n('stone'), A.wood, 0, 0], P: [n('planks'), A.wood, 0, 0], R: [n(A.roof), A.roofTint, 0, 1], S: [n('stone'), 0.5, 0, 0], L: [n('lattice'), 0.5, 0, 0], T: [n('plaster_rough'), 0.2, 0, 0], M: [n('plaster_rough'), 1.35, 3, 0.02], G: [n('gold'), 0.5, 0, 0], K: [n('black'), 0.5, 0, 0], Q: [n('planks'), 0.5, 0, -(1 + A.shutters)] }[slot]; }
  // pts: three or four points, counter-clockwise as seen from outside
  face(pts, slot, uvs = null) { const [a, b, c] = pts, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...n); if (l < 1e-9) return; n = n.map((e) => e / l);
    const m = Math.abs(n[0]) > Math.max(Math.abs(n[1]), Math.abs(n[2])) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, k = this.pos.length / 3, lk = Array.isArray(slot) ? slot : this.lk(slot);
    let T = uvs || pts.map((p) => (m === 0 ? [p[1], p[2]] : m === 1 ? [p[0], p[2]] : [p[0], p[1]])); const span = (j) => { const e = T.map((t) => t[j]); return [Math.min(...e), Math.max(...e)]; };
    if (slot === 'D') { const U = span(0), V = span(1); if (U[1] - U[0] > V[1] - V[0]) T = T.map(([p, q]) => [q + 0.37 * (k % 5), p]); }                 // the grain runs along a beam
    if (slot === 'S') { const [lo, hi] = span(1), room = CLEAN[1] - CLEAN[0] - (hi - lo), at = Math.abs(Math.sin((pts[0][0] + 3 * pts[0][1] + 7 * pts[0][2]) * 12.9898) * 43758.5453) % 1; if (room > 0) T = T.map(([p, q]) => [p + 7 * at, q - lo + CLEAN[0] + room * at]); }      // plain stone, never the carved band
    if (slot === 'F' && !uvs && m !== 2) { const [lo, hi] = span(1); if (hi > lo) T = T.map(([p, q]) => [p, FRIEZE[0] + (FRIEZE[1] - FRIEZE[0]) * (q - lo) / (hi - lo)]); }
    pts.forEach((p, i) => { this.pos.push(p[0], p[2], -p[1]); this.nrm.push(n[0], n[2], -n[1]); this.look.push(...lk); this.uv.push(...T[i]); });
    this.idx.push(k, k + 1, k + 2); if (pts.length === 4) this.idx.push(k, k + 2, k + 3); }
  // a box; skip: the sides nobody sees, by the way they face: s (toward the road), n, w (-u), e, t (up), b
  box(u0, u1, v0, v1, h0, h1, slot, skip = '', slots = {}) { const P = (a, b, c) => [a ? u1 : u0, b ? v1 : v0, c ? h1 : h0], F = { s: [P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)], n: [P(1, 1, 0), P(0, 1, 0), P(0, 1, 1), P(1, 1, 1)], w: [P(0, 1, 0), P(0, 0, 0), P(0, 0, 1), P(0, 1, 1)], e: [P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)], t: [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], b: [P(0, 1, 0), P(1, 1, 0), P(1, 0, 0), P(0, 0, 0)] };
    for (const k in F) if (!skip.includes(k)) this.face(F[k], slots[k] ?? slot); }
  // a beam from a to b, square, `r` thick
  beam(a, b, r, slot, wide = r) { const d = b.map((e, i) => e - a[i]), l = Math.hypot(...d), t = d.map((e) => e / l), side = Math.abs(t[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]; let q = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]]; const ql = Math.hypot(...q); q = q.map((e) => e / ql); const s = [t[1] * q[2] - t[2] * q[1], t[2] * q[0] - t[0] * q[2], t[0] * q[1] - t[1] * q[0]];
    const C = (e, i, j) => e.map((x, k) => x + s[k] * wide / 2 * i + q[k] * r / 2 * j), R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const [i, j] = R[k], [m, n] = R[(k + 1) % 4]; this.face([C(a, i, j), C(a, m, n), C(b, m, n), C(b, i, j)], slot, [[0, 0], [r, 0], [r, l], [0, l]]); } this.face(R.map(([i, j]) => C(b, i, j)), slot, [[0, 0], [r, 0], [r, r], [0, r]]); }
  // a wall with holes in it. side: s, n, w, e; at: where it stands; a0..a1 along it, h0..h1 up; holes [a0, a1, h0, h1]
  wall(side, at, a0, a1, h0, h1, slot, holes = []) { const P = { s: (a, h) => [a, at, h], n: (a, h) => [a, at, h], w: (a, h) => [at, a, h], e: (a, h) => [at, a, h] }[side], turn = side === 's' || side === 'e';
    const cut = (lo, hi, k) => [...new Set([lo, hi, ...holes.flatMap((q) => [q[k], q[k + 1]]).filter((x) => x > lo && x < hi)])].sort((x, y) => x - y), A = cut(a0, a1, 0), H = cut(h0, h1, 2);
    for (let i = 0; i + 1 < H.length; i++) for (let j = 0; j + 1 < A.length; j++) { const x = (A[j] + A[j + 1]) / 2, y = (H[i] + H[i + 1]) / 2; if (holes.some((q) => x > q[0] && x < q[1] && y > q[2] && y < q[3])) continue;
      const f = [P(A[j], H[i]), P(A[j + 1], H[i]), P(A[j + 1], H[i + 1]), P(A[j], H[i + 1])]; this.face(turn ? f : f.reverse(), slot); } }
}

// ---------------------------------------------------------------- the kit's windows and doors, on any of the four sides
// side s faces the road, e the yard ... : a frame of its own (a along the wall to the right as you face it, o out of the wall, h up) -> the home's u, v, h
const FRAME = { s: (at) => (a, o, h) => [a, at - o, h], n: (at) => (a, o, h) => [-a, at + o, h], e: (at) => (a, o, h) => [at + o, a, h], w: (at) => (a, o, h) => [at - o, -a, h] };
const WAY = { s: [1, 0], n: [-1, 0], e: [0, -1], w: [0, 1] };      // the opening's direction in windows.js's axes (x = u, z = -v)
class Front {
  constructor(m, side, at) { this.m = m; this.f = FRAME[side](at); this.side = side; this.holes = []; }
  box(a0, a1, o0, o1, h0, h1, slot, skip = '', slots = {}) {        // skip: f front, k back, l r the ends, t b
    const P = (a, o, h) => this.f(a ? a1 : a0, o ? o1 : o0, h ? h1 : h0), F = { f: [P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)], k: [P(1, 0, 0), P(0, 0, 0), P(0, 0, 1), P(1, 0, 1)], l: [P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1)], r: [P(1, 1, 0), P(1, 0, 0), P(1, 0, 1), P(1, 1, 1)], t: [P(0, 1, 1), P(1, 1, 1), P(1, 0, 1), P(0, 0, 1)], b: [P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)] };
    const U = (k) => { const w = a1 - a0, d = o1 - o0, h = h1 - h0; return k === 'f' || k === 'k' ? [[a0, h0], [a1, h0], [a1, h1], [a0, h1]] : k === 't' || k === 'b' ? [[a0, 0], [a0 + w, 0], [a0 + w, d], [a0, d]] : [[0, h0], [d, h0], [d, h0 + h], [0, h0 + h]]; };
    for (const k in F) if (!('k' + skip).includes(k)) { const s = slots[k] ?? slot; let uv = U(k); if (s === 'F') uv = k === 'f' ? [[a0, FRIEZE[0]], [a1, FRIEZE[0]], [a1, FRIEZE[1]], [a0, FRIEZE[1]]] : uv; this.m.face(F[k], s, uv); } }
  flat(a0, a1, h0, h1, o, slot) { this.m.face([this.f(a0, o, h0), this.f(a1, o, h0), this.f(a1, o, h1), this.f(a0, o, h1)], slot, [[a0, h0], [a1, h0], [a1, h1], [a0, h1]]); }
  open(k, a0, a1, h0, h1, o = 0, deep = 0, more = {}) { const p = this.f(a0, o, h0); this.m.openings.push({ k, p: [p[0], p[2], -p[1]], t: WAY[this.side], w: a1 - a0, h: h1 - h0, d: deep, ...more }); }
  // a lattice window in a heavy frame, lintel and sill with ears, a carved head over it. kind: tiki, or three (carved posts split it)
  window(c, h, w, t, far, kind = 'tiki') { const a0 = c - w / 2, a1 = c + w / 2, h1 = h + t, d = 0.12, fw = 0.1, ear = 0.22; this.open(kind, a0, a1, h, h1); this.flat(a0, a1, h, h1, 0.03, 'L'); if (far) return;
    this.box(a0 - fw, a0, 0, d, h, h1, 'D', 'tb'); this.box(a1, a1 + fw, 0, d, h, h1, 'D', 'tb'); this.box(a0 - fw - ear, a1 + fw + ear, 0, d + 0.03, h1, h1 + 0.16, 'D'); this.box(a0 - fw - ear * 0.6, a1 + fw + ear * 0.6, 0, d + 0.03, h - 0.12, h, 'D');
    this.box(a0 - fw - 0.04, a1 + fw + 0.04, 0, d + 0.055, h1 + 0.16, h1 + 0.34, 'F', 'b', { t: 'D', l: 'D', r: 'D' }); this.box(a0 - fw - 0.1, a1 + fw + 0.1, 0, d + 0.075, h1 + 0.34, h1 + 0.39, 'D');
    if (kind !== 'tiki') for (const p of [a0 + w / 3, a0 + 2 * w / 3]) this.box(p - 0.06, p + 0.06, 0, d, h, h1, 'D', 'tb');
 }
  // the sanjhyal: a wide window box that stands out from the wall
  bay(c, h, w, t, far) { const out = 0.5, a0 = c - w / 2, a1 = c + w / 2, h1 = h + t; if (far) { this.box(a0, a1, 0, out, h, h1, 'L', '', { t: 'D', b: 'D' }); return; }
    this.open('bay', a0, a1, h, h1, out - 0.04); this.flat(a0, a1, h, h1, out, 'L');
    for (const [a, q] of [[a0, 0], [a1, 1]]) this.m.face(q ? [this.f(a, out, h), this.f(a, 0, h), this.f(a, 0, h1), this.f(a, out, h1)] : [this.f(a, 0, h), this.f(a, out, h), this.f(a, out, h1), this.f(a, 0, h1)], 'L', [[0, h], [out, h], [out, h1], [0, h1]]);
    { const L = this.f(a0 + 0.03, 0, h), R = this.f(a1 - 0.03, out - 0.04, h), [tx, tz] = WAY[this.side]; this.m.openings.push({ k: 'bayside', p: [L[0], L[2], -L[1]], t: [-tz, tx], w: out - 0.04, h: t, d: 0 }, { k: 'bayside', p: [R[0], R[2], -R[1]], t: [tz, -tx], w: out - 0.04, h: t, d: 0 }); }
    for (const p of [a0, a0 + w / 3, a0 + 2 * w / 3, a1]) this.box(p - 0.06, p + 0.06, out - 0.08, out + 0.04, h, h1, 'D', 'tb');
    this.box(a0 - 0.1, a1 + 0.1, 0, out + 0.09, h - 0.2, h, 'D'); this.box(a0 - 0.02, a1 + 0.02, out - 0.3, out + 0.055, h - 0.45, h - 0.2, 'F', 't', { l: 'D', r: 'D', b: 'D' });
    this.box(a0 - 0.16, a1 + 0.16, 0, out + 0.12, h1, h1 + 0.12, 'D'); this.box(a0 - 0.06, a1 + 0.06, 0, out + 0.075, h1 + 0.12, h1 + 0.3, 'F', '', { t: 'D', l: 'D', r: 'D' });
    // its own little tiled roof, and three carved brackets that carry it
    const P = (a, o, z) => this.f(a, o, z), e0 = a0 - 0.32, e1 = a1 + 0.32, z0 = h1 + 0.24, z1 = h1 + 0.72; this.m.face([P(e0, out + 0.42, z0 + 0.08), P(e1, out + 0.42, z0 + 0.08), P(e1, 0, z1 + 0.08), P(e0, 0, z1 + 0.08)], 'R', [[e0, 1], [e1, 1], [e1, 0], [e0, 0]]);
    this.m.face([P(e1, out + 0.42, z0), P(e0, out + 0.42, z0), P(e0, 0, z1), P(e1, 0, z1)], 'P'); this.m.face([P(e0, out + 0.42, z0), P(e1, out + 0.42, z0), P(e1, out + 0.42, z0 + 0.08), P(e0, out + 0.42, z0 + 0.08)], 'D');
    for (const [a, q] of [[e0, 0], [e1, 1]]) { const T = [P(a, out + 0.42, z0), P(a, out + 0.42, z0 + 0.08), P(a, 0, z1 + 0.08), P(a, 0, z1)]; this.m.face(q ? T.reverse() : T, 'D'); }
    for (const p of [a0 + 0.15, c, a1 - 0.15]) this.m.beam(P(p, 0.02, h - 0.95), P(p, out - 0.05, h - 0.2), 0.12, 'D'); }
  door(c, h, w, t, far, big = false) { const a0 = c - w / 2, a1 = c + w / 2, h1 = h + t, d = 0.12; this.open('door', a0, a1, h, h1, 0, 0.1); if (far) return; this.reveal(a0, a1, h, h1, 0.1, 'D', 'S');
    this.box(a0 - 0.14, a0, 0, d, h, h1, 'D', 'tb'); this.box(a1, a1 + 0.14, 0, d, h, h1, 'D', 'tb'); this.box(a0 - 0.55, a1 + 0.55, 0, d + 0.04, h1, h1 + 0.18, 'D');
    if (big) { this.box(a0 - 0.32, a0 - 0.14, 0, d - 0.03, h, h1, 'F', 'tb'); this.box(a1 + 0.14, a1 + 0.32, 0, d - 0.03, h, h1, 'F', 'tb'); this.box(a0 - 0.34, a1 + 0.34, 0, d + 0.06, h1 + 0.18, h1 + 0.44, 'F', '', { t: 'D', l: 'D', r: 'D' }); this.box(a0 - 0.42, a1 + 0.42, 0, d + 0.1, h1 + 0.44, h1 + 0.5, 'D'); } }
  // the sides of a hole `deep` metres into the wall
  reveal(a0, a1, h0, h1, deep, slot, sill = slot) { this.holes.push([a0, a1, h0, h1]); const P = (a, o, h) => this.f(a, o, h), m = this.m;
    m.face([P(a0, 0, h0), P(a0, 0, h1), P(a0, -deep, h1), P(a0, -deep, h0)].reverse(), slot); m.face([P(a1, 0, h0), P(a1, -deep, h0), P(a1, -deep, h1), P(a1, 0, h1)].reverse(), slot);
    m.face([P(a0, 0, h1), P(a1, 0, h1), P(a1, -deep, h1), P(a0, -deep, h1)].reverse(), slot); m.face([P(a0, 0, h0), P(a0, -deep, h0), P(a1, -deep, h0), P(a1, 0, h0)].reverse(), sill); }
  // the wall itself, round its holes, in the home's own order of a
  build(a0, a1, h0, h1, slot) { const q = this.holes, cut = (lo, hi, k) => [...new Set([lo, hi, ...q.flatMap((x) => [x[k], x[k + 1]]).filter((x) => x > lo && x < hi)])].sort((x, y) => x - y), A = cut(a0, a1, 0), H = cut(h0, h1, 2);
    for (let i = 0; i + 1 < H.length; i++) for (let j = 0; j + 1 < A.length; j++) { const x = (A[j] + A[j + 1]) / 2, y = (H[i] + H[i + 1]) / 2; if (!q.some((e) => x > e[0] && x < e[1] && y > e[2] && y < e[3])) this.flat(A[j], A[j + 1], H[i], H[i + 1], 0, slot); } }
}

// a tiled roof with two slopes, its ridge along u: over [u0, u1] x [v0, v1], walls H high; out: how far it stands out in front and behind; ends: at the gables
function gable(m, u0, u1, v0, v1, H, pitch, out, ends, far, sag = 0.05) {
  const k = Math.tan(pitch * Math.PI / 180), vr = (v0 + v1) / 2, zr = H + (vr - v0) * k, ze = H - out * k, t = 0.13, a = u0 - ends, b = u1 + ends, len = Math.hypot(vr - v0 + out, zr - ze), n = far ? 2 : 6;
  const dip = (f) => sag * Math.sin(Math.PI * f);                                       // an old roof sags a little in the middle
  for (let i = 0; i < n; i++) { const f0 = i / n, f1 = (i + 1) / n, x0 = a + (b - a) * f0, x1 = a + (b - a) * f1, s0 = dip(f0), s1 = dip(f1);
    for (const s of [-1, 1]) { const ve = s < 0 ? v0 - out : v1 + out, A = [x0, ve, ze + t - s0 * 0.4], B = [x1, ve, ze + t - s1 * 0.4], C = [x1, vr, zr + t - s1], D = [x0, vr, zr + t - s0], T = [[x0, len], [x1, len], [x1, 0], [x0, 0]], F = [A, B, C, D];
      m.face(s < 0 ? F : F.slice().reverse(), 'R', s < 0 ? T : T.slice().reverse()); const lo = (p) => [p[0], p[1], p[2] - t], U = F.map(lo); m.face(s < 0 ? U.slice().reverse() : U, 'P');
      const E = [lo(A), lo(B), B, A]; m.face(s < 0 ? E : E.slice().reverse(), 'D'); }
    if (!far) m.box(x0, x1, vr - 0.13, vr + 0.13, zr + t - 0.03 - Math.max(s0, s1), zr + t + 0.11 - Math.min(s0, s1), 'R', i === 0 ? 'be' : i === n - 1 ? 'bw' : 'bwe'); }
  for (const [x, s] of [[a, -1], [b, 1]]) for (const w of [-1, 1]) {                    // the barge boards at the ends
    const ve = w < 0 ? v0 - out : v1 + out, F = [[x, ve, ze - 0.1], [x, vr, zr - 0.1], [x, vr, zr + t], [x, ve, ze + t]], flip = (s > 0) === (w < 0); m.face(flip ? F : F.reverse(), 'D', [[0, 0], [len, 0], [len, 0.23], [0, 0.23]]);
    if (!far) { const y = x - s * 0.05, G = F.map((p) => [y, p[1], p[2]]); m.face(G.reverse(), 'D', [[0, 0], [len, 0], [len, 0.23], [0, 0.23]]); } }
  for (const [x, s] of [[u0, -1], [u1, 1]]) { const F = [[x, v0, H], [x, v1, H], [x, vr, zr]]; m.face(s > 0 ? F : F.reverse(), 'W'); }
  return { zr, ze, k, vr };
}

function house(m, far) {
  const { u0, u1, v0, v1, porch, step } = PLAN.house, F = LOOKS.floors, z = [step, step + F[0], step + F[0] + F[1]], H = step + F[0] + F[1] + F[2], c = (u0 + u1) / 2, w = u1 - u0, dv = v1 - v0;
  const s = new Front(m, 's', v0), e = new Front(m, 'e', u1), wst = new Front(m, 'w', u0), n = new Front(m, 'n', v1);
  // the raised step along the front, and the stone foot all round
  m.box(u0 - 0.25, u1 + 0.25, v0 - porch, v0, -0.4, step - 0.09, 'W', 'nbt'); for (let k = 0, N = far ? 1 : 9, l = (w + 0.58) / N; k < N; k++) m.box(u0 - 0.29 + k * l + (k ? 0.004 : 0), u0 - 0.29 + (k + 1) * l, v0 - porch - 0.04, v0, step - 0.09, step - (k % 2) * 0.006, 'S', 'nb'); if (!far) m.box(c - 1.1, c + 1.1, v0 - porch - 0.34, v0 - porch, -0.2, step * 0.5, 'S', 'nb');
  for (const [a, b, d, g, k] of [[u0 - 0.06, u0, v0, v1 + 0.06, 'eb'], [u1, u1 + 0.06, v0, v1 + 0.06, 'wb'], [u0, u1, v1, v1 + 0.06, 'sb']]) m.box(a, b, d, g, -1.4, step + 0.12, 'S', k);
  // ground floor: a carved door in the middle, two windows on each side
  s.door(c, z[0], 1.25, 2.02, far, true); for (const x of [-4.55, -2.65, 2.65, 4.55]) s.window(c + x, z[0] + 0.95, 0.72, 0.86, far);
  // first floor: the sanjhyal in the middle; top floor: a long window of five lights and small ones
  s.bay(c, z[1] + 0.62, 3.3, 1.12, far); for (const x of [-4.4, -2.85, 2.85, 4.4]) s.window(c + x, z[1] + 0.62, 0.8, 1.02, far);
  s.window(c, z[2] + 0.5, 2.1, 0.86, far, 'three'); for (const x of [-4.4, -2.55, 2.55, 4.4]) s.window(c + x, z[2] + 0.5, 0.66, 0.8, far);
  // the ends and the back
  const mid = (v0 + v1) / 2; for (const x of [-2.1, 2.1]) { e.window(mid + x, z[0] + 0.95, 0.72, 0.86, far); wst.window(-mid + x, z[1] + 0.62, 0.72, 0.95, far); e.window(mid + x, z[1] + 0.62, 0.8, 1.0, far); }
  e.window(mid, z[2] + 0.5, 1.5, 0.84, far, 'three'); wst.window(-mid, z[2] + 0.5, 0.7, 0.8, far); wst.window(-mid + 2.1, z[0] + 0.95, 0.72, 0.86, far);
  for (const f of [0, 1, 2]) for (const x of f ? [-4.2, -0.2, 2.2, 4.3] : [-3.6, 2.2, 4.3]) n.window(-c + x, z[f] + (f === 2 ? 0.5 : 0.75), 0.7, f === 2 ? 0.8 : 0.95, far);
  for (const [q, a, b] of [[s, u0, u1], [e, v0, v1], [wst, -v1, -v0], [n, -u1, -u0]]) {
    q.build(a, b, step - 0.4, H, 'W');
    // between the floors: a beam with its carved band and a row of bricks set cornerwise, all round
    for (const [i, f] of [z[1], z[2]].entries()) { if (far) { q.box(a, b, 0, 0.06, f - 0.12, f + 0.3, 'D', 'lr'); continue; }
      q.box(a - 0.09, b + 0.09, 0, 0.09, f - 0.12, f + 0.06, 'D'); if (q !== n) q.box(a - 0.06, b + 0.06, 0, 0.06, f + 0.06, f + 0.28, 'F', 'b', { l: 'D', r: 'D' }); q.box(a - 0.1, b + 0.1, 0, 0.1, f + 0.28, f + 0.34, 'W');
      if (q === s || q === e) { const k = Math.round((b - a) / 0.24); for (let j = 0; j < k; j++) { const x = a + (j + 0.5) * (b - a) / k; q.box(x - 0.06, x + 0.06, 0.06, 0.13, f - 0.22, f - 0.12, 'D', 't'); } } void i; }
    if (!far) q.box(a - 0.07, b + 0.07, 0, 0.07, H - 0.46, H - 0.16, 'F', 'b', { l: 'D', r: 'D' });
    // corners: a pillar of brick standing out by half a brick
    if (!far) for (const [x, y] of [[a, a + 0.38], [b - 0.38, b]]) q.box(x - (x === a ? 0.055 : 0), y + (y === b ? 0.055 : 0), 0, 0.055, step + 0.12, H - 0.46, 'W', 'tb');
  }
  const R = gable(m, u0, u1, v0, v1, H, LOOKS.pitch, LOOKS.eave, LOOKS.verge, far, 0.07); if (far) return;
  // carved struts under the eaves, rafters' ends between them, and purlins that carry the roof out over the ends
  const N = 11; for (let i = 0; i < N; i++) { const x = u0 + 0.3 + (w - 0.6) * i / (N - 1); for (const q of [-1, 1]) { const a = q < 0 ? v0 : v1; if (q > 0 && i % 2) continue; m.beam([x, a + q * 0.02, H - 1.0], [x, a + q * LOOKS.eave * 0.84, R.ze + LOOKS.eave * 0.16 * R.k + 0.02], 0.13, 'D', 0.16); } }
  const M = Math.round((w + 1.4) / 0.42); for (let i = 0; i <= M; i++) { const x = u0 - 0.6 + (w + 1.2) * i / M; m.beam([x, v0 - 0.02, H - 0.1], [x, v0 - LOOKS.eave - 0.07, R.ze - 0.05], 0.09, 'D', 0.07); }
  for (const f of [0, 0.5, 1]) for (const q of f ? [-1, 1] : [1]) { const v = R.vr + q * f * dv / 2 * 0.96, h = H + (dv / 2 - Math.abs(v - R.vr)) * R.k - 0.12; for (const [x, y] of [[u0, u0 - LOOKS.verge + 0.05], [u1, u1 + LOOKS.verge - 0.05]]) m.beam([x, v, h], [y, v, h], 0.16, 'D'); }
  for (const [x, d] of [[u0, -1], [u1, 1]]) for (const q of [-1, 0, 1]) { const v = R.vr + q * dv / 2 * 0.5, h = H + (dv / 2 - Math.abs(v - R.vr)) * R.k; m.beam([x + d * 0.02, v, h - 0.95], [x + d * (LOOKS.verge - 0.12), v, h - 0.2], 0.12, 'D', 0.15); }
  // a small window high in each gable, and the ridge's ends turned up with a small gilded point
  { const g = new Front(m, 'e', u1); g.window(R.vr, H + 0.28, 0.52, 0.5, far); const h = new Front(m, 'w', u0); h.window(-R.vr, H + 0.28, 0.52, 0.5, far); }
  for (const x of [u0 - LOOKS.verge, u1 + LOOKS.verge]) m.beam([x, R.vr, R.zr + 0.18], [x, R.vr, R.zr + 0.62], 0.09, 'G');
}

function garage(m, far) {
  const G = PLAN.garage, { u0, u1, v0, v1, wall: t, door, doorH, eave: H } = G, k = 'S', c = (v0 + v1) / 2;
  const s = new Front(m, 's', v0), n = new Front(m, 'n', v1), w = new Front(m, 'w', u0), e = new Front(m, 'e', u1); void k;
  s.window(u0 + 2.3, 1.15, 0.8, 0.8, far); s.window(u0 + 5.4, 1.15, 0.8, 0.8, far); e.holes.push([door[0], door[1], -1, doorH]);
  s.build(u0, u1, -1.4, H, 'W'); n.build(-u1, -u0, -1.4, H, 'W'); w.build(-v1, -v0, -1.4, H, 'W'); e.build(v0, v1, -0.5, H, 'W');
  for (const [q, a, b] of [[s, u0, u1], [n, -u1, -u0], [w, -v1, -v0]]) q.box(a - 0.05, b + 0.05, 0, 0.05, -1.4, 0.32, 'S', 'b'); for (const [a, b] of [[v0, door[0]], [door[1], v1]]) e.box(a, b, 0, 0.05, -0.4, 0.32, 'S', 'b');
  // inside: brick below, lime wash above, boards overhead on beams
  const a = u0 + t, b = u1 - t, f = v0 + t, g = v1 - t, in1 = [m.L.indexOf('plaster'), 0.2, 0, 0], brick = [m.L.indexOf('brick_old'), 0.4, 0, 0];
  const inside = (P, Q, h0, h1, slot) => m.face([[...P, h0], [...Q, h0], [...Q, h1], [...P, h1]], slot, [[0, h0], [Math.hypot(P[0] - Q[0], P[1] - Q[1]), h0], [Math.hypot(P[0] - Q[0], P[1] - Q[1]), h1], [0, h1]]);
  for (const [h0, h1, slot] of [[-0.05, 1.25, brick], [1.25, H, in1]]) { inside([a, g], [b, g], h0, h1, slot); inside([b, f], [a, f], h0, h1, slot); inside([a, f], [a, g], h0, h1, slot); if (h0 < 1) { inside([b, door[0]], [b, f], h0, h1, slot); inside([b, g], [b, door[1]], h0, h1, slot); } else { inside([b, door[0]], [b, f], h0, doorH, slot); inside([b, g], [b, door[1]], h0, doorH, slot); inside([b, g], [b, f], doorH, h1, slot); } }
  m.face([[a, g, H - 0.02], [b, g, H - 0.02], [b, f, H - 0.02], [a, f, H - 0.02]], 'P'); if (!far) for (let i = 1; i < 6; i++) { const x = a + (b - a) * i / 6; m.box(x - 0.07, x + 0.07, f, g, H - 0.2, H - 0.02, 'D', 'tns'); }
  // the opening: posts, a heavy lintel with a carved band, a stone sill
  m.face([[u1, door[0], 0], [b, door[0], 0], [b, door[0], doorH], [u1, door[0], doorH]].reverse(), 'W'); m.face([[b, door[1], 0], [u1, door[1], 0], [u1, door[1], doorH], [b, door[1], doorH]].reverse(), 'W'); m.face([[b, door[0], doorH], [b, door[1], doorH], [u1, door[1], doorH], [u1, door[0], doorH]], 'D');
  e.box(door[0] - 0.3, door[1] + 0.3, 0, 0.13, doorH - 0.02, doorH + 0.24, 'D'); if (far) { gable(m, u0, u1, v0, v1, H, 23, 0.55, 0.6, far, 0.03); return; }
  e.box(door[0] - 0.16, door[1] + 0.16, 0, 0.17, doorH + 0.24, doorH + 0.44, 'F', 'b', { t: 'D', l: 'D', r: 'D' }); for (const x of [door[0], door[1]]) e.box(x - (x === door[0] ? 0.13 : 0), x + (x === door[0] ? 0 : 0.13), 0, 0.1, 0, doorH - 0.02, 'D', 'tb');
  // its two wooden leaves, folded back against the wall
  for (const [p, q] of [[v0 + 0.06, door[0] - 0.16], [door[1] + 0.16, v1 - 0.06]]) { const w1 = q - p, half = w1 / 2; for (let i = 0; i < 2; i++) { const x = p + i * half + 0.012, y = p + (i + 1) * half - 0.012; e.box(x, y, 0.055, 0.1, 0.08, doorH - 0.12, 'Q', 'b'); for (const h of [0.3, 1.25, 2.15]) e.box(x + 0.03, y - 0.03, 0.1, 0.122, h, h + 0.13, 'Q'); } e.box(p + half - 0.05, p + half + 0.05, 0.1, 0.128, 0.7, 0.76, 'K'); }
  const R = gable(m, u0, u1, v0, v1, H, 23, 0.55, 0.6, far, 0.03); for (let i = 0; i < 9; i++) { const x = u0 + 0.35 + (u1 - u0 - 0.7) * i / 8; m.beam([x, v0 - 0.02, H - 0.08], [x, v0 - 0.62, R.ze - 0.05], 0.09, 'D', 0.08); }
  for (const v of [v0 + 0.2, c, v1 - 0.2]) { const h = H + ((v1 - v0) / 2 - Math.abs(v - c)) * R.k - 0.12; m.beam([u1, v, h], [u1 + 0.55, v, h], 0.15, 'D'); m.beam([u1 + 0.02, v, h - 0.75], [u1 + 0.46, v, h - 0.08], 0.11, 'D'); } e.window(c, H + 0.42, 0.6, 0.46, far);
}

// gate, posts, the stone face of the terrace, the frames of the empty places
function yard(m, home, far) {
  const up = PLAN.yard.up;
  for (const b of home.boxes) { const u0 = b.u - b.hu, u1 = b.u + b.hu, v0 = b.v - b.hv, v1 = b.v + b.hv, lo = b.lo - up, hi = b.hi - up;
    if (b.what === 'pier' || b.what === 'post') { const big = b.what === 'pier', foot = home.heightAt(b.u, b.v) - home.z0 - up;
      m.box(u0, u1, v0, v1, lo, hi - 0.16, 'W', 'tb'); m.box(u0 - 0.05, u1 + 0.05, v0 - 0.05, v1 + 0.05, lo, foot + (big ? 0.34 : 0.2), 'S', 'b'); m.box(u0 - 0.07, u1 + 0.07, v0 - 0.07, v1 + 0.07, hi - 0.16, hi, 'S', '');
      if (big && !far) { m.box(u0 - 0.03, u1 + 0.03, v0 - 0.03, v1 + 0.03, hi - 0.52, hi - 0.34, 'F', '', { t: 'D', b: 'D' }); }
      // a small tiled hat
      const o = big ? 0.16 : 0.1, h = big ? 0.42 : 0.3, c = [b.u, b.v, hi + h], q = [[u0 - o, v0 - o, hi + 0.02], [u1 + o, v0 - o, hi + 0.02], [u1 + o, v1 + o, hi + 0.02], [u0 - o, v1 + o, hi + 0.02]]; for (let k = 0; k < 4; k++) { const a = q[k], d = q[(k + 1) % 4], l = Math.hypot(a[0] - d[0], a[1] - d[1]); m.face([a, d, c], 'R', [[0, 0.6], [l, 0.6], [l / 2, 0]]); } m.face(q.slice().reverse(), 'P'); if (!far) m.box(b.u - 0.05, b.u + 0.05, b.v - 0.05, b.v + 0.05, hi + h - 0.07, hi + h + 0.16, 'S', 'b'); }
    if (b.what === 'wing') { m.box(u0, u1, v0, v1, lo, hi - 0.1, 'W', 'tb'); m.box(u0, u1, v0 - 0.04, v1 + 0.04, lo, lo + 1.05, 'S', 'b'); m.box(u0, u1, v0 - 0.05, v1 + 0.05, hi - 0.1, hi, 'S', ''); }
    // the terrace's stone face, below the yard's walls
    if (b.what === 'yardwall') { const o = 0.05; m.box(u0 - o, u1 + o, v0 - o, v1 + o, lo, -0.02, 'S', 'b', {}); } }
  for (const p of PLAN.places) { const h = PLAN.place / 2, w = 0.2, y = 0.014, f = (a, b, c, d, z, s) => m.face([[a, c, z], [b, c, z], [b, d, z], [a, d, z]], s); if (!far) { f(p.u - h, p.u + h, p.v - h, p.v - h + w, y, 'S'); f(p.u - h, p.u + h, p.v + h - w, p.v + h, y, 'S'); f(p.u - h, p.u - h + w, p.v - h + w, p.v + h - w, y, 'S'); f(p.u + h - w, p.u + h, p.v - h + w, p.v + h - w, y, 'S'); } f(p.u - h + w, p.u + h - w, p.v - h + w, p.v + h - w, y - 0.004, 'M'); }
}

// the low walls round the yard and along the drive, brick by brick
function walls(home, L, base, far, add) {
  const up = PLAN.yard.up, R = rng(77), w3 = (u, v, h) => [...home.toWorld(u, v), h];
  const one = (pts, side, build) => { const len = pts.reduce((a, p, k) => a + (k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0), n = Math.max(1, Math.round(len / 6)); const a = wallMesh({ side, line: pts, open: [true, true], platform: false, builds: Array.from({ length: n }, () => ({ top: 'tiles', layer: 'brick', tint: 0.35 + 0.2 * R(), height: PLAN.wall.h - 0.2, thick: PLAN.wall.t, foot: 0, plaster: 0, moss: 0, roof: LOOKS.roof, lean: 0.004, seed: Math.floor(R() * 1e6), ...build })) }, L, base, far);
    // (built this year: no rain has blackened it yet, and only its foot is damp. look.w: how far under its top a spot lies, uv.y: how high over the ground)
    for (let i = 0; i < a.pos.length / 3; i++) if (a.look[4 * i + 2] === 2) { a.look[4 * i + 3] = Math.min(0.45, a.look[4 * i + 3] + 0.22); a.uv[2 * i + 1] += 0.35; } add(a); };
  // (the finished face looks into the yard; the line runs so that back from it is out of the yard)
  for (const b of home.boxes.filter((e) => e.what === 'yardwall')) { const z = home.z0 + up, u0 = b.u - b.hu, u1 = b.u + b.hu, v0 = b.v - b.hv, v1 = b.v + b.hv, out = b.hu > b.hv ? (b.v < 50 ? 's' : 'n') : b.u < 0 ? 'w' : 'e';
    const line = { s: [[u1, v1], [u0, v1]], n: [[u0, v0], [u1, v0]], w: [[u1, v0], [u1, v1]], e: [[u0, v1], [u0, v0]] }[out]; one(line.map(([u, v]) => w3(u, v, z)), 1, {}); }
}
// the drive's low walls: brick, under a coping of long stones, each a little out of line
function parapets(m, home, far) {
  const R = rng(911), at = PLAN.yard.up; for (const e of home.edges) { const L = e.line, D = [0]; for (let k = 1; k < L.length; k++) D.push(D[k - 1] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1])); const len = D.at(-1);
    const spot = (s) => { let k = 0; while (k < L.length - 2 && D[k + 1] < s) k++; const f = Math.min(1, (s - D[k]) / (D[k + 1] - D[k])), a = L[k], b = L[k + 1], l = D[k + 1] - D[k]; return { u: a[0] + (b[0] - a[0]) * f, v: a[1] + (b[1] - a[1]) * f, du: (b[0] - a[0]) / l, dv: (b[1] - a[1]) / l }; };
    for (let k = 0; k + 1 < L.length; k++) { const a = L[k], b = L[k + 1], l = D[k + 1] - D[k], du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l, t = PLAN.parapet.t / 2, z = [a, b].map((q) => home.heightAt(q[0], Math.min(q[1], PLAN.yard.v0)) - home.z0 - at), H = PLAN.parapet.h - 0.09, P = (q, x, h) => [q[0] - dv * t * x, q[1] + du * t * x, h];
      for (const x of [-1, 1]) { const F = [P(a, x, z[0] - 1.4), P(b, x, z[1] - 1.4), P(b, x, z[1] + H), P(a, x, z[0] + H)], U = [[D[k], 0.3], [D[k + 1], 0.3], [D[k + 1], 1.7 + H], [D[k], 1.7 + H]]; if (x < 0) m.face(F, 'W', U); else m.face(F.reverse(), 'W', U.reverse()); } }
    for (let s = 0; s < len - 0.05;) { let l = far ? 4 : 0.75 + 0.5 * R(); if (len - s - l < 0.35) l = len - s; const g = far ? 0 : 0.006, p = spot(s + g), q = spot(s + l - g), w = PLAN.parapet.t / 2 + 0.04 + (far ? 0 : 0.015 * R()), o = far ? 0 : (R() - 0.5) * 0.016, dz = far ? 0 : 0.012 * R(), hs = [p, q].map((e) => home.heightAt(e.u, e.v) - home.z0 - at + PLAN.parapet.h - 0.09);
      const C = (e, x, z) => [e.u - e.dv * (x * w + o), e.v + e.du * (x * w + o), z], b0 = hs[0], b1 = hs[1], t = 0.09 + dz, r = 0.02; const P = (x, k, up) => C(k ? q : p, x, (k ? b1 : b0) + up);
      m.face([P(1, 0, t), P(-1, 0, t), P(-1, 1, t), P(1, 1, t)], 'S'); m.face([P(-1, 0, -r), P(-1, 1, -r), P(-1, 1, t), P(-1, 0, t)], 'S'); m.face([P(1, 1, -r), P(1, 0, -r), P(1, 0, t), P(1, 1, t)], 'S');
      if (!far) { m.face([P(1, 0, -r), P(-1, 0, -r), P(-1, 0, t), P(1, 0, t)], 'S'); m.face([P(-1, 1, -r), P(1, 1, -r), P(1, 1, t), P(-1, 1, t)], 'S'); } s += l; } }
}

export function homeMesh(home, L, base, far = false) {
  const out = { pos: [], nrm: [], uv: [], look: [], idx: [] }, { ux, uy, vx, vy } = home.axes, lift = home.z0 - base + PLAN.yard.up;
  const join = (a) => { const b = out.pos.length / 3; for (const k of ['pos', 'nrm', 'uv', 'look']) for (const e of a[k]) out[k].push(e); for (const i of a.idx) out.idx.push(b + i); };
  // from the home's own directions (x = u, y up from the yard, z = -v) into the world's
  const turn = (a) => { const P = [], N = [], T = (X, Z) => [X * ux - Z * vx, -(X * uy - Z * vy)]; for (let i = 0; i < a.pos.length; i += 3) { const [x, z] = T(a.pos[i], a.pos[i + 2]), [nx, nz] = T(a.nrm[i], a.nrm[i + 2]); P.push(home.x + x, a.pos[i + 1] + lift, -home.y + z); N.push(nx, a.nrm[i + 1], nz); } return { ...a, pos: P, nrm: N }; };
  const m = new Faces(L); house(m, far); garage(m, far); yard(m, home, far); parapets(m, home, far); join(turn(m));
  // what is in its windows and doors: chosen from its own spot on the map, as every house's (windows.js)
  // (from the first spot there on which the front door is shut and has its string of marigolds)
  const v = { roof: 'gable', openings: m.openings }, h = { x: home.x, y: home.y, tint: LOOKS.wood, trade: 0 }; for (let k = 0; k < 400; k++) { h.x = home.x + k; const c = choose(h, v)[0]; if (c.toran && !c.ajar && c.style === 0) break; }
  join(turn(dress(h, v, L, far)));
  walls(home, L, base, far, join);
  return out;
}
