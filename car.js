// The car the player drives: picked by the address (?car=, ?setup=) from cars/index.js, checked, with its setup in it. Every other
// file takes the car's numbers from SPEC and its looks from CAR.look, so a new car or a new setup is a new file in cars/ and one line in its list.
//   tests and tools in Node: PLAY=<car> SETUP=<setup>; the physics tests name a car file themselves (test/spec.mjs)
import { CARS, SETUPS } from './cars/index.js';
import { applySetup } from './setup.js';
import { picked } from './pick.js';
import { shop } from './shop.js';
import { newHere, FIRST_CAR } from './story/first.js';
const ask = (k, env) => (typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search).get(k) : null) || (typeof process !== 'undefined' && process.env ? process.env[env] : null) || null;

// what a car's file must have for the physics, and for being shown
const N = (x) => typeof x === 'number' && Number.isFinite(x), POS = (x) => N(x) && x > 0;
const MUST = { name: (x) => !!x, mass: POS, wheelbase: POS, frontWeight: (x) => POS(x) && x < 1, cgHeight: POS, yawInertiaFactor: POS, height: POS, track: POS, ride: (r) => !!r && ['unsprung', 'springF', 'springR', 'damperF', 'damperR', 'tyre', 'tyreDamp', 'pitchInertia', 'rollInertia'].every((k) => POS(r[k])),
  idleRpm: POS, redline: POS, torqueCurve: (c) => Array.isArray(c) && c.length > 1 && c.every((p, i) => p.length === 2 && (!i || p[0] > c[i - 1][0])), engineBrakeNm: POS, drivetrainEfficiency: POS, gears: (g) => Array.isArray(g) && g.length > 0 && g.every((r, i) => POS(r) && (!i || r < g[i - 1])), reverse: POS,
  finalDrive: POS, shiftTime: POS, clutchMaxNm: POS, clutchReleaseTime: POS, engineInertia: POS, stallRpm: POS, idleControlNm: POS, wheelRadius: POS, tyreWidth: POS, gripStatic: POS, gripSliding: POS, peakSlipDeg: POS, loadSensitivity: N, brakeMaxG: POS, brakeFront: (x) => POS(x) && x < 1,
  stabilityMinKmh: N, dragArea: POS, rollingResist: POS, maxSteerDeg: POS, steerGripMargin: POS, steerTimeToLock: POS };
export function checkSpec(s) {
  const bad = []; if (!s) return ['the file exports no car (an object with gears)'];
  for (const k in MUST) if (!(k in s)) bad.push(`"${k}" is missing`); else if (!MUST[k](s[k])) bad.push(`"${k}" is not usable: ${JSON.stringify(s[k])}`);
  if (s.drive && !['awd', 'rwd'].includes(s.drive)) bad.push(`drive is "${s.drive}": the physics knows awd and rwd so far`);
  if (s.drive === 'awd' && !(s.frontDriveShare > 0 && s.frontDriveShare < 1)) bad.push('a car that drives all four wheels needs frontDriveShare, between 0 and 1');
  return bad;
}
const LOOKS = { model: (x) => typeof x === 'string', wheel: (w) => !!w && POS(w.x) && POS(w.z) && POS(w.r), patch: (p) => !!p && POS(p.x) && POS(p.z), rear: (r) => Array.isArray(r) && r.length === 2, screen: (s) => !!s && POS(s.length) && Array.isArray(s.base) && Array.isArray(s.top) };
export function checkLook(s, look) {
  const bad = []; if (!look) return ['it has no LOOK yet (a model and its measures), so it can only be used in the physics tests'];
  for (const k in LOOKS) if (!LOOKS[k](look[k])) bad.push(`LOOK.${k} is missing or not usable`);
  if (!s.bodyHalf || !POS(s.bodyHalf.length) || !POS(s.bodyHalf.width)) bad.push('"bodyHalf" is missing: half the body\'s length and width, what hits walls and trees');
  return bad;
}
export const specOf = (mod) => Object.values(mod).find((v) => v && typeof v === 'object' && v.gears);

// (the car that was picked last, if it may still be driven: one that is for sale now, or was only open for trying, gives way to one of your own; whoever is new here begins in the Khukuri, as the story does)
async function load(askCar = null, askSetup = null) {
  const id = askCar || ask('car', 'PLAY') || (CARS.find((c) => c.id === picked.car && shop.open(c.id)) || CARS.find((c) => c.id === (picked.car ? shop.own : null)) || (newHere && CARS.find((c) => c.id === FIRST_CAR)) || CARS[0]).id, entry = CARS.find((c) => c.id === id); if (!entry) throw new Error(`There is no car "${id}". There are: ${CARS.map((c) => c.id).join(', ')} (cars/index.js)`);
  const mod = await import(`./cars/${entry.file}`), spec = specOf(mod), bad = [...checkSpec(spec), ...checkLook(spec || {}, mod.LOOK)];
  if (bad.length) throw new Error(`The car "${id}" (cars/${entry.file}) can't be driven yet:\n  ${bad.join('\n  ')}`);
  const mine = picked.car === id && SETUPS.some((s) => s.car === id && s.id === picked.setup) ? picked.setup : null, want = askSetup || (askCar ? null : ask('setup', 'SETUP') || mine), tune = want && want !== 'stock' ? SETUPS.find((s) => s.car === id && s.id === want) : null;
  if (want && want !== 'stock' && !tune) throw new Error(`The car "${id}" has no setup "${want}". It has: ${['stock', ...SETUPS.filter((s) => s.car === id).map((s) => s.id)].join(', ')} (cars/index.js)`);
  const setup = tune ? (await import(`./cars/setups/${tune.file}`)).default : null;
  return Object.freeze({ id, title: entry.title, line: entry.line, look: mod.LOOK, damage: mod.DAMAGE || null, setupId: tune ? tune.id : 'stock', stock: spec, spec: applySetup(spec, setup) });
}
// The car can change while the game runs (main.js takeCar): CAR and SPEC are then the new one's everywhere, and what a file works out from them once
// it gives to onCar, which does it now and again with every new car
const again = [];
export let CAR = await load(), SPEC = CAR.spec;
export function onCar(f) { f(); again.push(f); }
export const fetchCar = load;
export function setCar(car) { CAR = car; SPEC = car.spec; for (const f of again) f(); }
