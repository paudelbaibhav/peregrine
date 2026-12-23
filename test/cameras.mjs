// The camera's views (cameras.js): every view, driven round the whole lap and through the awkward moments with the real walls,
// houses, trees, stones, land and water. Run: node test/cameras.mjs (part of node test/all.mjs)
import fs from 'node:fs';
import { spec } from './spec.mjs';
import { createCar } from '../physics.js';
import { makeTrack, trackStep, locate, groundAt, placeOnGrid, resetCar, CAR_HALF } from '../track.js';
import { ORDER, VIEWS, LOOKING, viewsFor, createCameras } from '../cameras.js';
import { solidAt, addCameraBlocker, offWalls, clearShare, nextShare } from '../camera.js';
import { createFeel, stepFeel } from '../camfeel.js';
import { SABRE_WRS } from '../cars/sabre_wrs.js';
import { loadGroundNode } from '../ground.js';
import { makeSolids } from '../solids.js';
import { housePlan, houseSolid, houseLookup } from '../houses.js';
import { wayOf } from '../water.js';
import { loadWorld } from './world.mjs';
import { robotLap } from './robot.mjs';

let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const track = makeTrack(), P = track.points, W = await loadWorld(track), ground = await loadGroundNode(), heightAt = W.world.heightAt, way = wayOf(track);
track.ground = ground; track.solids = makeSolids(W.world, W.man.seed);
{ const kit = JSON.parse(fs.readFileSync(new URL('../houses/houses.json', import.meta.url))); const plan = housePlan(track, kit); addCameraBlocker(houseSolid(plan, kit)); W.world.inHouse = houseLookup([...plan.houses, ...plan.back]); }

// the body's world matrix as main.js draws it: on the road's slope, turned by its heading, leaning on its springs
const mid = (car) => (car.a - car.b) / 2;
function bodyOf(car, st) {
  const g = st.ground, l = st.loc, hx = g.slopeAlong * l.tx - g.slopeSide * l.ty, hy = g.slopeAlong * l.ty + g.slopeSide * l.tx, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const n = Math.hypot(hx, 1, hy), up = [-hx / n, 1 / n, hy / n]; let f = [c, hx * c + hy * s, -s]; const d = f[0] * up[0] + f[1] * up[1] + f[2] * up[2]; f = f.map((v, k) => v - up[k] * d); const fl = Math.hypot(...f); f = f.map((v) => v / fl);
  let w = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], u = up; const r = car.tip ? car.tip.phi : 0;
  if (r) { const a = Math.cos(r), b = Math.sin(r); [u, w] = [u.map((v, k) => v * a + w[k] * b), w.map((v, k) => v * a - u[k] * b)]; }
  const lift = r ? Math.max(0, spec.height * 0.5 * Math.abs(Math.sin(r)) + (Math.cos(r) < 0 ? spec.height * -Math.cos(r) : 0)) : 0;
  return [...f, 0, ...u, 0, ...w, 0, car.x + c * mid(car), car.z + lift, -(car.y + s * mid(car)), 1];
}
const poseOf = (car) => ({ x: car.x, y: car.y, z: car.z, yaw: car.yaw, ride: car.ride, roll: car.tip ? car.tip.phi : 0 });
const frame = (cam, car, st, dt = 1 / 60, more = {}) => cam.step({ pose: poseOf(car), car, ride: car.ride ? car.ride.zu.reduce((a, b) => a + b) / 4 : 0, body: bodyOf(car, st), base: 0, lean: [0, 0], hint: st.hint, ...more }, dt);
const make = (id, o = {}) => createCameras({ spec, track, heightAt, water: way.waterOver, start: id, ...o });

// what a camera at this place would be inside of, or null. onCar: a view that sits on or in the car
const H = spec.bodyHalf || CAR_HALF;
function inside(v, car, st, onCar) {
  const [x, z, ny] = v.pos, y = -ny; if (!v.pos.every(Number.isFinite) || !v.target.every(Number.isFinite)) return 'nothing (not a number)';
  const cs = Math.cos(car.yaw), sn = Math.sin(car.yaw), u = (x - car.x) * cs + (y - car.y) * sn - mid(car) - (H.centre || 0), w = -(x - car.x) * sn + (y - car.y) * cs;
  if (onCar) { if (Math.abs(u) > H.length + 0.02 || Math.abs(w) > H.width) return 'out of the car'; }        // inside the box that hits the walls, so in no wall
  else {
    if (Math.abs(u) < H.length && Math.abs(w) < H.width && z < car.z + (spec.height || 1.4)) return 'the car';
    if (solidAt(track, heightAt, x, y, z, st.hint)) return 'a wall, a house or the land';
    for (const o of track.solids(x, y, 1)) if (Math.hypot(o.x - x, o.y - y) < o.r + 0.1 && !(o.top != null && z > heightAt(o.x, o.y) + o.top)) return `a ${o.what}`;
  }
  const g = groundAt(track, st.loc); if (z < (onCar ? car.z + 0.25 : Math.min(g.height, heightAt(x, y)) + 0.3)) return 'the road';
  const s = way.waterOver(x, y); if (s != null && z < s + 0.2) return 'the water';
  return null;
}
const steep = (v) => Math.atan2(v.pos[1] - v.target[1], Math.hypot(v.pos[0] - v.target[0], v.pos[2] - v.target[2])) * 57.3;
const KEYS = { ahead: {}, left: { left: true }, right: { right: true }, behind: { left: true, right: true } };
const onCarNow = (cam) => (VIEWS[cam.id].kind !== 'arm' || (cam.back && cam.overBoot)) && !cam.look.on;

