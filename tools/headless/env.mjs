// The real game without a browser: a small stand-in for the page (document, images, fetch) so main.js runs in Node and
// draws with WebGL 2 on the CPU (headless-gl). Same three.js, same shaders. For pictures and measurements, not for speed.
//   once, in a folder outside the repo:  npm i gl@9.0.0-rc.10 @napi-rs/canvas      (python3 with Pillow decodes the pictures)
//   GLENV=<that folder> xvfb-run -a node --expose-gc tools/headless/serve.mjs      (see serve.mjs, bench_trees.mjs)
import { register, createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';
register('./hooks.mjs', import.meta.url);
export const ROOT = process.env.GAME || path.resolve(import.meta.dirname, '../..');
const req = createRequire((process.env.GLENV || ROOT) + '/x.js'), createGL = req('gl'), napi = req('@napi-rs/canvas');
globalThis.Path2D ??= napi.Path2D;   // (the car's map screen)
const CACHE = '/tmp/imgcache'; fs.mkdirSync(CACHE, { recursive: true });
let nd = 0;
export function decode(buf) {
  if (globalThis.gc && ++nd % 12 === 0) gc();
  const h = crypto.createHash('md5').update(buf).digest('hex'), f = `${CACHE}/${h}.rgba`;
  if (!fs.existsSync(f)) {
    const w = f + '.' + process.pid;      // (its own files: two of these tools may unpack the same picture at once)
    fs.writeFileSync(w + '.src', buf);
    const r = spawnSync('python3', ['-I', '-c', `
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
im=Image.open(sys.argv[1]).convert('RGBA')
open(sys.argv[2],'wb').write(im.width.to_bytes(4,'little')+im.height.to_bytes(4,'little')+im.tobytes())`, w + '.src', w + '.tmp'], { encoding: 'utf8' });
    if (r.status) throw new Error('decode: ' + r.stderr);
    fs.renameSync(w + '.tmp', f); fs.unlinkSync(w + '.src');
  }
  const b = fs.readFileSync(f), w = b.readUInt32LE(0), ht = b.readUInt32LE(4);
  return { width: w, height: ht, data: new Uint8Array(b.buffer, b.byteOffset + 8, w * ht * 4) };
}
const blobs = new Map();
function readURL(u) {
  u = String(u);
  if (u.startsWith('blob:')) return blobs.get(u);
  if (u.startsWith('data:')) return Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
  let p = u.startsWith('file:') ? new URL(u).pathname : u.replace(/^http:\/\/localhost\//, ''); p = p.split('?')[0];
  return fs.readFileSync(path.resolve(ROOT, p));
}
class Ev { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ||= []).push(f); } removeEventListener(t, f) { this.l[t] = (this.l[t] || []).filter((x) => x !== f); } dispatch(t, e = {}) { for (const f of this.l[t] || []) f.call(this, { type: t, target: this, preventDefault() {}, ...e }); } }
class El extends Ev { constructor(tag) { super(); this.tagName = tag; this.style = {}; this.innerHTML = ''; this.textContent = ''; this.children = []; this.classList = { add() {}, remove() {}, toggle() {} }; } appendChild(c) { this.children.push(c); return c; } append() {} remove() {} setAttribute() {} getBoundingClientRect() { return { left: 0, top: 0, width: innerWidth, height: innerHeight }; } }
const asCanvas = (im) => { if (im._c) return im._c; const c = napi.createCanvas(im.width, im.height), x = c.getContext('2d'), d = x.createImageData(im.width, im.height); d.data.set(im.data); x.putImageData(d, 0, 0); return (im._c = c); };
class Canvas extends El {
  constructor() { super('canvas'); this._w = 300; this._h = 150; }
  get width() { return this._w; } set width(v) { this._w = v | 0; this._size(); }
  get height() { return this._h; } set height(v) { this._h = v | 0; this._size(); }
  _size() { if (this._n) { this._n.width = this._w; this._n.height = this._h; } if (this._gl) this._gl.getExtension('STACKGL_resize_drawingbuffer').resize(this._w, this._h); }
  getContext(t, a) {
    if (t === '2d') { if (!this._n) { this._n = napi.createCanvas(this._w, this._h); const x = this._x = this._n.getContext('2d'), di = x.drawImage.bind(x);
      x.drawImage = (im, ...r) => di(im instanceof Canvas ? im._n : im.data ? asCanvas(im) : im, ...r); } return this._x; }
    if (t === 'webgl2') return (this._gl ||= makeGL(this, a));
    return null;
  }
}
class Img extends Ev {
  constructor() { super(); this.width = this.height = 0; this.complete = false; }
  set src(u) { this._src = u; this._p = Promise.resolve().then(() => { const d = decode(readURL(u)); this.width = this.naturalWidth = d.width; this.height = this.naturalHeight = d.height; this.data = d.data; this.complete = true; this.onload && this.onload({}); this.dispatch('load'); });
    this._p.catch((e) => { console.error('image', u, e.message); this.onerror && this.onerror(e); this.dispatch('error'); }); }
  get src() { return this._src; } decode() { return this._p; }
}
const px = (s) => (s instanceof Canvas ? { width: s.width, height: s.height, data: s._x.getImageData(0, 0, s.width, s.height).data } : s);
function makeGL(canvas, attrs) {
  const gl = createGL(innerWidth, innerHeight, { createWebGL2Context: true, preserveDrawingBuffer: true, antialias: false, alpha: false, depth: true });
  if (!gl) throw new Error('no gl');
  gl.canvas = canvas; let flip = false;
  const ps = gl.pixelStorei.bind(gl); gl.pixelStorei = (k, v) => { if (k === 0x9240) flip = !!v; if (k === 0x9243) return; ps(k, v); };
  const up = (s) => { const p = px(s), d = p.data instanceof Uint8Array && !(p.data instanceof Uint8ClampedArray) ? p.data : new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength);
    if (!flip) return { ...p, data: d }; const o = new Uint8Array(d.length), row = p.width * 4; for (let y = 0; y < p.height; y++) o.set(d.subarray(y * row, y * row + row), (p.height - 1 - y) * row); return { width: p.width, height: p.height, data: o }; };
  const raw = (f) => { const wf = flip; ps(0x9240, false); ps(0x0CF5, 4); f(); ps(0x9240, wf); };
  const t2 = gl.texImage2D.bind(gl), s2 = gl.texSubImage2D.bind(gl);
  gl.texImage2D = (...a) => { if (a.length !== 6) return t2(...a); const p = up(a[5]); raw(() => t2(a[0], a[1], a[2], p.width, p.height, 0, 0x1908, a[4], p.data)); };
  gl.texSubImage2D = (...a) => { const src = a.length === 7 ? a[6] : a[8]; if (src && src.data && !ArrayBuffer.isView(src) || src instanceof Canvas) { const p = up(src); return raw(() => s2(a[0], a[1], a[2], a[3], p.width, p.height, 0x1908, 0x1401, p.data)); } return s2(...a); };
  // (this WebGL wants data where the browser's takes none: an empty 3D texture)
  const t3 = gl.texImage3D.bind(gl); gl.texImage3D = (...a) => { if (a.length === 10 && a[9] == null) { const n = a[3] * a[4] * a[5] * 4; a[9] = a[8] === 0x140B || a[8] === 0x1403 ? new Uint16Array(n) : a[8] === 0x1406 ? new Float32Array(n) : new Uint8Array(n); } return t3(...a); };
  // (nor does it know the browser's way of sending only a part of an array)
  const bs = gl.bufferSubData.bind(gl); gl.bufferSubData = (t, at, d, from, n) => bs(t, at, from === undefined ? d : d.subarray(from, n ? from + n : d.length));
  gl.getContextAttributes = () => ({ alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  gl.isContextLost = () => false;
  // a graphics card on Windows allows a material 16 pictures (this one 32): say 16, and refuse a material that asks for more
  const gp = gl.getParameter.bind(gl), link = gl.linkProgram.bind(gl), PICTURES = new Set([35678, 35680, 35679, 35682, 36289, 36292, 36293, 36298, 36299, 36300, 36303, 36306, 36307, 36308, 36311]);
  gl.getParameter = (k) => (k === 0x8872 || k === 0x8B4C ? 16 : gp(k)); gl.tooMany = [];
  gl.linkProgram = (p) => { link(p); let c = 0; const n = [], N = gl.getProgramParameter(p, 0x8B86) || 0; for (let i = 0; i < N; i++) { const u = gl.getActiveUniform(p, i); if (PICTURES.has(u.type)) { c += u.size; n.push(u.name); } }
    gl.most = Math.max(gl.most || 0, c); if (c > 16) { gl.tooMany.push([c, ...n]); console.error(`A MATERIAL WITH ${c} PICTURES: Windows would not draw it (${n.join(', ')})`); } };
  return gl;
}
const G = globalThis;
export function setup({ query = '', w = 960, h = 540 } = {}) {
  const win = new Ev(), byId = {};
  G.innerWidth = w; G.innerHeight = h; G.devicePixelRatio = 1; G.window = G; G.self = G;
  G.addEventListener = win.addEventListener.bind(win); G.removeEventListener = win.removeEventListener.bind(win); G.__win = win;
  G.location = { search: query, href: 'http://localhost/index.html' + query, reload() {} };
  const kept = {}; G.localStorage = { getItem: (k) => kept[k] ?? null, setItem(k, v) { kept[k] = String(v); } };
  const doc = new Ev(); Object.assign(doc, { body: new El('body'), documentElement: new El('html'), hidden: false,
    getElementById: (i) => (byId[i] ||= new El('div')), createElement: (t) => (t === 'canvas' ? new Canvas() : t === 'img' ? new Img() : new El(t)), createElementNS: (n, t) => doc.createElement(t) });
  G.document = doc; G.Image = Img; G.HTMLImageElement = Img; G.HTMLCanvasElement = Canvas;
  G.createImageBitmap = async (b, o) => { const d = decode(Buffer.from(await b.arrayBuffer())); if (o && o.imageOrientation === 'flipY') { const r = d.width * 4, n = new Uint8Array(d.data.length); for (let y = 0; y < d.height; y++) n.set(d.data.subarray(y * r, y * r + r), (d.height - 1 - y) * r); d.data = n; } return { ...d, close() {} }; };
  G.ImageBitmap = class {};
  const cu = URL.createObjectURL; URL.createObjectURL = (b) => cu.call(URL, b);
  const of = G.fetch; const NReq = G.Request;
  G.Request = class { constructor(u, o) { this.url = String(u); Object.assign(this, o || {}); } };
  G.fetch = async (u) => { u = typeof u === 'string' ? u : u.url || String(u); if (u.startsWith('blob:') || u.startsWith('data:')) return of(u);
    try { return new Response(readURL(u), { status: 200 }); } catch (e) { return new Response('', { status: 404 }); } };
  G.ProgressEvent = class { constructor(t, o) { Object.assign(this, { type: t }, o); } };
  const q = []; G.requestAnimationFrame = (f) => { q.push(f); return q.length; }; G.cancelAnimationFrame = () => {};
  G.__tick = (t = performance.now()) => { const l = q.splice(0); for (const f of l) f(t); return l.length; };
  return G;
}
export function savePNG(gl, file, x = 0, y = 0, w = innerWidth, h = innerHeight) {
  const b = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
  writePNG(file, b, w, h, true); return b;
}
export function writePNG(file, b, w, h, bottomUp = false) {
  const c = napi.createCanvas(w, h), g = c.getContext('2d'), d = g.createImageData(w, h);
  for (let j = 0; j < h; j++) d.data.set(b.subarray(j * w * 4, (j + 1) * w * 4), (bottomUp ? h - 1 - j : j) * w * 4);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
  g.putImageData(d, 0, 0); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, c.toBuffer('image/png'));
}
