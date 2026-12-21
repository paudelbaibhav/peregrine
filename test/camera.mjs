// The chase camera never ends up inside a wall, a hillside or a house (camera.js). His ask on Dec 20: drifting
// toward a wall put the camera behind it, and the houses are coming. Run: node test/camera.mjs
import { makeTrack, groundAt, locate } from '../track.js';
import { clearShare, nextShare, solidAt, offWalls, addCameraBlocker, cameraBlockers } from '../camera.js';
import { loadWorld } from './world.mjs';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));   // the wall line on one side (front yards)

const track = makeTrack(), P = track.points, n = P.length;
const W = await loadWorld(track);
const heightAt = W ? W.world.heightAt : null;
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
// the camera for a car at track point i, d metres left of centre, looking from `ang` (rad, relative to the road)
function shot(i, d, ang, dist = 6.8, up = 2.3) {
  const p = P[i], loc = locate(track, p.x - Math.sin(p.heading) * d, p.y + Math.cos(p.heading) * d, i), g = groundAt(track, loc);
  const cx = p.x - Math.sin(p.heading) * d, cy = p.y + Math.cos(p.heading) * d;
  const eye = { x: cx, y: cy, z: g.height + 1.2 };
  const a = p.heading + Math.PI + ang;                          // behind the car, turned by ang
  let spot = { x: cx + Math.cos(a) * dist, y: cy + Math.sin(a) * dist, z: g.height + up };
  if (heightAt) spot.z = Math.max(spot.z, heightAt(spot.x, spot.y) + 1.0);   // as main.js: never sink into a hill
  spot = offWalls(track, spot, i);
  const share = clearShare(track, heightAt, eye, spot, i);
  const cam = { x: eye.x + (spot.x - eye.x) * share, y: eye.y + (spot.y - eye.y) * share, z: eye.z + (spot.z - eye.z) * share };
  return { share, cam, g, loc, inside: solidAt(track, heightAt, cam.x, cam.y, cam.z, i) };
}

// 1. On an open straight, the camera keeps its full distance
{
  const s = shot(300, 0, 0);
  result('Open straight: camera at full distance', s.share === 1 && !s.inside,
    'nothing in the way, so the camera stays where it is', `share ${s.share.toFixed(2)}`);
}
// 2. Car against a city wall, sliding so the camera swings toward the wall
{
  const i = 300, hw = sideWall(P[i], 1), rows = [];
  let ok = true;
  for (const ang of [0.6, 1.0, 1.4]) {                          // camera swung toward the left wall
    const s = shot(i, hw - 1.0, -ang);
    const back = Math.hypot(s.cam.x - P[i].x + Math.sin(P[i].heading) * (hw - 1.0), s.cam.y - P[i].y - Math.cos(P[i].heading) * (hw - 1.0));
    rows.push(`${Math.round(ang * 57.3)} deg: ${back.toFixed(1)} m from the car, inside the wall line`);
    if (s.inside || (ang < 1.2 && back < 3) || Math.abs(locate(track, s.cam.x, s.cam.y, i).d) >= sideWall(s.g, 1)) ok = false;
  }
  result('Car against a city wall, camera swung toward it', ok,
    'the camera slides along the inside of the wall, behind the car, never behind the wall', rows.join('; '));
}
// 3. Everywhere round the lap, from every side: the camera never ends up inside anything
{
  let shots = 0, bad = 0, pulled = 0;
  for (let i = 0; i < n; i += 10) for (const d of [-3, 0, 3]) for (let k = 0; k < 8; k++) {
    const s = shot(i, Math.max(-sideWall(P[i], -1) + 1, Math.min(sideWall(P[i], 1) - 1, d)), k * Math.PI / 4);
    shots++; if (s.inside) bad++; if (s.share < 1) pulled++;
  }
  result('Every 10 m round the lap, 8 directions, 3 places across the road', bad === 0,
    'whichever way the car faces, the camera is never inside a wall or a hillside',
    `${shots} camera spots${heightAt ? ' (real terrain)' : ' (no terrain bake: walls only)'}, ${bad} inside something, ${pulled} pulled in`);
}
// 4. Coming back out is smooth, going in is at once
{
  let share = 0.2, most = 0;
  for (let f = 0; f < 120; f++) { const next = nextShare(share, 1, 1 / 60); most = Math.max(most, next - share); share = next; }
  const snap = nextShare(1, 0.3, 1 / 60);
  result('Camera eases back out, snaps in', most < 0.06 && share > 0.95 && snap === 0.3,
    'it never hangs inside a wall, and never jumps back out', `biggest step out ${(most * 6.8).toFixed(2)} m a frame, back to ${(share * 100).toFixed(0)}% in 2 s; in: at once`);
}
// 5. A house (or anything the later layers add) pulls the camera in too
{
  const p = P[300], bx = p.x - Math.cos(p.heading) * 4, by = p.y - Math.sin(p.heading) * 4;
  addCameraBlocker((x, y) => Math.hypot(x - bx, y - by) < 1.0);   // a 2 m post 4 m behind the car
  const s = shot(300, 0, 0);
  cameraBlockers.length = 0;
  result('Something else solid behind the car (a house, added by its layer)', s.share < 0.5 && !s.inside,
    'the camera stops in front of it', `${(s.share * 6.8).toFixed(1)} m back`);
}
console.log(fails ? `\n${fails} camera case(s) failed` : '\nAll camera cases passed');
process.exit(fails ? 1 : 0);
