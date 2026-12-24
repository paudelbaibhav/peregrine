// The first house (Dec 24 2026): its drive, yard and garage as the car meets them (homestead.js, track.js), and the land under them.
// Run from the game folder:   node test/home.mjs   (part of node test/all.mjs; every car there is drives it here, whatever CAR says)
import { makeTrack, trackStep, groundAt, locate, standAt, resetCar, carHalf, carBoxAhead, placeOnGrid } from '../track.js';
import { createCar } from '../physics.js';
import { specOf } from '../car.js';
import { CARS } from '../cars/index.js';
import { loadGroundNode } from '../ground.js';
import { PLAN, driveMid } from '../homestead.js';

let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const DT = 1 / 240, ground = await loadGroundNode(), track = makeTrack(), home = track.home; track.ground = ground;
if (!home || !ground) { console.log('no home in this world: skipped'); process.exit(0); }
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: false }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), Y = PLAN.yard, G = PLAN.garage;
const cars = []; for (const c of CARS) { const s = specOf(await import('../cars/' + c.file)); if (s && !s.race) cars.push([c.title, s]); }

// how deep the body stands in any of the home's walls (m, 0 = nowhere)
function inside(car) { const H = carHalf(car), ah = carBoxAhead(car), c = Math.cos(car.yaw), s = Math.sin(car.yaw), cx = car.x + c * ah, cy = car.y + s * ah; let most = 0;
  for (const b of home.near(cx, cy, 4)) { const dx = cx - b.x, dy = cy - b.y, cc = Math.abs(c * b.ax + s * b.ay), cs = Math.abs(-c * b.ay + s * b.ax), da = Math.abs(dx * b.ax + dy * b.ay), db = Math.abs(-dx * b.ay + dy * b.ax), dl = Math.abs(dx * c + dy * s), dw = Math.abs(-dx * s + dy * c);
    const p = Math.min(b.hu + H.length * cc + H.width * cs - da, b.hv + H.length * cs + H.width * cc - db, H.length + b.hu * cc + b.hv * cs - dl, H.width + b.hu * cs + b.hv * cc - dw); most = Math.max(most, p); } return most; }
// a driver who follows a line of spots (u, v) at a speed, forwards or backwards, and stops at its end
function drive(car, st, line, { speed = 5, back = false, limit = 40, stop = true } = {}) {
  let k = 1, hit = 0, jump = 0, t = 0, z = st.z, deep = 0; const pts = line.map(([u, v]) => home.toWorld(u, v)), lock = car.spec.maxSteerDeg * Math.PI / 180;
  for (; t < limit; t += DT) {
    const look = 3.2 + 0.25 * Math.abs(car.vx); while (k < pts.length - 1 && Math.hypot(pts[k][0] - car.x, pts[k][1] - car.y) < look) k++;
    const [px, py] = pts[k], left = Math.hypot(px - car.x, py - car.y), ahead = (px - car.x) * Math.cos(car.yaw) + (py - car.y) * Math.sin(car.yaw), side = -(px - car.x) * Math.sin(car.yaw) + (py - car.y) * Math.cos(car.yaw);
    if (k === pts.length - 1 && (left < 0.8 || (back ? ahead > 0 : ahead < 0))) break;
    const want = 2 * side / (left * left), steer = clamp(Math.atan(want * car.spec.wheelbase) / lock, -1, 1), v = Math.hypot(car.vx, car.vy), go = Math.min(speed, k === pts.length - 1 && stop ? 1 + left * 0.8 : 99);
    const push = clamp((go - v) * 0.35, 0, 0.35), slow = clamp((v - go) * 0.3, 0, 0.6), input = { ...NONE, steer, throttle: back ? slow : push, brake: back ? push : slow };
    trackStep(track, car, input, DT, st); hit = Math.max(hit, st.hitWall); jump = Math.max(jump, Math.abs(st.z - z)); z = st.z; deep = Math.max(deep, inside(car));
  }
  if (stop) for (let i = 0; i < 480 && Math.hypot(car.vx, car.vy) > 0.05; i++) { trackStep(track, car, { ...NONE, brake: car.vx > 0 ? 0.5 : 0, throttle: car.vx > 0 ? 0 : 0.3 }, DT, st); hit = Math.max(hit, st.hitWall); }
  return { hit, jump, t, deep, done: t < limit };
}
const bend = (a, b) => { const L = []; for (let v = a; a < b ? v <= b : v >= b; v += a < b ? 2 : -2) L.push([driveMid(v), v]); return L; };
const UP = [[13, -3.5], [9, -3.4], [5, -1.6], [2.2, 2], [0.6, 6], [0, 10], ...bend(14, 44), [4.4, 47], [2, 50.4], [-3, 52.6], [-9, 53.6], [-14, 53.6], [-16.6, 53.6]];
const DOWN = [[8, 55.4], [5.6, 52.4], [5, 48], ...bend(44, 12), [-0.4, 8], [-2.4, 3], [-6.5, -1.5], [-12, -3.2], [-22, -3.5]];

