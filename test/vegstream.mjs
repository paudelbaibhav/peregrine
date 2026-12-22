// Tree loading checks (vegstream.js, the Dec 20 fix): the same trees as before, no tree popping between card and
// full tree, the work of new cells spread over frames, trees out of view skipped (but not their shadows), and only
// close trees casting shadows. Reads the terrain bake and the tree list; skips if either is missing.
//   node test/vegstream.mjs        (part of node test/all.mjs)
import { makeTrack } from '../track.js';
import { CELL, cellTrees } from '../vegplace.js';
import { createStream, NEAR, HYST, FADE_T, FAR, DYN_R, SHADOW_R, SHADOW_KEEP, LEVELS, CARD, target, farShare } from '../vegstream.js';
import { loadWorld } from './world.mjs';

let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };
const track = makeTrack();
const W = await loadWorld(track);
if (!W) { console.log('no terrain or tree list: skipped'); process.exit(0); }
const { world, man } = W;
const BASE = 1300;
const MAX = { far: 24000, card: 9000, full: 2000, half: 6000, low: 9000 };   // (as vegetation.js MAXN)
const FULL = ['full', 'half', 'low'], SETS = [...FULL, 'card'];              // the levels, finest first
const mk = (n) => ({ mat: new Float32Array(16 * n), col: new Float32Array(3 * n), fade: new Float32Array(2 * n), max: n, count: 0 });
const newBufs = () => man.variants.map(() => ({ far: mk(MAX.far), card: mk(MAX.card), full: mk(MAX.full), half: mk(MAX.half), low: mk(MAX.low) }));
const P = track.points, L = P[P.length - 1].s;
const at = (s) => P[Math.floor((((s % L) + L) % L) / L * P.length) % P.length];

