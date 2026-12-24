// Opens the engine's files off the page's own thread (engine/files.js).   in: { id, url }   out: { id, value, bytes } or { id, error }
import { openHere } from './files.js';
import { buffersOf } from './pack.js';
self.onmessage = async (e) => {
  const { id, url, as, more } = e.data;
  try { const r = await openHere(url, as, more); self.postMessage({ id, ...r }, [...buffersOf(r.value)]); } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
