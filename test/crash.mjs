// Crashes (crash.js + track.js wallContacts / resetCar): hits at the point of contact, rolling over, R and the ghost.
// Run from the game folder: node test/crash.mjs (part of node test/all.mjs). Research and sources: CRASH_NOTES.md.
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, groundAt, locate, resetCar, placeOnGrid, carHalf, carBoxAhead } from '../track.js';
import { restitution, stepTip, createTip, onWheels, isGhost, stepGhost, carsCollide, boxesOverlap, ghostSteps, contact, CRASH } from '../crash.js';
import { createLaps, startLaps, stepLaps } from '../laps.js';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

const DT = 1 / 240, G = 9.81;
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false };
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const track = makeTrack(), P = track.points;
const kmh = (c) => Math.hypot(c.vx, c.vy) * 3.6;
const roadAngle = (c, st) => Math.atan2(Math.sin(c.yaw - Math.atan2(st.loc.ty, st.loc.tx)), Math.cos(c.yaw - Math.atan2(st.loc.ty, st.loc.tx)));
const T = (k) => track.turns.find((t) => t.name.startsWith(`T${k} `)).i;
// a car on the road at point s, turned angDeg toward the right-hand wall, moving at kmh along its nose
function aimed(s, angDeg, speed) {
  const p = P[s], car = createCar(spec);
  car.x = p.x; car.y = p.y; car.yaw = p.heading - angDeg * Math.PI / 180; car.vx = speed / 3.6; car.gear = 3;
  return { car, st: { hint: s } };
}
// a car beside the right-hand edge, pointing along the road, sliding sideways into it
function sliding(s, speed, gap = 0.3) {
  const p = P[s], car = createCar(spec), g = groundAt(track, locate(track, p.x, p.y, s));
  const off = -(sideWall(g, -1) - carHalf(car).width - gap), lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
  car.x = p.x + lx * off; car.y = p.y + ly * off; car.yaw = p.heading; car.vy = -speed / 3.6; car.gear = 3;
  return { car, st: { hint: s } };
}
const energy = (c) => 0.5 * c.spec.mass * (c.vx * c.vx + c.vy * c.vy) + 0.5 * c.Iz * c.r * c.r;
// run until the first wall hit, then on; reports the speed just before, just after and later
function crash(car, st, secs = 3, input = NONE) {
  const out = { before: null, after: null, later: null, maxR: 0, maxRoll: 0, gained: 0, past: -Infinity, hitStep: -1 };
  for (let k = 0; k < 240 * secs; k++) {
    const v0 = kmh(car), e0 = energy(car);
    trackStep(track, car, input, DT, st);
    if (st.hitWall > 0 && e0 > 0.05 * car.spec.mass) out.gained = Math.max(out.gained, energy(car) / e0 - 1);
    if (st.hitWall > 0 && out.hitStep < 0) { out.hitStep = k; out.before = v0; out.after = kmh(car); out.hitVn = st.hitWall; out.vxAfter = car.vx; out.rAfter = car.r; }
    if (out.hitStep >= 0 && k === out.hitStep + 24) out.later = kmh(car);
    if (out.hitStep >= 0 && k === out.hitStep + 240) out.angle1s = roadAngle(car, st);
    out.maxR = Math.max(out.maxR, Math.abs(car.r)); out.maxRoll = Math.max(out.maxRoll, Math.abs(car.tip?.phi || 0));
    const g = groundAt(track, st.loc), H = carHalf(car), rel = roadAngle(car, st);
    out.past = Math.max(out.past, Math.abs(st.d) + Math.abs(H.length * Math.sin(rel)) + Math.abs(H.width * Math.cos(rel)) - sideWall(g, Math.sign(st.d) || 1) - 0.3);
  }
  return out;
}
// (Dec 21: the city spot is one with no front yard on the right, the rail spot one where the boundary plan, edges.js, keeps
// a rail; 2600 is open ground to the summit's boulder line now)
const CITY = 3795, RAIL = 3030, RIVER = 1250;

