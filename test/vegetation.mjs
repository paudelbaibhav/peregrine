// Layer 4 checks (trees): placement rules, same trees every time, nothing on or by the road, density not a jungle.
// Reads the terrain bake and the tree list; skips if either is missing.
import { unpackLand } from '../landgrid.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { makeTrack } from '../track.js';
import { readPNG } from '../pngread.js';
import { CELL, CLEAR, BUSH_CLEAR, roadIndex, splatSampler, cellTrees, treesAround, vistas, inVista,
  ROCK_CLEAR, PEBBLE_CLEAR, cellRocks, cellPebbles, rocksAround, pastWall, clearFor } from '../vegplace.js';

const root = new URL('../', import.meta.url).pathname;
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); ok ? pass++ : fail++; };
if (!fs.existsSync(root + 'terrain/terrain.json') || !fs.existsSync(root + 'vegetation/trees.json')) { console.log('no terrain or tree list: skipped'); process.exit(0); }

const meta = JSON.parse(fs.readFileSync(root + 'terrain/terrain.json'));
const man = JSON.parse(fs.readFileSync(root + 'vegetation/trees.json'));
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
const track = makeTrack();
const variants = {};
for (const v of man.variants) (variants[v.kind] ||= []).push(v);
const world = { heightAt, road: roadIndex(track), ground: splatSampler(meta, pa, pb), vistas: vistas(track), variants };

// every tree file the list names exists
check('every tree in the list has its files', man.variants.every((v) => fs.existsSync(root + 'vegetation/' + v.glb)) && Object.keys(man.pictures).every((n) => ['col', 'nrm', ...(man.pictures[n].cut ? ['cut'] : [])].every((w) => fs.existsSync(`${root}vegetation/${n}_${w}.webp`))), `${man.variants.length} kinds`);

// grass (grass.js): its card picture and its four tufts are there, each with a size and a colour pull
const gj = fs.existsSync(root + 'vegetation/grass.json') ? JSON.parse(fs.readFileSync(root + 'vegetation/grass.json')) : null;
check('grass cards and tufts are there', !!gj && fs.existsSync(root + 'vegetation/grass_cards.png') && gj.tiles.length === 4 && gj.tiles.every((t) => t.tile_m > 0 && t.tint && t.tint.length === 3));

// all trees within 700 m of the track, gathered at points every 200 m round the lap
const seen = new Map();
for (let s = 0; s < track.length; s += 200) {
  const p = track.points[Math.floor(s / track.length * track.points.length)];
  for (const t of treesAround(world, p.x, p.y, 700, man.seed)) seen.set(t.x.toFixed(2) + ',' + t.y.toFixed(2), t);
}
const all = [...seen.values()];
check('trees were placed', all.length > 500, `${all.length} trees within 700 m of the road`);

// none on the road or inside the clear band (exact distance to the centreline points)
let worst = Infinity, bad = 0;
for (const t of all) {
  let bd = Infinity, w = 0;
  for (const p of track.points) { const d = (p.x - t.x) ** 2 + (p.y - t.y) ** 2; if (d < bd) { bd = d; w = p.width; } }
  const edge = Math.sqrt(bd) - w / 2, need = clearFor(world.road(t.x, t.y), t.kind);   // (the jungle and the forest edge stand closer, Dec 21)
  if (edge < need - 0.5) { bad++; if (process.env.WHERE) console.log(t.kind, t.row ? "row" : t.under ? "under" : "", (edge - need).toFixed(1), world.road(t.x, t.y).p?.s?.toFixed(0)); }
  worst = Math.min(worst, edge - need);
}
check('nothing on the road or in the clear band', bad === 0, `${bad} too close; closest ${worst.toFixed(1)} m past its band`);
const onVerge = all.filter((t) => pastWall(world.road(t.x, t.y)) < 0).length;
check('no trees or bushes between the road and its wall', onVerge === 0, `${onVerge} on the verge`);

// standing on the ground, not in the river
const inWater = all.filter((t) => { const g = world.ground(t.x, t.y); return !g || g.wet > 0.7 || g.gravel > 0.6; }).length;
check('no trees in the river or on gravel', inWater === 0, `${inWater} found`);
const floating = all.filter((t) => Math.abs(t.z - heightAt(t.x, t.y)) > 0.01).length;
check('every trunk sits on the land', floating === 0);

