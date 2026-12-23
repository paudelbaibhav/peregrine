// Is everything the car can hit really drawn? Every 40 m of the road, looking all ways: each trunk and stone within REACH metres that stops the car (solids.js) must have
// a tree or a stone drawn at its spot. A level that shows less of the world may never hide one of these (scenery.js).
//   node tools/measure/solid.mjs [quality]
import { setup } from './env.mjs'; const Q = process.argv[2] || 'lite', REACH = 60; setup({ query: '?adapt=off&fps=0&q=' + Q, w: 1366, h: 768 });
process.on('unhandledRejection', (e) => { console.error('REJ', e); process.exit(1); }); const log = console.log; console.log = () => {}; await import('../../main.js'); const g = globalThis.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
const { THREE, veg, track, scene } = g, all = new THREE.Frustum(); for (const p of all.planes) { p.normal.set(0, 1, 0); p.constant = 1e9; } for (let i = 0; i < 12; i++) globalThis.__tick(1000 + 17 * i);
let asked = 0, missing = [], most = {}; const P = track.points, kinds = { trunk: 0, stone: 0 };
for (let s = 0; s < P.length; s += Math.max(1, Math.round(40 / (track.length / P.length)))) {
  const p = P[s]; for (let k = 0; k < 40; k++) veg.update(p.x, p.y, k === 0, null, 0.1); const grid = new Set(), key = (x, y) => Math.round(x) + ',' + Math.round(y);
  scene.traverse((o) => {
    if (!o.isInstancedMesh || !/^tree-/.test(o.name) || /grass|mirror|shadow/.test(o.name) || !o.visible) return; all.planes[0].constant = 1e9 + Math.random() * 1e6;
    if (o.isCopies && !o.intersectsFrustum(all)) return; const m = o.instanceMatrix.array; most[o.name] = Math.max(most[o.name] || 0, o.count);
    for (let i = 0; i < o.count; i++) if (Math.abs(m[16 * i + 12] - p.x) < REACH + 5 && Math.abs(m[16 * i + 14] + p.y) < REACH + 5) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) grid.add(key(m[16 * i + 12] + a, -m[16 * i + 14] + b));
  });
  for (const c of track.solids(p.x, p.y, REACH)) if (c.what === 'trunk' || c.what === 'stone') { asked++; kinds[c.what]++; if (!grid.has(key(c.x, c.y))) missing.push(`${c.what} at ${c.x.toFixed(0)}, ${c.y.toFixed(0)}, ${Math.hypot(c.x - p.x, c.y - p.y).toFixed(0)} m from the road at ${Math.round(p.s)}`); }
}
log(`${missing.length ? 'FAIL' : 'PASS'}  ${Q}: every trunk and stone the car can hit is drawn: ${kinds.trunk} trunks and ${kinds.stone} stones looked at, ${missing.length} not drawn${missing.length ? '\n   ' + missing.slice(0, 8).join('\n   ') : ''}`);
if (process.env.ROOM) log(Object.entries(most).sort((a, b) => b[1] - a[1]).slice(0, 30).map((x) => x.join(' ')).join(', ')); process.exit(missing.length ? 1 : 0);
