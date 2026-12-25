// The trees' and stones' world for tests in Node: the terrain bake, the ground maps and the tree and stone lists,
// put together as vegetation.js does in the browser. Returns null if the bake or the lists are missing.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readPNG } from '../pngread.js';
import { unpackLand } from '../landgrid.js';
import { roadIndex, splatSampler, vistas } from '../vegplace.js';

export async function loadWorld(track) {
  const root = new URL('../', import.meta.url).pathname;
  for (const f of ['terrain/terrain.json', 'vegetation/trees.json', 'vegetation/rocks.json']) if (!fs.existsSync(root + f)) return null;
  const meta = JSON.parse(fs.readFileSync(root + 'terrain/terrain.json'));
  const man = JSON.parse(fs.readFileSync(root + 'vegetation/trees.json'));
  const rocks = JSON.parse(fs.readFileSync(root + 'vegetation/rocks.json')).variants;
  const [pa, pb] = await Promise.all(meta.splat.files.map(async (f) => (await readPNG(fs.readFileSync(root + 'terrain/' + f), async (b) => zlib.inflateSync(b))).px));
  const f32 = (f) => new Float32Array(fs.readFileSync(root + 'terrain/' + f).buffer.slice(0));
  const near = f32(meta.near.file), far = meta.far.low === undefined ? f32(meta.far.file) : unpackLand(new Uint8Array(zlib.inflateSync(fs.readFileSync(root + 'terrain/' + meta.far.file))), meta.far.low).H;
  const bil = (G, H, x, y) => {
    const fx = Math.max(0, Math.min(G.nx - 1.001, (x - G.minX) / G.step)), fy = Math.max(0, Math.min(G.ny - 1.001, (y - G.minY) / G.step));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * G.nx + i;
    return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + G.nx] * (1 - u) * v + H[k + G.nx + 1] * u * v;
  };
  const N = meta.near;
  const heightAt = (x, y) => meta.BASE + ((x >= N.minX && x <= N.minX + (N.nx - 1) * N.step && y >= N.minY && y <= N.minY + (N.ny - 1) * N.step) ? bil(N, near, x, y) : bil(meta.far, far, x, y));
  const variants = {};
  for (const v of man.variants) (variants[v.kind] ||= []).push(v);
  return { world: { heightAt, road: roadIndex(track), track, ground: splatSampler(meta, pa, pb), vistas: vistas(track), variants, rocks }, man };
}
