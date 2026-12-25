// Every shader a quality level makes, put through the Khronos reference compiler (glslangValidator, package glslang-tools): the drawing-less graphics card of the other
// tools takes any text for a shader, and one that does not compile is a black car or an empty hill on a real one. Also lists the pictures each reads per pixel.
//   node tools/measure/shaders.mjs [quality]        (GAME=folder: another copy of the game)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { setup } from './env.mjs'; import { reads } from './reads.mjs';
const Q = process.argv[2] || 'lite', GAME = process.env.GAME || path.resolve(import.meta.dirname, '../..'); setup({ query: '?adapt=off&fps=0&q=' + Q + (process.env.EXTRA || ''), w: 1366, h: 768 });
process.on('unhandledRejection', (e) => { console.error('REJ', e); process.exit(1); }); const log = console.log; console.log = () => {}; await import(GAME + '/main.js'); const g = globalThis.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
for (let i = 0; i < 1500 && (i < 12 || g.ready === false); i++) { globalThis.__tick(1000 + 17 * i); await new Promise((r) => setTimeout(r, 10)); }      // (until everything stands)
const S = g.renderer.getContext().S, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaders-')); let bad = 0, most = [];
S.progs.forEach((p, i) => {
  const v = path.join(dir, i + '.vert'), f = path.join(dir, i + '.frag'); const src = (t) => p.sh.find((s) => s.t === t).src.trimStart().replace(/\baverage\b/g, 'average_');      // (three.js' own name for a sum; this compiler keeps it for itself)
   fs.writeFileSync(v, src(0x8B31)); fs.writeFileSync(f, src(0x8B30)); most.push([reads(p.frag), (/#define SHADER_NAME (.*)/.exec(p.frag) || [])[1] || i]);
  const r = spawnSync('glslangValidator', ['-l', v, f], { encoding: 'utf8' }); if (r.error) { log('glslangValidator is not installed (apt install glslang-tools)'); process.exit(2); }
  if (r.status) { bad++; log(`${i} ${most.at(-1)[1]}: ${r.stdout.split('\n').filter((l) => /ERROR/.test(l)).slice(0, 4).join('\n   ')}`); } else fs.rmSync(v), fs.rmSync(f);
});
log(`${Q}: ${S.progs.length} shaders, ${bad} that do not compile${bad ? ' (left in ' + dir + ')' : ''}; most readings a pixel: ${most.sort((a, b) => b[0] - a[0]).slice(0, 8).map((m) => m.join(' ')).join(', ')}`); if (!bad) fs.rmSync(dir, { recursive: true }); process.exit(bad ? 1 : 0);
