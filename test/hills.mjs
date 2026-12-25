// The carved hills and the gravel at the ford (Dec 22 2026): what is drawn is what the car stands on, nothing is carved where
// a car can come, nothing hangs in the air, and the wheels touch the river's gravel.   node test/hills.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { makeTrack, groundAt, wallOf, fordRoad, FORD, LAND } from '../track.js';
import { loadGroundNode } from '../ground.js';
import { hillMesh, coverAt, hillGround } from '../hills.js';
import { BASE, riverPath } from '../trackmesh.js';
import { wayOf } from '../water.js';
import { makeFillPlan } from '../fill.js';
import { buildRoadSurface, roadPlan } from '../road.js';
import { cellTrees, roadIndex, splatSampler, vistas, CELL } from '../vegplace.js';
import { readPNG } from '../pngread.js';

const dir = new URL('../terrain/', import.meta.url).pathname;
let fail = 0; const check = (n, name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${name}${info ? ': ' + info : ''}`); if (!ok) fail++; };
const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json')), N = meta.near, near = new Float32Array(fs.readFileSync(dir + N.file).buffer.slice(0));
const track = makeTrack(), G = await loadGroundNode(), H = G.hills; track.ground = G;
const P = track.points, n = P.length, way = wayOf(track), R = P[track.river.i];

// 420: the land the car can reach is the land as it was
{ let most = 0, spots = 0, river = 0;
  for (const q of P) for (const sg of [1, -1]) { const w = Math.max(wallOf(q, sg), q.width / 2) + 1; for (let d = 0; d <= w; d += 1) { const x = q.x - Math.sin(q.heading) * sg * d, y = q.y + Math.cos(q.heading) * sg * d; most = Math.max(most, Math.abs(G.height(x, y) - G.plain(x, y))); spots++; } }
  for (let u = -60; u < way.W.outlet.u1; u += 2) { const c = way.channel(u).half; for (let d = -c; d <= c; d += 2) { const [x, y] = [way.frame.at(u, d)].flat(); if (Number.isFinite(x)) river = Math.max(river, Math.abs(G.height(x, y) - G.plain(x, y))); } }
  check(420, 'nothing is carved on the road, its verges, the open ground or in the river', most < 0.006 && river < 0.006 && spots > 50000, `${spots} spots, most ${(most * 100).toFixed(1)} cm; in the river ${(river * 100).toFixed(1)} cm`); }

// 421: the farms, houses and set pieces stand where they stood
{ const plan = makeFillPlan(track, G.height, riverPath(track)); let most = 0, k = 0; for (const p of plan.pieces || plan.items || Object.values(plan).flat()) if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { most = Math.max(most, Math.abs(G.height(p.x, p.y) - G.plain(p.x, p.y))); k++; }
  check(421, 'no farm, house or set piece had the ground carved from under it', most < 0.006 && k > 10, `${k} pieces, most ${(most * 100).toFixed(1)} cm`); }

// 422-423: the drawn land has no crack, and is the surface that everything stands on
{ const M = hillMesh(N, near, H), pos = M.pos, idx = M.idx, edges = new Map(); let off = 0, open = 0, many = 0, far5 = 0; const W = H.nx;
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * 8388608 + q : q * 8388608 + p, v = edges.get(k) || 0; if (v === 1) edges.delete(k); else edges.set(k, v + 1); }
    if (t % 21 === 0) { const x = (pos[3 * a] + pos[3 * b] + pos[3 * c]) / 3, y = -(pos[3 * a + 2] + pos[3 * b + 2] + pos[3 * c + 2]) / 3, z = (pos[3 * a + 1] + pos[3 * b + 1] + pos[3 * c + 1]) / 3; const e = Math.abs(z - (G.height(x, y) - BASE)); if (process.env.WHERE && e > 0.3) console.log('off', e.toFixed(2), track.net && track.net.roadGap(x, y, true).toFixed(0)); off = Math.max(off, e); many++; if (e > 0.05) far5++; } }
  const x1 = N.minX + (N.nx - 1) * N.step, y1 = N.minY + (N.ny - 1) * N.step, rim = (i) => { const x = pos[3 * i], y = -pos[3 * i + 2]; return x === N.minX || y === N.minY || x === x1 || y === y1; };
  for (const k of edges.keys()) { const p = Math.floor(k / 8388608), q = k % 8388608; if (!(rim(p) && rim(q))) open++; }
  check(422, 'the drawn hills have no crack between fine and coarse', open === 0, `${idx.length / 3} triangles, ${open} open edges inside`);
  check(423, 'what stands on the land stands on the drawn land', off < 0.5 && far5 < many * 0.01 && many > 20000, `${(100 - 100 * far5 / many).toFixed(1)} % of ${many} triangles within 5 cm, farthest ${(off * 100).toFixed(0)} cm (where fine and coarse meet, up the hills)`); }

// 424: plants on the hills: on the ground, on earth not on rock, no wall of scrub at the road
{ const px = async (f) => (await readPNG(new Uint8Array(fs.readFileSync(dir + f)), async (b) => new Uint8Array(zlib.inflateSync(b)))).px, [a, b] = await Promise.all(meta.splat.files.map(px));
  const tr = JSON.parse(fs.readFileSync(new URL('../vegetation/trees.json', import.meta.url))), variants = {}; tr.variants.forEach((v, i) => (variants[v.kind] ||= []).push(i));
  const world = { heightAt: G.height, road: roadIndex(track), track, ground: splatSampler(meta, a, b, G), vistas: vistas(track), variants, inHouse: () => false }; let shrubs = 0, bad = 0, rock = 0, close = 99;
  for (const s of [1300, 1600, 1900, 2300, 2700, 3200]) { const q = P.find((p) => p.s >= s), ci = Math.floor(q.x / CELL), cj = Math.floor(q.y / CELL);
    for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) for (const t of cellTrees(world, i, j, tr.seed || 1)) if (t.hill) { shrubs++; const g = G.sample(t.x, t.y), c = coverAt(H, t.x, t.y);
      if (Number.isFinite(t.z) && Math.abs((t.z) - g.h) > 0.6) bad++; if (c && hillGround(c, 1 / Math.hypot(1, g.gx, g.gy)).crag > 0.8) rock++;
      let m = 1e9; for (const p of P) m = Math.min(m, Math.hypot(p.x - t.x, p.y - t.y) - p.width / 2); close = Math.min(close, m); } }
  check(424, 'the hills\' scrub grows on earth, on the ground, clear of the road', shrubs > 300 && bad === 0 && rock < shrubs * 0.03 && close > 2.5, `${shrubs} shrubs, ${bad} off the ground, ${rock} on bare rock, nearest ${close.toFixed(1)} m off the road`); }

// 425-427: the ford (his "the car floats about 25 cm above the gravel by the river when you leave the road")
const at = (i, d) => { const q = P[(i + n) % n], x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d; return [x, y, groundAt(track, { i: (i + n) % n, a: (i + n) % n, f: 0, s: q.s, d, tx: Math.cos(q.heading), ty: Math.sin(q.heading), x, y }), q]; };
{ let gap = 0, wade = 0, bare = 0, step = 0, where = '', stepAt = '';
  for (let r = -FORD.half - FORD.fray; r <= FORD.half + FORD.fray; r++) for (let d = -12.5; d <= 12.5; d += 0.25) { const [x, y, g, q] = at(track.river.i + r, d), land = G.height(x, y);
    if (fordRoad(track, q.s, Math.abs(d), q.width / 2) > 0.02) continue; bare++;
    if (land > track.river.level - FORD.wade) { if (Math.abs(g.height - land) > gap) { gap = Math.abs(g.height - land); where = `${r} m, ${d} m`; } } else wade = Math.max(wade, track.river.level - g.height); }
  for (let r = -120; r <= 120; r++) for (let d = -12; d < 12; d += 0.25) { const v = Math.abs(at(track.river.i + r, d)[2].height - at(track.river.i + r, d + 0.25)[2].height); if (v > step) { step = v; stepAt = `${r} m, ${d} m`; } }
  check(425, 'beside the road at the river the wheels stand on the gravel you see', gap < 0.005 && bare > 2000, `${bare} spots, widest gap ${(gap * 100).toFixed(1)} cm ${where} (it was 25 cm)`);
  check(426, 'in the deep water beside the ford the car wades, no deeper than its sills', wade > 0.05 && wade <= FORD.wade + 1e-6, `${(wade * 100).toFixed(0)} cm at most`);
  check(427, 'no kerb between road, gravel and river, only the slope of the bank', step < 0.13, `biggest step in 25 cm sideways: ${(step * 100).toFixed(1)} cm (${stepAt})`); }
// 428: along the banks the drawn shoulder is what the wheels stand on
{ const S = buildRoadSurface(track, roadPlan(track)), cols = S.cols; let gap = 0, k = 0;
  for (let i = 0; i < n; i++) { if (!P[i].ford || fordRoad(track, P[i].s, 12, P[i].width / 2) < 1) continue; for (const c of [0, 1, 6, cols - 2, cols - 1]) { const o = 3 * (i * cols + c), [,, g] = at(i, S.uv[2 * (i * cols + c)]); gap = Math.max(gap, Math.abs(g.height - BASE - S.pos[o + 1])); k++; } }
  check(428, 'on the ford\'s approaches the shoulder runs out onto the land, drawn and driven the same', gap < 0.03 && k > 300, `${k} spots, widest ${(gap * 100).toFixed(1)} cm`); }
console.log(fail ? `\nhills: ${fail} failed` : '\nhills: all passed'); process.exit(fail ? 1 : 0);
