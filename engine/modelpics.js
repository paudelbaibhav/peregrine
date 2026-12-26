// A model's own pictures (they come inside its file) squeezed for the graphics card, as all the others are: a quarter of the memory, an eighth where there is
// no see-through. The numbers of a picture are read back through the graphics card, because a canvas turns the colour of every empty point black.
import * as THREE from 'three';
import { work, keyOf } from '../texarray.js';

const can = (r) => typeof Worker !== 'undefined' && ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_rgtc'].every((n) => r.extensions.has(n));
export function pointsOf(renderer, image) {
  const gl = renderer.getContext(), S = renderer.state, w = image.width, h = image.height, t = gl.createTexture(), f = gl.createFramebuffer(), out = new Uint8Array(w * h * 4);
  S.activeTexture(gl.TEXTURE0); S.bindTexture(gl.TEXTURE_2D, t); S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); S.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; if (ok) gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
  S.bindFramebuffer(gl.FRAMEBUFFER, null); S.unbindTexture(); gl.deleteFramebuffer(f); gl.deleteTexture(t); renderer.setRenderTarget(null); return ok && !gl.getError() ? out : null;
}
// url: the file they came in. With it the squeezed pictures are kept for the next start (picstore.js), which then neither reads one back through the card nor squeezes it
// materials: their map (with its cut-out), normalMap, roughnessMap and metalnessMap. What can't be squeezed stays as it is
export async function squeezePictures(renderer, materials, url = null) {
  if (!can(renderer)) return; const done = new Map(), file = url && await keyOf(new URL(url, location.href).href, 'model'), size = (t) => t && t.image && t.image.width === t.image.height && Number.isInteger(Math.log2(t.image.width)) && t.image.width >= 64;
  const FORMAT = { bc5: THREE.RED_GREEN_RGTC2_Format, bc3: THREE.RGBA_S3TC_DXT5_Format, bc1: THREE.RGB_S3TC_DXT1_Format };
  function made(t, mips, s, format) {
    const q = new THREE.CompressedTexture(mips.map((data, l) => ({ data, width: Math.max(1, s >> l), height: Math.max(1, s >> l) })), s, s, FORMAT[format]);
    for (const k of ['wrapS', 'wrapT', 'magFilter', 'anisotropy', 'colorSpace', 'channel', 'name']) q[k] = t[k]; q.minFilter = THREE.LinearMipmapLinearFilter; q.offset.copy(t.offset); q.repeat.copy(t.repeat); q.flipY = false; q.generateMipmaps = false; q.needsUpdate = true; return q;
  }
  async function squeeze(t, kind, no) {
    const s = t.image.width, format = kind === 'way' ? 'bc5' : kind === 'colour' ? 'bc3' : 'bc1', key = file && file.replace('?model&', `?model-${no}-${format}-${s}&`);
    const kept = key && await work({ what: 'kept', key }).catch(() => null); if (kept && kept.mips) return made(t, kept.mips, s, format);
    const px = pointsOf(renderer, t.image); if (!px) return null; const row = 4 * s;
    if (t.flipY) for (let a = 0, b = s - 1; a < b; a++, b--) { const x = px.slice(a * row, (a + 1) * row); px.copyWithin(a * row, b * row, (b + 1) * row); px.set(x, b * row); }
    return made(t, (await work({ rgba: px, size: s, format, light: t.colorSpace === THREE.SRGBColorSpace, key }, [px.buffer])).mips, s, format);
  }
  const one = (t, kind) => { if (!size(t) || t.isCompressedTexture) return null; if (!done.has(t)) done.set(t, squeeze(t, kind, done.size).catch((e) => { console.warn('a model\'s picture stays as it is:', e); return null; })); return done.get(t); };
  const all = []; for (const m of new Set(materials)) for (const [k, kind] of [['map', 'colour'], ['normalMap', 'way'], ['roughnessMap', 'plain'], ['metalnessMap', 'plain']]) all.push([m, k, one(m[k], kind)]);
  for (const [m, k, p] of all) { const q = await p; if (q) m[k] = q; }
  for (const [t, q] of done) if (await q) { t.dispose(); if (t.image && t.image.close) t.image.close(); }
}
// one colour picture by itself
export async function squeezePicture(renderer, t, url = null) { const m = { map: t }; await squeezePictures(renderer, [m], url); return m.map; }
