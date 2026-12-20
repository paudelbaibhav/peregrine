// The drawn car sits between its last two physics steps (drawpose.js), so the chase camera never sees it jump a whole
// step back and forth at uneven frame rates (his "going forward and rendering backward and forward", Dec 20).
// Not physics: the physics steps are the same with or without it. Run: node test/drawpose.mjs
import { spawnSync } from 'child_process';
import { makePose, capture, blend, POSE } from '../drawpose.js';
import { MX5_ND2 } from '../cars/mx5_nd2.js';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, placeOnGrid } from '../track.js';

let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
const DT = 1 / 240;

// 1. Halfway between two steps is halfway; the heading takes the short way round across +-180 deg
{
  const a = makePose(), b = makePose();
  a.x = 0; b.x = 0.16; a.yaw = 3.1; b.yaw = -3.1;
  const p = blend(a, b, 0.5);
  const ok = Math.abs(p.x - 0.08) < 1e-9 && Math.abs(Math.abs(p.yaw) - Math.PI) < 0.01;
  result('drawn car halfway between two steps, heading the short way round', ok,
    'interpolated rendering draws the state at the frame time', `x ${p.x.toFixed(3)} m, yaw ${p.yaw.toFixed(3)} rad`);
}
// 2. A jump (car put back on the grid) is drawn at once, not slid across the map
{
  const a = makePose(), b = makePose(); b.x = POSE.snap + 50;
  const p = blend(a, b, 0.2);
  result('a reset is drawn where the car is, not slid', p.x === b.x, 'teleports skip interpolation', `x ${p.x}`);
}
// 3. Drawing changes nothing in the physics: same steps give the same car
{
  const t = makeTrack(), c1 = createCar(MX5_ND2), c2 = createCar(MX5_ND2);
  const s1 = placeOnGrid(t, c1, 20), s2 = placeOnGrid(t, c2, 20);
  const input = { throttle: 1, brake: 0, steer: 0.3, handbrake: false, clutch: false };
  const pa = makePose(), pb = makePose(), p = makePose();
  for (let i = 0; i < 2400; i++) {
    trackStep(t, c1, input, DT, s1);
    capture(c2, pa); trackStep(t, c2, input, DT, s2); blend(pa, capture(c2, pb), 0.37, p);
  }
  const same = c1.x === c2.x && c1.y === c2.y && c1.vx === c2.vx && c1.yaw === c2.yaw;
  result('drawing between steps leaves the physics exactly as it was', same, 'render-only', `after 10 s: ${same ? 'identical' : 'different'}`);
}
// 4. The measured wobble: car-to-camera distance frame to frame at 70 fps +-15%, 140 km/h, real physics
{
  const out = spawnSync(process.execPath, ['tools/stutter_probe.mjs'], { encoding: 'utf8' }).stdout;
  const m = out.match(/ 70 fps.*now: ([\d.]+) \/ ([\d.]+)\s+interpolated: ([\d.]+) \/ ([\d.]+)/);
  const ok = m && +m[4] < 1.5 && +m[2] > 5;
  result('the car no longer slides toward and away from the camera at uneven frame rates', !!ok,
    'smooth: under a centimetre', m ? `before: mean ${m[1]} cm, worst ${m[2]} cm; now: mean ${m[3]} cm, worst ${m[4]} cm` : 'probe failed');
}
process.exit(fails ? 1 : 0);