// 300. head-on at 100 km/h into a city wall: almost all the speed is lost (restitution about 0.12 at speed)
{
  // (a car moves 12 cm in a step: whether its second corner is in at once or a step later is chance, and it bounces the harder then; so from twelve spots)
  const { car, st } = aimed(CITY, 89, 100), r = crash(car, st), all = [r.later]; for (let j = 1; j < 12; j++) { const b = aimed(CITY, 89, 100); b.car.x += Math.cos(b.car.yaw) * j * 0.0096; b.car.y += Math.sin(b.car.yaw) * j * 0.0096; all.push(crash(b.car, b.st, 2).later); }
  const mean = all.reduce((a, b) => a + b, 0) / 12, most = Math.max(...all);
  check('Head-on into a city wall at 100 km/h', r.hitStep >= 0 && mean < 23 && most < 36 && r.past < 0.05,
    `${r.before.toFixed(0)} km/h before, ${mean.toFixed(0)} km/h 0.1 s after over twelve hits, ${most.toFixed(0)} at most (crash tests: restitution 0.12 at 65 km/h), never through the wall`);
}
// 301. a slow bump bounces: restitution about 0.45 at 18 km/h and below
{
  const { car, st } = aimed(CITY, 90, 12), r = crash(car, st, 2);
  const e = r.later / r.before;
  check('Slow bump at 12 km/h bounces back', e > 0.25 && e < 0.6, `bounces back at ${e.toFixed(2)} of its speed into the wall (crash tests: about 0.45)`);
}
// 302. glancing hit: keeps most of its speed and runs on along the wall
{
  const { car, st } = aimed(CITY, 10, 120), r = crash(car, st);
  check('Glancing 10 deg at 120 km/h: slides on along the wall', r.later > 0.8 * r.before && Math.abs(r.angle1s) < Math.PI / 4,
    `${r.before.toFixed(0)} km/h before, ${r.later.toFixed(0)} km/h 0.1 s after, pointing ${(r.angle1s * 57.3).toFixed(0)} deg off the road 1 s later`);
}
// 303. a corner hit spins the car by itself; the same hit on the body's middle does not
{
  const car = createCar(spec); car.vx = 20;
  const H = carHalf(car), ah = carBoxAhead(car);
  const corner = contact(car, ah + H.length, -H.width, -1, 0, 0.12, 0.5), rCorner = car.r;   // front right corner into a wall ahead
  const car2 = createCar(spec); car2.vy = -10;
  contact(car2, 0, -H.width, 0, 1, 0.12, 0.5);
  const { car: c3, st } = aimed(CITY, 30, 100), r = crash(c3, st);
  check('Front corner into a wall: the car turns; a square side hit: it does not', Math.abs(rCorner) > 0.5 && Math.abs(car2.r) < 1e-9 && Math.abs(r.rAfter) > 1,
    `corner hit at 72 km/h: turns at ${rCorner.toFixed(2)} rad/s; flat side hit: ${car2.r.toFixed(2)} rad/s; 30 deg into a city wall at 100 km/h: ${r.rAfter.toFixed(2)} rad/s right after`);
  void corner;
}
// 304. no hit ever adds energy
{
  let worst = 0;
  for (const [s, a, v] of [[CITY, 89, 100], [CITY, 30, 100], [CITY, 10, 150], [RAIL, 25, 100], [RAIL, 60, 80], [RIVER, 40, 90], [T(14) + 5, 20, 70]]) {
    const { car, st } = aimed(s, a, v); worst = Math.max(worst, crash(car, st, 2).gained);
  }
  check('No hit adds energy', worst < 1e-6, `most energy gained in any wall-hit step: ${(worst * 100).toFixed(4)}% (speed and spin after never exceed before)`);
}
// 305. cornering can never tip the car: SSF = half track / cg height = 1.51 g for the Sabre (NHTSA)
{
  const ssf = spec.track / 2 / spec.cgHeight;
  const tipAt = (g) => { const car = createCar(spec); car.tip = createTip(); car.ay = -g * G; for (let k = 0; k < 240; k++) stepTip(car, DT); return Math.abs(car.tip.phi); };
  check('Hard cornering never tips it over', tipAt(1.2) === 0 && tipAt(ssf + 0.05) > 0.1,
    `SSF ${ssf.toFixed(2)} g: at 1.2 g sideways (more than its tyres give) the wheels stay down; at ${(ssf + 0.05).toFixed(2)} g it would tip`);
}
// 306. tripped rollover: sliding sideways into the river's low barrier (a low, wide car takes more speed to go over than a saloon)
let over = 60; while (over < 140) { const { car, st } = sliding(RIVER, over); if (crash(car, st, 4).maxRoll > Math.PI / 2) break; over += 10; }
{
  const roll = (v) => { const { car, st } = sliding(RIVER, v); return crash(car, st, 4).maxRoll * 57.3; };
  const slow = roll(25), fast = roll(over);
  check('Sliding sideways into the low river barrier: slow lifts two wheels, fast rolls it over', slow > 2.5 && slow < 56 && fast > 90 && over <= 130,
    `25 km/h: rolls ${slow.toFixed(0)} deg and lands back; ${over} km/h: rolls ${fast.toFixed(0)} deg (tipping point ${(Math.atan2(spec.track / 2, spec.cgHeight) * 57.3).toFixed(0)} deg)`);
}
// 307. upside down: slides to a stop, the wheels do nothing
{
  let car, st; for (let v = over; v <= over + 60; v += 5) { ({ car, st } = sliding(RIVER, v)); crash(car, st, 4); if (Math.abs(car.tip.phi) > 2.1) break; }          // (some roll right round and land on their wheels: the first speed that leaves it lying)
  const onRoof = Math.abs(car.tip.phi) > 2.1, x0 = car.x, y0 = car.y;
  crash(car, st, 2, { throttle: 1, brake: 0, steer: 1, handbrake: false });
  check('On its roof: the body slides to a stop, throttle does nothing', onRoof && Math.hypot(car.x - x0, car.y - y0) < 0.05,
    `rolled to ${(Math.abs(car.tip.phi) * 57.3).toFixed(0)} deg, stopped; 2 s of full throttle and steering moved it ${(Math.hypot(car.x - x0, car.y - y0) * 100).toFixed(1)} cm`);
}
// 308. tall city walls meet the car at body height: no flips; a guardrail hit as it is tested (25 deg, 100 km/h,
//      NASEM 28589) sends the car back along the road on its wheels
{
  const { car: c1, st: s1 } = sliding(CITY, 120), wall = crash(c1, s1, 3).maxRoll;
  const { car, st } = aimed(RAIL, 25, 100), r = crash(car, st);
  check('City walls never flip it; a rail hit at 25 deg sends it back along the road', wall < 0.98 && r.maxRoll < 0.98 && r.past < 0.05 && Math.abs(r.angle1s) < Math.PI / 3,
    `sideways at 120 km/h into a city wall: rolls at most ${(wall * 57.3).toFixed(0)} deg; 25 deg into a rail at 100 km/h: rolls ${(r.maxRoll * 57.3).toFixed(0)} deg, ${(r.angle1s * 57.3).toFixed(0)} deg off the road 1 s later`);
}
// 309. R: back on the road 10 m behind, upright, standing, in 1st
{
  const { car, st } = sliding(RIVER, 70); crash(car, st, 3);
  const s0 = st.s; car.gear = 4;
  resetCar(track, car, st, DT);
  const back = ((s0 - st.s) % track.length + track.length) % track.length;
  check('R: back on the road behind, upright, standing still', Math.abs(back - CRASH.resetBack) < 1 && Math.abs(st.d) < 0.5 && car.tip.phi === 0 && kmh(car) === 0 && car.gear === 1,
    `${back.toFixed(1)} m behind, ${st.d.toFixed(2)} m off the middle, roll ${car.tip.phi}, ${kmh(car)} km/h, gear ${car.gear}`);
}
// 310. R in a timed lap: moving back never counts as progress, and never past the start line
{
  const lp = createLaps(track.length, 150); startLaps(lp); lp.countdown = 0; lp.running = true; lp.u = 0;
  let s = 150; for (; s < 150 + track.length * 0.25; s += 1) stepLaps(lp, s % track.length, DT);
  const before = lp.next; stepLaps(lp, (s - 10) % track.length, DT); const after = lp.next;
  let again = 0; for (let k = 0; k < 10; k++) stepLaps(lp, (s - 10 + k) % track.length, DT), again = lp.next;
  check('R in a timed lap: no checkpoint gained', after === before && again === before && lp.valid !== false,
    `checkpoints passed: ${before} before, ${after} after going 10 m back, ${again} after driving back up`);
}
// 311. the ghost: 2 s, passes through cars, still stopped by walls, stays while overlapping
{
  const { car, st } = aimed(CITY, 0, 0); resetCar(track, car, st, DT);
  const other = createCar(spec); Object.assign(other, { x: car.x, y: car.y, yaw: car.yaw });
  const steps = ghostSteps(DT); let n = 0; const ghostAtStart = carsCollide(car, other);
  for (let k = 0; k < steps + 10; k++) { stepGhost(car, []); if (isGhost(car)) n++; }
  const { car: c2, st: st2 } = aimed(CITY, 89, 60); resetCar(track, c2, st2, DT); c2.yaw -= 1.5; c2.vx = 60 / 3.6; c2.gear = 3;
  const r = crash(c2, st2, 1.5);
  const c3 = createCar(spec); Object.assign(c3, { x: other.x, y: other.y, yaw: other.yaw, ghost: 1 });
  stepGhost(c3, [other]); const stays = isGhost(c3); other.x += 10; stepGhost(c3, [other]);
  check('Ghost after R: 2 s, through other cars, never through walls', !ghostAtStart && Math.abs(n - steps) <= 1 && r.hitStep >= 0 && r.past < 0.05 && stays && !isGhost(c3) && boxesOverlap(car, { ...other, x: car.x }),
    `ghost for ${(n * DT).toFixed(2)} s; a ghost hits the wall and stops (${r.past < 0.05 ? 'held' : 'went through'}); stays a ghost while on top of another car, ends once clear`);
}
// 312. same inputs, same result: a run with R on a set step, twice
{
  const run = () => {
    const { car, st } = aimed(CITY, 30, 110);
    for (let k = 0; k < 240 * 3; k++) { if (k === 400) resetCar(track, car, st, DT); trackStep(track, car, { ...NONE, throttle: k > 400 ? 1 : 0, steer: k > 500 ? 0.3 : 0 }, DT, st); }
    return [car.x, car.y, car.yaw, car.vx, car.vy, car.r, car.tip.phi, car.ghost].join(',');
  };
  const a = run(), b = run();
  check('Same inputs, same result (ready for multiplayer)', a === b, 'two runs with R on step 400 end in exactly the same state');
}
// 313. cost: a wall contact step is cheap
{
  const { car, st } = sliding(CITY, 40); const t0 = performance.now(); let k = 0;
  for (; k < 2400; k++) trackStep(track, car, NONE, DT, st);
  const ms = (performance.now() - t0) / k;
  check('A step with wall contacts stays cheap', ms < 0.1, `${(ms * 1000).toFixed(1)} microseconds per step against the wall (240 a second)`);
}
// 314. restitution follows the crash data
check('Restitution follows the crash tests', Math.abs(restitution(5) - 0.45) < 1e-9 && Math.abs(restitution(18) - 0.12) < 1e-9 && restitution(30) === 0.12 && restitution(0.2) === 0,
  `0.45 at 18 km/h, 0.12 at 65 km/h (arXiv physics/0601168), 0.12 above, nothing below 1 km/h`);

