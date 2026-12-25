// Layer 6, the city's houses (houses.js, the kit in houses/): they stand where the car already collides, never on
// a road, never leave an invisible wall, thin out toward the city's ends, and change nothing in the driving.
//   node test/houses.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, groundAt, CAR_HALF as MX5_HALF, carBoxAhead } from '../track.js';
const CAR_HALF = spec.bodyHalf ?? MX5_HALF; // this car's body box (half length, half width)
import { housePlan, footprint, houseLookup, intoCity, TAPER, houseSolid } from '../houses.js';
import { roadPlan, buildEdges } from '../road.js';
import { computeSigns } from '../signs.js';
import { CELL, cellTrees, cellRocks } from '../vegplace.js';
import { loadWorld } from './world.mjs';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));   // the wall line on one side (front yards)

const DT = 1 / 240;
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const root = new URL('../', import.meta.url).pathname;
const kit = JSON.parse(fs.readFileSync(root + 'houses/houses.json'));
const track = makeTrack(), P = track.points, n = P.length;
const before = JSON.stringify(P);
const { houses, cover, temples, back } = housePlan(track, kit);
// the kit as housekit.js holds it (what the car meets is worked out from it, without waiting for a file) is the kit itself
{ const { HOUSE_KIT } = await import('../housekit.js'), a = HOUSE_KIT.variants, b = kit.variants, same = a.length === b.length && HOUSE_KIT.depth === kit.depth && a.every((v, k) => ['id', 'width', 'storeys', 'roof', 'height', 'ground'].every((f) => JSON.stringify(v[f]) === JSON.stringify(b[k][f]))) && HOUSE_KIT.temples.every((t, k) => t.id === kit.temples[k].id);
  check('600 the houses the car meets are the houses drawn', same, `${a.length} houses and ${HOUSE_KIT.temples.length} temples in both lists`); }
const city = P.map((p, i) => i).filter((i) => P[i].section === 'city');

// 119. what you hit is the house you see
{
  let worstIn = 0, worstGap = 0;
  for (const h of houses) {
    // every wall-line point along the house: how far in front of (+) or behind (-) the house front it is
    for (let k = 0; k < n; k++) {
      if (cover[h.side][k] !== 1) continue;
      const q = P[k], d = h.side * sideWall(q, h.side), wx = q.x - Math.sin(q.heading) * d, wy = q.y + Math.cos(q.heading) * d;
      const u = -(wx - h.x) * h.ny + (wy - h.y) * h.nx; if (Math.abs(u) > h.width / 2) continue;
      const t = (wx - h.x) * h.nx + (wy - h.y) * h.ny;      // + = the wall line is inside the house
      worstIn = Math.max(worstIn, t); worstGap = Math.max(worstGap, -t);
    }
  }
  check('119. What you hit is the house you see', worstIn < 0.02 && worstGap < 0.25,
    `no house front stands nearer the road than the wall line (worst ${(worstIn * 100).toFixed(1)} cm), and none stands more than ${(worstGap * 100).toFixed(0)} cm behind it on the bends`);
}

// 120. no house on a road
{
  let worst = Infinity;
  for (const h of [...houses, ...back]) {
    const f = footprint(h);
    for (let a = 0; a <= 1.0001; a += 0.1) for (let b = 0; b <= 1.0001; b += 0.1) {
      const x = f[0][0] + (f[1][0] - f[0][0]) * a + (f[3][0] - f[0][0]) * b, y = f[0][1] + (f[1][1] - f[0][1]) * a + (f[3][1] - f[0][1]) * b;
      for (let k = 0; k < n; k++) {
        const q = P[k], dx = x - q.x, dy = y - q.y; if (dx * dx + dy * dy > 400) continue;
        const tx = Math.cos(q.heading), ty = Math.sin(q.heading), along = dx * tx + dy * ty, lat = -dx * ty + dy * tx;
        if (Math.abs(along) > 0.6) continue;
        worst = Math.min(worst, Math.abs(lat) - sideWall(q, Math.sign(lat) || 1));
      }
    }
  }
  check('120. No house stands on a road', worst > -0.05, `every part of every house is behind the wall line of every road (closest ${(worst * 100).toFixed(0)} cm)`);
}

// 121. no invisible walls: every metre of the city's wall line is a house front or a barrier
{
  const plan = roadPlan(track, null, cover), E = buildEdges(track, plan);
  const gaps = [1, -1].map((s) => city.filter((i) => !cover[s][i] && !E.cover[s][i] && !(s > 0 ? P[i].openL : P[i].openR)).length)      // (openL, openR: a road leaves the lap there, net.js);
  const kinds = new Set([...plan.left, ...plan.right].filter((k, i) => P[i % n].section === 'city'));
  check('121. No invisible walls in the city', gaps[0] + gaps[1] === 0 && !kinds.has('brickwall'),
    `every city wall-line point is a house or a barrier (left ${gaps[0]}, right ${gaps[1]} uncovered), and the old stand-in walls are gone`);
}

