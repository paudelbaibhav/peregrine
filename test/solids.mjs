// Tree trunks and big stones are solid for the car (solids.js + hitSolids in track.js). Run from the game folder:
//   node test/solids.mjs        (part of node test/all.mjs)
// The crash cases use a made-up trunk on the real road, so they need no bake; the map cases read the real trees.
import { spec } from './spec.mjs';
import { createCar, step } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid, hitSolids, CAR_HALF as MX5_HALF, carBoxAhead, SURFACES } from '../track.js';
const CAR_HALF = spec.bodyHalf ?? MX5_HALF; // this car's body box (half length, half width)
const AHEAD = carBoxAhead(createCar(spec));  // the box's centre, metres ahead of the centre of gravity
import { makeSolids, treeSolid, rockSolid, BIG_ROCK } from '../solids.js';
import { CELL, cellTrees, cellRocks, cellPebbles, pastWall } from '../vegplace.js';
import { loadWorld } from './world.mjs';

const DT = 1 / 240;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false };
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const track = makeTrack();
const kmh = (c) => Math.hypot(c.vx, c.vy) * 3.6;
// how deep the car's body is inside a circle (0 = not touching)
function overlap(c, o) {
  const co = Math.cos(c.yaw), s = Math.sin(c.yaw), dx = o.x - c.x, dy = o.y - c.y;
  const lx = dx * co + dy * s - AHEAD, ly = -dx * s + dy * co;
  const qx = Math.max(-CAR_HALF.length, Math.min(CAR_HALF.length, lx)), qy = Math.max(-CAR_HALF.width, Math.min(CAR_HALF.width, ly));
  const d = Math.hypot(qx - lx, qy - ly);
  return d < 1e-6 ? o.r + Math.min(CAR_HALF.length - Math.abs(lx), CAR_HALF.width - Math.abs(ly)) : Math.max(0, o.r - d);
}
const finite = (c) => [c.x, c.y, c.yaw, c.vx, c.vy, c.r].every(Number.isFinite);

// A run on the start straight with obstacles put on the road ahead. `obst(car)` gives circles relative to the start.
function crash({ speed, input, seconds, place, gear = 3 }) {
  const c = createCar(spec); const st = placeOnGrid(track, c, 120);
  c.gear = Math.min(gear, spec.gears.length); c.vx = speed / 3.6;
  const fx = Math.cos(c.yaw), fy = Math.sin(c.yaw);
  const obs = place.map(([ahead, left, r]) => ({ x: c.x + fx * ahead - fy * left, y: c.y + fy * ahead + fx * left, r }));
  const t = { ...track, solids: (x, y, reach) => obs.filter((o) => Math.hypot(o.x - x, o.y - y) < reach + o.r) };
  const yaw0 = c.yaw; let worst = 0, past = false, hits = 0, slowest = Infinity;
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) {
    trackStep(t, c, typeof input === 'function' ? input(i * DT) : input, DT, st);
    if (st.hitSolid > 0) hits++;
    for (const o of obs) worst = Math.max(worst, overlap(c, o));
    const ahead = (c.x - obs[0].x) * fx + (c.y - obs[0].y) * fy;
    if (ahead > 0 && Math.abs(-(c.x - obs[0].x) * fy + (c.y - obs[0].y) * fx) < obs[0].r + 0.5) past = true;
    slowest = Math.min(slowest, kmh(c));
  }
  return { c, worst, past, hits, turned: Math.abs((c.yaw - yaw0) * 180 / Math.PI), healthy: finite(c), slowest };
}

