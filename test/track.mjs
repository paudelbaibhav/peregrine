// Track v1 and its ground physics: the shape, the three surfaces, hills, banking and walls.
// Run from the game folder:  node test/track.mjs      (part of node test/all.mjs)
import { spec } from './spec.mjs';
import { createCar, step, steerLock } from '../physics.js';
import { makeTrack, locate, groundAt, envFor, trackStep, SURFACES, CAR_HALF } from '../track.js';
import { robotLap, DT } from './robot.mjs';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));

const track = makeTrack();
const P = track.points, n = P.length;
let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const surfEnv = (name) => ({ grip: SURFACES[name].grip, slip: SURFACES[name].slip, slide: SURFACES[name].slide, roll: SURFACES[name].roll, load: 1, gx: 0, gy: 0 });

// ---------------------------------------------------------------- the shape
{
  let hmin = Infinity, hmax = -Infinity, gmax = 0;
  for (const p of P) { hmin = Math.min(hmin, p.h); hmax = Math.max(hmax, p.h); gmax = Math.max(gmax, Math.abs(p.grade)); }
  const gap = Math.hypot(P[0].x - P[n - 1].x, P[0].y - P[n - 1].y);
  check('Track v1 closes and matches the plan', gap < 1.5 && Math.abs(track.length - 4450) < 60 && track.turns.length === 20,
    `${(track.length / 1000).toFixed(2)} km, ${track.turns.length} turn markers, end meets start (${gap.toFixed(2)} m step)`);
  check('Height profile', hmin > 1265 && hmin < 1275 && hmax > 1355 && hmax < 1365 && gmax < 0.18,
    `lowest ${hmin.toFixed(0)} m (river), highest ${hmax.toFixed(0)} m (summit), steepest ${(gmax * 100).toFixed(0)}%`);
  // no two parts of the loop overlap: walls of different parts stay apart
  let worst = Infinity;
  for (let i = 0; i < n; i += 2) for (let j = i + 150; j < n; j += 2) {
    if (n - (j - i) < 150) continue;
    worst = Math.min(worst, Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) - P[i].wall - P[j].wall);
  }
  check('No part of the road overlaps another', worst > 10, `closest walls of two different parts are ${worst.toFixed(0)} m apart`);
  const len = { city: 0, river: 0, mountain: 0 }, surf = { asphalt: 0, brick: 0, slabs: 0, gravel: 0 };
  for (const p of P) { len[p.section] += p.ds; surf[p.surface] += p.ds; }
  check('Every metre has a part and a surface (for later layers to paint)', len.city > 1200 && len.river > 700 && len.mountain > 2000 && surf.gravel > 500 && surf.brick > 1000 && surf.slabs > 100,
    `city ${len.city.toFixed(0)} m, river ${len.river.toFixed(0)} m, mountain ${len.mountain.toFixed(0)} m; brick ${surf.brick.toFixed(0)}, slabs ${surf.slabs.toFixed(0)}, gravel ${surf.gravel.toFixed(0)}, asphalt ${surf.asphalt.toFixed(0)} m`);
  let bankMax = 0, flatRun = 0, longestFlat = 0;
  for (const p of P) { bankMax = Math.max(bankMax, Math.abs(p.bank)); if (Math.abs(p.grade) < 0.002) { flatRun += p.ds; longestFlat = Math.max(longestFlat, flatRun); } else flatRun = 0; }
  check('Never plain flat: banked turns and rolling crests/dips', bankMax * 180 / Math.PI > 5 && longestFlat < 60,
    `banking up to ${(bankMax * 180 / Math.PI).toFixed(1)} deg; longest stretch with under 0.2% slope is ${longestFlat.toFixed(0)} m`);
}

// ---------------------------------------------------------------- the road surface is continuous (no steps for the car to hit)
{
  let worstJump = 0, at = 0;
  for (const off of [-0.45, -0.2, 0, 0.2, 0.45]) {
    let prev = null;
    for (let i = 0; i < n; i++) for (const f of [0, 0.25, 0.5, 0.75]) {
      const p = P[i], q = P[(i + 1) % n];
      const cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f, w = p.width + (q.width - p.width) * f;
      const x = cx - Math.sin(p.heading) * off * w, y = cy + Math.cos(p.heading) * off * w;
      const h = groundAt(track, locate(track, x, y, i)).height;
      if (prev !== null && Math.abs(h - prev) > worstJump) { worstJump = Math.abs(h - prev); at = p.s; }
      prev = h;
    }
  }
  check('Road surface has no steps', worstJump < 0.08, `biggest height change between points 25 cm apart: ${(worstJump * 100).toFixed(1)} cm (at ${at.toFixed(0)} m)`);
}

