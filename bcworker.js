// A worker for texarray.js: block-compresses one texture layer with all its mip levels (bcpack.js), off the main thread,
// so the textures squeeze on several cores while the rest of the game loads.
// In, either   { id, rgba (Uint8Array, transferred), size, format: 'bc3' | 'bc5' }              out: { id, mips: [Uint8Array, ...] }
// or           { id, url, size, format, half, key }: fetches and unpacks the picture here too    out: { id, mips, half: [...] or null, from }
//   half: also the third and fourth channel (height, AO) at half size, as bc5
//   cut: a second picture whose brightness is the first one's cut-out. In one file a canvas would turn the colour of every empty point
//     black (it multiplies colour by alpha), and leaves seen from afar would get dark rims
//   key: where the finished work is kept in the browser's own store (Cache Storage), so the next start only reads it back
import { encodeBC3, encodeBC5, halve, joinMips, splitMips } from './bcpack.js';

export const STORE = 'peregrine-textures-1';     // (a new number when the packing changes; texarray.js deletes the older ones)

function pack(rgba, size, enc) {
  const mips = []; let m = { data: rgba, width: size, height: size };
  for (;;) { mips.push(enc(m.data, m.width, m.height)); if (m.width === 1 && m.height === 1) return mips; m = halve(m.data, m.width, m.height); }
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
  let store = null; if (key) try { store = await caches.open(STORE); const hit = await store.match(key); if (hit) return { ...splitMips(new Uint8Array(await hit.arrayBuffer())), from: 'store' }; } catch { store = null; }
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const rgba = await pixels(await r.blob(), size);
  if (cut) { const c = await fetch(cut); if (!c.ok) throw new Error(`${cut}: ${c.status}`); const a = await pixels(await c.blob(), size); for (let i = 0; i < a.length; i += 4) rgba[i + 3] = a[i]; }
  const out = { half: half ? pack(halfTwo(rgba, size), size >> 1, encodeBC5) : null, mips: pack(rgba, size, format === 'bc3' ? encodeBC3 : encodeBC5) };
  if (store) try { await store.delete(key, { ignoreSearch: true }); await store.put(key, new Response(joinMips(out))); } catch { /* full, or a private window: worked out again next time */ }
  return { ...out, from: 'new' };
}

if (typeof self !== 'undefined' && typeof postMessage === 'function') self.onmessage = async (e) => {
  const d = e.data;
  if (d.rgba) { const mips = pack(d.rgba, d.size, d.format === 'bc3' ? encodeBC3 : encodeBC5); self.postMessage({ id: d.id, mips }, mips.map((x) => x.buffer)); return; }
  try { const r = await fromUrl(d), bufs = [...new Set([...r.mips, ...(r.half || [])].map((x) => x.buffer))]; self.postMessage({ id: d.id, ...r }, bufs); }
  catch (err) { self.postMessage({ id: d.id, error: String(err) }); }
};
