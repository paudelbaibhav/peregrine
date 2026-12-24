// The picture shelf (step 3 of the engine plan). Every ground, road, wall and roof is painted from one shelf of a fixed size, whatever the map:
//   the library    every picture at 1024 x 1024, with all its smaller sizes: colour and roughness (BC3), the way it faces (BC5), height and shade (BC5)
//   the sharp set  a few places at 2048 x 2048, for the pictures that lie right before the eye
// A picture's finest size shows only where a point of it is as big as a point of the screen, and that is within about a tile's own length: 2 to 6 m. Further
// off the card reads the smaller sizes, and those are in the library. So with the right few in the sharp set the picture on the screen is the same as
// with every one of them held at 2048, in a third of the memory. Which ones are near is worked out ahead for the whole map (tools/bake/near.mjs).
//   (the method: texture streaming with the top level kept apart, as in Forza Motorsport's GDC 2010 talk; docs/ENGINE.md)
// The game starts with small ready made copies (small/1024/). The full pictures come while you drive, and the library then takes their exact halves.
import * as THREE from 'three';
import { S as SCENE } from '../scenery.js';
import { HAVE } from '../small/index.js';
import { work, keyOf, inWorkers } from '../texarray.js';

export const SHELF = {
  layers: 48,          // pictures the library has room for
  sharp: 12,           // ... and the sharp set
  bytes: 1.6e6,        // sent to the card in a frame at the most, while driving
  margin: 1.5,         // (how much sooner than needed the shader turns to the sharp set: cards differ a little in how they choose a size)
  whole: 2,            // full pictures being unpacked at a time while you drive
};
const ROOT = new URL('../', import.meta.url).href, levelsOf = (s) => Math.log2(s) + 1, SHARP = SCENE.pictures.size > 1024;
const pathOf = (url) => { const full = new URL(url, ROOT).href; return full.startsWith(ROOT) ? full.slice(ROOT.length) : null; };
const smallOf = (url) => { const p = pathOf(url); return p && HAVE.has('1024/' + p) ? './small/1024/' + p : url; };

// ---------------------------------------------------------------- the shader's side: lbGet(what, uv, id, dx, dy), lbRead(what, uv, id)   what: 0 colour, 1 the way it faces, 2 height and shade
export const LIB_GLSL = `
uniform highp sampler2DArray lbAlb, lbNrm, lbHao;${SHARP ? ' uniform highp sampler2DArray lbAlbS, lbNrmS;' : ''}
uniform vec2 lbAt[ ${SHELF.layers} ];      // where picture i lies: in the library, in the sharp set (-1: not there)
// how wide a point of the screen is on the picture, across: what a graphics card picks a size by
bool lbClose(vec2 dx, vec2 dy) { float a = max(dot(dx, dx), dot(dy, dy)), n = abs(dx.x * dy.y - dx.y * dy.x), m = max(n * n, a * a / 256.0); return m < a * ${((SHELF.margin / 1024) ** 2).toExponential(6)}; }
vec4 lbGet(int what, vec2 uv, int id, vec2 dx, vec2 dy) {
  vec2 at = lbAt[id];
  if (what == 2) return textureGrad(lbHao, vec3(uv, at.x), dx, dy);${SHARP ? `
  if (at.y >= 0.0 && lbClose(dx, dy)) return what == 0 ? textureGrad(lbAlbS, vec3(uv, at.y), dx, dy) : textureGrad(lbNrmS, vec3(uv, at.y), dx, dy);` : ''}
  return what == 0 ? textureGrad(lbAlb, vec3(uv, at.x), dx, dy) : textureGrad(lbNrm, vec3(uv, at.x), dx, dy);
}
vec4 lbRead(int what, vec2 uv, int id) { return lbGet(what, uv, id, dFdx(uv), dFdy(uv)); }
`;

