// Crash damage (damage.js): how deep, where, what comes loose, and every car's own list against its own model. Run from the game folder: node test/damage.mjs
// What it costs while driving is tools/measure/crash.mjs; what it looks like, tools/headless/crash_look.mjs. DAMAGE_NOTES.md.
import fs from 'node:fs';
import { createDamage, mend, takeHit, bend, fold, foldNoise, tent, hurtParts, contactOf, shorter, createLean, touchLean, stepLean, CRUSH, STIFF, DEEPEST } from '../damage.js';
import { CARS } from '../cars/index.js';
import { specOf } from '../car.js';
import { createCar } from '../physics.js';
import { makeTrack, trackStep } from '../track.js';
import { MX5_ND2 } from '../cars/mx5_nd2.js';
let fails = 0; const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };

// a plain block as long and wide as a car, its skin a point every 10 cm; only the stiff height of it (CRUSH.tall) meets a wall
function block({ L = 2.2, W = 0.9, y0 = 0.40, tall = CRUSH.tall, parts = {} } = {}) {
  const P = [], N = [], area = [], g = 0.1, add = (p, n, a) => { P.push(...p); N.push(...n); area.push(a); };
  for (let y = y0 + tall / 6; y < y0 + tall; y += tall / 3) { for (let z = -W + g / 2; z < W; z += g) for (const s of [1, -1]) add([s * L, y, z], [s, 0, 0], g * tall / 3); for (let x = -L + g / 2; x < L; x += g) for (const s of [1, -1]) add([x, y, s * W], [0, 0, s], g * tall / 3); }
  return createDamage({ mass: 1550 }, { parts }, { P: Float32Array.from(P), N: Float32Array.from(N), area: Float32Array.from(area) });
}
const E = (m, v, e = 0.15) => 0.5 * m * v * v * (1 - e * e), wall = (v, m = 1550, n = [-1, 0, 0]) => ({ kind: 'wall', n, at: [2.2, 0.5, 0], vn: v, energy: E(m, v) * (v > CRUSH.onset ? 1 - (CRUSH.onset / v) ** 2 : 0) });
const depth = (q, D = block()) => { const h = takeHit(D, q); return h ? h.depth : 0; };

