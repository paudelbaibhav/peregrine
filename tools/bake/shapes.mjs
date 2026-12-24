// The big models and shapes of the world in a third to half of their bytes, to the last bit the same (engine/pack.js, engine/shapes.js): baked/shapes/.
//   node tools/bake/shapes.mjs            after a model, far/hima.bin or water/river.bin has changed (test/engine.mjs says when; a few seconds)
//   node tools/bake/shapes.mjs cars       all the cars' models as well: about 80 MB more, worth it only on a server that players download from
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { write, read } from '../../engine/pack.js'; import { whole } from '../../engine/shapes.js';
const ROOT = path.resolve(import.meta.dirname, '../..'), TO = path.join(ROOT, 'baked/shapes'), zip = (b, level = 6) => zlib.deflateSync(b, { level }), all = process.argv.includes('cars');
const inDir = (d) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.glb')).map((f) => (d ? d + '/' : '') + f) : []);
const files = ['far/hima.bin', 'water/river.bin', 'sabre_wrs_v2.glb', 'cars/sabre_inner.glb', ...inDir('driver'), ...inDir('vegetation'), ...inDir('fill/plants'), ...inDir('edges/rocks'), ...inDir('houses'), ...inDir('small/1024/vegetation'), ...inDir('small/512/vegetation'), ...inDir('small/1024/fill/plants'), ...inDir('small/512/fill/plants'), ...(all ? [...inDir(''), ...inDir('cars')] : [])];
const K = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
// a file as runs of numbers of their own kind: [where it starts, the array]
function cut(rel, b) {
  const runs = []; let at = 0; const take = (from, bytes, C, step) => { if (from < at || from + bytes > b.length) return; if (from > at) runs.push([at, new Uint8Array(b.slice(at, from))]); const n = Math.floor(bytes / C.BYTES_PER_ELEMENT) * C.BYTES_PER_ELEMENT, a = new C(b.buffer.slice(b.byteOffset + from, b.byteOffset + from + n)); a.step = step; runs.push([from, a]); at = from + n; };
  if (rel === 'far/hima.bin') { const i = JSON.parse(fs.readFileSync(path.join(ROOT, 'far/hima.json'))), n = i.points; take(0, 12 * n, Float32Array, 3); take(12 * n, 4 * n, Uint16Array, 2); take(16 * n, 12 * i.triangles, Uint32Array, 3); }
  else if (rel.endsWith('.glb')) { const h = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + h)), o = 28 + h; (j.bufferViews || []).map((v, k) => [v, (j.accessors || []).find((a) => a.bufferView === k)]).filter(([, a]) => a).sort((x, y) => (x[0].byteOffset || 0) - (y[0].byteOffset || 0)).forEach(([v, a]) => { const C = K[a.componentType]; take(o + (v.byteOffset || 0), v.byteLength, C, v.byteStride ? v.byteStride / C.BYTES_PER_ELEMENT : a.type === 'SCALAR' ? 3 : N[a.type]); }); }
  else { const n = b.length & ~3; let best = null; for (const [C, step] of [[Float32Array, 1], [Uint16Array, 1], [Uint16Array, 2], [Uint8Array, 4], [Uint8Array, 1]]) { runs.length = at = 0; take(0, n, C, step); const z = write({ runs }, zip).length; if (!best || z < best.z) best = { z, C, step }; } runs.length = at = 0; take(0, n, best.C, best.step); }
  if (at < b.length) runs.push([at, new Uint8Array(b.slice(at))]); return { n: b.length, runs };
}
fs.rmSync(TO, { recursive: true, force: true }); const have = {}; let a = 0, z = 0;
for (const rel of new Set(files)) { const p = path.join(ROOT, rel); if (!fs.existsSync(p)) continue; const b = fs.readFileSync(p), v = cut(rel, b), f = write(v, zip); if (f.length > b.length * 0.85) continue;
  if (!Buffer.from(whole(read(zlib.inflateSync(f)))).equals(b)) throw new Error(rel + ' does not come back the same');
  const to = path.join(TO, rel + '.bin'); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, f); have[rel] = crypto.createHash('md5').update(b).digest('hex').slice(0, 12); a += b.length; z += f.length; }
fs.writeFileSync(path.join(TO, 'index.json'), JSON.stringify(have, null, 0).replace(/,/g, ',\n') + '\n'); console.log(`${Object.keys(have).length} files, ${(a / 1e6).toFixed(1)} MB in ${(z / 1e6).toFixed(1)} MB`);