// every instance in the buffers, as { x, y, fx, fy, set }
function drawn(bufs) {
  const out = [];
  bufs.forEach((b) => { for (const set of ['far', ...SETS]) { const B = b[set];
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

// 1. same trees: after a full load, every tree from the placement rules is drawn once, as a card or a full tree,
// and nothing else is drawn
{
  const p = at(3000), bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs, rocks: false });
  S.frame(p.x, p.y, { force: true });
  const T = truth(p.x, p.y), D = drawn(bufs), seen = new Map();
  for (const d of D) seen.set(key(d.x, d.y), (seen.get(key(d.x, d.y)) || 0) + 1);
  let missing = 0, wrongCount = 0;
  for (const t of T) { const n = seen.get(key(t.x, t.y)) || 0; if (!n) missing++; else if (n !== 1) wrongCount++; }
  const tkeys = new Set(T.map((t) => key(t.x, t.y)));
  const extra = D.filter((d) => !tkeys.has(key(d.x, d.y))).length;
  check('same trees as the placement rules (mountain, full load)', missing === 0 && wrongCount === 0 && extra === 0, `${T.length} trees, ${missing} missing, ${wrongCount} drawn the wrong number of times, ${extra} extra`);
}

// only the trees near the camera (checked every frame), keyed by place: { share: how much of it is not the flat card, dist, sets,
// lev: its level, half way between two while it changes, whole: its parts of the screen pattern meet exactly }
function nearDrawn(bufs, p) {
  const out = new Map();
  bufs.forEach((b) => { for (const set of SETS) { const B = b[set];
    for (let m = 0; m < B.count; m++) { const x = B.mat[16 * m + 12], y = -B.mat[16 * m + 14], k = key(x, y);
      const e = out.get(k) || { share: 0, dist: Math.hypot(x - p.x, y - p.y), sets: [], lev: 0, sum: 0, at: [] }, w = B.fade[2 * m + 1] - B.fade[2 * m];
      e.sets.push(set); if (set !== 'card') e.share += w; e.lev += w * SETS.indexOf(set); e.sum += w; e.at.push(B.fade[2 * m], B.fade[2 * m + 1]); out.set(k, e); } } });
  for (const e of out.values()) e.whole = Math.abs(e.sum - 1) < 1e-5 && Math.min(...e.at) === 0 && Math.max(...e.at) === 1 && (e.at.length === 2 || (e.at[1] === e.at[2] && SETS.indexOf(e.sets[0]) < SETS.indexOf(e.sets[1])));
  return out;
}

// 2-5. drive the lap at 108 and 220 km/h, 60 frames a second
for (const kmh of [108, 220]) {
  const bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs });
  const v = kmh / 3.6, frames = Math.round(L / v * 60), dt = 1 / 60, lag = v * FADE_T;
  let jumps = 0, cardTooClose = 0, fullTooFar = 0, missingNear = 0, worstCells = 0, mustFrames = 0, closeTooFar = 0, firstForced = false, setBad = 0, levJump = 0, coarse = 0;
  let prev = new Map();
  for (let f = 0; f <= frames; f++) {
    const p = at(f * v / 60);
    const st = S.frame(p.x, p.y, { dt });
    if (f === 0) { firstForced = st.cellsMade > 100; prev = nearDrawn(bufs, p); continue; }
    worstCells = Math.max(worstCells, st.cellsMade); if (st.mustMade) mustFrames++;
    const D = nearDrawn(bufs, p);
    for (const [k, e] of D) {
      const q = prev.get(k); if (q && Math.abs(e.share - q.share) > dt / FADE_T + 1e-5) jumps++;
      if (e.share < 0.5 && e.dist < NEAR - lag / 2 - 1 - v / 60) cardTooClose++;     // (a dissolve can start only on the next frame: one frame's way more)
      if (e.share > 0.5 && e.dist > NEAR + HYST + 1.5 * lag + 1) fullTooFar++;       // (it may first have to finish the dissolve it is in)
      if ((e.sets.includes('full') || e.sets.includes('half')) && e.dist >= LEVELS[1].at + LEVELS[1].hyst + 2 * lag + 1) closeTooFar++;
      if (!e.whole || e.sets.length > 2) setBad++;
      if (q && Math.abs(e.lev - q.lev) > 3 * dt / FADE_T + 1e-5) levJump++;
      if ((e.dist < LEVELS[0].at - 2 * lag - 1 && e.lev > 0) || (e.dist < LEVELS[1].at - 2 * lag - 1 && e.lev > 1)) coarse++;
    }
    prev = D;
    // far cards never come inside the trees checked every frame
    if (f % 200 === 0) {
      for (const b of bufs) for (let m = 0; m < b.far.count; m++) if (Math.hypot(b.far.mat[16 * m + 12] - p.x, -b.far.mat[16 * m + 14] - p.y) < NEAR + HYST + 10) cardTooClose++;
      for (const t of truth(p.x, p.y)) if (t.d < NEAR - lag - 1 && !(D.get(key(t.x, t.y))?.share === 1)) missingNear++;
    }
  }
  check(`${kmh} km/h: first frame works the whole area out at once`, firstForced);
  check(`${kmh} km/h: a tree changes between card and full tree by a dissolve, never a jump (${FADE_T} s)`, jumps === 0, `${jumps} jumps`);
  check(`${kmh} km/h: trees inside ${NEAR} m are full trees (allowing the dissolve time at this speed)`, cardTooClose === 0 && missingNear === 0, `${cardTooClose} cards too close, ${missingNear} full trees missing`);
  check(`${kmh} km/h: trees past ${NEAR + HYST} m go back to cards`, fullTooFar === 0, `${fullTooFar} too far`);
  check(`${kmh} km/h: a tree is one level or two that fill the pattern between them, so it never doubles up or shows a hole`, setBad === 0, `${setBad} off`);
  check(`${kmh} km/h: between detail levels too a tree only dissolves, never jumps`, levJump === 0, `${levJump} jumps`);
  check(`${kmh} km/h: close trees have their detail (level 0 inside ${LEVELS[0].at} m, 1 inside ${LEVELS[1].at} m, allowing two dissolves)`, coarse === 0, `${coarse} too coarse`);
  check(`${kmh} km/h: new cells spread over frames (what fits in 1.5 ms: at most 40 in one frame, none forced by need)`, worstCells <= 40 && mustFrames === 0, `worst ${worstCells} cells in a frame, ${mustFrames} frames forced`);
  check(`${kmh} km/h: only trees within ${LEVELS[1].at} m have the two fine levels (${LEVELS[1].hyst} m more on the way out)`, closeTooFar === 0, `${closeTooFar} too far`);
}

