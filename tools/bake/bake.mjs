// Works the world out ahead of time (engine/made.js, engine/squares.js): runs the game itself, here, without a graphics card, lets it build its world
// the long way, and keeps the answers. Run it again after any change to a world, or to the files that build it: test/engine.mjs says when it is due.
//   node tools/bake/bake.mjs                 every world that has a folder of its own for it, all three sets       (about a minute)
//   node tools/bake/bake.mjs bhaktapur full  one world, one set: full (Medium, High, Ultra), low or lite
// Writes baked/<world>/core.bin (what the whole world needs; the biggest of it lies in files of its own: APART in engine/made.js), baked/<world>/<set>/<i>_<j>.bin (the squares) and index.json (their list).
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { spawn } from 'node:child_process';
import { write } from '../../engine/pack.js'; import { fingerprint } from './sources.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), [, , world, set] = process.argv, zip = (b, level = 6) => zlib.deflateSync(b, { level });

if (!set) {      // every set at the same time, each in a process of its own
  const worlds = world ? [world] : ['bhaktapur'];
  const run = (...a) => new Promise((yes, no) => spawn(process.execPath, ['--max-old-space-size=6000', import.meta.filename, ...a], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(a.join(' ') + ' failed')) : yes())));
  for (const w of worlds) await Promise.all(['full', 'low', 'lite'].map((s) => run(w, s))); process.exit(0);
}
const level = { full: 'medium', low: 'low', lite: 'lite' }[set], t0 = Date.now();
const { setup } = await import('../measure/env.mjs'), { keepKnown } = await import('../../engine/known.js'), REC = (globalThis.PEREGRINE_BAKE = { core: {}, known: keepKnown() });
setup({ query: `?adapt=off&fps=0&sound=off&q=${level}&world=${world}`, w: 640, h: 360 }); const log = console.log; console.log = () => {};
await import('../../main.js'); const g = globalThis.__g; for (let i = 0; i < 3000 && !g.model; i++) await new Promise((r) => setTimeout(r, 20)); console.log = log;
const { APART } = await import('../../engine/made.js'), { SQUARES } = await import('../../engine/squares.js'), { orderOf } = await import('../../draworder.js'), S = SQUARES.size;

// ---------------------------------------------------------------- the squares: every piece of the still world, with its own corners and nobody else's
const KIND = [[/^terrain$/, 'terrain'], [/^terrain-far$/, 'terrain-far'], [/^road-layer5$/, 'road-layer5'], [/^wall-layer5$/, 'wall-layer5'], [/^rockwall$/, 'rockwall'], [/^houses-near$/, 'houses-near'], [/^houses-far$/, 'houses-far'],
  [/^fill-windows-(far|mirror)$/, null], [/^fill-windows-/, 'fill-windows-near'], [/^fill-/, 'fill'], [/^start-line$/, 'start-line'], [/^water-river$/, 'water-river']];
