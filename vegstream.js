// Layer 4, how trees and stones are streamed round the camera (Dec 20 fix: "trees don't render fast enough").
// Pure logic, no three.js, so the browser and the tests share it. vegetation.js draws what this fills in.
//
// What was wrong before (see game-map/next-layers/4_TREE_LOADING.md):
//  1. a flat tree card only turned into a full tree when the camera crossed into the next 48 m cell, with no
//     fade, so cards came within ~43 m before they popped into full trees;
//  2. at every cell crossing every tree and stone buffer was emptied and refilled and all new cells were worked
//     out in that one frame: a 10-30 ms stutter about every 1.7 s at 100 km/h;
//  3. every full tree was drawn (and drawn again into both sun shadow cascades) in all directions.
//
// Now:
//  - new cells are worked out a few per frame, nearest first, within a small time budget (a cell the car is
//    about to need is always done at once);
//  - trees are split once every STEP metres of travel into a FAR set (flat cards, rebuilt then) and a small
//    set round the camera that is checked every frame by its real distance: a tree coming inside NEAR turns from
//    card into full tree, and back when it leaves past NEAR + HYST, dissolving over FADE_T seconds (a screen
//    dither, no pop). Timed rather than by distance, so a tree never stays half-dissolved when the car is slow
//    or stopped (the eyes saw the dither pattern on standing trees with a distance band);
//  - full trees outside the view are skipped, unless the shadow they throw (worked out from the sun's height
//    and the tree's own height) falls into the view; only full trees within SHADOW_R cast sun shadows;
//  - cards thin out over the last FAR_FADE metres, so cells coming into range don't pop in either.
// Dec 23 (his freezes at speed, in slides and on quick turns): the split into far and near sets was made in one go, 70,000 trees
// and up to 7 MB for the graphics card in a single frame, and again on every frame that had worked out a new cell: 3 to 10 in a
// row at each cell crossing, 20 to 60 ms each. Now a new split is made beside the one that shows, a slice a frame (SLICES), and
// the two change places when it is whole; a new cell far off waits for the next split, since its trees are past their range still.
import { breathe, due } from './engine/breath.js';
import { CELL, cellTrees, cellRocks, cellPebbles } from './vegplace.js';
import { S as SCENE } from './scenery.js';
const T = SCENE.trees;            // (how far and how full, by quality level; the numbers below are Medium's and up)

export const NEAR = T.levels[2].at;    // 150:          // m, full trees inside this (as before the fix)
export const HYST = T.levels[2].hyst;  // 30:           // m, a full tree turns back into a card only past NEAR + HYST (no flicker on the line)
export const FADE_T = 0.8;        // s, how long a tree takes to dissolve from card to full tree or back
export const FADE = HYST;         // m, the band where a tree can be either
export const FAR = T.far;              // 880:           // m, no tree drawn past this (Dec 21: 650 -> 880, the hillsides stay wooded to the far ridge)
export const FAR_FADE = T.fade;        // 60:       // m, cards thin out over the last part of their range (short, so the woods keep their density)
export const STEP = 16;           // m of travel between rebuilds of the far set
export const SLICES = 12;         // frames a rebuild is spread over (at 220 km/h and 60 frames a second the car goes 12 m meanwhile)
export const DYN_R = NEAR + HYST + 84;  // m from the last rebuild: trees checked every frame (room to finish a dissolve)
// Detail levels (Dec 22, the optimization round; tools/vegetation/trees2/grow.py): the full tree, about half its leafy ends, a third
// of them, then the flat card past NEAR. A tree goes to a finer level at `at`, back to a coarser one `hyst` further out.
export const LEVELS = T.levels, CARD = LEVELS.length;      // (from Medium up: 32, 100 and 150 m)
export const SHADOW_R = T.shadow;      // 70:       // m, full trees nearer than this cast sun shadows (150 was tried on Dec 22: the hillsides went dark, which he turned down before)
export const SHADOW_KEEP = 12;    // m, full trees this close are always kept
export const SHADOW_MAX = 60;     // m, longest tree shadow looked for (a low sun)
export const ROCK_NEAR = SCENE.stones.near, ROCK_FAR = SCENE.stones.far, PEBBLE_R = SCENE.stones.pebbles;   // 120, 400, 60:   // m: full stones, light stones, pebbles
export const BUDGET_MS = T.ms;         // 1.5:     // ms per frame for working out new cells
export const JUMP = 200;          // m: a camera jump this big (a snapshot spot, a reset) works everything out at once

