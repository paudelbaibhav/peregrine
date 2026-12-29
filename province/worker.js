// Off the page's own thread: the pieces of a province, built from its numbers when the car comes near (Dec 29). Each asked for by name (index.js), each handed over whole, so the picture never waits.
import { inflate, readLand, readHomes, readFar, KIND } from './data.js';
import { createLand, COVER } from './land.js';
import { landTile, paint, streetBlock, waterBlock } from './build.js';
import { homesBlock } from './kit.js';
import { createStreets } from './street.js';
import { createPlants, SIZE, CELL } from './plants.js';

// what the light sees from above (worldlight.js): the height of the land and of the houses on it, how high the crowns stand, the colour of what lies there. From (x, y), n cells of 2 m a side
const COLOUR = { [COVER.grass]: [0.10, 0.115, 0.035], [COVER.crop]: [0.13, 0.13, 0.04], [COVER.wood]: [0.06, 0.07, 0.03], [COVER.built]: [0.20, 0.165, 0.12], [COVER.yard]: [0.17, 0.145, 0.09], [COVER.water]: [0.06, 0.07, 0.07], [COVER.sand]: [0.32, 0.29, 0.24], [COVER.wet]: [0.12, 0.11, 0.08], [COVER.scrub]: [0.10, 0.10, 0.045] };
const WALL = [[0.33, 0.24, 0.18], [0.30, 0.34, 0.33], [0.36, 0.31, 0.22], [0.24, 0.15, 0.10]];
export function lightMap(W, { x, y, n }) {
  const { L, homes, plants, BASE } = W, step = 2, height = new Float32Array(n * n), crown = new Uint8Array(n * n), cn = n / 2, albedo = new Uint8Array(cn * cn * 4), m = n / 4 + 1, coarse = new Float32Array(m * m), size = n * step, C = L.P.cover, pv = L.newPave(), put = (k, c, a) => { for (let i = 0; i < 3; i++) albedo[4 * k + i] = Math.sqrt(c[i]) * 255; albedo[4 * k + 3] = a; };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) coarse[j * m + i] = L.height(x + i * 8, y + j * 8) - BASE;
  for (let j = 0; j < n; j++) { const v = (j + 0.5) / 4, b = Math.min(m - 2, v | 0), t = v - b; for (let i = 0; i < n; i++) { const u = (i + 0.5) / 4, a = Math.min(m - 2, u | 0), s = u - a, k = b * m + a; height[j * n + i] = (coarse[k] * (1 - s) + coarse[k + 1] * s) * (1 - t) + (coarse[k + m] * (1 - s) + coarse[k + m + 1] * s) * t; } }
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) { const px = x + (i + 0.5) * 4, py = y + (j + 0.5) * 4, a = Math.max(0, Math.min(C.w - 1, Math.floor((px - C.x0) / C.step))), b = Math.max(0, Math.min(C.h - 1, Math.floor((py - C.y0) / C.step))), p = L.pave(px, py, pv).off; put(j * cn + i, p < 0 ? [0.085, 0.080, 0.073] : p < 3 ? [0.20, 0.18, 0.15] : COLOUR[C.v[b * C.w + a]] || COLOUR[0], 0); }
  const fill = (h, top, c) => { const f = Math.cos(h.a), s = Math.sin(h.a), hd = h.d / 2 + 0.3, hw = h.w / 2 + 0.3, r = Math.hypot(hd, hw), each = (st, N, F) => { for (let j = Math.max(0, Math.floor((h.y - r - y) / st)); j <= Math.min(N - 1, Math.floor((h.y + r - y) / st)); j++) for (let i = Math.max(0, Math.floor((h.x - r - x) / st)); i <= Math.min(N - 1, Math.floor((h.x + r - x) / st)); i++) { const dx = x + (i + 0.5) * st - h.x, dy = y + (j + 0.5) * st - h.y; if (Math.abs(dx * f + dy * s) <= hd && Math.abs(-dx * s + dy * f) <= hw) F(j * N + i); } }; each(2, n, (k) => { height[k] = Math.max(height[k], top); }); each(4, cn, (k) => put(k, c, 255)); };
  for (const h of homes.around(x + size / 2, y + size / 2, size / 2 + 10)) fill(h, L.height(h.x, h.y) - BASE + (h.kind === KIND.hut ? 2.8 : h.kind === KIND.shed ? 2 : h.kind === KIND.hall ? 5.5 : 0.8 + 3.05 * h.floors), WALL[h.id % 4]);
  for (let ci = Math.floor(x / CELL); ci <= Math.floor((x + size) / CELL); ci++) for (let cj = Math.floor(y / CELL); cj <= Math.floor((y + size) / CELL); cj++) for (const t of plants.cellTrees(ci, cj)) { if (t.kind === 'bush') continue; const [r0, h0] = SIZE[t.kind], r = r0 * t.scale * (t.sxz || 1) * 0.8, top = h0 * t.scale * (t.sy || 1); if (r < 1) continue;
    for (let j = Math.max(0, Math.floor((t.y - r - y) / 2)); j <= Math.min(n - 1, Math.floor((t.y + r - y) / 2)); j++) for (let i = Math.max(0, Math.floor((t.x - r - x) / 2)); i <= Math.min(n - 1, Math.floor((t.x + r - x) / 2)); i++) { const d = ((x + (i + 0.5) * 2 - t.x) ** 2 + (y + (j + 0.5) * 2 - t.y) ** 2) / (r * r); if (d > 1) continue; const k = j * n + i; crown[k] = Math.max(crown[k], Math.min(255, top * (0.75 + 0.25 * Math.sqrt(1 - d)) * 4)); } }
  return { minX: x, minY: y, step, nx: n, ny: n, height, crown, coarse: 4, cnx: cn, cny: cn, albedo };
}
export const JOBS = { tile: (W, a) => landTile(W.L, a, W.BASE), street: (W, a) => streetBlock(W.L, a, W.BASE), water: (W, a) => waterBlock(W.L, a, W.BASE), along: (W, a) => W.streets.block(a.i, a.j, W.BASE), homes: (W, a) => homesBlock(W.L, W.homes, a, W.BASE), paint: (W, a) => paint(W.L, W.homes, a), light: (W, a) => lightMap(W, a), lamps: (W) => W.streets.allLamps() };
export async function openWorker({ land, homes, far, BASE }) { const P = readLand(await inflate(land)); if (far) P.far = readFar(await inflate(far)); const H = readHomes(await inflate(homes)), L = createLand(P); return { P, L, homes: H, BASE, streets: createStreets(L, H), plants: createPlants(L, H) }; }
const buffers = (o, out = []) => { if (o && typeof o === 'object') { if (ArrayBuffer.isView(o)) { if (!out.includes(o.buffer)) out.push(o.buffer); } else for (const v of Object.values(o)) buffers(v, out); } return out; };
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let W = null; const wait = []; const run = ({ id, job, args }) => { try { const r = JOBS[job](W, args); postMessage({ id, r }, buffers(r)); } catch (e) { postMessage({ id, error: `${job}: ${e.stack || e}` }); } };
  onmessage = async ({ data }) => { if (data.open) { W = await openWorker(data.open); postMessage({ open: true }); wait.splice(0).forEach(run); } else if (W) run(data); else wait.push(data); };
}
