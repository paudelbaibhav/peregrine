// The mini map (minimap.js) and the curve signboards (signs.js), Dec 20 2026. His asks on a call: a round mini
// map, top right, turning with the car like GTA's; signs big on the real road, facing the car, not on the map.
// Run: node test/minimap.mjs
import { makeTrack, trackStep, placeOnGrid, locate, groundAt, START_FINISH_AT } from '../track.js';
import { createCar } from '../physics.js';
import { spec } from './spec.mjs';
import { computeSigns, boardShape, boardTurn, BOARD } from '../signs.js';
import { MAP, toMap, northOnRim, viewRange, createMiniMap } from '../minimap.js';
import { DT } from './robot.mjs';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));   // the wall line on one side (front yards)

const track = makeTrack(), P = track.points, n = P.length;
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
const R = MAP.size / 2;

// 1. Heading-up: the car's arrow points up whichever way it faces; north on the rim turns round
{
  let worst = 0;
  const rows = [];
  for (const yaw of [0, 0.7, Math.PI / 2, 2.5, Math.PI, -1.2]) {
    const car = { x: 120, y: -40 };
    const ahead = toMap(car.x + Math.cos(yaw) * 100, car.y + Math.sin(yaw) * 100, car.x, car.y, yaw, R, 200);
    const left = toMap(car.x - Math.sin(yaw) * 50, car.y + Math.cos(yaw) * 50, car.x, car.y, yaw, R, 200);
    const self = toMap(car.x, car.y, car.x, car.y, yaw, R, 200);
    worst = Math.max(worst, Math.abs(ahead.x - self.x), Math.abs(left.y - self.y), Math.abs(self.x), Math.abs(self.y - MAP.carDown * R));
    if (!(ahead.y < self.y - 40 && left.x < self.x - 20)) worst = 99;
    const nr = northOnRim(yaw);                                   // north, by the same maths as the map itself
    const nm = toMap(car.x, car.y + 100, car.x, car.y, yaw, R, 200);
    worst = Math.max(worst, Math.abs(Math.atan2(nm.y - self.y, nm.x - self.x) - Math.atan2(nr.y, nr.x)) % (2 * Math.PI) > 1e-9 ? 99 : 0);
    rows.push(`${(yaw * 180 / Math.PI).toFixed(0)} deg: N at ${(Math.atan2(nr.x, -nr.y) * 180 / Math.PI).toFixed(0)} deg on the rim`);
  }
  result('Map turns with the car (heading up), compass N moves round the rim', worst < 1e-9,
    'GTA V and Forza Horizon: the arrow always points up, the map turns under it, N sits on the rim where north is',
    rows.join('; '));
}

// 2. The coming curve shows: 150 m before each turn, at 80 km/h, the turn's start is inside the round map
{
  const miss = [];
  for (const t of track.turns) {
    const c = P[(t.i - 150 + n) % n], p = P[t.i];
    const m = toMap(p.x, p.y, c.x, c.y, c.heading, R, viewRange(80 / 3.6));
    if (!(Math.hypot(m.x, m.y) < R - 6)) miss.push(t.name);   // (inside the round map; off to the side when the car is still in the turn before)
  }
  result('Each of the 20 turns shows on the map 150 m before it', miss.length === 0,
    'a racing mini map shows the next corner before you reach it', miss.length ? 'missing: ' + miss.join(', ') : `all ${track.turns.length} turns in view`);
}

// 3. The map zooms out with speed, within its limits
{
  const r0 = viewRange(0), r1 = viewRange(100 / 3.6), r2 = viewRange(200 / 3.6);
  result('Zooms out with speed', r0 === MAP.near && r1 > r0 && r2 >= r1 && r2 <= MAP.far,
    'Forza Horizon: the map shows more road the faster you go', `${r0} m at a stop, ${r1.toFixed(0)} m at 100 km/h, ${r2.toFixed(0)} m at 200 km/h`);
}

// 4. Signboards: every turn warned, before it, on the left past the wall, the right picture
{
  const signs = computeSigns(track), bad = [];
  const warned = new Set(signs.map((s) => s.turn));
  for (const t of track.turns) {
    const prior = track.turns[(track.turns.indexOf(t) - 1 + track.turns.length) % track.turns.length];
    const own = signs.find((s) => s.turn === t.name), dbl = signs.find((s) => s.turn === prior.name && s.kind === 'double');
    if (!own && !dbl) bad.push(`${t.name}: no sign`);
    if (own) {
      const before = (t.s - own.s + track.length) % track.length;
      if (before < 12 || before > 91) bad.push(`${t.name}: ${before.toFixed(0)} m before`);
      const loc = locate(track, own.x, own.y, own.i), g = groundAt(track, loc);
      const sd = own.side ?? 1;   // (Dec 21: on the right where the left is a rock wall's face)
      if (!(sd * loc.d > sideWall(g, sd) + 0.3)) bad.push(`${t.name}: not past the wall (${loc.d.toFixed(1)} m, wall ${sideWall(g, sd).toFixed(1)} m)`);
    }
  }
  const hp = signs.filter((s) => s.kind === 'hairpin').map((s) => s.turn.split(' ')[0]).join(', ');
  if (hp !== 'T7, T8, T14') bad.push('hairpin signs on ' + hp);
  result('A signboard before every turn, past the wall (left, or right where the left is rock)', bad.length === 0,
    "Nepal's signs (IRC:67): a warning triangle on the left, ~50 m before a bend in town and ~90 m out of town; hairpins get their own sign",
    bad.length ? bad.join('; ') : `${signs.length} signs cover all ${track.turns.length} turns (close S-bends share one); hairpins on ${hp}`);
}

