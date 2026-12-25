// The tracks of the wide land (routes.js): their way over the roads, the clock on them, and each one driven from its start to its finish with the real land, walls and houses.
// Run: node test/routes.mjs [id]   (one track; part of node test/all.mjs)
import { createCar, steerLock } from '../physics.js';
import { makeTrack, trackStep, standAt, locate, groundAt, SURFACES } from '../track.js';
import { spec } from './spec.mjs';
import { loadGroundNode } from '../ground.js';
import { planSide } from '../netside.js';
import { makeRuns } from '../runs.js';
import { ROUTE, routeAhead } from '../routes.js';
import { createLaps, setRun, startLaps, stepLaps, toFinish } from '../laps.js';
import { lapWords } from '../ui/racehud.js';
import { makeSolids } from '../solids.js';
import { loadWorld } from './world.mjs';
import { WORLD } from '../world.js';
import fs from 'node:fs'; import zlib from 'node:zlib';

let fails = 0; const check = (id, name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}. ${name}: ${detail}`); };
const track = makeTrack(), runs = makeRuns(WORLD, track.length, track), list = runs.filter((r) => r.route), only = process.argv[2]; if (!list.length) { console.log('PASS  610. this world has no tracks'); process.exit(0); }
track.ground = await loadGroundNode(); track.side = planSide(track, []); track.net.blocks = track.side.blocks; { const W = await loadWorld(track); track.solids = makeSolids(W.world, W.man.seed); }
const DT = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), km = (m) => (m / 1000).toFixed(1);

{ const bad = []; for (const r of list) { const P = r.route.points; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y), up = Math.abs(P[i].h - P[i - 1].h); if (d > 8 || up > 0.6) bad.push(`${r.id} at ${P[i].s | 0} m (${d.toFixed(1)} m on, ${up.toFixed(2)} up)`); } if (Math.abs(P.at(-1).s - r.len) > 1e-6 || !r.medals) bad.push(`${r.id}: length or medals`); }
  check(610, 'each track is one unbroken way over the roads, with a length and three medals', !bad.length && list.every((r) => r.len > 1500 && r.len < 9000), bad.join('; ') || list.map((r) => `${r.title} ${km(r.len)} km over ${r.route.legs.length} roads`).join(', ')); }
{ const bad = []; for (const r of list) { const S = r.route.start, l = locate(track, S.x, S.y, S.hint), p = r.route.points[0]; if ((l.road || track) !== p.R || Math.abs(l.d) > 6 || track.side.blocks.nearAny(S.x, S.y, 1.6)) bad.push(r.id); }
  check(611, 'the car stands on the track\'s first road, in its own lane, with nothing in the way', !bad.length, bad.join(', ') || `${list.length} starts`); }
{ // the clock: along the way it counts, across to a later part it does not, and the hill over the tunnel is not the tunnel
  const r = list.find((q) => q.id === 'surung') || list[0], R = r.route, P = R.points, lp = createLaps(track.length, 0); setRun(lp, r); R.reset(); startLaps(lp); while (stepLaps(lp, R.at(R.start.x, R.start.y, P[0].h), DT) !== 'go'); let done = null; const at = (i) => stepLaps(lp, R.at(P[i].x, P[i].y, P[i].h), DT);
  for (let i = 0; i < 300; i++) at(i); const u = R.u; R.at(P.at(-1).x, P.at(-1).y, P.at(-1).h); const cut = R.u === u && R.off > ROUTE.lost; const over = P.findIndex((p) => p.R.isRoad && p.R.points[p.i].tunnel); let hill = true; for (let i = 300; i < P.length && !done; i++) { if (i === over + 200) { const v = R.u; R.at(P[i].x, P[i].y, P[i].h + 40); hill = R.u === v && R.off > ROUTE.lost; } done = at(i); }
  check(612, 'the clock follows the way: no short cut counts, nor the hill over the tunnel, and the finish ends it once', cut && hill && done === 'lap' && lp.laps === 1 && !lp.mode && lp.last > 0, `cut ${cut}, hill ${hill}, end ${done}`); setRun(lp, runs[0]); check(613, 'after a track the whole lap is timed as before', lp.L === track.length && lp.loop && lp.cps.length === 8 && Math.abs(lp.cps[0] - track.length / 9) < 1e-6, `circle ${lp.L.toFixed(1)} m`); }
{ const R = list[0].route, t = R.turns.find((q) => q.side) || R.turns[0]; R.reset(); R.u = t.s - 120; const n = R.next(), w = lapWords({ mode: true, running: true, countdown: 0, t: 12, trace: [], bestTrace: null, best: null, loop: false, u: 10, L: 9e3, len: 8e3 }, { run: list[0], turn: n }); R.hint = 0;
  check(614, 'a turn onto another road is told in time, and the small map gets the way ahead', !!n && Math.abs(n.left - 120) < 1 && n.side === t.side && w.includes(t.side > 0 ? 'Left' : t.side < 0 ? 'Right' : 'Straight') && w.includes('120 m') && routeAhead(R, 600).length > 100, `${t.side > 0 ? 'left' : 'right'} in ${n && n.left.toFixed(0)} m`); R.reset(); }

// a driver who keeps to the road and slows for its bends (a: m/s2 it dares in one)
export function driveRoute(run, vmax, a) {
  const R = run.route, P = R.points, n = P.length, O = P.map((p) => (p.R === track ? 0 : p.R.K.half * 0.4)); for (let k = 0; k < 60; k++) for (let i = 1; i < n - 1; i++) O[i] = (O[i - 1] + O[i + 1]) / 2;
  let W = P.map((p, i) => [p.x - Math.sin(p.yaw) * O[i], p.y + Math.cos(p.yaw) * O[i]]); for (let k = 0; k < 70; k++) W = W.map((p, i) => (i && i < n - 1 ? [(W[i - 1][0] + 2 * p[0] + W[i + 1][0]) / 4, (W[i - 1][1] + 2 * p[1] + W[i + 1][1]) / 4] : p));
  const hold = (i) => { const q = P[Math.max(0, Math.min(n - 1, i))], f = SURFACES[q.R.points[q.i].surface]; return Math.min(1, f.grip / 0.95) ** 1.6; };      // (slower on earth, slower still on sand)
  const vt = W.map((p, i) => { const q = W[Math.min(n - 1, i + 6)], o = W[Math.max(0, i - 6)], d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; return Math.min(vmax, Math.sqrt(a * hold(i) / Math.max(1e-4, Math.abs(wrap(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(p[1] - o[1], p[0] - o[0]))) / (d / 2)))); }); for (let i = n - 2; i >= 0; i--) vt[i] = Math.min(vt[i], Math.sqrt(vt[i + 1] ** 2 + 2 * 3 * hold(i) * Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1])));
  const car = createCar(spec), st = standAt(track, car, R.start), lp = createLaps(track.length, 0); setRun(lp, run); R.reset(); startLaps(lp); while (stepLaps(lp, R.at(car.x, car.y, car.z), DT) !== 'go'); let j = 0, t = 0, last = 0, off = 0, step = 0, z = null, hits = 0, where = '';
  while (t < 700) { const v = Math.hypot(car.vx, car.vy); let m = Infinity, jj = j; for (let i = j; i < Math.min(n, j + 24); i++) { const d = Math.hypot(W[i][0] - car.x, W[i][1] - car.y); if (d < m) { m = d; jj = i; } } if (jj > j) { j = jj; last = t; } if (t - last > 10) return { done: false, t, off, step, hits, where: `stuck at ${car.x | 0}, ${car.y | 0}` };
    const look = 5 + 0.34 * v; let i = j; while (i < n - 1 && Math.hypot(W[i][0] - car.x, W[i][1] - car.y) < look) i++; const al = wrap(Math.atan2(W[i][1] - car.y, W[i][0] - car.x) - car.yaw), want = Math.atan2(2 * (spec.wheelbase || 2.6) * Math.sin(al), look) * 1.15;
    trackStep(track, car, { steer: Math.max(-1, Math.min(1, want / steerLock(spec, v))), throttle: v < vt[j] - 0.3 ? 0.8 : 0, brake: v > vt[j] + 0.8 ? 0.5 : 0, handbrake: false, clutch: false }, DT, st); t += DT; if (t > 3 && m > off) { off = m; if (process.env.SAY) console.log(off.toFixed(1), car.x | 0, car.y | 0, P[j].s | 0, v.toFixed(1)); } if (z != null) step = Math.max(step, Math.abs(car.z - z)); z = car.z; if ((st.hitWall > 0.3 || st.hitSolid > 0.3) && !hits++) where = `hit at ${car.x | 0}, ${car.y | 0}`;
    if (stepLaps(lp, R.at(car.x, car.y, car.z), DT) === 'lap') return { done: true, t: lp.result.time, off, step, hits, where }; }
  return { done: false, t, off, step, hits, where: 'too slow' };
}
list.forEach((r, k) => { if (only && r.id !== only) return; const q = driveRoute(r, 27, 3.4); check(615 + k, `${r.title}: driven from its start to its finish by a careful driver`, q.done && !q.hits && q.off < 3.5 && q.step < 0.07 && q.t > r.medals[2], `${q.done ? `${(q.t / 60).toFixed(1)} minutes` : 'not finished'}, ${q.where || 'nothing hit'}, at most ${q.off.toFixed(1)} m off its line, biggest step ${(q.step * 1000).toFixed(0)} mm`); });
if (!only) { // the tea: the file and what stands in it
  const f = 'worlds/bhaktapur/tea.bin'; if (WORLD.files.tea && fs.existsSync(f)) { const raw = new Uint8Array(fs.readFileSync(f)), n0 = raw[0] | raw[1] << 8 | raw[2] << 16, H = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n0))), b = zlib.inflateSync(raw.subarray(4 + n0)), m = b.subarray(0, H.nx * H.ny), cell = (i, j) => (m[j * H.nx + i] - 64) / 8; let ha = 0, onRoad = 0, tall = 0; for (let j = 0; j < H.ny; j++) for (let i = 0; i < H.nx; i++) if (cell(i, j) > 0) { ha += 16e-4; const x = H.x + i * 4, y = H.y + j * 4; if (track.net.roadGap(x, y) < 1.5) onRoad++; }
    check(630, 'the tea gardens lie beside the roads and never on them', ha > 40 && onRoad === 0 && b.length === H.nx * H.ny * 3 + H.nsx * H.nsy * 2 + H.n * 6, `${ha.toFixed(0)} hectares, ${(H.n / 1000).toFixed(0)} thousand pieces of hedge, ${onRoad} points on a road, ${raw.length >> 10} KB`); } }
process.exit(fails ? 1 : 0);
