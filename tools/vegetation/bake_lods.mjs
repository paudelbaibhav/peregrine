// Detail levels for the trees (Dec 22, the optimization round). Reads each tree of vegetation/trees.json, writes
// vegetation/<id>_lod.glb with three levels of leaves and trunk (leaves_0, trunk_0, ... trunk_2) and the same two pictures.
//   level 0  the tree as Infinigen made it; every leaf card cut close to its leaves (the same 2 triangles: only the empty
//            corners go, which were 80 to 90 % of what the graphics card started to draw for it)
//   level 1  about half (55 %) of the leaf cards, each a little bigger, so the crown covers the same; the trunk to a third
//   level 2  a third of the cards, bigger again; the trunk to a quarter (a sixth and a tenth showed: spiky crowns, ragged trunks)
// How much bigger is measured, not guessed: each level is drawn here from 6 sides at the distance it starts at, and the
// cards' size is changed until it hides as much of the background as the full tree does (within 1 %).
//   once, in a folder outside the repo:  npm i meshoptimizer        (MIT licence)
//   NODELIBS=<that folder> node tools/vegetation/bake_lods.mjs
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { readPNG } from '../../pngread.js';
const DIR = path.resolve(import.meta.dirname, '../../vegetation'), req = createRequire(process.env.NODELIBS + '/x.js');
const { MeshoptSimplifier, MeshoptEncoder } = await import(pathToFileURL(req.resolve('meshoptimizer')).href); await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
export const LEVELS = [{ leaves: 1, trunk: 1, from: 6, edge: 5 }, { leaves: 0.55, trunk: 0.34, from: 32, edge: 9 }, { leaves: 0.32, trunk: 0.26, from: 100, edge: 14 }];
const PX = 1 / (2 * Math.tan(Math.PI / 6)) * 927;            // pixels a metre covers at 1 m, on the laptop's own screen

// ---------- glTF in and out
const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function readGLB(f) {
  const b = fs.readFileSync(f), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), bo = 28 + jl;
  const view = (i) => { const v = j.bufferViews[i]; return b.subarray(bo + (v.byteOffset || 0), bo + (v.byteOffset || 0) + v.byteLength); };
  const acc = (i) => { const a = j.accessors[i], v = view(a.bufferView), C = T[a.componentType], n = NUM[a.type] * a.count; if (j.bufferViews[a.bufferView].byteStride) throw new Error('interleaved'); return new C(v.buffer.slice(v.byteOffset + (a.byteOffset || 0), v.byteOffset + (a.byteOffset || 0) + n * C.BYTES_PER_ELEMENT)); };
  return { j, view, acc };
}
function writeGLB(file, meshes, materials, textures, samplers, images) {
  const chunks = [], bufferViews = [], accessors = []; let at = 0;
  const put = (buf, target) => { const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } bufferViews.push({ buffer: 0, byteOffset: at, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf); at += buf.length; return bufferViews.length - 1; };
  const add = (arr, type, target, mm) => { const a = { bufferView: put(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target), componentType: arr instanceof Float32Array ? 5126 : arr instanceof Uint32Array ? 5125 : 5123, count: arr.length / NUM[type], type }; if (mm) { a.min = [0, 1, 2].map((c) => { let m = 1e9; for (let i = c; i < arr.length; i += 3) m = Math.min(m, arr[i]); return m; }); a.max = [0, 1, 2].map((c) => { let m = -1e9; for (let i = c; i < arr.length; i += 3) m = Math.max(m, arr[i]); return m; }); } accessors.push(a); return accessors.length - 1; };
  const ms = meshes.map((m) => ({ name: m.name, primitives: [{ attributes: { POSITION: add(m.pos, 'VEC3', 34962, true), NORMAL: add(m.nrm, 'VEC3', 34962), TEXCOORD_0: add(m.uv, 'VEC2', 34962) }, indices: add(m.pos.length / 3 < 65535 ? Uint16Array.from(m.idx) : Uint32Array.from(m.idx), 'SCALAR', 34963), material: m.material }] }));
  const j = { asset: { version: '2.0', generator: 'tools/vegetation/bake_lods.mjs' }, scene: 0, scenes: [{ nodes: ms.map((_, i) => i) }], nodes: ms.map((m, i) => ({ name: m.name, mesh: i })), meshes: ms, materials, textures, ...(samplers ? { samplers } : {}), images: images.map((im) => ({ mimeType: im.mimeType, bufferView: put(im.data) })), accessors, bufferViews };
  if (at % 4) { const p = 4 - (at % 4); chunks.push(Buffer.alloc(p)); at += p; } j.buffers = [{ byteLength: at }];
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + at, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); const bh = Buffer.alloc(8); bh.writeUInt32LE(at, 0); bh.write('BIN\0', 4);
  fs.writeFileSync(file, Buffer.concat([h, js, bh, ...chunks])); return 28 + js.length + at;
}

