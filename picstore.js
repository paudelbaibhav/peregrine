// Where the squeezed pictures wait for the next start (texarray.js, bcworker.js). The browser's Cache Storage is there only on a "secure" page: https, or
// localhost. Whoever opens the game over the local network, at http://<number>:8000, is on neither, and until Dec 23 unpacked and squeezed 116 pictures
// of 2048 x 2048 at every single start: minutes with every processor thread busy. IndexedDB is there on both, so there it is kept in that.
//   open(name) -> { get(key) -> bytes or null, put(key, bytes): takes the place of older ones of the same file, drop(key) } or null
const page = (k) => k.split('?')[0], kind = (k) => (k.split('?')[1] || '').split('&')[0];

async function inCaches(name) {
  const c = await caches.open(name);
  return { async get(key) { const hit = await c.match(key); return hit ? new Uint8Array(await hit.arrayBuffer()) : null; },
    async put(key, bytes) { await this.drop(key); await c.put(key, new Response(bytes)); },
    async drop(key) { for (const q of await c.keys(key, { ignoreSearch: true })) if (kind(q.url) === kind(key)) await c.delete(q); } };      // (one file may lie here in several kinds: only the same kind goes)
}
const done = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function inDB(name) {
  const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('pictures')) r.result.createObjectStore('pictures'); };
  const db = await done(r), at = (mode) => db.transaction('pictures', mode).objectStore('pictures');
  return { async get(key) { const v = await done(at('readonly').get(page(key) + '#' + kind(key))); return v && v.key === key ? new Uint8Array(v.bytes) : null; },      // (one place a file and size, so an older one is written over)
    async put(key, bytes) { await done(at('readwrite').put({ key, bytes }, page(key) + '#' + kind(key))); },
    async drop(key) { await done(at('readwrite').delete(page(key) + '#' + kind(key))); } };
}
const has = (k) => { try { return !!globalThis[k]; } catch { return false; } };      // (a private window may refuse even to be asked)
export const canKeep = () => has('caches') || has('indexedDB');
export async function open(name) { try { return has('caches') ? await inCaches(name) : has('indexedDB') ? await inDB(name) : null; } catch { return null; } }
// older packings of ours, thrown away
export async function clearOld(prefix, keep) {
  try { if (has('caches')) { for (const k of await caches.keys()) if (k.startsWith(prefix) && k !== keep) await caches.delete(k); } else if (has('indexedDB') && indexedDB.databases) for (const d of await indexedDB.databases()) if (d.name.startsWith(prefix) && d.name !== keep) indexedDB.deleteDatabase(d.name); } catch { /* next time */ }
}
