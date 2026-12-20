// The chase camera's feel (camfeel.js): wider view at speed, springy arm from real accelerations, shake only from
// real things (road, engine near the redline, wind, wall hits). Run: node test/camfeel.mjs
import { createFeel, stepFeel, FEEL } from '../camfeel.js';
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
const run = (c, secs, s = createFeel()) => { let o; let maxY = 0, maxX = 0; for (let t = 0; t < secs; t += 1 / 120) { o = stepFeel(s, typeof c === 'function' ? c(t) : c, 1 / 120); maxY = Math.max(maxY, Math.abs(o.y)); maxX = Math.max(maxX, Math.abs(o.x)); } return { ...o, maxY, maxX, s }; };

// 1. standing still on smooth asphalt: camera dead still, 60 deg
{
  const o = run({ v: 0, ax: 0, ay: 0, rpm: 900, redline: 7500, zu: 0, hit: 0 }, 3);
  result('parked: no shake, 60 deg view', o.maxY < 1e-6 && o.maxX < 1e-6 && Math.abs(o.fov - 60) < 0.01, 'a still car is a still picture', `fov ${o.fov.toFixed(2)}, shake ${(o.maxY * 1000).toFixed(3)} mm`);
}
// 2. view widens with speed, gently
{
  const a = run({ v: 200 / 3.6 }, 6).fov, b = run({ v: 100 / 3.6 }, 6).fov;
  result('view widens toward top speed, a few degrees', a > 65 && a <= FEEL.fovTop && b > 60 && b < a, 'Forza-style subtle FOV with speed', `100 km/h: ${b.toFixed(1)} deg, 200 km/h: ${a.toFixed(1)} deg`);
}
// 3. hard acceleration: camera trails back a little, settles, never past the limit
{
  const o = run({ v: 20, ax: 6 }, 3);
  result('accelerating hard: camera trails back a little', o.long < -0.3 && o.long >= -FEEL.boomMax, 'the arm stretches under acceleration', `${o.long.toFixed(2)} m`);
  const b = run({ v: 20, ax: -9 }, 3);
  result('braking hard: camera closes in, capped', b.long > 0.3 && b.long <= FEEL.boomMax, 'the arm compresses under braking', `+${b.long.toFixed(2)} m`);
}
// 4. road: gravel-like tyre motion shakes, smooth road doesn't; capped at 2 cm
{
  const rough = run((t) => ({ v: 20, zu: 0.012 * Math.sin(t * 2 * Math.PI * 14) + 0.008 * Math.sin(t * 2 * Math.PI * 23) }), 3);
  const smoothRd = run((t) => ({ v: 20, zu: 0.03 * Math.sin(t * 2 * Math.PI * 0.4) }), 3);
  result('rough road buzzes the camera, a long gentle swell does not', rough.maxY > 0.003 && rough.maxY <= FEEL.roadMax && smoothRd.maxY < rough.maxY / 3,
    'shake follows the road texture under the tyres', `rough ${(rough.maxY * 1000).toFixed(1)} mm, swell ${(smoothRd.maxY * 1000).toFixed(1)} mm`);
}
// 5. wind only at high speed; engine only near the redline
{
  const slow = run({ v: 100 / 3.6, rpm: 3000, redline: 7500 }, 3), fast = run({ v: 225 / 3.6, rpm: 3000, redline: 7500 }, 3);
  const red = run({ v: 100 / 3.6, rpm: 7400, redline: 7500 }, 3);
  result('wind buffeting only at high speed, engine only near the redline', slow.maxX < 1e-6 && fast.maxX > 0.004 && red.maxX > 0.0005 && red.maxX < 0.003,
    'small, from real speed and rpm', `100 km/h ${(slow.maxX * 1000).toFixed(2)} mm, 225 km/h ${(fast.maxX * 1000).toFixed(1)} mm, redline ${(red.maxX * 1000).toFixed(2)} mm`);
}
// 6. a wall hit gives one jolt that dies away, sized by the hit
{
  const s = createFeel(); stepFeel(s, { v: 20, hit: 8 }, 1 / 120);
  let max = 0; for (let i = 0; i < 30; i++) max = Math.max(max, Math.abs(stepFeel(s, { v: 20, hit: 0 }, 1 / 120).y));
  let late = 0; for (let i = 0; i < 120; i++) late = Math.abs(stepFeel(s, { v: 20, hit: 0 }, 1 / 120).y);
  result('wall hit: one jolt, gone within a second', max > 0.02 && max <= FEEL.hitMax && late < 0.001, 'impact jolt sized by the hit', `peak ${(max * 100).toFixed(1)} cm, after 1 s ${(late * 1000).toFixed(2)} mm`);
}
// 7. shake 0 switches every shake off
{
  const old = FEEL.shake; FEEL.shake = 0;
  const o = run((t) => ({ v: 225 / 3.6, rpm: 7400, redline: 7500, zu: 0.01 * Math.sin(t * 90) }), 2);
  FEEL.shake = old;
  result('shake setting 0 = no shake at all', o.maxX === 0 && o.maxY === 0, 'a setting to turn it off', `${o.maxX} / ${o.maxY}`);
}
process.exit(fails ? 1 : 0);
