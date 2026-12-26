// The picture shelf (step 3 of the engine plan). Every ground, road, wall and roof is painted from one shelf of a fixed size, whatever the map:
//   the library    every picture at 1024 x 1024, with all its smaller sizes: colour and roughness (BC3), the way it faces (BC5), height and shade (BC5)
//   the sharp set  a few places at 2048 x 2048, for the pictures that lie right before the eye
// A picture's finest size shows only where a point of it is as big as a point of the screen, and that is within about a tile's own length: 2 to 6 m. Further
// off the card reads the smaller sizes, and those are in the library. So with the right few in the sharp set the picture on the screen is the same as
// with every one of them held at 2048, in a third of the memory. Which ones are near is worked out ahead for the whole map (tools/bake/near.mjs).
//   (the method: texture streaming with the top level kept apart, as in Forza Motorsport's GDC 2010 talk; docs/ENGINE.md)
// The game starts with very small ready made copies (small/512/, a third of the bytes): better ones come before the first frame for what lies near the start
// (near.js `open`), and for the rest while you drive, the nearest first. The library then takes the exact halves of the full pictures.
import * as THREE from 'three';
import { S as SCENE } from '../scenery.js';
import { halve } from '../bcpack.js';
import { HAVE } from '../small/index.js';
import { work, keyOf, inWorkers, loadPixels } from '../texarray.js';

export const SHELF = {
  layers: 48,          // pictures the library has room for
  sharp: [[900, 10], [1300, 12], [1e9, 16]],      // ... and the sharp set: how many, in a picture up to so many points high (what lies near enough shows more on a finer screen)
  bytes: 1.6e6,        // sent to the card in a frame at the most, while driving
  margin: 1.5,         // (how much sooner than needed the shader turns to the sharp set: cards differ a little in how they choose a size)
  whole: 2,            // full pictures being unpacked at a time while you drive
};
const ROOT = new URL('../', import.meta.url).href, levelsOf = (s) => Math.log2(s) + 1, SHARP = SCENE.pictures.size > 1024;
const pathOf = (url) => { const full = new URL(url, ROOT).href; return full.startsWith(ROOT) ? full.slice(ROOT.length) : null; };
const smallOf = (url) => { const p = pathOf(url); return p && HAVE.has('1024/' + p) ? './small/1024/' + p : url; }, tinyOf = (url) => { const p = pathOf(url); return SHARP && p && HAVE.has('512/' + p) ? './small/512/' + p : null; };

// ---------------------------------------------------------------- the shader's side
//   lbGet(what, uv, at, dx, dy), lbRead(what, uv, at)   what: 0 colour, 1 the way it faces, 2 height and shade; at: where the picture lies (take())
export const LIB_GLSL = `
uniform highp sampler2DArray lbAlb, lbNrm, lbHao;${SHARP ? ' uniform highp sampler2DArray lbAlbS, lbNrmS;' : ''}
// how wide a point of the screen is on the picture, across: what a graphics card picks a size by
bool lbClose(vec2 dx, vec2 dy) { float a = max(dot(dx, dx), dot(dy, dy)), n = abs(dx.x * dy.y - dx.y * dy.x); return max(n * n, a * a / 256.0) < a * ${((SHELF.margin / 1024) ** 2).toExponential(6)}; }
vec4 lbGet(int what, vec2 uv, vec2 at, vec2 dx, vec2 dy) {      // at: x its place in the library, y its place in the sharp set (-1: none)
  if (what == 2) return textureGrad(lbHao, vec3(uv, at.x), dx, dy);${SHARP ? `
  if (at.y >= 0.0 && lbClose(dx, dy)) return what == 0 ? textureGrad(lbAlbS, vec3(uv, at.y), dx, dy) : textureGrad(lbNrmS, vec3(uv, at.y), dx, dy);` : ''}
  return what == 0 ? textureGrad(lbAlb, vec3(uv, at.x), dx, dy) : textureGrad(lbNrm, vec3(uv, at.x), dx, dy);
}
vec4 lbRead(int what, vec2 uv, vec2 at) {                        // (the card works out the steps by itself: quicker)
  if (what == 2) return texture(lbHao, vec3(uv, at.x));
  vec4 c = what == 0 ? texture(lbAlb, vec3(uv, at.x)) : texture(lbNrm, vec3(uv, at.x));${SHARP ? `
  vec2 dx = dFdx(uv), dy = dFdy(uv); if (at.y >= 0.0 && lbClose(dx, dy)) c = what == 0 ? textureGrad(lbAlbS, vec3(uv, at.y), dx, dy) : textureGrad(lbNrmS, vec3(uv, at.y), dx, dy);` : ''}
  return c;
}
`;

