// Which signs stand where along the big roads. People keep left: a sign for those who go north stands on the west side and looks south.
import { hash } from './build.js';
export const SIGNS = ['to_attariya', 'attariya_cross', 'to_dhangadhi', 'chowk', 'airport', 'speed40', 'speed60', 'children', 'crossing', 'walk', 'bus', 'school', ...Array.from({ length: 16 }, (_, k) => `km${k}`), 'ad0', 'ad1', 'ad2', 'ad3', 'ad4', 'ad5', 'ad6', 'steel', 'lamp0', 'lamp1', 'lamp2', 'lamp3'];
const NO = Object.fromEntries(SIGNS.map((n, k) => [n, k]));
// `clear(x, y, r)`: no house there. -> [{ art, x, y (its middle), foot: [[x, y] of its posts], z, a, w, h, arm }]
export function planSigns(L, clear) {
  const P = L.P, out = [], q = L.newAt(), MOVE = [0, 2, -2, 4, -4, 7, -7];
  const spot = (R, r, d) => [R.x[r] + R.ty[r] * d, R.y[r] - R.tx[r] * d], ok = (x, y, r = 0.4) => { const a = L.at(x, y, q); return (a.what === 0 || a.what === 2) && !(a.water > 0.2) && clear(x, y, r); };
  // side -1: for those who go the way the road's own numbers go, 1: for those who come back
  const post = (R, r0, side, art, w, h, z, more = 0.75) => { for (const m of MOVE) { const r = r0 + m; if (r <= R.from + 2 || r >= R.to - 2) continue; const [x, y] = spot(R, r, side * (R.g[r] + R.w[r] / 2 + more + w / 2)); if (!ok(x, y)) continue; out.push({ art: NO[art], x, y, foot: [[x, y]], z, a: Math.atan2(R.ty[r], R.tx[r]) + (side < 0 ? Math.PI : 0), w, h }); return true; } return false; };
  const over = (R, r0, side, art) => { for (const m of MOVE) { const r = r0 + m, [x, y] = spot(R, r, side * (R.g[r] + R.w[r] / 2 + 1.15)), [bx, by] = spot(R, r, side * R.g[r]); if (!ok(x, y)) continue; out.push({ art: NO[art], x: bx, y: by, foot: [[x, y]], z: 6.95, a: Math.atan2(R.ty[r], R.tx[r]) + (side < 0 ? Math.PI : 0), w: 5.4, h: 2.7, arm: true }); return; } };
  const near = (R, X, Y) => { let b = 0, d = 1e18; for (let r = R.from; r <= R.to; r++) { const e = (R.x[r] - X) ** 2 + (R.y[r] - Y) ** 2; if (e < d) { d = e; b = r; } } return b; };
  const H = P.roads[0], chowk = near(H, 75, -6675); over(H, chowk + 130, -1, 'to_attariya'); over(H, H.to - 135, -1, 'attariya_cross'); over(H, H.to - 170, 1, 'to_dhangadhi'); over(H, chowk + 150, 1, 'chowk'); post(H, 3777 - 110, -1, 'airport', 2.6, 1.3, 2.9);
  for (let r = H.to; r > chowk; r -= 500) { const k = Math.round((H.to - r) / 500); if (k > 15 || !k) continue; for (const side of [-1, 1]) post(H, r, side, `km${k}`, 0.42, 0.52, 0.32, 0.55); }
  P.roads.forEach((R, ri) => { if (ri > 1 && ri < 4 || ri > 4) return; for (const side of [-1, 1]) { const T = side < 0 ? R.builtL : R.builtR;
    for (let r = R.from + 60 + (side > 0 ? 170 : 0), k = 0; r < R.to - 40; r += 230 + Math.floor(110 * hash(k + ri * 50, side + 5)), k++) { const town = T[r] > 60, v = hash(k * 7 + ri * 91, side + 9); post(R, r, side, v < 0.36 ? (town ? 'speed40' : 'speed60') : v < 0.52 ? 'walk' : v < 0.66 ? (town ? 'bus' : 'crossing') : v < 0.84 ? 'children' : 'crossing', 0.62, 0.62, 2.45); }
    // the big advertisements, turned a little to those who come
    for (let r = R.from + 95 + (side > 0 ? 60 : 0), k = 0; r < R.to - 60; r += 150 + Math.floor(120 * hash(k + ri * 40, side + 15)), k++) { if (T[r] < 25) { if (hash(k, 77) < 0.6) continue; } const art = Math.floor(hash(k * 3 + ri * 17, side + 21) * 7), w = 6, h = art === 4 || art === 5 ? 2.5 : 3; for (const [m, d] of [[0, 6.5], [4, 6.5], [-4, 6.5], [0, 9], [8, 7], [-8, 7], [0, 12], [12, 9]]) { const e = Math.min(R.to, Math.max(R.from, r + m)), [x, y] = spot(R, e, side * (R.g[e] + R.w[e] / 2 + d)), a = Math.atan2(R.ty[e], R.tx[e]) + (side < 0 ? Math.PI : 0) + side * -0.38, f = [-2.1, 2.1].map((u) => [x - Math.sin(a) * u, y + Math.cos(a) * u]); if (!f.every(([X, Y]) => ok(X, Y, 1.1)) || !clear(x, y, 3.3)) continue; out.push({ art: NO[`ad${art}`], x, y, foot: f, z: 5.6, a, w, h, big: true }); break; } } } });
  return out;
}
