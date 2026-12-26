// The shader book (engine/shaderbook.js) fits the game: a start on every kind of level finds each shader in it. An old book does no harm, the start only takes longer.
// If this fails after a change to a paint, a light or a material:  node tools/bake/shaders.mjs lite low full
import path from 'node:path'; import { spawn } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '..'), level = process.argv[2];
if (!level) {
  const codes = await Promise.all(['lite', 'low', 'medium'].map((q) => new Promise((yes) => spawn(process.execPath, [import.meta.filename, q], { stdio: 'inherit' }).on('close', yes)))); if (Math.max(...codes) > 0) process.exit(1); console.log('\nall passed'); process.exit(0);
}
process.env.GAME ??= ROOT; const { setup } = await import(ROOT + '/tools/measure/env.mjs'); setup({ query: `?adapt=off&fps=0&q=${level}`, w: 1366, h: 768 }); const log = console.log; console.log = () => {};
await import(ROOT + '/main.js'); const g = globalThis.__g, { BOOK } = await import(ROOT + '/engine/shaderbook.js'); let k = 0; for (let i = 0; i < 9000 && !g.ready; i++) { globalThis.__tick(1000 + 17 * k++); await new Promise((r) => setTimeout(r, 1)); }
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'}  ${level}: ${name}${more ? '  (' + more + ')' : ''}`); }, st = BOOK.st;
check('the game stands', g.ready); check('the book is there', st.book > 60, `${st.book + st.early} shaders`);
check('every shader the start asks for is in it', st.own === st.early, st.own === st.early ? '' : `${st.own - st.early} are not, among them ${st.others.join(', ')}`);
check('it holds next to nothing the start does not need', BOOK.unused().length <= 3, `${BOOK.unused().length}, for the other cars`);
process.exit(bad ? 1 : 0);
