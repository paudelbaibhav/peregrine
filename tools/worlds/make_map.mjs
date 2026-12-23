// The picture of a world from above, for the big map (ui/bigmap.js): the land with its light and shade and its contour lines, every wood, house, farm and the river, all where
// they stand in the game, because it is painted from the game's own data. Only the picture: the road, the routes and the names are drawn over it by the game, sharp at every size.
// Made again whenever the land, the houses or the trees move. About half a minute; needs Python with Pillow for the last step (smaller, and saved as WebP).
//   node tools/worlds/make_map.mjs [out folder, else the world's own; another world: WORLD=<name> in front]      -> map.webp and map.json { minX, minY, w, h (metres), px }
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { spawnSync } from 'node:child_process';
import { makeTrack } from '../../track.js'; import { loadGroundNode } from '../../ground.js'; import { loadWorld } from '../../test/world.mjs'; import { WORLD } from '../../world.js';
import { housePlan, houseLookup, footprint } from '../../houses.js'; import { makeFillPlan, fillLookup } from '../../fill.js'; import { riverPath } from '../../trackmesh.js'; import { wayOf } from '../../water.js'; import { CELL, cellTrees, splatSampler } from '../../vegplace.js'; import { readPNG } from '../../pngread.js';

const root = path.resolve(import.meta.dirname, '../..'), OUT = path.resolve(process.argv[2] || path.join(root, 'worlds', WORLD.id)), M = 1, SMALL = 1.5;      // m to a pixel while painting, and in the file
const track = makeTrack(), ground = await loadGroundNode(); track.ground = ground;
const kit = JSON.parse(fs.readFileSync(root + '/houses/houses.json')), town = housePlan(track, kit), farms = makeFillPlan(track, ground.height, riverPath(track)), way = wayOf(track);
const inHouse = ((a, b) => (x, y) => a(x, y) || b(x, y) || way.wet(x, y, 2) || way.meadow(x, y))(houseLookup([...town.houses, ...town.back]), fillLookup(farms));
const meta = JSON.parse(fs.readFileSync(root + '/terrain/terrain.json')), { world: veg } = await loadWorld(track), cover = await Promise.all(meta.splat.files.map(async (f) => (await readPNG(fs.readFileSync(`${root}/terrain/${f}`), async (b) => zlib.inflateSync(b))).px));
Object.assign(veg, { inHouse, heightAt: ground.height, ground: splatSampler(meta, ...cover, ground) });      // (as vegetation.js puts it together in the game, with the carved hills)
const B = meta.bounds, W = Math.floor((B.maxX - B.minX) / M), H = Math.floor((B.maxY - B.minY) / M), px = new Float32Array(W * H * 3), z = new Float32Array(W * H);
const X = (i) => B.minX + (i + 0.5) * M, Y = (j) => B.maxY - (j + 0.5) * M, ix = (x) => (x - B.minX) / M, iy = (y) => (B.maxY - y) / M;      // (row 0 is the north)
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (k, c, a) => { for (let n = 0; n < 3; n++) px[k * 3 + n] += (c[n] - px[k * 3 + n]) * a; };
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) z[j * W + i] = ground.height(X(i), Y(j));
// how far from the road, roughly (every 8 m of land is enough): the picture ends where nobody can go, in the colour the page has behind it, so a new track simply opens more of it
const PAGE = [27, 35, 38], SEEN = [470, 850], far = (() => { const C = 8, w = Math.ceil(W / C) + 1, h = Math.ceil(H / C) + 1, d = new Float32Array(w * h).fill(1e9), P = track.points.filter((_, n) => n % 12 === 0); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = X(i * C), y = Y(j * C); let m = 1e9; for (const p of P) m = Math.min(m, (p.x - x) ** 2 + (p.y - y) ** 2); d[j * w + i] = Math.sqrt(m); }
  return (i, j) => { const a = i / C, b = j / C, i0 = Math.floor(a), j0 = Math.floor(b), u = a - i0, v = b - j0, k = j0 * w + i0; return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v; }; })();
