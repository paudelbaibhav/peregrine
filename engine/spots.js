// Many small things spread over a map (stones, ferns, posts, pots): asked for by place, so that a map ten times as big costs a frame no more than this one.
//   s = createSpots(list, (thing) => [x, y]); s.near(x, y, reach) -> their numbers in the list, in its order, all those within reach and a few just past it
const KEY = (i, j) => i * 65536 + j;
export function createSpots(list, at, cell = 48) {
  const cells = new Map(); list.forEach((t, k) => { const [x, y] = at(t, k), key = KEY(Math.floor(x / cell), Math.floor(y / cell)); (cells.get(key) || cells.set(key, []).get(key)).push(k); });
  const out = [];
  return { cells: cells.size,
    near(x, y, reach) {
      out.length = 0; const a = Math.floor((x - reach) / cell), b = Math.floor((x + reach) / cell), c = Math.floor((y - reach) / cell), d = Math.floor((y + reach) / cell);
      if ((b - a + 1) * (d - c + 1) >= cells.size) { for (const L of cells.values()) for (const k of L) out.push(k); } else for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const L = cells.get(KEY(i, j)); if (L) for (const k of L) out.push(k); }
      return out.sort((p, q) => p - q); },
    // the most of them that can lie within reach of one place, whichever (a little more than it is): the room to keep for them on the graphics card. of: only those
    most(reach, of = () => true) { let best = 0; const n = new Map(); for (const [k, L] of cells) n.set(k, L.reduce((s, q) => s + (of(list[q], q) ? 1 : 0), 0)); const r = Math.ceil(reach / cell);
      for (const key of n.keys()) { const j = ((key % 65536) + 65536 + 32768) % 65536 - 32768, i = Math.round((key - j) / 65536); let s = 0; for (let u = i - r; u <= i + r; u++) for (let v = j - r; v <= j + r; v++) s += n.get(KEY(u, v)) || 0; best = Math.max(best, s); } return best; } };
}
