// The engine: its own files, the world made ahead of time, and the squares that come and go round the player (engine/, docs/ENGINE.md).
//   node test/engine.mjs        (part of node test/all.mjs)
import fs from 'node:fs'; import { register } from 'node:module'; import zlib from 'node:zlib';
import { write, read, unzip, squeeze, unsqueeze } from '../engine/pack.js'; import { keepKnown, readKnown } from '../engine/known.js'; import { fingerprint } from '../tools/bake/sources.mjs';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('../vendor/three/three.module.js', import.meta.url).href)}, shortCircuit: true }; return n(s, c); }`));
const { createSquares, SQUARES, attribute } = await import('../engine/squares.js');
let fails = 0; const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); }, zip = (b, level = 6) => zlib.deflateSync(b, { level });

const half = (h) => { const e = (h >> 10) & 31, f = h & 1023, s = h >> 15 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * (f / 1024)); };

// ---- the file: every bit comes back
let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const f32 = Float32Array.from({ length: 3001 }, (_, i) => Math.sin(i / 9) * 1000 + rnd()); f32[5] = NaN; f32[6] = -0; f32[7] = Infinity;
const kinds = [f32, Float64Array.from({ length: 77 }, () => rnd() - 0.5), Int8Array.from({ length: 99 }, () => rnd() * 255 - 128), Uint8Array.from({ length: 100 }, () => rnd() * 255), Int16Array.from({ length: 41 }, () => rnd() * 60000 - 30000), Uint16Array.from({ length: 300 }, (_, i) => i * 3), Int32Array.from({ length: 9 }, () => rnd() * 4e9 - 2e9), Uint32Array.from({ length: 9 }, () => rnd() * 4e9), new Float32Array(0)];
const bits = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
check('numbers survive in every kind of array, whatever they are compared with', kinds.every((a) => [1, 2, 3].every((st) => [0, 1].every((less) => { const n = Object.entries({ f32: Float32Array, f64: Float64Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array }).find(([, K]) => a instanceof K)[0]; return bits(unsqueeze(squeeze(a, st, less), n, a.length, st, less)).equals(bits(a)); }))));
const thing = { name: 'कोट', list: [1, -0, NaN, null, undefined, 'x'], long: Array.from({ length: 50 }, () => rnd()), map: new Map([['a', 1], [2, { b: f32 }]]), set: new Set([3, 'c']), same: [f32, f32], yes: true }, file = write(thing, zip), back = read(await unzip(file));
check('a whole file comes back as it was', back.name === thing.name && Object.is(back.list[1], -0) && Number.isNaN(back.list[2]) && back.list[4] === undefined && back.long.every((v, i) => v === thing.long[i]) && back.map.get(2).b.length === f32.length && bits(back.map.get(2).b).equals(bits(f32)) && back.set.has('c') && back.same[0] === back.same[1]);
let threw = 0; for (const bad of [{ f() {} }, { d: new Date() }]) try { write(bad, zip); } catch { threw++; } check('what is not a plain value is refused, not lost', threw === 2);

// ---- which places hold something
const K = keepKnown(), full = []; for (let c = 0; c < 6; c++) { const k = K.keep('trees', c - 3, -c), row = []; for (let i = 0; i < 37; i++) { if (k.no()) throw new Error('nothing is known yet'); if (c !== 2 && rnd() < 0.2) { k.yes(); row.push(i); } } full.push(row); }
const R = readKnown(K.packed()), again = full.map((_, c) => { const k = R.of('trees', c - 3, -c), row = []; for (let i = 0; i < 37; i++) if (!k.no()) row.push(i); return row; });
check('the places known ahead are the places found', JSON.stringify(again) === JSON.stringify(full)); check('a cell nobody looked at is worked out as ever', R.of('trees', 99, 99) === null && R.of('stones', 0, 0) === null);

// ---- the files belong to this world as it is now
for (const w of fs.existsSync('baked') ? fs.readdirSync('baked').filter((d) => d !== 'shapes') : []) {
  const now = fingerprint('.', w), sets = ['full', 'low', 'lite'], idx = sets.map((q) => JSON.parse(fs.readFileSync(`baked/${w}/${q}/index.json`)));
  check(`${w}: what is made ahead fits the game's files (else: node tools/bake/bake.mjs)`, idx.every((x) => x.made === now), idx.map((x) => x.made).join(', ') + ' against ' + now);
  check(`${w}: every square in the list is there, and no other`, idx.every((x, k) => { const have = fs.readdirSync(`baked/${w}/${sets[k]}`).filter((f) => f.endsWith('.bin')).sort().join(), want = x.squares.map(([i, j]) => `${i}_${j}.bin`).sort().join(); return have === want && x.squares.every(([i, j, n]) => fs.statSync(`baked/${w}/${sets[k]}/${i}_${j}.bin`).size === n); }));
}

