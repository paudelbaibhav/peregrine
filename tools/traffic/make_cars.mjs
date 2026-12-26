// The light copies of our own cars that drive in the traffic (trafficcars.js): the outside alone, in three sizes, as one file each.
//   node tools/traffic/make_cars.mjs kunai_s4.glb cars/kunai_traffic.bin        (needs python3 with Pillow, only to unpack the model's own little colour chart)
// What stays: every panel by itself with the gap round it, glass (dark: no cabin behind it), lamps by what they do, trim with its own colour, the plate, one wheel drawn four times. What goes: the cabin, badges, stripes and
// wings (plain cars), the lenses over the lamps. Triangles are folded together where that changes the shape least (as tools/ghost/make_ghost.mjs); lamps, plates and rims are held longer.
// Every point also knows how much sky it sees (`ao`), worked out here: the dark under a bumper, in a wheel arch, behind a grille.
// The file, deflated: 'PGTC', sizes (3), then a wheel's middles (4 x 3 float), half length, half width, height (float), then for each size: points, triangles (u32), the points (16 bytes: x y z int16 in 0.2 mm,
// ao u8, kind u8, normal int8 x 3, wheel u8, colour u8 x 3 (a plate: its u and v), spare) and the triangles (u16 x 3).
import fs from 'node:fs'; import zlib from 'node:zlib'; import { spawnSync } from 'node:child_process';
const [src, out, whose = ''] = process.argv.slice(2);      // (whose: `friend`: another player's car keeps its wing, which the plain cars of the traffic go without: tools/friends/all.sh)
if (!out) { console.log('make_cars.mjs model.glb out.bin [friend]'); process.exit(1); }
export const KIND = { paint: 0, glass: 1, matte: 2, gloss: 3, metal: 4, rubber: 5, head: 6, tail: 7, brake: 8, left: 9, right: 10, plate: 11 };
const SIZES = [[whose === 'friend' ? 24000 : 21000, 1500], [5200, 420], [900, 90]], TAGS = ['FL', 'FR', 'RL', 'RR'];      // triangles of the body and of a wheel
const OFF = whose === 'friend' ? /^(Cabin|Steer|Horn|Stalk|Meter|Needle|Screen|Pedal|Handbrake|Seat|Button|Lamp_|Gear|Belt|Driver|Roof_Lamp|Window_|Shade)|Badge|MirrorGlass_C|Mats|Repeater|Wiper|_Disc|Caliper|DiscHat|FloorPan/i
  : /^(Cabin|Steer|Horn|Stalk|Meter|Needle|Screen|Pedal|Handbrake|Seat|Button|Lamp_|Gear|Belt|Driver|Roof_Lamp|Window_|Shade)|Badge|Winglet|MirrorGlass_C|Spoiler|Mats|Repeater|Wiper|_Disc|Caliper|DiscHat|FloorPan|Stripe|Decal|Number/i, SHOW = /^Sabre_/;
