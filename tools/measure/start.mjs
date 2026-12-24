// The game started as another laptop would start it: no ?q=, the chip's name, memory and threads of that laptop, and at a network address (http://192.168...), where the browser
// hides half of what it knows. Then the starts after a bad one: a computer that went down, and one that crawls. Each is the whole of main.js in a process of its own.
//   node tools/measure/start.mjs [name of one]
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const angle = (m, n) => `ANGLE (${m}, ${n} (0x00001234) Direct3D11 vs_5_0 ps_5_0, D3D11)`, UHD = angle('Intel', 'Intel(R) UHD Graphics 620'), lan = { secure: false };
// (a chip that isn't told goes by the timed test, which means nothing on this pretend card: Lite or Low, never more)
const PCS = {
  'cheap laptop over the network': { chip: UHD, heap: 2.2e9, threads: 8, ...lan, want: 'lite' },
  'cheap laptop, a browser that tells nothing': { chip: '', ...lan, want: 'lite|low' },
  'chip without squeezed pictures or float pictures': { chip: UHD, memory: 8, threads: 8, without: ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_rgtc', 'EXT_color_buffer_float', 'EXT_disjoint_timer_query_webgl2', 'KHR_parallel_shader_compile'], want: 'lite' },
  'newer laptop, 16 GB': { chip: angle('Intel', 'Intel(R) Iris(R) Xe Graphics'), memory: 16, threads: 12, want: 'low' },
  'gaming laptop': { chip: angle('NVIDIA', 'NVIDIA GeForce RTX 3060 Laptop GPU'), memory: 16, threads: 16, want: 'high' },
  'gaming laptop over the network': { chip: angle('NVIDIA', 'NVIDIA GeForce RTX 3060 Laptop GPU'), heap: 4294705152, threads: 16, ...lan, want: 'high' },
  'went down on High': { chip: angle('NVIDIA', 'NVIDIA GeForce RTX 3060 Laptop GPU'), memory: 16, threads: 16, store: { 'peregrine.run': '{"level":"high","stage":"driving","closed":false,"tab":"old","beat":1000}' }, want: 'low', says: /starts on Low now/ },
  'crawls on Low': { chip: angle('Intel', 'Intel(R) Iris(R) Xe Graphics'), memory: 16, threads: 12, ms: 140, want: 'low', then: 'lite', says: /too much for this computer/ },
  'slow on a level picked by hand': { chip: UHD, memory: 8, threads: 8, ms: 60, store: { 'peregrine.picture': '{"pick":"low"}' }, want: 'low', stays: true, says: /too much for this computer/ },
};
if (process.argv[2] === '--one') await one(process.argv[3], JSON.parse(process.argv[4]));
else {
  const list = Object.entries(PCS).filter(([k]) => !process.argv[2] || k.includes(process.argv[2])); let bad = 0, next = 0; const work = async () => { while (next < list.length) { const [k, o] = list[next++]; bad += await new Promise((done) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one', k, JSON.stringify({ ...o, says: o.says && o.says.source })], { stdio: ['ignore', 'pipe', 'pipe'] }); let t = '', e = ''; p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (e += d)); p.on('close', (c) => { process.stdout.write(t || `FAIL  ${k}: ${e.slice(-600)}\n`); done(c ? 1 : 0); }); }); } };
  await Promise.all([work(), work(), work()]); process.exit(bad ? 1 : 0);
}
async function one(name, o) {
  const G = globalThis, { setup, net } = await import('./env.mjs'); setup({ query: '', w: 1366, h: 768 }); const errors = [], shown = [], every = [], kept = { ...(o.store || {}) }; let reloads = 0, bad = 0, vt = 5e5;
  process.on('unhandledRejection', (e) => errors.push(e)); process.on('uncaughtException', (e) => errors.push(e)); const log = console.log; console.log = () => {}; const warn = console.warn, warned = []; console.warn = (...a) => warned.push(a.map(String).join(' '));
  G.__chip = o.chip; G.__without = o.without; G.isSecureContext = o.secure !== false; const nav = { getGamepads: () => [], userAgent: 'node' }; if (o.threads) nav.hardwareConcurrency = o.threads; if (o.memory && o.secure !== false) nav.deviceMemory = o.memory; Object.defineProperty(G, 'navigator', { configurable: true, value: nav });
  for (const k of ['caches', 'indexedDB', 'AudioWorkletNode']) { try { delete G[k]; } catch { /* not there */ } } if (o.heap) Object.defineProperty(performance, 'memory', { configurable: true, value: { jsHeapSizeLimit: o.heap, usedJSHeapSize: 1e8, totalJSHeapSize: 1e8 } });
  Object.defineProperty(G, 'localStorage', { configurable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } } }); G.location.reload = () => { reloads++; };
  // words on the screen: whatever is written into a page element
  const make = document.createElement; document.createElement = (t) => { const el = make.call(document, t); let text = ''; Object.defineProperty(el, 'textContent', { get: () => text, set: (v) => { text = String(v); shown.push(text); } }); return el; };
  const real = G.setInterval; G.setInterval = (f, ms, ...a) => { every.push({ f, ms, t: vt }); return -every.length; }; const clear = G.clearInterval; G.clearInterval = (i) => { if (i < 0) every[-i - 1].f = null; else clear(i); };
  await import('../../main.js'); const g = G.__g, { START } = await import(process.env.GAME + '/level.js'); for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
  performance.now = () => vt; const run = (s, ms) => { for (let t = 0; t < s * 1000 && !reloads; t += ms) { vt += ms; G.__tick(vt); for (const e of every) if (e.f && vt - e.t >= e.ms) { e.t = vt; e.f(); } } };
  for (let i = 0; i < 900 && !g.ready; i++) { run(0.01, 17); await new Promise((r) => setTimeout(r, 5)); }      // (the loading picture has gone)
  run(1, 17); const before = net.length; for (const code of ['KeyM', 'Escape', 'KeyM', 'KeyM']) { G.__keys({ code, key: code[0] === 'K' ? 'm' : code, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }); run(0.5, 17); } run(1, 17); if (o.ms) run(60, o.ms);
  const says = shown.join(' | '), gl = g.renderer.getContext().S, mb = [...new Map(net).values()].reduce((a, b) => a + b, 0) / 1e6, tell = [`${START.level} (${START.why.join(', ')})`, `${mb.toFixed(0)} MB fetched, ${[...gl.tex].reduce((a, t) => a + t.bytes, 0) / 1048576 | 0} MB of pictures`];
  const ok = (what, x) => { if (!x) { bad++; tell.push('NOT ' + what); } }; ok('level ' + o.want, o.want.split('|').includes(START.level)); ok('car loaded', !!g.model); ok('driving', g.menu.driving); ok('fetching nothing once it drives but the picture of the map that was opened', net.slice(before).every(([f]) => /^worlds\/\w+\/map\.(json|webp)$/.test(f)) && net.length <= before + 2); ok('free of faults: ' + errors.map((e) => e.stack || e).join().slice(0, 300), !errors.length); if (o.says) ok(`saying ${o.says}: ${says.slice(0, 300)}`, new RegExp(o.says).test(says));
  if (o.then) { ok('loading again by itself', reloads === 1); const { createGuard } = await import(process.env.GAME + '/guard.js'); const n = createGuard({ store: G.localStorage, now: () => vt }).decide(START.judged); ok('then on ' + o.then + ' but ' + n.level, n.level === o.then); tell.push('then ' + n.level); } else if (o.stays || !o.ms) ok('left alone', reloads === 0);
  log(`${bad ? 'FAIL' : 'PASS'}  ${name}: ${tell.join('; ')}`); process.exit(bad ? 1 : 0);
}