// ---------- the smallest four-cornered shape that holds every leaf pixel of one card's picture, inside that picture
function tight(img, r, edge) {          // r: u0 v0 u1 v1 (v down, as glTF); edge: pixels of room, for the smaller copies of the picture seen from afar
  const x0 = Math.round(r[0] * img.w), y0 = Math.round(r[1] * img.h), x1 = Math.round(r[2] * img.w), y1 = Math.round(r[3] * img.h), pts = [];
  for (let y = y0; y < y1; y++) { let a = -1, b = -1; for (let x = x0; x < x1; x++) if (img.px[((img.h - 1 - y) * img.w + x) * 4 + 3] > 25) { if (a < 0) a = x; b = x + 1; } if (a >= 0) pts.push([a, y], [b, y], [a, y + 1], [b, y + 1]); }
  if (!pts.length) return null;
  const N = 48, dir = Array.from({ length: N }, (_, k) => [Math.cos(k * 2 * Math.PI / N), Math.sin(k * 2 * Math.PI / N)]), sup = dir.map(([a, b]) => Math.max(...pts.map(([x, y]) => a * x + b * y)) + edge);
  // a corner may reach past this card's own picture only where the picture beside it is empty
  const clear = (Q) => { const X = Q.map((q) => q[0]), Y = Q.map((q) => q[1]), lx = Math.min(...X), hx = Math.max(...X), ly = Math.min(...Y), hy = Math.max(...Y); if (lx >= x0 && hx <= x1 && ly >= y0 && hy <= y1) return true;
    if (hx - lx > (x1 - x0) * 1.4 || hy - ly > (y1 - y0) * 1.4) return false;
    const sg = Math.sign((Q[1][0] - Q[0][0]) * (Q[2][1] - Q[0][1]) - (Q[2][0] - Q[0][0]) * (Q[1][1] - Q[0][1]));
    for (let y = Math.floor(ly); y <= hy; y += 3) for (let x = Math.floor(lx); x <= hx; x += 3) { if (x >= x0 && x < x1 && y >= y0 && y < y1) continue; if (!Q.every((a, i) => { const b = Q[(i + 1) % 4]; return sg * ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) >= 0; })) continue; if (img.px[((img.h - 1 - (((y % img.h) + img.h) % img.h)) * img.w + (((x % img.w) + img.w) % img.w)) * 4 + 3] > 8) return false; }
    return true; };
  const cross = (i, k) => { const [a, b] = dir[i], [c, d] = dir[k], D = a * d - b * c; return Math.abs(D) < 1e-6 ? null : [(sup[i] * d - b * sup[k]) / D, (a * sup[k] - sup[i] * c) / D]; };
  let best = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], area = (x1 - x0) * (y1 - y0);
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N && b - a < N / 2; b++) { const p = cross(a, b); if (!p) continue; for (let c = b + 1; c < N; c++) { if (c - b >= N / 2) break; const q = cross(b, c); if (!q) continue; for (let d = Math.max(c + 1, a + N / 2 + 1); d < N; d++) { if (d - c >= N / 2 || a + N - d >= N / 2) continue; const s = cross(c, d), t = cross(d, a); if (!s || !t) continue; const Q = [p, q, s, t]; let A = 0; for (let i = 0; i < 4; i++) { const m = Q[i], n = Q[(i + 1) % 4]; A += m[0] * n[1] - n[0] * m[1]; } A = Math.abs(A) / 2; if (A < area && clear(Q)) { area = A; best = Q; } } } }
  return { uv: best.map(([x, y]) => [x / img.w, y / img.h]), share: area / ((x1 - x0) * (y1 - y0)) };
}
// the leaf cards: corner, two edges, the picture's place on it
function cardsOf(m) {
  const out = []; for (let q = 0; q < m.pos.length / 12; q++) { const P = (i) => [m.pos[(q * 4 + i) * 3], m.pos[(q * 4 + i) * 3 + 1], m.pos[(q * 4 + i) * 3 + 2]], U = (i) => [m.uv[(q * 4 + i) * 2], m.uv[(q * 4 + i) * 2 + 1]]; const n = [m.nrm[q * 12], m.nrm[q * 12 + 1], m.nrm[q * 12 + 2]];
    const u = [0, 1, 2, 3].map(U), r = [Math.min(...u.map((x) => x[0])), Math.min(...u.map((x) => x[1])), Math.max(...u.map((x) => x[0])), Math.max(...u.map((x) => x[1]))]; out.push({ p: [0, 1, 2, 3].map(P), u, n, r, key: r.map((x) => x.toFixed(3)).join() }); }
  return out;
}
// a point of the card at a place of its picture (the card is a flat parallelogram)
function onCard(c, uv) { const [a, b, , d] = c.p, [ua, ub, , ud] = c.u, e1 = [ub[0] - ua[0], ub[1] - ua[1]], e2 = [ud[0] - ua[0], ud[1] - ua[1]], D = e1[0] * e2[1] - e1[1] * e2[0], x = uv[0] - ua[0], y = uv[1] - ua[1], s = (x * e2[1] - y * e2[0]) / D, t = (e1[0] * y - e1[1] * x) / D; return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * s + (d[k] - a[k]) * t); }
function build(cards, shapes, size) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (const c of cards) { const s = shapes[c.key]; if (!s) continue; const mid = [0, 1, 2].map((k) => (c.p[0][k] + c.p[2][k]) / 2), b = pos.length / 3; for (const w of s.uv) { const p = onCard(c, w); pos.push(...p.map((v, k) => mid[k] + (v - mid[k]) * size)); nrm.push(...c.n); uv.push(...w); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx };
}
// which cards stay: always the one furthest from those already kept (so the crown thins evenly), from the same start every time
function spread(cards, share) {
  const n = Math.max(1, Math.round(cards.length * share)), M = cards.map((c) => [0, 1, 2].map((k) => (c.p[0][k] + c.p[2][k]) / 2)), far = new Float32Array(M.length).fill(1e9), keep = []; let i = 0;
  for (let k = 0; k < n; k++) { keep.push(cards[i]); let b = -1; for (let j = 0; j < M.length; j++) { far[j] = Math.min(far[j], (M[j][0] - M[i][0]) ** 2 + (M[j][1] - M[i][1]) ** 2 + (M[j][2] - M[i][2]) ** 2); if (b < 0 || far[j] > far[b]) b = j; } i = b; }
  return keep;
}
// how much of the background a tree hides, seen from 6 sides at a distance: square metres
function hidden(parts, img, dist) {
  const px = PX / dist, S = 4; let sum = 0;                                        // (4 x 4 points a pixel)
  for (let a = 0; a < 6; a++) { const c = Math.cos(a * 1.0472 + 0.3), s = Math.sin(a * 1.0472 + 0.3), k = px * S, W = 1200, H = 1200, on = new Uint8Array(W * H);
    for (const m of parts) for (let i = 0; i < m.idx.length; i += 3) { const v = [0, 1, 2].map((q) => { const o = m.idx[i + q] * 3; return [(m.pos[o] * c + m.pos[o + 2] * s) * k + W / 2, H - 20 - m.pos[o + 1] * k, m.uv[m.idx[i + q] * 2], m.uv[m.idx[i + q] * 2 + 1]]; }); const [A, B, C] = v, ar = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(ar) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); y <= Math.min(H - 1, Math.max(A[1], B[1], C[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))); x <= Math.min(W - 1, Math.max(A[0], B[0], C[0])); x++) { const w0 = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / ar, w1 = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / ar, w2 = 1 - w0 - w1; if (w0 < 0 || w1 < 0 || w2 < 0) continue; if (m.leaf) { const u = w0 * A[2] + w1 * B[2] + w2 * C[2], t = w0 * A[3] + w1 * B[3] + w2 * C[3]; const X = Math.min(img.w - 1, Math.max(0, Math.floor(u * img.w))), Y = Math.min(img.h - 1, Math.max(0, Math.floor(t * img.h))); if (img.px[((img.h - 1 - Y) * img.w + X) * 4 + 3] < 128) continue; } on[y * W + x] = 1; } }
    let n = 0; for (const v of on) n += v; sum += n / (k * k); }
  return sum / 6;
}
// the trunk with fewer triangles: points at the same place and picture spot joined, then simplified, its shading made smooth
function thinTrunk(m, share) {
  const map = new Map(), re = new Uint32Array(m.pos.length / 3), P = [], U = []; for (let i = 0; i < re.length; i++) { const k = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]].map((x) => x.toFixed(4)).join() + [m.uv[i * 2], m.uv[i * 2 + 1]].map((x) => x.toFixed(3)).join(); let j = map.get(k); if (j == null) { map.set(k, (j = P.length / 3)); P.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); U.push(m.uv[i * 2], m.uv[i * 2 + 1]); } re[i] = j; }
  const pos = new Float32Array(P), uv = new Float32Array(U), src = new Uint32Array(m.idx.length); for (let i = 0; i < src.length; i++) src[i] = re[m.idx[i]];
  let [idx, err] = MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, uv, 2, [0.05, 0.05], null, Math.round(src.length * share / 3) * 3, 0.2, ['Prune']);
  if (idx.length > src.length * share * 1.3) [idx, err] = MeshoptSimplifier.simplifySloppy(src, pos, 3, null, Math.round(src.length * share / 3) * 3, 0.2);
  const N = new Float32Array(pos.length), at = new Map(), who = new Uint32Array(pos.length / 3); for (let i = 0; i < who.length; i++) { const k = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]].map((x) => x.toFixed(4)).join(); if (!at.has(k)) at.set(k, i); who[i] = at.get(k); }
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], e = [0, 1, 2].map((k) => pos[b * 3 + k] - pos[a * 3 + k]), f = [0, 1, 2].map((k) => pos[c * 3 + k] - pos[a * 3 + k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[who[v] * 3 + k] += n[k]; }
  const used = new Map(), op = [], on = [], ou = [], oi = []; for (const v of idx) { let j = used.get(v); if (j == null) { used.set(v, (j = op.length / 3)); op.push(...pos.subarray(v * 3, v * 3 + 3)); const w = who[v], l = Math.hypot(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1; on.push(N[w * 3] / l, N[w * 3 + 1] / l, N[w * 3 + 2] / l); ou.push(uv[v * 2], uv[v * 2 + 1]); } oi.push(j); }
  return { pos: new Float32Array(op), nrm: new Float32Array(on), uv: new Float32Array(ou), idx: oi, err };
}
// ---------- all the trees
const list = JSON.parse(fs.readFileSync(DIR + '/trees.json')), only = process.argv[2]; const inflate = (b) => zlib.inflateSync(b);
await Promise.all(list.variants.filter((v) => !only || only === v.id).map(async (v) => {
  const { j, view, acc } = readGLB(`${DIR}/${v.glb.replace('_lod', '')}`), get = (re) => { const nd = j.nodes.find((n) => re.test(n.name)), p = j.meshes[nd.mesh].primitives[0]; return { pos: acc(p.attributes.POSITION), nrm: acc(p.attributes.NORMAL), uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices), material: p.material }; };
  const leaves = get(/leaves/), trunk = get(/trunk/), picture = (mat) => j.textures[j.materials[mat].pbrMetallicRoughness.baseColorTexture.index].source;
  const img = await readPNG(view(j.images[picture(leaves.material)].bufferView), inflate), cards = cardsOf(leaves), keys = [...new Map(cards.map((c) => [c.key, c.r]))], out = [], note = [];
  const full = { ...leaves, leaf: true };
  for (const [l, L] of LEVELS.entries()) {
    const shapes = Object.fromEntries(keys.map(([k, r]) => [k, tight(img, r, L.edge * img.w / 1024)])), keep = l ? spread(cards, L.leaves) : cards, stem = l ? thinTrunk(trunk, L.trunk) : trunk;
    let size = 1, cover = 1; if (l) { const d = L.from * 1.2 / (v.scale || 1), want = hidden([full, trunk], img, d); let lo = 1, hi = 4; for (let k = 0; k < 9; k++) { size = (lo + hi) / 2; cover = hidden([{ ...build(keep, shapes, size), leaf: true }, stem], img, d) / want; if (cover > 1) hi = size; else lo = size; } }
    const lv = build(keep, shapes, size); out.push({ name: `${v.id}_leaves_${l}`, ...lv, material: leaves.material }, { name: `${v.id}_trunk_${l}`, ...stem, material: trunk.material });
    note.push(`${lv.idx.length / 3}+${stem.idx.length / 3} (cards x${size.toFixed(2)}, cut to ${(100 * Object.values(shapes).reduce((a, s) => a + s.share, 0) / keys.length).toFixed(0)} %, hides ${(100 * cover).toFixed(0)} %)`);
  }
  const bytes = writeGLB(`${DIR}/${v.id}_lod.glb`, out, j.materials, j.textures, j.samplers, j.images.map((im) => ({ mimeType: im.mimeType, data: Buffer.from(view(im.bufferView)) })));
  console.log(v.id.padEnd(8), note.join('  |  '), `${(bytes / 1e6).toFixed(2)} MB`);
}));
