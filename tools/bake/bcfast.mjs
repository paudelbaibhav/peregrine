// Builds bcfast.js from bcpack.c. Only needed after a change to bcpack.c (or to the sums in bcpack.js, which must be the same: test/bcpack.mjs).
//   node tools/bake/bcfast.mjs        (needs clang and wasm-ld; the game itself needs neither, bcfast.js is kept in the repo)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), out = join(mkdtempSync(join(tmpdir(), 'bc-')), 'bc.wasm');
execFileSync('clang', ['--target=wasm32', '-O3', '-msimd128', '-ffp-contract=off', '-nostdlib', '-Wl,--no-entry', '-Wl,--strip-all', '-o', out, join(here, 'bcpack.c')], { stdio: 'inherit' });
const b = readFileSync(out);
writeFileSync(join(here, '../../bcfast.js'), `// Made by tools/bake/bcfast.mjs from tools/bake/bcpack.c: do not edit by hand.
// The squeezing of bcpack.js as machine code (WebAssembly): the same bytes come out, in about a third of the time.
//   fast(): { encode(rgba, w, h, kind 1 | 3 | 5, a, b) -> bytes, halve(rgba, w, h) -> bytes } or null where the browser can't run it (then bcpack.js does the work)
const CODE = '${b.toString('base64')}';
let it;
export function fast() {
  if (it !== undefined) return it;
  try {
    const raw = atob(CODE), code = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) code[i] = raw.charCodeAt(i);
    const X = new WebAssembly.Instance(new WebAssembly.Module(code)).exports, at = X.base();
    const room = (n) => { const more = Math.ceil((at + n - X.memory.buffer.byteLength) / 65536); if (more > 0) X.memory.grow(more); return new Uint8Array(X.memory.buffer); };
    const run = (rgba, size, call) => { const o = (at + rgba.length + 63) & ~63, m = room(o - at + size); m.set(rgba, at); call(o); return m.slice(o, o + size); };
    it = {
      encode: (rgba, w, h, kind, a = 0, b = 1) => run(rgba, Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * (kind === 1 ? 8 : 16), (o) => X.encode(at, w, h, o, kind, a, b)),
      halve: (rgba, w, h) => run(rgba, Math.max(1, w >> 1) * Math.max(1, h >> 1) * 4, (o) => X.halve(at, w, h, o)),
    };
  } catch { it = null; }
  return it;
}
`);
console.log(`bcfast.js: ${b.length} bytes of machine code`);
