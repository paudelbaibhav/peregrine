// Tree loading checks (vegstream.js, the Dec 20 fix): the same trees as before, no tree popping between card and
// full tree, the work of new cells spread over frames, trees out of view skipped (but not their shadows), and only
// close trees casting shadows. Reads the terrain bake and the tree list; skips if either is missing.
//   node test/vegstream.mjs        (part of node test/all.mjs)
import { makeTrack } from '../track.js';
import { CELL, cellTrees } from '../vegplace.js';
import { createStream, NEAR, FADE, FAR, DYN_R, SHADOW_R, SHADOW_KEEP, fullShare, farShare } from '../vegstream.js';
import { loadWorld } from './world.mjs';

let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };
const track = makeTrack();
const W = await loadWorld(track);
if (!W) { console.log('no terrain or tree list: skipped'); process.exit(0); }
const { world, man } = W;
const BASE = 1300;
const MAX = { far: 6000, card: 1200, close: 600, mid: 900 };
const mk = (n) => ({ mat: new Float32Array(16 * n), col: new Float32Array(3 * n), fade: new Float32Array(2 * n), max: n, count: 0 });
const newBufs = () => man.variants.map(() => ({ far: mk(MAX.far), card: mk(MAX.card), close: mk(MAX.close), mid: mk(MAX.mid) }));
const P = track.points, L = P[P.length - 1].s;
const at = (s) => P[Math.floor((((s % L) + L) % L) / L * P.length) % P.length];

// every instance in the buffers, as { x, y, fx, fy, set }
function drawn(bufs) {
  const out = [];
  bufs.forEach((b) => { for (const set of ['far', 'card', 'close', 'mid']) { const B = b[set];
    for (let m = 0; m < B.count; m++) out.push({ x: B.mat[16 * m + 12], y: -B.mat[16 * m + 14], fx: B.fade[2 * m], fy: B.fade[2 * m + 1], set }); } });
  return out;
}
// every tree within FAR of (x, y), straight from the placement rules
function truth(x, y) {
  const R = Math.ceil(FAR / CELL) + 1, ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), out = [];
  for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++)
    for (const t of cellTrees(world, i, j, man.seed || 1)) { const d = Math.hypot(t.x - x, t.y - y); if (d < FAR) out.push({ ...t, d }); }
  return out;
}
const key = (x, y) => Math.fround(x) + ',' + Math.fround(y);   // positions go through the float32 instance buffers

// 1. same trees: after a full load, every tree from the placement rules is drawn, once as a card or a full tree
// (twice only in the dissolve band, where it's both), and nothing else is drawn
{
  const p = at(3000), bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs, rocks: false });
  S.frame(p.x, p.y, { force: true });
  const T = truth(p.x, p.y), D = drawn(bufs), seen = new Map();
  for (const d of D) seen.set(key(d.x, d.y), (seen.get(key(d.x, d.y)) || 0) + 1);
  let missing = 0, wrongCount = 0;
  for (const t of T) { const n = seen.get(key(t.x, t.y)) || 0; const band = t.d > NEAR && t.d < NEAR + FADE; if (!n) missing++; else if (n !== (band ? 2 : 1)) wrongCount++; }
  const tkeys = new Set(T.map((t) => key(t.x, t.y)));
  const extra = D.filter((d) => !tkeys.has(key(d.x, d.y))).length;
  check('same trees as the placement rules (mountain, full load)', missing === 0 && wrongCount === 0 && extra === 0, `${T.length} trees, ${missing} missing, ${wrongCount} drawn the wrong number of times, ${extra} extra`);
}