const kindOf = (n) => { for (const [re, k] of KIND) if (re.test(n)) return k; return null; };
const { nearMaker } = await import('./near.mjs'), { FILL_TEX } = await import('../../fillmesh.js'), { EDGE_TEX } = await import('../../edgekitmat.js'), json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f)));
const near = set === 'full' ? nearMaker({ ROOT, S, meta: json('terrain/terrain.json'), HOUSE: json('houses/tex/layers.json').layers, FILL: FILL_TEX, EDGE: EDGE_TEX, pieces: REC.core['edges.pieces'] }) : null;      // (only the full pictures have a sharp set)
const squares = new Map(); let seq = 0, pieces = 0;
g.scene.updateMatrixWorld(true);
for (const top of g.scene.children) top.traverse((m) => {
  if (!m.isMesh || m.isInstancedMesh) return; const kind = kindOf(m.name); if (!kind) return; const G = m.geometry, wide = kind === 'terrain-far' && m.userData.sets;      // (the wide land is opened as the game loads: landgrid.js. Only which pictures lie beside its roads is noted)
  if (wide && !near) return; if (wide) { near.add(kind, Object.fromEntries(Object.entries(G.attributes).map(([k, q]) => [k, { d: q.array, k: q.itemSize, n: q.normalized }])), G.index.array.subarray(0, m.userData.sets[0][1]), (x, y) => g.track.net.roadGap(x, y) < 24); return; }
  const I = G.index ? G.index.array : null, A = G.attributes, n = A.position.count;
  const e = m.matrixWorld.elements; if (![1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].every((v, k) => Math.abs(e[k] - v) < 1e-12)) throw new Error(`${m.name} does not stand at the world's middle: the squares keep no places of their own`);
  // its own corners, in the order they had
  let index = null, own = null; if (I) { const used = new Uint8Array(n); for (const k of I) used[k] = 1; own = []; const to = new Uint32Array(n); for (let k = 0; k < n; k++) if (used[k]) { to[k] = own.length; own.push(k); } index = new (own.length > 65535 ? Uint32Array : Uint16Array)(I.length); for (let k = 0; k < I.length; k++) index[k] = to[I[k]]; index.step = 3; }
  const a = {}; let bytes = index ? index.byteLength : 0;
  for (const [k, q] of Object.entries(A)) { const s = q.itemSize, d = own ? new q.array.constructor(own.length * s) : q.array.slice(); if (own) for (let i = 0; i < own.length; i++) for (let c = 0; c < s; c++) d[i * s + c] = q.array[own[i] * s + c]; d.step = s; a[k] = { d, k: s, n: q.normalized }; bytes += d.byteLength; }
  if (!G.boundingBox) G.computeBoundingBox(); if (!G.boundingSphere) G.computeBoundingSphere(); const B = G.boundingSphere, x = B.center.x, y = -B.center.z, b = G.boundingBox;
  let key = `${Math.floor(x / S)}_${Math.floor(y / S)}`; if (/^houses-far$/.test(m.name)) key = squares.lastHouse; if (/^houses-near$/.test(m.name)) squares.lastHouse = key;      // (a block's two versions come together)
  const data = {}; for (const k of ['solid', 'block', 'near']) if (m.userData[k] !== undefined) data[k] = m.userData[k];
  if (near) near.add(kind, a, index); if (!squares.has(key)) squares.set(key, []); pieces++;
  squares.get(key).push({ kind, name: m.name, seq: seq++, a, i: index, ball: [B.center.x, B.center.y, B.center.z, B.radius], box: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], cast: m.castShadow, receive: m.receiveShadow, order: m.renderOrder || orderOf(m.name) || orderOf(top.name), visible: m.visible, culled: m.frustumCulled, data, bytes });
});
const dir = path.join(ROOT, 'baked', world), to = path.join(dir, set); fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
const list = []; let raw = 0, small = 0;
for (const [key, meshes] of [...squares].sort()) { const [i, j] = key.split('_').map(Number), f = write({ meshes, near: near ? near.of(key) : null }, zip), r = meshes.reduce((n, m) => n + m.bytes, 0); fs.writeFileSync(path.join(to, key + '.bin'), f); list.push([i, j, f.length, r]); raw += r; small += f.length; }
fs.writeFileSync(path.join(to, 'index.json'), JSON.stringify({ made: fingerprint(ROOT, world), size: S, squares: list }) + '\n');

// ---------------------------------------------------------------- what the whole world needs: the same for every set, so one of them writes it
if (set === 'full') {
  // the trees, stones and pebbles of every cell that can ever be asked for: all cells within reach of the road
  const { cellTrees, cellRocks, cellPebbles, CELL, FAR_LIMIT } = await import('../../vegplace.js'), W = g.veg.world, seed = g.veg.seed, near = new Set(), R = Math.ceil((FAR_LIMIT + CELL) / CELL), P = [g.track, ...(g.track.net ? g.track.net.roads : [])].flatMap((R) => R.points);
  REC.known = W.known = keepKnown();
  for (let k = 0; k < P.length; k += 12) { const ci = Math.floor(P[k].x / CELL), cj = Math.floor(P[k].y / CELL); for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) if ((i - ci) ** 2 + (j - cj) ** 2 <= R * R) near.add(i + ',' + j); }
  let trees = 0; for (const k of near) { const [i, j] = k.split(',').map(Number); trees += cellTrees(W, i, j, seed).length; cellRocks(W, i, j, seed); if (P.some((p, q) => q % 6 === 0 && Math.hypot((i + 0.5) * CELL - p.x, (j + 0.5) * CELL - p.y) < 160)) cellPebbles(W, i, j, seed); }
  REC.core.known = REC.known.packed(); const core = {}; for (const k of Object.keys(REC.core)) if (REC.core[k] != null) core[k] = REC.core[k];
  const M = core['light.map']; if (M) { M.albedo.step = 4; } core['clouds.weather'].step = 4;
  for (const k in APART) if (core[k]) { fs.writeFileSync(path.join(dir, APART[k]), write(core[k], zip)); delete core[k]; }
  const f = write(core, zip); fs.writeFileSync(path.join(dir, 'core.bin'), f);
  log(`${world}: core.bin ${(f.length / 1e6).toFixed(2)} MB (${trees} trees in ${near.size} cells); ` + Object.entries(core).map(([k, v]) => `${k} ${(write(v, zip).length / 1e3).toFixed(0)}k`).join(', '));
}
log(`${world}, ${set}: ${list.length} squares, ${pieces} pieces, ${(raw / 1e6).toFixed(0)} MB of shapes in ${(small / 1e6).toFixed(1)} MB; ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(0);