// ---------------------------------------------------------------- grip per surface: asphalt > stone > gravel, gently
function skidpad(env, R = 40) {
  // drive round a 40 m circle, raising the speed slowly, until the car can't hold the circle
  const car = createCar(spec); car.x = 0; car.y = -R; car.yaw = 0;
  let best = 0, t = 0, target = 8;
  while (t < 90) {
    const ang = Math.atan2(car.y, car.x), dist = Math.hypot(car.x, car.y);
    if (Math.abs(dist - R) > 3) break;
    const look = ang + Math.max(0.15, (6 + 0.6 * car.vx) / R);
    const ax = R * Math.cos(look) - car.x, ay = R * Math.sin(look) - car.y;
    const ly = -Math.sin(car.yaw) * ax + Math.cos(car.yaw) * ay;
    const want = Math.atan(2 * spec.wheelbase * ly / (ax * ax + ay * ay));
    const lock = steerLock(spec, Math.hypot(car.vx, car.vy));
    target += 0.12 * DT;          // very slowly faster
    const err = target - car.vx;
    step(car, { throttle: err > 0 ? Math.min(1, err / 2) : 0, brake: 0, steer: Math.max(-1, Math.min(1, want / lock)), handbrake: false }, DT, env);
    t += DT;
    if (t > 3 && Math.abs(dist - R) < 1) best = Math.max(best, car.vx * car.vx / R / 9.81);
  }
  return best;
}
function stopFrom100(env) {
  const car = createCar(spec); car.vx = 100 / 3.6; car.gear = 4; let dist = 0, t = 0;
  while (car.vx > 0.05 && t < 20) { step(car, { throttle: 0, brake: 1, steer: 0, handbrake: false }, DT, env); dist += car.vx * DT; t += DT; }
  return dist;
}
{
  const NAMES = ['asphalt', 'brick', 'slabs', 'gravel'];
  const g = Object.fromEntries(NAMES.map((s) => [s, skidpad(surfEnv(s))]));
  check('Cornering grip order asphalt > brick > slabs > gravel', g.asphalt > g.brick && g.brick > g.slabs && g.slabs > g.gravel,
    `steady cornering on a 40 m circle: ${NAMES.map((s) => `${s} ${g[s].toFixed(2)} g`).join(', ')}`);
  check('Differences stay gentle', g.gravel > 0.6 && g.gravel / g.asphalt > 0.7 && g.slabs / g.asphalt > 0.86 && g.brick / g.asphalt > 0.9,
    `gravel keeps ${(100 * g.gravel / g.asphalt).toFixed(0)}% of asphalt's grip, slabs ${(100 * g.slabs / g.asphalt).toFixed(0)}%, brick ${(100 * g.brick / g.asphalt).toFixed(0)}%`);
  const b = Object.fromEntries(NAMES.map((s) => [s, stopFrom100(surfEnv(s))]));
  check('Braking 100-0 by surface', b.asphalt < b.brick && b.brick < b.slabs && b.slabs < b.gravel && b.gravel < 1.45 * b.asphalt,
    `${NAMES.map((s) => `${s} ${b[s].toFixed(1)} m`).join(', ')}`);
}

// ---------------------------------------------------------------- gravel stays controllable
{
  // a quick lane change (3.5 m over about 35 m) at 80 km/h on gravel, robot hands
  const env = surfEnv('gravel'), car = createCar(spec); car.vx = 80 / 3.6; car.gear = 3;
  let t = 0, maxBeta = 0, maxR = 0;
  const pathY = (x) => (x < 30 ? 0 : x > 65 ? 3.5 : 3.5 * (1 - Math.cos(Math.PI * (x - 30) / 35)) / 2);
  while (car.x < 160 && t < 15) {
    const lookX = car.x + 8 + 0.6 * car.vx, dx = lookX - car.x, dy = pathY(lookX) - car.y;
    const ly = -Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dy;
    const want = Math.atan(2 * spec.wheelbase * ly / (dx * dx + dy * dy));
    const lock = steerLock(spec, Math.hypot(car.vx, car.vy));
    const err = 80 / 3.6 - car.vx;
    step(car, { throttle: err > 0 ? Math.min(1, err / 3) : 0, brake: 0, steer: Math.max(-1, Math.min(1, want / lock)), handbrake: false }, DT, env);
    maxBeta = Math.max(maxBeta, Math.abs(Math.atan2(car.vy, car.vx)) * 180 / Math.PI); maxR = Math.max(maxR, Math.abs(car.r));
    t += DT;
  }
  check('Gravel: lane change at 80 km/h stays under control', maxBeta < 10 && Math.abs(car.y - 3.5) < 1 && Math.abs(car.yaw) < 0.15,
    `biggest slide angle ${maxBeta.toFixed(1)} deg, ends ${Math.abs(car.y - 3.5).toFixed(2)} m from the new lane, pointing ${(car.yaw * 180 / Math.PI).toFixed(1)} deg off straight`);
}

