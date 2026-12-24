// The growth test (step 5 of the engine plan): the game's own world set ten times one after another, 45 km of it, and driven past at 300 km/h with the
// game's own squares, picture shelf, near map, trees and stones. What stands on the graphics card must stay the same from the first kilometre to the last.
//   node tools/measure/grow.mjs [medium] [10]       (no graphics card needed: every byte that would go to one is counted; about a minute)
process.env.GAME ??= new URL('../..', import.meta.url).pathname.replace(/\/$/, ''); const ROOT = process.env.GAME, [, , level = 'medium', times = 10] = process.argv;
const { setup } = await import('./env.mjs'); setup({ query: `?adapt=off&fps=0&sound=off&q=${level}`, w: 1424, h: 695 }); const log = console.log; console.log = () => {}; await import(ROOT + '/main.js'); const g = globalThis.__g; console.log = log;
const { createSquares, SQUARES } = await import(ROOT + '/engine/squares.js'), { openFile } = await import(ROOT + '/engine/files.js'), { createNear } = await import(ROOT + '/engine/near.js'), { createSpots } = await import(ROOT + '/engine/spots.js');
const { THREE, renderer, camera, shelf, track } = g, S = SQUARES.size, W = 18, KMH = 300, index = JSON.parse(await (await import('node:fs/promises')).readFile(`${ROOT}/baked/bhaktapur/full/index.json`)), P = track.points;
if (W * S < Math.max(...P.map((p) => p.x)) - Math.min(...P.map((p) => p.x))) throw new Error('the copies would overlap');
// the squares, copy after copy to the east
const far = { size: S, dir: '', squares: [] }; for (let c = 0; c < +times; c++) for (const [i, j, b, r] of index.squares) far.squares.push([i + c * W, j, b, r]);
const kept = new Map(), read = (f) => kept.get(f) || kept.set(f, openFile(`${ROOT}/baked/bhaktapur/full/${f}`).catch(async () => openFile(new URL(`../../baked/bhaktapur/full/${f}`, import.meta.url).href))).get(f);
const open = async (f) => { const [i, j] = f.replace('.bin', '').split('_').map(Number); let c = 0; while (c < times && !index.squares.some(([a, b]) => a === i - c * W && b === j)) c++; const { value, bytes } = await read(`${i - c * W}_${j}.bin`), dx = c * W * S;
  return { bytes, value: { near: value.near, meshes: value.meshes.map((m) => ({ ...m, name: m.name, seq: m.seq + c * 1e5, i: m.i && m.i.slice(), a: Object.fromEntries(Object.entries(m.a).map(([k, q]) => { const d = q.d.slice(); if (k === 'position') for (let v = 0; v < d.length; v += 3) d[v] += dx; return [k, { ...q, d }]; })), ball: [m.ball[0] + dx, ...m.ball.slice(1)], box: [m.box[0] + dx, m.box[1], m.box[2], m.box[3] + dx, m.box[4], m.box[5]] })) } }; };
// a second world beside the game's: its own scene, the game's own materials
const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; const was = g.squares, sq = createSquares({ index: far, open, reach: SQUARES.reach }); for (const [kind, K] of was.kinds) scene.add(sq.use(kind, { material: K.material }));
g.scene.clear(); for (const q of was.list) q.live.forEach((m) => m.geometry.dispose()); const gl = renderer.getContext().S, bytes = () => [...gl.tex, ...gl.buf, ...(gl.rb || [])].reduce((s, t) => s + (t.bytes || 0), 0);
const near = createNear({ lib: shelf, squares: sq, size: S }); shelf.refining = true;
const start = P[0], at = (m) => { const L = track.length, c = Math.min(times - 1, Math.floor(m / L)), p = P[Math.floor(((m % L) / L) * P.length) % P.length]; return [p.x + c * W * S, p.y, p.heading]; };
await sq.first(start.x, start.y); sq.put(Infinity); const rt = new THREE.WebGLRenderTarget(64, 64); renderer.shadowMap.autoUpdate = false;
const draw = () => { scene.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); };
const V = KMH / 3.6, dt = 0.05, L = track.length * times, rows = []; let worst = 0, sum = 0, n = 0, late = 0, most = 0, biggest = 0; const t0 = performance.now();
for (let m = 0; m < L; m += V * dt) {
  const [x, y, h] = at(m), a = performance.now(); camera.position.set(x, 8, -y); camera.rotation.set(0, h - Math.PI / 2, 0); camera.updateMatrixWorld();
  sq.step(x, y); near.update(dt, x, y, V * Math.cos(h), V * Math.sin(h), 868, Math.tan(30 * Math.PI / 180)); const b0 = shelf.st.sent; shelf.flush(); biggest = Math.max(biggest, shelf.st.sent - b0); const w = performance.now() - a; sum += w; worst = Math.max(worst, w); n++;
  if (n % 6 === 0) { draw(); most = Math.max(most, bytes()); await new Promise((r) => setImmediate(r)); }
  if (n % 2 === 0) await new Promise((r) => setTimeout(r, 0));
  if (m % track.length > 1500) for (const q of sq.list) if (q.state !== 'shown' && q.d < 1000) late++;      // (the lap ends where it began: from one copy to the next is a jump of 4.6 km, which no car makes)
  if (n % Math.round(L / V / dt / 10) === 0) { draw(); rows.push([(m / 1000).toFixed(0), (bytes() / 1048576).toFixed(0), sq.list.filter((q) => q.state === 'shown').length, near.st.missing]); }
}
log(`${times} copies of the track, ${(L / 1000).toFixed(0)} km at ${KMH} km/h, ${level}`); for (const [km, mb, k, miss] of rows) log(`  km ${km.padStart(3)}: ${mb} MB on the card, ${k} squares open, ${miss} near pictures still coming`);
log(`the engine's own work: ${(sum / n).toFixed(2)} ms a frame, worst ${worst.toFixed(1)} ms; at most ${(biggest / 1e6).toFixed(1)} MB of pictures sent in a frame; squares missing within 1 km: ${late} times in ${n} frames; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
// the small things along the road, ten times as many of them: the same work a frame
const things = []; for (let c = 0; c < times; c++) for (let k = 0; k < P.length; k += 4) things.push([P[k].x + c * W * S + 5, P[k].y]); const one = createSpots(things.slice(0, things.length / times), (t) => t), all = createSpots(things, (t) => t);
const time = (s) => { const a = performance.now(); let q = 0; for (let k = 0; k < 4000; k++) q += s.near(things[(k * 7) % (things.length / times)][0], things[(k * 7) % (things.length / times)][1], 120).length; return [(performance.now() - a) / 4, q]; }; time(one); time(all); const [a1, q1] = time(one), [a2, q2] = time(all);
log(`things along the road: ${one.most(120)} at most round one place in the small world, ${all.most(120)} in the big one; ${a1.toFixed(1)} and ${a2.toFixed(1)} thousandths of a ms to find them (${q1 === q2 ? 'the same ones' : 'NOT the same ones'})`);
process.exit(0);
