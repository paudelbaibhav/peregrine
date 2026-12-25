// Every road past the lap (net.js, netside.js): driven with the real land, walls, houses and rivers, and looked at by the cameras.
// Run: node test/net.mjs (part of node test/all.mjs)
import fs from 'node:fs';
import { createCar, steerLock } from '../physics.js';
import { makeTrack, trackStep, standAt, locate, groundAt, SURFACES } from '../track.js';
import { spec } from './spec.mjs';
import { loadGroundNode } from '../ground.js';
import { planSide } from '../netside.js';
import { createCameras } from '../cameras.js';
import { solidAt } from '../camera.js';
import { TUNNEL } from '../net.js';
import { makeSolids } from '../solids.js';
import { loadWorld } from './world.mjs';
import { createWayfinder } from '../wayfind.js'; import { driveWay } from './waydriver.mjs';
import { hear, hearStep, makeHearing, makePlaces } from '../sound/signals.js';

let fails = 0; const check = (id, name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}. ${name}: ${detail}`); };
const track = makeTrack(), N = track.net; if (!N) { console.log('PASS  600. this world has no roads past its lap'); process.exit(0); }
const ground = await loadGroundNode(); track.ground = ground; track.side = planSide(track, []); N.blocks = track.side.blocks;
{ const W = await loadWorld(track); track.solids = makeSolids(W.world, W.man.seed); }      // (the trees and stones: a tunnel has a wood on its hill)
const heightAt = (x, y) => ground.height(x, y), T0 = performance.now(), DT = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the way along a road from point a to point b, in the left lane as Nepal drives
function lane(R, a, b, off) { const out = [], n = R.points.length, s = b > a ? 1 : -1; for (let i = a; s > 0 ? i <= b : i >= b; i += 2 * s) { const p = R.points[((i % n) + n) % n]; out.push([p.x - Math.sin(p.heading) * off * s, p.y + Math.cos(p.heading) * off * s]); } return out; }
const smoothWay = (W) => { let A = W; for (let k = 0; k < 6; k++) A = A.map((p, i) => (i && i < A.length - 1 ? [(A[i - 1][0] + p[0] * 2 + A[i + 1][0]) / 4, (A[i - 1][1] + p[1] * 2 + A[i + 1][1]) / 4] : p)); return A; };
// a careful driver: looks ahead along the way, slows for its bends
export function drive(W, vmax, each = null, a = 3.2) {
  const way = smoothWay(W), n = way.length, bend = way.map((p, i) => { const q = way[Math.min(n - 1, i + 4)], o = way[Math.max(0, i - 4)], d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; return Math.abs(wrap(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(p[1] - o[1], p[0] - o[0]))) / (d / 2); });
  const vt = bend.map((k) => Math.min(vmax, Math.sqrt(a / Math.max(k, 1e-4)))); for (let i = n - 2; i >= 0; i--) vt[i] = Math.min(vt[i], Math.sqrt(vt[i + 1] ** 2 + 2 * 3.5 * Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1])));
  const car = createCar(spec), st = { hint: -1 }; [car.x, car.y] = way[0]; car.yaw = Math.atan2(way[3][1] - way[0][1], way[3][0] - way[0][0]); let j = 0, t = 0, last = 0, z = null, step = 0, hits = 0, off = 0, where = '', hit = ''; const roads = [];
  while (j < n - 3 && t < 900) {
    const v = Math.hypot(car.vx, car.vy); let m = Infinity, jj = j; for (let i = j; i < Math.min(n, j + 24); i++) { const d = Math.hypot(way[i][0] - car.x, way[i][1] - car.y); if (d < m) { m = d; jj = i; } } if (jj > j) { j = jj; last = t; } if (t - last > 10) return { done: false, at: [car.x | 0, car.y | 0], t, hits, step, roads, off, where, hit };
    const look = 5 + 0.35 * v; let i = j; while (i < n - 1 && Math.hypot(way[i][0] - car.x, way[i][1] - car.y) < look) i++; const al = wrap(Math.atan2(way[i][1] - car.y, way[i][0] - car.x) - car.yaw), want = Math.atan2(2 * (spec.wheelbase || 2.6) * Math.sin(al), look) * 1.15;
    const u = { steer: Math.max(-1, Math.min(1, want / steerLock(spec, v))), throttle: v < vt[j] - 0.3 ? 0.7 : 0, brake: v > vt[j] + 0.8 ? 0.45 : 0, handbrake: false, clutch: false };
    trackStep(track, car, u, DT, st); t += DT; if (z != null && Math.abs(car.z - z) > step) { step = Math.abs(car.z - z); where = `${car.x | 0}, ${car.y | 0}`; } z = car.z;
    if (st.hitWall > 0.3 || st.hitSolid > 0.3) { if (!hits++) hit = `${car.x | 0}, ${car.y | 0}`; } off = Math.max(off, m); const name = st.road ? st.road.name : 'lap'; if (roads.at(-1) !== name) roads.push(name); if (each) each(car, st, t);
  }
  return { done: j >= n - 3, at: [car.x | 0, car.y | 0], t, hits, step, roads, off, where, hit };
}
const by = N.byName, ring = by.Rajmarg, at = (name, end) => by[name].mouths.find((m) => m.end === end).at, whole = (name, s = 1) => (s > 0 ? lane(by[name], 0, by[name].points.length - 1, 2.3) : lane(by[name], by[name].points.length - 1, 0, 2.3));
const lap = (a, b) => lane(track, a, b, 0), far = 5.2, part = process.argv[2];

// 600 to 602: from the lap's streets out to the highway, along it, and back up to the lap
const ears = makeHearing(spec), places = makePlaces(track), rooms = [[], []]; const inTube = []; let camBad = 0, camN = 0, worst = '';
const ways = [
  ['the south and east', [...lap(200, 284), ...whole('Karnali road').slice(6), ...lane(ring, 14, 1953, far), ...whole('Nadi road', -1).slice(6)], 25],
  ['the east and north', [...lap(1380, 1490), ...whole('Purba road').slice(6), ...lane(ring, 2682, 4911, far), ...whole('Summit road', -1).slice(6)], 25],
  ['the west, through the tunnel', [...lap(4150, 4256), ...whole('Purano Sahar road').slice(6), ...lane(ring, 7562, 4939, far), ...whole('Summit road', -1).slice(6)], 25],
  // 607, 608: over the river by all three bridges, and the whole of the jungle's earth and sand
  ['the river, over the cable bridge and back over the steel one', [...lane(ring, 200, 10, far), ...whole('Karnali bridge').slice(8), ...lane(ring, 1420, 900, far)], 27, 607],
  ['the concrete bridge, the jungle and the river sand', [...lane(by['South bank west'], 0, at('Jungle west', 1), 2.3), ...whole('Jungle west', -1).slice(6), ...lane(by['Jungle road'], at('Jungle west', 0), at('Jungle cut 1', 0), 1.6), ...whole('Jungle cut 1').slice(6), ...lane(by['Karnali bridge'], at('Jungle cut 1', 1), at('Bagar road', 1), 2.3), ...whole('Bagar road', -1).slice(6), ...lane(by['Karnali bridge'], at('Bagar road', 0), at('Jungle cut 2', 1), 2.3), ...whole('Jungle cut 2', -1).slice(6), ...lane(by['Jungle road'], at('Jungle cut 2', 0), by['Jungle road'].points.length - 1, 1.6)], 22, 608],
];
ways.forEach(([name, W, v, id], k) => { if (part && +part !== k) return;
  const cams = ['chase', ...['seat', 'bonnet']].map((id) => { try { return createCameras({ spec, track, heightAt, start: id }); } catch { return null; } }).filter(Boolean); let f = 0;
  const r = drive(W, v, (car, st) => { hearStep(ears, car, st, DT); if (f++ % 4) return; const p = st.road && st.at && st.road.points[st.at.a], c = cams[0], s = c.step({ pose: { x: car.x, y: car.y, z: car.z, yaw: car.yaw, ride: car.ride }, car, ride: 0, base: 0, lean: [0, 0], hint: st.hint }, 1 / 60); if (f < 240) return;
    const q = { x: s.pos[0], y: -s.pos[2], z: s.pos[1] }, back = Math.hypot(q.x - car.x, q.y - car.y); camN++; const bad = solidAt(track, heightAt, q.x, q.y, q.z, st.hint) || back < 2.2; if (bad) { if (!camBad++) worst = `first at ${car.x | 0}, ${car.y | 0} (${back.toFixed(1)} m behind, ${(q.z - car.z).toFixed(1)} up)`; }
    const e = hear(ears, car, st, { throttle: 0.5, brake: 0 }, { track, places, cam: { ...q, yaw: car.yaw }, inside: 0, wind: 2 }, 1 / 60); if (p) { const on = (d) => st.road.points[st.at.a + d] && st.road.points[st.at.a + d].tunnel; if (on(-20) && on(20)) rooms[0].push(e.echo.room, e.echo.left / 1.5); else if (!on(-20) && !on(0) && !on(20)) rooms[1].push(e.echo.room); if (e.events.some((x) => x.type === 'hit')) rooms.hit = true; }
    if (p && p.tunnel && !(st.at.off)) inTube.push([back, q.z - car.z]); });
  check(id || 600 + k, `${name}: ${id ? 'driven from end to end' : 'from the lap to the highway, along it and back to the lap'}`, r.done && !r.hits && r.step < 0.06 && r.roads.length >= (id ? 3 : 4) && r.off < 4, `${(r.t / 60).toFixed(1)} minutes, ${r.done ? 'round' : `stuck at ${r.at}`}, ${r.hits ? `hit something at ${r.hit}` : 'nothing hit'}, at most ${r.off.toFixed(1)} m off its lane, biggest step in height ${(r.step * 1000).toFixed(0)} mm (at ${r.where}); ${r.roads.join(', ')}`); });
check(603, 'the camera behind the car stands free all the way, in the tunnel and under the bridges too', camBad === 0 && camN > 500, `${camN} pictures, ${camBad} inside something or in the car's neck${worst ? ', ' + worst : ''}`);
if (!part || part === '2') check(604, 'in the tunnel it hangs where it always hangs, under the vault', inTube.length > 300 && inTube.every(([b, u]) => b > 3 && u > 0.6 && u < TUNNEL.rise - 1), `${inTube.length} pictures, ${Math.min(...inTube.map((q) => q[0])).toFixed(1)} to ${Math.max(...inTube.map((q) => q[0])).toFixed(1)} m behind, ${Math.min(...inTube.map((q) => q[1])).toFixed(1)} to ${Math.max(...inTube.map((q) => q[1])).toFixed(1)} m up`);
if (!part || part === '2') check(605, 'the tunnel sounds like one: its walls give the engine back, and the open road does not', rooms[0].length > 300 && Math.min(...rooms[0]) > 0.4 && Math.max(...rooms[1]) < 0.12 && !rooms.hit, `the place's own ring ${Math.min(...rooms[0]).toFixed(2)} at least inside, ${Math.max(...rooms[1]).toFixed(2)} at most outside`);
if (!part) { // 609: what stands in the wild land: nobody lives in the forest, the watch tower looks over the grass, the village lies by its lane; earth and sand hold less than asphalt and drag more
  const W = track.wild, S = track.side.items, wild = N.roads.filter((r) => W.jungle.includes(r.name) || W.sand.includes(r.name)), off = (p) => Math.min(...wild.map((r) => Math.min(...r.points.filter((q, i) => i % 5 === 0).map((q) => Math.hypot(q.x - p.x, q.y - p.y))))), homes = S.filter((p) => ['rchouse', 'kiosk', 'teashop'].includes(p.kind) && p.y < W.plain && off(p) < 120), tower = S.filter((p) => p.kind === 'machan'), village = S.filter((p) => p.kind === 'tharu');
  const { asphalt: A, gravel: G, dirt: D, sand: Z } = SURFACES; check(609, 'the wild land: no shop in the forest, one watch tower, a village by its lane, and ground that holds less than asphalt', !homes.length && tower.length === 1 && village.length > 25 && D.grip < A.grip && Z.grip < D.grip && Z.roll > 2 * D.roll, `${homes.length} shops in the forest, ${tower.length} tower, ${village.length} houses, grip ${A.grip} asphalt, ${D.grip} earth, ${Z.grip} sand`); }