// ---- the walls' paint is in half-size numbers on Low and Lite, and three.js has to know (Dec 24: read as whole numbers, wood was painted as brick and brick as grey plaster)
for (const w of fs.existsSync('baked') ? fs.readdirSync('baked').filter((d) => d !== 'shapes') : []) {
  let seen = 0, wrong = 0; const names = new Set(), layers = JSON.parse(fs.readFileSync('houses/tex/layers.json')).layers.length + 2;
  for (const q of ['low', 'lite']) for (const { squares } of [JSON.parse(fs.readFileSync(`baked/${w}/${q}/index.json`))]) for (const [i, j] of squares.filter((_, k) => k % 5 === 0)) for (const m of read(await unzip(new Uint8Array(fs.readFileSync(`baked/${w}/${q}/${i}_${j}.bin`)))).meshes)
    for (const [n, a] of Object.entries(m.a)) if (a.d instanceof Uint16Array && !a.n) { names.add(n); const b = attribute(a); if (n !== 'hsLook') continue; for (let k = 0; k < b.count; k += 97) { seen++; const v = b.isFloat16BufferAttribute ? half(a.d[4 * k]) : a.d[4 * k]; if (v % 1 || v < 0 || v % 16 >= layers) wrong++; } }
  check(`${w}: every wall on Low and Lite knows its own picture`, seen > 1000 && !wrong && [...names].every((n) => n === 'hsLook' || n === 'aTint'), `${seen} looked at, ${wrong} wrong, half-size: ${[...names].join(', ')}`);
}

// ---- the big models: the squeezed twins are the files as they are now, to the last bit
if (fs.existsSync('baked/shapes')) {
  const { whole } = await import('../engine/shapes.js'), H = JSON.parse(fs.readFileSync('baked/shapes/index.json')), bad = [];
  for (const rel of Object.keys(H)) if (!Buffer.from(whole(read(await unzip(new Uint8Array(fs.readFileSync(`baked/shapes/${rel}.bin`)))))).equals(fs.readFileSync(rel))) bad.push(rel);
  check('every squeezed model comes back as its file (else: node tools/bake/shapes.mjs)', !bad.length && Object.keys(H).length > 20, bad.join(' ') || `${Object.keys(H).length} files`);
}

// ---- the picture shelf: a fixed size, the few near ones sharp, the exact halves in the end
globalThis.location ??= { search: '', href: 'http://localhost/' };
{
  const { createLibrary, SHELF } = await import('../engine/library.js'), { createNear, pack: marks, NEAR } = await import('../engine/near.js');
  const sent = [], gl = new Proxy({}, { get: (_, k) => (k === 'compressedTexSubImage3D' ? (t, l, x, y, layer) => sent.push([l, layer]) : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) }), props = new WeakMap();
  const renderer = { getContext: () => gl, extensions: { has: () => true, get: () => ({}) }, capabilities: { getMaxAnisotropy: () => 16 }, initTexture() {}, properties: { get: (o) => props.get(o) || props.set(o, { __webglTexture: {} }).get(o) }, state: new Proxy({}, { get: () => () => {} }) };
  const mips = (n) => { const L = []; for (let q = n; q >= 1; q >>= 1) L.push(new Uint8Array(Math.ceil(q / 4) ** 2 * 16)); return L; }, jobs = [];
  const job = async (d) => { jobs.push(d); await new Promise((r) => setTimeout(r)); return d.what === 'whole' ? { mips: mips(2048), half: d.half ? mips(1024) : null } : { mips: mips(1024), half: d.half ? mips(1024) : null, exact: false, rough: !!d.tiny }; };
  const G = globalThis, was = [G.OffscreenCanvas, G.createImageBitmap]; G.OffscreenCanvas = class {}; G.createImageBitmap = () => {};
  const lib = createLibrary(renderer, { layers: 24, sharp: 5, job, key: async () => null }), at = lib.take(Array.from({ length: 20 }, (_, k) => [`./road/none${k}_albedo.webp`, `./road/none${k}_normal.webp`, 3])), rest = async () => { for (let i = 0; i < 400; i++) { lib.flush(Infinity); await new Promise((r) => setTimeout(r)); } };
  await lib.ready(); while (lib.flush(Infinity)); check('the shelf starts with a small copy of every picture', lib.st.first === 20 && at.every((v, k) => v.x === k && v.y === -1) && !jobs.some((d) => d.what === 'whole'));
  lib.want([3, 4, 5, 6, 7, 8, 9]); await rest(); const has = () => at.map((v, k) => [v.y, k]).filter(([y]) => y >= 0).map(([, k]) => k).join(); check('the nearest pictures get the sharp places, as many as there are', has() === '3,4,5,6,7', has());
  lib.want([5, 6, 12, 13]); await rest(); const got = has().split(',').map(Number); check('new ones take the places of those no longer near', [5, 6, 12, 13].every((k) => got.includes(k)) && got.length === 5 && new Set(got.map((k) => at[k].y)).size === 5, has());
  const n0 = jobs.length; await rest(); check('while the game loads nothing else is fetched', jobs.length === n0); lib.refining = true; await rest(); check('in the end every picture holds the exact half of its full one', lib.done && lib.pics.every((p) => p.exact));
  let refused = 0; try { lib.take(Array.from({ length: 9 }, (_, k) => [`./road/more${k}_albedo.webp`, `./road/more${k}_normal.webp`, 3])); } catch { refused++; } check('a map with too many pictures is told so, not painted wrong', refused === 1);
  // which ones are near: two squares, a picture lying only at x = 300
  const names = ['road/none3_albedo.webp', 'road/none9_albedo.webp'], n = 256 / NEAR.cell, sq = (i) => ({ near: marks(names, 256, Array.from({ length: n * n }, (_, o) => (i === 1 && Math.floor(o / n) === 5 && o % n === 22 ? [0, 1] : i === 0 ? [1] : null))) }), m = createNear({ lib, squares: { of: (i, j) => (j === 0 && (i === 0 || i === 1) ? sq(i) : null) }, size: 256 }), at3 = (x, vx) => { m.st.wanted = 0; return m.update(1, x, 11, vx, 0, 1080, 0.5); };
  check('a picture is wanted near where it lies, and sooner at speed', at3(301, 0).includes(3) && !at3(280, 0).includes(3) && at3(250, 50).includes(3) && at3(100, 0).join() === '9');
  [G.OffscreenCanvas, G.createImageBitmap] = was;
}

