// The copy that goes online (tools/host/pack.mjs): it holds what the game loads and nothing private, and every car in it has the same numbers as here.      node test/pack.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { isDeepStrictEqual } from 'node:util';
import { CARS, SETUPS } from '../cars/index.js';
const ROOT = new URL('..', import.meta.url).pathname, OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'peregrine-pack-')); let fails = 0, n = 0;
const check = (name, ok, more = '') => { n++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more ? ': ' + more : ''}`); };
const r = spawnSync(process.execPath, [ROOT + 'tools/host/pack.mjs', OUT], { encoding: 'utf8' }), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(OUT, path.join(d, e.name)).split(path.sep).join('/')]));
check('the game packs', r.status === 0, (r.stdout + r.stderr).trim()); const have = r.status === 0 ? walk(OUT) : [];
check('no notes, tests, tools or raw pictures', have.length > 1000 && !have.some((f) => /\.(md|zip|py|mjs|blend|tif)$|^(test|tools|docs|4k|mauntaains|kaggle|blender)\//.test(f)));
check('the page, the 404 page, the credits and the licences are there', ['index.html', '404.html', '_headers', 'CREDITS.txt', 'vendor/three/LICENSE', 'sound/files/crash/SOURCES.txt', 'sound/files/codriver/SOURCES.txt'].every((f) => have.includes(f)));
fs.writeFileSync(OUT + '/package.json', '{"type":"module"}'); const same = (a, b) => isDeepStrictEqual(plain(a), plain(b)), plain = (v) => (typeof v === 'function' ? v.toString().replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/\s+/g, ' ') : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' && !ArrayBuffer.isView(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v), wrong = []; let cars = 0;
const both = async (f) => { const [a, b] = await Promise.all([import(ROOT + f), import(OUT + '/' + f)]); if (!same({ ...a }, { ...b })) wrong.push(f); cars++; };
if (have.length) { await both('cars/index.js'); for (const c of CARS) if (!c.trial) await both('cars/' + c.file); for (const s of SETUPS) if (s.file) await both('cars/setups/' + s.file); for (const f of have.filter((q) => /^cars\/.*_damage\.js$/.test(q))) await both(f); }
check('every car, setup and damage list has the same numbers as here', cars > 40 && !wrong.length, wrong.join(', ') || `${cars} files compared`);
const names = /\b(mazda|subaru|wrx|toyota|supra|nissan|skyline|honda|ferrari|lamborghini|porsche|bmw|audi|mercedes|mclaren|bugatti|mustang|chevrolet|lexus|mitsubishi|peugeot)\b/i;
check('no real maker is named in the cars that go online', !have.filter((f) => /^cars\/.*\.js$/.test(f)).some((f) => names.test(fs.readFileSync(path.join(OUT, f), 'utf8'))));
fs.rmSync(OUT, { recursive: true }); console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