// stopping anywhere: within two dissolves (one under way, then the next) no tree is left half-dissolved (the eyes saw the dither on standing trees)
{
  const bufs = newBufs(), S = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs, rocks: false });
  let half = 0, spots = 0;
  for (let s = 0, f = 0; s < L; s += 1.5, f++) {           // drive at 90 km/h, stop for 1.7 s every 300 m
    const p = at(s); S.frame(p.x, p.y, { dt: 1 / 60 });
    if (f % 200 === 199) { for (let k = 0; k < 102; k++) S.frame(p.x, p.y, { dt: 1 / 60 }); spots++;
      for (const e of nearDrawn(bufs, p).values()) if (e.sets.length > 1) half++; }
  }
  check('stopped for 1.7 seconds: no tree left half-dissolved', half === 0 && spots > 5, `${half} half-dissolved at ${spots} stops`);
}

// 6. far cards thin out at the edge of their range; which way a tree heads
check('far cards thin out over the last part of their range', farShare(FAR - 1) < 0.02 && farShare(FAR - 200) === 1 && farShare(FAR + 10) === 0);
check('a tree heads for the level of its distance, and keeps what it was in the band between two', target(5, CARD) === 0 && target(NEAR - 1, CARD) === CARD - 1 && target(NEAR + HYST + 1, 0) === CARD && target(NEAR + 5, CARD - 1) === CARD - 1 && target(NEAR + 5, CARD) === CARD
  && LEVELS.every((L, l) => target(L.at + 1, l) === l && target(L.at + 1, l + 1) === l + 1 && target(L.at + L.hyst + 1, l) === l + 1));
check('trees checked every frame reach past the band by a full rebuild step and a dissolve at top speed', DYN_R > NEAR + HYST + 24 + 61 * FADE_T);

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
  const D = drawn(bufs).filter((d) => FULL.includes(d.set));
  const bufsAll = newBufs(), S2 = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs: bufsAll, rocks: false });
  S2.frame(p.x, p.y, { force: true });
  const all = drawn(bufsAll).filter((d) => FULL.includes(d.set));
  const behind = (d) => (d.x - p.x) * fx + (d.y - p.y) * fy < -30 && Math.abs(-(d.x - p.x) * fy + (d.y - p.y) * fx) < 20;   // well behind, near the road line
  const keyset = new Set(D.map((d) => key(d.x, d.y)));
  check('trees well behind the camera are skipped', D.filter(behind).length === 0 && all.filter(behind).length > 0, `${all.filter(behind).length} behind without the view test, ${D.filter(behind).length} with it`);
  check('fewer full trees drawn with the view test', D.length < all.length * 0.8, `${D.length} of ${all.length}`);
  // a tree just out of view on the sun side throws its shadow into the view: it stays (in the shadow-casting set)
  const sunSide = all.filter((d) => { const dist = Math.hypot(d.x - p.x, d.y - p.y), dx = d.x - p.x, dy = d.y - p.y;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy) / dist)));
    const side = -dx * fy + dy * fx;   // >0: left of the road
    return (d.set === 'full' || d.set === 'half') && dist > SHADOW_KEEP && dist < 45 && a > Math.PI / 3 + 0.25 && a < Math.PI / 2 && side < 0; });   // just out of view on the right; shadows fall left, into the view
  check('trees just out of view whose shadow falls into it are kept', sunSide.length === 0 || sunSide.every((d) => keyset.has(key(d.x, d.y))), `${sunSide.length} such trees`);
}

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
