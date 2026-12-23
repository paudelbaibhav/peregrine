// The template: a world, a car and a setup are files of their own (Dec 22, Susheel: "complete template of how to make more worlds tunes and
// cars"). Every world, car and setup in the lists is sound, a mistake in one is said in words, and no code names one place or one car.
//   node test/template.mjs
import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
import { WORLDS } from '../worlds/index.js'; import { CARS, SETUPS } from '../cars/index.js';
import { checkWorld, WORLD } from '../world.js'; import { checkSpec, checkLook, specOf } from '../car.js'; import { applySetup, checkSetup } from '../setup.js';
import { createCar, step, FLAT } from '../physics.js';
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const root = new URL('../', import.meta.url), load = async (p) => (await import(new URL(p, root)));

{ // 1. everything in the lists
  const bad = []; for (const w of WORLDS) for (const b of checkWorld((await load(`worlds/${w.id}/world.js`)).default)) bad.push(`${w.id}: ${b}`);
  check('every world in the list says all it must', !bad.length, bad.join('; ') || WORLDS.map((w) => w.id).join(', '));
  const cars = {}; bad.length = 0;
  for (const c of CARS) { const m = await load(`cars/${c.file}`); cars[c.id] = m; for (const b of [...checkSpec(specOf(m)), ...(c.numbersOnly && c.hidden ? [] : checkLook(specOf(m), m.LOOK))]) bad.push(`${c.id}: ${b}`); if (m.LOOK && !fs.existsSync(new URL(m.LOOK.model, root))) bad.push(`${c.id}: no model at ${m.LOOK.model}`); }
  check('every car in the list has its physics, its measures and its model', !bad.length, bad.join('; ') || CARS.map((c) => c.id).join(', '));
  bad.length = 0; const told = [];
  for (const s of SETUPS) {
    const spec = specOf(cars[s.car]), set = (await load(`cars/setups/${s.file}`)).default, before = JSON.stringify(spec), t = applySetup(spec, set);
    for (const b of [...checkSetup(set, spec), ...checkSpec(t)]) bad.push(`${s.id}: ${b}`); if (JSON.stringify(spec) !== before) bad.push(`${s.id}: it changed the car itself`);
    const run = (sp) => { const c = createCar(sp); let t100 = null; for (let k = 0; k < 240 * 60; k++) { step(c, { throttle: 1, brake: 0, steer: 0 }, 1 / 240, FLAT); if (t100 === null && c.vx > 27.78) t100 = k / 240; } return [t100, c.vx * 3.6]; };
    const a = run(spec), b = run(t); told.push(`${s.id}: 0 to 100 in ${b[0].toFixed(1)} s, ${b[1].toFixed(0)} km/h (stock ${a[0].toFixed(1)} s, ${a[1].toFixed(0)})`); if (!(b[0] < a[0] * 1.4 && b[1] > 0.75 * a[1])) bad.push(`${s.id}: it hardly drives`);
  }
  check('every setup is within its limits, drives, and leaves the car itself alone', !bad.length, bad.join('; ') || told.join('; '));
}
for (const w of WORLDS) { // every world, driven in a process of its own (one world at a time)
  const r = spawnSync(process.execPath, ['tools/worlds/check_world.mjs'], { cwd: root, env: { ...process.env, WORLD: w.id }, encoding: 'utf8' }), bad = (r.stdout + r.stderr).split('\n').filter((l) => l && !/^PASS/.test(l));
  check(`the world "${w.id}" is ready: lap, land, edges, what stands there, and a car gets round`, r.status === 0, bad.slice(0, 4).join(' | ') || (r.stdout.trim().split('\n').at(-1) || '').split(': ').at(-1));
}
{ // 2. mistakes are said in words
  const w = (await load('worlds/bhaktapur/world.js')).default, has = (x, re) => checkWorld({ ...w, ...x }).some((b) => re.test(b));
  check('a mistake in a world is said, with where it is', has({ layout: undefined }, /"layout" is missing/) && has({ hairpin: [] }, /typing mistake/) && has({ ford: 1 }, /ford is 1/) && has({ river: null }, /belong together/) && has({ hairpins: ['T99'] }, /T99/) && has({ sections: [{ name: 'desert', from: 0, to: 0 }] }, /desert/) && has({ heights: [[0, 1], [9, 2]] }, /ends at/), checkWorld({ ...w, ford: 1 })[0]);
  const s = specOf(await load(`cars/${CARS[0].file}`)), t = (x) => checkSetup({ title: 't', ...x }, s).join();
  const less = (k) => Object.fromEntries(Object.entries(s).filter(([n]) => n !== k));
  check('a mistake in a car or a setup is said too', /"mass" is missing/.test(checkSpec(less('mass')).join()) && /bodyHalf/.test(checkLook(less('bodyHalf'), {}).join())
    && /fwd/.test(checkSpec({ ...s, drive: 'fwd' }).join()) && /can't be tuned/.test(t({ times: { colour: 1 } })) && /can go from/.test(t({ times: { power: 3 } })) && /no gear 6/.test(checkSetup({ title: 't', times: { gear6: 1 } }, { ...s, gears: s.gears.slice(0, 5) }).join()), t({ times: { power: 3 } }));
  const five = createCar({ ...s, gears: s.gears.slice(0, 5) }); let top = 0; for (let k = 0; k < 240 * 60; k++) { step(five, { throttle: 1, brake: 0, steer: 0 }, 1 / 240, FLAT); top = Math.max(top, five.gear); }
  check('a car with five gears changes up to its fifth and stays there', top === 5 && Number.isFinite(five.vx), `gear ${top}, ${(five.vx * 3.6).toFixed(0)} km/h`);
  const wrong = spawnSync(process.execPath, ['-e', 'import("./world.js").catch((e) => { console.log(e.message); })'], { cwd: root, env: { ...process.env, WORLD: 'atlantis' }, encoding: 'utf8' }).stdout;
  check('a world that does not exist is said, with the ones that do', /no world "atlantis"/.test(wrong) && wrong.includes(WORLDS[0].id), wrong.trim());
}
{ // 3. the code names no place and no car: whatever does belongs in worlds/ and cars/
  const files = fs.readdirSync(root).filter((f) => /\.js$/.test(f)), bad = [];
  for (const f of files) { const src = fs.readFileSync(new URL(f, root), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const t of WORLD.layout.map((s) => s[4]).filter(Boolean)) if (src.includes(`'${t}'`)) bad.push(`${f}: the turn "${t}"`);
    if (/from '\.\/(cars|worlds)\/(?!index)/.test(src)) bad.push(`${f} loads one car or world by name`); }
  check('no code names a turn of one world or loads one car by name', !bad.length, bad.join('; ') || `${files.length} files`);
}
process.exit(fails ? 1 : 0);