// every car: out of the yard, down the drive and onto the road; up from the road, over the yard and into the garage; backwards out again
{
  const bad = []; let slowest = 0, step = 0, seen = 0;
  for (const [title, spec] of cars) {
    const car = createCar(spec), st = standAt(track, car, home.stand); for (let i = 0; i < 240; i++) trackStep(track, car, NONE, DT, st);
    const at0 = inside(car), a = drive(car, st, DOWN, { stop: false }), out = !home.holds(car.x, car.y) && Math.abs(st.d) < 7;
    const [x, y] = home.toWorld(16, -3.5); standAt(track, car, { x, y, yaw: home.stand.yaw + (180 - PLAN.stand.yaw) * Math.PI / 180 }); const st2 = { hint: home.i, z: groundAt(track, locate(track, x, y, home.i)).height }; car.vx = car.vy = car.r = 0;
    const b = drive(car, st2, UP), p = home.toLocal(car.x, car.y), H = carHalf(car), nose = p[0] - H.length - Math.abs(carBoxAhead(car)), tail = p[0] + H.length + Math.abs(carBoxAhead(car)), fits = home.inGarage(car.x, car.y) && nose > G.u0 + G.wall && tail < G.u1;
    const c = drive(car, st2, [[p[0], p[1]], [-10, 53.6], [-4, 53.6], [2, 53.4], [8, 53]], { back: true, speed: 3 }), q = home.toLocal(car.x, car.y);
    seen++; slowest = Math.max(slowest, a.t, b.t); step = Math.max(step, a.jump, b.jump, c.jump);
    const wrong = [at0 > 0 && 'stands in a wall', a.hit && `hit something on the way down (${a.hit.toFixed(1)} m/s)`, !out && 'did not reach the road', b.hit && `hit something on the way up (${b.hit.toFixed(1)} m/s)`, !fits && `does not stand in the garage (${p.map((e) => e.toFixed(1))})`, c.hit && `hit something backing out (${c.hit.toFixed(1)})`, q[0] < 2 && `is not out of the garage (${q.map((e) => e.toFixed(1))})`].filter(Boolean);
    if (wrong.length) bad.push(`${title}: ${wrong.join(', ')}`);
  }
  check('every car drives down the drive to the road, up again, into the garage and backs out, and touches nothing', !bad.length && seen >= 21, bad.length ? bad.join(' | ') : `${seen} cars, the slowest way ${slowest.toFixed(0)} s`);
  check('no step under the wheels on the way', step < 0.02, `the height never changes by more than ${(step * 1000).toFixed(1)} mm in a 240th of a second`);
}
// into everything there is, at 45 km/h, from four sides: it stops the car, nothing is driven through
{
  const spec = cars[0][1]; let worst = 0, missed = [], n = 0, through = 0;
  for (const b of home.boxes) for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = sa * b.ax - sb * b.ay, ny = sa * b.ay + sb * b.ax, far = (sa ? b.hu : b.hv) + 4.2, x = b.x + nx * far, y = b.y + ny * far; if (!home.holds(x, y) || home.toLocal(x, y)[1] < 15) continue;
    const car = createCar(spec), st = standAt(track, car, { x, y, yaw: Math.atan2(-ny, -nx) }); if (inside(car) > 0.02) continue; car.vx = 12.5; let hit = 0;
    for (let i = 0; i < 200; i++) { trackStep(track, car, NONE, DT, st); hit = Math.max(hit, st.hitWall); worst = Math.max(worst, inside(car)); } n++; if (hit < 1) missed.push(b.what); const [u, v] = home.toLocal(car.x, car.y); if (!home.holdsUV(u, v)) through++;
  }
  check('house, garage, walls, gate and posts all stop a car', n > 20 && !missed.length && !through, `${n} hits at 45 km/h, ${missed.length} without a knock${missed.length ? ' (' + missed.join(', ') + ')' : ''}, ${through} through`);
  check('... and the body never stays inside one', worst < 0.09, `at most ${(worst * 100).toFixed(1)} cm deep for a moment`);
}
// somebody who drives like mad in the yard for two minutes, over and over
{
  let seed = 5; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let lost = 0, worst = 0, nan = 0, left = 0;
  for (let run = 0; run < 12; run++) { const car = createCar(cars[Math.floor(R() * cars.length)][1]), st = standAt(track, car, home.stand); let input = NONE;
    for (let i = 0; i < 240 * 20; i++) { if (i % 120 === 0) { const back = R() < 0.35; input = { throttle: back ? 0 : R(), brake: back ? 0.8 : 0, steer: R() * 2 - 1, handbrake: R() < 0.1 }; } trackStep(track, car, input, DT, st);
      const [u, v] = home.toLocal(car.x, car.y); if (!Number.isFinite(car.x + car.z)) { nan++; break; } if (v < 10) { left++; break; } if (!home.holdsUV(u, v)) { lost++; break; } worst = Math.max(worst, inside(car)); } }
  check('nobody gets out of the yard but by the gate', lost === 0 && nan === 0, `12 wild drives, ${left} left by the gate, ${lost} through a wall, at most ${(worst * 100).toFixed(1)} cm into one`);
}
// what is under it
{
  let high = -9, n = 0, low = 9; for (let v = PLAN.road + 0.6; v < 70; v += 0.25) for (let u = Y.u0 - 1; u <= Y.u1 + 1; u += 0.25) { if (!home.pavedUV(u, v)) continue; const [x, y] = home.toWorld(u, v), o = ground.height(x, y) - home.heightAt(u, v); n++; high = Math.max(high, o); }
  check('the land nowhere comes through the paving', high < -0.04, `${n} spots, the land at least ${(-high * 100).toFixed(0)} cm under it`);
  let float = []; for (const b of home.boxes) for (const s of [-1, 1]) for (const f of [-1, 0, 1]) { const u = b.u + Math.cos(b.ang) * b.hu * f - Math.sin(b.ang) * b.hv * s, v = b.v + Math.sin(b.ang) * b.hu * f + Math.cos(b.ang) * b.hv * s, [x, y] = home.toWorld(u, v), gap = home.z0 + b.lo - (home.pavedUV(u, v) ? home.heightAt(u, v) : ground.height(x, y)); low = Math.min(low, -gap); if (gap > -0.02) float.push(b.what); }
  check('every wall goes down into the ground', !float.length, float.length ? [...new Set(float)].join(', ') : `at least ${(low * 100).toFixed(0)} cm`);
  // the way in: road, mouth and drive meet without a step
  let step = 0; for (let u = -5; u <= 5; u += 0.5) { let z = null; for (let v = 6; v < 60; v += 0.05) { if (v > 12.8 && Math.abs(u - driveMid(v)) > 3.2) break; const [x, y] = home.toWorld(u, v), g = groundAt(track, locate(track, x, y, home.i)).height; if (z !== null) step = Math.max(step, Math.abs(g - z)); z = g; } }
  check('road, drive and yard run into each other', step < 0.03, `at most ${(step * 1000).toFixed(0)} mm in 5 cm`);
}
// R, and the empty places
{
  const car = createCar(cars[0][1]), st = standAt(track, car, home.stand); car.x += 3; trackStep(track, car, NONE, DT, st); resetCar(track, car, st, DT); const a = Math.hypot(car.x - home.stand.x, car.y - home.stand.y);
  const [x, y] = home.toWorld(driveMid(30) + 1, 30); Object.assign(st, standAt(track, car, { x, y, yaw: 1 })); resetCar(track, car, st, DT); const [u, v] = home.toLocal(car.x, car.y), clear = inside(car);
  Object.assign(st, placeOnGrid(track, car, 20)); st.s = 1000; car.x = track.points[1000].x; car.y = track.points[1000].y; st.d = 0; resetCar(track, car, st, DT);
  check('R in the yard puts the car where it waits, on the drive in its middle, on the road as ever', a < 0.01 && Math.abs(u - driveMid(v)) < 0.05 && clear === 0 && Math.abs(st.s - 990) < 2, `yard ${a.toFixed(2)} m off, drive ${Math.abs(u - driveMid(v)).toFixed(2)} m off its middle, road ${st.s.toFixed(0)} m`);
  const half = PLAN.place / 2, bad = PLAN.places.filter((p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(([a, b]) => !home.pavedUV(p.u + a * half, p.v + b * half) || home.solid(...home.toWorld(p.u + a * half, p.v + b * half), home.z0 + Y.up + 0.4)));
  check('four empty places in the yard, clear of every wall and of the waiting car', PLAN.places.length === 4 && !bad.length && PLAN.places.every((p) => Math.hypot(p.u - PLAN.stand.u, p.v - PLAN.stand.v) > 4.5), `${PLAN.places.length} places of ${PLAN.place} m, ${bad.length} in the way of something`);
}
process.exit(fails ? 1 : 0);
