// The times of the recordings in story/ghosts -> story/ghosts/times.js, which the book reads. Run by the two tools that write recordings; alone: node tools/story/times.mjs
import fs from 'node:fs'; import { unpackTape } from '../../ghost.js';
export function writeTimes(dir = 'story/ghosts') {
  const T = {}; for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) { const g = unpackTape(fs.readFileSync(`${dir}/${f}`, 'utf8')); if (!g) throw new Error(`${f} is not a recording`); T[f.slice(0, -5)] = +g.time.toFixed(2); }
  fs.writeFileSync(`${dir}/times.js`, `// How long Kirti's drives in story/ghosts took (s), for the book, which shows them before any of those files is fetched. Written by tools/story/times.mjs\nexport default ${JSON.stringify(T).replace(/,/g, ', ').replace(/:/g, ': ').replace('{', '{ ').replace('}', ' }')};\n`); return T;
}
if (process.argv[1] && process.argv[1].endsWith('times.mjs')) console.log(writeTimes());
