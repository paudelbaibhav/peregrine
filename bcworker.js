// A worker for texarray.js: block-compresses one texture layer with all its mip levels (bcpack.js), off the main thread,
// so the textures squeeze on several cores while the rest of the game loads.
// In, either   { id, rgba (Uint8Array, transferred), size, format: 'bc3' | 'bc5' }              out: { id, mips: [Uint8Array, ...] }
//   key: kept in the store under that name; { id, what: 'kept', key } asks for it: mips or null
// or           { id, url, size, format, half, key }: fetches and unpacks the picture here too    out: { id, mips, half: [...] or null, from }
//   half: also the third and fourth channel (height, AO) at half size, as bc5
//   cut: a second picture whose brightness is the first one's cut-out. In one file a canvas would turn the colour of every empty point
//     black (it multiplies colour by alpha), and leaves seen from afar would get dark rims
//   key: where the finished work is kept in the browser's own store (picstore.js), so the next start only reads it back
import * as slow from './bcpack.js';
import { halveLight, joinMips, splitMips } from './bcpack.js';
import { fast } from './bcfast.js';
import { open } from './picstore.js';

export const STORE = 'peregrine-textures-1';     // (a new number when the packing changes; texarray.js deletes the older ones)

// the same squeezing as machine code where the browser runs it (bcfast.js): the same bytes, three times as fast
const F = fast(), encodeBC1 = F ? (p, w, h) => F.encode(p, w, h, 1) : slow.encodeBC1, encodeBC3 = F ? (p, w, h) => F.encode(p, w, h, 3, 3) : slow.encodeBC3, encodeBC5 = F ? (p, w, h) => F.encode(p, w, h, 5, 0, 1) : slow.encodeBC5;
const halve = F ? (p, w, h) => ({ data: F.halve(p, w, h), width: Math.max(1, w >> 1), height: Math.max(1, h >> 1) }) : slow.halve;

function pack(rgba, size, enc, less = halve) {
  const mips = []; let m = { data: rgba, width: size, height: size };
  for (;;) { mips.push(enc(m.data, m.width, m.height)); if (m.width === 1 && m.height === 1) return mips; m = less(m.data, m.width, m.height); }
}
// the picture's pixels, rows bottom-up, through a canvas like the main thread's loadPixels
async function pixels(blob, size) {
  const bmp = await createImageBitmap(blob), c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, size, size); bmp.close();
  const d = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), row = size * 4;
  for (let y = 0; y < size; y++) out.set(d.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  return out;
}
// channels 2 and 3 -> 0 and 1 of a picture half the size
function halfTwo(rgba, size) {
  const h = size >> 1, out = new Uint8Array(h * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
    const p = (2 * y * size + 2 * x) * 4, q = p + size * 4, o = (y * h + x) * 4;
    out[o] = (rgba[p + 2] + rgba[p + 6] + rgba[q + 2] + rgba[q + 6] + 2) >> 2; out[o + 1] = (rgba[p + 3] + rgba[p + 7] + rgba[q + 3] + rgba[q + 7] + 2) >> 2;
  }
  return out;
}
async function fromUrl({ url, size, format, half, key, cut = null }) {
  let store = null; if (key) try { store = await open(STORE); const hit = store && await store.get(key); if (hit) return { ...splitMips(hit), from: 'store' }; } catch { store = null; }
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const rgba = await pixels(await r.blob(), size);
  if (cut) { const c = await fetch(cut); if (!c.ok) throw new Error(`${cut}: ${c.status}`); const a = await pixels(await c.blob(), size); for (let i = 0; i < a.length; i += 4) rgba[i + 3] = a[i]; }
  const out = { half: half ? pack(halfTwo(rgba, size), size >> 1, encodeBC5) : null, mips: pack(rgba, size, format === 'bc3' ? encodeBC3 : encodeBC5) };
  if (store) try { await store.put(key, joinMips(out)); } catch { /* full, or a private window: worked out again next time */ }
  return { ...out, from: 'new' };
}