// 121b. Dec 21 (his question: "everything will have something to block me, no invisible wall?"): the whole lap, not
// only the city. Every metre of both wall lines, all the way round, is a house front, a drawn barrier (rail, parapet,
// wall, rock face, terrace, gabions, pen) or a boulder line (its stones checked in test/edges.mjs 339)
{
  const plan = roadPlan(track, null, cover), E = buildEdges(track, plan);
  const gaps = [1, -1].map((s) => P.filter((q, i) => !cover[s][i] && !E.cover[s][i] && !(s > 0 ? q.openL : q.openR)).length);
  check('121b. No invisible walls anywhere on the lap', gaps[0] + gaps[1] === 0, `all ${n} points on both sides: a house, a barrier or a boulder line (left ${gaps[0]}, right ${gaps[1]} uncovered)`);
}

// 122. more houses to less houses toward the city's ends (the core is not 100%: where a front yard steps back or
//      forward a house can't straddle the step, and a short compound wall closes the gap, road.js)
{
  const share = (lo, hi) => {
    const pts = city.filter((i) => { const d = intoCity(track, P[i].s); return d >= lo && d < hi && !P[i].openL && !P[i].openR; });
    return pts.reduce((a, i) => a + (cover[1][i] ? 1 : 0) + (cover[-1][i] ? 1 : 0), 0) / (2 * pts.length || 1);
  };
  const edge0 = share(0, TAPER.none), edge1 = share(TAPER.none, (TAPER.none + TAPER.full) / 2), mid = share((TAPER.none + TAPER.full) / 2, TAPER.full), core = share(TAPER.full, 1e9);
  const coreH = houses.filter((h) => intoCity(track, h.s) > TAPER.full), edgeH = houses.filter((h) => intoCity(track, h.s) < (TAPER.none + TAPER.full) / 2);
  const avg = (L) => L.reduce((a, h) => a + kit.variants.find((v) => v.id === h.id).storeys, 0) / (L.length || 1);
  check('122. Houses thin out toward the city\'s ends', edge0 === 0 && edge1 < mid && mid < core && core > 0.92 && avg(edgeH) < avg(coreH),
    `street front built up: ${(edge0 * 100).toFixed(0)}% in the first ${TAPER.none} m, ${(edge1 * 100).toFixed(0)}%, then ${(mid * 100).toFixed(0)}%, ${(core * 100).toFixed(1)}% in the core; storeys ${avg(edgeH).toFixed(1)} at the ends, ${avg(coreH).toFixed(1)} in the core`);
}

// 123. one brown roof for two red
{
  const brown = houses.filter((h) => h.roof === 'roof_brown').length / houses.length;
  let run = 0, worst = 0;
  for (const h of houses) { run = h.roof === 'roof_brown' ? run + 1 : 0; worst = Math.max(worst, run); }
  check('123. Roofs: one brown, two red', brown > 0.3 && brown < 0.37 && worst === 1,
    `${(brown * 100).toFixed(0)}% brown roofs, never two brown side by side (${houses.length} houses)`);
}

// 124. the car stops at a house front and never gets into it
{
  const tries = [0.2, 0.5, 0.8].map((f) => houses[Math.floor(houses.length * f)]);
  let worstIn = 0, hits = 0;
  for (const h of tries) for (const [ang, kmh] of [[30, 100], [80, 60]]) {
    const k = cover[h.side].findIndex((v, i) => v && Math.abs(P[i].s - h.s) < 3) ;
    const q = P[k >= 0 ? k : 0], car = createCar(spec);
    car.x = q.x; car.y = q.y; car.yaw = q.heading + h.side * ang * Math.PI / 180; car.vx = kmh / 3.6; car.gear = 3;
    const st = { hint: k };
    let hit = false;
    for (let s = 0; s < 240 * 3; s++) {
      trackStep(track, car, { throttle: 0, brake: 0, steer: 0 }, DT, st);
      if (st.hitWall) hit = true;
      // the car body's corners: how deep inside any house
      const c = Math.cos(car.yaw), sn = Math.sin(car.yaw);
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const fx = carBoxAhead(car) + a * CAR_HALF.length, x = car.x + c * fx - sn * b * CAR_HALF.width, y = car.y + sn * fx + c * b * CAR_HALF.width;
        for (const hh of houses) {
          const dx = x - hh.x, dy = y - hh.y; if (dx * dx + dy * dy > 200) continue;
          const t = dx * hh.nx + dy * hh.ny, u = -dx * hh.ny + dy * hh.nx;
          if (t > 0 && t < hh.depth && Math.abs(u) < hh.width / 2) worstIn = Math.max(worstIn, t);
        }
      }
    }
    if (hit) hits++;
  }
  check('124. The car can\'t drive into a house', hits === 6 && worstIn < 0.02,
    `6 crashes into house fronts (100 km/h at 30 deg, 60 km/h at 80 deg): ${hits} stopped by the front, deepest a corner got in ${(worstIn * 100).toFixed(1)} cm`);
}

