// What can be timed (Dec 23): the whole lap, and each part of it as a short run of its own, every one with its own best
// time, its own ghost and three medals. A run starts from standing at its first metre, like the lap. Plain logic (tested in Node).
// The parts come from the world's sections, the medal times from its `medals` (worlds/<name>/world.js): nothing about one place stands here.
import { makeRoute } from './routes.js';
export const MEDALS = ['bronze', 'silver', 'gold'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// -> [{ id, title, line, from (m round the lap), len (m), medals: [bronze, silver, gold] | null }], the whole lap first
// track: the lap with its net (net.js), for the tracks of the wide land (world.routes, routes.js): their `route` is set
export function makeRuns(world, L, track = null) {
  const M = world.medals || {}, km = (m) => `${(m / 1000).toFixed(1)} km`, runs = [{ id: 'lap', title: 'Whole lap', from: world.start, len: L }];
  if (world.sections.length > 1) for (const s of world.sections) { if (runs.some((r) => r.id === s.name)) continue; runs.push({ id: s.name, title: cap(s.name), from: s.from, len: (((s.to - s.from) % L) + L) % L }); }
  if (track && track.net) for (const d of world.routes || []) { const route = makeRoute(track, d); runs.push({ id: d.id, title: d.title, from: 0, len: route.len, route, about: d.about }); }
  if (track && track.province) { const R = world.province.runs, m = track.province.marks; runs[0].title = 'There and back'; runs.push({ id: 'north', title: R.north, from: world.start, len: m.ring - world.start }, { id: 'south', title: R.south, from: m.ringEnd + 20, len: L - 24 - (m.ringEnd + 20) }); }
  return runs.map((r) => ({ ...r, line: km(r.len), medals: M[r.id] || null }));
}
// the best medal a time earns: 0 bronze, 1 silver, 2 gold; -1: none
export function medalOf(run, time) { if (!run.medals || time == null) return -1; for (let k = 2; k >= 0; k--) if (time <= run.medals[k]) return k; return -1; }
// the next one to drive for: { k, name, time }; null when gold is won, or when this run has no medals
export function nextMedal(run, best) { const k = medalOf(run, best) + 1; return run.medals && k < 3 ? { k, name: MEDALS[k], time: run.medals[k] } : null; }
// a medal time in short: 3:12, 0:41.5
export const fmtTarget = (t) => { const m = Math.floor(t / 60), s = t - 60 * m, one = Math.abs(s - Math.round(s)) > 1e-6; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(one ? 1 : 0)}`; };
// where a run's best and its ghost are kept: the whole lap keeps the place it always had, so a best lap from before stays
export const placeOf = (key, run) => (run.id === 'lap' ? key : `${key}.run.${run.id}`);
