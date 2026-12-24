// The last step of the land (tools/edges/make_land.mjs): the ground round the home (homestead.js). A bed under its paving, and a grassy bank round its
// walls that runs out into the hill as it was. It works on what the steps before it left, so run it through make_land.mjs, never twice by itself.
//   the 4 m grid (height_near.f32): under and right beside the paving always lower than it, so nothing pokes through, however coarsely the land is drawn
//   the 1 m relief (hills.png): the bank's own shape beside the walls                the paint (splat_a/b.png): earth along the walls, grass on the bank, no field
import fs from 'node:fs';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { WORLD } from '../../world.js';
import { makeTrack } from '../../track.js';
import { loadGroundNode } from '../../ground.js';
import { readPNG } from '../../pngread.js';
import { HILLS_FILE } from '../../hills.js';
import { PLAN, driveMid, driveHalf } from '../../homestead.js';

const root = new URL('../../', import.meta.url).pathname, dir = root + WORLD.files.land;
const track = makeTrack(), home = track.home; if (!home) { console.log('no home in this world: nothing to do'); process.exit(0); }
const ground = await loadGroundNode(), meta = JSON.parse(fs.readFileSync(dir + 'terrain.json')), N = meta.near, K = N.step, BASE = meta.BASE;
const near = new Float32Array(fs.readFileSync(dir + N.file).buffer.slice(0));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const inflate = async (b) => new Uint8Array(zlib.inflateSync(b)), png = async (f) => readPNG(new Uint8Array(fs.readFileSync(dir + f)), inflate);

export const BANK = { slope: 0.5, under: 0.2, foot: 0.45, side: 0.3, reach: 34 };      // rise per metre of the bank; how far the land lies under the paving, under the yard's edge outside its walls, and beside the drive
const Y = PLAN.yard, H = PLAN.house, S = PLAN.side;
// how far a spot lies outside the home's footprint (m, 0 or less inside), and how high the paving's edge is there
const rect = (u, v, u0, u1, v0, v1) => { const a = Math.max(u0 - u, u - u1), b = Math.max(v0 - v, v - v1); return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
const yard = (u, v) => Math.min(rect(u, v, Y.u0 - 0.35, Y.u1 + 0.35, Y.v0 - 0.35, Y.v1 + 0.35), rect(u, v, S.u0, S.u1 + 0.35, Y.v1, S.v1 + 0.35), rect(u, v, H.u0, H.u1, H.v0, H.v1));
const drive = (u, v) => { const c = clamp(v, PLAN.gate, Y.v0), a = Math.abs(u - driveMid(c)) - (D() + 0.34), b = PLAN.gate - v; return b > 0 && a > 0 ? Math.hypot(a, b) : Math.max(a, b); }, D = () => PLAN.drive.half;
const mouth = (u, v) => (v > PLAN.gate ? 99 : Math.abs(u) - driveHalf(v) - 0.4);
const up = (u, v) => home.heightAt(u, clamp(v, 0, Y.v0)) - BASE;

// the land as it should be at a spot; n: as it was (both m over BASE)
function want(u, v, n) {
  const m = mouth(u, v); if (v <= PLAN.gate && m < 0) return Math.min(n, up(u, v) - 0.12);
  const dy = yard(u, v), dd = drive(u, v); if (Math.min(dy, dd) <= 0) return up(u, v) - BANK.under;
  let lo = -1e9, hi = 1e9;
  for (const [d, e] of [[dy, Y.up + home.z0 - BASE - BANK.foot], [dd, up(u, v) - BANK.side]]) { const s = BANK.slope * d; lo = Math.max(lo, e - s - 0.4 * smooth(6, 16, d)); hi = Math.min(hi, e + Math.max(0, s - 0.35)); }
  // beside the road's verge the hill's own line goes on: the bank begins behind the gate's line
  const k = smooth(PLAN.gate - 2, PLAN.gate + 3, v); return n + (clamp(n, lo, Math.max(lo, hi)) - n) * k;
}
const uv = (x, y) => home.toLocal(x, y), was = (x, y) => ground.height(x, y) - BASE;
// 1. the 4 m grid
const nodes = near.slice(); let moved = 0;
for (let j = 0; j < N.ny; j++) for (let i = 0; i < N.nx; i++) { const x = N.minX + i * K, y = N.minY + j * K; if (Math.hypot(x - home.x, y - home.y) > 130) continue; const [u, v] = uv(x, y);
  if (v < PLAN.road + 0.5) continue; const d = Math.min(yard(u, v), drive(u, v), mouth(u, v)); if (d > BANK.reach) continue;
  let h = want(u, v, was(x, y)); if (d < 5.8) h = Math.min(h, up(u, v) - (v < PLAN.gate + 3 ? 0.12 : BANK.under)); else if (Math.abs(h - was(x, y)) < 0.01) continue;
  nodes[j * N.nx + i] = h; moved++; }
const tri = (G, x, y) => { const fx = (x - N.minX) / K, fy = (y - N.minY) / K, i = Math.min(N.nx - 2, Math.floor(fx)), j = Math.min(N.ny - 2, Math.floor(fy)), u = fx - i, v = fy - j, k = j * N.nx + i, a = G[k], b = G[k + 1], c = G[k + N.nx], d = G[k + N.nx + 1]; return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d); };
// 2. the 1 m relief: what the bank wants over those nodes
const img = await png(HILLS_FILE), px = img.px, fx = img.w, cells = new Set();
const at = (i, j) => 4 * (j * fx + i), relief = (o) => (px[o] * 256 + px[o + 1] - 32768) / 100;
const next = new Map();
for (let j = 0; j < img.h; j++) for (let i = 0; i < fx; i++) { const x = N.minX + i, y = N.minY + j; if (Math.abs(x - home.x) > 130 || Math.abs(y - home.y) > 130) continue;
  const near0 = tri(near, x, y), near1 = tri(nodes, x, y), n = was(x, y), [u, v] = uv(x, y); if (v < PLAN.road + 0.5) { continue; }
  const d = Math.min(yard(u, v), drive(u, v), mouth(u, v)), w = d > BANK.reach ? n : want(u, v, n); if (Math.abs(near1 - near0) < 1e-6 && Math.abs(w - n) < 0.005) continue;
  // (between the road and the gate's line the car may run: no relief there, the grid alone, as everywhere beside the road)
  next.set(j * fx + i, d <= 0 || v < PLAN.gate + 2.2 ? 0 : w - near1); }
