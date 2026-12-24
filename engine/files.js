// The engine's files, opened away from the page (engine/worker.js): fetched, unzipped and put together in a worker, handed over without a copy.
// Where a browser has no module workers, or in the tests, the same work is done here.
import { read, unzip } from './pack.js';

// as: nothing: one of the engine's own files; 'png': a picture's numbers (pngread.js); 'hills': the carved hills (hills.js), `more`: the land's grid; 'whole': a file cut into runs (shapes.js), whole again
export async function openHere(url, as = null, more = null) {
  const r = await fetch(url); if (!r.ok) throw new Error(`Failed to fetch ${url}: ${r.status}`); const bytes = new Uint8Array(await r.arrayBuffer());
  if (as && as !== 'whole') { const { readPNG, inflateBrowser } = await import('../pngread.js'), p = await readPNG(bytes, inflateBrowser); return { value: as === 'hills' ? (await import('../hills.js')).unpackHills(p, more) : p, bytes: bytes.length }; }
  const value = read(await unzip(bytes)); return { value: as === 'whole' ? (await import('./shapes.js')).whole(value) : value, bytes: bytes.length };
}
const pool = { list: [], next: 0, id: 0, wait: new Map(), off: false, most: 2 };
function worker() {
  if (pool.list.length < pool.most) {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); pool.list.push(w);
    w.onmessage = (e) => { const q = pool.wait.get(e.data.id); pool.wait.delete(e.data.id); if (!q) return; if (e.data.error) q.no(new Error(e.data.error)); else q.yes(e.data); };
    w.onerror = (e) => { pool.off = true; for (const q of pool.wait.values()) q.no(new Error('the engine\'s worker stopped: ' + (e && e.message))); pool.wait.clear(); };
    return w;
  }
  return pool.list[pool.next++ % pool.list.length];
}
// -> { value, bytes (as they came over the wire) }
export async function openFile(url, as = null, more = null) {
  url = new URL(url, globalThis.document && document.baseURI ? document.baseURI : globalThis.location ? location.href : import.meta.url).href;
  if (typeof Worker !== 'function' || pool.off) return openHere(url, as, more);
  try { return await new Promise((yes, no) => { const id = pool.id++, w = worker(); pool.wait.set(id, { yes, no }); w.postMessage({ id, url, as, more }); }); }
  catch (e) { if (/Failed to fetch/.test(String(e))) throw e; pool.off = true; return openHere(url, as, more); }
}
