// A province on the page (Dec 29): the real country, opened in pieces round the car. Nothing of it is made ahead: workers build each piece from the province's numbers when the car comes near
// (worker.js), it is put into the scene here, and taken away again when the car has gone on, so the memory stays the same however long the road is. Four things come and go:
//   the land      squares from 128 m (near) to 16 km (the horizon), each 32 x 32 fields
//   the streets   squares of 256 m: stone, kerbs, footpaths, painted lines; what stands along them
//   the houses    squares of 256 m, whole near the car and as plain shapes farther off
//   the paint     what the ground is made of at every spot, in three moving maps round the car (paint.js), and the light's map of what stands there (worldlight.js)
import * as THREE from 'three';
import { inflate, readLand, readHomes, readFar, KIND } from './data.js';
import { createLand } from './land.js';
import { loadPictures, createMaps, MAPS, groundPaint, streetPaint, markPaint, waterPaint } from './paint.js';
import { STREET, TILE } from './build.js';
import { loadCityPaint } from '../fillmesh.js';
import { createPlants } from './plants.js';
import { loadBoards, boardShape } from './boards.js';
import { wirePaint, wireShape } from './wires.js';
import { createField } from './field.js';
import { farLand } from './far.js';
import { PAINT_LITE } from '../scenery.js';
import { breathe } from '../engine/breath.js';
import { createDrawn } from './life.js';
import { loadSigns, signShape } from './signs.js';

// how far each thing is seen, m: whole houses, plain houses, the streets' stone, what stands along them; a square of land is cut in four when it is nearer than `cut` times its own size
export const REACH = { lite: { near: 90, far: 620, street: 700, along: 170, cut: 0.9 }, low: { near: 150, far: 900, street: 900, along: 240, cut: 1.1 }, medium: { near: 240, far: 1400, street: 1200, along: 340, cut: 1.3 }, high: { near: 340, far: 1900, street: 1500, along: 460, cut: 1.5 }, ultra: { near: 460, far: 2600, street: 1800, along: 620, cut: 1.8 } };
const ROOT = 8192, WIDE = 12000, now = () => performance.now();
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); };

export async function openProvince({ files, BASE, level = 'medium' }) {
  const [land, homes, far] = await Promise.all([get(files.land), get(files.homes), files.far ? get(files.far) : null]), P = readLand(await inflate(new Uint8Array(land))); if (far) P.far = readFar(await inflate(new Uint8Array(far))); await breathe(); const L = createLand(P); await breathe(); const H = readHomes(await inflate(new Uint8Array(homes)));
  const cores = navigator.hardwareConcurrency || 4, N = cores >= 8 ? 3 : cores >= 4 ? 2 : 1, crew = [], asked = new Map(), done = []; let turn = 0;
  for (let k = 0; k < N; k++) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module', name: `province ${k + 1}` }); w.busy = 0; w.onmessage = ({ data }) => { if (data.open) return; w.busy--; const a = asked.get(data.id); asked.delete(data.id); if (data.error) console.error('province', data.error); if (a) done.push([a, data.r]); pump(); }; w.onerror = (e) => console.error('province worker', e.message, e.filename, e.lineno); w.postMessage({ open: { land, homes, far, BASE } }); crew.push(w); }
  // ---- what is asked for: the most urgent first, two at a time for each worker
  let queue = []; const pump = () => { for (;;) { const w = crew.reduce((a, b) => (b.busy < a.busy ? b : a)); if (w.busy >= 2 || !queue.length) return; const a = queue.shift(); if (a.gone) continue; a.id = ++turn; a.sent = true; asked.set(a.id, a); w.busy++; w.postMessage({ id: a.id, job: a.job, args: a.args }); } };
  const ask = (job, args, rank, then) => { const a = { job, args, rank, then, sent: false, gone: false }; let i = queue.length; while (i > 0 && queue[i - 1].rank > rank) i--; queue.splice(i, 0, a); return a; }, drop = (a) => { if (a && !a.sent) a.gone = true; if (a) a.then = null; };
  const b = P.bounds; const bounds = Array.isArray(b) ? { minX: b[0], minY: b[1], maxX: b[2], maxY: b[3] } : b;
  return { P, L, homes: H, BASE, level, bounds, plants: createPlants(L, H), ask, drop, pump, queueLength: () => queue.length + asked.size + done.length, sort: () => { queue = queue.filter((a) => !a.gone).sort((a, b) => a.rank - b.rank); },
    // what has come back is put to use, `ms` at a time
    take(ms = 2) { const t0 = now(); let n = 0; while (done.length && (n === 0 || now() - t0 < ms)) { const [a, r] = done.shift(); if (a.then && r) a.then(r); n++; } return n; } };
}

