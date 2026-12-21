// Texture arrays for the ground and the road, the way the houses load theirs (whole-map plan, step 5: the city's
// recipe for the whole map). Each set is packed at 2048 (tools/texpack.py): <name>_albedo (colour + roughness) and
// <name>_normal (normal x, y + height + AO). In the browser they are squeezed into GPU-compressed arrays on workers
// (bcpack.js, bcworker.js), so 2048 costs about the graphics memory 1024 did uncompressed:
//   alb  colour + roughness  BC3      nrm  normal x, y  BC5      hao  height, AO  plain two channels at half size
// Where the card lacks either compressed format (most phones), or with ?tex=1024, alb and nrm drop to plain 1024.
import * as THREE from 'three';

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
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 16;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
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
function compressLayers(layers, size, format) {
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), workers = [], jobs = layers.map((rgba, id) => ({ id, rgba }));
  const out = new Array(layers.length);
  return new Promise((resolve, reject) => {
    let done = 0;
    const next = (w) => { const j = jobs.shift(); if (j) w.postMessage({ id: j.id, rgba: j.rgba, size, format }, [j.rgba.buffer]); };
    for (let i = 0; i < Math.min(n, layers.length); i++) {
      const w = new Worker(new URL('./bcworker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { out[e.data.id] = e.data.mips; if (++done === layers.length) { workers.forEach((x) => x.terminate()); resolve(out); } else next(w); };
      w.onerror = (e) => { workers.forEach((x) => x.terminate()); reject(e); };
      workers.push(w); next(w);
    }
  });
}
function compressedArray(perLayer, size, format) {
  const mipmaps = perLayer[0].map((_, lv) => {
    const s = Math.max(1, size >> lv), len = perLayer[0][lv].length, data = new Uint8Array(len * perLayer.length);
    perLayer.forEach((m, i) => data.set(m[lv], i * len));
    return { data, width: s, height: s };
  });
  const t = new THREE.CompressedArrayTexture(mipmaps, size, size, perLayer.length, format, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}
// albUrls / nrmUrls: one per layer; size: the sets' own size (2048, or 1024 for an old set, scaled up to match)
export async function packedArrays(albUrls, nrmUrls, size, renderer, label = 'textures') {
  const S = size, H = S >> 1;
  const can = renderer && renderer.extensions.has('WEBGL_compressed_texture_s3tc') && renderer.extensions.has('EXT_texture_compression_rgtc');
  const plain = !can || S < 2048 || new URLSearchParams(location.search).get('tex') === '1024' || globalThis.PEREGRINE_TEX_1024 === true;
  const [albPx, nrmPx] = await Promise.all([Promise.all(albUrls.map((u) => loadPixels(u, S))), Promise.all(nrmUrls.map((u) => loadPixels(u, S)))]);
  const hao = arrayFrom(nrmPx.map((p) => halfTwo(p, S, 2, 3)), H, THREE.RGFormat, 2);
  if (plain) {
    const fit = (p) => (S === 1024 ? p : halfRGBA(p, S));
    return { alb: arrayFrom(albPx.map(fit), 1024), nrm: arrayFrom(nrmPx.map(fit), 1024), hao, mode: 'plain 1024' };
  }
  const t0 = performance.now();
  const a = await compressLayers(albPx, S, 'bc3'), n = await compressLayers(nrmPx, S, 'bc5');
  console.log(`${label}: compressed in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return { alb: compressedArray(a, S, THREE.RGBA_S3TC_DXT5_Format), nrm: compressedArray(n, S, THREE.RED_GREEN_RGTC2_Format), hao, mode: `compressed ${S}` };
}