// 1. the two views from before are the same to the millimetre: the old chase camera, written out here as it was in main.js
{
  const cam = make('chase'), eye = make('cockpit'), feel = createFeel(); let yaw = null, pos = null, share = 1, worst = 0, seen = 0, k = 0, pushed = 0;
  robotLap(track, spec, 0.6, 130, (car, st) => {
    if (k++ % 4) return; const dt = 1 / 60, v = frame(cam, car, st); if (yaw == null) yaw = car.yaw; frame(eye, car, st);
    yaw += (car.yaw - yaw) * Math.min(1, dt * 3); const f = stepFeel(feel, { v: car.vx, ax: car.ax, ay: car.ay, rpm: car.rpm, redline: spec.redline, zu: car.ride ? car.ride.zu.reduce((a, b) => a + b) / 4 : 0, hit: 0 }, dt);
    const tz = car.z + (car.ride ? car.ride.z : 0), b = 5.4 - f.long, want = { x: car.x - Math.cos(yaw) * b - Math.sin(yaw) * f.lat, y: car.y - Math.sin(yaw) * b + Math.cos(yaw) * f.lat, z: tz + 2.07 }; want.z = Math.max(want.z, heightAt(want.x, want.y) + 1);
    pos ??= { ...want }; const q = Math.min(1, dt * 6); for (const a of ['x', 'y', 'z']) pos[a] += (want[a] - pos[a]) * q;
    const e = { x: car.x, y: car.y, z: tz + 1.2 }, spot = offWalls(track, pos, st.hint); share = nextShare(share, clearShare(track, heightAt, e, spot, st.hint), dt);
    const at = ['x', 'y', 'z'].map((a) => e[a] + (spot[a] - e[a]) * share), d = Math.hypot(at[0] - v.pos[0], at[1] + v.pos[2], at[2] - v.pos[1]); seen++;
    if (track.solids(spot.x, spot.y, 1).some((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < o.r + 0.4) || share < 0.6) pushed++; else worst = Math.max(worst, d, Math.abs(v.fov - f.fov + 11));
  });
  check('the chase view is as it was', worst < 1e-3 && pushed < seen * 0.03, `${seen} pictures of a lap, at most ${(worst * 1000).toFixed(2)} mm from the old camera (${pushed} left out: beside a trunk or a wall, where it now keeps clear)`);
}
// 2. all six, looking ahead, left, right and behind, round the whole lap at speed
{
  const cams = ORDER.flatMap((id) => Object.entries(KEYS).map(([k, keys]) => { const c = make(id); Object.assign(c.keys, keys); return { c, k, id, last: null, most: 0 }; })), bad = {}; let n = 0, k = 0, lowest = 99;
  const lap = robotLap(track, spec, 0.75, 170, (car, st) => {
    if (k++ % 8) return;
    for (const q of cams) {
      const v = frame(q.c, car, st, 1 / 30), at = inside(v, car, st, onCarNow(q.c)); n++;
      if (at) (bad[`${q.id} ${q.k}: ${at}`] ||= []).push(Math.round(st.s));
      const rel = [v.pos[0] - car.x, v.pos[1] - car.z, v.pos[2] + car.y]; if (q.last && !v.cut) q.most = Math.max(q.most, Math.hypot(...rel.map((a, i) => a - q.last[i]))); q.last = rel;
      if (VIEWS[q.id].kind === 'arm') lowest = Math.min(lowest, 33 - steep(v));
    }
  });
  check('six views, ahead, left, right and behind, round the lap: never inside anything', lap.done && !Object.keys(bad).length, `${n} pictures at up to ${lap.top.toFixed(0)} km/h; ${Object.entries(bad).slice(0, 6).map(([a, s]) => `${a} x${s.length} at ${s.slice(0, 4)} m`).join('; ') || 'clear of the car, walls, houses, trees, stones, land and water'}`);
  check('no view looks straight down on the roof', lowest > 0, `at most ${(33 - lowest).toFixed(0)} degrees down`);
  const jump = cams.filter((q) => q.k === 'ahead').map((q) => [q.id, q.most]); check('the views glide', jump.every(([, m]) => m < 1.6), `biggest move against the car between two pictures (1/30 s): ${jump.map(([i, m]) => `${i} ${m.toFixed(2)}`).join(', ')} m`);
}
// 3. the awkward moments: reversing into a wall, sideways against it, a hard crash, a roll, a spin off the road, R, the river
{
  const bad = {}, spots = [300, 520, 900, 1150, 1250, 1600, 2300, 2900, 3400, 3900]; let n = 0;
  const cases = {
    'reversing into the wall': (car, p) => { car.yaw = p.heading + 1.4; car.gear = -1; car.vx = -4; return { throttle: 0, brake: 1, steer: 0 }; },
    'sideways into the wall': (car, p) => { car.vy = -9; car.vx = 6; return { throttle: 0.3, brake: 0, steer: -0.4 }; },
    'a hard crash': (car, p) => { car.yaw = p.heading - 0.9; car.vx = 30; car.gear = 3; return { throttle: 1, brake: 0, steer: 0 }; },
    'a spin': (car, p) => { car.vx = 22; car.r = 3; car.gear = 2; return { throttle: 1, brake: 0, steer: 1, handbrake: true }; },
    'a roll': (car, p) => { car.vx = 14; car.vy = -10; car.roll = true; return { throttle: 0, brake: 0, steer: 0 }; },
  };
  for (const s of spots) for (const [name, setUp] of Object.entries(cases)) {
    const p = P[s % P.length], car = createCar(spec), st = placeOnGrid(track, car, 0); Object.assign(car, { x: p.x, y: p.y, yaw: p.heading, z: p.h }); st.hint = s % P.length;
    const input = { handbrake: false, clutch: false, ...setUp(car, p) }, cams = ORDER.flatMap((id) => ['ahead', 'behind', 'left'].map((k) => { const c = make(id); Object.assign(c.keys, KEYS[k]); return c; }));
    trackStep(track, car, input, 1 / 240, st); if (car.roll) { car.tip.phi = 1.2; car.tip.w = 2.5; }
    for (let k = 0; k < 720; k++) {
      trackStep(track, car, input, 1 / 240, st); if (k === 600) { resetCar(track, car, st, 1 / 240); for (const c of cams) c.snap(poseOf(car)); } if (k % 12) continue;
      for (const c of cams) { const v = frame(c, car, st, 1 / 20), rolled = Math.abs(car.tip?.phi || 0) > 0.05, at = rolled && onCarNow(c) ? null : inside(v, car, st, onCarNow(c)); n++; if (at) bad[`${name}, ${c.id}${c.back ? ' behind' : c.glance ? ' left' : ''}: ${at} (${s} m)`] = (bad[`${name}, ${c.id}${c.back ? ' behind' : c.glance ? ' left' : ''}: ${at} (${s} m)`] || 0) + 1; }
    }
  }
  const B = Object.entries(bad); check('reversing, sliding, crashing, rolling, spinning and R: never inside anything', !B.length, `${n} pictures at ${spots.length} places; ${B.length ? `${B.length} kinds: ` + B.slice(0, 6).map(([a, k]) => `${a} x${k}`).join('; ') : 'clear'}`);
}
// 4. the look round the standing car, by mouse, close and far, low and high, along the lap and against a wall
{
  const bad = {}; let n = 0; const cam = make('chase');
  for (let i = 0; i < P.length; i += 131) for (const d of [0, -1]) {
    const p = P[i], car = createCar(spec), st = placeOnGrid(track, car, 0), off = d ? -((p.wallR ?? p.wall) - H.width - 0.15) : 0; Object.assign(car, { x: p.x - Math.sin(p.heading) * off, y: p.y + Math.cos(p.heading) * off, yaw: p.heading }); st.hint = i; st.loc = locate(track, car.x, car.y, i); st.ground = groundAt(track, st.loc); car.z = st.ground.height; st.s = p.s;
    cam.snap(poseOf(car)); for (const close of [0.1, 10]) for (const tilt of [-400, 90, 400]) { cam.drag(0, tilt, close); for (let a = 0; a < 24; a++) { cam.drag(15 / LOOKING.drag, 0); const at = inside(frame(cam, car, st), car, st, false); n++; if (at) (bad[at] ||= []).push(`${Math.round(p.s)}${d ? 'w' : ''}`); } }
  }
  const B = Object.entries(bad); check('looking round the parked car: never inside anything', !B.length, `${n} pictures; ${B.map(([a, s]) => `${a} x${s.length} at ${s.slice(0, 5)}`).join('; ') || 'clear, also with the car against a wall'}`);
  // a trunk standing where the camera wants to be (none on this lap stands inside the walls: the next track's may): it slides round it
  {
    const p = P[1000], car = createCar(spec), st = placeOnGrid(track, car, 0), real = track.solids; Object.assign(car, { x: p.x, y: p.y, yaw: p.heading }); st.hint = 1000; st.loc = locate(track, car.x, car.y, 1000); st.ground = groundAt(track, st.loc); car.z = st.ground.height;
    const o = { x: car.x - Math.cos(p.heading - 0.5) * 4.6, y: car.y - Math.sin(p.heading - 0.5) * 4.6, r: 0.3, what: 'trunk' }; track.solids = () => [o]; cam.snap(poseOf(car)); cam.drag(0, 0, 0.85); let hit = 0, near = 9, last = null, most = 0;
    for (let a = 0; a < 360; a++) { cam.drag(1 / LOOKING.drag, 0); const v = frame(cam, car, st); hit += !!inside(v, car, st, false); near = Math.min(near, Math.hypot(v.pos[0] - o.x, -v.pos[2] - o.y)); if (last) most = Math.max(most, Math.hypot(...v.pos.map((q, i) => q - last[i]))); last = v.pos; }
    track.solids = real; check('a trunk in the camera\'s way: it slides round it', !hit && near > 0.6, `never nearer than ${near.toFixed(2)} m to its middle, biggest step ${most.toFixed(2)} m`);
  }
  const p = P[300], car = createCar(spec), st = placeOnGrid(track, car, 20), c = make('chase'); frame(c, car, st); c.drag(400, 60); for (let k = 0; k < 600; k++) frame(c, car, st);
  const stays = c.look.on; car.vx = 12; let k = 0; for (; k < 600 && c.look.on; k++) frame(c, car, st); check('it stays while the car stands and goes home when you drive', stays && k < 300, `still there after 10 s; home ${(k / 60).toFixed(1)} s after driving off`);
  const paused = make('hood'); frame(paused, car, st); paused.drag(100, 0); const a = frame(paused, car, st, 1 / 60, { paused: true }); paused.setStick(1, 0); for (let i = 0; i < 30; i++) frame(paused, car, st, 1 / 60, { paused: true }); const b = frame(paused, car, st, 1 / 60, { paused: true });
  check('with the game paused the look round still turns (mouse and stick)', Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) > 1, `${Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]).toFixed(1)} m round the car`);
}
// 5. what each view says of itself: inside or not, the choice kept, a car's own numbers
{
  const p = placeOnGrid(track, createCar(spec), 20), car = createCar(spec), st = placeOnGrid(track, car, 20), at = {}; for (const id of ORDER) { const c = make(id); frame(c, car, st); at[id] = c.inside; c.keys.left = c.keys.right = true; frame(c, car, st); at[id + ' behind'] = c.inside; }
  check('only the driver\'s seat is inside the car', Object.entries(at).every(([k, v]) => v === (k === 'cockpit')), 'the cabin\'s sound, the mirrors and the hidden head go by this');
  let kept = null; const store = { get: () => kept, set: (v) => { kept = v; } }, a = make(null, { keep: store }), seen = [a.id]; for (let k = 0; k < ORDER.length; k++) { a.next(); seen.push(a.id); }
  a.set('bumper'); const b = make(null, { keep: store }), blocked = make(null, { keep: { get() { throw 1; }, set() { throw 1; } } }); blocked.next();
  check('V goes through all of them and back to the first; the choice is remembered', seen.join() === [...ORDER, ORDER[0]].join() && b.id === 'bumper' && blocked.id === ORDER[1], seen.join(', '));
  const own = viewsFor({ ...SABRE_WRS, views: { hood: { eye: [0.5, 1.3, 0.1], fov: -5 } } }), small = viewsFor({ bodyHalf: { length: 1.9, width: 0.8 }, height: 1.2 });
  check('a car brings its own numbers, and one that brings none gets them from its size', own.hood.eye[2] === 0.1 && own.hood.fov === -5 && own.hood.pitch === VIEWS.hood.pitch && small.bumper.eye[0] < 1.9 && small.hood.eye[1] < 1.2 && small.side.lat > 0.8 + 0.4, `small car: bonnet ${small.hood.eye.map((v) => v.toFixed(2))}, bumper ${small.bumper.eye.map((v) => v.toFixed(2))}`);
  const main = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8'); check('one place asks which view it is', !/camMode/.test(main) && (main.match(/'KeyV'/g) || []).length === 2, 'main.js asks cams.inside');
}
process.exit(fails ? 1 : 0);
