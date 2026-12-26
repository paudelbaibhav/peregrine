// Texture arrays for the ground and the road, the way the houses load theirs (whole-map plan, step 5: the city's
// recipe for the whole map). Each set is packed at 2048 (tools/texpack.py): <name>_albedo (colour + roughness) and
// <name>_normal (normal x, y + height + AO). In the browser they are squeezed into GPU-compressed arrays on workers
// (bcpack.js, bcworker.js), so 2048 costs about the graphics memory 1024 did uncompressed:
//   alb  colour + roughness  BC3      nrm  normal x, y  BC5      hao  height, AO  BC5 at half size
// Where the card lacks either compressed format (most phones), alb and nrm drop to plain 1024.
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';
import { small as smaller } from './smallfiles.js';
import { canKeep, clearOld } from './picstore.js';
import { loadTimes } from './engine/loadtimes.js';

// Once a picture is on the graphics card the page's own copy of it is let go (Dec 23). three.js keeps it, and nothing reads it again:
// on High that was 900 MB held twice, in a browser tab, on a laptop. (After a lost graphics card the game loads again from the start.)
export function letGo(t) {
  t.onUpdate = () => { t.onUpdate = null; for (const m of t.mipmaps || []) m.data = null; if (t.image && t.image.data) t.image.data = null; };
  return t;
}
export async function loadPixels(url, size) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), row = size * 4;
  for (let y = 0; y < size; y++) out.set(d.subarray((size - 1 - y) * row, (size - y) * row), y * row);   // rows bottom-up
  return out;
}
export function arrayFrom(layers, size, format = THREE.RGBAFormat, bytes = 4) {
  const data = new Uint8Array(size * size * bytes * layers.length);
  layers.forEach((l, i) => data.set(l, i * size * size * bytes));
  const t = new THREE.DataArrayTexture(data, size, size, layers.length);
  t.format = format; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = SCENE.pictures.sharp;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return letGo(t);
}
function halfTwo(rgba, size, a, b) {
  const h = size >> 1, out = new Uint8Array(h * h * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
    const p = (2 * y * size + 2 * x) * 4, q = p + size * 4;
    out[(y * h + x) * 2] = (rgba[p + a] + rgba[p + 4 + a] + rgba[q + a] + rgba[q + 4 + a] + 2) >> 2;
    out[(y * h + x) * 2 + 1] = (rgba[p + b] + rgba[p + 4 + b] + rgba[q + b] + rgba[q + 4 + b] + 2) >> 2;
  }
  return out;
}
function halfRGBA(rgba, size) {
  const h = size >> 1, out = new Uint8Array(h * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
    const p = (2 * y * size + 2 * x) * 4, q = p + size * 4;
    for (let c = 0; c < 4; c++) out[(y * h + x) * 4 + c] = (rgba[p + c] + rgba[p + 4 + c] + rgba[q + c] + rgba[q + 4 + c] + 2) >> 2;
  }
  return out;
}
// ---- the workers: one pool for the whole page (each set of textures used to start six of its own)
const POOL = { jobs: [], workers: [], idle: [], wait: new Map(), id: 0 };
export function work(job, transfer = job.rgba ? [job.rgba.buffer] : []) {
  return new Promise((resolve, reject) => {
    job.id = POOL.id++; POOL.wait.set(job.id, { resolve, reject }); POOL.jobs.push([job, transfer]);
    const most = Math.max(1, Math.min(SCENE.pictures.workers, (navigator.hardwareConcurrency || 4) - SCENE.pictures.spare));      // (some threads stay free: the page itself, Windows and the player's other programs want one too)
    if (!POOL.idle.length && POOL.workers.length < most) {
      const w = new Worker(new URL('./bcworker.js', import.meta.url), { type: 'module' }); POOL.workers.push(w); POOL.idle.push(w);
      w.onmessage = (e) => { const q = POOL.wait.get(e.data.id); POOL.wait.delete(e.data.id); POOL.idle.push(w); if (e.data.error) q.reject(new Error(e.data.error)); else { loadTimes.picture(e.data.from); q.resolve(e.data); } next(); };
      w.onerror = (e) => { for (const q of POOL.wait.values()) q.reject(e); POOL.wait.clear(); POOL.jobs.length = 0; stop(); };
    }
    next();
  });
}
function stop() { for (const w of POOL.workers) w.terminate(); POOL.workers.length = POOL.idle.length = 0; }
function next() {
  while (POOL.idle.length && POOL.jobs.length) { const w = POOL.idle.shift(), [job, transfer] = POOL.jobs.shift(); w.postMessage(job, transfer); }
  if (!POOL.jobs.length && !POOL.wait.size) setTimeout(() => { if (!POOL.jobs.length && !POOL.wait.size) stop(); }, 3000);
}
const compressLayers = async (layers, size, format) => (await Promise.all(layers.map((rgba) => work({ rgba, size, format }, [rgba.buffer])))).map((r) => r.mips);