// 315. his case (Dec 20): a shallow hit at 120 km/h, then full throttle along the wall. Friction takes mu x how hard
//      the car presses (crash models use 0.15 sliding, steel on steel 0.42-0.57; we use 0.5), so it never speeds the
//      car up, and a light scrape costs little, as in real life (NASCAR Martinsville 2022)
{
  // (since the front yards (Dec 21) the right side's house fronts step back and forward along the start straight, and
  //  the Sabre bounced off the side of a house there and never scraped; from 3795, a stretch with no yards on the
  //  right, both cars scrape. The open-road run from there meets the next bend too, so it is the same stretch driven
  //  clear of the wall: scraping must still never beat it)
  const P0 = 3795, full = { ...NONE, throttle: 1 };
  const go = (yawDeg, steer) => { const p = P[P0], car = createCar(spec); car.x = p.x; car.y = p.y; car.yaw = p.heading - yawDeg * Math.PI / 180; car.vx = 120 / 3.6; car.gear = 4;
    const st = { hint: P0 }; let touched = 0, low = 999;
    for (let k = 0; k < 240 * 5; k++) { trackStep(track, car, { ...full, steer }, DT, st); if (st.hitWall > 0) touched++; low = Math.min(low, kmh(car)); }
    return { v: kmh(car), touched, low }; };
  const scrape = go(8, -0.05), open = go(0, 0);
  check('Scraping a wall at full throttle never beats the open road', scrape.touched > 96 && scrape.low < 115 && scrape.v <= open.v + 0.5,
    `120 km/h at 8 deg into the city wall, then full throttle along it for 5 s: drops to ${scrape.low.toFixed(0)} km/h, ends at ${scrape.v.toFixed(0)} km/h (open road: ${open.v.toFixed(0)} km/h), touching the wall ${(scrape.touched / 240).toFixed(1)} s`);
}