// 4b. Readable from the car: the picture faces the coming car, the board is big, high and clear of the road
{
  const bad = [];
  const [a, b, c] = boardShape().pos;
  const boardWidth = Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]);
  const frontZ = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);   // > 0: the picture's side faces +z
  if (!(frontZ > 0)) bad.push('the picture is on the back of the board');
  const signs = computeSigns(track);
  for (const sg of signs) {
    const t = boardTurn(sg.heading), nx = Math.sin(t), nz = Math.cos(t);      // the front's direction, Three.js
    const dot = nx * Math.cos(sg.heading) + nz * -Math.sin(sg.heading);       // with the direction of travel
    if (!(dot < -0.999)) bad.push(`${sg.turn}: faces ${dot.toFixed(2)} along the road`);
    const p = P[sg.i], dCentre = locate(track, sg.x, sg.y, sg.i).d;
    if ((sg.side ?? 1) * dCentre - boardWidth / 2 < sideWall(p, sg.side ?? 1)) bad.push(`${sg.turn}: board reaches over the wall line`);
  }
  const xs = boardShape().pos.map((q) => q[0]), width = Math.max(...xs) - Math.min(...xs);
  if (width < 2) bad.push(`board only ${width.toFixed(2)} m wide`);
  if (BOARD.bottom < 2) bad.push(`board's lowest edge ${BOARD.bottom} m above the road`);
  result('Signs readable from the car: facing it, big, above the road, past the wall', bad.length === 0,
    'a warning sign faces oncoming traffic; racing games make them big enough to read at speed (a real one is about 0.9 m)',
    bad.length ? bad.join('; ') : `all ${signs.length} face the coming car; boards ${width.toFixed(1)} m wide, lowest edge ${BOARD.bottom} m up, wholly past the wall line`);
}

// 5. The map and the signs change nothing in the physics: the same drive with the map drawn and toggled every
//    frame gives the very same car, and the track's numbers are untouched
{
  // a stand-in for the browser's canvas, so the real drawing code runs in Node
  const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const el = { getContext: () => ctx2d, style: {}, width: 0, height: 0 };
  const store = {};
  Object.assign(globalThis, {
    document: { createElement: () => ({ ...el, style: {} }), body: { appendChild() {} } },
    Image: class { set src(v) { if (this.onload) this.onload(); } },
    Path2D: class { moveTo() {} lineTo() {} closePath() {} }, devicePixelRatio: 1,
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  });
  const snap = () => JSON.stringify(P.map((p) => [p.x, p.y, p.h, p.grip, p.wall, p.width, p.bank]));
  const before = snap();
  const drive = (withMap) => {
    const car = createCar(spec), st = placeOnGrid(track, car, 20);
    const map = withMap ? createMiniMap(track, START_FINISH_AT) : null;
    let toggles = 0;
    for (let k = 0; k < 240 * 12; k++) {
      const input = { throttle: k < 240 * 8 ? 1 : 0, brake: k >= 240 * 8 ? 0.6 : 0, steer: Math.sin(k / 400) * 0.2, handbrake: false, clutch: false, shiftUp: false, shiftDown: false, toggleMode: false };
      trackStep(track, car, input, DT, st);
      if (map && k % 4 === 0) { map.draw(car, st.loc.s, DT * 4); if (k % 480 === 0) { map.toggle(); toggles++; } }
    }
    return { car: JSON.stringify([car.x, car.y, car.yaw, car.vx, car.vy, car.rpm, car.gear]), toggles, on: map ? map.on : null };
  };
  const a = drive(false), b = drive(true);
  const same = a.car === b.car && snap() === before;
  result('The mini map and the signs change nothing in the physics', same && b.toggles > 2,
    'a map is a picture of the road; drawing it or switching it off must not move the car',
    `${same ? 'same car to the last digit' : 'DIFFERENT'} after 12 s with the map drawn and switched ${b.toggles} times; track numbers ${snap() === before ? 'untouched' : 'CHANGED'}`);
}

// 6. Light: the drawn loop has under 1,200 points, and the map draws a lap quickly in Node
{
  const pts = Math.ceil(n / MAP.every);
  const t0 = performance.now();
  const map = createMiniMap(track, START_FINISH_AT); for (let k = 0; k < 2000; k++) { const p = P[(k * 2) % n]; map.draw({ x: p.x, y: p.y, yaw: p.heading, vx: 20 }, p.s, 0.016, { spots: [{ x: p.x, y: p.y, logo: 'lap', goal: true }] }); }
  const ms = (performance.now() - t0) / 2000;
  result('Light enough for a laptop', pts < 1200 && ms < 0.5,
    'a HUD map should cost well under a millisecond a frame', `${pts} points in the loop, a picture put together in ${ms.toFixed(3)} ms`);
}

process.exit(fails ? 1 : 0);
