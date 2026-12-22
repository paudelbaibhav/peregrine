// The first land of a new world, without Blender: its heights and ground maps worked out from the world's own lap (the same land rule
// the first world began with), in the same files the Blender add-on bakes, so everything after it works on either.
//   node tools/worlds/first_land.mjs <world>        then      WORLD=<world> node tools/edges/make_land.mjs
// Run it again after a change to the lap. A bake from Blender (blender/peregrine_terrain) can take its place at any time.
import fs from 'node:fs';
const id = process.argv[2]; if (!id) { console.log('which world? node tools/worlds/first_land.mjs <name of its folder in worlds/>'); process.exit(1); }
const root = new URL('../../', import.meta.url), own = new URL(`worlds/${id}/plan.js`, root);
if (!fs.existsSync(own)) fs.writeFileSync(own, '// Made by tools/edges/make_edge_plan.mjs from the baked land: do not edit by hand. See edges.js.\nexport const EDGE_PLAN = null;\n');
process.env.WORLD = id;
const { WORLD } = await import('../../world.js'), { makeTrack } = await import('../../track.js'), { makeTerrain, BASE } = await import('../../trackmesh.js'), { writePNG } = await import('../pngwrite.mjs');
if (/^\.\/terrain\/?$/.test(WORLD.files.land)) { console.log(`"${id}" uses the first world's land folder: give it one of its own in files.land`); process.exit(1); }

const dir = new URL(WORLD.files.land, root).pathname; fs.mkdirSync(dir, { recursive: true });
const track = makeTrack({ noEdgePlan: true }), T = makeTerrain(track, { land: false }), B = T.bounds, I = T.inner, t0 = Date.now();
const grid = (b, step) => { const nx = Math.ceil((b.maxX - b.minX) / step) + 1, ny = Math.ceil((b.maxY - b.minY) / step) + 1, h = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = T.heightAt(b.minX + i * step, b.minY + j * step) - BASE; return { minX: b.minX, minY: b.minY, step, nx, ny, h }; };
const near = grid(I, 4), far = grid(B, 16); fs.writeFileSync(dir + 'height_near.f32', Buffer.from(near.h.buffer)); fs.writeFileSync(dir + 'height_far.f32', Buffer.from(far.h.buffer));

// the ground maps: grass, with bare earth in patches and on the slopes, rock where it is steep, gravel beside a gravel road, paving in a city
const step = 2, nx = Math.ceil((B.maxX - B.minX) / step), ny = Math.ceil((B.maxY - B.minY) / step), A = new Uint8Array(nx * ny * 4), C = new Uint8Array(nx * ny * 4);
const at = (g, x, y) => { const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.minX) / g.step)), fy = Math.max(0, Math.min(g.ny - 1.001, (y - g.minY) / g.step)), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * g.nx + i; return (g.h[k] * (1 - u) + g.h[k + 1] * u) * (1 - v) + (g.h[k + g.nx] * (1 - u) + g.h[k + g.nx + 1] * u) * v; };
const inNear = (x, y) => x > I.minX + 5 && x < I.maxX - 5 && y > I.minY + 5 && y < I.maxY - 5, H = (x, y) => at(inNear(x, y) ? near : far, x, y);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { let h = (i * 374761393 + j * 668265263 + 71) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const beside = new Map(), key = (x, y) => Math.floor(x / 20) * 100003 + Math.floor(y / 20); for (const p of track.points) { const k = key(p.x, p.y); (beside.get(k) || beside.set(k, []).get(k)).push(p); }
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const x = B.minX + i * step, y = B.minY + j * step, o = (j * nx + i) * 4, slope = Math.hypot(H(x + 2, y) - H(x - 2, y), H(x, y + 2) - H(x, y - 2)) / 4, n = 0.6 * noise(x / 41, y / 41) + 0.4 * noise(x / 13 + 9, y / 13);
  let gravel = 0, city = 0, bd = 30; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of beside.get(key(x + 20 * a, y + 20 * b)) || []) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; gravel = p.surface === 'gravel' ? 1 - sm(p.wall, p.wall + 5, d + 3 * n) : 0; city = p.section === 'city' ? 1 - sm(p.wall + 8, p.wall + 22, d) : 0; } }
  let rock = sm(0.7, 1.1, slope + 0.3 * n), soil = Math.max(sm(0.58, 0.75, n), 0.8 * sm(0.35, 0.6, slope)) * (1 - rock); const w = [1 - soil, soil, rock, 0]; w[0] *= 1 - rock;
  for (let c = 0; c < 4; c++) w[c] = w[c] * (1 - gravel) + (c === 3 ? gravel : 0); const s = w[0] + w[1] + w[2] + w[3] || 1; for (let c = 0; c < 4; c++) A[o + c] = Math.round(255 * w[c] / s);
  C[o] = Math.round(255 * city); C[o + 1] = 0; C[o + 2] = 128; C[o + 3] = 255;
}
writePNG(dir + 'splat_a.png', { w: nx, h: ny, px: A }); writePNG(dir + 'splat_b.png', { w: nx, h: ny, px: C });

// the ground pictures are shared: the first world's, by their way from this folder
const first = JSON.parse(fs.readFileSync(new URL('terrain/terrain.json', root))), depth = WORLD.files.land.replace(/^\.\//, '').replace(/\/$/, '').split('/').length, up = '../'.repeat(depth) + 'terrain/';
const grounds = Object.fromEntries(Object.entries(first.grounds).map(([k, g]) => [k, { ...g, albedo: up + g.albedo, normal: up + g.normal }]));
const info = ({ minX, minY, step, nx, ny }) => ({ minX, minY, step, nx, ny });
fs.writeFileSync(dir + 'terrain.json', JSON.stringify({ note: 'Made by tools/worlds/first_land.mjs. Heights in metres above BASE; x east, y north; rows from the south.', BASE, bounds: B, near: { file: 'height_near.f32', ...info(near) }, far: { file: 'height_far.f32', ...info(far) },
  splat: { files: ['splat_a.png', 'splat_b.png'], minX: B.minX, minY: B.minY, step, nx, ny, channels: first.splat.channels }, grounds, zones: [] }, null, 1));
for (const f of ['height_near_base.f32', 'splat_a_base.png', 'splat_b_base.png', 'hills.png']) fs.rmSync(dir + f, { force: true });      // (what an earlier land left)
console.log(`${WORLD.name}: a lap of ${track.length.toFixed(0)} m, land ${((B.maxX - B.minX) / 1000).toFixed(1)} x ${((B.maxY - B.minY) / 1000).toFixed(1)} km in ${WORLD.files.land}, ${((Date.now() - t0) / 1000).toFixed(0)} s. Next: WORLD=${id} node tools/edges/make_land.mjs`);