const MAT = { Paint: 'paint', Stripe: 'paint', Glass: 'glass', BlackPlastic: 'matte', SuedeDark: 'matte', Carbon: 'gloss', GlossBlack: 'gloss', LensClear: null, LensRed: 'tail', Kit: 'kit', HeadBeam: 'head', FogBeam: 'head', DRL: 'head', TailLight: 'tail', BrakeLight: 'brake', Reflector: 'tail', ReverseLight: 'head', Indicator_L: 'left', Indicator_R: 'right', Rim: 'metal', Disc: 'metal', Tyre: 'rubber', Mirror_L: 'gloss', Mirror_R: 'gloss', Mirror_C: 'gloss', Plate: 'plate' };
const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
const file = fs.readFileSync(src), jl = file.readUInt32LE(12), J = JSON.parse(file.subarray(20, 20 + jl)), bin = file.subarray(28 + jl);
function read(i) {
  const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], B = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], step = v.byteStride || n * B, o = new Float64Array(a.count * n), at = (v.byteOffset || 0) + (a.byteOffset || 0), get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE', 5121: 'readUInt8' }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) o[k * n + c] = bin[get](at + k * step + c * B); return o;
}
// the chart of small colours that most little parts are painted from, and beside it how rough and how metal each is
function chart(tex) { const im = J.images[J.textures[tex.index].source ?? J.textures[tex.index].extensions?.EXT_texture_webp?.source], v = J.bufferViews[im.bufferView], f = `/tmp/chart_${process.pid}`; fs.writeFileSync(f, bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); const r = spawnSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nopen(sys.argv[1]+".o","wb").write(im.width.to_bytes(4,"little")+im.height.to_bytes(4,"little")+im.tobytes())', f]); if (r.status) throw new Error(String(r.stderr)); const b = fs.readFileSync(f + '.o'); fs.unlinkSync(f); fs.unlinkSync(f + '.o'); const w = b.readUInt32LE(0), h = b.readUInt32LE(4); return (u, q) => { const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w))), y = Math.min(h - 1, Math.max(0, Math.floor((q - Math.floor(q)) * h))), o = 8 + 3 * (y * w + x); return [b[o], b[o + 1], b[o + 2]]; }; }
const kit = J.materials.find((m) => m.name === 'Sabre_Kit').pbrMetallicRoughness, colourAt = chart(kit.baseColorTexture), ormAt = chart(kit.metallicRoughnessTexture);

// what is taken: triangles as soups, each with its group (a panel, one kind and colour), in the car's own metres
const groups = [], body = [], wheel = [], mids = {}, key2 = new Map(); let plates = null;
const groupOf = (node, kind, col) => { const k = `${node}|${kind}|${col.map((c) => c >> 3)}`; let g = key2.get(k); if (g == null) { key2.set(k, g = groups.length); groups.push({ node, kind: KIND[kind], col }); } return g; };
(function walk(i, at) {
  const o = J.nodes[i], p = (o.translation || [0, 0, 0]).map((v, k) => v + at[k]); if (o.rotation || o.scale || o.matrix) throw new Error(`${o.name} is turned or scaled: apply that in Blender first`);
  const w = /^Wheel_(..)$/.exec(o.name); if (w) mids[w[1]] = p; const inWheel = /^Sabre_(Rim|Tyre)_(..)$/.exec(o.name), to = OFF.test(o.name) || !SHOW.test(o.name) ? null : inWheel ? (inWheel[2] === 'FL' ? wheel : null) : body;
  if (to && o.mesh != null) for (const q of J.meshes[o.mesh].primitives) {
    const m = J.materials[q.material], name = m.name.replace('Sabre_', ''); let kind = MAT[name]; if (kind === null) continue; if (kind === undefined) kind = 'matte'; if (kind === 'plate' && to === wheel) kind = 'matte';
    const P = read(q.attributes.POSITION), I = read(q.indices), UV = q.attributes.TEXCOORD_0 != null ? read(q.attributes.TEXCOORD_0) : null, base = (m.pbrMetallicRoughness.baseColorFactor || [1, 1, 1]).slice(0, 3).map(srgb);
    for (let t = 0; t < I.length; t += 3) { let k2 = kind, col = base; if (kind === 'kit') { const u = (UV[2 * I[t]] + UV[2 * I[t + 1]] + UV[2 * I[t + 2]]) / 3, v = (UV[2 * I[t] + 1] + UV[2 * I[t + 1] + 1] + UV[2 * I[t + 2] + 1]) / 3, r = ormAt(u, v); col = colourAt(u, v); k2 = r[2] > 128 ? 'metal' : r[1] < 90 ? 'gloss' : 'matte'; } if (kind === 'rubber') col = [26, 26, 27]; if (kind === 'metal') col = [150, 152, 155]; if (kind === 'paint') col = [255, 255, 255]; if (kind === 'glass') col = [10, 13, 14];
      if (kind === 'plate') { plates ??= []; }
      const tri = [0, 1, 2].map((c) => [P[3 * I[t + c]] + p[0], P[3 * I[t + c] + 1] + p[1], P[3 * I[t + c] + 2] + p[2]]); if (/In$/.test(o.name) && kind === 'kit') { /* a lamp's bowl keeps its colour */ }
      to.push([tri, groupOf(to === wheel ? 'wheel' : o.name, k2, col)]); }
  }
  for (const c of o.children || []) walk(c, p);
})(J.scenes[0].nodes[0], [0, 0, 0]);
const off = wheel.map(([t, g]) => [t.map((p) => p.map((v, i) => v - mids.FL[i])), g]);
{ // behind the spokes: a dark dish, or one looks through the wheel at nothing
  let r = 0; for (const [t, g] of off) if (groups[g].kind === KIND.metal) for (const p of t) r = Math.max(r, Math.hypot(p[0], p[1])); const G = groupOf('dish', 'matte', [16, 16, 17]), zs = off.flatMap(([t]) => t.map((p) => p[2])), z = (Math.min(...zs) + Math.max(...zs)) / 2, side = -Math.sign(mids.FL[2]) || 1; for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * Math.PI, b = (k + 1) / 20 * 2 * Math.PI, A = [Math.cos(a) * r, Math.sin(a) * r, z], B = [Math.cos(b) * r, Math.sin(b) * r, z]; off.push([side < 0 ? [[0, 0, z], A, B] : [[0, 0, z], B, A], G]); } }
