// The shader book (Dec 26). A shader is the small program the graphics card paints a thing with. The game has about 120, and on Windows the browser takes a
// quarter of a second to four seconds for each. three.js asks for one when the thing it belongs to stands in the world, so most of a first start was spent
// waiting for them, one after another, while the other processor threads had nothing to do.
//
// The book is the list of all of them, written down ahead of time (tools/bake/shaders.mjs). At the first moment of a start the whole list is handed to the
// browser, which builds them side by side while the page goes on with the world. When three.js later asks for one of them, it gets the one from the book.
//   a shader that is not in the book is built when it is asked for, as before: nothing can look wrong because of an old book, it only takes longer
//     (test/shaderbook.mjs says when the book no longer fits the game)
//   one that three.js lets go (the old car's) is kept for the next thing that asks for the same: another car needs almost no new ones
//   a shader's own name (SHADER_NAME, there for tools that look into a frame) counts for nothing here, else every car would have a set of its own
//   ?book=off: without all this
import { LEVEL } from '../level.js';
import { openEarly } from './files.js';

export const BOOKS = { lite: 'lite', low: 'low', medium: 'full', high: 'full', ultra: 'full' };      // (Medium, High and Ultra paint with the same shaders)
export const bookOf = (level) => new URL(`../shaders/${BOOKS[level] || 'full'}.json`, import.meta.url);