{ const d = depth(wall(15.56, 1850)); check('a real crash test comes out right', Math.abs(d - 0.44) < 0.05, `1,850 kg at 56 km/h into a wall: ${(d * 100).toFixed(0)} cm shorter (measured: 44, NHTSA NCAP-KAR-15-005)`); }
{ const v = [2, 4, 7, 11, 16, 22, 30], d = v.map((x) => depth(wall(x))); check('the harder the hit, the deeper; a bump bends nothing', d[0] === 0 && d.every((x, i) => !i || x > d[i - 1] || x >= DEEPEST.front - 1e-6), v.map((x, i) => `${(x * 3.6).toFixed(0)} km/h ${(d[i] * 100).toFixed(0)} cm`).join(', ')); check('it never goes into the cabin', Math.max(...d) <= DEEPEST.front, `${(Math.max(...d) * 100).toFixed(0)} cm at most`); }
{ const D = block(), a = depth(wall(12), D), b = depth(wall(12), D), one = depth(wall(12 * Math.SQRT2)); check('a second hit goes on from the first, and is met by harder metal', b > 0.02 && b < a, `${(a * 100).toFixed(0)} cm, then ${(b * 100).toFixed(0)} more; both at once ${(one * 100).toFixed(0)}`); check('two hits crush about as far as their energy in one', Math.abs(a + b - one) < 0.12); mend(D); check('mended, it is as new', Math.abs(depth(wall(12), D) - a) < 1e-6 && D.hits.length === 0); }
{ const D = block(), h = takeHit(D, wall(14)), at = (x, y, z) => { const p = [x, y, z], e = [0, 0, 0]; const c = bend(h, p, e); return [c, p, e]; }; const nose = at(2.2, 0.55, 0), wing = at(1.6, 0.55, 0.85), door = at(0, 0.55, 0.9), tail = at(-2.2, 0.55, 0);
  check('the nose goes back, the wing less, the doors and the tail stay', nose[0] > wing[0] && wing[0] > 0.05 && door[0] === 0 && tail[0] === 0 && nose[1][0] < 2.2 && Math.abs(nose[1][2]) < 1e-9, `nose ${(nose[0] * 100).toFixed(0)}, wing ${(wing[0] * 100).toFixed(0)}, door ${(door[0] * 100).toFixed(0)} cm`); let turned = 0; for (let x = 2.2; x > 0; x -= 0.02) { if (at(x - 0.02, 0.5, 0)[1][0] >= at(x, 0.5, 0)[1][0]) turned++; } check('nothing is pushed through what is behind it', !turned); }
{ const D = block(), h = takeHit(D, { ...wall(13), kind: 'post', r: 0.2, at: [2.2, 0.5, 0.4] }), c = (z) => { const p = [2.2, 0.5, z]; return bend(h, p, [0, 0, 0]); }; check('a tree goes in deep and narrow, where it stands', c(0.4) > 0.3 && c(-0.6) < 0.05 && h.depth > depth(wall(13)), `${(c(0.4) * 100).toFixed(0)} cm at the trunk, ${(c(-0.6) * 100).toFixed(0)} on the other side; a wall ${(depth(wall(13)) * 100).toFixed(0)}`); }
{ const rail = takeHit(block({ y0: 0.2, tall: 0.6 }), { ...wall(10), low: 0.45, high: 0.8 }), p = [2.2, 0.6, 0], q = [2.2, 0.1, 0]; check('a rail bends what it meets, not what is under it', bend(rail, p, [0, 0, 0]) > 3 * bend(rail, q, [0, 0, 0])); }
{ const w = foldNoise(1, 0.5, 0.2); check('a sheet that did not get shorter does not fold', fold([1, 0.5, 0.2], [0, 1, 0], [0.02, 0, 0], 1, ...w) === 0); let most = 0; for (let x = 0; x < 1; x += 0.01) most = Math.max(most, Math.abs(fold([x, 0.7, 0.3], [0, 1, 0], [-0.4, 0, 0], 1, ...foldNoise(x, 0.7, 0.3)))); check('one that got shorter by 40 % stands in folds of a few centimetres', most > 0.02 && most < 0.14, `${(most * 100).toFixed(1)} cm`); check('a bonnet folds up in its middle and stays held at its ends', tent(1.15, 0.35, 0.5) > 0.12 && tent(1.15, 0.35, 0) === 0 && tent(1.15, 0.35, 1) === 0 && tent(1.15, 0, 0.5) === 0); }
{ const D = block({ parts: { lamp: { nodes: /x/, breaks: 0.03, off: 0.4 }, bumper: { nodes: /x/, loose: 0.1, off: 0.34 }, door: { nodes: /x/, loose: 0.17, off: 0.62 } } }), at = { lamp: [2.1, 0.6, 0.7], bumper: [2.2, 0.5, 0], door: [0, 0.6, 0.9] }; for (const k in at) D.parts[k].points = [at[k].slice()]; const hit = (v) => { const h = takeHit(D, wall(v)); if (h) hurtParts(D, h); return Object.values(D.parts).map((p) => p.state).join(); };
  const a = hit(4.5), b = hit(9), c = hit(17); check('lamps break first, then the bumper hangs, then it is gone; the doors know nothing of it', a === 'broken,whole,whole' && b === 'broken,loose,whole' && /^(broken|off),off,whole$/.test(c), [a, b, c].join(' | ')); }

