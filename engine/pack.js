// The engine's own file: any plain value (numbers, words, lists, objects, number arrays) in one small file, and back again to the last bit.
// Written by tools/bake/bake.mjs, opened in the page's workers (engine/worker.js), so the page itself never works on it.
//
// Why not a plain JSON or glTF: a square of the world is mostly numbers that differ little from the one before them (the corners of a wall, the next
// triangle). Written as "how much more than the last one", with the first bytes of all numbers together, then the second bytes and so on, zip takes the
// shapes of the whole map from 120 MB to about 12. Nothing is rounded: test/engine.mjs compares every bit.
//   file = deflate( [length of the head, 4 bytes][head: JSON][the arrays, one after another] )
const KINDS = { f32: Float32Array, f64: Float64Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array };
const nameOf = (a) => { for (const k in KINDS) if (a instanceof KINDS[k]) return k; if (a instanceof Uint8ClampedArray) return 'u8'; throw new Error('an array of a kind the pack does not know'); };
const words = (a) => { const n = a.BYTES_PER_ELEMENT, W = n === 1 ? Uint8Array : n === 2 ? Uint16Array : Uint32Array; return new W(a.buffer, a.byteOffset, a.byteLength / Math.min(n, 4)); };
const views = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

// step: how many numbers make one thing (3 for a point): each is compared with the same number of the thing before. less: write differences
export function squeeze(a, step, less) {
  const w = words(a), b = w.BYTES_PER_ELEMENT, wide = a.BYTES_PER_ELEMENT === 8 ? 2 : 1, s = step * wide, n = w.length, rows = Math.ceil(n / s), out = new Uint8Array(n * b);
  let o = 0; for (let c = 0; c < s; c++) { let was = 0; for (let r = 0; r < rows; r++) { const i = r * s + c; if (i >= n) break; const v = w[i]; let d = less ? v - was : v; was = v; for (let k = 0; k < b; k++) out[k * n + o] = (d >>> (8 * k)) & 255; o++; } }
  return out;
}
export function unsqueeze(bytes, kind, count, step, less) {
  const K = KINDS[kind], a = new K(count), w = words(a), b = w.BYTES_PER_ELEMENT, s = step * (K.BYTES_PER_ELEMENT === 8 ? 2 : 1), n = w.length; let o = 0;
  const p0 = bytes, n1 = n, n2 = 2 * n, n3 = 3 * n;
  for (let c = 0; c < s; c++) { let was = 0;
    if (b === 4) for (let i = c; i < n; i += s, o++) { const d = p0[o] | (p0[n1 + o] << 8) | (p0[n2 + o] << 16) | (p0[n3 + o] << 24); was = less ? (was + d) | 0 : d; w[i] = was; }
    else if (b === 2) for (let i = c; i < n; i += s, o++) { const d = p0[o] | (p0[n1 + o] << 8); was = less ? (was + d) & 65535 : d; w[i] = was; }
    else for (let i = c; i < n; i += s, o++) { was = less ? (was + p0[o]) & 255 : p0[o]; w[i] = was; }
  }
  return a;
}

// ---------------------------------------------------------------- writing (node only: `zip` is node's deflate)
// steps: { path of an array: its step }, else the hint on the array itself (a.step), else 1
export function write(value, zip) {
  const blobs = [], seen = new Map();
  const put = (a) => {
    if (seen.has(a)) return seen.get(a);
    const step = a.step || 1; let best = null;
    for (const less of [0, 1]) for (const st of step > 1 ? [step] : [1]) { const q = squeeze(a, st, less), z = zip(q).length; if (!best || z < best.z) best = { z, q, less, st }; }
    const rec = { $: nameOf(a), n: a.length, s: best.st, d: best.less, i: blobs.length }; blobs.push(best.q); seen.set(a, rec); return rec;
  };
  const walk = (v) => {
    if (v === undefined) return { $: 'none' };
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { $: 'num', v: Object.is(v, -0) ? '-0' : String(v) };
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    if (ArrayBuffer.isView(v)) return put(v);
    if (Array.isArray(v)) { const plain = v.length > 16 && v.every((x) => typeof x === 'number'); if (plain) { const a = Float64Array.from(v); a.step = v.step || 1; return { ...put(a), l: 1 }; } return v.map(walk); }
    if (v instanceof Map) return { $: 'map', v: [...v].map(([k, x]) => [walk(k), walk(x)]) };
    if (v instanceof Set) return { $: 'set', v: [...v].map(walk) };
    if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) throw new Error(`the pack keeps plain things only, not a ${v.constructor && v.constructor.name}`);
    const o = {}; for (const k of Object.keys(v)) { if (typeof v[k] === 'function') throw new Error(`"${k}" is a function: the pack keeps plain things only`); o[k] = walk(v[k]); } return o;
  };
  const head = new TextEncoder().encode(JSON.stringify({ v: walk(value), at: blobs.reduce((L, b) => { L.push(b.length); return L; }, []) }));
  const all = new Uint8Array(4 + head.length + blobs.reduce((n, b) => n + b.length, 0)); new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 4);
  let o = 4 + head.length; for (const b of blobs) { all.set(b, o); o += b.length; }
  return zip(all, 9);
}
// ---------------------------------------------------------------- reading: from the unzipped bytes
export function read(all) {
  const n = new DataView(all.buffer, all.byteOffset, 4).getUint32(0, true), { v, at } = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), from = []; let o = 4 + n; for (const k of at) { from.push(o); o += k; }
  const have = [];
  const get = (r) => (have[r.i] ??= unsqueeze(all.subarray(from[r.i], from[r.i] + at[r.i]), r.$, r.n, r.s, r.d));
  const back = (x) => {
    if (x === null || typeof x !== 'object') return x; if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = back(x[i]); return x; }
    if (x.$ !== undefined) { if (KINDS[x.$]) return x.l ? Array.from(get(x)) : get(x); if (x.$ === 'none') return undefined; if (x.$ === 'num') return x.v === '-0' ? -0 : Number(x.v); if (x.$ === 'map') return new Map(x.v.map(([a, b]) => [back(a), back(b)])); if (x.$ === 'set') return new Set(x.v.map(back)); }
    for (const k in x) x[k] = back(x[k]); return x;
  };
  return back(v);
}
// every array's own bytes, so a worker can hand them over instead of copying them
export function buffersOf(v, out = new Set()) { if (v instanceof ArrayBuffer) out.add(v); else if (v && typeof v === 'object') { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v instanceof Map) for (const [a, b] of v) { buffersOf(a, out); buffersOf(b, out); } else for (const k in v) buffersOf(v[k], out); } return out; }
export async function unzip(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')); return new Uint8Array(await new Response(s).arrayBuffer());
}