for (const k of next.keys()) { const i = k % fx, j = Math.floor(k / fx); for (const a of [Math.floor((i - 1) / K), Math.floor(i / K)]) for (const b of [Math.floor((j - 1) / K), Math.floor(j / K)]) if (a >= 0 && b >= 0) cells.add(b * 1e5 + a); }
for (const [k, m] of next) { const o = 4 * k, q = Math.round(m * 100) + 32768, low = px[o + 2] & 7; px[o] = q >> 8; px[o + 1] = q & 255; px[o + 2] = low; px[o + 3] = 255; }
let fine = 0; for (const c of cells) { const a = c % 1e5, b = Math.floor(c / 1e5); let on = false; for (let q = 0; q <= K; q++) for (let p = 0; p <= K; p++) if (Math.abs(relief(at(a * K + p, b * K + q))) > 0.004) on = true; const o = at(a * K, b * K) + 2; px[o] = (px[o] & 0xf8) | (on ? 1 : 0); fine += on; }
// 3. the paint
const Sp = meta.splat, A = await png(Sp.files[0]), B = await png(Sp.files[1]);
for (let j = 0; j < Sp.ny; j++) for (let i = 0; i < Sp.nx; i++) { const x = Sp.minX + i * Sp.step, y = Sp.minY + j * Sp.step; if (Math.hypot(x - home.x, y - home.y) > 130) continue; const [u, v] = uv(x, y); if (v < PLAN.road) continue;
  const d = Math.min(yard(u, v), drive(u, v), mouth(u, v)), o = 4 * (j * Sp.nx + i); if (d > 16) continue;
  const near2 = (1 - smooth(0.5, 3.5, d)), made = 1 - smooth(8, 16, d), soil = 0.5 * near2 + 0.12; for (const [c, w] of [[0, 1 - soil], [1, soil], [2, 0], [3, 0.1 * near2]]) A.px[o + c] = Math.round(A.px[o + c] * (1 - made) + 255 * w * made);
  B.px[o] = Math.round(B.px[o] * (1 - made)); B.px[o + 1] = Math.round(B.px[o + 1] * (1 - made)); B.px[o + 3] = Math.round(B.px[o + 3] * (1 - made) + 255 * made); }
// write: the grid as it is read, the pictures as plain RGBA (PIL), north on top
fs.writeFileSync(dir + N.file, Buffer.from(nodes.buffer));
const list = [[HILLS_FILE, img], [Sp.files[0], A], [Sp.files[1], B]]; list.forEach(([, im], k) => fs.writeFileSync(`/tmp/shape_home_${k}.rgba`, Buffer.from(im.px.buffer, im.px.byteOffset, im.px.byteLength)));
const r = spawnSync('python3', ['-I', '-c', `
from PIL import Image
${list.map(([f, im], k) => `Image.frombytes('RGBA', (${im.w}, ${im.h}), open('/tmp/shape_home_${k}.rgba', 'rb').read()).transpose(Image.FLIP_TOP_BOTTOM).save('${dir}${f}', optimize=True)`).join('\n')}
`], { encoding: 'utf8' }); if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
console.log(`the home's ground: ${moved} points of the 4 m grid, ${next.size} of the 1 m relief (${fine} cells drawn at 1 m)`);
