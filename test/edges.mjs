// The whole-map plan, steps 2 and 3 (Dec 21 2026): the land itself is the edge, and past the road's shoulder the car
// drives on the land you see. Run from the game folder:   node test/edges.mjs   (part of node test/all.mjs)
// His direction: no invisible walls, no empty space you can see but can't reach, no random walls or filler, nothing at
// the edges breaks. The boundary plan is edges.js (saved in edges/plan.js); the land is ground.js.
import { makeTrack, trackStep, locate, groundAt, wallOf, verge } from '../track.js';
import { createCar } from '../physics.js';
import { riverPath } from '../trackmesh.js';
import { loadGroundNode } from '../ground.js';
import { makeEdgePlan, packPlan, BOUNDARY_KINDS, SETPIECES } from '../edges.js';
import { EDGE_PLAN } from '../edges/plan.js';

let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const carFile = process.env.CAR || 'cars/mx5_nd2.js';
const mod = await import('../' + carFile), spec = mod.spec || mod.SPEC || mod.default || Object.values(mod).find((v) => v && v.wheelbase);
const DT = 1 / 240;
const ground = await loadGroundNode();
if (!ground) { console.log('no baked terrain: skipped'); process.exit(0); }
const track = makeTrack(); track.ground = ground;
const P = track.points, n = P.length;
const at = (q, d) => [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d];
const roadEdgeH = (q, sgn) => q.h - sgn * (q.width / 2) * Math.tan(q.bank);