if (process.env.LIST) { const n = {}; for (const [, g] of body) { const q = groups[g]; n[q.node] = (n[q.node] || 0) + 1; } console.log(n); process.exit(0); }

// the gaps round doors, bonnet and lids are 3 or 4 mm: thinner than anything that is kept here, so they came and went along their length. Drawn back to GAP they stay whole, with the dark of the seam behind them
{ const GAP = 0.0085, CELL = 0.012, PANEL = /Door|Hood$|Trunk|FuelFlap|Bumper/, nodes = [...new Set(body.map(([, g]) => groups[g].node))], idOf = new Map(nodes.map((n, i) => [n, i])), grid = new Map(), key = (x, y, z) => (Math.floor(x / CELL) + 400) * 1e6 + (Math.floor(y / CELL) + 400) * 1e3 + Math.floor(z / CELL) + 400, put = (p, n) => { const k = key(...p); (grid.get(k) || grid.set(k, []).get(k)).push([p, n]); };
  for (const [t, g] of body) if (groups[g].kind === KIND.paint) { const n = idOf.get(groups[g].node); for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), m = Math.max(1, Math.ceil(l / 0.004)); for (let k = 0; k < m; k++) put(a.map((v, j) => v + (b[j] - v) * k / m), n); } }
  const done = new Map(); let moved = 0;
  const away = (p, n) => { const h = p.map((v) => Math.round(v * 5e3)).join() + '|' + n; let q = done.get(h); if (q) return q; let d = GAP, best = null; const c = p.map((v) => Math.floor(v / CELL)); for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const [o, m] of grid.get((c[0] + x + 400) * 1e6 + (c[1] + y + 400) * 1e3 + c[2] + z + 400) || []) if (m !== n) { const e = Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]); if (e < d) { d = e; best = o; } }
    q = best && d > 1e-4 ? p.map((v, j) => v + (v - best[j]) / d * (GAP - d)) : p; if (q !== p) moved++; done.set(h, q); return q; };
  for (const e of body) if (groups[e[1]].kind === KIND.paint && PANEL.test(groups[e[1]].node)) { const n = idOf.get(groups[e[1]].node); e[0] = e[0].map((p) => away(p, n)); } console.log(`${moved} points drawn back from the gaps`); }