// 2-5. drive the lap at 108 and 220 km/h, 60 frames a second, looking ahead along the road
for (const kmh of [108, 220]) {
  const bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs });
  const v = kmh / 3.6, frames = Math.round(L / v * 60);
  let shareBad = 0, cardTooClose = 0, missingNear = 0, worstCells = 0, mustFrames = 0, closeTooFar = 0, firstForced = false;
  let maxQueue = 0;
  for (let f = 0; f <= frames; f++) {
    const p = at(f * v / 60);
    const st = S.frame(p.x, p.y);
    if (f === 0) { firstForced = st.cellsMade > 100; continue; }
    worstCells = Math.max(worstCells, st.cellsMade); if (st.mustMade) mustFrames++;
    maxQueue = Math.max(maxQueue, st.queued);
    if (f % 20) continue;                     // the slow checks every 20th frame
    const D = drawn(bufs);
    for (const d of D) {
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (d.set === 'close' || d.set === 'mid') { if (Math.abs(d.fx - fullShare(dist)) > 1e-4 || d.fy !== 1) shareBad++; if (d.set === 'close' && dist >= SHADOW_R) closeTooFar++; }
      if (d.set === 'card') { if (Math.abs(d.fx - fullShare(dist)) > 1e-4) shareBad++; }
      if ((d.set === 'card' || d.set === 'far') && dist < NEAR) cardTooClose++;
    }
    // every tree that should be a full tree right now is one (no cell missing near the car)
    const full = new Set(D.filter((d) => d.set === 'close' || d.set === 'mid').map((d) => key(d.x, d.y)));
    if (f % 200 === 0) for (const t of truth(p.x, p.y)) if (t.d < NEAR && !full.has(key(t.x, t.y))) missingNear++;
  }
  check(`${kmh} km/h: first frame works the whole area out at once`, firstForced);
  check(`${kmh} km/h: full share follows the real distance every frame (dissolve, never a jump)`, shareBad === 0, `${shareBad} off`);
  check(`${kmh} km/h: no card closer than NEAR (${NEAR} m)`, cardTooClose === 0, `${cardTooClose} found`);
  check(`${kmh} km/h: no full tree missing near the car`, missingNear === 0, `${missingNear} missing`);
  check(`${kmh} km/h: new cells spread over frames (at most 12 in one frame, none forced by need)`, worstCells <= 12 && mustFrames === 0, `worst ${worstCells} cells in a frame, ${mustFrames} frames forced`);
  check(`${kmh} km/h: only full trees within ${SHADOW_R} m cast shadows`, closeTooFar === 0, `${closeTooFar} too far`);
}

// 6. far cards thin out at the edge of their range; the dissolve band adds up to one tree
check('far cards thin out over the last part of their range', farShare(FAR - 1) < 0.02 && farShare(FAR - 200) === 1 && farShare(FAR + 10) === 0);
check('full share: 1 inside NEAR, 0 past the band, halfway in the middle', fullShare(NEAR - 1) === 1 && fullShare(NEAR + FADE + 1) === 0 && Math.abs(fullShare(NEAR + FADE / 2) - 0.5) < 1e-9);
check('trees checked every frame reach past the band by a full rebuild step', DYN_R > NEAR + FADE + 20);

// 7. out of view: looking along the road, trees behind the camera are skipped, but not those whose shadow falls into
// the view
{
  const p = at(3000), h = p.heading, fx = Math.cos(h), fy = Math.sin(h);
  // a simple view: 60 degrees either side of the road ahead (a sphere counts if any part of it is inside)
  const inView = (x, y, hh, r) => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d <= r) return true;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy) / d))) - Math.asin(Math.min(1, r / d)); return a < Math.PI / 3; };
  const sun = { dx: Math.cos(h + Math.PI / 2), dy: Math.sin(h + Math.PI / 2), len: 1.7 };   // shadows falling to the left of the road
  const bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs, rocks: false });
  S.frame(p.x, p.y, { force: true, inView, sun });
  const D = drawn(bufs).filter((d) => d.set === 'close' || d.set === 'mid');
  const bufsAll = newBufs(), S2 = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs: bufsAll, rocks: false });
  S2.frame(p.x, p.y, { force: true });
  const all = drawn(bufsAll).filter((d) => d.set === 'close' || d.set === 'mid');
  const behind = (d) => (d.x - p.x) * fx + (d.y - p.y) * fy < -30 && Math.abs(-(d.x - p.x) * fy + (d.y - p.y) * fx) < 20;   // well behind, near the road line
  const keyset = new Set(D.map((d) => key(d.x, d.y)));
  check('trees well behind the camera are skipped', D.filter(behind).length === 0 && all.filter(behind).length > 0, `${all.filter(behind).length} behind without the view test, ${D.filter(behind).length} with it`);
  check('fewer full trees drawn with the view test', D.length < all.length * 0.8, `${D.length} of ${all.length}`);
  // a tree just out of view on the sun side throws its shadow into the view: it stays (in the shadow-casting set)
  const sunSide = all.filter((d) => { const dist = Math.hypot(d.x - p.x, d.y - p.y), dx = d.x - p.x, dy = d.y - p.y;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy) / dist)));
    const side = -dx * fy + dy * fx;   // >0: left of the road
    return d.set === 'close' && dist > SHADOW_KEEP && dist < 45 && a > Math.PI / 3 + 0.25 && a < Math.PI / 2 && side < 0; });   // just out of view on the right; shadows fall left, into the view
  check('trees just out of view whose shadow falls into it are kept', sunSide.length === 0 || sunSide.every((d) => keyset.has(key(d.x, d.y))), `${sunSide.length} such trees`);
}

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
