// The first-person view (cockpit.js): V switches between the chase camera and the driver's eye.
//   node test/cockpit.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { COCKPIT, cockpitView } from '../cockpit.js';
import { SABRE_WRS } from '../cars/sabre_wrs.js';

let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
// a body matrix: turned by yaw about the vertical, at (x, y, z) (three.js style, column-major)
const mat = (yaw, x = 0, y = 0, z = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]; };

// 1. The eye sits in the driver's seat, inside the body, behind the windscreen and ahead of the headrest
{
  const [x, y, z] = COCKPIT.eye, H = SABRE_WRS.bodyHalf;
  const inside = Math.abs(x) < H.length && Math.abs(z) < H.width && y > 1.0 && y < 1.35;
  const seat = x > -0.49 && x < 0.08 && Math.abs(z - -0.37) < 0.05 && y - 0.47 > 0.6 && y - 0.47 < 0.8;
  check('first person: the eye is in the driver\'s seat', inside && seat,
    `eye ${x} m along, ${y} m up (${((y - 0.47) * 100).toFixed(0)} cm above the cushion), ${z} m across (behind the steering wheel), inside the ${2 * H.length} x ${2 * H.width} m body`);
}
// 2. The view goes where the car goes: ahead along its heading, a few degrees down, at any heading and place
{
  let worst = 0, pitchOk = true;
  for (const yaw of [0, 0.7, 2.1, -2.8]) {
    const v = cockpitView(mat(yaw, 120, 15, -40));
    const d = v.target.map((t, k) => t - v.pos[k]), L = Math.hypot(...d);
    const fwd = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const along = (d[0] * fwd[0] + d[2] * fwd[2]) / L;
    worst = Math.max(worst, 1 - along);
    const pitch = Math.asin(-d[1] / L) * 180 / Math.PI;
    if (Math.abs(pitch - COCKPIT.pitchDeg) > 0.01) pitchOk = false;
    const ex = cockpitView(mat(yaw, 0, 0, 0)).pos;
    if (Math.abs(Math.hypot(...ex) - Math.hypot(...COCKPIT.eye)) > 1e-9) pitchOk = false;
  }
  check('first person looks ahead with the car', worst < 0.003 && pitchOk, `straight along the heading at every turn of the car (worst ${(worst * 100).toFixed(2)}% off), ${COCKPIT.pitchDeg} deg down`);
}
// 3. The key: V switches the view, and no other control uses V
{
  const main = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const uses = (main.match(/e\.code === 'KeyV'/g) || []).length;
  check('V switches chase / first person, used by nothing else', uses === 1 && /'KeyV'/.test(main.match(/GAME_KEYS = \[[^\]]*\]/)[0]), `${uses} handler for KeyV`);
}
if (fails) process.exit(1);
