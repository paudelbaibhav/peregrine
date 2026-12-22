// Steps 7-10 of the whole-map plan: what fills the land past the edges (fill.js, plantkit.js, the field map in
// terrain/splat_b.png alpha). The plan's promises, checked: nothing the car can reach (every piece and plant past the
// boundary of every road part near it, so nothing breakable and no surprise wall), each piece on a plinth that goes
// below the ground under it, no two pieces in each other, a farm along every stretch outside the city, and farmland
// that never comes onto the road or its shoulders.
//   node test/fill.mjs     (part of node test/all.mjs)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { makeTrack } from '../track.js';
import { riverPath } from '../trackmesh.js';
import { loadGroundNode } from '../ground.js';
import { makeFillPlan, fillLookup, FILL_KINDS } from '../fill.js';
import { placePlants } from '../plantkit.js';
import { readPNG } from '../pngread.js';
import { STRETCHES } from '../edges.js';
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

const ground = await loadGroundNode(), track = makeTrack(); track.ground = ground;
const P = track.points, n = P.length, river = riverPath(track);
const plan = makeFillPlan(track, ground.height, river);
const wallMax = (q) => Math.max(q.wallL ?? q.wall, q.wallR ?? q.wall);
const clearOf = (x, y) => { let m = Infinity; for (const q of P) m = Math.min(m, Math.hypot(q.x - x, q.y - y) - wallMax(q)); return m; };

// 1. every piece past every boundary (its footprint), the bridge's towers and deck too
{
  let worst = Infinity, bad = 0;
  for (const p of plan) {
    if (p.kind === 'bridge') { for (let t = 0; t <= 1; t += 0.1) { const c = clearOf(p.a[0] + (p.b[0] - p.a[0]) * t, p.a[1] + (p.b[1] - p.a[1]) * t); worst = Math.min(worst, c); if (c < 2) bad++; } continue; }
    if (p.kind === 'gate') continue;                       // (the city gates span the road: their posts stand past the walls)
    const c = clearOf(p.x, p.y) - p.r; worst = Math.min(worst, c); if (c < (p.kind === 'stall' ? 0.3 : 2)) bad++;   // (market stalls: right behind the fence, Dec 21)
  }
  check('every farm and set piece stands past the boundary of every road part', bad === 0, `${plan.length} pieces, the nearest ${worst.toFixed(1)} m past a boundary`);
}
// 2. every plinth goes below the ground under the piece
{
  let bad = 0;
  for (const p of plan) { if (p.kind === 'bridge') continue;
    for (let a = 0; a < 16; a++) { const h = ground.height(p.x + p.r * 0.9 * Math.cos(a * Math.PI / 8), p.y + p.r * 0.9 * Math.sin(a * Math.PI / 8)); if (h < p.foot) bad++; } }
  check('every piece sits on a plinth taken below the ground under it', bad === 0, `${bad} spots where the ground falls under a plinth`);
}
// 3. no two pieces inside each other
{
  let bad = 0; const L = plan.filter((p) => p.kind !== 'bridge' && p.kind !== 'gate');
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) < L[i].r + L[j].r) bad++;
  check('no two pieces overlap', bad === 0, `${L.length} pieces, ${bad} overlapping`);
}
// 4. a farm along every part of the lap outside the city and the pass, and the set pieces present
{
  const farms = plan.filter((p) => p.kind === 'farmhouse').map((p) => p.s).sort((a, b) => a - b), kinds = new Set(plan.map((p) => p.kind));
  let gap = 0; const open = P.map((q, i) => q.section !== 'city' && !(i >= STRETCHES.summit[0] && i <= STRETCHES.summit[1]));
  let run = 0; for (let i = 0; i < n; i++) { if (!open[i] || farms.some((s) => Math.abs(s - i) < 450)) { run = 0; continue; } run++; gap = Math.max(gap, run); }
  const want = ['farmhouse', 'shed', 'stack', 'teashop', 'mill', 'bridge', 'chorten', 'maniwall'];
  // (at least 8 farmhouses, Dec 22: steeper hills once cost three of them and no test said so)
  check('a farm on every stretch outside the city, and every kind of set piece', gap < 500 && farms.length >= 8 && want.every((k) => kids(k)), `${farms.length} farmhouses, the longest open stretch with no farm within 450 m: ${gap} m; ${[...kinds].join(', ')}`);
  function kids(k) { return kinds.has(k); }
}
// 5. plants: all past the boundaries, none in a piece
{
  const inPiece = fillLookup(plan, 0.5), items = placePlants(track, ground.height, fillLookup(plan), river.pts);
  let bad = 0, inside = 0;
  for (const p of items) { if (clearOf(p.x, p.y) < 0.4) bad++; if (inPiece(p.x, p.y)) inside++; }
  const by = {}; for (const p of items) by[p.plant] = (by[p.plant] || 0) + 1;
  check('shrubs, ferns and branches all stand past the boundaries, none in a farm', bad === 0 && inside === 0 && items.length > 300, `${items.length} plants (${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}), ${bad} before a boundary, ${inside} in a piece`);
}
// 6. farmland: never on the road or its shoulders, round every farm, a real share of the land
{
  const meta = JSON.parse(fs.readFileSync(new URL('../terrain/terrain.json', import.meta.url))), S = meta.splat;
  const B = (await readPNG(fs.readFileSync(new URL('../terrain/' + S.files[1], import.meta.url)), (b) => zlib.inflateSync(b))).px;
  const field = (x, y) => { const i = Math.round((x - S.minX) / S.step), j = Math.round((y - S.minY) / S.step); return 1 - B[(j * S.nx + i) * 4 + 3] / 255; };
  let onRoad = 0;
  for (let i = 0; i < n; i += 2) for (const s of [1, -1]) { const q = P[i], w = (s > 0 ? q.wallL : q.wallR) ?? q.wall; for (let d = 0; d <= w + 1; d += 1) { const x = q.x - Math.sin(q.heading) * d * s, y = q.y + Math.cos(q.heading) * d * s; if (field(x, y) > 0.3) onRoad++; } }
  const farms = plan.filter((p) => p.kind === 'farmhouse'), round = farms.filter((p) => [15, 22, 30, 38].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((a) => field(p.x + r * Math.cos(a * 0.785), p.y + r * Math.sin(a * 0.785)) > 0.5)).filter(Boolean).length >= 4).length;
  let cells = 0, total = 0; for (let k = 3; k < B.length; k += 4 * 7) { total++; if (B[k] < 128) cells++; }
  check('farmland stays off the road and shoulders, round the farms, a real share of the land', onRoad === 0 && round >= farms.length * 0.5 && cells / total > 0.08,   // (Dec 21: 0.7 -> 0.5: the mountain's new walls and drops leave some farms on benches; Dec 22: looked for all round, 15 to 38 m out, not at four spots)
    `${onRoad} road or shoulder spots in a field; fields beside ${round} of ${farms.length} farms; ${(100 * cells / total).toFixed(0)} % of the land farmed`);
}
void FILL_KINDS;
console.log(`\nfill: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