// ---- kept between starts (Dec 22, the optimization round). Unpacking and squeezing 116 pictures of 2048 x 2048 took about two
// minutes of processor time at every start, always with the same answer. The answer now stays in the browser's own store for
// this page (picstore.js; about 700 MB on disk; the browser may clear it, and then it is worked out again). A file's date and size are part
// of its name there, so a changed picture is always packed anew. ?texstore=off: as before.
const STORE = 'peregrine-textures-1';                   // (bcworker.js)
let storeOk = null;
function canStore() {
  return storeOk ??= (async () => {
    try {
      if (new URLSearchParams(location.search).get('texstore') === 'off' || !canKeep()) return false;
      await clearOld('peregrine-textures-', STORE);
      const e = await navigator.storage?.estimate?.(); return !e || e.quota - e.usage > (SCENE.pictures.dir ? 3e8 : 1.2e9) || e.usage > (SCENE.pictures.dir ? 3e7 : 3e8);
    } catch { return false; }
  })();
}
export async function keyOf(url, what) {
  if (!(await canStore())) return null;
  try { const r = await fetch(url, { method: 'HEAD' }), own = (r.headers.get('etag') || '').replace(/^W\//, ''), tag = own || r.headers.get('last-modified'); return r.ok && tag ? `${new URL(url, location.href).href.split('?')[0]}?${what}&${encodeURIComponent(tag)}&${own ? '' : r.headers.get('content-length')}` : null; } catch { return null; }
}
export const inWorkers = () => typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function';
async function layersFrom(urls, size, format, half) {
  return Promise.all(urls.map(async (u) => work({ url: new URL(u, location.href).href, size, format, half, key: await keyOf(u, `${format}-${size}${half ? '-h' : ''}`) })));
}

function compressedArray(perLayer, size, format) {
  const mipmaps = perLayer[0].map((_, lv) => {
    const s = Math.max(1, size >> lv), len = perLayer[0][lv].length, data = new Uint8Array(len * perLayer.length);
    perLayer.forEach((m, i) => data.set(m[lv], i * len));
    return { data, width: s, height: s };
  });
  const t = new THREE.CompressedArrayTexture(mipmaps, size, size, perLayer.length, format, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.anisotropy = SCENE.pictures.sharp; t.needsUpdate = true;
  return letGo(t);
}
// a layer the level never paints with (`skip`): there, so the numbers of the others stay, but empty and never fetched
const blankMips = (size) => { const L = []; for (let s = size; ; s = Math.max(1, s >> 1)) { L.push(new Uint8Array(Math.ceil(s / 4) ** 2 * 16)); if (s === 1) return L; } };
// albUrls / nrmUrls: one per layer; size: the sets' own size (2048, or 1024 for an old set, scaled up to match)
// skip: layers left empty; hao: false: no height and shade (scenery.js paint 'lite' reads neither)
export async function packedArrays(albUrls, nrmUrls, size, renderer, label = 'textures', small = false, { skip = [], hao = true } = {}) {
  // the Low setting and ?tex=1024: half the size, squeezed too (a quarter of the memory; plain 1024 took as much as squeezed 2048)
  if (globalThis.PEREGRINE_TEX_1024 === true || new URLSearchParams(location.search).get('tex') === '1024') small = true;
  const S = Math.min(SCENE.pictures.size, small ? Math.min(1024, size) : size), H = S >> 1; albUrls = albUrls.map(smaller); nrmUrls = nrmUrls.map(smaller);
  const can = renderer && renderer.extensions.has('WEBGL_compressed_texture_s3tc') && renderer.extensions.has('EXT_texture_compression_rgtc');
  const plain = !can;
  const t0 = performance.now(), done = (a, n, h, how) => {
    console.log(`${label}: textures ready in ${((performance.now() - t0) / 1000).toFixed(1)} s (${how})`);
    return { alb: compressedArray(a, S, THREE.RGBA_S3TC_DXT5_Format), nrm: compressedArray(n, S, THREE.RED_GREEN_RGTC2_Format), hao: hao ? compressedArray(h, H, THREE.RED_GREEN_RGTC2_Format) : null, mode: `compressed ${S}` };
  };
  if (!plain && inWorkers()) try {
    const none = skip.length ? { mips: blankMips(S), half: blankMips(H) } : null, only = (L) => L.filter((_, i) => !skip.includes(i)), whole = (L) => (none ? albUrls.map((_, i) => (skip.includes(i) ? none : L.shift())) : L);
    const [a, n] = await Promise.all([layersFrom(only(albUrls), S, 'bc3', false).then(whole), layersFrom(only(nrmUrls), S, 'bc5', hao).then(whole)]), all = [...a, ...n], kept = all.filter((x) => x.from === 'store').length;
    return done(a.map((x) => x.mips), n.map((x) => x.mips), n.map((x) => x.half), `${kept} of ${all.length} kept from the last start`);
  } catch (e) { console.warn(`${label}: packing in the workers failed, doing it here`, e); }
  const [albPx, nrmPx] = await Promise.all([Promise.all(albUrls.map((u, i) => (skip.includes(i) ? new Uint8Array(S * S * 4) : loadPixels(u, S)))), Promise.all(nrmUrls.map((u, i) => (skip.includes(i) ? new Uint8Array(S * S * 4) : loadPixels(u, S))))]);
  const two = nrmPx.map((p) => halfTwo(p, S, 2, 3));
  if (plain) {
    const fit = (p) => (S <= 1024 ? p : halfRGBA(p, S)), to = Math.min(1024, S);
    return { alb: arrayFrom(albPx.map(fit), to), nrm: arrayFrom(nrmPx.map(fit), to), hao: arrayFrom(two, H, THREE.RGFormat, 2), mode: `plain ${to}` };
  }
  const four = two.map((p) => { const o = new Uint8Array(p.length * 2); for (let i = 0, k = 0; i < p.length; i += 2, k += 4) { o[k] = p[i]; o[k + 1] = p[i + 1]; } return o; });
  const [a, n, h] = await Promise.all([compressLayers(albPx, S, 'bc3'), compressLayers(nrmPx, S, 'bc5'), compressLayers(four, H, 'bc5')]);
  return done(a, n, h, 'packed now');
}

// Single pictures (not arrays), squeezed the same way: the trees' leaves, bark and far cards (vegetation.js). list: [{ url, size, colour, wrap, cut }];
// colour: colour + cut-out (BC3, read as sRGB); otherwise two channels, which way a surface faces (BC5). cut: the address of the picture that
// holds the cut-out (bcworker.js says why it isn't in the same file). Rows run upward (v = 0 at the foot).
export async function packedPictures(list, renderer, label = 'pictures', small = false) {
  list = list.map((q) => ({ ...q, url: smaller(q.url), cut: q.cut ? smaller(q.cut) : q.cut }));
  if (globalThis.PEREGRINE_TEX_1024 === true || new URLSearchParams(location.search).get('tex') === '1024') small = true;
  const ex = renderer && renderer.extensions, can = ex && ex.has('WEBGL_compressed_texture_s3tc') && ex.has('WEBGL_compressed_texture_s3tc_srgb') && ex.has('EXT_texture_compression_rgtc');
  const t0 = performance.now(), size = (q) => (small && !SCENE.pictures.dir ? q.size >> 1 : q.size), format = (q) => (q.colour ? 'bc3' : 'bc5');
  const finish = (t, q) => { t.wrapS = t.wrapT = q.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(q.wrap ? 16 : 8, SCENE.pictures.sharp); if (q.colour) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const squeezed = (mips, q) => { const s = size(q), t = new THREE.CompressedTexture(mips.map((data, l) => ({ data, width: Math.max(1, s >> l), height: Math.max(1, s >> l) })), s, s, q.colour ? THREE.RGBA_S3TC_DXT5_Format : THREE.RED_GREEN_RGTC2_Format); t.generateMipmaps = false; return finish(t, q); };
  const done = (L, how) => { console.log(`${label}: ready in ${((performance.now() - t0) / 1000).toFixed(1)} s (${how})`); return L; };
  if (can && inWorkers()) try {
    const L = await Promise.all(list.map(async (q) => { const at = (u) => new URL(u, location.href).href, own = await keyOf(q.url, `${format(q)}-${size(q)}`), its = q.cut && own ? await keyOf(q.cut, 'cut') : null;
      return work({ url: at(q.url), size: size(q), format: format(q), half: false, cut: q.cut ? at(q.cut) : null, key: q.cut ? own && its && `${own}&${its.split('cut&')[1]}` : own }); }));
    return done(L.map((x, i) => squeezed(x.mips, list[i])), `${L.filter((x) => x.from === 'store').length} of ${L.length} kept from the last start`);
  } catch (e) { console.warn(`${label}: packing in the workers failed, doing it here`, e); }
  const px = await Promise.all(list.map(async (q) => { const [p, a] = await Promise.all([loadPixels(q.url, size(q)), q.cut ? loadPixels(q.cut, size(q)) : null]); if (a) for (let i = 0; i < a.length; i += 4) p[i + 3] = a[i]; return p; }));
  if (can) return done((await Promise.all(px.map((p, i) => compressLayers([p], size(list[i]), format(list[i]))))).map((m, i) => squeezed(m[0], list[i])), 'packed now');
  return done(px.map((p, i) => { const s = size(list[i]), t = new THREE.DataTexture(p, s, s, THREE.RGBAFormat); t.generateMipmaps = true; return finish(t, list[i]); }), 'plain');
}