// the view of the Himalayas from the top of the loop stays open
const V = vistas(track)[0];
const blocking = all.filter((t) => inVista([V], t.x, t.y)).length;
const nearTop = all.filter((t) => Math.hypot(t.x - V.x, t.y - V.y) < V.dist).length;
check('the Himalaya view from the top stays open', blocking === 0 && nearTop > 0, `${blocking} trees in the view, ${nearTop} round the top outside it`);

// the same trees every time (a cell is worked out from its own number only)
const a = JSON.stringify(cellTrees(world, 20, 10, man.seed)), b = JSON.stringify(cellTrees(world, 20, 10, man.seed));
check('same trees every lap', a === b);

// not a jungle: trees per hectare by part of the lap, counted in the band 15-150 m from the road
const perHa = {};
const box = [Math.min(...track.points.map((p) => p.x)) - 160, Math.max(...track.points.map((p) => p.x)) + 160, Math.min(...track.points.map((p) => p.y)) - 160, Math.max(...track.points.map((p) => p.y)) + 160];      // (the same box as the area below)
for (const sec of ['mountain', 'river', 'city']) {
  const ts = all.filter((t) => { if (!(t.x > box[0] && t.x < box[1] && t.y > box[2] && t.y < box[3])) return false; const r = world.road(t.x, t.y); return !t.under && r.section === sec && r.edge > 15 && r.edge < 150; });   // (trees: the jungle's undergrowth, Dec 21, is counted below)
  perHa[sec] = ts.length;
}
// band area by sampling
const area = { mountain: 0, river: 0, city: 0 };
const B = { minX: Math.min(...track.points.map((p) => p.x)) - 160, maxX: Math.max(...track.points.map((p) => p.x)) + 160,
  minY: Math.min(...track.points.map((p) => p.y)) - 160, maxY: Math.max(...track.points.map((p) => p.y)) + 160 };
for (let x = B.minX; x < B.maxX; x += 10) for (let y = B.minY; y < B.maxY; y += 10) {
  const r = world.road(x, y); if (r.section && r.edge > 15 && r.edge < 150) area[r.section] += 0.01;
}
const dens = Object.fromEntries(Object.keys(area).map((k) => [k, perHa[k] / Math.max(area[k], 1e-6)]));
check('mountain has woods but no jungle', dens.mountain > 20 && dens.mountain < 160, `${dens.mountain.toFixed(0)} trees/ha (dense forest is 400+)`);
check('city is mostly open', dens.city < 30, `${dens.city.toFixed(0)} trees/ha`);
check('river side: the jungle past the gate (Dec 21), thinner by the water', dens.river > 60 && dens.river < 600, `${dens.river.toFixed(0)} trees/ha`);

// ---- stones and pebbles (layer 4c)
if (fs.existsSync(root + 'vegetation/rocks.json')) {
  world.rocks = JSON.parse(fs.readFileSync(root + 'vegetation/rocks.json')).variants;
  const rs = new Map();
  for (let s = 0; s < track.length; s += 200) {
    const p = track.points[Math.floor(s / track.length * track.points.length)];
    for (const t of rocksAround(world, p.x, p.y, 300, man.seed)) rs.set(t.x.toFixed(2) + ',' + t.y.toFixed(2), t);
  }
  const rocks = [...rs.values()];
  check('stones were placed', rocks.length > 300, `${rocks.length} stones within 300 m of the road`);
  const edgeOf = (t) => { let bd = Infinity, w = 0; for (const p of track.points) { const d = (p.x - t.x) ** 2 + (p.y - t.y) ** 2; if (d < bd) { bd = d; w = p.width; } } return Math.sqrt(bd) - w / 2; };
  const close = rocks.filter((t) => edgeOf(t) < ROCK_CLEAR - 0.5).length;
  check('no stones on the road or within 4 m of it', close === 0, `${close} too close`);
  const inWall = rocks.filter((t) => pastWall(world.road(t.x, t.y)) < 1).length;
  check('no stones between the road and its wall', inWall === 0, `${inWall} on the verge`);
  const town = rocks.filter((t) => { const g = world.ground(t.x, t.y); return !g || g.city > 0.3; }).length;
  check('no stones on town ground', town === 0, `${town} found`);
  // its foot at the lowest ground under it, so no edge hangs in the air on a slope (and never more than a third buried)
  check('every stone sits on the land', rocks.every((t) => t.z <= heightAt(t.x, t.y) + 0.01 && heightAt(t.x, t.y) - t.z <= 0.5 * t.scale + 0.01));
  check('same stones every lap', JSON.stringify(cellRocks(world, 20, 10, man.seed)) === JSON.stringify(cellRocks(world, 20, 10, man.seed)));
  // not a rubble field: stones per hectare in the band 6-150 m from the road, and mostly smallish
  const band = rocks.filter((t) => { const r = world.road(t.x, t.y); return r.edge > 6 && r.edge < 150; });
  let ha = 0;
  for (let x = B.minX; x < B.maxX; x += 10) for (let y = B.minY; y < B.maxY; y += 10) { const r = world.road(x, y); if (r.section && r.edge > 6 && r.edge < 150) ha += 0.01; }
  const big = rocks.filter((t) => t.scale > 0.9).length / rocks.length;
  check('stones are scattered, not a rubble field', band.length / ha > 2 && band.length / ha < 60, `${(band.length / ha).toFixed(1)} stones/ha, ${(100 * big).toFixed(0)} % over about 2 m`);
  // pebbles: off the road and its edge, near the camera only (the game asks for 60 m round the camera)
  const pb = [];
  for (let s = 0; s < track.length; s += 400) { const p = track.points[Math.floor(s / track.length * track.points.length)];
    for (let i = Math.floor((p.x - 60) / CELL); i <= Math.floor((p.x + 60) / CELL); i++) for (let j = Math.floor((p.y - 60) / CELL); j <= Math.floor((p.y + 60) / CELL); j++) pb.push(...cellPebbles(world, i, j, man.seed)); }
  const pclose = pb.filter((t) => { const r = world.road(t.x, t.y); return r.edge < PEBBLE_CLEAR || pastWall(r) < 0; }).length;
  check('pebbles lie off the road', pb.length > 100 && pclose === 0, `${pb.length} pebbles near 12 spots, ${pclose} on the road or its verge`);
}

