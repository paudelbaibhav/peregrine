// Steps 4-5 of the city plan: the street props (props.js). They stand only in front yards and on house steps (never
// on a road or in a house), the ones the car can reach break and cost it only a little speed, a broken prop no longer
// collides, and nothing else in the driving changes.
//   node test/props.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, carHalf, carBoxAhead } from '../track.js';
import { housePlan, allHouses } from '../houses.js';
import { placeProps, makePropHits, PROPS } from '../props.js';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

const DT = 1 / 240;
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const root = new URL('../', import.meta.url).pathname;
const kit = JSON.parse(fs.readFileSync(root + 'houses/houses.json'));
const track = makeTrack(), P = track.points, n = P.length;
const plan = housePlan(track, kit);
const placed = placeProps(track, plan, kit);
const items = placed.items;
const nearest = (x, y) => { let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
const lat = (q, x, y) => -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading);

// 330. where props stand: off every road and its verge, inside the yard's wall line if the car can reach it, never in a house
{
  let onRoad = 0, outside = 0, inHouse = 0;
  for (const it of items) for (const c of it.circles) {
    const q = P[nearest(c.x, c.y)], d = lat(q, c.x, c.y), s = Math.sign(d) || 1;
    if (Math.abs(d) - c.r < q.wall - 0.05) onRoad++;                         // nearer the road than the old wall line
    if (it.reach && !it.alley && Math.abs(d) + c.r > sideWall(q, s) + 0.02) outside++; if (it.alley && track.net.roadGap(c.x, c.y) < c.r - 0.14) onRoad++;    // a reachable prop past the house fronts
    for (const h of allHouses(plan)) {
      const dx = c.x - h.x, dy = c.y - h.y; if (dx * dx + dy * dy > 100) continue;
      const t = dx * h.nx + dy * h.ny, u = -dx * h.ny + dy * h.nx;
      if (t > (it.alley ? 0.02 : 0.5) && t < h.depth && Math.abs(u) < h.width / 2 - 0.05) inHouse++;
    }
  }
  check('330. Props stand in front yards and on steps only', items.length > 300 && onRoad === 0 && outside === 0 && inHouse === 0,
    `${items.length} props (${items.filter((i) => i.reach).length} in reach of the car): ${onRoad} on a road or verge, ${outside} reachable past a house front, ${inHouse} inside a house`);
}