// 124b. front yards: driving along a yard into the side of the next house, which stands further forward, the car stops
//       at that house's side wall and never gets into it (the wall line's step is met at its own angle, track.js)
{
  let tried = 0, hits = 0, worstIn = 0;
  for (const side of [1, -1]) for (let i = 0; i < n && tried < 6; i++) {
    const q = P[i], yd = side > 0 ? q.yardL : q.yardR;
    if (yd < 2.5) continue;
    let k = 1; while (k < 40 && (side > 0 ? P[(i + k) % n].yardL : P[(i + k) % n].yardR) > 0.05) k++;
    if (k >= 40 || k < 12 || !cover[side][(i + k + 2) % n]) continue;
    tried++; i += 60;
    const car = createCar(spec), d = side * (q.wall + yd / 2);
    car.x = q.x - Math.sin(q.heading) * d; car.y = q.y + Math.cos(q.heading) * d; car.yaw = q.heading; car.vx = 40 / 3.6; car.gear = 2;
    const st = { hint: i }; let hit = false;
    for (let t = 0; t < 240 * 3; t++) {
      trackStep(track, car, { throttle: 0.3, brake: 0, steer: 0 }, DT, st);
      if (st.hitWall) hit = true;
      const c = Math.cos(car.yaw), sn = Math.sin(car.yaw);
      for (const [a2, b2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const fx = carBoxAhead(car) + a2 * CAR_HALF.length, x = car.x + c * fx - sn * b2 * CAR_HALF.width, y = car.y + sn * fx + c * b2 * CAR_HALF.width;
        for (const hh of houses) {
          const dx = x - hh.x, dy = y - hh.y; if (dx * dx + dy * dy > 200) continue;
          const tt = dx * hh.nx + dy * hh.ny, u = -dx * hh.ny + dy * hh.nx;
          if (tt > 0 && tt < hh.depth && Math.abs(u) < hh.width / 2) worstIn = Math.max(worstIn, Math.min(tt, hh.width / 2 - Math.abs(u)));
        }
      }
    }
    if (hit) hits++;
  }
  check('124b. Front yards: the side of the next house stops the car', tried >= 4 && hits === tried && worstIn < 0.05,
    `${tried} runs at 40 km/h along a deep front yard into the side of the house standing further forward: ${hits} stopped, deepest a corner got in ${(worstIn * 100).toFixed(1)} cm`);
}

// 125. houses change nothing in the physics
check('125. Houses change nothing in the driving', JSON.stringify(P) === before, 'every track.js number is the same after placing the houses (the wall line does not move)');

// 126. no tree or big stone grows inside a house
{
  const W = await loadWorld(track);
  if (!W) check('126. No tree or stone inside a house', true, 'no terrain bake here: skipped');
  else {
    const inHouse = houseLookup([...houses, ...back], 0);
    const world = { ...W.world, inHouse: houseLookup([...houses, ...back]) };
    const xs = houses.map((h) => h.x), ys = houses.map((h) => h.y);
    let inside = 0, seen = 0;
    for (let i = Math.floor(Math.min(...xs) / CELL) - 1; i <= Math.floor(Math.max(...xs) / CELL) + 1; i++)
      for (let j = Math.floor(Math.min(...ys) / CELL) - 1; j <= Math.floor(Math.max(...ys) / CELL) + 1; j++)
        for (const t of [...cellTrees(world, i, j), ...cellRocks(world, i, j)]) { seen++; if (inHouse(t.x, t.y)) inside++; }
    check('126. No tree or stone inside a house', inside === 0, `${seen} trees and stones round the city, ${inside} inside a house`);
  }
}

// 127. the temple square: a pagoda on a raised platform on the inside of each bend, the platform's face on the wall line
{
  const plan = roadPlan(track, null, cover), E = buildEdges(track, plan);
  let ok = temples.length === 2, worst = Infinity, clashes = 0, onLine = 0, pts = 0;
  for (const t of temples) {
    for (let i = t.from; i <= t.to; i++) { const k = (i + n) % n; pts++; if ((t.side > 0 ? plan.left : plan.right)[k] === 'platform' && E.cover[t.side][k]) onLine++; }
    // the plinth's square, clear of every road's wall line, and of every house
    for (let a = -1; a <= 1.001; a += 0.1) for (let b = -1; b <= 1.001; b += 0.1) {
      const x = t.x + a * t.half * t.ny + b * t.half * t.nx, y = t.y - a * t.half * t.nx + b * t.half * t.ny;
      for (let k = 0; k < n; k++) {
        const q = P[k], dx = x - q.x, dy = y - q.y; if (dx * dx + dy * dy > 900) continue;
        const tx = Math.cos(q.heading), ty = Math.sin(q.heading), along = dx * tx + dy * ty, lat = -dx * ty + dy * tx;
        if (Math.abs(along) < 0.6) worst = Math.min(worst, Math.abs(lat) - sideWall(q, Math.sign(lat) || 1));
      }
      if (houseLookup(houses, 0)(x, y)) clashes++;
    }
  }
  check('127. The temple square', ok && onLine === pts && worst > 1.0 && clashes === 0,
    `${temples.length} pagodas (${temples.map((t) => t.id).join(', ')}), each on a raised brick platform whose face is the wall line (${onLine} of ${pts} points); temples at least ${worst.toFixed(1)} m behind the line, ${clashes} clashes with houses`);
}

// 128. a town, not a film set: rows of houses behind the street's own, none overlapping
{
  const all = [...houses, ...back];
  let overlaps = 0;
  for (let a = 0; a < all.length; a++) {
    const f = footprint(all[a]), cx = (f[0][0] + f[2][0]) / 2, cy = (f[0][1] + f[2][1]) / 2;
    for (let b = 0; b < all.length; b++) {
      if (a === b) continue; const h = all[b], dx = cx - h.x, dy = cy - h.y; if (dx * dx + dy * dy > 400) continue;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx;
      if (t > 0.5 && t < h.depth - 0.5 && Math.abs(u) < h.width / 2 - 0.5) overlaps++;
    }
  }
  const rowsAt = (lo, hi) => { const f = houses.filter((h) => { const d = intoCity(track, h.s); return d >= lo && d < hi; });
    return f.length ? back.filter((b) => f.some((h) => h.x === b.x - b.nx * 0 && false) || (intoCity(track, b.s) >= lo && intoCity(track, b.s) < hi)).length / f.length : 0; };
  const core = rowsAt(TAPER.full + 120, 1e9), ends = rowsAt(0, TAPER.full);
  check('128. A town behind the street', back.length > houses.length && overlaps === 0 && core > 1.5 && ends < core / 2,
    `${back.length} houses in the rows behind the ${houses.length} on the street, ${core.toFixed(1)} behind each street house in the core, ${ends.toFixed(1)} toward the ends; ${overlaps} overlapping`);
}

// 129. the chase camera sees the houses as solid
{
  const solid = houseSolid({ houses, back, temples }, kit);
  const h = houses[100], v = kit.variants.find((q) => q.id === h.id);
  const inside = solid(h.x + h.nx * 3, h.y + h.ny * 3, h.base + 2), above = solid(h.x + h.nx * 3, h.y + h.ny * 3, h.base + v.height + 4);
  let onRoad = 0; for (let i = 0; i < n; i += 5) if (solid(P[i].x, P[i].y, P[i].h + 1.5)) onRoad++;
  check('129. Houses are solid for the chase camera', inside && !above && onRoad === 0,
    `a point inside a house is solid (${inside}), above its roof is not (${!above}), and no point on the road is (${onRoad} of ${Math.ceil(n / 5)})`);
}

// 131. room for the curve signboards: no house where a city sign stands
{
  const look = houseLookup([...houses, ...back], 0.3), city = computeSigns(track).filter((g) => P[g.i].section === 'city');
  const blocked = city.filter((g) => look(g.x, g.y)).length;
  check('131. Room for the city\'s curve signs', blocked === 0 && city.length > 0, `${city.length} signs in the city, ${blocked} with a house where the post stands (a low brick platform there instead)`);
}

// 130. light enough for a laptop
{
  const byId = Object.fromEntries(kit.variants.map((v) => [v.id, v]));
  const tris = houses.reduce((a, h) => a + byId[h.id].tris, 0) + back.reduce((a, h) => a + byId[h.id].trisFar, 0), far = houses.reduce((a, h) => a + byId[h.id].trisFar, 0);
  const blocks = new Set(houses.map((h) => h.side + ':' + Math.floor(h.s / 60))).size;
  const most = Math.max(...kit.variants.map((v) => v.tris));
  check('130. Houses light enough for a laptop', tris < 600000 && most < 2500 && blocks < 70,
    `${houses.length} houses: ${(tris / 1000).toFixed(0)}k triangles in full detail (${(far / 1000).toFixed(0)}k far), the biggest house ${most}, ${blocks} blocks of street, one material`);
}

process.exit(fails ? 1 : 0);