// ---- for the picture shelf (engine/library.js), which holds every picture at 1024 and only the few that are close to the eye at 2048
// 'first': the picture at 1024, as soon as it can be had: the exact half of the full one if it was worked out in an earlier start, else the ready made small copy.
//   That one's squeezed picture is kept too, until a better one takes its place: a start that comes before the drive has fetched them all has nothing to squeeze then
// 'whole': the full one with all its sizes; its half is kept for the next start's 'first'. half of a normal picture: height and shade, always at 1024
const inner = (rgba, size) => { const o = new Uint8Array(size * size * 4); for (let i = 0; i < o.length; i += 4) { o[i] = rgba[i + 2]; o[i + 1] = rgba[i + 3]; } return o; };
async function first({ url, small, tiny = false, size, format, half, key, smallKey, tinyKey = null }) {
  let store = null; try { store = key || smallKey ? await open(STORE) : null; for (const [k, exact] of [[key, true], [smallKey, false], ...(tiny ? [[tinyKey, false]] : [])]) { const hit = store && k && await store.get(k); if (hit) return { ...splitMips(hit), exact, rough: k === tinyKey, from: 'store' }; } } catch { store = null; }
  const r = await fetch(small); if (!r.ok) throw new Error(`${small}: ${r.status}`); const rgba = await pixels(await r.blob(), size);
  const out = { half: half ? pack(inner(rgba, size), size, encodeBC5) : null, mips: pack(rgba, size, format === 'bc3' ? encodeBC3 : encodeBC5) };
  const own = tiny ? tinyKey : smallKey; if (store && own) try { await store.put(own, joinMips(out)); if (!tiny && tinyKey) await store.drop(tinyKey); } catch { /* full: worked out again next time */ }
  return { ...out, exact: false, rough: tiny, from: 'new' };
}
async function whole(job) {
  const out = await fromUrl(job);
  if (job.halfKey) try { const store = await open(STORE); if (store && !(await store.get(job.halfKey))) await store.put(job.halfKey, joinMips({ mips: out.mips.slice(1), half: out.half })); if (store && job.tinyKey) await store.drop(job.tinyKey); } catch { /* full */ }
  return out;
}
// sheets: big single pictures of any shape (the far land's), each in its own size: [{ url, format: 'bc1' | 'bc3' | 'bc5', from: [which channel of which address goes into channel 0, 1, 2, 3] }]
//   e.g. two brightnesses from two pictures into one bc5; a smaller one is stretched to the first one's size as the graphics card would
//   light: the picture is a colour (its smaller sizes are averaged as light)
async function sheet({ urls, format, from = null, light = false, key }) {
  let store = null; if (key) try { store = await open(STORE); const hit = store && await store.get(key); if (hit) { const d = new Uint32Array(hit.slice(0, 8).buffer); return { ...splitMips(hit.subarray(8)), w: d[0], h: d[1], from: 'store' }; } } catch { store = null; }
  let w = 0, h = 0; const px = [];
  for (const u of urls) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); const bmp = await createImageBitmap(await r.blob()); if (!w) { w = bmp.width; h = bmp.height; } const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, w, h); bmp.close();
    const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 4), row = w * 4; for (let y = 0; y < h; y++) o.set(d.subarray((h - 1 - y) * row, (h - y) * row), y * row); px.push(o); }
  let m = { data: px[0], width: w, height: h }; if (from) { const o = new Uint8Array(w * h * 4); from.forEach(([p, c], k) => { const s = px[p]; for (let i = 0; i < o.length; i += 4) o[i + k] = s[i + c]; }); m.data = o; }
  const enc = { bc1: encodeBC1, bc3: encodeBC3, bc5: encodeBC5 }[format], mips = []; for (;;) { mips.push(enc(m.data, m.width, m.height)); if (m.width === 1 && m.height === 1) break; m = (light ? halveLight : halve)(m.data, m.width, m.height); }
  if (store) try { const j = joinMips({ mips }), o = new Uint8Array(j.length + 8); o.set(new Uint8Array(Uint32Array.of(w, h).buffer)); o.set(j, 8); await store.put(key, o); } catch { /* full */ }
  return { mips, w, h, from: 'new' };
}
// plain: for a graphics card that takes no squeezed pictures: the sizes as they are, four bytes a point
async function plain({ small, tiny = false, size, half, haoSize = size }) {
  const r = await fetch(small); if (!r.ok) throw new Error(`${small}: ${r.status}`); const rgba = await pixels(await r.blob(), size), all = (p) => { const L = []; let m = { data: p, width: size, height: size }; for (;;) { L.push(new Uint8Array(m.data)); if (m.width === 1) return L; m = halve(m.data, m.width, m.height); } };
  const two = (L) => L.map((q) => { const o = new Uint8Array(q.length / 2); for (let i = 0, k = 0; i < q.length; i += 4) { o[k++] = q[i]; o[k++] = q[i + 1]; } return o; });
  return { mips: half ? two(all(rgba)) : all(rgba), half: half ? two(all(inner(rgba, size))).slice(Math.log2(size / haoSize)) : null, exact: !tiny, rough: tiny, from: 'new' };
}

if (typeof self !== 'undefined' && typeof postMessage === 'function') self.onmessage = async (e) => {
  const d = e.data;
  if (d.what === 'kept') { let hit = null; try { const store = await open(STORE); hit = store && await store.get(d.key); } catch { /* not there */ } const mips = hit ? splitMips(hit).mips : null; self.postMessage({ id: d.id, mips, from: mips ? 'store' : 'none' }); return; }
  if (d.rgba) { const mips = pack(d.rgba, d.size, { bc1: encodeBC1, bc3: encodeBC3 }[d.format] || encodeBC5, d.light ? halveLight : halve); if (d.key) try { const store = await open(STORE); if (store) await store.put(d.key, joinMips({ mips })); } catch { /* full */ } self.postMessage({ id: d.id, mips }, mips.map((x) => x.buffer)); return; }
  try { const r = await (d.what === 'first' ? first(d) : d.what === 'whole' ? whole(d) : d.what === 'plain' ? plain(d) : d.what === 'sheet' ? sheet(d) : fromUrl(d)), bufs = [...new Set([...r.mips, ...(r.half || [])].map((x) => x.buffer))]; self.postMessage({ id: d.id, ...r }, bufs); }
  catch (err) { self.postMessage({ id: d.id, error: String(err) }); }
};