// ---------------------------------------------------------------- a robot lap: crests and dips, smoothness, surface changes
{
  let minLoad = Infinity, maxLoad = 0, maxLoadStep = 0, lastLoad = null, zs = [], maxAz = 0, maxYawJerk = 0, lastR = null, nan = false;
  const surfLaps = { asphalt: 0, brick: 0, slabs: 0, gravel: 0 };
  const r = robotLap(track, spec, 0.85, 230, (car, st) => {
    minLoad = Math.min(minLoad, st.load); maxLoad = Math.max(maxLoad, st.load);
    if (lastLoad !== null) maxLoadStep = Math.max(maxLoadStep, Math.abs(st.load - lastLoad));
    lastLoad = st.load;
    // vertical acceleration of the car body, measured over 0.05 s (what you could see or feel)
    zs.push(car.z); if (zs.length > 25) zs.shift();
    if (zs.length === 25) maxAz = Math.max(maxAz, Math.abs(zs[24] - 2 * zs[12] + zs[0]) / (12 * DT) ** 2);
    if (lastR !== null) maxYawJerk = Math.max(maxYawJerk, Math.abs(car.r - lastR) / DT);
    lastR = car.r;
    if (!isFinite(car.x + car.y + car.vx + car.vy + car.r + car.z)) nan = true;
    if (surfLaps[st.surface] !== undefined) surfLaps[st.surface] += car.vx * DT;
  });
  check('Crests never launch the car, dips never slam it', minLoad > 0.5 && maxLoad < 1.5,
    `at the robot's flat-out pace (top ${r.top.toFixed(0)} km/h) the tyres carry ${(minLoad * 100).toFixed(0)}% to ${(maxLoad * 100).toFixed(0)}% of normal weight`);
  check('No jitter over crests, dips and surface changes', !nan && maxLoadStep < 0.01 && maxAz < 0.6 * 9.81 && maxYawJerk < 6,
    `biggest change per physics step: tyre load ${(maxLoadStep * 100).toFixed(2)}%, vertical acceleration ${(maxAz / 9.81).toFixed(2)} g, yaw-rate change ${maxYawJerk.toFixed(1)} rad/s^2`);
  check('Car drives every surface in one lap', r.done && surfLaps.gravel > 500 && surfLaps.brick > 1000 && surfLaps.slabs > 100 && surfLaps.asphalt > 2000,
    `gravel ${surfLaps.gravel.toFixed(0)} m, brick ${surfLaps.brick.toFixed(0)} m, slabs ${surfLaps.slabs.toFixed(0)} m, asphalt ${surfLaps.asphalt.toFixed(0)} m`);
}

// ---------------------------------------------------------------- the car stays on the road surface
{
  // let the car run on its own (no steering) from several places; it must always sit on the ground
  let worst = 0;
  for (const s of [300, 1200, 1700, 3070, 4100]) {
    const car = createCar(spec); const p = P[s]; car.x = p.x; car.y = p.y; car.yaw = p.heading; car.vx = 25; car.gear = 3;
    const st = { hint: s };
    for (let k = 0; k < 240 * 4; k++) {
      trackStep(track, car, { throttle: 0.4, brake: 0, steer: 0, handbrake: false }, DT, st);
      const g = groundAt(track, locate(track, car.x, car.y, st.hint));
      worst = Math.max(worst, Math.abs(car.z - g.height));
    }
  }
  check('Car always sits on the ground under it', worst < 0.01, `largest gap between car and ground: ${(worst * 100).toFixed(2)} cm`);
}

// ---------------------------------------------------------------- walls and rails
{
  // (Dec 21: the mountain's edges come from the land, edges.js; the rail cases sit where the plan keeps a rail)
  const cases = [['city wall, 100 km/h at 30 deg', 300, 30, 100], ['mountain rail, 100 km/h at 30 deg', 2300, -30, 100],
    ['open ground to the boulder line, 60 km/h head-on', 2000, 85, 60], ['river gabions, 90 km/h at 40 deg', 1250, 40, 90],
    ['hairpin rail, handbrake spin at 70 km/h', T(14) + 5, 20, 70]];
  function T(k) { return track.turns.find((t) => t.name.startsWith(`T${k} `)).i; }
  for (const [name, s, angDeg, kmh] of cases) {
    const p = P[s]; const car = createCar(spec);
    car.x = p.x; car.y = p.y; car.yaw = p.heading - angDeg * Math.PI / 180; car.vx = kmh / 3.6; car.gear = 3;
    const st = { hint: s };
    let worstPast = -Infinity, hit = false, nan = false;
    for (let k = 0; k < 240 * 4; k++) {
      trackStep(track, car, { throttle: 0, brake: 0, steer: 0, handbrake: name.includes('handbrake') && k < 120 }, DT, st);
      const g = groundAt(track, st.loc);
      const rel = car.yaw - Math.atan2(st.loc.ty, st.loc.tx);
      const ext = Math.abs(CAR_HALF.length * Math.sin(rel)) + Math.abs(CAR_HALF.width * Math.cos(rel));
      worstPast = Math.max(worstPast, Math.abs(st.d) + ext - sideWall(g, Math.sign(st.d) || 1));
      if (st.hitWall) hit = true;
      if (!isFinite(car.x + car.y + car.vx + car.vy + car.r)) nan = true;
    }
    const speedAfter = Math.hypot(car.vx, car.vy) * 3.6;
    check(`Wall holds: ${name}`, hit && !nan && worstPast < 0.02 && speedAfter < kmh,
      `hit the ${name.split(',')[0].split(' ').slice(1).join(' ')}, never got past it (${worstPast > 0 ? '+' : ''}${(worstPast * 100).toFixed(1)} cm), ${speedAfter.toFixed(0)} km/h 4 s later`);
  }
}

