// The benchmark lap (bench.js): the car on rails takes the same line at the same speed every time, inside what the road
// allows, and the sums of the report are right. Run: node test/bench.mjs
import { makeTrack } from '../track.js';
import { BENCH, PLACES, placeAt, speedLine, spotAt, sums, report, shortText } from '../bench.js';
let fails = 0;
function result(name, ok, ours) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${ours}`); }
const track = makeTrack(), P = track.points, L = track.length, v = speedLine(P);
{
  let side = 0, grip = 0, up = 0, down = 0, slowest = 1e9, time = 0;
  for (let i = 0; i < P.length; i++) { const b = (i + 1) % P.length, ds = P[i].ds || 1, a = (v[b] ** 2 - v[i] ** 2) / (2 * ds); side = Math.max(side, v[i] ** 2 * Math.abs(P[i].k)); up = Math.max(up, a); down = Math.max(down, -a); slowest = Math.min(slowest, v[i]); time += ds / v[i]; grip = Math.max(grip, v[i]); }
  result('the lap\'s speed stays inside its own limits, all the way round', side < BENCH.side + 0.01 && up < BENCH.accel + 0.1 && down < BENCH.brake + 0.1 && grip <= BENCH.top + 1e-3 && slowest > 3,
    `corners up to ${side.toFixed(1)} m/s2, ${(slowest * 3.6).toFixed(0)} to ${(grip * 3.6).toFixed(0)} km/h, a lap in ${time.toFixed(0)} s`);
}
{
  let gap = 0, turn = 0, step = 0, prev = spotAt(P, -0.25); const z = (q) => P[q.i].h + q.up;
  for (let s = 0; s < L + 50; s += 0.25) { const q = spotAt(P, s); gap = Math.max(gap, Math.hypot(q.x - prev.x, q.y - prev.y)); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(q.heading - prev.heading), Math.cos(q.heading - prev.heading)))); step = Math.max(step, Math.abs(z(q) - z(prev))); prev = q; }
  result('the car glides: no jump forward, sideways or in height, over the start line too', gap < 0.5 && turn < 0.05 && step < 0.12, `in steps of 25 cm: at most ${(gap * 100).toFixed(0)} cm, ${(turn * 57.3).toFixed(2)} degrees, ${(step * 100).toFixed(1)} cm up or down`);
}
result('every place on the lap has a name, in order', placeAt(10, L) === 'city' && placeAt(1000, L) === 'jungle' && placeAt(1200, L) === 'river crossing' && placeAt(L + 10, L) === 'city' && placeAt(-1, L) === PLACES.at(-1)[1], PLACES.map(([s, n]) => `${n} from ${s} m`).join(', '));
{
  const F = []; for (let i = 0; i < 1000; i++) F.push({ s: i * 4, ms: i % 100 === 7 ? 50 : 10, cpu: 4, draws: 1500, tris: 1e6, gpu: i % 2 ? { 'main picture': 6, shadows: 2 } : null });
  const R = report(F, L), W = R.whole, s = sums([3, 1, 2, null, NaN]);
  result('the sums: average fps, the slowest hundredth, the graphics card\'s parts', Math.abs(W.fps - 1000 / 10.4) < 0.1 && Math.abs(W.low1 - 20) < 0.1 && W.graphicsMs.mid === 8 && W.graphicsPasses.shadows.mid === 2 && W.triangles === 1e6 && s.avg === 2 && s.n === 3 && R.worst[0].ms === 50,
    `${W.fps} fps, slowest 1% ${W.low1} fps, graphics ${W.graphicsMs.mid} ms`);
  const T = shortText({ when: '2026-12-22 11:00', graphicsCard: 'card', quality: 'high', drawn: [1, 2], screen: [1, 2], pixelRatio: 1, lap: R });
  result('the text to paste holds every place and every part', PLACES.filter(([a]) => a < 3990).every(([, n]) => T.includes(n + ':')) && T.includes('shadows 2') && shortText({ when: '', graphicsCard: '', quality: '', drawn: [], screen: [], pixelRatio: 1, lap: report(F.map((f) => ({ ...f, gpu: null })), L) }).includes('no graphics timer'), `${T.split('\n').length} lines`);
}
process.exit(fails ? 1 : 0);