// 330. the saved plan is the plan the land gives (re-made after every terrain bake: tools/edges/make_edge_plan.mjs)
{
  const baseGround = await loadGroundNode(undefined, { base: true });
  const fresh = packPlan(makeEdgePlan(makeTrack({ noEdgePlan: true }), baseGround.height, riverPath(track).pts), n);
  const same = EDGE_PLAN.n === n && JSON.stringify(fresh.L) === JSON.stringify(EDGE_PLAN.L) && JSON.stringify(fresh.R) === JSON.stringify(EDGE_PLAN.R);
  check('the saved boundary plan matches the baked land', same, same ? `${EDGE_PLAN.L.runs.length + EDGE_PLAN.R.runs.length} runs` : 'edges/plan.js is out of date: run node tools/edges/make_edge_plan.mjs');
}
// 331. outside the city every metre of each side has a real boundary from the plan's list
{
  let bad = 0; const kinds = new Set(BOUNDARY_KINDS);
  for (const q of P) if (q.section !== 'city') for (const k of [q.edgeL, q.edgeR]) if (!kinds.has(k) || k === 'city') bad++;
  check('a real boundary on both sides of every metre outside the city', bad === 0, `${bad} points without one`);
}
// 332. rails and parapets only where the land really falls away (or on a hairpin's outside)
{
  let bad = 0, rails = 0;
  for (let i = 0; i < n; i++) for (const sgn of [1, -1]) {
    const q = P[i], k = sgn > 0 ? q.edgeL : q.edgeR;
    if (k !== 'rail' && k !== 'parapet') continue;
    rails++;
    let fall = 0;
    for (let j = -20; j <= 20; j += 2) { const p = P[(i + j + n) % n]; for (const t of [8, 10, 15]) fall = Math.max(fall, roadEdgeH(p, sgn) - ground.height(...at(p, sgn * (p.width / 2 + t)))); }
    if (fall < 2 && !/Switchback|hairpin/.test(q.turn || '') && !/Switchback|hairpin/.test(P[(i + 15) % n].turn || '') && !/Switchback|hairpin/.test(P[(i - 15 + n) % n].turn || '')) bad++;
  }
  check('rails only over a real drop', bad <= rails * 0.01, `${rails} rail points, ${bad} on land that doesn't fall away (a short rail is lengthened to 30 m)`);
}
// 333. the open ground inside every boundary is drivable: almost nowhere steeper than 32 degrees past the shoulder
{
  let steep = 0, tot = 0;
  for (let i = 0; i < n; i += 2) { const q = P[i]; if (q.section === 'city' || q.ford) continue;
    for (const sgn of [1, -1]) for (let d = verge(q) + 0.5; d < wallOf(q, sgn) - 0.5; d += 0.5) {
      const L = ground.sample(...at(q, sgn * d)); tot++; if (Math.hypot(L.gx, L.gy) > 0.62) steep++;
    } }
  check('open ground inside the boundaries is drivable', steep / tot < 0.002, `${steep} of ${tot} spots steeper than 32 deg (${(100 * steep / tot).toFixed(2)} %)`);
}
// 334. no boundary reaches toward another part of the lap (each side's open ground belongs to its own road)
{
  let worst = Infinity;
  for (let i = 0; i < n; i += 2) { const q = P[i]; if (q.section === 'city') continue;
    for (const sgn of [1, -1]) {
      const [x, y] = at(q, sgn * wallOf(q, sgn)), own = wallOf(q, sgn) - q.width / 2;
      for (let j = 0; j < n; j += 2) { const ds = Math.abs(P[j].s - q.s); if (Math.min(ds, track.length - ds) < 40) continue;
        const o = Math.hypot(P[j].x - x, P[j].y - y) - P[j].width / 2; worst = Math.min(worst, o - own); }
    } }
  check('every boundary stays nearer its own road than any other', worst > 2, `closest margin ${worst.toFixed(1)} m`);
}
// 335. the shoulder meets the land with no step: road edge to land in a gentle slope
{
  let worst = 0;
  for (let i = 0; i < n; i += 3) { const q = P[i]; if (q.section === 'city' || q.ford) continue;
    for (const sgn of [1, -1]) { let prev = null;
      for (let d = q.width / 2; d < Math.min(wallOf(q, sgn) - 0.5, verge(q) + 0.5); d += 0.1) {
        const [x, y] = at(q, sgn * d), g = groundAt(track, locate(track, x, y, i));
        if (prev != null) worst = Math.max(worst, Math.abs(g.height - prev) / 0.1);
        prev = g.height;
      } } }
  check('the shoulder slopes onto the land with no step', worst < 0.47, `steepest across the shoulder ${(Math.atan(worst) * 180 / Math.PI).toFixed(0)} deg`);
}
// helper: drive with fixed inputs from a spot, heading `ang` (deg) off the road toward `sgn`'s side
function drive(i, sgn, ang, kmh, secs, input = { throttle: 0.3, brake: 0, steer: 0, handbrake: false }) {
  const q = P[i], car = createCar(spec);
  car.x = q.x; car.y = q.y; car.yaw = q.heading + sgn * ang * Math.PI / 180; car.vx = kmh / 3.6; car.gear = 2;
  const st = { hint: i }; let gap = 0, onLand = 0, past = -Infinity, hit = false, nan = false;
  for (let k = 0; k < 240 * secs; k++) {
    trackStep(track, car, input, DT, st);
    const g = groundAt(track, locate(track, car.x, car.y, st.hint));
    gap = Math.max(gap, Math.abs(car.z - g.height));
    if (g.land >= 1) onLand++;
    past = Math.max(past, Math.abs(st.d) - wallOf(g, Math.sign(st.d) || 1));
    if (st.hitWall) hit = true;
    if (!isFinite(car.x + car.y + car.vx + car.vy + car.z)) nan = true;
  }
  return { car, st, gap, onLand: onLand / 240, past, hit, nan, v: Math.hypot(car.vx, car.vy) * 3.6 };
}
// 336. off the road onto open ground: the car rides on the land itself, slows on it, and the boulder line stops it
{
  // (Dec 21: the mountain road now runs between rock walls and rails, so the spot is the first stretch from s 2000 on
  // where the right side opens onto land behind a boulder line)
  let at0 = P.findIndex((q, i) => i >= 2000 && q.section !== 'city' && !q.ford && q.edgeR === 'boulders' && wallOf(q, -1) - q.width / 2 > 4.5
    && [-12, -6, 6, 12].every((j) => P[(i + j + n) % n].edgeR === 'boulders'));
  if (at0 < 0) at0 = 2000;
  const r = drive(at0, -1, 25, 60, 6);
  check('off onto open ground: rides on the land and the boulders stop it', !r.nan && r.onLand > 0.3 && r.gap < 0.01 && r.hit && r.past < 0.03,
    `${r.onLand.toFixed(1)} s on the land, car to land ${(r.gap * 100).toFixed(2)} cm at worst, ${r.hit ? 'stopped by the boulder line' : 'never reached the boundary'}, ${r.v.toFixed(0)} km/h after 6 s`);
}
// 337. the land's own slope pulls the car: parked in neutral on a sloping bit of open ground, it rolls downhill
{
  let best = null;
  for (let i = 650; i < 3700 && !best; i += 7) { const q = P[i]; if (q.section === 'city') continue;
    for (const sgn of [1, -1]) { const d = sgn * (verge(q) + 1.0); if (Math.abs(d) > wallOf(q, sgn) - 1.0) continue;   // (Dec 21: open ground is narrower now)
      const L = ground.sample(...at(q, d)), gl = Math.hypot(L.gx, L.gy); if (gl < 0.1 || gl > 0.45) continue;
      // the slope carries on downhill for 6 m (not one steep grid cell)
      const [x0, y0] = at(q, d); let ok = true;
      for (const k of [1.5, 3]) { const M = ground.sample(x0 - L.gx / gl * k, y0 - L.gy / gl * k); if (Math.hypot(M.gx, M.gy) < 0.08) ok = false; }
      // and the way downhill stays on the open ground for 5 m (the car is not parked nose-on to the boundary)
      for (const k of [2.5, 5]) { const xx = x0 - L.gx / gl * k, yy = y0 - L.gy / gl * k, lc = locate(track, xx, yy, i); if (Math.abs(lc.d) > wallOf(P[lc.a], Math.sign(lc.d) || 1) - 0.5 || Math.abs(lc.d) < P[lc.a].width / 2 + 0.6) ok = false; }
      if (ok) { best = { i, d, L }; break; } } }
  if (!best) check('the land\'s slope pulls a parked car downhill', false, 'no sloping open ground found');
  else {
    const q = P[best.i], car = createCar(spec); [car.x, car.y] = at(q, best.d); car.yaw = Math.atan2(-best.L.gy, -best.L.gx); car.mode = 'manual';
    const st = { hint: best.i }; const z0 = groundAt(track, locate(track, car.x, car.y, best.i)).height;
    // (Dec 21: the open ground is a few metres wide now, so the car meets the boundary soon: it must pick up speed
    // down the slope before it does)
    let vMax = 0;
    for (let k = 0; k < 240 * 3; k++) { trackStep(track, car, { throttle: 0, brake: 0, steer: 0, handbrake: false }, DT, st); vMax = Math.max(vMax, Math.hypot(car.vx, car.vy)); }
    const z1 = groundAt(track, locate(track, car.x, car.y, st.hint)).height;
    check('the land\'s slope pulls a parked car downhill', vMax > 0.4 && z1 < z0, `${(Math.atan(Math.hypot(best.L.gx, best.L.gy)) * 180 / Math.PI).toFixed(0)} deg slope: rolled ${(z0 - z1).toFixed(2)} m down, ${vMax.toFixed(2)} m/s at most`);
  }
}
// 338. the land is slow: the same throttle covers less ground off the road than on it (loose and rough)
{
  const on = drive(2700, 1, 0, 50, 4), off = drive(2700, 1, 0, 50, 4);
  const q = P[2700], car = createCar(spec); [car.x, car.y] = at(q, verge(q) + 4); car.yaw = q.heading; car.vx = 50 / 3.6; car.gear = 2;
  const st = { hint: 2700 }; for (let k = 0; k < 240 * 4; k++) trackStep(track, car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, DT, st);
  const carR = createCar(spec); carR.x = q.x; carR.y = q.y; carR.yaw = q.heading; carR.vx = 50 / 3.6; carR.gear = 2;
  const st2 = { hint: 2700 }; for (let k = 0; k < 240 * 4; k++) trackStep(track, carR, { throttle: 1, brake: 0, steer: 0, handbrake: false }, DT, st2);
  const vOff = Math.hypot(car.vx, car.vy) * 3.6, vOn = Math.hypot(carR.vx, carR.vy) * 3.6;
  check('full throttle gains less speed on the open land than on the road', vOff < vOn - 2, `after 4 s: ${vOn.toFixed(0)} km/h on the road, ${vOff.toFixed(0)} km/h on the land`);
  void on; void off;
}
// 339. the boulder lines (edgekit.js): every metre of a boulder, forest-edge or river-bank boundary has a stone on it,
// each stone's face toward the road on the line, and none standing out in the open ground in front of it
{
  const fs = await import('node:fs');
  const { placeKit, KIT } = await import('../edgekit.js');
  const rocks = JSON.parse(fs.readFileSync(new URL('../edges/rocks/rocks.json', import.meta.url))).rocks;
  const { makeWaterway } = await import('../waterway.js');
  const way = makeWaterway(track), top = (p) => p.z + rocks[p.model].size[2] * p.sz;
  const pieces = placeKit(track, rocks, ground.height, way.waterOver), stones = pieces.filter((p) => rocks[p.model].kind === 'boulder');
  let uncovered = 0, need = 0, inFront = 0;
  const bySide = { 1: [], [-1]: [] };
  for (const p of stones) bySide[p.side].push(p);
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i += 3) { const q = P[i], kind = side > 0 ? q.edgeL : q.edgeR; if (!KIT[kind]) continue;
      if (kind === 'forest' && SETPIECES.some((sp) => sp.noStones && q.s >= sp.from && q.s < sp.to)) continue;   // (Dec 21: the jungle's edge is its trees)
      need++;
      const [x, y] = at(q, side * wallOf(q, side));
      if (!bySide[side].some((p) => Math.hypot(p.x - x, p.y - y) < Math.max(rocks[p.model].size[0], rocks[p.model].size[1]) * p.sx * 0.75)) uncovered++; }
  }
  for (const p of stones) { const loc = locate(track, p.x, p.y, p.i); if (Math.abs(loc.d) < wallOf(P[loc.a], p.side) - 0.05) inFront++; }
  // 340. (Dec 21, his drive: "find all the invisible wall spots") the whole lap, both sides, every 2 m: the line the
  // car stops at has something you can see standing on it, within 1.5 m: a swept wall or rail (road.js), a stone
  // (edgekit.js), a rock wall (rockwall.js), a wooden fence, or the jungle's row of trees (vegplace.js)
  {
    const { roadPlan, PROFILES, FORD_OPEN } = await import('../road.js');
    const { isRockWall } = await import('../rockwall.js');
    const { edgeRow } = await import('../vegplace.js');
    const rp = roadPlan(track, ground.height), rows = [...edgeRow(track).values()].flat();
    const bad = [];
    for (const side of [1, -1]) for (let i = 0; i < n; i += 2) {
      const q = P[i]; if (q.section === 'city' || (side > 0 ? q.openL : q.openR)) continue;      // (open: a road leaves the lap there, net.js)
      const drawn = (side > 0 ? rp.left : rp.right)[i], [x, y] = at(q, side * wallOf(q, side));
      const near = (L, r) => L.some((p) => Math.hypot(p.x - x, p.y - y) < r);
      const ok = (PROFILES[drawn] && drawn !== 'bridge') || drawn === 'fence' || isRockWall(q, side)
        || near(bySide[side].filter((p) => !(top(p) < (way.waterOver(p.x, p.y) ?? -1e9) + 0.3)), 2.5)      // (Dec 22: a stone under water is no sight) || near(rows, 4.0);
      if (!ok) bad.push(`${Math.round(q.s)}${side > 0 ? 'L' : 'R'} ${drawn}`);
    }
    check('no invisible wall: something you can see stands on every metre of the boundary', bad.length === 0,
      `${bad.length} spots with nothing on the line${bad.length ? ': ' + bad.slice(0, 8).join(', ') : ''}`);
  }
  // 341. (Dec 22) the line across the river: every stone stands well out of the water, and no gap between two would take a car
  {
    const R = stones.filter((p) => p.river), low = Math.min(...R.map((p) => top(p) - way.waterOver(p.x, p.y))); let wide = 0;
    for (const side of [1, -1]) { const r = R.filter((p) => p.side === side); for (let k = 1; k < r.length; k++) wide = Math.max(wide, Math.hypot(r[k].x - r[k - 1].x, r[k].y - r[k - 1].y)); }
    check('the stones across the river stand out of the water, close together', R.length >= 16 && low > 0.4 && wide < 3.4, `${R.length} stones, the lowest ${low.toFixed(2)} m over the water, middles at most ${wide.toFixed(1)} m apart`);
  }
  check('a stone on every metre of the boulder lines', uncovered <= need * 0.01 && inFront === 0, `${stones.length} stones, ${uncovered} of ${need} spots without one, ${inFront} standing in front of the line`);
}
console.log(`\nedges: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