// 316. up on two wheels: those two tyres carry the whole car (twice their load), so they grip less, by the tyres'
//      own load sensitivity (the same rule the tyre model uses)
{
  const side = (phi) => { const p = P[5], car = createCar(spec); car.x = p.x; car.y = p.y; car.yaw = p.heading; car.vx = 60 / 3.6; car.gear = 3;
    car.tip = { ...createTip(), phi, piv: phi ? 0 : -1 };
    const st = { hint: 5 }; let ay = 0; for (let k = 0; k < 48; k++) { trackStep(track, car, { ...NONE, steer: -1 }, DT, st); ay = Math.max(ay, Math.abs(car.ay)); }
    return ay / G; };
  const up = side(0), tipped = side(0.3);
  check('Up on two wheels: less grip', tipped < up && tipped > 0.7 * up,
    `most sideways grip in a hard turn at 60 km/h: ${up.toFixed(2)} g on four wheels, ${tipped.toFixed(2)} g tipped up on two (load sensitivity ${spec.loadSensitivity ?? 0.1})`);
}

// 318. put on the grid (a timed lap, the benchmark) after a roll: on its wheels and able to drive off
{
  const car = createCar(spec), st = placeOnGrid(track, car, 20); car.tip = { ...createTip(), phi: Math.PI, onBody: true }; car.ghost = 100;
  Object.assign(car, createCar(spec)); Object.assign(st, placeOnGrid(track, car, 0));
  const stood = onWheels(car) && car.tip.phi === 0 && !isGhost(car);
  for (let k = 0; k < 240 * 3; k++) trackStep(track, car, { ...NONE, throttle: 1 }, DT, st);
  check('Put on the start line after a roll: on its wheels, and it drives', stood && kmh(car) > 30, `${stood ? 'upright' : 'still rolled'}, ${kmh(car).toFixed(0)} km/h after 3 s of throttle`);
}

process.exit(fails ? 1 : 0);
