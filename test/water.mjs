// Water at the river (added Dec 20 2026, his calls on the voice call: "feel like we are on water, but it should not
// affect the driving... a bit slower is good, but like dragging us towards the water is really bad", and about 80 m
// of it). Plan: game-map/river/PLAN.md. Run from the game folder: node test/water.mjs
import { spec } from './spec.mjs';
import { createCar, step, FLAT, waterDragCoef, WATER_DRAG } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid, envFor, locate, waterAt, START_FINISH_AT, SURFACES, WATER, BRIDGE } from '../track.js';
import { makeTerrain } from '../trackmesh.js';
import { buildCorridor, buildRiver, buildFalls, buildBridge, wayOf } from '../water.js';
import { waterRocks } from '../waterway.js';
import { loadGroundNode } from '../ground.js';
import fs from 'node:fs';
import { robotLap, mmss } from './robot.mjs';

const DT = 1 / 240, G = 9.81, KMH = 3.6;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false };
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${real}\n      ours:     ${ours}`);
}
const track = makeTrack();
const dry = { ...track, points: track.points.map((p) => ({ ...p, water: 0 })) };
const P = track.points, n = P.length, R = track.river;
const wetLen = P.filter((p) => p.water > 0.001).length;
const maxDepth = Math.max(...P.map((p) => p.water));

// a car already at speed v (km/h) in a sensible gear, put on the road `rel` metres from the river's centre line
function carAt(trk, kmh, rel) {
  const c = createCar(spec);
  for (let t = 0; t < 60 && c.vx < kmh / KMH; t += DT) step(c, { ...NONE, throttle: 1 }, DT, FLAT);
  for (let t = 0; t < 2; t += DT) step(c, { ...NONE, throttle: c.vx < kmh / KMH ? 0.5 : 0 }, DT, FLAT);
  c.vx = kmh / KMH; c.vy = 0; c.r = 0;
  const st = placeOnGrid(trk, c, START_FINISH_AT - (R.i + rel));
  return { c, st };
}
// drive along the gravel straight from rel -40 to +110, holding the centre line with a steady hand (or not steering)
function run(trk, kmh, throttle, { steer = true, until = 110, from = -40, frameHz = 0 } = {}) {
  const { c, st } = carAt(trk, kmh, from);
  let maxWaterG = 0, lastF = 0, maxStepF = 0, peakF = 0, maxR = 0, t = 0, input = NONE, nextFrame = 0;
  const rel = () => { let r = st.s - P[R.i].s; if (r < -track.length / 2) r += track.length; return r; };
  const vIn = c.vx;
  while (rel() < until && t < 60) {
    if (!frameHz || t >= nextFrame - 1e-9) {
      const a = P[(st.hint + Math.round(6 + 0.9 * Math.max(c.vx, 1))) % n];
      const dx = a.x - c.x, dy = a.y - c.y, ly = -Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dy;
      input = { ...NONE, throttle, steer: steer ? Math.max(-1, Math.min(1, 6 * ly / (dx * dx + dy * dy))) : 0 };
      nextFrame += frameHz ? 1 / frameHz : 0;
    }
    const loc = locate(trk, c.x, c.y, st.hint ?? -1), env = envFor(trk, c, loc);
    const F = env.water ? waterDragCoef(spec, env.water) * (c.vx * c.vx + c.vy * c.vy) : 0;
    maxStepF = Math.max(maxStepF, Math.abs(F - lastF)); lastF = F; peakF = Math.max(peakF, F);
    maxWaterG = Math.max(maxWaterG, F / spec.mass / G);
    trackStep(trk, c, input, DT, st);
    maxR = Math.max(maxR, Math.abs(c.r));
    t += DT;
  }
  return { vIn: vIn * KMH, vOut: c.vx * KMH, maxWaterG, maxStepF, peakF, maxR, d: st.d, t, c, st };
}

// 1. the drag formula
{
  let worst = 0;
  for (const h of [0.01, 0.02, 0.03]) for (const kmh of [30, 80, 130]) {
    const v = kmh / KMH, most = spec.waterMaxG ? spec.waterMaxG * spec.mass * G / (110 / 3.6) ** 2 : 1e9, want = Math.min(most, 0.5 * WATER_DRAG.rho * WATER_DRAG.cd * spec.tyreWidth * h * (2 + 2 * WATER_DRAG.rearShare)) * v * v;
    worst = Math.max(worst, Math.abs(waterDragCoef(spec, [h, h, h, h]) * v * v / want - 1));
  }
  result('Water drag on the tyres follows the rule for tyres in standing water (3 depths x 3 speeds)', worst < 0.05,
    'EASA CS-25 AMC 25.1591: 1/2 x density x speed^2 x 0.75 x tyre width x depth per tyre (rears half: they run in the fronts\' track)',
    `worst ${(worst * 100).toFixed(2)}% off`);
}
// 0. where the water is
result('About 80 m or more of water along the road at the river, a thin sheet, a little deeper on the old bridge', wetLen >= 85 && wetLen <= 115 && maxDepth <= Math.max(WATER.maxDepth, BRIDGE.over) + 1e-9 && maxDepth >= 0.005,
  'his calls (Dec 20): "drive a while on water", about 80 m, gentle; (Dec 21) the river over the half-drowned bridge', `${wetLen} m of road under water, deepest ${(maxDepth * 1000).toFixed(1)} mm`);
// 2. speed through the water, flat out and lifting off, against the same road dry
const table = [];
let ok2 = true;
for (const kmh of [60, 90, 110]) for (const thr of [1, 0]) {
  const w = run(track, kmh, thr), d = run(dry, kmh, thr), loss = d.vOut - w.vOut;
  table.push(`${kmh} ${thr ? 'flat out' : 'lift off'}: ${d.vOut.toFixed(0)} dry, ${w.vOut.toFixed(0)} wet`);
  if (d.vOut < 8) continue;      // (it stops before the far end, wet or dry)
  if (!(loss > 1 && loss < (thr ? 20 : d.vOut < 35 ? 28 : 20))) ok2 = false;      // (all but stopped, a little more or less is many km/h)
}
result('Through the water, flat out and lifting off at 60, 90, 110 km/h: a bit slower than dry, nothing more', ok2,
  'his call: "a bit slower": about 10 km/h less than dry gravel at the far end, flat out from 110', table.join('; '));
// 3. straight through, steady throttle, hands off
{
  const w = run(track, 100, 0.6, { steer: false }), d = run(dry, 100, 0.6, { steer: false });
  result('Straight through at 100 km/h, hands off the steering: the water does not turn the car',
    Math.abs(w.d - d.d) < 0.3 && Math.abs(w.maxR - d.maxR) < 0.002,
    'his call: the water must never pull the car', `line ${(w.d - d.d).toFixed(3)} m from the dry run, yaw rate ${w.maxR.toFixed(4)} vs ${d.maxR.toFixed(4)} rad/s`);
}
// 4. one side in deeper water
{
  const go = (water) => { const c = createCar(spec); for (let t = 0; t < 60 && c.vx < 110 / KMH; t += DT) step(c, { ...NONE, throttle: 1 }, DT, FLAT);
    for (let t = 0; t < 2; t += DT) step(c, { ...NONE, throttle: 0.6 }, DT, { ...FLAT, grip: SURFACES.gravel.grip, water }); return c; };
  const left = go([0.03, 0, 0.03, 0]), right = go([0, 0.03, 0, 0.03]), none = go(undefined);
  const yaw = Math.max(Math.abs(left.yaw - none.yaw), Math.abs(right.yaw - none.yaw)), side = Math.max(Math.abs(left.y - none.y), Math.abs(right.y - none.y));
  result('At 110 km/h with the left (or right) tyres in deeper water for 2 s: the car does not turn',
    yaw < 1e-6 && side < 0.01, 'a real car is tugged toward the deeper side; left out on his call',
    `heading change ${yaw.toExponential(1)} rad, sideways ${side.toFixed(4)} m`);
}
// 5. grip unchanged
{
  const corner = (water) => { const c = createCar(spec); for (let t = 0; t < 30 && c.vx < 60 / KMH; t += DT) step(c, { ...NONE, throttle: 1 }, DT, FLAT);
    let ay = 0; for (let t = 0; t < 3; t += DT) { step(c, { ...NONE, steer: 1 }, DT, { ...FLAT, grip: SURFACES.gravel.grip, slip: SURFACES.gravel.slip, water }); ay = Math.max(ay, Math.abs(c.ay)); } return ay; };
  const brakeTyres = (water) => { const c = createCar(spec); for (let t = 0; t < 30 && c.vx < 110 / KMH; t += DT) step(c, { ...NONE, throttle: 1 }, DT, FLAT);
    const env = { ...FLAT, grip: SURFACES.gravel.grip, water }; let tyre = 0;
    for (let t = 0; t < 0.6; t += DT) { const v = c.vx; step(c, { ...NONE, brake: 1 }, DT, env);
      const extra = water ? waterDragCoef(spec, water) * v * v / spec.mass : 0; tyre = Math.max(tyre, -c.ax - extra); }
    return tyre; };
  const w4 = [0.03, 0.03, 0.03, 0.03];
  const aw = corner(w4), ad = corner(undefined), bw = brakeTyres(w4), bd = brakeTyres(undefined);
  result('Grip in the water is gravel\'s grip at every speed: cornering at 60, braking from 110', Math.abs(aw / ad - 1) < 0.03 && Math.abs(bw / bd - 1) < 0.03,
    'a real tyre aquaplanes over ~90 km/h in water deeper than its tread; left out on his call',
    `cornering ${(aw / G).toFixed(3)} g wet vs ${(ad / G).toFixed(3)} g dry; tyre braking ${(bw / G).toFixed(3)} g vs ${(bd / G).toFixed(3)} g`);
}
// 6. gentle bound
{
  const g = waterDragCoef(spec, [maxDepth, maxDepth, maxDepth, maxDepth]) * (110 / KMH) ** 2 / spec.mass / G;  // the deepest spot
  const w = run(track, 110, 0);
  result('The slow-down from the water is never more than 0.2 g at 110 km/h, and always straight back', g < 0.2 && w.maxWaterG < 0.2,
    'about like lifting off the throttle', `deepest spot ${g.toFixed(2)} g, in a real run ${w.maxWaterG.toFixed(2)} g`);
}
// 7. flat out from 90 still gains speed
{
  const w = run(track, 90, 1, { from: -20, until: 92 });
  result('Flat out into the water at 90 km/h: the car still picks up speed (uphill, through it)', w.vOut > w.vIn,
    '"a bit slower is good"', `${w.vIn.toFixed(0)} -> ${w.vOut.toFixed(0)} km/h`);
}
// 8. walking pace, stop, pull away
{
  const { c, st } = carAt(track, 10, -20);
  const rel = () => st.s - P[R.i].s;
  let t = 0; while (rel() < 40 && t < 60) { trackStep(track, c, { ...NONE, throttle: c.vx < 10 / KMH ? 0.3 : 0 }, DT, st); t += DT; }
  const slow = c.vx * KMH;
  for (let k = 0; k < 4 * 240 && c.vx > 0.02; k++) trackStep(track, c, { ...NONE, brake: 1 }, DT, st);   // (held longer, S would select reverse)
  const stopped = Math.abs(c.vx) < 0.05, s0 = st.s;
  for (let k = 0; k < 3 * 240; k++) trackStep(track, c, { ...NONE, throttle: 1 }, DT, st);
  result('Walking pace through the water, stop in it, pull away again', slow > 7 && stopped && st.s - s0 > 5,
    'no drama at a crawl', `${slow.toFixed(1)} km/h at 40 m in, stopped ${stopped}, pulled ${(st.s - s0).toFixed(1)} m in 3 s`);
}
// 9. parked in the water
{
  const { c, st } = carAt(track, 0, 40); c.vx = 0;
  const x0 = c.x, y0 = c.y;
  for (let k = 0; k < 60 * 240; k++) trackStep(track, c, { ...NONE, handbrake: true }, DT, st);
  const moved = Math.hypot(c.x - x0, c.y - y0);
  result('Parked in the water for 60 s on the handbrake: does not move', moved < 0.01, 'the water is a slow shallow sheet', `moved ${(moved * 100).toFixed(2)} cm`);
}
// 10. no jolt
{
  const w = run(track, 110, 1);
  result('No jolt going in or coming out: the water\'s pull changes smoothly', w.maxStepF < 0.04 * w.peakF,
    'the water thins to nothing over 8-12 m at each end', `biggest change ${w.maxStepF.toFixed(0)} N in one physics step, peak ${w.peakF.toFixed(0)} N`);
}
// 11. frame rate
{
  const a = run(track, 100, 1, { frameHz: 30 }), b = run(track, 100, 1, { frameHz: 144 });
  const dd = Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y), dv = Math.abs(a.vOut - b.vOut);
  result('Same drive through the water at 30 and 144 frames a second', dv < 1 && Math.abs(a.d - b.d) < 0.3,
    'case 43\'s rule', `speed ${dv.toFixed(2)} km/h apart, line ${Math.abs(a.d - b.d).toFixed(2)} m apart (end ${dd.toFixed(1)} m apart from steering timing)`);
}
// 12. robot laps
{
  const lines = [];
  let ok = true;
  for (const [g, top] of [[0.5, 110], [0.7, 150]]) {
    const w = robotLap(track, spec, g, top), d = robotLap(dry, spec, g, top);
    if (!(w.done && w.worstOff < 0 && w.wallHits === 0 && w.t - d.t < 1.5 && w.t >= d.t - 0.2)) ok = false;
    lines.push(`${mmss(w.t)} wet vs ${mmss(d.t)} dry (+${(w.t - d.t).toFixed(2)} s)`);
  }
  result('Robot laps still pass, river and all; the water costs under 1.5 s a lap', ok, 'a short, gentle slow-down', lines.join('; '));
}
// 13. what you see is what you drive in
{
  const c = buildCorridor(track), cols = 11;
  let worst = 0, rows = c.depth.length / cols;
  for (let r = 0; r < rows; r++) {
    const q = P[(R.i - 26 + r + n) % n];
    for (const col of [3, 4, 5, 6, 7]) worst = Math.max(worst, Math.abs(c.depth[r * cols + col] - q.water));
  }
  result('The water you see on the road is the water the physics drives in', worst < 0.01, 'same depth to the centimetre', `worst ${(worst * 100).toFixed(2)} cm apart`);
}
// 14. light, and no water away from the river
{
  const T = makeTerrain(track), tris = (buildCorridor(track).idx.length + buildRiver(track, T.heightAt).idx.length) / 3;
  const c = createCar(spec), st = placeOnGrid(track, c, 20), env = envFor(track, c, st.loc);
  result('Light enough, and no water anywhere else', tris < 40000 && env.water === undefined,
    'the river, the pond and the road water in 2 draw calls (the falls 3 more)', `${tris} triangles; at the start line the physics sees no water`);
}
// --- the water at the crossing, Dec 21 (waterway.js; his calls: a waterfall a little behind the river, the old bridge
// almost drowned with water flowing over it, the river into a big pond in an open field, splashes but no slip)
const way = wayOf(track), WW = way.W;
// 15. the bridge
{
  const deck = []; for (let rel = -BRIDGE.half; rel <= BRIDGE.half; rel++) deck.push(P[(R.i + rel + n) % n]);
  const drowned = deck.filter((q) => R.level - q.h > 0.002).length, deepest = Math.max(...deck.map((q) => q.water));
  const g = waterDragCoef(spec, [deepest, deepest, deepest, deepest]) * (110 / KMH) ** 2 / spec.mass / G;
  result('The old bridge is half drowned: the river stands over its lowest planks and pours across the deck', drowned >= 8 && Math.abs(R.level - R.deckLow - BRIDGE.over) < 1e-9 && g < 0.2,
    'his call: water flowing over the old bridge; the drag still under his 0.2 g at 110 km/h', `${drowned} m of the deck under the river, ${(deepest * 1000).toFixed(1)} mm at the deepest, ${g.toFixed(2)} g at 110 km/h`);
  const B = buildBridge(track); let inside = 0;
  for (let k = 0; k < B.pos.length; k += 3) {
    const x = B.pos[k], z = B.pos[k + 1], y = -B.pos[k + 2], L = locate(track, x, y, R.i), q = P[L.a];
    if (z + 1300 > q.h + 0.12 && Math.abs(L.d) < (L.d > 0 ? q.wallL : q.wallR) - 0.02) inside++;
  }
  result('Nothing of the bridge stands in the car\'s way: the railing is outside the barrier line, the deck is the road', inside === 0,
    'only looks: the car meets the barrier as before (no invisible or fake posts)', `${B.idx.length / 3} triangles, ${inside} points above the deck inside the barrier line`);
}
// 16. the flow runs one way: from the spring over the fall, under the bridge, through the pond and away
{
  let rises = 0; for (let u = WW.upper.from; u < 940; u += 0.5) if (way.surface(u + 0.5) > way.surface(u) + 1e-9) rises++;
  const f = buildFalls(track), drop = way.lipLevel - way.reachTop, plungeU = WW.fall.u + f.v0 * f.fallT;
  result('The water runs from the waterfall toward the pond and on: its surface never rises downstream', rises === 0 && drop > 9.5 && Math.abs(plungeU - WW.pool.u) < WW.pool.r * 0.6,
    'his call: the flow from the waterfall toward the pond', `surface rises 0 times in ${(940 - WW.upper.from).toFixed(0)} m; the fall drops ${drop.toFixed(1)} m, leaves the lip at ${f.v0.toFixed(2)} m/s ((g q)^(1/3), q = ${(WW.Q / WW.fall.width).toFixed(2)} m^2/s) and lands ${(plungeU - WW.fall.u).toFixed(1)} m out, in the pool`);
}
// 17. the pond and the land round it, and the stones round the water (on the baked land)
{
  const G2 = await loadGroundNode();
  if (G2) {
    const riv = buildRiver(track, (x, y) => G2.height(x, y));
    let pond = 0; for (let k = 0; k < riv.depth.length; k++) if (riv.aux[3 * k + 2] > 0.5 && riv.depth[k] > 0) pond++;
    const area = pond * 2.5 * 2.5;
    const rocks = JSON.parse(fs.readFileSync(new URL('../edges/rocks/rocks.json', import.meta.url))).rocks;
    const st = waterRocks(track, rocks, (x, y) => G2.height(x, y), way), onRoad = st.filter((r) => way.offRoad(r.x, r.y) < 1.5).length;
    result('A pond in an open field (Dec 21: on the left now, sized to the room inside the loop), and stones round the water, none on a road', area > 4500 && onRoad === 0 && st.length > 40,
      'his call: "an open field with a big river... mix up in a big pond"', `${(area / 10000).toFixed(2)} ha of open water in the pond, ${st.length} stones round the water, ${onRoad} on a road's boundary`);
  }
}
console.log(`\nwater: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
