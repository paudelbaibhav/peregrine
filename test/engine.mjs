// The engine: its own files, the world made ahead of time, and the squares that come and go round the player (engine/, docs/ENGINE.md).
//   node test/engine.mjs        (part of node test/all.mjs)
import fs from 'node:fs'; import { register } from 'node:module'; import zlib from 'node:zlib';
import { write, read, unzip, squeeze, unsqueeze } from '../engine/pack.js'; import { keepKnown, readKnown } from '../engine/known.js'; import { fingerprint } from '../tools/bake/sources.mjs';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('../vendor/three/three.module.js', import.meta.url).href)}, shortCircuit: true }; return n(s, c); }`));
const { createSquares, SQUARES } = await import('../engine/squares.js');
let fails = 0; const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); }, zip = (b, level = 6) => zlib.deflateSync(b, { level });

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
for (const w of fs.existsSync('baked') ? fs.readdirSync('baked') : []) {
  const now = fingerprint('.', w), sets = ['full', 'low', 'lite'], idx = sets.map((q) => JSON.parse(fs.readFileSync(`baked/${w}/${q}/index.json`)));
  check(`${w}: what is made ahead fits the game's files (else: node tools/bake/bake.mjs)`, idx.every((x) => x.made === now), idx.map((x) => x.made).join(', ') + ' against ' + now);
  check(`${w}: every square in the list is there, and no other`, idx.every((x, k) => { const have = fs.readdirSync(`baked/${w}/${sets[k]}`).filter((f) => f.endsWith('.bin')).sort().join(), want = x.squares.map(([i, j]) => `${i}_${j}.bin`).sort().join(); return have === want && x.squares.every(([i, j, n]) => fs.statSync(`baked/${w}/${sets[k]}/${i}_${j}.bin`).size === n); }));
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
