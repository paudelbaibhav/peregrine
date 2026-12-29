// A province from its files (tools/province): plain numbers, 3 MB for the first piece, unpacked in a second. No graphics and no browser here: the page,
// the workers that build the houses and the ground, and the tests all read it. Everything is in metres east (x) and north (y) of the province's own middle.
const TYPES = { i1: Int8Array, u1: Uint8Array, i2: Int16Array, u2: Uint16Array, i4: Int32Array, u4: Uint32Array, f4: Float32Array, f8: Float64Array };

export async function inflate(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
export function open(raw) {      // (raw: unpacked) -> { head, a: { name: typed array } }
  const v = new DataView(raw.buffer, raw.byteOffset), n = v.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n))), a = {}; if (v.getUint32(0, true) !== 0x31565250) throw new Error('not a province file');
  for (const [k, [t, at, len]] of Object.entries(head.arrays)) { const T = TYPES[t], off = raw.byteOffset + 8 + n + at; a[k] = off % T.BYTES_PER_ELEMENT ? new T(raw.slice(8 + n + at, 8 + n + at + len * T.BYTES_PER_ELEMENT).buffer) : new T(raw.buffer, off, len); } return { head, a };
}
const pairs = (d, unit, starts) => { const n = d.length / 2, o = new Float64Array(n * 2); let x = 0, y = 0, s = 0; for (let i = 0; i < n; i++) { if (starts[s] === i) { x = y = 0; s++; } x += d[2 * i]; y += d[2 * i + 1]; o[2 * i] = x * unit; o[2 * i + 1] = y * unit; } return o; };

