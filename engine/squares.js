// The still world in squares (step 2 of the engine plan): the land, the road, its walls, the houses and farms stand in files of 256 x 256 m
// (tools/bake/bake.mjs), and only those within reach of the player are open. They come nearest first, are put on the graphics card a little a
// frame, and go again when they are left behind. So a map ten times as big takes no more memory and no longer to open than this one.
//
// How near is near: `reach` is further than anything on the ground can be told apart (the hills and mountains beyond are farworld.js'), so a square
// never comes or goes in sight. Nothing is drawn in a plainer form because of it.
import * as THREE from 'three';
import { openFile } from './files.js';

export const SQUARES = {
  size: 256,          // m, a square's side
  reach: 2600,        // m from the player to a square's nearest side: open
  keep: 256,          // m further before it is let go (so driving along the edge of one opens nothing twice)
  jobs: 4,            // files opened at the same time
  bytes: 1.5e6,       // sent to the graphics card in a frame at the most while driving (a bigger piece goes alone)
};
const NONE = { Float32Array: new Float32Array(0), Uint32Array: new Uint32Array(0), Uint16Array: new Uint16Array(0), Uint8Array: new Uint8Array(0), Int8Array: new Int8Array(0), Int16Array: new Int16Array(0) };
function drop() { this.array = NONE[this.array.constructor.name] || this.array; }      // (it is on the card: the page's own copy is never read again)

// a piece's numbers as three.js holds them. The walls' paint on Low and Lite is in half-size numbers (slim.js), which look like whole ones in the file: three.js has to be
// told, or every wall reads the wrong picture (Dec 24: brick where the wood is, bare grey where the brick is)
export function attribute(a, card = false) {
  const b = new THREE.BufferAttribute(a.d, a.k, a.n); if (a.d instanceof Uint16Array && !a.n) b.isFloat16BufferAttribute = true; if (card) b.onUpload(drop); return b;
}