const wave = (x, y, s) => { const i = Math.floor(x / s), j = Math.floor(y / s), u = sm(0, 1, x / s - i), v = sm(0, 1, y / s - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v - 0.5; };
// ---------- the land: late November, the grass gone straw, the fields cut
const INK = { grass: [146, 138, 92], soil: [158, 128, 92], rock: [134, 122, 108], gravel: [186, 174, 150], city: [172, 138, 112], wet: [112, 118, 96], field: [188, 160, 98] }, WATER = [70, 124, 142], DEEP = [44, 92, 116];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const k = j * W + i, x = X(i), y = Y(j), e = sm(12, 45, far(i, j)) * 34, g = veg.ground(x + e * (wave(x, y, 46) + 0.5 * wave(x, y, 17)), y + e * (wave(x + 900, y, 46) + 0.5 * wave(x + 900, y, 17))) || { grass: 0.7, soil: 0.3 }, c = [0, 0, 0]; let t = 0; for (const n in INK) { const w = Math.max(0, g[n] || 0) * (n === 'field' ? 2 : 1); t += w; for (let q = 0; q < 3; q++) c[q] += w * INK[n][q]; } t = t || 1; for (let q = 0; q < 3; q++) px[k * 3 + q] = c[q] / t;
}
// ---------- light from the north-west, as maps have it (a slope lit from below reads inside out), wide forms and fine ones; higher land is paler
{ const at = (i, j) => z[Math.max(0, Math.min(H - 1, j)) * W + Math.max(0, Math.min(W - 1, i))], l = [-0.55, 0.55, 0.63]; let lo = Infinity, hi = -Infinity; for (const v of z) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let s = 0; for (const [e, w, up] of [[2, 0.45, 1.5], [9, 0.55, 2.2]]) { const gx = (at(i + e, j) - at(i - e, j)) / (2 * e * M) * up, gy = (at(i, j - e) - at(i, j + e)) / (2 * e * M) * up; s += w * (-gx * l[0] - gy * l[1] + l[2]) / Math.hypot(gx, gy, 1); }
    const steep = Math.hypot(at(i + 4, j) - at(i - 4, j), at(i, j + 4) - at(i, j - 4)) / (8 * M), pen = sm(0.05, 0.13, steep), f = Math.max(0.34, 0.42 + s * 0.92), up = sm(lo, hi, z[k]); for (let q = 0; q < 3; q++) px[k * 3 + q] = px[k * 3 + q] * f * (0.92 + 0.16 * up) + (1 - Math.min(1, f)) * [6, 12, 22][q];      // (shade is a little blue)
    const line = (every) => { const a = Math.floor(z[k] / every); return (i + 1 < W && Math.floor(z[k + 1] / every) !== a) || (j + 1 < H && Math.floor(z[k + W] / every) !== a); }; if (line(50)) mix(k, [62, 46, 32], 0.5 * pen); else if (line(10)) mix(k, [74, 56, 38], 0.26 * pen); } }
// ---------- shapes laid on it: each with a soft shadow to the south-east first
function poly(p, c, a = 1) { const xs = p.map((q) => ix(q[0])), ys = p.map((q) => iy(q[1])), x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { let hit = 0; for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { let inside = false; for (let m = 0, n = p.length - 1; m < p.length; n = m++) if ((ys[m] > j + oy) !== (ys[n] > j + oy) && i + ox < (xs[n] - xs[m]) * (j + oy - ys[m]) / (ys[n] - ys[m]) + xs[m]) inside = !inside; hit += inside ? 0.25 : 0; } if (hit) mix(j * W + i, c, a * hit); } }
function disc(x, y, r, c, a) { const cx = ix(x), cy = iy(y), R = r / M; for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(H - 1, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(W - 1, cx + R); i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy); if (d < R) mix(j * W + i, c, a * Math.min(1, R - d)); } }
// the water: where the game's own river lies, darker towards the middle, white under the fall
if (!way.dry) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X(i), y = Y(j), e = 1.5; if (!way.wet(x, y, 0)) continue; const end = way.frame.locate(x, y), whole = end ? sm(way.frame.pts[0].u, way.frame.pts[0].u + 14, end.u) * (1 - sm(way.W.outlet.u1 - 16, way.W.outlet.u1 - 1, end.u)) : 1, deep = way.wet(x + e * 4, y, 0) && way.wet(x - e * 4, y, 0) && way.wet(x, y + e * 4, 0) && way.wet(x, y - e * 4, 0), k = j * W + i; mix(k, deep ? DEEP : WATER, 0.92 * whole); if (end && end.u < 30) mix(k, [226, 236, 238], 0.55 * Math.min(1, way.flow(end.u, end.d).white)); }
// the woods
const LEAF = { pine: [[58, 82, 60], [70, 96, 66]], broad: [[84, 104, 58], [112, 116, 62]], bush: [[104, 110, 66], [128, 116, 70]] }; let trees = 0;
{ const all = []; for (let a = Math.floor(B.minX / CELL); a <= B.maxX / CELL; a++) for (let b = Math.floor(B.minY / CELL); b <= B.maxY / CELL; b++) all.push(...cellTrees(veg, a, b, veg.seed || 1)); all.sort((p, q) => q.y - p.y || p.x - q.x); trees = all.length;
  const size = (t) => { const v = veg.variants[t.kind] && veg.variants[t.kind][t.v]; return Math.max(1.1, (v && v.side ? v.side : 6) / 2 * t.scale * ((v && v.scale) || 1) * (t.kind === 'bush' ? 0.8 : 0.95)); };
  for (const t of all) { const r = size(t); if (r > 1.6) disc(t.x + r * 0.55, t.y - r * 0.55, r * 1.05, [30, 36, 34], 0.5); }
  for (const t of all) { const r = size(t), L = LEAF[t.kind] || LEAF.broad, h = hash(t.x, t.y), c = L[0].map((v, n) => v + (L[1][n] - v) * h); disc(t.x, t.y, r, c.map((v) => v * 0.78), 0.92); if (r > 1.3) disc(t.x - r * 0.28, t.y + r * 0.28, r * 0.62, c.map((v) => v * 1.18), 0.8); } }