// the raw bytes of land.bin -> what the rest works with
export function readLand(raw) {
  const { head, a } = open(raw), P = { head, bounds: head.bounds, places: head.places };
  { const g = head.ground, { w, h } = g, H = new Float32Array(w * h), row = new Int32Array(w), d = a.ground; let k = 0;      // each number: the change from what its three neighbours lead one to expect
    for (let j = 0; j < h; j++) { let left = 0, sum = 0; for (let i = 0; i < w; i++, k++) { if (!j) { left += d[k]; if (!i) left = g.first; row[i] = left; } else { sum += d[k]; row[i] += sum; } H[k] = row[i] * g.unit; } } P.ground = { ...g, H }; }
  P.cover = { ...head.cover, v: a.cover }; P.shore = { ...head.shore, v: a.shore };
  P.roads = head.roads.map((r, q) => { const n = r.n, at = r.at, sum = (d, unit) => { const o = new Float64Array(n); let v = 0; for (let i = 0; i < n; i++) { v += d[at + i]; o[i] = v * unit; } return o; }, of = (d, unit) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = d[at + i] * unit; return o; };
    const x = sum(a.rx, 0.001), y = sum(a.ry, 0.001), h = sum(a.rh, 0.001), tx = new Float32Array(n), ty = new Float32Array(n); for (let i = 0; i < n; i++) { const p = Math.max(0, i - 1), q = Math.min(n - 1, i + 1), dx = x[q] - x[p], dy = y[q] - y[p], l = Math.hypot(dx, dy); tx[i] = dx / l; ty[i] = dy / l; }
    return { ...r, id: q, from: r.from_, ds: head.row[q], x, y, h, tx, ty, g: of(a.rg, 0.01), w: of(a.rw, 0.01), builtL: a.rb.subarray(2 * at, 2 * at + n), builtR: a.rb.subarray(2 * at + n, 2 * at + 2 * n), mouths: head.mouths.filter((m) => m[0] === q), open: head.open.filter((o) => o[0] === r.name).map((o) => o[1]), half: head.open.filter((o) => o[0] === r.name).map((o) => o[2] || 7.5), strip: a.rs.subarray(at, at + n), side: a.rl.subarray(at, at + n), other: a.rq.subarray(at, at + n), edge: a.re.subarray(at, at + n) }; });
  P.facts = head.facts;      // what was measured off the photos of the road itself (tools/province/facts.py): stripes, green fields, masts, walls, rails; strip, side, edge: row by row
  const tri = (V, I) => { const idx = new Uint32Array(I.length); let p = [0, 0, 0]; for (let i = 0; i < I.length; i += 3) for (let c = 0; c < 3; c++) idx[i + c] = p[c] += I[i + c]; return { p: pairs(V, 0.01, [0]), idx }; };
  P.plates = tri(a.plateV, a.plateI); P.beds = tri(a.bedsV, a.bedsI);
  { const R = []; let at = 0; const starts = []; for (let k = 0; k < a.runs.length; k += 3) { starts.push(at); at += a.runs[k]; } const p = pairs(a.runP, 0.01, starts); at = 0; for (let k = 0; k < a.runs.length; k += 3) { const n = a.runs[k]; R.push({ n, at, ring: !!a.runs[k + 1], island: !!a.runs[k + 2] }); at += n; } P.kerbs = { p, out: a.runN, w: a.runW, kind: a.runK, runs: R }; }
  { const n = a.lines.length / 5, L = [], starts = []; let at = 0; for (let k = 0; k < n; k++) { starts.push(at); at += a.lines[k]; } const p = pairs(a.lineP, 0.02, starts); for (let k = 0; k < n; k++) L.push({ at: starts[k], n: a.lines[k], half: a.lines[n + k] / 200, kind: a.lines[2 * n + k], cls: head.classes[a.lines[3 * n + k]], name: a.lines[4 * n + k] < 0 ? null : head.lineNames[a.lines[4 * n + k]] }); P.lines = L; P.lineP = p; }
  P.masts = []; for (let k = 0; k < a.masts.length; k += 3) P.masts.push({ x: a.masts[k] / 10, y: a.masts[k + 1] / 10, tower: !!a.masts[k + 2] }); { let at = 0; P.wires = head.wires.map((n) => { const L = []; for (let i = 0; i < n; i++, at++) L.push([a.wires[2 * at] / 10, a.wires[2 * at + 1] / 10]); return L; }); }
  return P;
}
// far.bin: the heights beyond the province, to the snow mountains (tools/province/far.py): grids 300 m and 900 m wide, the round earth's drop already in them
export function readFar(raw) { const { head, a } = open(raw); return head.grids.map((g, k) => { const d = a[`g${k}`], H = new Float32Array(g.w * g.h); for (let j = 0, q = 0; j < g.h; j++) { let v = 0; for (let i = 0; i < g.w; i++, q++) { v = i ? v + d[q] : d[q]; H[q] = v; } } const at = (x, y) => { const u = Math.max(0, Math.min(g.w - 1.001, (x - g.x0) / g.step)), v = Math.max(0, Math.min(g.h - 1.001, (y - g.y0) / g.step)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, q = j * g.w + i; return (H[q] * (1 - s) + H[q + 1] * s) * (1 - t) + (H[q + g.w] * (1 - s) + H[q + g.w + 1] * s) * t; }; return { ...g, H, at }; }); }
// homes.bin: the houses of a square of 256 m, each { x, y (its middle), a (the way its front looks), w, d, floors, kind, room (m to the street), front, paint (the colour its wall has in the photos, if one shows it), look, more, trim (kit.js) }
export const KIND = { shed: 0, hut: 1, shop: 2, home: 3, office: 4, hall: 5, frame: 6, school: 7, pump: 8 };
export function readHomes(raw) {
  const { head, a } = open(raw), H = { ...head, count: head.n };
  H.square = (i, j) => { if (i < 0 || j < 0 || i >= head.nx || j >= head.ny) return []; const k = j * head.nx + i, L = []; for (let q = a.at[k]; q < a.at[k + 1]; q++) L.push({ id: q, x: head.x0 + (i + a.x[q] / 65535) * head.size, y: head.y0 + (j + a.y[q] / 65535) * head.size, a: a.a[q] / 1024 * 2 * Math.PI, w: a.w[q] / 5, d: a.d[q] / 5, floors: a.k[q] & 15, kind: a.k[q] >> 4, room: (a.s[q] & 127) / 2, front: a.s[q] > 127, paint: a.p && a.p[q] ? head.paints[a.p[q] - 1] : null, look: a.l ? a.l[q] : 0, more: a.m ? a.m[q] : 0, trim: a.q && a.q[q] ? head.paints[a.q[q] - 1] : null }); return L; };
  H.around = (x, y, r) => { const L = []; for (let j = Math.floor((y - r - head.y0) / head.size); j <= Math.floor((y + r - head.y0) / head.size); j++) for (let i = Math.floor((x - r - head.x0) / head.size); i <= Math.floor((x + r - head.x0) / head.size); i++) for (const h of H.square(i, j)) if (Math.abs(h.x - x) <= r + 60 && Math.abs(h.y - y) <= r + 60) L.push(h); return L; };
  return H;
}