// ---------------------------------------------------------------- crashes into a trunk (made-up, 0.35 m radius, on the road)
{
  const r = crash({ speed: 100, input: NONE, seconds: 3, place: [[25, 0, 0.35]], gear: 4 });
  check('Head-on into a tree at 100 km/h stops the car', r.healthy && r.worst < 0.05 && !r.past && kmh(r.c) < 15 && r.hits > 0,
    `stopped at ${kmh(r.c).toFixed(0)} km/h, never more than ${(r.worst * 100).toFixed(1)} cm into the trunk, did not pass it`);
}
{
  const r = crash({ speed: 200, input: { ...NONE, throttle: 1 }, seconds: 3, place: [[40, 0, 0.3]], gear: 6 });
  check('No passing through at top speed (200 km/h, full throttle)', r.healthy && r.worst < 0.05 && !r.past,
    `deepest ${(r.worst * 100).toFixed(1)} cm, ended at ${kmh(r.c).toFixed(0)} km/h on the near side`);
}
{
  const r = crash({ speed: 30, input: { ...NONE, throttle: 1 }, seconds: 6, place: [[8, 0, 0.35]], gear: 1 });
  check('Full throttle against a tree for 5 s: it does not give', r.healthy && r.worst < 0.05 && !r.past,
    `deepest ${(r.worst * 100).toFixed(1)} cm, still in front after 6 s, ${kmh(r.c).toFixed(0)} km/h`);
}
{
  const r = crash({ speed: 70, input: NONE, seconds: 2, place: [[20, 0.75, 0.35]], gear: 3 });
  check('Clipping a tree with one corner turns the car', r.healthy && r.worst < 0.05 && r.turned > 8,
    `the car turned ${r.turned.toFixed(0)} deg off its line, ${kmh(r.c).toFixed(0)} km/h left`);
}
{
  const c0 = createCar(spec); placeOnGrid(track, c0, 120);
  const r = crash({ speed: -12, input: NONE, seconds: 2, place: [[-6, 0, 0.6]], gear: -1 });
  const back = (r.c.x - c0.x) * Math.cos(c0.yaw) + (r.c.y - c0.y) * Math.sin(c0.yaw);
  check('Reversing into a big stone stops the car', r.healthy && r.worst < 0.05 && back > -6 + 0.6 + CAR_HALF.length - AHEAD - 0.1,
    `stopped ${(-back).toFixed(1)} m behind the start point, stone at 6 m (back bumper at ${(6 - 0.6 - CAR_HALF.length + AHEAD).toFixed(1)} m)`);
}
{ // a row of trunks along the side: scraping past them costs speed but the car keeps going
  const row = []; for (let a = 15; a < 60; a += 3) row.push([a, CAR_HALF.width + 0.3 - 0.07, 0.3]);   // the car's left side overlaps the trunks by 7 cm
  const r = crash({ speed: 80, input: NONE, seconds: 2.5, place: row, gear: 4 });
  check('Scraping along a row of trees costs speed, not a dead stop', r.healthy && r.worst < 0.05 && kmh(r.c) > 15 && kmh(r.c) < 78 && r.hits > 0,
    `${kmh(r.c).toFixed(0)} km/h after scraping (from 80), deepest ${(r.worst * 100).toFixed(1)} cm`);
}