const sharpFor = (renderer) => (SHARP ? SHELF.sharp.find(([tall]) => renderer.domElement.height <= tall)[1] : 0);
let one = null;
export function library(renderer) { return (one ??= createLibrary(renderer)); }
export function createLibrary(renderer, { layers = SHELF.layers, sharp = sharpFor(renderer), job = work, key = keyOf } = {}) {
  const gl = renderer.getContext(), can = renderer.extensions.has('WEBGL_compressed_texture_s3tc') && renderer.extensions.has('EXT_texture_compression_rgtc');
  const F = can ? { alb: THREE.RGBA_S3TC_DXT5_Format, nrm: THREE.RED_GREEN_RGTC2_Format } : { alb: THREE.RGBAFormat, nrm: THREE.RGFormat }, GLF = can ? { alb: 0x83F3, nrm: 0x8DBD } : { alb: 0x1908, nrm: 0x8227 }, bytesOf = { alb: 4, nrm: 2 }, HAO = SHARP ? 1024 : 512;
  const st = { mode: can ? 'squeezed' : 'plain', bytes: 0, sent: 0, first: 0, whole: 0, queue: 0 };
  const shelf = (kind, size, n) => {       // room for n pictures, empty: nothing is sent yet
    const mips = Array.from({ length: levelsOf(size) }, (_, l) => ({ data: null, width: size >> l, height: size >> l })), t = new THREE.CompressedArrayTexture(mips, size, size, n, F[kind], THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = SCENE.pictures.sharp; t.source.dataReady = false; t.needsUpdate = true;
    renderer.initTexture(t); for (const m of mips) st.bytes += (can ? Math.ceil(m.width / 4) ** 2 * 16 : m.width * m.width * bytesOf[kind]) * n; return t;
  };
  sharp = can ? sharp : 0; const tex = { alb: shelf('alb', 1024, layers), nrm: shelf('nrm', 1024, layers), hao: shelf('nrm', HAO, layers), albS: sharp ? shelf('alb', 2048, sharp) : null, nrmS: sharp ? shelf('nrm', 2048, sharp) : null };
  const pics = [], byPath = new Map();
  const uniforms = { lbAlb: { value: tex.alb }, lbNrm: { value: tex.nrm }, lbHao: { value: tex.hao }, lbAlbS: { value: tex.albS || tex.alb }, lbNrmS: { value: tex.nrmS || tex.nrm } };

  // ---- to the card, a slice at a time: rows of 4 x 4 blocks of one size of one picture
  const queue = [];
  function send(t, kind, size, layer, mips, then = null) { mips.forEach((d, l) => queue.push({ t, f: GLF[kind], l, layer, w: Math.max(1, size >> l), d, y: 0, then: l === mips.length - 1 ? then : null })); }
  function flush(bytes = SHELF.bytes) {
    if (!queue.length) return 0; const was = bytes, S = renderer.state; S.activeTexture(gl.TEXTURE0);
    while (queue.length && bytes > 0) {
      const q = queue[0]; S.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(q.t).__webglTexture);
      if (!can) { S.pixelStorei(gl.UNPACK_ALIGNMENT, 1); S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, q.l, 0, 0, q.layer, q.w, q.w, 1, q.f, gl.UNSIGNED_BYTE, q.d); bytes -= q.d.length; queue.shift(); if (q.then) q.then(); continue; }
      const rows = Math.ceil(q.w / 4), row = rows * 16, n = Math.max(1, Math.min(rows - q.y, bytes === Infinity ? rows : Math.ceil(bytes / row))), h = Math.min(q.w - q.y * 4, n * 4);
      gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, q.l, 0, q.y * 4, q.layer, q.w, h, 1, q.f, q.d.subarray(q.y * row, (q.y + n) * row)); bytes -= n * row; q.y += n;
      if (q.y >= rows) { queue.shift(); q.d = null; if (q.then) q.then(); }
    }
    S.unbindTexture(); st.queue = queue.length; if (was !== Infinity) st.sent += was - bytes; return queue.length;
  }

  // ---- the pictures
  const abs = (u) => new URL(u, ROOT).href;
  async function keysOf(p) { return (p.keys ??= (async () => { const k = async (u, what) => key(abs(u), what), half = (x) => (x ? x.replace('?', '.half?') : null), none = Promise.resolve(null), [a, n, sa, sn, ta, tn] = await Promise.all([k(p.alb, 'bc3-2048'), k(p.nrm, 'bc5-2048-h'), k(p.sAlb, 'bc3-1024'), k(p.sNrm, SHARP ? 'bc5-1024-i' : 'bc5-1024-h'), p.tAlb ? k(p.tAlb, 'bc3-tiny') : none, p.tNrm ? k(p.tNrm, 'bc5-tiny') : none]); return { a, n, ha: half(a), hn: half(n), sa, sn, ta, tn }; })()); }
  function place(p, r, kind) { const n = kind === 'nrm'; send(n ? tex.nrm : tex.alb, kind, 1024, p.at.x, r.mips); if (n && r.half) send(tex.hao, 'nrm', HAO, p.at.x, r.half); }
  // a browser whose workers cannot unpack pictures: unpacked here, squeezed there
  async function here(d) {
    const px = await loadPixels(d.small, 1024), two = (o) => { const q = new Uint8Array(px.length); for (let i = 0; i < q.length; i += 4) { q[i] = px[i + o]; q[i + 1] = px[i + o + 1]; } return q; }, mips = (p, n) => { const L = []; let m = { data: p, width: 1024, height: 1024 }; for (;;) { L.push(m.data); if (m.width === 1) break; m = halve(m.data, m.width, m.height); } return n === 4 ? L : L.map((q) => { const o = new Uint8Array(q.length / 2); for (let i = 0, k = 0; i < q.length; i += 4) { o[k++] = q[i]; o[k++] = q[i + 1]; } return o; }); }, fit = (L) => L.slice(Math.log2(1024 / HAO));
    if (!can) return { mips: mips(d.half ? two(0) : px, d.half ? 2 : 4), half: d.half ? fit(mips(two(2), 2)) : null, exact: true };
    return { half: d.half ? fit((await job({ rgba: two(2), size: 1024, format: 'bc5' })).mips) : null, mips: (await job({ rgba: px, size: 1024, format: d.format })).mips, exact: true };
  }
  async function first(p, tiny = SHARP) {      // at 1024, now; tiny: from the smallest copy
    const inW = inWorkers(), K = can && inW ? await keysOf(p) : {}; tiny &&= can && inW;      // (without squeezing or workers nothing better comes later: at 1024 at once)
    const J = (kind) => { const n = kind === 'nrm', d = { url: abs(n ? p.nrm : p.alb), small: abs((tiny && (n ? p.tNrm : p.tAlb)) || (n ? p.sNrm : p.sAlb)), tiny: tiny && !!(n ? p.tNrm : p.tAlb), size: 1024, haoSize: HAO, format: n ? 'bc5' : 'bc3', half: n };
      return !inW ? here(d) : !can ? job({ ...d, what: 'plain' }) : SHARP ? job({ ...d, what: 'first', key: n ? K.hn : K.ha, smallKey: n ? K.sn : K.sa, tinyKey: n ? K.tn : K.ta }) : job({ ...d, url: d.small, key: n ? K.sn : K.sa }); };
    const [a, n] = await Promise.all([J('alb'), J('nrm')]); place(p, a, 'alb'); place(p, n, 'nrm'); p.exact = !sharp || !!(a.exact && n.exact); p.rough = !!(a.rough || n.rough); st.first++;
  }
  // the ready made copy of 1024, for a picture that is never wanted in full
  const better = (p) => first(p, false);
  async function whole(p) {      // at 2048: its half into the library, and all of it into the sharp set if it has a place there
    const K = await keysOf(p), [a, n] = await Promise.all([job({ what: 'whole', url: abs(p.alb), size: 2048, format: 'bc3', half: false, key: K.a, halfKey: K.ha, tinyKey: K.ta }), job({ what: 'whole', url: abs(p.nrm), size: 2048, format: 'bc5', half: true, key: K.n, halfKey: K.hn, tinyKey: K.tn })]);
    if (!p.exact) { p.rough = false; place(p, { mips: a.mips.slice(1) }, 'alb'); place(p, { mips: n.mips.slice(1), half: n.half }, 'nrm'); p.exact = true; } st.whole++; return { a, n };
  }
  // list: [[colour, normal, its size in metres], ...], one kind of thing's pictures in the order its shader counts them -> where each lies: vectors for its `uniform vec2 xxAt[]`
  // (the shelf moves them itself when a picture comes into the sharp set or leaves it). A picture that two kinds use lies here once
  // fine: false for what is never seen from closer than 1024 shows
  function take(list, { fine = true } = {}) {
    return list.map(([alb, nrm, tile = 3]) => { alb = abs(alb); nrm = abs(nrm); const path = pathOf(alb) || alb; let p = byPath.get(path); if (p) { p.tile = Math.max(p.tile, tile); p.fine ||= fine; return p.at; }
      const id = pics.length; if (id >= layers) throw new Error(`the shelf has room for ${layers} pictures (engine/library.js SHELF)`);
      p = { id, path, tile, fine, at: new THREE.Vector2(id, -1), alb, nrm, sAlb: smallOf(alb), sNrm: smallOf(nrm), tAlb: tinyOf(alb), tNrm: tinyOf(nrm), rough: false, exact: false, slot: -1, busy: false }; pics.push(p); byPath.set(path, p); p.first = first(p); p.first.catch(() => {}); return p.at; });
  }

  // ---- the sharp set: want(ids, nearest first) from the page, now and then
  const slots = Array.from({ length: sharp }, () => ({ p: null, stamp: 0 })); let stamp = 0, going = 0, wanted = [];
  function want(ids) { stamp++; wanted = ids.filter((id) => pics[id].fine).slice(0, sharp); for (const id of wanted) { const p = pics[id]; if (p && p.slot >= 0) slots[p.slot].stamp = stamp; } serve(); }
  function serve() {
    for (const id of wanted) { if (going >= SHELF.whole) return; const p = pics[id]; if (!p || p.slot >= 0 || p.busy) continue;
      p.busy = true; going++;
      whole(p).then(({ a, n }) => { const s = slots.reduce((b, q, i) => (q.busy || q.stamp === stamp && q.p ? b : b < 0 || !q.p || (slots[b].p && q.stamp < slots[b].stamp) ? i : b), -1); if (s < 0 || !wanted.includes(id)) { p.busy = false; return; }
        const q = slots[s]; if (q.p) { q.p.at.y = -1; q.p.slot = -1; } q.p = p; q.stamp = stamp; q.busy = true; p.slot = s; send(tex.albS, 'alb', 2048, s, a.mips); send(tex.nrmS, 'nrm', 2048, s, n.mips, () => { p.at.y = s; q.busy = p.busy = false; }); },
      (e) => { p.busy = false; p.failed = (p.failed || 0) + 1; if (p.failed < 3) console.warn('a full picture did not come:', p.alb, e); }).finally(() => { going--; serve(); }); }
    if (!wanted.some((id) => pics[id] && pics[id].slot < 0 && pics[id].busy)) refine();
  }
  // the rest of the full pictures, one after another, when nothing nearer wants the workers: the library then holds exactly what the full ones hold
  // (soon: the pictures round the camera, the nearest first)
  // another picture quality on a finer or coarser screen: more or fewer places. The new ones are empty and fill up again from what is kept, the nearest first
  function refit(n = sharpFor(renderer)) {
    if (!can || !sharp || n === sharp) return; const old = [tex.albS, tex.nrmS]; for (let i = queue.length - 1; i >= 0; i--) if (old.includes(queue[i].t)) queue.splice(i, 1);
    for (const s of slots) if (s.p) { s.p.at.y = -1; s.p.slot = -1; s.p.busy = false; } sharp = n; slots.length = 0; for (let i = 0; i < n; i++) slots.push({ p: null, stamp: 0 });
    tex.albS = shelf('alb', 2048, n); tex.nrmS = shelf('nrm', 2048, n); uniforms.lbAlbS.value = tex.albS; uniforms.lbNrmS.value = tex.nrmS; for (const t of old) t.dispose(); serve();
  }
  let calm = false, soon = []; const poor = (q) => q && !q.busy && !(q.failed > 2) && (q.fine && sharp ? !q.exact : q.rough);
  const improve = (p) => { p.busy = true; going++; return (p.fine && sharp ? whole(p).then(() => { p.rough = false; }) : better(p)).then(() => { p.busy = false; }, () => { p.busy = false; p.failed = (p.failed || 0) + 1; }).finally(() => { going--; serve(); }); };
  function refine() { if (!calm || going >= SHELF.whole || queue.length > 60) return; let p = null; for (const id of soon) if (poor(pics[id])) { p = pics[id]; break; } p ||= pics.find(poor); if (p) improve(p); }
  return { tex, uniforms, pics, byPath, slots, st, can, take, want, flush, refit, get sharp() { return sharp; }, set soon(ids) { soon = ids; }, get refining() { return calm; }, set refining(on) { calm = on; if (on) serve(); },
    async ready() { let n = -1; while (n !== pics.length) { n = pics.length; await Promise.all(pics.map((p) => p.first)); } },
    // before the first frame: `sharpest` in full, in their places; `next` at least as good as 1024
    async open(sharpest, next, breath) { want(sharpest); const poorOnes = next.map((id) => pics[id]).filter((p) => poor(p) && !wanted.includes(p.id)); const job = Promise.all(poorOnes.map((p) => { p.busy = true; return better(p).catch(() => {}).then(() => { p.busy = false; }); })); let left = true; job.then(() => { left = false; });
      while (left || queue.length || wanted.some((id) => pics[id].slot < 0 && !(pics[id].failed > 2))) { flush(8e6); await breath(); } },
    get done() { return !pics.some(poor) && !queue.length; } };
}
