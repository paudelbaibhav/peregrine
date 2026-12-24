// How long each mission takes made-up beginners at the keys (test/beginner.mjs) in every car, with easy driving: what missions/<world>.js `times` are set by. The drive to the last box is theirs; stopping
// in it and parking are added as seconds a person needs (SET). Also: which of the three pays each of them gets, in each class.
//   node tools/missions/times.mjs [car,car]        one car takes about ten seconds; start several with a part of the cars each
import { CARS } from '../../cars/index.js'; import { raceSpec } from '../../race.js'; import { makeMissions, classOf, timesOf, CLASSES, placeOfTime } from '../../missions.js'; import { missionsOf } from '../../missions/index.js';
import { START_FINISH_AT } from '../../track.js'; import { WORLD } from '../../world.js'; import { beginnerLap, realTrack } from '../../test/beginner.mjs';
export const SET = { drop: { normal: 3, careful: 4 }, park: { normal: 12, careful: 18 }, lap: { normal: 0, careful: 0 } };
const track = await realTrack(), L = track.length, list = makeMissions(await missionsOf(WORLD.id), track), only = process.argv[2] ? process.argv[2].split(',') : null, words = ['best', 'middle', 'least'];
for (const c of CARS) {
  if (c.trial || (only && !only.includes(c.id))) continue; const spec = Object.values(await import(`../../cars/${c.file}`)).find((v) => v && v.gears), easy = raceSpec(spec), out = [];
  for (const m of list) { const a = (m.start || m.box).s, goal = m.to ? (((m.to.A.s - a) % L) + L) % L : L; for (const who of ['normal', 'careful']) { const t = [1, 2].map((sd) => beginnerLap(track, easy, who, { sd, from: a - START_FINISH_AT, goal }).t).reduce((x, y) => x + y) / 2 + SET[m.kind][who];
    out.push(`${m.id} ${who} ${t.toFixed(1)} s (${CLASSES.map((k) => `${k} ${words[placeOfTime(timesOf(m, k), t)] || 'too late'}`).join(', ')})`); } }
  console.log(`${c.title}, class ${classOf(spec)}\n  ${out.join('\n  ')}`);
}
