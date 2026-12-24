// The big models and shapes, squeezed ahead of time (tools/bake/shapes.mjs) and put back together to the last bit in the page's workers (engine/worker.js).
// A file without a squeezed twin (another car's, say), or a page without baked/, simply loads as it is.
import { openFile } from './files.js';

export function whole({ n, runs }) { const o = new Uint8Array(n); for (const [at, a] of runs) o.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); return o.buffer; }
let have = null; const ROOT = new URL('../', import.meta.url).href;
const list = () => (have ??= fetch(new URL('baked/shapes/index.json', ROOT)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
// the file's bytes
export async function openBytes(url, signal) {
  const full = new URL(url, globalThis.document && document.baseURI ? document.baseURI : ROOT).href, rel = full.startsWith(ROOT) ? full.slice(ROOT.length) : null, H = rel && await list();
  if (H && H[rel]) try { return (await openFile(new URL(`baked/shapes/${rel}.bin`, ROOT).href, 'whole')).value; } catch (e) { console.warn('the squeezed copy did not come:', rel, e); }
  const r = await fetch(full, signal ? { signal } : undefined); if (!r.ok) throw new Error(`Failed to fetch ${url}: ${r.status}`); return r.arrayBuffer();
}
// a model, as loader.loadAsync(url) would bring it
export const openModel = async (loader, url, bytes = null) => loader.parseAsync(bytes || await openBytes(url), url.slice(0, url.lastIndexOf('/') + 1) || './');      // (bytes: the file, where it is here already)
