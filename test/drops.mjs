// Water drops on the car (waterdrops.js): real forces, not a painted fade. Sources in game-map/vfx/RESEARCH-water-drops.md.
//   node test/drops.mjs        (part of node test/all.mjs)
import { DROPS, SCREEN, dropForces, stepScreen, createScreen, createPanel, stepPanel, mergeDrops, screenAir, stepDrop } from '../waterdrops.js';

let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const uL = 1e-9, sl = SCREEN.slope * Math.PI / 180;
const parkedScreen = { along: -DROPS.g * Math.sin(sl), across: 0 };
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// 1. Air speed that takes a drop off a flat glass plate, against wind-tunnel numbers (Simon & White: water drops of
// 125 uL came off below 9.9 m/s, 200 uL below 7.9 m/s); small drops need much more air
{
  const off = (v) => { for (let U = 0; U < 40; U += 0.05) if (dropForces(v * uL, DROPS.glass, { along: 0, across: 0 }, U).moves) return U; return 99; };
  const a = off(125), b = off(200), c = off(5);
  check('drops: the air needed to move a drop matches the wind tunnel', a < 9.9 && a > 6 && b < 7.9 && b < a && c > 1.5 * a,
    `a 125 uL drop starts to move at ${a.toFixed(1)} m/s of air, 200 uL at ${b.toFixed(1)} m/s, a 5 uL drop at ${c.toFixed(1)} m/s`);
}
// 2. A parked car's windscreen: small drops stay, big ones run down (Hooshanginejad & Lee 2022)
{
  const sm = dropForces(5 * uL, DROPS.glass, parkedScreen, 0), big = dropForces(40 * uL, DROPS.glass, parkedScreen, 0);
  check('drops: parked, small drops stay on the windscreen and big ones run down', !sm.moves && big.moves && big.fa < 0,
    `a 5 uL drop is held (${(sm.f * 1e6).toFixed(0)} uN of gravity against ${(sm.hold * 1e6).toFixed(0)} uN of hold); a 40 uL drop runs down (${(big.f * 1e6).toFixed(0)} against ${(big.hold * 1e6).toFixed(0)} uN)`);
}
// 3. Driving: drops hold at town speed and are pushed up the glass at speed, the top of the screen first (fast air there),
// the base last (slow air at the base of a windscreen)
{
  const up = (s, v) => { for (let k = 0; k < 300; k++) { const F = dropForces(v * uL, DROPS.glass, parkedScreen, screenAir(s, k / 3.6)); if (F.moves && F.fa > 0) return k; } return 999; };
  const top = up(SCREEN.length, 5), mid = up(SCREEN.length / 2, 5), base = up(0, 5);
  const town = dropForces(5 * uL, DROPS.glass, parkedScreen, screenAir(SCREEN.length / 2, 40 / 3.6));
  check('drops: held at town speed, pushed up the windscreen at speed', !town.moves && top < mid && mid < base && mid > 50 && mid < 110,
    `a 5 uL drop stays put at 40 km/h; it starts up the glass at ${top} km/h near the roof, ${mid} km/h mid-screen, ${base} km/h at the base`);
}
// 4. The seat's forces: hard braking sends drops down the glass, a hard corner sends them to the outside
{
  const brake = dropForces(20 * uL, DROPS.glass, { along: parkedScreen.along - 9 * Math.cos(sl), across: 0 }, 0);
  const left = dropForces(20 * uL, DROPS.glass, { along: parkedScreen.along, across: 9 }, 0);
  const still = dropForces(20 * uL, DROPS.glass, parkedScreen, 0);
  check('drops: braking throws them down the glass, a corner to the outside', !still.moves && brake.moves && brake.fa < 0 && left.moves && left.fc > 0,
    `a 20 uL drop holds when parked, moves down under 0.9 g of braking, and to the right in a 0.9 g left-hander`);
}
// 5. Drops that touch merge into one, keeping the water; the merged drop is heavy enough to run as a stream
{
  const list = [{ s: 0.3, u: 0, vol: 18 * uL }, { s: 0.3, u: 0.003, vol: 18 * uL }];
  const before = list.reduce((m, d) => m + d.vol, 0);
  mergeDrops(list, DROPS.glass);
  const left = list.filter((d) => d.vol > 0);
  const runs = dropForces(left[0].vol, DROPS.glass, parkedScreen, 0).moves;
  const alone = dropForces(18 * uL, DROPS.glass, parkedScreen, 0).moves;
  check('drops: touching drops merge and run down', left.length === 1 && Math.abs(left[0].vol - before) < 1e-15 && runs && !alone,
    `two 18 uL drops 3 mm apart become one of ${(left[0].vol / uL).toFixed(0)} uL; each alone holds, together they run down`);
}
// 6. Drying: a 5 uL drop takes tens of minutes in still air and a few minutes in fast air (Hu & Larson; Ranz-Marshall)
{
  const dry = (air) => { const d = { s: 0, u: 0, vol: 5 * uL }; let t = 0; while (d.vol > DROPS.minVol && t < 7200) { stepDrop(d, DROPS.paint, { along: 0, across: 0 }, air, 0.5); t += 0.5; } return t; };
  const still = dry(0), fast = dry(20);
  check('drops: dry slowly in still air, quickly in fast air', still > 600 && still < 3600 && fast < still / 5 && fast > 60,
    `a 5 uL drop dries in ${(still / 60).toFixed(0)} min parked, ${(fast / 60).toFixed(1)} min in 20 m/s air`);
}
// 7. A whole windscreen after the ford: a parked car keeps most drops (the big ones run to the base); at 110 km/h the
// air clears the upper glass over the roof while the base keeps some; and the drops never pass the cap
{
  const run = (v, T) => { const r = rng(5), sc = createScreen(); for (let t = 0; t < 2; t += 1 / 60) stepScreen(sc, { v: 10 }, 1 / 60, 60, r);
    const n0 = sc.drops.length; for (let t = 0; t < T; t += 1 / 60) stepScreen(sc, { v }, 1 / 60, 0, r); return { n0, sc }; };
  const p = run(0, 20), f = run(110 / 3.6, 20);
  const upper = (sc) => sc.drops.filter((d) => d.s > SCREEN.length * 0.6).length;
  const capped = (() => { const sc = createScreen(); for (let t = 0; t < 10; t += 1 / 60) stepScreen(sc, { v: 10 }, 1 / 60, 1000, rng(2)); return sc.drops.length <= SCREEN.maxDrops; })();
  check('drops: the windscreen keeps them parked, the airflow clears them at speed', p.sc.drops.length > 0.6 * p.n0 && f.sc.gone.top > 0 && upper(f.sc) < upper(p.sc) && capped,
    `${p.n0} drops after the ford; 20 s parked: ${p.sc.drops.length} left (${p.sc.gone.bottom} ran off the base); 20 s at 110 km/h: ${f.sc.drops.length} left, ${f.sc.gone.top} blown over the roof, ${upper(f.sc)} on the upper glass vs ${upper(p.sc)} parked`);
}
// 8. The body sides: beads stay on a parked car; the air pushes them back at speed (upper doors before the low sills)
{
  const run = (kind, v) => { const r = rng(3), p = createPanel(); for (let t = 0; t < 2; t += 1 / 60) stepPanel(p, kind, { v: 10 }, 1 / 60, 40, r);
    const n0 = p.drops.length; for (let t = 0; t < 30; t += 1 / 60) stepPanel(p, kind, { v }, 1 / 60, 0, r); return { n0, n: p.drops.length, shift: p.shift }; };
  const lowP = run('low', 0), lowF = run('low', 70 / 3.6), highF = run('high', 70 / 3.6);
  check('drops: beads on the body stay parked and blow back at speed', lowP.n > 0.9 * lowP.n0 && highF.n < lowF.n && highF.shift > 0,
    `low panels: ${lowP.n0} beads, ${lowP.n} after 30 s parked, ${lowF.n} at 70 km/h; upper doors at 70 km/h: ${highF.n} left of ${highF.n0}`);
}

if (fails) process.exit(1);
