// Is the real car still exactly the real car? One long drive of made-up keys (corners, slides, the handbrake, both pedals, gears by hand, reverse, R, crashes into
// walls and trees) goes through another version's physics and through this one, and every number of the car is compared at every step: equal to the last bit, or not.
//   node tools/race/same_drive.mjs <folder of the other version> [minutes] [cars/<car>.js]
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const other = process.argv[2], minutes = +(process.argv[3] || 10), carFile = process.argv[4] || 'cars/sabre_wrs.js', here = path.resolve(import.meta.dirname, '../..');
if (!other) { console.log('which folder?'); process.exit(2); }
async function open(dir) {
  const I = (f) => import(pathToFileURL(path.join(path.resolve(dir), f)).href), was = process.cwd(); process.chdir(dir);
  const T = await I('track.js'), P = await I('physics.js'), spec = Object.values(await I(carFile)).find((v) => v && v.gears), W = await (await I('test/world.mjs')).loadWorld(T.makeTrack()), track = T.makeTrack();
  track.ground = await (await I('ground.js')).loadGroundNode(); track.solids = (await I('solids.js')).makeSolids(W.world, W.man.seed); process.chdir(was);
  // and a trunk of its own at the road's edge every 170 m, so that trees are hit too
  const real = track.solids, more = track.points.filter((p, i) => i % 170 === 90).map((p, i) => ({ x: p.x - Math.sin(p.heading) * (i % 2 ? 3 : -3), y: p.y + Math.cos(p.heading) * (i % 2 ? 3 : -3), r: 0.3 })); track.solids = (x, y, r) => [...real(x, y, r), ...more.filter((o) => Math.hypot(o.x - x, o.y - y) < r + o.r)];
  const car = P.createCar(spec); return { T, track, car, st: T.placeOnGrid(track, car, 20) };
}
const A = await open(other), B = await open(here); let seed = 20261223; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const nums = (o, out = [], deep = 0) => { for (const k of Object.keys(o).sort()) { const v = o[k]; if (k === 'spec' || k === 'race') continue; if (typeof v === 'number') out.push(v); else if (typeof v === 'boolean') out.push(+v); else if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object' && deep < 3) nums(v, out, deep + 1); } return out; };
let k = { throttle: 1, brake: 0, steer: 0, handbrake: false, clutch: false }, left = 0, hits = 0, solid = 0, resets = 0, steps = Math.round(minutes * 60 * 240), rolled = 0, bad = null, count = 0, slow = 0;
for (let i = 0; i < steps && !bad; i++) {
  if (left-- <= 0) { left = Math.floor(20 + rnd() * 260); const c = B.car, l = B.st.loc, P = B.track.points, a = P[(l.a + 30) % P.length], e = Math.atan2(-Math.sin(c.yaw) * (a.x - c.x) + Math.cos(c.yaw) * (a.y - c.y), Math.cos(c.yaw) * (a.x - c.x) + Math.sin(c.yaw) * (a.y - c.y));
    k = { throttle: rnd() < 0.75 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0, steer: rnd() < 0.7 ? (Math.abs(e) < 0.06 ? 0 : Math.sign(e)) : Math.floor(rnd() * 3) - 1, handbrake: rnd() < 0.08, clutch: rnd() < 0.05 }; }
  const once = { shiftUp: rnd() < 0.002, shiftDown: rnd() < 0.002, toggleMode: rnd() < 0.0002, toggleDsc: rnd() < 0.0004 }, inp = { ...k, ...once }; slow = Math.hypot(B.car.vx, B.car.vy) < 0.6 ? slow + 1 : 0;
  if (slow > 700 || rnd() < 0.00004) { slow = 0; resets++; A.T.resetCar(A.track, A.car, A.st); B.T.resetCar(B.track, B.car, B.st); const roll = rnd() < 0.3 ? 2 + rnd() * 3 : 0, v = 8 + rnd() * 30; for (const c of [A.car, B.car]) { c.vx = v; c.gear = 3; if (roll) { c.vy = 6; c.tip.w = roll; } } }      // (thrown over now and then)
  A.T.trackStep(A.track, A.car, { ...inp }, 1 / 240, A.st); B.T.trackStep(B.track, B.car, { ...inp }, 1 / 240, B.st);
  hits += B.st.hitWall > 1; solid += B.st.hitSolid > 1; rolled += B.car.tip && Math.abs(B.car.tip.phi) > 1;
  const same = (x, y) => { const a = nums(x), b = nums(y); count += a.length; if (a.length !== b.length) return 'not the same numbers in it'; for (let j = 0; j < a.length; j++) if (!Object.is(a[j], b[j])) return `${a[j]} became ${b[j]}`; return null; };
  const w = same(A.car, B.car) || (i % 24 === 0 ? same(A.st, B.st) : null); if (w) bad = `step ${i}: ${w}`;
}
console.log(`${bad ? 'FAIL' : 'PASS'}  ${carFile}: ${minutes} minutes, ${steps.toLocaleString('en-US')} steps, ${count.toLocaleString('en-US')} numbers ${bad ? bad : 'all equal'}; ${hits} steps hitting a wall, ${solid} a tree or stone, ${(rolled / 240).toFixed(0)} s on its side or roof, ${resets} times R`);
process.exit(bad ? 1 : 0);