console.log(`${((performance.now() - T0) / 1000).toFixed(0)} s`);
if (!part || part === '1') { // out through every place where a road leaves the lap, any way, and wandering on over the land: nothing ever carries the car off to somewhere else
  let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), P = track.points, n = P.length, open = (q) => q.openL || q.openR; let far = 0, up = 0, at = '', upAt = '', runsN = 0;
  for (let m = 0; m < n; m++) if (open(P[m]) && !open(P[(m - 1 + n) % n])) for (let k = 0; k < 5; k++) {
    const i = (m + 5 + (rnd() * 14 | 0)) % n, p = P[i], car = createCar(spec), st = { hint: i }; car.x = p.x; car.y = p.y; car.yaw = p.heading + (p.openL ? 1 : -1) * (0.3 + rnd() * 1.2); car.vx = 8 + rnd() * 14; car.gear = 2; runsN++;
    let steer = 0, x = car.x, y = car.y, z = null; for (let t = 0; t < 240 * 12; t++) { const v = Math.hypot(car.vx, car.vy); if (t % 240 === 0) steer = (rnd() * 2 - 1) * 0.7; trackStep(track, car, { steer, throttle: v < 12 ? 0.6 : 0, brake: 0, handbrake: false, clutch: false }, DT, st);
      const j = Math.hypot(car.x - x, car.y - y) - v * DT; if (!(j < far)) { far = j; at = `${car.x | 0}, ${car.y | 0}`; } if (z != null && Math.abs(car.z - z) > up) { up = Math.abs(car.z - z); upAt = `${car.x | 0}, ${car.y | 0}`; } x = car.x; y = car.y; z = car.z; } }
  check(606, 'a car that leaves the lap where a road does, any way, is never thrown to another place', far < 2.5 && up < 0.8, `${runsN} runs, the biggest push ${far.toFixed(1)} m at ${at}, the biggest step in height ${up.toFixed(2)} m at ${upAt}`); }