const cross = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
const HOLD = { [KIND.head]: 5, [KIND.tail]: 5, [KIND.brake]: 4, [KIND.left]: 3, [KIND.right]: 3, [KIND.plate]: 40, [KIND.glass]: 2, [KIND.metal]: 1.6, [KIND.paint]: 2.2 };
// points of one group closer than `weld` become one; then edges are folded, the cheapest first, until `want` triangles are left. (Garland and Heckbert)
function simplify(tris, want, weld) {
  const ids = new Map(), V = [], F = [], FG = [];
  for (const [t, g] of tris) { const f = t.map((p) => { const h = `${g}|${Math.round(p[0] / weld)},${Math.round(p[1] / weld)},${Math.round(p[2] / weld)}`; let v = ids.get(h); if (v == null) { ids.set(h, v = V.length); V.push(p); } return v; }); if (f[0] !== f[1] && f[1] !== f[2] && f[2] !== f[0]) { F.push(f); FG.push(g); } }
  const Q = V.map(() => new Float64Array(10)), of = V.map(() => new Set()), alive = F.map(() => true); let left = F.length;
  const plane = (q, n, p, k) => { const l = Math.hypot(...n); if (l < 1e-12) return; const [a, b, c] = n.map((x) => x / l), d = -(a * p[0] + b * p[1] + c * p[2]); [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d].forEach((x, i) => { q[i] += x * k; }); };
  const edges = new Map(), ek = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  F.forEach((t, f) => { const n = cross(...t.map((v) => V[v])), hold = HOLD[groups[FG[f]].kind] || 1, k = Math.hypot(...n) / 2 * hold * (/Handle|SeamBack/.test(groups[FG[f]].node) ? 6 : 1); for (const v of t) { of[v].add(f); plane(Q[v], n, V[t[0]], k); } for (let i = 0; i < 3; i++) { const e = ek(t[i], t[(i + 1) % 3]); (edges.get(e) || edges.set(e, []).get(e)).push(f); } });
  for (const [e, fs_] of edges) if (fs_.length === 1) { const a = Math.floor(e / 1e6), b = e % 1e6, n = cross(...F[fs_[0]].map((v) => V[v])), d = V[b].map((x, i) => x - V[a][i]), m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], k = (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) * 2 * (HOLD[groups[FG[fs_[0]]].kind] || 1); plane(Q[a], m, V[a], k); plane(Q[b], m, V[a], k); }
  const cost = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const heap = [], stamp = V.map(() => 0), up = (h) => { heap.push(h); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k].c < heap[m].c) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  const best = (a, b) => { const q = Q[a].map((x, i) => x + Q[b][i]), [A, B, C, D, E, G, H, I, K] = q, det = A * (E * I - G * G) - B * (B * I - G * C) + C * (B * G - E * C), pa = V[a], pb = V[b], mid = pa.map((x, i) => (x + pb[i]) / 2), list = [pa, pb, mid], far = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    if (Math.abs(det) > 1e-14) { const p = [-(D * (E * I - G * G) - B * (H * I - G * K) + C * (H * G - E * K)) / det, -(A * (H * I - K * G) - D * (B * I - G * C) + C * (B * K - H * C)) / det, -(A * (E * K - G * H) - B * (B * K - H * C) + D * (B * G - E * C)) / det]; if (Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]) < far) list.push(p); }
    let c = Infinity, p = null; for (const x of list) { const k = cost(q, x); if (k < c) { c = k; p = x; } } return { a, b, p, c: Math.max(c, 0) + 1e-9 * far, s: stamp[a] + stamp[b] }; };
  for (const e of edges.keys()) up(best(Math.floor(e / 1e6), e % 1e6));
  const gone = V.map(() => false);
  while (left > want && heap.length) {
    const h = pop(); if (gone[h.a] || gone[h.b] || h.s !== stamp[h.a] + stamp[h.b]) continue;
    let bad = false; for (const v of [h.a, h.b]) for (const f of of[v]) { const t = F[f]; if (t.includes(h.a) && t.includes(h.b)) continue; const n0 = cross(...t.map((k) => V[k])), n1 = cross(...t.map((k) => (k === v ? h.p : V[k]))); if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.25 * Math.hypot(...n0) * Math.hypot(...n1)) { bad = true; break; } }
    if (bad) continue;
    V[h.a] = h.p; gone[h.b] = true; for (let i = 0; i < 10; i++) Q[h.a][i] += Q[h.b][i];
    for (const f of [...of[h.b]]) { const t = F[f]; if (t.includes(h.a)) { alive[f] = false; left--; for (const k of t) of[k].delete(f); } else { t[t.indexOf(h.b)] = h.a; of[h.a].add(f); } }
    stamp[h.a]++; const round = new Set(); for (const f of of[h.a]) for (const k of F[f]) if (k !== h.a) round.add(k); for (const k of round) up(best(h.a, k));
  }
  const keep = F.map((_, f) => f).filter((f) => alive[f]); return { V, F: keep.map((f) => F[f]), G: keep.map((f) => FG[f]) };
}
// smooth where the shape is smooth, an edge where it folds more than `fold` degrees
function shade({ V, F, G }, fold = 34) {
  const N = F.map((t) => cross(...t.map((v) => V[v]))), of = V.map(() => []); F.forEach((t, f) => t.forEach((v) => of[v].push(f)));
  const lim = Math.cos(fold * Math.PI / 180), P = [], Nn = [], Gg = [], I = new Array(F.length * 3), len = N.map((n) => Math.hypot(...n) || 1);
  // round each point the triangles that run into each other smoothly share one point; the others get their own
  of.forEach((fs_, v) => { const top = new Map(fs_.map((f) => [f, f])), root = (f) => { while (top.get(f) !== f) f = top.get(f); return f; }; for (let a = 0; a < fs_.length; a++) for (let b = a + 1; b < fs_.length; b++) { const m = N[fs_[a]], q = N[fs_[b]], shared = F[fs_[a]].some((x) => x !== v && F[fs_[b]].includes(x)); if (shared && (m[0] * q[0] + m[1] * q[1] + m[2] * q[2]) / len[fs_[a]] / len[fs_[b]] > lim) top.set(root(fs_[a]), root(fs_[b])); }
    const at = new Map(); for (const f of fs_) { const r = root(f); let i = at.get(r); if (i == null) { at.set(r, i = P.length); P.push(V[v]); Nn.push([0, 0, 0]); Gg.push(G[f]); } for (let k = 0; k < 3; k++) Nn[i][k] += N[f][k]; I[3 * f + F[f].indexOf(v)] = i; } });
  for (const n of Nn) { const l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) n[k] = Math.round(n[k] / l * 127); }
  return { P, N: Nn, G: Gg, I };
}
// how much sky each point sees: rays up and out against the middle size, the ground below counting as a dim one
function skylight(P, N, mesh, ground) {
  const T = mesh.F.map((t) => t.map((v) => mesh.V[v])), cell = 0.12, min = [0, 1, 2].map((k) => Math.min(...T.map((t) => Math.min(t[0][k], t[1][k], t[2][k]))) - 0.01), max = [0, 1, 2].map((k) => Math.max(...T.map((t) => Math.max(t[0][k], t[1][k], t[2][k]))) + 0.01), dim = max.map((v, k) => Math.ceil((v - min[k]) / cell)), grid = new Map();
  T.forEach((t, i) => { const lo = [0, 1, 2].map((k) => Math.floor((Math.min(t[0][k], t[1][k], t[2][k]) - min[k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(t[0][k], t[1][k], t[2][k]) - min[k]) / cell)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const c = (x * dim[1] + y) * dim[2] + z; (grid.get(c) || grid.set(c, []).get(c)).push(i); } });
  const hit = (o, d) => { let t = 0; const seen = new Set(); while (t < 1.1) { const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], c = p.map((v, k) => Math.floor((v - min[k]) / cell)); if (c.some((v, k) => v < 0 || v >= dim[k])) return false; for (const i of grid.get((c[0] * dim[1] + c[1]) * dim[2] + c[2]) || []) { if (seen.has(i)) continue; seen.add(i); const [A, B, C] = T[i], e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(a) < 1e-10) continue; const f = 1 / a, s = [o[0] - A[0], o[1] - A[1], o[2] - A[2]], u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]); if (u < 0 || u > 1) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) continue; const k = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]); if (k > 0.004) return true; } t += cell * 0.7; } return false; };
  const R = []; for (let k = 0; k < 40; k++) { const z = 1 - (k + 0.5) / 40, a = k * 2.39996, r = Math.sqrt(1 - z * z); R.push([Math.cos(a) * r, Math.sin(a) * r, z]); }
  return P.map((p, i) => { const n = N[i].map((v) => v / 127), a = Math.abs(n[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0], u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], l = Math.hypot(...u), U = u.map((v) => v / l), W = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]], o = p.map((v, k) => v + n[k] * 0.012); let s = 0, t = 0;
    for (const [x, y, z] of R) { const d = [0, 1, 2].map((k) => U[k] * x + W[k] * y + n[k] * z); t += z; if (hit(o, d)) continue; if (d[1] < 0) { const far = (o[1] - ground) / -d[1]; s += z * (0.25 + 0.55 * Math.min(1, far / 3)); } else s += z; } return Math.round(255 * Math.min(1, s / t)); });
}
const sizes = SIZES.map(([b, w], i) => [simplify(body, b, [0.0012, 0.003, 0.02][i]), simplify(off, w, [0.0015, 0.004, 0.012][i])]); const low = (l) => Math.min(...l.V.map((p) => p[1])), foot = mids.FL[1] + low(sizes[1][1]);
let half = [0, 0, 0]; for (const [t] of body) for (const p of t) half = [Math.max(half[0], Math.abs(p[0])), Math.max(half[1], Math.abs(p[2])), Math.max(half[2], p[1])];
const bufs = [], head = Buffer.alloc(8 + 48 + 12); head.write('PGTC', 0, 'latin1'); head.writeUInt32LE(SIZES.length, 4); TAGS.forEach((t, i) => mids[t].forEach((v, k) => head.writeFloatLE(v, 8 + 12 * i + 4 * k))); half.forEach((v, k) => head.writeFloatLE(v, 56 + 4 * k)); bufs.push(head);
const shape = { V: sizes[1][0].V.slice(), F: sizes[1][0].F.slice() }; for (const t of TAGS) { const n = shape.V.length, s = t[1] === 'L' ? 1 : -1; for (const p of sizes[2][1].V) shape.V.push([p[0] * s + mids[t][0], p[1] + mids[t][1], p[2] * s + mids[t][2]]); for (const f of sizes[2][1].F) shape.F.push(f.map((v) => v + n)); }
const say = []; sizes.forEach(([bs, ws], level) => {
  const b = shade(bs), w = shade(ws), parts = [[b, 0, [0, 0, 0], 1], ...TAGS.map((t, i) => [w, i + 1, mids[t], t[1] === 'L' ? 1 : -1])], nv = parts.reduce((s, p) => s + p[0].P.length, 0), ni = parts.reduce((s, p) => s + p[0].I.length, 0); if (nv > 65535) throw new Error(`${nv} points`);
  const buf = Buffer.alloc(8 + nv * 16 + ni * 2); buf.writeUInt32LE(nv, 0); buf.writeUInt32LE(ni / 3, 4); let v = 8, x = 8 + nv * 16, base = 0;
  for (const [m, tag, at, s] of parts) { const P = m.P.map((p) => [p[0] * s + at[0], p[1] + at[1], p[2] * s + at[2]]), N = m.N.map((n) => [n[0] * s, n[1], n[2] * s]), ao = skylight(P, N, shape, foot);
    const box = {}; m.P.forEach((p, i) => { const g = groups[m.G[i]]; if (g.kind === KIND.plate) { const q = (box[Math.sign(p[0])] ??= [Infinity, -Infinity, Infinity, -Infinity]); q[0] = Math.min(q[0], p[2]); q[1] = Math.max(q[1], p[2]); q[2] = Math.min(q[2], p[1]); q[3] = Math.max(q[3], p[1]); } });
    P.forEach((p, i) => { const g = groups[m.G[i]], n = N[i]; let col = g.col; if (g.kind === KIND.plate) { const q = box[Math.sign(p[0])], u = (p[2] - q[0]) / (q[1] - q[0]), e = (p[1] - q[2]) / (q[3] - q[2]); col = [Math.round(255 * (p[0] < 0 ? u : 1 - u)), Math.round(255 * e), 0]; } p.forEach((c, k) => buf.writeInt16LE(Math.round(c * 5e3), v + 2 * k)); buf[v + 6] = ao[i]; buf[v + 7] = g.kind; n.forEach((c, k) => buf.writeInt8(Math.max(-127, Math.min(127, c)), v + 8 + k)); buf[v + 11] = tag; col.forEach((c, k) => { buf[v + 12 + k] = c; }); v += 16; });
    for (const i of m.I) { buf.writeUInt16LE(i + base, x); x += 2; } base += m.P.length; }
  bufs.push(buf); say.push(`${ni / 3} triangles, ${nv} points`);
});
const all = Buffer.concat(bufs), z = zlib.deflateSync(all, { level: 9 }); fs.writeFileSync(out, z); console.log(`${out}: ${say.join('; ')}; ${(z.length / 1024).toFixed(0)} KB (${(all.length / 1024).toFixed(0)} unpacked), from ${body.length} triangles; ${half.map((v) => v.toFixed(2)).join(' x ')}`);
