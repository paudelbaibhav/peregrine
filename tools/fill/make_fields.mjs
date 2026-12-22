// Step 7 of the whole-map plan: where the terraced farmland is. Writes the field map into the free alpha channel of
// terrain/splat_b.png (stored as 1 - field, so 255 = no field, as before), which terrain.js reads to paint harvested
// rice stubble and ploughed plots, a terrace bank every ~1.9 m of height along the contour.
// Fields go: on the terraces the land shaping raised behind terrace walls; round each farm (fill.js) out to ~75 m; and
// in patches over the gentle land (under ~17 degrees) of the river and mountain parts. Never on the road or its
// shoulders (nearer than the boundary + 3 m), in the city, by the water, on rock or steep ground, under a piece.
//   node tools/fill/make_fields.mjs        (then the game reads it; the base bake is untouched)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { WORLD } from '../../world.js';
import { makeTrack } from '../../track.js';
import { riverPath } from '../../trackmesh.js';
import { loadGroundNode } from '../../ground.js';
import { makeFillPlan, fillLookup } from '../../fill.js';
import { readPNG } from '../../pngread.js';
import zlib from 'node:zlib';

const root = new URL('../../', import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(root + WORLD.files.land + 'terrain.json'));
const ground = await loadGroundNode(undefined, { hills: false }), base = await loadGroundNode(undefined, { base: true });
const track = makeTrack(); track.ground = ground;
const P = track.points, plan = makeFillPlan(track, ground.height, riverPath(track)), inPiece = fillLookup(plan, 1.5);
const farms = plan.filter((p) => p.kind === 'farmhouse');
const S = meta.splat, png = async (f) => (await readPNG(fs.readFileSync(root + WORLD.files.land + f), (b) => zlib.inflateSync(b))).px;   // rows from the south
const A = await png(S.files[0]), B = await png(S.files[1]);
const W = S.nx, H = S.ny;
// spatial hash of the centre line with each point's larger boundary
const CELL = 40, grid = new Map(), key = (i, j) => i * 100003 + j;
P.forEach((q, i) => { const k = key(Math.floor(q.x / CELL), Math.floor(q.y / CELL)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
function roadClear(x, y) {
  let m = Infinity;
  for (let i = Math.floor(x / CELL) - 1; i <= Math.floor(x / CELL) + 1; i++) for (let j = Math.floor(y / CELL) - 1; j <= Math.floor(y / CELL) + 1; j++)
    for (const k of grid.get(key(i, j)) || []) { const q = P[k]; m = Math.min(m, Math.hypot(q.x - x, q.y - y) - Math.max(q.wallL ?? q.wall, q.wallR ?? q.wall)); }
  return m;
}
const nearestSection = (x, y) => { let best = null, bd = Infinity; for (let i = 0; i < P.length; i += 10) { const d = Math.hypot(P[i].x - x, P[i].y - y); if (d < bd) { bd = d; best = P[i]; } } return best.section; };
const hash2 = (i, j) => { let h = (i * 374761393 + j * 668265263 + 977) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1); return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// work on a 4 m grid (every second splat cell), then spread to the 2 m map with a soft edge
const step = 2, gw = Math.ceil(W / step), gh = Math.ceil(H / step), F = new Float32Array(gw * gh);
let secCache = new Map();
for (let gj = 0; gj < gh; gj++) for (let gi = 0; gi < gw; gi++) {
  const i = gi * step, j = gj * step, x = S.minX + i * S.step, y = S.minY + j * S.step, o = (j * W + i) * 4;
  const city = B[o] / 255, wet = B[o + 1] / 255, rock = A[o + 2] / 255;
  if (city > 0.05 || wet > 0.25 || rock > 0.55) continue;
  const g = ground.sample(x, y), slope = Math.hypot(g.gx, g.gy);
  // (Dec 22) close round a hill farm the terraces climb steeper ground than elsewhere, as they do up there
  let home = 0; for (const p of farms) home = Math.max(home, 1 - smooth(28, 45, Math.hypot(p.x - x, p.y - y))); const steep = 0.42 + 0.2 * home;
  if (slope > steep) continue;
  const rc = roadClear(x, y); if (rc < 3) continue;
  if (inPiece(x, y)) continue;
  const ck = `${Math.floor(x / 80)},${Math.floor(y / 80)}`; if (!secCache.has(ck)) secCache.set(ck, nearestSection(x, y));
  if (secCache.get(ck) === 'city') continue;
  let f = 0;
  // the terraces behind the terrace walls
  if (g.h - base.height(x, y) > 0.3 && secCache.get(ck) === 'river') f = 1;   // (not the mountain's raised walls, Dec 21)
  // round the farms
  for (const p of farms) { const d = Math.hypot(p.x - x, p.y - y); if (d < 80) f = Math.max(f, 1 - smooth(55, 80, d)); }
  // patches of farmland on the gentle land (about a third of it), more on the gentlest
  const n = 0.65 * vnoise(x / 95, y / 95) + 0.35 * vnoise(x / 31 + 7, y / 31);
  f = Math.max(f, smooth(0.54, 0.62, n + 0.25 * (0.3 - slope)));
  f *= 1 - smooth(steep - 0.12, steep, slope);
  f *= smooth(3, 8, rc);                                  // the shoulder and the boundary stay as they are
  F[gj * gw + gi] = f;
}
// to the 2 m map: bilinear, then write 255 * (1 - f) into B's alpha
let cells = 0;
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const fx = i / step, fy = j / step, i0 = Math.min(gw - 2, Math.floor(fx)), j0 = Math.min(gh - 2, Math.floor(fy)), u = fx - i0, v = fy - j0;
  const f = F[j0 * gw + i0] * (1 - u) * (1 - v) + F[j0 * gw + i0 + 1] * u * (1 - v) + F[(j0 + 1) * gw + i0] * (1 - u) * v + F[(j0 + 1) * gw + i0 + 1] * u * v;
  B[(j * W + i) * 4 + 3] = Math.round(255 * (1 - Math.min(1, Math.max(0, f))));
  if (f > 0.5) cells++;
}
console.log(`fields: ${(cells * S.step * S.step / 1e4).toFixed(1)} ha of farmland (${(100 * cells / (W * H)).toFixed(1)} % of the land), ${farms.length} farms`);
// write the PNG back with Python (PIL keeps it a plain RGBA PNG, as the bake wrote it)
fs.writeFileSync('/tmp/splat_b.rgba', Buffer.from(B.buffer, B.byteOffset, B.byteLength));
const r = spawnSync('python3', ['-I', '-c', `
from PIL import Image
im = Image.frombytes('RGBA', (${W}, ${H}), open('/tmp/splat_b.rgba', 'rb').read()).transpose(Image.FLIP_TOP_BOTTOM)   # back to the file's rows (north on top)
im.save('${root}${WORLD.files.land}${S.files[1]}', optimize=True)
`], { encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
console.log('wrote ' + WORLD.files.land + S.files[1]);
