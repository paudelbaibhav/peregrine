// The ghost's light copy of a car (ghostcar.js): the outside of the game's model alone, in a few thousand triangles, as one file.
//   node tools/ghost/make_ghost.mjs [model.glb] [out.bin] [triangles of the body] [of one wheel]
//   for the Sabre as it is: node tools/ghost/make_ghost.mjs sabre_wrs_v2.glb cars/sabre_ghost.bin 4400 300
// A see-through car shows its outline and its big shapes, nothing else, so the cabin, the lamps' insides, handles, badges and grilles stay out.
// The triangles are folded together where that changes the shape least (Garland and Heckbert's error measure). No package needed; half a minute.
// The file: 'PGGH', points, triangles, 4 wheel middles (x y z, m, float); then per point x y z in 0.1 mm and the wheel it belongs to
// (0: the body, 1 to 4: FL FR RL RR) as Int16, its normal as Int8 x 3 and a spare byte; then the triangles as Uint16.
import fs from 'node:fs';
const [src = 'sabre_wrs_v2.glb', out = 'cars/sabre_ghost.bin', nBody = 4400, nWheel = 300] = process.argv.slice(2);
export const BODY = /^Sabre_(Body_Shell|Hood|Trunk_Lid|Spoiler|Bumper_(Front|Rear)|Lower(Front|Rear)|Door_\w+|Glass_\w+|Headlamp_[LR]|Taillamp_[LR]|Mirror_[LR]|Sills|ArchTrim|ScoopMouth|Fin)$/, WHEEL = /^Sabre_(Rim|Tyre)_/;
const TAGS = ['FL', 'FR', 'RL', 'RR'];

const file = fs.readFileSync(src), jl = file.readUInt32LE(12), J = JSON.parse(file.subarray(20, 20 + jl)), bin = file.subarray(28 + jl);
function read(i) {
  const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], step = v.byteStride || n * T.BYTES_PER_ELEMENT, o = new Float64Array(a.count * n);
  const at = (v.byteOffset || 0) + (a.byteOffset || 0), get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE', 5121: 'readUInt8' }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) o[k * n + c] = bin[get](at + k * step + c * T.BYTES_PER_ELEMENT); return o;
}
// what is taken: triangles as a soup of points in the car's own metres
const body = [], wheel = [], mids = {};
(function walk(i, at) {
  const o = J.nodes[i], p = (o.translation || [0, 0, 0]).map((v, k) => v + at[k]); if (o.rotation || o.scale || o.matrix) throw new Error(`${o.name} is turned or scaled: apply that in Blender first`);
  const w = /^Wheel_(..)$/.exec(o.name); if (w) mids[w[1]] = p;
  const to = BODY.test(o.name) ? body : WHEEL.test(o.name) && /_FL$/.test(o.name) ? wheel : null;
  if (to && o.mesh != null) for (const q of J.meshes[o.mesh].primitives) { const P = read(q.attributes.POSITION), I = read(q.indices); for (const k of I) to.push(P[3 * k] + p[0], P[3 * k + 1] + p[1], P[3 * k + 2] + p[2]); }
  for (const c of o.children || []) walk(c, p);
})(J.scenes[0].nodes[0], [0, 0, 0]);