// ---------------------------------------------------------------- hills: holding, rolling back, pulling away
{
  let i = 0; for (let k = 0; k < n; k++) if (Math.abs(P[k].grade) > Math.abs(P[i].grade)) i = k;
  const p = P[i], up = p.grade > 0 ? p.heading : p.heading + Math.PI; // face uphill
  const place = () => { const car = createCar(spec); car.x = p.x; car.y = p.y; car.yaw = up; return { car, st: { hint: i } }; };
  const run = (car, st, input, secs) => { for (let k = 0; k < 240 * secs; k++) trackStep(track, car, input, DT, st); };
  const grade = (Math.abs(p.grade) * 100).toFixed(0);
  // (in manual: in automatic, holding S at a standstill selects reverse, as on flat ground)
  let { car, st } = place(); const x0 = car.x, y0 = car.y; car.mode = 'manual';
  run(car, st, { throttle: 0, brake: 1, steer: 0, handbrake: false }, 3);
  check(`Brakes hold the car on the steepest slope (${grade}%)`, Math.hypot(car.x - x0, car.y - y0) < 0.05, `moved ${(Math.hypot(car.x - x0, car.y - y0) * 100).toFixed(1)} cm in 3 s`);
  run(car, st, { throttle: 0, brake: 0, steer: 0, handbrake: false }, 3);
  check('Let go of the brake and it rolls back down', car.vx < -1, `rolling backwards at ${(-car.vx * 3.6).toFixed(0)} km/h after 3 s`);
  ({ car, st } = place());
  run(car, st, { throttle: 0, brake: 0, steer: 0, handbrake: true }, 3);
  check('Handbrake holds it parked on the slope', Math.hypot(car.x - x0, car.y - y0) < 0.05, `moved ${(Math.hypot(car.x - x0, car.y - y0) * 100).toFixed(1)} cm in 3 s`);
  ({ car, st } = place());
  run(car, st, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 4);
  const climbed = Math.hypot(car.x - x0, car.y - y0);
  check('Hill start: pulls away uphill from a stop', climbed > 15 && car.vx > 5, `${climbed.toFixed(0)} m up the hill in 4 s, ${(car.vx * 3.6).toFixed(0)} km/h`);
  // gravity really slows the car uphill and speeds it downhill
  const coast = (dir) => { const c = createCar(spec); c.x = p.x; c.y = p.y; c.yaw = dir; c.vx = 20; c.gear = 0; const s2 = { hint: i };
    run(c, s2, { throttle: 0, brake: 0, steer: 0, handbrake: false }, 1); return c.vx; };
  const vu = coast(up), vd = coast(up + Math.PI);
  check('Gravity: coasting slows uphill, speeds up downhill', vu < 19.2 && vd > 20.4, `from 72 km/h in neutral, 1 s later: uphill ${(vu * 3.6).toFixed(0)} km/h, downhill ${(vd * 3.6).toFixed(0)} km/h`);
}

// ---------------------------------------------------------------- banking leans the right way
{
  let i = 0; for (let k = 0; k < n; k++) if (Math.abs(P[k].bank) > Math.abs(P[i].bank)) i = k;
  const p = P[i], car = createCar(spec); car.x = p.x; car.y = p.y; car.yaw = p.heading; car.vx = 10;
  const env = envFor(track, car, locate(track, car.x, car.y, i));
  const inward = Math.sign(env.gy) === Math.sign(p.kSmooth);
  check('Banked turns lean into the turn', inward && Math.abs(env.gy) > 0.5,
    `at ${p.turn || 'the most banked spot'} (${(Math.abs(p.bank) * 180 / Math.PI).toFixed(1)} deg) gravity pulls the car ${(Math.abs(env.gy)).toFixed(2)} m/s^2 toward the inside of the turn`);
}

process.exit(fails ? 1 : 0);