// the houses: a pitched roof, its northern side lit; brick reds and browns, no two alike
const ROOF = [[168, 92, 66], [150, 84, 62], [178, 108, 76], [138, 88, 68], [160, 100, 80]], dark = (c, f) => c.map((v) => v * f);
function house(f, top, c) { const [a, b, d, e] = f, s = top * 0.55, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], m1 = mid(a, e), m2 = mid(b, d), side = (p, q, r, t) => { const y = (p[1] + q[1]) / 2 - (r[1] + t[1]) / 2, x = (p[0] + q[0]) / 2 - (r[0] + t[0]) / 2; return 0.94 + 0.3 * (y * 0.7 - x * 0.7) / Math.max(1, Math.hypot(x, y)); };
  poly([a, b, m2, m1], dark(c, side(a, b, m1, m2))); poly([m1, m2, d, e], dark(c, side(e, d, m1, m2))); return s; }
const height = Object.fromEntries([...kit.variants, ...(kit.temples || [])].map((v) => [v.id, v.height])), homes = [...town.houses, ...town.back].map((h) => ({ f: footprint(h), top: height[h.id] || 8, c: ROOF[Math.floor(hash(h.x, h.y) * ROOF.length)] }));
const square = (x, y, r, a = 0) => [0, 1, 2, 3].map((n) => [x + r * Math.SQRT2 * Math.cos(a + (n + 0.5) * Math.PI / 2), y + r * Math.SQRT2 * Math.sin(a + (n + 0.5) * Math.PI / 2)]);
for (const p of farms) if (/farmhouse|cottage|teashop|shed|mill/.test(p.kind)) homes.push({ f: ((q) => [q[0], q[1], q[2], q[3]])(square(p.x, p.y, Math.min(4.6, p.r * 0.62), p.yaw || 0)), top: 5, c: /shed/.test(p.kind) ? [150, 128, 96] : [176, 120, 88] });
for (const h of homes) { const s = h.top * 0.5; poly(h.f.map(([x, y]) => [x + s, y - s]), [30, 26, 28], 0.5); } for (const h of homes) house(h.f, h.top, h.c);
for (const t of town.temples || []) { poly(square(t.x + 5, t.y - 5, t.half), [30, 26, 28], 0.5); const a = Math.atan2(t.ny, t.nx); for (const [f, c] of [[1, [150, 80, 58]], [0.68, [176, 98, 66]], [0.36, [214, 170, 92]]]) poly(square(t.x, t.y, t.half * f, a), c); }
for (const p of farms) if (p.kind === 'stack') disc(p.x, p.y, 1.8, [206, 178, 108], 0.95); else if (/chorten|maniwall/.test(p.kind)) disc(p.x, p.y, 2.6, [232, 226, 212], 0.95);
// ---------- it fades out far from the road, unevenly
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) mix(j * W + i, PAGE, sm(...SEEN, far(i, j) + 150 * wave(X(i), Y(j), 170) + 60 * wave(X(i), Y(j), 52)));
// ---------- saved
const raw = Buffer.alloc(W * H * 3); for (let k = 0; k < px.length; k++) raw[k] = Math.max(0, Math.min(255, Math.round(px[k])));
fs.mkdirSync(OUT, { recursive: true }); const tmp = path.join(OUT, '.map.raw'), w = Math.round(W * M / SMALL), h = Math.round(H * M / SMALL); fs.writeFileSync(tmp, raw);
const r = spawnSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nf,W,H,w,h,o=sys.argv[1:]\nim=Image.frombytes("RGB",(int(W),int(H)),open(f,"rb").read()).resize((int(w),int(h)),Image.LANCZOS)\nim.save(o,quality=80,method=6)', tmp, W, H, w, h, path.join(OUT, 'map.webp')].map(String), { encoding: 'utf8' }); fs.unlinkSync(tmp); if (r.status) throw new Error(r.stderr);
fs.writeFileSync(path.join(OUT, 'map.json'), JSON.stringify({ note: `${WORLD.name} from above, by tools/worlds/make_map.mjs`, minX: B.minX, minY: B.maxY - H * M, w: W * M, h: H * M, px: [w, h] }) + '\n');
console.log(`${WORLD.name}: ${w} x ${h}, ${(fs.statSync(path.join(OUT, 'map.webp')).size / 1024).toFixed(0)} KB, ${trees} trees, ${homes.length} houses and farms`);