// ---- what the physics writes down, turned into the car's own frame
{ const track = makeTrack(), P = track.points, hit = (turn, v) => { const s = P.findIndex((q, i) => i > 60 && P.slice(i - 30, i + 30).every((o) => !o.openL && !o.openR)), p = P[s], car = createCar(MX5_ND2), st = { hint: s }; car.x = p.x; car.y = p.y; car.yaw = p.heading + turn; car.vx = v; car.gear = 3; for (let k = 0; k < 900; k++) { trackStep(track, car, { throttle: 0, brake: 0, steer: 0 }, 1 / 240, st); const q = st.hits.map((r) => contactOf(car, r)).filter((x) => x.energy > 0); if (q.length) return { q: q[0], car, st }; } return null; };
  const a = hit(1.4, 14), b = hit(0.35, 25), c = hit(-1.5, -10), len = (q) => Math.hypot(...q.n);
  check('into a wall nose first: pushed back, from the front', a && a.q.n[0] < -0.9 && a.q.at[0] > 1.5 && Math.abs(len(a.q) - 1) < 1e-6, a && `push ${a.q.n.map((x) => x.toFixed(2)).join(' ')}, ${(a.q.energy / 1000).toFixed(0)} kJ`);
  check('along a wall on the left: pushed to the right, and sliding', b && b.q.n[2] > 0.8 && b.q.slide && Math.abs(b.q.slide[0]) > 5, b && `push ${b.q.n.map((x) => x.toFixed(2)).join(' ')}`); check('backwards: from behind', c && c.q.n[0] > 0.9 && c.q.at[0] < -1.5);
  const most = 0.5 * MX5_ND2.mass * 14 * 14; check('no more energy goes into the metal than the car had', a && a.q.energy < most && a.q.energy > 0.6 * most, a && `${(a.q.energy / 1000).toFixed(0)} of ${(most / 1000).toFixed(0)} kJ`); }
{ const car = createCar(MX5_ND2); car.tip = { phi: Math.PI / 2, w: 0, piv: 3, onBody: true }; const q = contactOf(car, { kind: 'ground', vn: 3, energy: 5000 }); check('lying on its right side, the ground pushes at the right side', q.n[2] < -0.99 && q.energy > 0); car.tip.phi = Math.PI; const r = contactOf(car, { kind: 'ground', vn: 3, energy: 5000 }); check('and on its roof, at the roof', r.n[1] < -0.99); }

{ // up to the wall: the drawn car goes on by what its nose lost while it touches, and gives it back as it rolls away
  const D = block(), q = wall(15); const whole = shorter(D, q); takeHit(D, q); const gap = shorter(D, q), side = shorter(D, { ...q, n: [0, 0, 1] }), L = createLean(), dt = 1 / 60; touchLean(L, -1, 0, gap, 15, 0, 0); for (let i = 0; i < 4; i++) stepLean(L, 0.03, dt, -0.03 * i, 0); const near = L.x; for (let i = 0; i < 60; i++) stepLean(L, 0, dt, -0.1, 0); const stands = L.x; for (let i = 0; i < 100; i++) stepLean(L, 0.08, dt, -0.1 - 0.08 * i, 0);
  check('a crushed nose is drawn at the wall, not a nose length before it', whole === 0 && gap > 0.3 && side < 0.02 && Math.abs(near - gap) < 0.12 && stands > 0.7 * near && Math.abs(L.x) < 0.01, `${(gap * 100).toFixed(0)} cm shorter, ${(near * 100).toFixed(0)} cm further in while it touches, ${(L.x * 100).toFixed(1)} after rolling 8 m`); }
// ---- every car's list: its parts are in its model, and break in the right order
for (const c of CARS) {
  const mod = await import(`../cars/${c.file}`), D = mod.DAMAGE, spec = specOf(mod); if (!D) { check(`${c.title}: has a damage list`, !mod.LOOK, 'none: it stays whole in a crash'); continue; }
  const b = fs.readFileSync(new URL('../' + mod.LOOK.model, import.meta.url)), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), names = J.nodes.map((n) => n.name || ''), mats = J.materials.map((m) => m.name || ''), lost = Object.entries(D.parts).filter(([, p]) => !names.some((n) => p.nodes.test(n))).map(([k]) => k);
  check(`${c.title}: every part of its list is in its model`, !lost.length && mats.some((m) => D.paint.test(m)) && (!D.inner || fs.existsSync(new URL('../' + D.inner, import.meta.url))), lost.join() || `${Object.keys(D.parts).length} parts`);
  const odd = Object.entries(D.parts).filter(([, p]) => { const s = [p.breaks, p.loose, p.off].filter((x) => x != null); return !s.length || s.some((x, i) => !(x > 0) || (i && x <= s[i - 1])) || (p.loose != null && !p.hinge && !p.hang); }).map(([k]) => k); check(`${c.title}: a part breaks, then hangs, then falls, and what hangs has something to hang from`, !odd.length, odd.join());
  const S = { ...STIFF, ...D.stiff }; check(`${c.title}: its nose is stiffer than its side`, S.front[1] > S.side[1] && spec.mass > 500);
}
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