// ---- the file: `files`: which of the engine's files a start opens, in order (they are fetched and unpacked now, files.js); pieces of text, and for every shader the numbers of its pieces, its corners' half first (tools/bake/shaders.mjs writes it)
export function readBook({ text, list }) { const put = (L) => { let s = ''; for (const k of L) s += text[k]; return s; }; return list.map(([v, f]) => [put(v), put(f)]); }
const plain = (src) => src.replace(/#define SHADER_NAME .*/, '#define SHADER_NAME of_the_game');

const ASKS = ['useProgram', 'getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation', 'getUniformBlockIndex', 'uniformBlockBinding',
  'getActiveUniformBlockParameter', 'getActiveUniformBlockName', 'getActiveUniforms', 'getUniformIndices', 'getUniform', 'validateProgram', 'getFragDataLocation'];

// gl: the game's drawing surface; three.js goes on calling it as always
export function createShaderBook(gl) {
  const asks = ASKS.filter((k) => gl[k]), real = Object.fromEntries([...asks, 'createProgram', 'attachShader', 'bindAttribLocation', 'linkProgram', 'deleteProgram', 'shaderSource', 'compileShader', 'createShader'].map((k) => [k, gl[k].bind(gl)]));
  const V = gl.VERTEX_SHADER, F = gl.FRAGMENT_SHADER, DONE = 0x91B1, late = gl.getExtension('KHR_parallel_shader_compile');
  // what the game will ask the drawing surface for later: asked now, because once the browser has its hands full of shaders the page would stand still until the last of them for each answer
  for (const x of ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_rgtc', 'EXT_texture_filter_anisotropic', 'EXT_disjoint_timer_query_webgl2']) gl.getExtension(x);
  const shelf = new Map(), all = [], asked = new WeakMap(), words = new WeakMap(), st = { book: 0, given: 0, again: 0, own: 0, early: 0, others: [], asked: 0, ready: 0, left: 0 };
  // one shader: { key, v, f, first: the name of its corner list 0, prog, free }
  const add = (v, f, first) => { const key = first + '\n' + v + '\n@@\n' + f, e = { key, v, f, first, prog: null, free: true }; if (!shelf.has(key)) shelf.set(key, []); shelf.get(key).push(e); all.push(e); return e; };
  // the two halves of a shader; many share one of them, and each half is read by the browser only once
  const halves = new Map(), half = (type, src) => { const k = type + src; let s = halves.get(k); if (!s) { s = real.createShader(type); real.shaderSource(s, src); real.compileShader(s); halves.set(k, s); } return s; };
  const read = (e) => { half(V, e.v); half(F, e.f); };
  function build(e, prog = real.createProgram()) {
    e.prog = prog; real.attachShader(prog, half(V, e.v)); real.attachShader(prog, half(F, e.f)); if (e.first) real.bindAttribLocation(prog, 0, e.first); real.linkProgram(prog); return e;
  }
  // ---- what three.js sees: the same calls. Nothing is built before the last of them (linkProgram), when it is known which shader is meant
  gl.shaderSource = (s, src) => { words.set(s, src); }; gl.compileShader = () => {};
  gl.attachShader = (p, s) => { const a = asked.get(p) || {}; asked.set(p, a); (a.src ??= []).push(words.get(s)); };      // (the corners' half comes first)
  gl.bindAttribLocation = (p, i, name) => { const a = asked.get(p) || {}; asked.set(p, a); if (i === 0) a.first = name; };
  gl.linkProgram = (p) => {
    const a = asked.get(p), [v, f] = a.src.map(plain), first = a.first || '', key = first + '\n' + v + '\n@@\n' + f, e = (shelf.get(key) || []).find((q) => q.free);
    if (e) { if (!e.prog) build(e); st[e.used ? 'again' : 'given']++; a.e = e; } else { a.e = build(add(v, f, first), p); st.own++; if (st.others.length < 8) st.others.push((/#define SHADER_NAME (\S+)/.exec(a.src[0]) || /#define SHADER_TYPE (\S+)/.exec(a.src[0]) || [0, 'unnamed'])[1]); }
    a.e.free = false; a.e.used = true; a.src = null;
  };
  gl.deleteProgram = (p) => { const a = asked.get(p); if (!a || !a.e) return real.deleteProgram(p); a.e.free = true; if (a.e.prog !== p) real.deleteProgram(p); asked.delete(p); };
  for (const k of asks) gl[k] = (p, ...more) => { const a = p && asked.get(p); return real[k](a && a.e ? a.e.prog : p, ...more); };

  const done = (e) => !e.prog || !late || real.getProgramParameter(e.prog, DONE);
  return { st, all,
    // the whole list to the browser, in the order the game will ask for them; a few at a time, so the page keeps moving
    async open(list) {
      const had = new Map(); for (const e of all) had.set(e.key, (had.get(e.key) || 0) + 1);      // (three.js has asked for the first few already)
      const mine = all.length; for (const [v, f] of list) { const key = 'position\n' + plain(v) + '\n@@\n' + plain(f), n = had.get(key) || 0; if (n) had.set(key, n - 1); else add(plain(v), plain(f), 'position'); } st.book = all.length - mine; st.early = mine; st.asked = performance.now(); let t = st.asked;
      const way = new URLSearchParams(location.search).get('bookway') || 'c', L = all.filter((e) => !e.prog), rest = async () => { if (performance.now() - t > 8) { await new Promise((r) => setTimeout(r)); t = performance.now(); } };
      if (way !== 'a') { for (const e of L) { read(e); await rest(); } gl.flush(); st.read = performance.now(); }
      if (way === 'f') { let at = 0; const going = new Set(); await new Promise((yes) => { const more = () => { for (const e of going) if (done(e)) going.delete(e); while (at < L.length && going.size < 10) { const e = L[at++]; if (!e.prog) { build(e); going.add(e); } } gl.flush(); if (at < L.length) setTimeout(more, 15); else yes(); }; more(); }); }
      else if (way === 'd') for (let i = 0; i < L.length; i += 8) { for (const e of L.slice(i, i + 8)) if (!e.prog) build(e); gl.flush(); await new Promise((r) => setTimeout(r, 60)); } else for (const e of L) { if (!e.prog) build(e); await rest(); }
      st.linked = performance.now();
      gl.flush(); const wait = () => { st.left = all.filter((e) => !done(e)).length; if (st.left) setTimeout(wait, 60); else st.ready = performance.now(); }; wait();
    },
    // which of the book's shaders nobody has asked for yet
    unused: () => all.filter((e) => !e.used),
  };
}

// asked for as soon as this file is there, before the page has a drawing surface
const params = new URLSearchParams(globalThis.location ? location.search : ''), off = params.get('book') === 'off';
const file = globalThis.document && !off && params.get('book') !== 'new' ? fetch(bookOf(LEVEL)).then((r) => (r.ok ? r.json() : null)).then((b) => { if (b && b.files) openEarly(b.files.map(([u, as]) => [new URL('../' + u, import.meta.url).href, as])); return b && readBook(b); }).catch(() => null) : null;
export let BOOK = null;
export function openBook(renderer) {
  if (off) return null; const gl = renderer.getContext(); BOOK = createShaderBook(gl);
  renderer.capabilities.getMaxAnisotropy();      // (asked for once, and early, for the same reason)
  renderer.debug.checkShaderErrors = params.get('shaders') === 'check';      // (asking whether a shader is in order makes the page wait for it; the tools ask, tools/measure/shaders.mjs)
  if (file) file.then((list) => list && BOOK.open(list)); return BOOK;
}
