// Writes the shader book (engine/shaderbook.js): starts the game without a graphics card on each kind of level, puts every car on the road once, and writes down every
// shader that was asked for, in that order.
//   node tools/bake/shaders.mjs [lite] [low] [full]      (none named: all three; about a minute)      after any change to a shader; test/shaderbook.mjs says when
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '../..'), LEVELS = { lite: 'lite', low: 'low', full: 'medium' }, ask = process.argv.slice(2).filter((a) => a !== '--one'), names = ask.length ? ask : Object.keys(LEVELS);
const name = names[0];
if (!process.argv.includes('--one')) {
  const codes = await Promise.all(names.map((n) => new Promise((yes) => spawn(process.execPath, [import.meta.filename, n, '--one'], { stdio: 'inherit' }).on('close', yes)))); process.exit(Math.max(...codes));
}
process.env.GAME ??= ROOT; const { setup } = await import('../measure/env.mjs'); setup({ query: `?adapt=off&fps=0&book=new&q=${LEVELS[name]}`, w: 1366, h: 768 });
globalThis.PEREGRINE_ASKED = true; const log = console.log; console.log = () => {}; await import(ROOT + '/main.js'); const g = globalThis.__g, { BOOK } = await import(ROOT + '/engine/shaderbook.js'), { CARS } = await import(ROOT + '/cars/index.js'); let k = 0;
const until = async (f) => { for (let i = 0; i < 6000 && !f(); i++) { globalThis.__tick(1000 + 17 * k++); await new Promise((r) => setTimeout(r, 1)); } if (!f()) throw new Error('it never came to stand'); };
await until(() => g.ready); const start = BOOK.all.length;
// the engine's files a start opened, but for the squares of the world and what belongs to one car (they depend on where and with which car it starts)
const seen = new Set(), files = (await import(ROOT + '/engine/files.js')).asked.map(([u, as]) => { const p = new URL(u).pathname; return [p.startsWith(ROOT + '/') ? p.slice(ROOT.length + 1) : p.slice(1), as]; }).filter(([u, as]) => !/^baked\/\w+\/\w+\/-?\d+_-?\d+\.bin$|^baked\/shapes\/(cars|driver)\//.test(u) && !u.includes(path.basename(g.CAR.look.model)) && !seen.has(u + as) && seen.add(u + as));
for (const c of CARS) if (!c.hidden && c.id !== g.CAR.id) { let bad = null; g.takeCar({ car: c.id, setup: 'stock', title: c.title }).catch((e) => { bad = e; }); await until(() => { if (bad) throw bad; return g.ready && g.CAR.id === c.id; }); }

// ---- the file. Most shaders share most of their text: it is cut wherever two of them part or meet, and each piece is kept once
const L = BOOK.all.map((e) => { if (e.first !== 'position') throw new Error('a shader whose first list is ' + e.first); return [e.v, e.f].map((s) => s.split('\n')); }), ids = new Map(), lines = [], id = (s) => { let n = ids.get(s); if (n === undefined) { ids.set(s, (n = lines.length)); lines.push(s); } return n; };
const seqs = L.flat().map((q) => q.map(id)), next = lines.map(() => new Set()), prev = lines.map(() => new Set()); for (const q of seqs) q.forEach((n, i) => { next[n].add(i + 1 < q.length ? q[i + 1] : -1); prev[n].add(i ? q[i - 1] : -1); });
const goesOn = (a, b) => next[a].size === 1 && prev[b].size === 1 && next[a].has(b), text = [], at = new Map();
const cut = (q) => { const out = []; for (let i = 0; i < q.length;) { let j = i + 1; while (j < q.length && goesOn(q[j - 1], q[j])) j++; const s = q.slice(i, j).map((n) => lines[n]).join('\n') + (j < q.length ? '\n' : ''); if (!at.has(s)) { at.set(s, text.length); text.push(s); } out.push(at.get(s)); i = j; } return out; };
const parts = seqs.map(cut), book = { files, text, list: L.map((_, i) => [parts[2 * i], parts[2 * i + 1]]) }, out = path.join(ROOT, 'shaders', name + '.json'); fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(book)); log(`shaders/${name}.json: ${start} at a start, ${L.length - start} more for the other cars; ${(fs.statSync(out).size / 1024).toFixed(0)} KB (${text.length} pieces); ${files.length} files to open early`); process.exit(0);