if (!part || part === '2') {      // where two roads meet they are level, or one of them is on a bridge or in a tunnel; and nothing solid stands on a road (Dec 25: a lane slipped under the highway's asphalt, a pole stood on another road)
  const cell = new Map(), key = (a, b) => a * 4096 + b, bad = [], on = []; for (const R of N.roads) R.points.forEach((p, i) => { if (i % 2) return; const k = key(Math.floor(p.x / 16), Math.floor(p.y / 16)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([R, p]); });
  for (const R of N.roads) R.points.forEach((p, i) => { if (i % 3) return; const a = Math.floor(p.x / 16), b = Math.floor(p.y / 16); let d0 = 1e9, q = null, Q = null; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [S, s] of cell.get(key(a + u, b + v)) || []) { if (S === R) continue; const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < d0) { d0 = d; q = s; Q = S; } }
    if (q && d0 < p.half + q.half && Math.abs(q.h - p.h) > 0.8 && !p.deck && !q.deck && !p.tunnel && !q.tunnel) bad.push(`${R.name} ${i} and ${Q.name}`);
    const w = p.half + Math.min(0, p.flare) - 0.5; for (const B of N.blocks.near(p.x, p.y, w) || []) { const dx = B.x - p.x, dy = B.y - p.y, al = dx * Math.cos(p.heading) + dy * Math.sin(p.heading), d = Math.abs(dy * Math.cos(p.heading) - dx * Math.sin(p.heading)), c = Math.abs(B.ax * Math.sin(p.heading) - B.ay * Math.cos(p.heading)); if (B.z1 > p.h + 0.1 && B.z0 < p.h + 3 && Math.abs(al) < 1.7 && d - B.hu * c - B.hv * Math.sqrt(Math.max(0, 1 - c * c)) < w) on.push(`${R.name} ${i}: ${B.kind}`); } });
  check(599, 'roads that meet are level or one is on a bridge, and nothing solid stands on a road', !bad.length && !on.length, `${bad.length} places not level${bad[0] ? ` (${bad[0]})` : ''}, ${on.length} things on a road${on[0] ? ` (${on[0]})` : ''}`); }
{ // Dec 25: a turn off the gorge road onto the steel bridge fell through it. Every join near a bridge, both roads, both ways: slowly round the corner, on the road's own height all the way
  const near = N.roads.flatMap((R) => R.mouths.filter((m) => m.to.points.slice(Math.max(0, m.at - 60), m.at + 60).some((p) => p.deck) || R.points.slice(...(m.end ? [-60] : [0, 60])).some((p) => p.deck)).map((m) => [R, m])), F = createWayfinder(track), bad = []; let n = 0;
  for (const [R, m] of near) for (const s of [1, -1]) for (const back of [0, 1]) { const M = m.to, L = M.points.length, a = { R, i: m.end ? Math.max(0, R.points.length - 56) : Math.min(R.points.length - 1, 55) }, i = m.at + s * 60; if (!(M === track || M.closed) && (i < 0 || i >= L)) continue; const b = { R: M, i: (i + L) % L }, w = F.way(back ? [b, a] : [a, b]); if (w.len > 150) continue; n++;
    let low = 0; const q = driveWay(track, spec, w.points, { vmax: 6, a: 2, start: null, each: (car) => { const P = w.points; w.at(car.x, car.y); low = Math.max(low, w.off < 6 ? P[w.hint].h - car.z : 0); return w.hint > P.length - 8; } }); if (low > 0.8 || (q.off > 12)) bad.push(`${R.name} and ${M.name || 'the lap'}: ${low.toFixed(1)} m down, ${q.off.toFixed(1)} off`); }
  check(597, 'round every corner beside a bridge the car stays up on the road', n >= 8 && !bad.length, bad.join('; ') || `${n} turns at ${near.length} joins`); }
{ // Dec 25: the steel rail along the highway, hit at speed with the damage counted (state.hits, as the game asks for it): it stops the car, and the game goes on
  let hit = 0, z = [9, 0]; const H = N.roads.find((R) => R.kind === 'highway'), rail = track.side.items.find((q) => q.kind === 'rail' && q.R === H && q.b - q.a > 30), i = (rail.a + rail.b) >> 1, p = H.points[i], car = createCar(spec), yaw = p.heading + rail.side * 0.5, st = standAt(track, car, { x: p.x - Math.sin(p.heading) * rail.side * 4, y: p.y + Math.cos(p.heading) * rail.side * 4, yaw, hint: H.base + i }); car.vx = 20; st.hits = [];
  for (let t = 0; t < 480; t++) { st.hits.length = 0; trackStep(track, car, { steer: 0, throttle: 0.3, brake: 0, handbrake: false, clutch: false }, DT, st); for (const h of st.hits) { hit++; z = [Math.min(z[0], h.low), Math.max(z[1], h.high)]; } }
  check(598, 'the rail beside the highway stops a car and says where it was touched', hit > 0 && z[0] === 0.45 && z[1] === 0.8 && Math.abs(N.locate(car.x, car.y, H.base + i).d) < H.K.half + 2, `${hit} touches, ${z.join(' to ')} m up`); }
process.exit(fails ? 1 : 0);
