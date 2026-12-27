// Somebody's own laps as Kirti's (Settings, Checks, Save my laps as Kirti's: the game gives a file, kirti-laps.json): puts each of them in the place of the stand-in in story/ghosts.
//   node tools/story/laps.mjs <kirti-laps.json>
import fs from 'node:fs'; import { unpackTape } from '../../ghost.js'; import { writeTimes } from './times.mjs';
const L = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); let n = 0;
for (const [id, text] of Object.entries(L.laps || {})) { const f = `story/ghosts/${id}.json`, g = /^[a-z]{1,16}$/.test(id) && fs.existsSync(f) ? unpackTape(text) : null; if (!g) { console.log(`${id}: left out, it is not one of his drives or not whole`); continue; } const was = unpackTape(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, text); n++; console.log(`${id}: ${g.time.toFixed(1)} s (was ${was.time.toFixed(1)} s)`); }
writeTimes(); console.log(`${n} of his drives are yours now`);
