// The stand-in recordings of Kirti's drives: the test driver (test/waydriver.mjs) in the Khukuri, at the pace of a good old driver. They stand in until somebody drives them at the keys:
// Settings, Checks, Save my laps as Kirti's, then tools/story/laps.mjs puts that file in their place. Writes story/ghosts/<id>.json, about 10 to 60 KB each.
//   node tools/story/ghosts.mjs [id,id]
import fs from 'node:fs'; import { realTrack } from '../../test/beginner.mjs'; import { driveWay } from '../../test/waydriver.mjs'; import { raceSpec } from '../../race.js'; import { WORLD } from '../../world.js'; import { makeRuns } from '../../runs.js'; import { createWayfinder } from '../../wayfind.js';
import { START_FINISH_AT } from '../../track.js'; import { createTape, record, packTape, unpackTape } from '../../ghost.js'; import { layWay } from '../../routes.js'; import { makeMissions } from '../../missions.js'; import { DRIVES } from '../../story/drives.js';
const track = await realTrack(true), F = createWayfinder(track), L = track.length, runs = makeRuns(WORLD, L, track), only = process.argv[2] ? process.argv[2].split(',') : null, at = (s) => { let b = 0; track.points.forEach((p, i) => { if (Math.abs(p.s - s) < Math.abs(track.points[b].s - s)) b = i; }); return b; };
const spec = async (f) => raceSpec(Object.values(await import(`../../cars/${f}`)).find((v) => v && v.gears)), khukuri = await spec('khukuri_rally.js'); fs.mkdirSync('story/ghosts', { recursive: true });
const PACE = { vmax: 60, a: 7.6, slow: 6.5, gas: 1, brake: 0.9 }, jobs = [];
for (const r of runs) { const a = at(r.from), b = at((r.from + r.len) % L), n = track.points.length; jobs.push([r.id, r.route || layWay(track, { id: r.id, whole: r.len > L - 1 }, [{ R: track, a, b, d: ((b - a + n) % n) || n }]), r]); }
for (const m of makeMissions(DRIVES, track, F)) if (m.company) jobs.push([m.id, m.route, null]);
for (const [id, way, r] of jobs) { if (only && !only.includes(id)) continue;
  // a page: a little quicker than its silver medal, so that he can be beaten; a company goes at your pace anyway, so its recording is a quick one
  const go = (k) => { const T = createTape(); way.reset(); const q = driveWay(track, khukuri, way.points, { vmax: 60 * k ** 0.7, a: PACE.a * k * k, slow: PACE.slow * k, gas: Math.min(1, 0.55 + 0.45 * k), brake: PACE.brake, side: r && !r.route ? 0 : 0.4, start: way.start, each: (car) => { record(T, car); way.at(car.x, car.y, car.z); return way.u >= way.len - 0.5; } }); return { ...q, text: q.done ? packTape(T, q.t) : null }; };
  let q = go(1), text; if (r && r.medals && q.done) { const want = r.medals[1] * 0.985; let lo = 0.45, hi = 1; for (let i = 0; i < 6; i++) { const k = (lo + hi) / 2, z = go(k); if (!z.done || z.hits) { lo = Math.max(lo, k); continue; } q = z; if (Math.abs(z.t - want) < 0.6) break; if (z.t > want) lo = k; else hi = k; } } text = q.text;
  if (!q.done || !text) { console.log(`${id}: NOT DONE ${q.where}`); continue; } way.reset(); fs.writeFileSync(`story/ghosts/${id}.json`, text); const k = unpackTape(text);
  console.log(`${id}: ${q.t.toFixed(1)} s, ${(way.len / 1000).toFixed(1)} km, ${(text.length / 1024).toFixed(0)} KB${r && r.medals ? `, medals ${r.medals.join(' ')}` : ''}${q.hits ? `, ${q.where} (${q.hits})` : ''}, ${k.n} notes`); }
import { writeTimes } from './times.mjs'; writeTimes();