// a car driven at speed s through the first reachable prop of a kind, from the road side, square to the street
function smash(kind, kmh) {
  const it = items.find((i) => i.kind === kind && i.reach);
  const hits = makePropHits(items);
  const q = P[nearest(it.x, it.y)], side = Math.sign(lat(q, it.x, it.y)) || 1;
  const car = createCar(spec);
  const nx = -Math.sin(q.heading) * side, ny = Math.cos(q.heading) * side;   // toward the prop, across the road
  // start 5 m before it, aimed at it, along the road at 20 deg (a slide into the yard)
  const yaw = Math.atan2(it.y - (it.y - ny * 1.6 - Math.sin(q.heading) * 4.5), it.x - (it.x - nx * 1.6 - Math.cos(q.heading) * 4.5));
  car.x = it.x - nx * 1.6 - Math.cos(q.heading) * 4.5 - Math.cos(yaw) * carBoxAhead(car); car.y = it.y - ny * 1.6 - Math.sin(q.heading) * 4.5 - Math.sin(yaw) * carBoxAhead(car);
  car.yaw = yaw; car.vx = kmh / 3.6; car.gear = 3;
  const t2 = { ...track, props: hits };
  const st = { hint: nearest(car.x, car.y) };
  let ev = null, before = 0, after = 0;
  for (let k = 0; k < 240 * 1.5; k++) {
    const v0 = Math.hypot(car.vx, car.vy) * 3.6;
    trackStep(t2, car, { throttle: 0, brake: 0, steer: 0 }, DT, st);
    if (st.hitProp && !ev) { ev = st.hitProp; before = v0; after = Math.hypot(car.vx, car.vy) * 3.6; }
  }
  return { ev, before, after, broken: hits.isBroken(it.id), hits, it };
}
// 331. a pot breaks and costs almost nothing; a fence breaks and costs a little; neither stops the car
{
  const pot = smash('pot', 60), fence = smash('fence', 60), wood = smash('wood', 60);
  const dPot = pot.before - pot.after, dFence = fence.before - fence.after, dWood = wood.before - wood.after;
  check('331. Props break and barely slow the car', pot.ev && fence.ev && wood.ev && pot.broken && fence.broken && dPot < 1 && dFence < 3 && dWood < 8 && pot.ev.speed > 10,
    `at 60 km/h: a pot costs ${dPot.toFixed(2)} km/h and flies off at ${Math.hypot(pot.ev.vx, pot.ev.vy).toFixed(1)} m/s; a fence section ${dFence.toFixed(2)} km/h; a stack of firewood ${dWood.toFixed(1)} km/h`);
}
// 332. a broken prop no longer collides; restored, it does again
{
  const r = smash('pot', 40), car = createCar(spec);
  const o = r.it.circles[0];
  car.x = o.x; car.y = o.y; car.yaw = 0; car.vx = 10; car.gear = 2;
  const again = r.hits.hit(car, carHalf(car), carBoxAhead(car));
  r.hits.restore(r.it.id);
  const car2 = createCar(spec); car2.x = o.x - 2.0; car2.y = o.y; car2.yaw = 0; car2.vx = 10;
  let back = null; for (let k = 0; k < 120 && !back; k++) { car2.x += car2.vx * DT * Math.cos(car2.yaw); back = r.hits.hit(car2, carHalf(car2), carBoxAhead(car2)); }
  check('332. A broken prop is gone until it comes back', !again && !!back, `driving through the broken pot: ${again ? 'hit again' : 'nothing'}; once restored: ${back ? 'hit' : 'nothing'}`);
}
// 333. the props change nothing in the driving on the road: a lap's worth of road points never meets one
{
  let near = Infinity;
  for (const it of items) if (it.reach) for (const c of it.circles) { const q = P[nearest(c.x, c.y)]; near = Math.min(near, Math.abs(lat(q, c.x, c.y)) - c.r - q.width / 2); }
  check('333. Nothing on the road itself', near > 0.6, `the nearest prop stands ${near.toFixed(2)} m past the road edge (the verge is ${(P[0].wall - P[0].width / 2).toFixed(1)} m)`);
}
// 334. the street life: poles with cables, shop signs, washing, and the potters' rows of pots
{
  const pots = items.filter((i) => i.kind.startsWith('pot')).length;
  check('334. Street life', placed.poles.length >= 15 && placed.wires.length >= 50 && placed.signs.length >= 60 && placed.washing.length >= 20 && pots > 300,
    `${pots} pots, ${items.filter((i) => i.kind === 'fence').length} fence sections, ${placed.poles.length} electric poles with ${placed.wires.length} cables, ${placed.signs.length} shop signs, ${placed.washing.length} washing lines`);
}
// (Dec 22) the city runs over the start of the lap: poles stand along both halves, none too far from the next
{
  const L = track.length, u = (s) => (s + 1000) % L, by = (side) => placed.poles.filter((p) => p.side === side).map((p) => u(p.s)).sort((a, b) => a - b), late = placed.poles.filter((p) => p.s < 700).length;
  const widest = Math.max(...[1, -1].flatMap((sd) => by(sd).slice(1).map((v, k) => v - by(sd)[k])));
  const over = placed.wires.filter((w) => { const f = (q) => P[nearest(q[0], q[1])].s; const a = f(w.a), b = f(w.b); return Math.abs(a - b) > L / 2; }).length;
  check('Electric poles in both halves of the city', late >= 8, `${late} poles past the start of the lap, ${placed.poles.length - late} before it; the longest stretch of one side with none ${widest.toFixed(0)} m; ${over} cables cross s = 0`);
}
// 335. cheap: one physics step's prop check
{
  const hits = makePropHits(items), car = createCar(spec), it = items.find((i) => i.reach);
  car.x = it.x + 6; car.y = it.y; car.vx = 20;
  const t0 = performance.now(); for (let k = 0; k < 20000; k++) hits.hit(car, carHalf(car), carBoxAhead(car)); const us = (performance.now() - t0) / 20000 * 1000;
  check('335. Props cost the physics almost nothing', us < 20, `${us.toFixed(2)} microseconds a step next to a yard (240 steps a second)`);
}
process.exit(fails ? 1 : 0);