// ---- even frames: a limit that fits the screen's own beat
{
  const { makePacer } = await import('../quality.js').then((m) => ({ makePacer: m.makePacer || m.createPacer }));
  if (makePacer) for (const [hz, want] of [[60, 60], [75, 75], [120, 60], [144, 72], [165, 55], [240, 60]]) { const p = makePacer(60); let t = 0, last = 0; const gaps = []; for (let k = 0; k < hz * 8; k++) { t += 1000 / hz; if (p.due(t)) { if (k > hz * 4) gaps.push(t - last); if (p.seen) p.seen(t - last, 1); last = t; } } const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length, uneven = Math.max(...gaps) - Math.min(...gaps); check(`on a ${hz} Hz screen the frames come evenly`, Math.abs(1000 / mean - want) < 1.5 && uneven < 0.1, `${(1000 / mean).toFixed(1)} a second`); }
}

// ---- the squares: ten kilometres of them, driven past at 300 km/h
const piece = (i, j, k) => ({ kind: 'land', name: `land-${i}_${j}-${k}`, seq: (i + 500) * 1000 + j * 10 + k, a: { position: { d: new Float32Array(9), k: 3, n: false } }, i: Uint16Array.from([0, 1, 2]), ball: [i * 256 + 128, 0, -(j * 256 + 128), 180], box: [i * 256, 0, -(j + 1) * 256, (i + 1) * 256, 1, -j * 256], cast: false, receive: true, order: 0, visible: true, culled: true, data: {}, bytes: 4e5 });
const index = { size: 256, dir: '', squares: [] }; for (let i = -4; i < 200; i++) for (let j = -2; j < 3; j++) index.squares.push([i, j, 1e5, 1.2e6]);
let opened = 0, clock = 0; const open = async (f) => { opened++; const [i, j] = f.replace('.bin', '').split('_').map(Number); await new Promise((r) => setTimeout(r, 1)); if (opened === 40 || opened === 300) throw new Error('(the line drops for a moment)'); return { value: { meshes: [0, 1, 2].map((k) => piece(i, j, k)) }, bytes: 1e5 }; };
const warn = console.warn; console.warn = () => {}; const Q = createSquares({ index, open, reach: 1000, now: () => clock }), land = Q.use('land', { material: {} }); await Q.first(0, 0, 1000); Q.put(Infinity);
const near = (x) => index.squares.filter(([i, j]) => Math.hypot(Math.max(i * 256 - x, 0, x - (i + 1) * 256), Math.max(j * 256, 0, -(j + 1) * 256)) <= 1000).length, start = land.children.length;
check('before the start every square within reach stands', start === near(0) * 3, `${start / 3} squares`);
let most = 0, late = 0, big = 0, order = true; for (let k = 0, x = 0; x < 40000; k++, x += 83.3 / 60 * 6) { clock += 100; const n = Q.step(x, 0); big = Math.max(big, n); most = Math.max(most, land.children.length); if (k % 4 === 0) await new Promise((r) => setTimeout(r, 1)); const L = land.children; for (let i = 1; i < L.length; i += 7) if (L[i].userData.seq < L[i - 1].userData.seq) order = false; for (const q of Q.list) if (q.d < 700 && q.state !== 'shown') late++; }
console.warn = warn; check('40 km further on it still holds no more than at the start', most <= start * 1.75 + 30 && Q.st.drops > 400, `at most ${most} pieces, ${Q.st.drops} squares let go`);
check('a frame never sends more than its share', big <= 4, `${big} pieces of 0.4 MB`); check('nothing is missing within 700 m, also when a file fails once', late <= 12, `${late} square-frames late, ${Q.st.failed} failed`); check('the pieces always stand in the same order', order);
check('the squares reach further than one can see a wall', SQUARES.reach >= 2000);

if (fails) { console.log(`\n${fails} FAILED`); process.exit(1); }
console.log('\nengine: all fine');