// index: { size, squares: [[i, j, bytes, raw bytes], ...], dir } (made.js); open: how a file is opened (the tests have their own)
export function createSquares({ index, open = openFile, reach = SQUARES.reach, card = !globalThis.PEREGRINE_KEEP, now = () => (globalThis.performance ? performance.now() : 0) }) {
  const S = index.size, kinds = new Map(), list = index.squares.map(([i, j, bytes, raw, at = null]) => ({ i, j, bytes, raw, file: `${index.dir}${at || `${i}_${j}`}.bin`, state: 'away', d: Infinity, value: null, todo: null, live: [], cost: 0 }));
  const st = { open: 0, shown: 0, bytes: 0, raw: 0, loads: 0, drops: 0, busy: 0, most: 0, failed: 0 }; let here = { x: 0, y: 0 }, waiting = [];
  const away = (q, x, y) => { const dx = Math.max(q.i * S - x, 0, x - (q.i + 1) * S), dy = Math.max(q.j * S - y, 0, y - (q.j + 1) * S); return Math.sqrt(dx * dx + dy * dy); };

  // what is painted with this material: kind is the name the pieces carry in the files. into: where they stand (a group of that name if left out);
  // each, gone: called with every piece as it comes and goes
  function use(kind, { material, into = null, name = kind, each = null, gone = null }) {
    let g = into; if (!g) { g = new THREE.Group(); g.name = name; g.matrixAutoUpdate = false; g.userData.paint = material; }
    kinds.set(kind, { material, group: g, each, gone }); return g;
  }
  function build(r) {
    const K = kinds.get(r.kind); if (!K) return null; const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(r.a)) { g.setAttribute(n, attribute(a, card)); }
    if (r.i) { const b = new THREE.BufferAttribute(r.i, 1); if (card) b.onUpload(drop); g.setIndex(b); }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(r.ball[0], r.ball[1], r.ball[2]), r.ball[3]); g.boundingBox = new THREE.Box3(new THREE.Vector3(...r.box.slice(0, 3)), new THREE.Vector3(...r.box.slice(3)));
    const m = new THREE.Mesh(g, K.material); m.name = r.name; m.castShadow = r.cast; m.receiveShadow = r.receive; m.renderOrder = r.order; m.visible = r.visible; Object.assign(m.userData, r.data);
    m.matrixAutoUpdate = false; m.frustumCulled = r.culled; m.userData.kind = r.kind; m.userData.seq = r.seq; return m;
  }
  function fetchOne(q) {
    q.state = 'coming'; st.busy++; st.loads++;
    return open(q.file).then(({ value, bytes }) => { st.busy--; st.bytes += bytes; if (q.state !== 'coming') return; q.value = value; q.near = value.near || null; q.todo = value.meshes.slice(); q.state = 'here'; waiting.push(q); },
      (e) => { st.busy--; st.failed++; q.state = 'away'; q.after = now() + 3000; console.warn('a square of the world did not come, it is asked for again:', e); });
  }
  function letGo(q) {
    if (q.state === 'coming') { q.state = 'away'; return; }
    for (const m of q.live) { const K = kinds.get(m.userData.kind); if (K.gone) K.gone(m); K.group.remove(m); m.geometry.dispose(); }
    if (q.state === 'shown') st.raw -= q.raw; q.live = []; q.value = q.todo = q.near = null; q.state = 'away'; st.drops++; const k = waiting.indexOf(q); if (k >= 0) waiting.splice(k, 1);
  }
  // which squares belong round (x, y): the ones left behind go, the nearest missing ones are asked for
  let lastX = Infinity, lastY = Infinity;
  function plan(x, y, r = reach) {
    here = { x, y }; for (const q of list) { q.d = away(q, x, y); if (q.d > r + SQUARES.keep && q.state !== 'away') letGo(q); }
    ask(r);
  }
  function ask(r = reach) {
    if (st.busy >= SQUARES.jobs) return; const t = now();
    const want = list.filter((q) => q.state === 'away' && q.d <= r && !(q.after > t)).sort((a, b) => a.d - b.d);
    for (const q of want) { if (st.busy >= SQUARES.jobs) break; fetchOne(q).then(() => ask(r)); }
  }
  // pieces of the squares that have come, into the scene: nearest first, at most `bytes` of them. added(mesh): the page's own finishing touches
  let fresh = [], added = null;
  function put(bytes = SQUARES.bytes) {
    for (const m of fresh) m.frustumCulled = m.userData.culled; fresh = [];
    if (!waiting.length) return 0; waiting.sort((a, b) => a.d - b.d); let left = bytes, n = 0;
    while (waiting.length && left > 0) {
      const q = waiting[0];
      while (q.todo.length) { const r = q.todo[0]; if (r.bytes > left && n) { left = 0; break; } q.todo.shift(); left -= r.bytes; n++; const m = build(r); if (!m) continue;
        const K = kinds.get(r.kind); q.live.push(m); insert(K.group, m); m.updateMatrixWorld(true); if (K.each) K.each(m); if (added) added(m);
        if (bytes < Infinity) { m.userData.culled = m.frustumCulled; m.frustumCulled = false; fresh.push(m); } }      // (drawn once wherever it stands, so that it goes to the card now and not in the middle of a turn)
      if (!q.todo.length) { waiting.shift(); q.state = 'shown'; q.value = q.todo = null; st.raw += q.raw; st.most = Math.max(st.most, st.raw); }
    }
    return n;
  }
  const insert = (g, m) => { const L = g.children; let k = L.length; while (k > 0 && L[k - 1].userData.seq > m.userData.seq) k--; if (k === L.length) g.add(m); else { g.add(m); L.pop(); L.splice(k, 0, m); } };      // (always in the same order, whichever came first)
  const byKey = new Map(list.map((q) => [q.i * 65536 + q.j, q]));
  return { use, plan, put, list, st, kinds, of: (i, j) => byKey.get(i * 65536 + j) || null, size: S, get here() { return here; }, set added(f) { added = f; },
    // every frame: the player at (x, y)
    step(x, y) { if (Math.hypot(x - lastX, y - lastY) > S / 8) { lastX = x; lastY = y; plan(x, y); } else if (st.busy < SQUARES.jobs) ask(); return put(); },
    // resolves when everything within r of (x, y) has come (not yet in the scene: put)
    async first(x, y, r = reach) { lastX = x; lastY = y; for (const q of list) q.d = away(q, x, y); const near = list.filter((q) => q.d <= r).sort((a, b) => a.d - b.d); let k = 0;
      const run = async () => { while (k < near.length) { const q = near[k++]; for (let t = 0; t < 3 && q.state === 'away'; t++) await fetchOne(q); } }; await Promise.all(Array.from({ length: SQUARES.jobs * 2 }, run)); if (near.some((q) => q.state === 'away')) throw new Error('Failed to fetch a square of the world'); } };
}