// leaves stay on the tree with distance (leafcut.js): every tree picture has its measured factors, and every leaf, card,
// grass and plant material goes through the same cut
{
  const bad = man.variants.filter((v) => !(v.leafK > 0 && v.leafK < 1 && v.cardK > 0 && v.cardK < 0.5)).map((v) => v.id);
  const src = (f) => fs.readFileSync(root + f, 'utf8');
  const wired = (src('vegetation.js').match(/keepLeaves\(sh, /g) || []).length === 2 && src('grass.js').includes('keepLeaves(sh)') && src('plantkit.js').includes('leafMaterial(m)');
  check('leaves are solid to what stands behind them (they write depth)', !/transparent: true|depthWrite: false/.test(src('vegetation.js')) && src('plantkit.js').includes('m.depthWrite = true'));
  // Dec 22, the trees close up: each tree has its three levels and the few leafy ends that throw its shadow, every leaf knows how much
  // sky it sees, the levels stay inside what the jungle can pay for, and the crown is as tall as the tree it replaced
  const crowns = JSON.parse(src('tools/vegetation/trees2/crowns.json')), odd = [];
  for (const v of man.variants) {
    const b = fs.readFileSync(root + 'vegetation/' + v.glb), g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))), M = Object.fromEntries(g.meshes.map((m) => [m.name.replace(v.id + '_', ''), m.primitives[0]]));
    const tris = (n) => (M[n] ? g.accessors[M[n].indices].count / 3 : 0), at = (l) => tris('leaves_' + l) + tris('trunk_' + l), most = v.kind === 'bush' ? [1700, 560, 320] : [10900, 3300, 2000];
    const old = Math.max(...crowns[v.id].map((p) => p[1])), tall = g.accessors[M.leaves_0.attributes.POSITION].max[1];
    if (![0, 1, 2].every((l) => at(l) > 0 && at(l) <= most[l]) || !(tris('shade') > 0 && tris('shade') <= 600) || !Object.values(M).every((m) => m.attributes._AO != null) || Math.abs(tall - old) > Math.max(0.2, 0.06 * old)) odd.push(`${v.id} ${[0, 1, 2].map(at)} shade ${tris('shade')} tall ${tall.toFixed(1)} was ${old}`);
  }
  check('each tree: three levels and a shadow of its own inside the budget, as tall as before', odd.length === 0, odd.join('; ') || man.variants.map((v) => v.id).join(', '));
  check('trees, cards, grass and plants keep their leaves with distance', bad.length === 0 && wired, bad.length ? 'no factors: ' + bad.join(', ') : `${man.variants.length} tree pictures with their own factors`);
}

console.log(`\nvegetation: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
