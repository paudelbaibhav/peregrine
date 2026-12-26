// What is worked out ahead of time, once, instead of at every start on every computer (tools/bake/bake.mjs writes it, baked/<world>/ holds it).
//   made(name, make)   the answer from the file, or, without one, make() as ever. The bake tool runs the game itself and keeps every answer that comes by
// The page never needs the files: ?baked=off, a world without them, or an address option that changes the world, and all is worked out here, slower.
import { openFile } from './files.js';
import { readKnown } from './known.js';
import { fold, unfold } from './graph.js';

const REC = globalThis.PEREGRINE_BAKE || null; let core = null;
// the biggest answers lie in files of their own, so that the first ones, which the page waits for, are there at once. Whoever asks for one of these waits for it: await need(name)
export const APART = { 'naya.shapes': 'city.bin', 'light.map': 'light.bin' }; const later = new Map();
export async function need(name) {
  if (!core || !later.has(name)) return; try { core[name] = (await later.get(name)).value; } catch (e) { console.warn(`engine: ${name} is not there, it is worked out now`, e); } later.delete(name);
}
export const recording = !!REC;
export function made(name, make) {
  if (core && Object.hasOwn(core, name)) return core[name];
  const v = make(); if (REC) { if (v && typeof v.then === 'function') throw new Error(`${name}: made() is for answers that are there at once`); REC.core[name] = v; } return v;
}
// the same for a plan whose things point at each other, or at the roads and the points of the lap, which are made anew at every start (graph.js)
export function madePlan(name, track, make) {
  const roads = track.net ? track.net.roads : []; if (core && Object.hasOwn(core, name)) return unfold(core[name], (w) => { const [r, i] = w; const R = r < 0 ? track : roads[r]; return i < 0 ? R : R.points[i]; });
  const v = make(); if (REC) { const known = new Map(); [track, ...roads].forEach((R, r) => { known.set(R, [r - 1, -1]); R.points.forEach((p, i) => known.set(p, [r - 1, i])); }); REC.core[name] = fold(v, known); } return v;
}
// which places hold a tree, a stone, a pebble (known.js)
export const knownPlaces = () => (REC ? REC.known : core && core.known ? readKnown(core.known) : null);
// address options after which the world is not the one in the files
const OTHER = { terrain: 'grey', far: 'old', fill: 'off', houses: 'off', trees: 'off', road: 'grey', kit: 'off', water: 'grey', bridge: 'on', signs: 'off', props: 'off', cull: 'off', grass: 'off', rocks: 'off', light: 'base', baked: 'off' };
export const changed = (params) => Object.entries(OTHER).some(([k, v]) => params.get(k) === v);
export const setOf = (level) => (level === 'lite' || level === 'low' ? level : 'full');
export const folder = (world) => `./baked/${world}/`;
// -> the list of the world's squares for this quality level, with what the whole world needs already open; null: nothing made ahead
export async function openMade({ world, level, params }) {
  if (REC || changed(params)) return null; const dir = folder(world);
  try {
    const first = openFile(dir + 'core.bin'); for (const k in APART) { const p = openFile(dir + APART[k]); p.catch(() => {}); later.set(k, p); }
    const [c, index] = await Promise.all([first, fetch(`${dir}${setOf(level)}/index.json`).then((r) => (r.ok ? r.json() : null))]);
    if (!index) return null; core = c.value; return { ...index, dir: `${dir}${setOf(level)}/` };
  } catch (e) { console.warn('engine: nothing made ahead for this world, it is worked out now', e); core = null; return null; }
}