// points closer than `weld` become one; then edges are folded, the cheapest first, until `want` triangles are left
export function simplify(soup, want, weld = 0.004) {
  const ids = new Map(), V = [], F = [], key = (x, y, z) => `${Math.round(x / weld)},${Math.round(y / weld)},${Math.round(z / weld)}`;
  for (let i = 0; i < soup.length; i += 9) { const t = [0, 3, 6].map((k) => { const p = soup.slice(i + k, i + k + 3), h = key(...p); let v = ids.get(h); if (v == null) { ids.set(h, v = V.length); V.push(p); } return v; }); if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) F.push(t); }
  const Q = V.map(() => new Float64Array(10)), of = V.map(() => new Set()), alive = F.map(() => true); let left = F.length;
  const cross = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
  const plane = (q, n, p, k) => { const l = Math.hypot(...n); if (l < 1e-12) return; const [a, b, c] = n.map((x) => x / l), d = -(a * p[0] + b * p[1] + c * p[2]); [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d].forEach((x, i) => { q[i] += x * k; }); };
  const edges = new Map(), ek = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  F.forEach((t, f) => { const n = cross(...t.map((v) => V[v])), k = Math.hypot(...n) / 2; for (const v of t) { of[v].add(f); plane(Q[v], n, V[t[0]], k); } for (let i = 0; i < 3; i++) { const e = ek(t[i], t[(i + 1) % 3]); (edges.get(e) || edges.set(e, []).get(e)).push(f); } });
  // an open rim keeps its line: a wall straight up from it, heavy
  for (const [e, fs_] of edges) if (fs_.length === 1) { const a = Math.floor(e / 1e6), b = e % 1e6, n = cross(...F[fs_[0]].map((v) => V[v])), d = V[b].map((x, i) => x - V[a][i]), m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], k = (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) * 2; plane(Q[a], m, V[a], k); plane(Q[b], m, V[a], k); }
  const cost = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const heap = [], stamp = V.map(() => 0), up = (h) => { heap.push(h); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k].c < heap[m].c) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  const best = (a, b) => { const q = Q[a].map((x, i) => x + Q[b][i]), [A, B, C, D, E, G, H, I, K] = q, det = A * (E * I - G * G) - B * (B * I - G * C) + C * (B * G - E * C), pa = V[a], pb = V[b], mid = pa.map((x, i) => (x + pb[i]) / 2), list = [pa, pb, mid];
    if (Math.abs(det) > 1e-14) { const p = [-(D * (E * I - G * G) - B * (H * I - G * K) + C * (H * G - E * K)) / det, -(A * (H * I - K * G) - D * (B * I - G * C) + C * (B * K - H * C)) / det, -(A * (E * K - G * H) - B * (B * K - H * C) + D * (B * G - E * C)) / det], l = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]); if (Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]) < l) list.push(p); }
    let c = Infinity, p = null; for (const x of list) { const k = cost(q, x); if (k < c) { c = k; p = x; } } return { a, b, p, c: Math.max(c, 0) + 1e-9 * Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]), s: stamp[a] + stamp[b] }; };
  for (const e of edges.keys()) up(best(Math.floor(e / 1e6), e % 1e6));
  const gone = V.map(() => false);
  while (left > want && heap.length) {
    const h = pop(); if (gone[h.a] || gone[h.b] || h.s !== stamp[h.a] + stamp[h.b]) continue;
    let bad = false; for (const v of [h.a, h.b]) for (const f of of[v]) { const t = F[f]; if (t.includes(h.a) && t.includes(h.b)) continue; const p0 = t.map((k) => V[k]), n0 = cross(...p0), n1 = cross(...t.map((k) => (k === v ? h.p : V[k]))), d = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]; if (d < 0.25 * Math.hypot(...n0) * Math.hypot(...n1)) { bad = true; break; } }
    if (bad) continue;
    V[h.a] = h.p; gone[h.b] = true; for (let i = 0; i < 10; i++) Q[h.a][i] += Q[h.b][i];
    for (const f of [...of[h.b]]) { const t = F[f]; if (t.includes(h.a)) { alive[f] = false; left--; for (const k of t) of[k].delete(f); } else { t[t.indexOf(h.b)] = h.a; of[h.a].add(f); } }
    stamp[h.a]++; const round = new Set(); for (const f of of[h.a]) for (const k of F[f]) if (k !== h.a) round.add(k); for (const k of round) up(best(h.a, k));
  }
  return { V, F: F.filter((t, f) => alive[f]) };
}
// smooth where the shape is smooth, an edge where it folds more than `fold` degrees
export function shade({ V, F }, fold = 38) {
  const N = F.map((t) => { const [a, b, c] = t.map((v) => V[v]), u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; }), of = V.map(() => []); F.forEach((t, f) => t.forEach((v) => of[v].push(f)));
  const lim = Math.cos(fold * Math.PI / 180), P = [], Nn = [], I = [], seen = new Map();
  F.forEach((t, f) => t.forEach((v) => { const m = N[f], ml = Math.hypot(...m) || 1, n = [0, 0, 0]; for (const g of of[v]) { const q = N[g], l = Math.hypot(...q) || 1; if ((q[0] * m[0] + q[1] * m[1] + q[2] * m[2]) / l / ml > lim) for (let i = 0; i < 3; i++) n[i] += q[i]; } const l = Math.hypot(...n) || 1, nn = n.map((x) => Math.round(x / l * 127)), k = `${v},${nn.map((x) => Math.round(x / 18))}`; let i = seen.get(k); if (i == null) { seen.set(k, i = P.length); P.push(V[v]); Nn.push(nn); } I.push(i); }));
  return { P, N: Nn, I };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const b = shade(simplify(body, +nBody)), w = shade(simplify(wheel.map((v, i) => v - mids.FL[i % 3]), +nWheel, 0.008)), parts = [[b, 0, [0, 0, 0], 1]];
  // one wheel stands at all four corners; on the right side it is turned half round, not mirrored, so its outside stays outside
  TAGS.forEach((t, i) => parts.push([w, i + 1, mids[t], t[1] === 'L' ? 1 : -1]));
  const nv = parts.reduce((s, p) => s + p[0].P.length, 0), ni = parts.reduce((s, p) => s + p[0].I.length, 0); if (nv > 65535) throw new Error('too many points');
  const buf = Buffer.alloc(12 + 48 + nv * 12 + ni * 2); buf.write('PGGH', 0, 'latin1'); buf.writeUInt32LE(nv, 4); buf.writeUInt32LE(ni / 3, 8); TAGS.forEach((t, i) => mids[t].forEach((v, k) => buf.writeFloatLE(v, 12 + 12 * i + 4 * k)));
  let v = 60, x = 60 + nv * 12, base = 0;
  for (const [m, tag, at, s] of parts) {
    m.P.forEach((p, i) => { [p[0] * s + at[0], p[1] + at[1], p[2] * s + at[2]].forEach((c, k) => buf.writeInt16LE(Math.round(c * 1e4), v + 2 * k)); buf.writeInt16LE(tag, v + 6); const n = m.N[i]; buf.writeInt8(n[0] * s, v + 8); buf.writeInt8(n[1], v + 9); buf.writeInt8(n[2] * s, v + 10); v += 12; });
    for (const i of m.I) { buf.writeUInt16LE(i + base, x); x += 2; } base += m.P.length;
  }
  fs.writeFileSync(out, buf); console.log(`${out}: ${ni / 3} triangles (body ${b.I.length / 3} from ${body.length / 9}, a wheel ${w.I.length / 3} from ${wheel.length / 9}), ${nv} points, ${(buf.length / 1024).toFixed(0)} KB`);
}
