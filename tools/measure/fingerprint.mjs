// The game's whole drawing, as fingerprints: every call the game makes to the graphics card at fixed places and while driving, with
// every number, picture and shader in it. Two versions with the same fingerprints draw the same picture, bit for bit.
//   node tools/measure/fingerprint.mjs [quality] [options as in the address] > a.txt      then diff two of them
import crypto from 'node:crypto'; import { setup } from './env.mjs';
const Q = process.argv[2] || 'high', extra = process.argv[3] || '';
let vt = 1000; const real = performance.now.bind(performance);
setup({ query: `?adapt=off&q=${Q}${extra ? '&' + extra : ''}`, w: 1424, h: 695 });
process.on('unhandledRejection', (e) => { console.error('REJ', e); process.exit(1); });
let seed = 1; Math.random = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const md = (...x) => { const h = crypto.createHash('md5'); for (const v of x) h.update(v); return h.digest('hex').slice(0, 12); };
const bytes = (a) => new Uint8Array(a.buffer ? a.buffer : a, a.byteOffset || 0, a.byteLength);
let H = null, count = 0, unit = 0; const bound = {}, tags = new WeakMap(), shaders = new Set();
const tagOf = (o) => {
  if (o == null) return '0'; if (typeof o === 'number') return Object.is(o, -0) ? '0' : String(o); if (typeof o === 'boolean' || typeof o === 'string') return String(o);
  if (ArrayBuffer.isView(o) || o instanceof ArrayBuffer) return 'd' + md(bytes(o));
  if (Array.isArray(o)) return '[' + o.map(tagOf).join(',') + ']';
  const t = tags.get(o); if (t) return t.h; if (o.src_) return 'i' + md(o.src_); if (o.name && o.type) return 'u' + o.name; if (o.data) return 'd' + md(bytes(o.data)); if (o.width) return `c${o.width}x${o.height}`; if (o.uniform || o.loc) return 'l' + (o.uniform?.name || o.loc); return 'o';
};
const grow = (o, s) => { if (!o) return; const t = tags.get(o) || { h: 'n' }; t.h = 't' + md(t.h + s); tags.set(o, t); };
const C = globalThis.HTMLCanvasElement.prototype, of = C.getContext;
C.getContext = function (k) {
  const g = of.call(this, k); if (k !== 'webgl2' || !g) return g; if (this._f) return this._f;
  const wrap = new Map();
  return (this._f = new Proxy(g, { get(o, n) {
    const v = o[n]; if (typeof v !== 'function' || typeof n !== 'string') return v; let w = wrap.get(n); if (w) return w;
    w = (...a) => {
      if (n === 'activeTexture') unit = a[0]; else if (n === 'bindTexture') bound['t' + unit + a[0]] = a[1]; else if (n === 'bindBuffer') bound['b' + a[0]] = a[1];
      else if (n === 'shaderSource') { tags.set(a[0], { h: 's' + md(a[1]) }); shaders.add(md(a[1])); } else if (n === 'attachShader') grow(a[0], tagOf(a[1]));
      else if (/^(tex(Sub)?Image|texStorage|compressedTex|texParameter|generateMipmap)/.test(n)) { const t = a[0] >= 0x8515 && a[0] <= 0x851A ? 0x8513 : a[0]; grow(bound['t' + unit + t], n + a.map(tagOf).join()); }
      else if (/^buffer(Sub)?Data$/.test(n)) grow(bound['b' + a[0]], n + a.map(tagOf).join());
      if (H && !/^(get|is|check|create|delete|finish|flush)/.test(n)) { count++; H.update(n + '(' + a.map(tagOf).join() + ')'); }
      return v.apply(o, a);
    };
    wrap.set(n, w); return w;
  } }));
};
const log = console.log; console.log = () => {}; const t0 = real(); performance.now = () => vt;
await import(process.env.GAME + '/main.js'); const g = globalThis.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50)); console.log = log;
const START = g.START_FINISH_AT ?? 150;
const put = (s) => { const s0 = Math.floor(s); Object.assign(g.trackState, g.placeOnGrid(g.track, g.car, START - s0)); g.car.vx = 0; g.capture(g.car, g.pose); g.capture(g.car, g.poseA); g.capture(g.car, g.poseB); g.camYaw = g.car.yaw; g.camPos.set(g.car.x - 6.8 * Math.cos(g.car.yaw), g.car.z - g.BASE + 2.3, -g.car.y + 6.8 * Math.sin(g.car.yaw)); };
const tick = () => { vt += 1000 / 60; __tick(vt); };
seed = 7; for (let k = 0; k < 5; k++) tick();
const L = g.track.length, list = L > 4000 ? { city: 330, market: 705, jungle: 1010, ford: 1285, climb: 1590, switchback: 1900, summit: 2620, drop: 3090, cityIn: 3750, alley: 4060 } : { a: 5, b: L * 0.3, c: L * 0.7 };
for (const [name, s] of Object.entries(list)) { put(s); g.post.cut(); for (let k = 0; k < 6; k++) tick(); H = crypto.createHash('md5'); count = 0; tick(); tick(); tick(); log(name.padEnd(12), H.digest('hex').slice(0, 16), count, 'calls'); H = null; }
if (!g.menu.driving) g.menu.drive(); put(120); g.held.add('KeyW'); H = crypto.createHash('md5'); count = 0; const car = () => md(JSON.stringify([g.car.x, g.car.y, g.car.z, g.car.yaw, g.car.vx, g.car.rpm, g.car.gear]));
for (let k = 0; k < 150; k++) { if (k === 60) g.held.add('KeyA'); if (k === 75) g.held.delete('KeyA'); if (k === 120) g.held.add('KeyS'); tick(); } g.held.clear();
log('driving'.padEnd(12), H.digest('hex').slice(0, 16), count, 'calls, car', car(), Math.round(g.car.vx * 3.6), 'km/h'); H = null;
log('shaders'.padEnd(12), md([...shaders].sort().join()), shaders.size, '| meshes', md(g.scene.children.map((o) => o.name).join())); console.error(((real() - t0) / 1000).toFixed(0) + ' s'); process.exit(0);
