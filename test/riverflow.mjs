// The river's current between the falls and the pond (riverflow.js, riverfoam.js; made by tools/water/river_grid.mjs and
// bake_river.py). His calls (Dec 21): one river from the falls to the pond, fast; (Dec 22) "the river flow is still not that
// beautiful". Run from the game folder: node test/riverflow.mjs
import fs from 'node:fs';
import { makeTrack } from '../track.js';
import { wayOf, buildRiver } from '../water.js';
import { waterRocks } from '../waterway.js';
import { placeKit } from '../edgekit.js';
import { loadGroundNode } from '../ground.js';
import { RIVER_GRID, riverGrid, riverMark, riverAt, readRiver, riverShare, fromHalf } from '../riverflow.js';
import { breakerSpots, createWaterFx, stepWaterFx } from '../waterfx.js';
import { buildFalls } from '../water.js';
let fails = 0;
const result = (name, ok, want, ours) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      wanted:   ${want}\n      ours:     ${ours}`); };
const track = makeTrack(), way = wayOf(track), G = riverGrid(way), ground = await loadGroundNode(), height = (x, y) => ground.height(x, y);
const b = fs.readFileSync(new URL('../water/river.bin', import.meta.url)), data = readRiver(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const rocks = JSON.parse(fs.readFileSync(new URL('../edges/rocks/rocks.json', import.meta.url))).rocks; track.ground = ground;
const stones = [...placeKit(track, rocks, height, way.waterOver), ...waterRocks(track, rocks, height, way)], mark = riverMark(way, height, stones);
result('The baked current belongs to the river that is drawn (its land, its levels, its stones)', !!data && data.mark === mark, 'the same mark; if not: node tools/water/river_grid.mjs DIR, then python3 tools/water/bake_river.py DIR', data ? `${data.mark} and ${mark}` : 'no file');
if (!data) process.exit(1);
{ // every number finite, and nothing wild
  let bad = 0, top = 0, wave = 0; const Q = data.half; for (let k = 0; k < Q[0].length; k++) { for (const q of Q) if (!Number.isFinite(fromHalf(q[k]))) bad++; top = Math.max(top, Math.hypot(fromHalf(Q[0][k]), fromHalf(Q[1][k]))); wave = Math.max(wave, Math.abs(fromHalf(Q[8][k])), Math.abs(fromHalf(Q[9][k]))); }
  result('Fast, but water: no broken number, no speed over 6.5 m/s, no wave over 40 cm', bad === 0 && top > 2.5 && top < 6.5 && wave > 0.08 && wave < 0.4, 'a quick mountain river (2 to 5 m/s), standing waves you can see', `${bad} broken, fastest ${top.toFixed(1)} m/s, highest wave ${(wave * 100).toFixed(0)} cm`);
}
{ // one way: follow drops of water let go across the pool, and see where they end up
  const F = way.frame; let through = 0, n = 0, lost = 0, times = [];
  for (let d = -6; d <= 6; d += 1) { let { x, y } = (() => { const a = F.at(-32); return { x: a.x + a.lx * d, y: a.y + a.ly * d }; })(), t = 0, u = -32; n++;
    for (; t < 240 && u < 62; t += 0.1) { const [X, Y] = G.toGrid(x, y); x += riverAt(data, 0, X, Y) * 0.1; y += riverAt(data, 1, X, Y) * 0.1; const at = F.locate(x, y); if (!at) { lost++; break; } u = at.u; }
    if (u >= 62) { through++; times.push(t); } }
  times.sort((a, c) => a - c);
  result('The water runs from the falls, across the road, to the pond', through >= n * 0.6 && lost === 0, 'most drops let go in the pool reach the pond (the rest turn in an eddy, as in a real one), none leaves the river', `${through} of ${n} in ${times[0]?.toFixed(0)} to ${times.at(-1)?.toFixed(0)} s over 94 m, ${lost} lost`);
}
{ // behind the big stones the water is slack or turns back, beside them it is quick
  let slack = 0, n = 0; for (const p of stones) { if (!p.river) continue; const [X, Y] = G.toGrid(p.x, p.y), at = way.frame.locate(p.x, p.y); if (riverShare(X, Y) < 1) continue; const a = way.frame.at(at.u), len = 1.9;
    const v = (l, s) => { const [X2, Y2] = G.toGrid(p.x + a.tx * l + a.lx * s, p.y + a.ty * l + a.ly * s); return riverAt(data, 0, X2, Y2) * a.tx + riverAt(data, 1, X2, Y2) * a.ty; };
    n++; let quick = -9; for (let s = -3; s <= 3; s += 0.5) quick = Math.max(quick, v(0.5, s)); if (v(len, 0) < quick * 0.75) slack++; }
  result('It runs round its boulders: slower behind them than beside them', slack >= n * 0.8 && n > 12, 'an eddy or slack water behind a stone that stands out of the river', `${slack} of ${n}`);
}
{ // drawn: the mesh carries the waves, and stays light
  const p = buildRiver(track, height, data), tris = p.idx.length / 3; let waves = 0, broken = p.pos.some((v) => !Number.isFinite(v)); for (let k = 0; k < p.wave.length; k += 3) if (p.wave[k] > 0.5 && Math.abs(p.wave[k + 1]) > 0.03 && p.depth[k / 3] > 0) waves++;
  const plain = buildRiver(track, height); let over = 0; for (let k = 0; k < p.depth.length; k++) { const at = way.frame.locate(p.pos[3 * k], -p.pos[3 * k + 2]); if (at && at.u > way.W.fall.u - 1 && at.u <= way.W.fall.u && Math.abs(at.d) > way.W.fall.width / 2 + 1 && p.depth[k] > 0) over++; }
  result('The waves are in the water\'s own shape, the mesh stays light, and none of it hangs in the air beside the falls', waves > 400 && tris < 60000 && !broken && over === 0 && plain.wave.every((v) => v === 0), 'under 60,000 triangles (the whole scene at the ford: 4.6 million)', `${tris} triangles, ${waves} points on a wave, ${over} in the air`);
}
{ // the spurts at the stones: in the river, not on the road, and as few as they are meant to be
  const sp = breakerSpots(way, data), st = createWaterFx(track, buildFalls(track), way, data); let n = 0, low = 1e9; const cam = { x: way.M.x, y: way.M.y };
  for (let k = 0; k < 600; k++) stepWaterFx(st, 1 / 60, cam, (p) => { if (p.size < 0.6 && !p.flat && p.life <= 0.7) { n++; low = Math.min(low, p.z - way.pondLevel); } });
  result('The river spurts where it breaks on its stones, never on the road', sp.length > 8 && sp.every((s) => s.z > height(s.x, s.y) && Math.abs(way.frame.locate(s.x, s.y).u) >= 6) && n > 60 && n < 1200, '26 spurts a second at most, of three drops each', `${sp.length} places, ${(n / 10).toFixed(0)} bits a second`);
}
console.log(`\nriverflow: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