const now = () => (globalThis.performance ? performance.now() : Date.now());

// Which level a tree is heading for at distance d (0 the full tree ... CARD the flat card); between a level's two distances
// it keeps what it was.
export function target(d, was) {
  for (let l = 0; l < CARD; l++) if (d < LEVELS[l].at + (was <= l ? LEVELS[l].hyst : 0)) return l;
  return CARD;
}
// How much of a far card is drawn (thins out over the last FAR_FADE metres).
export function farShare(d) { return Math.max(0, Math.min(1, (FAR - d) / FAR_FADE)); }
// Low and Lite draw only a share of the trees far off, always the same ones, and those a little wider, so a wood keeps its weight. (None of them can be hit: the car is hundreds of metres away)
const THIN = T.thin < 1, WIDE = THIN ? 1 / Math.sqrt(T.thin) : 1;
export const leftOut = (d, x, y) => THIN && d > T.thinFrom && (((x * 7.13 + y * 3.77) % 1) + 1) % 1 > T.thin + (1 - T.thin) * Math.max(0, 1 - (d - T.thinFrom) / 60);

// variants: the tree list in the order of trees.json: [{ kind, scale, side, centerZ }]
// base: the scene's zero height (BASE). bufs: one per variant, each { far, card, full, half, low } with
// { mat: Float32Array(16 n), col: Float32Array(3 n), fade: Float32Array(2 n), max, count } (the instance buffers).
export function createStream({ world, seed = 1, variants, base, bufs, rocks = true }) {
  const byKind = {};
  variants.forEach((v, g) => (byKind[v.kind] ||= []).push(g));
  const layers = {
    trees: { radius: FAR, must: DYN_R + CELL, cache: new Map(), make: (i, j) => treeCell(i, j) },
    rocks: { radius: ROCK_FAR, must: ROCK_NEAR + CELL, cache: new Map(), make: (i, j) => cellRocks(world, i, j, seed) },
    pebbles: { radius: PEBBLE_R, must: PEBBLE_R + 10, cache: new Map(), make: (i, j) => cellPebbles(world, i, j, seed) },
  };
  if (!rocks) { delete layers.rocks; delete layers.pebbles; } else if (!PEBBLE_R) delete layers.pebbles;

  // A cell's trees, with everything the drawing needs worked out once: the instance matrix (turn round the
  // upright axis, uniform scale, position), the leaf colour, and a sphere round the crown for the view test.
  function treeCell(i, j) {
    const L = cellTrees(world, i, j, seed), n = L.length;
    const c = { n, g: new Uint16Array(n), x: new Float32Array(n), y: new Float32Array(n), hc: new Float32Array(n),
      r: new Float32Array(n), h: new Float32Array(n), share: new Float32Array(n), lev: new Uint8Array(n).fill(CARD), old: new Uint8Array(n).fill(CARD), fresh: true, mat: new Float32Array(16 * n), col: new Float32Array(3 * n) };
    for (let k = 0; k < n; k++) {
      const t = L[k], g = byKind[t.kind][t.v], v = variants[g], s0 = t.scale * (v.scale || 1), s = s0 * (t.sxz || 1), sy = s0 * (t.sy || 1);   // (species forms, vegplace.js)
      const co = Math.cos(t.yaw) * s, si = Math.sin(t.yaw) * s, py = t.z - base - 0.1;
      c.mat.set([co, 0, -si, 0, 0, sy, 0, 0, si, 0, co, 0, t.x, py, -t.y, 1], 16 * k);
      // each tree a little different in leaf colour (age, light, dust), fixed by its place
      const vr = ((Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % 1 + 1) % 1;
      const tn = t.tint || [1, 1, 1];
      const br = 0.74 + 0.42 * vr, hue = ((vr * 7.3) % 1) - 0.5, old = (vr * 31.7) % 1 > 0.93 ? 1.18 : 1;      // darker or lighter, bluer or yellower, now and then one with dry leaves
      c.col.set([br * (1 + 0.34 * hue) * old * tn[0], br * (1.02 + 0.10 * hue) * tn[1], br * (1 - 0.30 * hue) * tn[2]], 3 * k);
      c.g[k] = g; c.x[k] = t.x; c.y[k] = t.y;
      c.hc[k] = py + (v.centerZ || 5) * sy; c.r[k] = 0.5 * (v.side || 10) * Math.max(s, sy); c.h[k] = (v.height || 2 * (v.centerZ || 5)) * sy;
    }
    return c;
  }

  let lastCell = null, queue = [], p0 = null, camPrev = null;
  // the near trees: which cell and which of its trees, and where each stands, side by side in memory
  const nearSet = () => ({ n: 0, cell: [], k: new Uint16Array(0), at: new Float32Array(0) }); let dyn = nearSet(), spareSet = nearSet(), next = null;
  const st = { cellsMade: 0, mustMade: 0, rebuilt: false, rocksDirty: false, near: 0, far: 0, cards: 0, full: 0, half: 0, low: 0, culled: 0 };

  // the cells each layer wants round (x, y) that aren't worked out yet, nearest first
  function plan(x, y) {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    queue = [];
    for (const [name, Ly] of Object.entries(layers)) {
      const R = Math.ceil(Ly.radius / CELL) + 1;
      for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
        const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y);
        if (d > Ly.radius + CELL + (name === 'trees' ? STEP * 2 : 0)) continue;
        if (!Ly.cache.has(i + ',' + j)) queue.push({ name, i, j, d });
      }
      // forget cells well out of range (a margin, so driving along a cell edge doesn't redo them)
      for (const k of Ly.cache.keys()) {
        const [i, j] = k.split(',').map(Number);
        if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) > Ly.radius + 3 * CELL) Ly.cache.delete(k);
      }
    }
    queue.sort((a, b) => a.d - b.d);
  }

  // work out queued cells: the ones about to be needed always, the rest while the frame's budget lasts
  function work(x, y, force) {
    const t0 = now(); let madeTrees = false, madeRocks = false;
    st.cellsMade = 0; st.mustMade = 0;
    while (queue.length) {
      const q = queue[0], Ly = layers[q.name];
      const d = Math.hypot((q.i + 0.5) * CELL - x, (q.j + 0.5) * CELL - y);
      const must = d < Ly.must;
      if (!force && !must && now() - t0 > BUDGET_MS) break;
      queue.shift();
      const k = q.i + ',' + q.j;
      if (Ly.cache.has(k)) continue;
      Ly.cache.set(k, Ly.make(q.i, q.j));
      st.cellsMade++; if (must && !force) st.mustMade++;
      if (q.name === 'trees') madeTrees = true; else madeRocks = true;
    }
    return { madeTrees, madeRocks };
  }

  // Split the trees into the far cards and those to check every frame, from (x, y): begun here, carried on a slice a frame, shown
  // when it is whole. Each variant has two sets of far cards (and of the mirror's): `far` shows, `far2` is being filled.
  // Nearest first, both sets (Dec 22, the optimization round): the graphics card draws them in this order, and what a near
  // tree already covers it needn't work out again for the trees behind. The far cards by cell, the near trees by 3 m rings.
  const like = (B) => ({ ...B, mat: new Float32Array(B.mat.length), col: new Float32Array(B.col.length), fade: new Float32Array(B.fade.length), count: 0 });
  for (const b of bufs) { b.far2 ||= like(b.far); if (b.mirror) b.mirror2 ||= like(b.mirror); }
  function begin(x, y) {
    for (const b of bufs) { b.far2.count = 0; if (b.mirror2) b.mirror2.count = 0; }
    const cells = []; let all = 0;
    for (const [key, c] of layers.trees.cache) if (c.n) { const q = key.indexOf(','), i = +key.slice(0, q), j = +key.slice(q + 1), ex = (i + 0.5) * CELL - x, ey = (j + 0.5) * CELL - y; cells.push([Math.sqrt(ex * ex + ey * ey), c]); all += c.n; }
    cells.sort((a, b) => a[0] - b[0]);
    next = { x, y, cells, at: 0, k: 0, quota: Math.ceil(all / SLICES), far: 0, n: 0, cell: [], k_: [], ring: [], rings: new Uint32Array(Math.ceil(DYN_R / 3) + 2) };
  }
  // one slice; true when the split is whole
  function carryOn(all) {
    const N = next, { x, y } = N; let left = all ? Infinity : N.quota;
    while (N.at < N.cells.length && left > 0) {
      const c = N.cells[N.at][1]; let k = N.k;
      for (; k < c.n && left > 0; k++, left--) {
        const ex = c.x[k] - x, ey = c.y[k] - y, d = Math.sqrt(ex * ex + ey * ey);
        if (d >= FAR || leftOut(d, c.x[k], c.y[k])) continue;
        if (d < DYN_R) { const r = Math.floor(d / 3); N.cell.push(c); N.k_.push(k); N.ring.push(r); N.rings[r + 1]++; if (T.mirror && bufs[c.g[k]].mirror2) put(bufs[c.g[k]].mirror2, c, k, 0, 1); continue; }     // (mirror: the near trees as flat cards, for the car's reflection only: reflect.js)
        const B = bufs[c.g[k]].far2; if (put(B, c, k, 0, farShare(d))) { N.far++; if (THIN && d > T.thinFrom) { const o = 16 * (B.count - 1); B.mat[o] *= WIDE; B.mat[o + 2] *= WIDE; B.mat[o + 8] *= WIDE; B.mat[o + 10] *= WIDE; } }
      }
      if (k >= c.n) { N.at++; N.k = 0; } else N.k = k;
    }
    return N.at >= N.cells.length;
  }
  function show() {
    const N = next, S = spareSet, n = N.cell.length; next = null;
    if (S.k.length < n) { S.k = new Uint16Array(n + 4096); S.at = new Float32Array(2 * (n + 4096)); }
    for (let r = 1; r < N.rings.length; r++) N.rings[r] += N.rings[r - 1];
    S.cell.length = n; S.n = n; for (let a = 0; a < n; a++) { const o = N.rings[N.ring[a]]++, c = N.cell[a], k = N.k_[a]; S.cell[o] = c; S.k[o] = k; S.at[2 * o] = c.x[k]; S.at[2 * o + 1] = c.y[k]; }
    spareSet = dyn; dyn = S; spareSet.cell.length = 0; spareSet.n = 0;
    for (const b of bufs) { [b.far, b.far2] = [b.far2, b.far]; if (b.mirror) [b.mirror, b.mirror2] = [b.mirror2, b.mirror]; }
    st.far = N.far; st.rebuilt = true;
  }

  function put(B, c, k, fx, fy) {
    if (B.count >= B.max) return false;
    const m = B.count++;
    for (let n = 0, o = 16 * m, i = 16 * k; n < 16; n++) B.mat[o + n] = c.mat[i + n];
    for (let n = 0; n < 3; n++) B.col[3 * m + n] = c.col[3 * k + n];
    B.fade[2 * m] = fx; B.fade[2 * m + 1] = fy;
    return true;
  }

  // every frame: each tree near the camera by its real distance (full, dissolving, or card), skipping what's out of view
  // a full tree out of view still counts if its shadow reaches into the view: test the sphere round the middle of
  // the shadow on the ground. sun: { dx, dy } the plan direction the shadows fall, len: metres of shadow per metre of height
  function shadowInView(inView, sun, c, k) {
    if (!sun) return inView(c.x[k], c.y[k], c.hc[k], c.r[k] + SHADOW_MAX);
    const L = Math.min(SHADOW_MAX, c.h[k] * sun.len), hx = c.x[k] + sun.dx * L / 2, hy = c.y[k] + sun.dy * L / 2;
    return inView(hx, hy, c.hc[k] - c.h[k] / 2, L / 2 + c.r[k]);
  }

  // Each tree shows its level, or while it changes, two: the finer one where the screen pattern is below f, the coarser one
  // in the rest, f moving by dt / FADE_T a frame. A change under way is finished before the next one starts.
  const SETS = ['full', 'half', 'low', 'card'];
  function near(x, y, inView, sun, dt, snap) {
    for (const b of bufs) for (const n of SETS) b[n].count = 0;
    const seen = [0, 0, 0, 0]; let nNear = 0, culled = 0;
    const stepF = dt / FADE_T;
    const { cell, k: which, at } = dyn;
    for (let a = 0, q = 0; a < dyn.n; a++, q += 2) {
      const c = cell[a], k = which[a], B = bufs[c.g[k]], ex = at[q] - x, ey = at[q + 1] - y;
      const d = Math.sqrt(ex * ex + ey * ey);           // (not Math.hypot: it is many times slower, and this runs 25,000 times a frame)
      if (snap || c.fresh) { c.lev[k] = c.old[k] = target(d, CARD); c.share[k] = 1; }     // a jump, or a cell seen for the first time: the right state at once
      else if (c.share[k] < 1) { c.share[k] = Math.min(1, c.share[k] + stepF); if (c.share[k] === 1) c.old[k] = c.lev[k]; }
      else { const tg = target(d, c.lev[k]); if (tg !== c.lev[k]) { c.old[k] = c.lev[k]; c.lev[k] = tg; c.share[k] = Math.min(1, stepF); if (c.share[k] === 1) c.old[k] = tg; } }
      const l = c.lev[k], o = c.old[k], casts = d < SHADOW_R;
      if (inView && (d > SHADOW_KEEP || l === CARD) && !inView(c.x[k], c.y[k], c.hc[k], c.r[k] + 2) && !(casts && shadowInView(inView, sun, c, k))) { culled++; continue; }
      if (l === o) { if (put(B[SETS[l]], c, k, 0, 1)) { seen[l]++; if (l < CARD) nNear++; } continue; }
      const f = l < o ? c.share[k] : 1 - c.share[k], lo = Math.min(l, o), hi = Math.max(l, o);
      if (f > 0 && put(B[SETS[lo]], c, k, 0, f)) { seen[lo]++; nNear++; }
      if (f < 1 && put(B[SETS[hi]], c, k, f, 1)) seen[hi]++;
    }
    for (let a = 0; a < dyn.n; a++) cell[a].fresh = false;
    st.near = nNear; st.full = seen[0]; st.half = seen[1]; st.low = seen[2]; st.cards = seen[3]; st.culled = culled;
  }

  // one frame. inView(x, y, h, r): is that sphere (plan x, y; height h in the scene) in the camera's view; null = draw all.
  // sun: where the shadows fall (see shadowInView), so trees just out of view still throw theirs into it
  function frame(x, y, { force = false, inView = null, sun = null, dt = 1 / 60 } = {}) {
    const jump = !camPrev || Math.hypot(x - camPrev[0], y - camPrev[1]) > JUMP;
    camPrev = [x, y];
    force = force || jump;
    const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    const moved = key !== lastCell;
    if (moved || force) { lastCell = key; plan(x, y); }
    const { madeTrees, madeRocks } = work(x, y, force);
    st.rebuilt = false;
    if (force || !p0 || (st.mustMade && madeTrees)) { p0 = [x, y]; begin(x, y); carryOn(true); show(); }      // (at the start, after a jump: at once)
    else {
      if (!next && Math.hypot(x - p0[0], y - p0[1]) >= STEP) { p0 = [x, y]; begin(x, y); }
      if (next && carryOn(false)) show();
    }
    st.rocksDirty = !!layers.rocks && (force || moved || madeRocks);
    near(x, y, inView, sun, Math.min(0.1, Math.max(0, dt)), force);
    st.queued = queue.length;
    return st;
  }

  // before the first frame: every cell round (x, y), nearest first, with a breath now and then so that the page never stands still (engine/breath.js)
  async function first(x, y) {
    plan(x, y); while (queue.length) { const q = queue.shift(), Ly = layers[q.name], k = q.i + ',' + q.j; if (!Ly.cache.has(k)) Ly.cache.set(k, Ly.make(q.i, q.j)); if (due()) { await breathe(); } }
  }
  return { frame, first, stats: st, layers, cells: (name) => (layers[name] ? layers[name].cache : new Map()), get queue() { return queue; } };
}