// ---------------------------------------------------------------- the real map
const W = await loadWorld(track);
if (!W) console.log('no terrain bake or tree list: map cases skipped');
else {
  const { world, man } = W;
  check('Every tree and stone model has its solid size', man.variants.every((v) => v.trunk && v.trunk.r > 0.1 && v.trunk.r < 0.8) && world.rocks.every((v) => v.foot && v.foot.r > 0.1),
    man.variants.map((v) => `${v.id} ${(v.trunk.r * v.scale).toFixed(2)} m`).join(', '));
  const solids = makeSolids(world, man.seed);
  // gather all solids, trees and stones along the lap
  let trees = 0, bushes = 0, stones = 0, bigStones = 0, pebbles = 0, solidPebbles = 0;
  const all = new Map(), seen = new Set();
  for (let s = 0; s < track.length; s += 150) {
    const p = track.points[Math.floor(s / track.length * track.points.length)];
    for (let i = Math.floor((p.x - 120) / CELL); i <= Math.floor((p.x + 120) / CELL); i++) for (let j = Math.floor((p.y - 120) / CELL); j <= Math.floor((p.y + 120) / CELL); j++) {
      if (seen.has(i + ',' + j)) continue; seen.add(i + ',' + j);
      for (const t of cellTrees(world, i, j, man.seed)) { if (t.kind === 'bush') bushes++; else trees++; }
      for (const t of cellRocks(world, i, j, man.seed)) { stones++; if (rockSolid(t, world.rocks[t.v])) bigStones++; }
      for (const t of cellPebbles(world, i, j, man.seed)) { pebbles++; if (rockSolid(t, world.rocks[t.v])) solidPebbles++; }
      for (const o of solids((i + 0.5) * CELL, (j + 0.5) * CELL, CELL * 0.75))   // (only those standing in this cell)
        if (Math.floor(o.x / CELL) === i && Math.floor(o.y / CELL) === j) all.set(o.x.toFixed(3) + ',' + o.y.toFixed(3), o);
    }
  }
  const nTrunks = [...all.values()].filter((o) => o.what === 'trunk').length, nStones = [...all.values()].filter((o) => o.what === 'stone').length;
  const near = (a, b) => Math.abs(a - b) <= 2 + 0.005 * b;   // (a stone's body can sit a little over its cell's edge)
  check('Every tree trunk you see is solid, bushes are not', near(nTrunks, trees) && bushes > 0,
    `${nTrunks} solid trunks for ${trees} trees; ${bushes} bushes stay passable`);
  check(`Stones over ${BIG_ROCK} m tall are solid, smaller ones and pebbles are not`, near(nStones, bigStones) && bigStones > 0 && bigStones < stones && solidPebbles === 0,
    `${bigStones} of ${stones} stones solid; ${pebbles} pebbles, ${solidPebbles} solid`);
  // where they stand: outside the road's walls and rails, so today only a car past the wall could reach one
  let closest = Infinity, worstO = null;
  for (const o of all.values()) { const c = pastWall(world.road(o.x, o.y)) - o.r; if (c < closest) { closest = c; worstO = o; } }
  const wr = worstO && world.road(worstO.x, worstO.y);
  check('No trunk or stone stands inside the walls', closest > 0, `the closest one's edge is ${closest.toFixed(1)} m past the wall or rail (a ${worstO?.what} by s ${wr?.p?.s?.toFixed?.(0)}, at ${worstO?.x?.toFixed(0)}, ${worstO?.y?.toFixed(0)})`);
  // a real tree, hit for real: the car driven at a real trunk (no walls in the way) stops at it
  const o = [...all.values()].find((q) => q.what === 'trunk');
  const c = createCar(spec); c.gear = 3; c.yaw = 0.3; c.x = o.x - 30 * Math.cos(c.yaw); c.y = o.y - 30 * Math.sin(c.yaw); c.vx = 80 / 3.6;
  const env = { grip: SURFACES.asphalt.grip, slip: 1, slide: 1, roll: 0, load: 1, gx: 0, gy: 0 };
  let deep = 0;
  for (let i = 0; i < 240 * 3; i++) { step(c, NONE, DT, env); hitSolids(c, solids); deep = Math.max(deep, Math.max(0, o.r - (Math.hypot(o.x - c.x, o.y - c.y) - CAR_HALF.length - AHEAD))); }
  const front = (o.x - c.x) * Math.cos(c.yaw) + (o.y - c.y) * Math.sin(c.yaw);
  check('A real trunk from the map stops the car', finite(c) && kmh(c) < 15 && front > 0,
    `${o.r.toFixed(2)} m trunk: stopped at ${kmh(c).toFixed(0)} km/h with the tree still ahead (${front.toFixed(1)} m to its centre)`);
  // cheap enough for 240 lookups a second
  const t0 = performance.now(); let k = 0;
  for (let s = 0; s < track.length; s += 2) { const p = track.points[Math.floor(s / track.length * track.points.length)]; k += solids(p.x, p.y, 3.5).length; }
  const per = (performance.now() - t0) / (track.length / 2) * 1000;
  check('Looking up solids is cheap', per < 200, `${per.toFixed(0)} microseconds a lookup on average, round a whole lap (first visit to each cell included)`);
}

console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
