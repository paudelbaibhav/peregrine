// The rock and wall kit's placed pieces (whole-map plan, step 6): boulder lines where the boundary plan (edges.js) puts
// boulders, the forest edge and the river's bank, from his scanned boulders (edges/rocks, tools/edges/make_rock_kit.py).
// Plain maths, no three.js, so the game (edgekitmat.js draws them) and the tests read the same pieces.
// The car still meets the boundary line itself (track.js); each boulder stands with its face toward the road on that
// line and the next one overlaps it, so the line you hit is always a stone you see, never a gap between two.
import { BOUNDARY_H, SETPIECES } from './edges.js';
import { locate, wallOf } from './track.js';
import { FORD_OPEN } from './road.js';

// per kind: the stones' height (times BOUNDARY_H), how much it varies, and what else stands in the line
export const KIT = {
  boulders: { scale: 1.0, vary: 0.35, logs: 0 },
  forest: { scale: 0.75, vary: 0.4, logs: 0.35 },      // smaller stones, fallen branches and bark at the forest's foot
  riverbank: { scale: 1.3, vary: 0.4, logs: 0.1 },      // big rounded stones above the water, a little driftwood
};
export const KIT_OVERLAP = 0.65;     // the next stone starts this share of the last one's length along the line
export const KIT_SINK = 0.18;        // share of a stone's height sunk into the ground (none sits on top of it)

const hash = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 2246822519) >>> 0; h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// track: makeTrack() with its plan; rocks: edges/rocks/rocks.json .rocks; height(x, y): the land (ground.js)
// Returns [{ model, x, y, z, yaw, sx, sy, sz, side, i }]: z = the stone's foot (m above sea level, already sunk),
// sx along its own length, sy across, sz up (scales of the model, which stands with its foot at 0).
export function placeKit(track, rocks, height) {
  const P = track.points, n = P.length, out = [];
  const boulders = Object.entries(rocks).filter(([, r]) => r.kind === 'boulder'), logs = Object.entries(rocks).filter(([, r]) => r.kind === 'log');
  if (!boulders.length) return out;
  for (const side of [1, -1]) {
    // walk along the boundary line itself, in the world (where the line swings out between plots it runs on a
    // diagonal, and the stones follow it there too), a stone every KIT_OVERLAP of the last one's length
    const B = P.map((q) => { const o = side > 0 ? q.wallL : q.wallR; return [q.x - Math.sin(q.heading) * side * o, q.y + Math.cos(q.heading) * side * o]; });
    let left = 0, k = 0;              // left: metres of line still to pass before the next stone
    for (let i = 0; i < n; i++) {
      const q = P[i];
      // (Dec 21, his call: no bridge, the car drives through the river) the barrier line across the water is a line
      // of big river boulders standing in the stream, nothing else, so no invisible wall in the river
      let rel = track.river ? i - track.river.i : 1e9; if (rel > n / 2) rel -= n; if (rel < -n / 2) rel += n;
      const kind = Math.abs(rel) <= FORD_OPEN.half + 1 ? 'riverbank' : side > 0 ? q.edgeL : q.edgeR, K = KIT[kind];
      if (kind === 'forest' && SETPIECES.some((sp) => sp.noStones && q.s >= sp.from && q.s < sp.to)) continue;   // (Dec 21: the jungle's trees are its edge, no stones)
      if (!K) { left = 0; continue; }
      const a = B[i], b = B[(i + 1) % n], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 1e-6) continue;
      const tx = (b[0] - a[0]) / seg, ty = (b[1] - a[1]) / seg;
      // away from the road: the line's normal on the side away from the centre line
      let ox = ty, oy = -tx; if ((ox * -Math.sin(q.heading) + oy * Math.cos(q.heading)) * side < 0) { ox = -ox; oy = -oy; }
      let at = left;
      while (at < seg) {
        k++;
        const r1 = hash(k, side > 0 ? 11 : 29), r2 = hash(k, side > 0 ? 13 : 31), r3 = hash(k, side > 0 ? 17 : 37), r4 = hash(k, 41 + side);
        const [name, rk] = boulders[Math.floor(r1 * boulders.length)];
        const H = (side > 0 ? q.wallHL : q.wallHR) || BOUNDARY_H[kind] || 1.2;
        const want = H * K.scale * (1 - K.vary / 2 + K.vary * r2);            // the stone's height out of the ground
        const sz = want / (rk.size[2] * (1 - KIT_SINK));
        const sc = sz * (0.85 + 0.3 * r3);                                     // a little wider or narrower than tall
        // its long side along the line (models are longer in x or y; turned a quarter if y is longer)
        const longX = rk.size[0] >= rk.size[1], len = (longX ? rk.size[0] : rk.size[1]) * sc, dep = (longX ? rk.size[1] : rk.size[0]) * sc;
        const lx = a[0] + tx * at, ly = a[1] + ty * at;                        // the spot on the line
        let x = lx + ox * dep * 0.45, y = ly + oy * dep * 0.45;                // the stone's middle, its face on the line
        // where the line turns sharply (a corner between plots), keep the middle behind the line where the car meets it
        // (on the inside of a tight bend the car meets the line of the point across the bend, so push the stone
        // straight out from that point's line)
        for (let tries = 0; tries < 8; tries++) {
          const L = locate(track, x, y, i), qa = P[L.a], past = Math.abs(L.d) - wallOf(qa, side);
          if (past > dep * 0.2 && Math.sign(L.d) === side) break;
          const push = dep * 0.2 - past + 0.05;
          x += -Math.sin(qa.heading) * side * push; y += Math.cos(qa.heading) * side * push;
        }
        const yaw = Math.atan2(ty, tx) + (longX ? 0 : Math.PI / 2) + (r4 < 0.5 ? Math.PI : 0) + (r4 - 0.5) * 0.5;
        const z = height(x, y) - want * KIT_SINK / (1 - KIT_SINK);
        out.push({ model: name, x, y, z, yaw, sx: sc, sy: sc * (0.9 + 0.2 * r2), sz, side, i });
        // a fallen branch or piece of bark against the stones now and then (forest edge, river bank): flat on the
        // ground in front of them, low enough to drive over
        if (logs.length && K.logs && hash(k, 53) < K.logs) {
          const [ln, lr] = logs[Math.floor(hash(k, 59) * logs.length)], ls = 1.2 + 1.2 * hash(k, 61), back = lr.size[1] * ls * 0.4;
          const gx = lx - ox * back, gy = ly - oy * back;
          out.push({ model: ln, x: gx, y: gy, z: height(gx, gy) - 0.02, yaw: Math.atan2(ty, tx) + (hash(k, 67) - 0.5) * 0.9, sx: ls, sy: ls, sz: ls, side, i });
        }
        at += len * KIT_OVERLAP;
      }
      left = at - seg;
    }
  }
  return out;
}