let one = null;
export function library(renderer) { return (one ??= createLibrary(renderer)); }
export function createLibrary(renderer, { layers = SHELF.layers, sharp = SHARP ? SHELF.sharp : 0, job = work, key = keyOf } = {}) {
  const gl = renderer.getContext(), can = renderer.extensions.has('WEBGL_compressed_texture_s3tc') && renderer.extensions.has('EXT_texture_compression_rgtc');
  const F = can ? { alb: THREE.RGBA_S3TC_DXT5_Format, nrm: THREE.RED_GREEN_RGTC2_Format } : { alb: THREE.RGBAFormat, nrm: THREE.RGBAFormat }, GLF = can ? { alb: 0x83F3, nrm: 0x8DBD } : { alb: 0x1908, nrm: 0x1908 };
  const st = { mode: can ? 'squeezed' : 'plain', bytes: 0, sent: 0, first: 0, whole: 0, queue: 0 };
  const shelf = (kind, size, n) => {       // room for n pictures, empty: nothing is sent yet
    const mips = Array.from({ length: levelsOf(size) }, (_, l) => ({ data: null, width: size >> l, height: size >> l })), t = new THREE.CompressedArrayTexture(mips, size, size, n, F[kind], THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = SCENE.pictures.sharp; t.source.dataReady = false; t.needsUpdate = true;
    renderer.initTexture(t); for (const m of mips) st.bytes += (can ? Math.ceil(m.width / 4) ** 2 * 16 : m.width * m.width * 4) * n; return t;
  };
  sharp = can ? sharp : 0; const tex = { alb: shelf('alb', 1024, layers), nrm: shelf('nrm', 1024, layers), hao: shelf('nrm', 1024, layers), albS: sharp ? shelf('alb', 2048, sharp) : null, nrmS: sharp ? shelf('nrm', 2048, sharp) : null };
  const at = Array.from({ length: layers }, () => new THREE.Vector2(0, -1)), pics = [], byPath = new Map();
  const uniforms = { lbAlb: { value: tex.alb }, lbNrm: { value: tex.nrm }, lbHao: { value: tex.hao }, lbAlbS: { value: tex.albS || tex.alb }, lbNrmS: { value: tex.nrmS || tex.nrm }, lbAt: { value: at } };

  // ---- to the card, a slice at a time: rows of 4 x 4 blocks of one size of one picture
  const queue = [];
  function send(t, kind, size, layer, mips, then = null) { mips.forEach((d, l) => queue.push({ t, f: GLF[kind], l, layer, w: Math.max(1, size >> l), d, y: 0, then: l === mips.length - 1 ? then : null })); }
  function flush(bytes = SHELF.bytes) {
    if (!queue.length) return 0; const was = bytes, S = renderer.state; S.activeTexture(gl.TEXTURE0);
    while (queue.length && bytes > 0) {
      const q = queue[0]; S.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(q.t).__webglTexture);
      if (!can) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, q.l, 0, 0, q.layer, q.w, q.w, 1, gl.RGBA, gl.UNSIGNED_BYTE, q.d); bytes -= q.d.length; queue.shift(); if (q.then) q.then(); continue; }
      const rows = Math.ceil(q.w / 4), row = rows * 16, n = Math.max(1, Math.min(rows - q.y, bytes === Infinity ? rows : Math.ceil(bytes / row))), h = Math.min(q.w - q.y * 4, n * 4);
      gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, q.l, 0, q.y * 4, q.layer, q.w, h, 1, q.f, q.d.subarray(q.y * row, (q.y + n) * row)); bytes -= n * row; q.y += n;
      if (q.y >= rows) { queue.shift(); q.d = null; if (q.then) q.then(); }
    }
    S.unbindTexture(); st.queue = queue.length; if (was !== Infinity) st.sent += was - bytes; return queue.length;
  }

  // ---- the pictures
  const abs = (u) => new URL(u, ROOT).href;
  async function keysOf(p) { return (p.keys ??= (async () => { const k = async (u, what) => key(abs(u), what), half = (x) => (x ? x.replace('?', '.half?') : null), [a, n, sa, sn] = await Promise.all([k(p.alb, 'bc3-2048'), k(p.nrm, 'bc5-2048-h'), k(p.sAlb, 'bc3-1024'), k(p.sNrm, 'bc5-1024-i')]); return { a, n, ha: half(a), hn: half(n), sa, sn }; })()); }
  function place(p, r, kind) { const n = kind === 'nrm'; send(n ? tex.nrm : tex.alb, kind, 1024, p.layer, r.mips); if (n && r.half) send(tex.hao, 'nrm', 1024, p.layer, r.half); }
  async function first(p) {      // at 1024, now
    const K = can && inWorkers() ? await keysOf(p) : {}, what = can ? 'first' : 'plain', J = (kind) => job({ what, url: abs(kind === 'alb' ? p.alb : p.nrm), small: abs(kind === 'alb' ? p.sAlb : p.sNrm), size: 1024, format: kind === 'alb' ? 'bc3' : 'bc5', half: kind === 'nrm', key: SHARP ? (kind === 'alb' ? K.ha : K.hn) : null, smallKey: kind === 'alb' ? K.sa : K.sn });
    const [a, n] = await Promise.all([J('alb'), J('nrm')]); place(p, a, 'alb'); place(p, n, 'nrm'); p.exact = !SHARP || (a.exact && n.exact); st.first++;
  }
  async function whole(p) {      // at 2048: its half into the library, and all of it into the sharp set if it has a place there
    const K = await keysOf(p), [a, n] = await Promise.all([job({ what: 'whole', url: abs(p.alb), size: 2048, format: 'bc3', half: false, key: K.a, halfKey: K.ha }), job({ what: 'whole', url: abs(p.nrm), size: 2048, format: 'bc5', half: true, key: K.n, halfKey: K.hn })]);
    if (!p.exact) { place(p, { mips: a.mips.slice(1) }, 'alb'); place(p, { mips: n.mips.slice(1), half: n.half }, 'nrm'); p.exact = true; } st.whole++; return { a, n };
  }
  // names: the pictures of one kind of thing, in the order its shader counts them. -> their numbers on the shelf
  function take(list) {
    return list.map(([alb, nrm]) => { const path = pathOf(alb) || alb; let id = byPath.get(path); if (id !== undefined) return id;
      id = pics.length; if (id >= layers) throw new Error(`the shelf has room for ${layers} pictures (engine/library.js SHELF)`); const p = { id, layer: id, alb, nrm, sAlb: smallOf(alb), sNrm: smallOf(nrm), exact: false, slot: -1, busy: false }; pics.push(p); byPath.set(path, id); at[id].set(id, -1); p.first = first(p); p.first.catch(() => {}); return id; });
  }

  // ---- the sharp set: want(ids, nearest first) from the page, now and then
  const slots = Array.from({ length: sharp }, () => ({ p: null, stamp: 0 })); let stamp = 0, going = 0, wanted = [];
  function want(ids) { stamp++; wanted = ids.slice(0, sharp); for (const id of wanted) { const p = pics[id]; if (p && p.slot >= 0) slots[p.slot].stamp = stamp; } serve(); }
  function serve() {
    for (const id of wanted) { if (going >= SHELF.whole) return; const p = pics[id]; if (!p || p.slot >= 0 || p.busy) continue;
      p.busy = true; going++;
      whole(p).then(({ a, n }) => { const s = slots.reduce((b, q, i) => (q.busy || q.stamp === stamp && q.p ? b : b < 0 || !q.p || (slots[b].p && q.stamp < slots[b].stamp) ? i : b), -1); if (s < 0 || !wanted.includes(id)) { p.busy = false; return; }
        const q = slots[s]; if (q.p) { at[q.p.id].y = -1; q.p.slot = -1; } q.p = p; q.stamp = stamp; q.busy = true; p.slot = s; send(tex.albS, 'alb', 2048, s, a.mips); send(tex.nrmS, 'nrm', 2048, s, n.mips, () => { at[id].y = s; q.busy = p.busy = false; }); },
      (e) => { p.busy = false; p.failed = (p.failed || 0) + 1; if (p.failed < 3) console.warn('a full picture did not come:', p.alb, e); }).finally(() => { going--; serve(); }); }
    if (!wanted.some((id) => pics[id] && pics[id].slot < 0 && pics[id].busy)) refine();
  }
  // the rest of the full pictures, one after another, when nothing nearer wants the workers: the library then holds exactly what the full ones hold
  let calm = true; function refine() { if (!sharp || !calm || going >= SHELF.whole || queue.length > 60) return; const p = pics.find((q) => !q.exact && !q.busy && !(q.failed > 2)); if (!p) return; p.busy = true; going++; whole(p).then(() => { p.busy = false; }, () => { p.busy = false; p.failed = (p.failed || 0) + 1; }).finally(() => { going--; serve(); }); }
  return { tex, uniforms, pics, at, slots, st, can, take, want, flush, sharp, set refining(on) { calm = on; if (on) serve(); },
    async ready() { let n = -1; while (n !== pics.length) { n = pics.length; await Promise.all(pics.map((p) => p.first)); } },
    get done() { return pics.every((p) => p.exact) && !queue.length; } };
}
