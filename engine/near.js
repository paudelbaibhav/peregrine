// Which pictures lie right before the eye: told from a map made ahead of time (tools/bake/near.mjs), 2 x 2 m a point, that comes with each square of the
// world (engine/squares.js). A picture is wanted at its full size (engine/library.js, the sharp set) only where the screen can show it: within
//   its tile's length x the screen's height / (1024 x 2 tan(half the view)), about 3 to 8 m on a 1080 screen
// and it is asked for before one gets there: where the camera will be in one and two seconds counts too.
import { SHELF } from './library.js';

export const NEAR = { cell: 2, high: 1.2, ahead: [0, 1, 2], every: 0.2, most: 16 };      // m; m, the eye is never nearer to the ground; s; s between two looks; m: further than this no surface shows its finest size
const BITS = 32;
// marks: a square's points, `words` numbers of 32 bits each: bit k says that picture `names[k]` lies there
export function pack(names, size, sets) { const n = size / NEAR.cell, words = Math.ceil(names.length / BITS), at = new Uint32Array(n * n * words); sets.forEach((s, i) => { if (s) for (const k of s) at[i * words + (k >> 5)] |= 1 << (k & 31); }); at.step = words; return { names, at, words, n }; }

export function createNear({ lib, squares, size }) {
  const st = { wanted: 0, missing: 0 }, best = new Map(); let wait = 0;
  const here = (x, y, late, k, all = false) => {        // every picture within reach of (x, y): how far it is against how near it must be to show its finest size
    const c = NEAR.cell, most = all ? 2 * NEAR.most : NEAR.most, r = Math.ceil(most / c), ci = Math.floor(x / c), cj = Math.floor(y / c), n = size / c;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      const dx = Math.max(i * c - x, 0, x - (i + 1) * c), dy = Math.max(j * c - y, 0, y - (j + 1) * c), d = Math.sqrt(dx * dx + dy * dy + NEAR.high * NEAR.high); if (d > most) continue;
      const q = squares.of(Math.floor(i / n), Math.floor(j / n)), m = q && q.near; if (!m) continue;
      const o = ((j - Math.floor(j / n) * n) * n + (i - Math.floor(i / n) * n)) * m.words;
      for (let w = 0; w < m.words; w++) { let b = m.at[o + w]; while (b) { const low = b & -b, bit = 31 - Math.clz32(low); b ^= low; const p = lib.byPath.get(m.names[w * 32 + bit]); if (!p || !p.fine && !all) continue;
        const D = p.tile * k, rank = d / D + late; if (d < D && !(best.get(p.id) <= rank)) best.set(p.id, rank); } }
    }
  };
  // at the start: what must be there in full, and what at 1024 (twice as far off, any picture)
  const order = () => [...best].sort((a, b) => a[1] - b[1]).map((e) => e[0]), scale = (tall, half) => SHELF.margin * tall / (2048 * half);
  return { st,
    open(spots, tall, half) { const k = scale(tall, half); best.clear(); if (lib.sharp) for (const [x, y] of spots) here(x, y, 0, k); const L = order(); best.clear(); for (const [x, y] of spots) here(x, y, 0, 2 * k, true); return [L, order()]; },
    // camera at (x, y) going (vx, vy) m/s; tall: the picture's height in points, half: tan of half the view's angle
    update(dt, x, y, vx, vy, tall, half) {
      if (!lib.sharp || (wait -= dt) > 0) return null; wait = NEAR.every; best.clear(); const k = scale(tall, half);
      for (const t of NEAR.ahead) here(x + vx * t, y + vy * t, t * 0.35, k);
      const L = order(); st.wanted = L.length; st.missing = L.slice(0, lib.sharp).filter((id) => lib.pics[id].at.y < 0).length; lib.want(L); if (!lib.done && lib.refining) { best.clear(); here(x + vx, y + vy, 0, 2 * k, true); lib.soon = order(); } return L;
    } };
}