// (once it is on the graphics card, the page's own copy goes: slim.js letGo)
const gone = function () { this.array = new this.array.constructor(0); };
const slim = (g) => { for (const a of [...Object.values(g.attributes), g.index]) if (a) a.onUpload(gone); };
const shape = (o, attrs) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nrm, 4, true)); for (const [n, a, s, norm] of attrs) g.setAttribute(n, new THREE.BufferAttribute(a, s, !!norm)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); return g; };
const CITY = (o) => [['aSkin', o.skin, 4], ['aTint4', o.tint, 4, true], ['aFac', o.fac, 2], ['aDim', o.dim, 2]];

// puts it on the scene. -> { step(x, y): every frame, first(x, y): all that is near, before the first picture }
export async function buildProvince(prov, { scene, renderer, track, light = null }) {
  const { P, L, homes, BASE, ask, drop, pump } = prov, R = REACH[prov.level] || REACH.medium, group = new THREE.Group(); group.name = 'province'; group.matrixAutoUpdate = false; scene.add(group);
  const [pictures, city, boards, signs, drawn] = await Promise.all([loadPictures(renderer), loadCityPaint(renderer), loadBoards(renderer), loadSigns(renderer), createDrawn({ scene: group, level: prov.level, BASE })]); const maps = createMaps(renderer), ground = groundPaint(pictures, maps), stone = streetPaint(pictures), marks = markPaint(pictures), wire = wirePaint(), water = waterPaint(); if (city.color) city.color.multiplyScalar(0.88);      // (walls under dust, as dark beside the road as the photos have them)
  const free = (m) => { group.remove(m); m.geometry.dispose(); }, stats = { tiles: 0, homes: 0, streets: 0, bytes: 0 };
  // a mesh of one piece, its corner at (ox, oy)
  function put(g, mat, name, ox, oy, box, cast = true) { const m = new THREE.Mesh(g, mat); m.name = name; m.position.set(ox, 0, -oy); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldAutoUpdate = false; if (box) { g.boundingBox = new THREE.Box3(new THREE.Vector3(box[0], box[4], -box[3]), new THREE.Vector3(box[2], box[5], -box[1])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); } else { g.computeBoundingBox(); g.computeBoundingSphere(); } slim(g); group.add(m); return m; }

  // ---------------------------------------------------------------- the land
  // squares of 8 km cover all that is nearer than 12 km; what is farther is one still picture of hills and mountains (far.js)
  const node = (x, y, size) => ({ x, y, size, mesh: null, ask: null, kids: null, seen: 0 }), top = new Map(); let roots = [], frame = 0; const range = P.far ? farLand(P.far, BASE, WIDE) : null; if (range) scene.add(range);
  function around(x, y) { for (let i = Math.floor((x - WIDE) / ROOT); i <= Math.floor((x + WIDE) / ROOT); i++) for (let j = Math.floor((y - WIDE) / ROOT); j <= Math.floor((y + WIDE) / ROOT); j++) { const k = `${i},${j}`; if (!top.has(k)) top.set(k, node(i * ROOT, j * ROOT, ROOT)); } for (const [k, q] of top) if (away(q, x, y) > WIDE + 1500 && !q.mesh && !q.ask && !q.kids) top.delete(k); roots = [...top.values()]; return roots.filter((q) => away(q, x, y) <= WIDE + 200); }
  const away = (q, x, y) => Math.hypot(Math.max(q.x - x, 0, x - q.x - q.size), Math.max(q.y - y, 0, y - q.y - q.size));
  const need = (q, x, y) => { q.seen = frame; if (q.mesh || q.ask) return; q.ask = ask('tile', { x: q.x, y: q.y, size: q.size }, away(q, x, y) / q.size * 100 + (q.size > 2000 ? -1e4 : 0), (r) => { q.ask = null; const m = put(shape(r, []), ground, q.size <= 256 ? 'pv-land' : 'pv-land-far', r.ox, r.oy, [0, 0, r.size, r.size, r.lo, r.hi], q.size <= 1024); m.userData.corner = null; m.visible = false; q.mesh = m; stats.tiles++; }); };
  const ready = (q) => (q.kids && q.split ? q.kids.every(ready) : !!q.mesh);
  function visit(q, x, y) {
    q.seen = frame; const cut = q.size > TILE.small && away(q, x, y) < q.size * R.cut * (q.split ? 1.12 : 1);
    if (cut) { if (!q.kids) { const s = q.size / 2; q.kids = [node(q.x, q.y, s), node(q.x + s, q.y, s), node(q.x, q.y + s, s), node(q.x + s, q.y + s, s)]; } q.split = true; for (const k of q.kids) visit(k, x, y); if (!q.kids.every((k) => k.ok)) { need(q, x, y); if (q.mesh) { q.ok = true; q.show = true; hide(q); return; } q.ok = false; q.show = false; return; } q.ok = true; q.show = false; return; }
    need(q, x, y); if (q.mesh) { q.ok = q.show = true; q.split = false; if (q.kids) hide(q); return; }
    if (q.split && q.kids && q.kids.every((k) => k.ok)) { for (const k of q.kids) keep(k); q.ok = true; q.show = false; } else { q.ok = false; q.show = false; } }
  const hide = (q) => { if (q.kids) for (const k of q.kids) { k.show = false; hide(k); } }, keep = (q) => { q.seen = frame; if (q.kids) q.kids.forEach(keep); };
  const sweep = (q) => { if (q.mesh) { const v = q.show && q.seen === frame; if (q.mesh.visible !== v) q.mesh.visible = v; if (frame - q.seen > 6 && !v) { free(q.mesh); q.mesh = null; stats.tiles--; } } if (q.ask && frame - q.seen > 6) { drop(q.ask); q.ask = null; } if (q.kids) { q.kids.forEach(sweep); if (frame - Math.max(...q.kids.map((k) => k.seen)) > 8 && q.kids.every((k) => !k.mesh && !k.ask && !k.kids)) q.kids = null; } };

  // ---------------------------------------------------------------- squares of 256 m: houses near and far, streets, what stands along them
  const layers = [], layer = (o) => { layers.push({ ...o, at: new Map() }); };
  const edge = (l, i, j, x, y) => { const a = l.x0 + i * 256, b = l.y0 + j * 256; return Math.hypot(Math.max(a - x, 0, x - a - 256), Math.max(b - y, 0, y - b - 256)); };
  const boxOf = (r) => [-30, -30, 286, 286, r.lo - 2, r.hi + 6];
  layer({ name: 'homes-far', x0: homes.x0, y0: homes.y0, reach: R.far, rank: 0.35, job: 'homes', args: { near: false }, make: (r) => (r.far ? [put(shape(r.far, CITY(r.far)), city, 'pv-houses-far', r.ox, r.oy, boxOf(r))] : []) });
  layer({ name: 'homes', x0: homes.x0, y0: homes.y0, reach: R.near, rank: 1, job: 'homes', args: { near: true }, make: (r) => { const o = []; if (r.near) o.push(put(shape(r.near, CITY(r.near)), city, 'pv-houses', r.ox, r.oy, boxOf(r))); if (r.signs) o.push(put(boardShape(r.signs), boards, 'pv-houses-boards', r.ox, r.oy, boxOf(r), false)); return o; } });
  layer({ name: 'streets', x0: 0, y0: 0, reach: R.street, rank: 0.7, job: 'street', args: {}, make: (r) => { const o = [], pv = (s) => shape(s, [['aPv', s.pv, 4]]); if (r.stone) o.push(put(pv(r.stone), stone, 'pv-road', r.ox, r.oy, null, false)); if (r.soil) o.push(put(shape(r.soil, []), ground, 'pv-verge', r.ox, r.oy, null, false)); if (r.marks) o.push(put(pv(r.marks), marks, 'pv-road-marks', r.ox, r.oy, null, false)); return o; } });
  layer({ name: 'along', x0: 0, y0: 0, reach: R.along, rank: 0.9, job: 'along', args: {}, make: (r, i, j) => { const o = []; if (r.solid) o.push(put(shape(r.solid, CITY(r.solid)), city, 'pv-along', r.ox, r.oy, null)); if (r.fence) o.push(put(shape(r.fence, CITY(r.fence)), city, 'pv-along-fence', r.ox, r.oy, null, false)); if (r.wires) o.push(put(wireShape(r.wires), wire, 'pv-along-wires', r.ox, r.oy, null, false)); if (track) track.province.standing(i, j, r.hits); if (r.signs) o.push(put(signShape(r.signs, signs.at), signs.material, 'pv-signs', r.ox, r.oy, null)); drawn.put(i * 4096 + j, r.life); return o; }, gone: (k) => drawn.drop(k) });
  layer({ name: 'water', x0: 0, y0: 0, reach: R.street * 1.3, rank: 0.8, job: 'water', args: {}, make: (r) => (r.water ? [put(shape(r.water, []), water, 'pv-water', r.ox, r.oy, null, false)] : []) });
  const byName = Object.fromEntries(layers.map((l) => [l.name, l]));
  function squares(l, x, y) {
    const i0 = Math.floor((x - l.x0 - l.reach) / 256), i1 = Math.floor((x - l.x0 + l.reach) / 256), j0 = Math.floor((y - l.y0 - l.reach) / 256), j1 = Math.floor((y - l.y0 + l.reach) / 256);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = edge(l, i, j, x, y); if (d > l.reach) continue; const k = i * 4096 + j; let q = l.at.get(k); if (q) { q.d = d; continue; } q = { i, j, d, meshes: null, ask: null }; l.at.set(k, q); q.ask = ask(l.job, { i, j, ...l.args }, d * l.rank + 40, (r) => { q.ask = null; q.meshes = l.make(r, i, j); fit(l, q); }); }
    for (const [k, q] of l.at) { q.d = edge(l, q.i, q.j, x, y); if (q.d > l.reach + 90) { drop(q.ask); if (q.meshes) q.meshes.forEach(free); if (l.gone) l.gone(k); l.at.delete(k); } }
  }
  // a square of houses shows whole or plain, never both, never neither
  const fit = (l, q) => { if (l.name !== 'homes' && l.name !== 'homes-far') return; const k = q.i * 4096 + q.j, a = byName.homes.at.get(k), b = byName['homes-far'].at.get(k), near = !!(a && a.meshes); if (a && a.meshes) a.meshes.forEach((m) => { m.visible = near; }); if (b && b.meshes) b.meshes.forEach((m) => { m.visible = !near; }); };

  // ---------------------------------------------------------------- the paint: three rings of squares, 64 points each
  const C = MAPS.cell, per = maps.N / C, rings = MAPS.steps.map((s, k) => { maps.ring[k].z = 0; return { s, k, cell: C * s, have: new Map(), cx: NaN, cy: NaN, whole: false, left: 0 }; });
  function painted(r, x, y) {
    const i = Math.floor(x / r.cell + 0.5), j = Math.floor(y / r.cell + 0.5); if (i === r.cx && j === r.cy) return; if (Math.abs(i - r.cx) <= 1 && Math.abs(j - r.cy) <= 1 && r.whole && Math.abs(x / r.cell - r.cx) < 0.8 && Math.abs(y / r.cell - r.cy) < 0.8) return;
    const far = !(Math.abs(i - r.cx) <= 1 && Math.abs(j - r.cy) <= 1); r.cx = i; r.cy = j; r.whole = false; if (far) maps.ring[r.k].z = 0; const h = per / 2; r.left = 0;
    for (let a = i - h; a < i + h; a++) for (let b = j - h; b < j + h; b++) { const slot = (((a % per) + per) % per) * 64 + (((b % per) + per) % per), q = r.have.get(slot); if (q && q.a === a && q.b === b) { if (!q.ok) r.left++; continue; } if (q) drop(q.ask); const n = { a, b, ok: false }; r.have.set(slot, n); r.left++;
      n.ask = ask('paint', { x: a * r.cell, y: b * r.cell, n: C, step: r.s, high: r.k ? null : BASE }, [0, 160, -5e3][r.k] + Math.hypot((a + 0.5) * r.cell - x, (b + 0.5) * r.cell - y) / r.s * 0.5, (p) => { n.ask = null; if (r.have.get(slot) !== n) return; maps.put(r.k, a * C, b * C, C, p.A, p.B, p.H); n.ok = true; if (--r.left === 0) settle(r); }); }
    if (r.left === 0) settle(r); }
  const settle = (r) => { r.whole = true; const v = maps.ring[r.k]; v.x = r.cx * r.cell; v.y = r.cy * r.cell; v.z = (per / 2 - 1) * r.cell; };

  // ---------------------------------------------------------------- the light's map: 2 km round the car, built again a little ahead of it
  const LM = { n: PAINT_LITE ? 768 : 1024, x: NaN, y: NaN, ask: null, light: null, map: null };
  function shade(x, y, now_ = false) { const w = LM.n * 2, cx = Math.round(x / 128) * 128, cy = Math.round(y / 128) * 128; if (LM.ask || (Math.abs(cx - LM.x) < 300 && Math.abs(cy - LM.y) < 300)) return; LM.ask = ask('light', { x: cx - w / 2, y: cy - w / 2, n: LM.n }, now_ ? -1e3 : 60, (m) => { LM.ask = null; LM.x = cx; LM.y = cy; LM.map = m; if (LM.light) LM.light.move(m); }); }

  const field = await createField({ renderer, scene, maps, height: globalThis.__ground = (x, y) => L.height(x, y) - BASE });
  let last = [NaN, NaN]; function plan(x, y) { frame++; for (const q of around(x, y)) visit(q, x, y); roots.forEach(sweep); for (const l of layers) squares(l, x, y); for (const r of rings) painted(r, x, y); shade(x, y); prov.sort(); pump(); }
  let still = 0; function step(x, y, ms = 2.5) { drawn.step(x, y); const n = prov.take(ms); if (n || Math.hypot(x - last[0], y - last[1]) > 6 || ++still > 20) { still = 0; last = [x, y]; plan(x, y); } }
  async function first(x, y) { for (;;) { plan(x, y); last = [x, y]; if (!prov.queueLength()) break; prov.take(20); await new Promise((r) => setTimeout(r, 4)); } plan(x, y); }
  // (for pictures: is everything there that is seen from here?)
  function settled(x, y) { drawn.step(x, y); if (!prov.queueLength()) { const n = [last[0], last[1]]; plan(x, y); last = [x, y]; if (!prov.queueLength() && n[0] === x && n[1] === y) return true; } prov.take(40); pump(); return false; }
  return { group, step, first, settled, stats, maps, LM, field, drawn, layers: byName, materials: { ground, stone, marks, city, boards, wire }, range,
    // for what hides behind the houses (skyline.js)
    blocks() { const o = []; for (let i = 0; i < homes.nx; i++) for (let j = 0; j < homes.ny; j++) for (const h of homes.square(i, j)) if (h.floors > 1 && h.kind !== KIND.frame) { const c = Math.cos(h.a), s = Math.sin(h.a); o.push({ x: h.x + c * h.d / 2, y: h.y + s * h.d / 2, nx: -c, ny: -s, width: h.w, depth: h.d, top: L.base(h.x, h.y) - BASE + 3 * h.floors - 1 }); } return o; } };
}
