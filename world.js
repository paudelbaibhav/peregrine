// The world the game is in. Everything that belongs to one place stands in worlds/<name>/world.js; this file picks it, checks it, and
// fills in what a simpler world leaves out. Every other file reads WORLD, so a new world needs no change in any of them.
//   the page: ?world=<name>      tests and tools: WORLD=<name> node ...      neither: the first in worlds/index.js
// One world at a time: another one means loading the page again.
import { WORLDS } from './worlds/index.js';
import { picked } from './pick.js';

const NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node);
const asked = (typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search).get('world') : null) || (NODE ? process.env.WORLD : null);

// what a world must say, and what it may leave out (null: it has none)
const MUST = ['name', 'place', 'time', 'base', 'sections', 'layout', 'heights', 'files'];
const MAY = { adjust: null, ford: null, start: 150, plan: null, alley: null, square: [], noYards: [], hairpins: [], setpieces: [], stretches: {}, mountain: null, puddles: [], river: null, roadWater: null,
  medals: null, jungle: null, views: [], chautari: null, noFarms: [], spots: null, testLap: null, garage: null, names: [], home: null, roads: null, rivers: null, routes: [], wild: null, cliffs: [], falls: null, dry: null, called: {}, province: null, climate: null };
export const LANDS = ['city', 'river', 'mountain'];      // the kinds of land a part of the lap can be
const SURFACE = ['stone', 'asphalt', 'gravel'];

// what is wrong with a world's file, in words: an empty list when it is fine
export function checkWorld(w) {
  const bad = []; if (!w || typeof w !== 'object') return ['the file has no default export'];
  for (const k of MUST) if (w[k] == null) bad.push(`"${k}" is missing`);
  for (const k of Object.keys(w)) if (!MUST.includes(k) && !(k in MAY)) bad.push(`"${k}" is not something a world has (a typing mistake?)`);
  if (bad.length) return bad;
  if (w.province) { for (const k of ['land', 'homes']) if (!w.province[k]) bad.push(`province.${k} is missing: the file that tools/province writes`); return bad; }      // (a piece of the real country: it has no drawn lap)
  if (!w.files.land) bad.push('files.land is missing: the folder with the baked land');
  if (!Array.isArray(w.layout) || !w.layout.length) return [...bad, 'layout is empty'];
  w.layout.forEach((s, i) => { const n = `layout line ${i + 1}`, surf = s[0] === 'S' ? s[2] : s[3];
    if (s[0] !== 'S' && s[0] !== 'A') bad.push(`${n} starts with "${s[0]}": S is a straight, A an arc`); else if (!(s[1] > 0)) bad.push(`${n}: the ${s[0] === 'S' ? 'length' : 'radius'} is ${s[1]}`);
    if (!SURFACE.includes(surf)) bad.push(`${n}: the surface "${surf}" is none of ${SURFACE.join(', ')}`); });
  if (w.layout.filter((s) => s[2] === 'CLOSE').length !== 1) bad.push('one arc of the layout must have the angle \'CLOSE\': it is worked out so that the lap closes');
  if (!Array.isArray(w.adjust) || w.adjust.length !== 2 || w.adjust.some((i) => !w.layout[i] || w.layout[i][0] !== 'S')) bad.push('adjust must be the places of two straights in the layout, counted from 0, whose lengths close the lap');
  const turns = new Set(w.layout.map((s) => s[4]).filter(Boolean));
  for (const k of ['alley', 'square', 'noYards', 'hairpins']) for (const t of w[k] || []) if (!turns.has(t)) bad.push(`${k} names "${t}", which is no turn of the layout`);
  if (w.ford != null && (!w.layout[w.ford] || w.layout[w.ford][0] !== 'S')) bad.push(`ford is ${w.ford}: it must be the place of a straight in the layout, counted from 0`);
  if ((w.ford != null) !== !!w.river) bad.push('ford (where the river crosses) and river (its shape) belong together: give both or neither');
  w.sections.forEach((s, i) => { if (!LANDS.includes(s.name)) bad.push(`section ${i + 1} is "${s.name}": the kinds of land are ${LANDS.join(', ')}`); const q = w.sections[(i + 1) % w.sections.length]; if (w.sections.length > 1 && s.to !== q.from) bad.push(`section ${i + 1} ends at ${s.to} m and the next begins at ${q.from} m`); });
  for (const [k, m] of Object.entries(w.medals || {})) { if (k !== 'lap' && !w.sections.some((x) => x.name === k) && !(w.routes || []).some((r) => r.id === k)) bad.push(`medals: "${k}" is neither "lap" nor a section nor a track`); if (!Array.isArray(m) || m.length !== 3 || !(m[0] > m[1] && m[1] > m[2] && m[2] > 0)) bad.push(`medals.${k} must be three times in seconds, [bronze, silver, gold], each shorter than the one before`); }
  const named = new Set(['today', ...(w.roads || []).map((r) => r.name)]); for (const r of w.routes || []) { if (!/^[a-z]{1,16}$/.test(r.id || '')) bad.push(`routes: "${r.id}" must be a short word in small letters`); for (const n of [r.from && r.from[0], ...(r.via || []).map((v) => (Array.isArray(v) ? v[0] : v)), r.to && r.to[0]]) if (!named.has(n)) bad.push(`routes: ${r.id} runs over "${n}", which is no road of this world`); }
  const H = w.heights; if (H[0][0] !== 0) bad.push('heights must begin at 0 m'); H.forEach((h, i) => { if (i && h[0] <= H[i - 1][0]) bad.push(`heights: ${h[0]} m comes after ${H[i - 1][0]} m`); });
  if (H.length > 1 && H[0][1] !== H.at(-1)[1]) bad.push(`heights begin at ${H[0][1]} m and end at ${H.at(-1)[1]} m: a lap ends at the height it began`);
  if (w.home && !(w.home.at >= 0 && Math.abs(w.home.side) === 1)) bad.push('home must be { at: metres round the lap, side: 1 (left of the road) or -1 (right) }');
  return bad;
}
export function fullWorld(id, w) {
  const bad = checkWorld(w); if (bad.length) throw new Error(`The world "${id}" (worlds/${id}/world.js) can't be used yet:\n  ${bad.join('\n  ')}`);
  return Object.freeze({ id, ...MAY, ...w });
}
async function load() {
  const id = asked || (WORLDS.find((x) => x.id === picked.world) || WORLDS[0]).id; if (!WORLDS.some((x) => x.id === id)) throw new Error(`There is no world "${id}". There are: ${WORLDS.map((x) => x.id).join(', ')} (worlds/index.js)`);
  return fullWorld(id, (await import(`./worlds/${id}/world.js`)).default);
}
export const WORLD = await load();
// a stretch of the lap [from, to] in metres that a world without one never is on
export const NOWHERE = Object.freeze([1e9, 1e9]);
