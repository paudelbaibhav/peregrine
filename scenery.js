// What a quality level leaves out of the world, in one place (Dec 23, for laptops without a graphics card of their own). Medium, High and Ultra show the
// whole world (FULL: the numbers of version 1, each explained where it is used). Low and Lite show less of what the car can't touch, and paint it
// with fewer pictures. Never touched here, at any level: the road, the walls, every trunk and stone the car can hit, the ground under the tyres, the water it drives
// through. Physics, solids.js and the placement (vegplace.js) don't read this file, so a lap is the same lap everywhere.
//   docs/LOW_END.md has the measured cost of each level, and the budget Lite was built to.
import { LEVEL } from './level.js';
import { QUALITY } from './quality.js';

export const FULL = {
  // --- pictures (texarray.js): a folder of ready made smaller ones, or none; how many processor threads may squeeze them, and how many are left to the computer
  pictures: { dir: null, size: 2048, workers: 8, spare: 1, sharp: 16, trees: null },
  // --- light on every surface (worldlight.js). kind 'full': soft shadows of 12 + 16 readings, light thrown back by the walls round it
  light: { kind: 'full', find: 12, taps: 16, range: 380, landShadow: true },
  paint: 'full',                         // how many pictures a surface is painted from (terrain.js, roadmat.js, edgekitmat.js, rockwall.js, housemat.js, fillmesh.js, watermat.js)
  // --- trees (vegstream.js, vegetation.js). levels: a tree nearer than `at` m shows that model, the last one's `at` is where the flat cards begin
  trees: { levels: [{ at: 32, hyst: 5 }, { at: 100, hyst: 10 }, { at: 150, hyst: 30 }], far: 880, fade: 60, shadow: 70, thinFrom: 1e9, thin: 1, room: { full: 2000, half: 6000, low: 9000, card: 9000, far: 24000 }, mirror: true, ms: 1.5 },
  stones: { near: 120, far: 400, pebbles: 60, room: [800, 2500, 4000] },
  grass: [{ n: 200, step: 0.32, boost: 1.0, from: 0, to: 30, blocks: 5 }, { n: 370, step: 0.75, boost: 1.35, from: 26, to: 140, blocks: 10 }],
  plants: { near: 70, far: 260 }, kit: { near: 120, far: 700 },
  tea: { near: 130, fine: 42, sprig: 34, cloth: 1 },          // the tea hedges (tea.js): real ones up to `near` m, the finer shape up to `fine`, leaf by leaf up to `sprig` (cloth: how many of the cloth's pieces go in one)
  // --- land: coarse: metres between the points of the carved hills at the least (0: as they were carved); far: every so many points of the ring of hills further off, and which Himalaya
  land: { coarse: 0, tile: 140, farTile: 600, roadTile: 150, rockwall: 1 }, far: { rim: 1, snow: 'far/hima.bin' },
  houses: { far: 170, block: 60, tile: 0, farms: 0, small: 900, posts: 1200 },         // (farms: m past which the farms and roadside houses are left out, 0: never; small: the same for rails, poles and stones, posts: for the lap's own: all of them smaller than a point of the screen there. tile: the farms' and set pieces' blocks cut smaller, m, so that a view skips more of them)
  props: { shadow: true, near: 1 }, clouds: { steps: 1, paint: 1 },
  car: { shadow: 'all', paint: 1 }, ambient: true,        // (paint: the car's reflection is painted anew every so many frames)
};
const over = (a, b) => { const r = { ...a }; for (const k in b) r[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? { ...a[k], ...b[k] } : b[k]; return r; };

// Low: a laptop chip of the last few years (Iris Xe, Radeon Vega 8, GeForce MX). The same places with the same light, a shorter reach and half the leaves
export const LOW = over(FULL, {
  pictures: { dir: 'small/1024/', size: 1024, workers: 3, spare: 2, sharp: 8, trees: { leaves: 1024, cards: 1024, bark: 512 } },
  light: { kind: 'mid', find: 5, taps: 8, range: 200 },
  trees: { levels: [{ at: 14, hyst: 3 }, { at: 45, hyst: 6 }, { at: 90, hyst: 15 }], far: 700, shadow: 45, thinFrom: 260, thin: 0.7, room: { full: 500, half: 2000, low: 4000, card: 4500, far: 14000 } },
  stones: { near: 60, far: 260, pebbles: 30, room: [400, 1500, 2000] },
  grass: [{ n: 144, step: 0.42, boost: 1.15, from: 0, to: 28, blocks: 4 }, { n: 180, step: 1.0, boost: 1.6, from: 24, to: 88, blocks: 6 }],
  plants: { near: 35, far: 160 }, kit: { near: 60, far: 450 }, tea: { near: 95, fine: 22, sprig: 24, cloth: 2 },
  car: { paint: 2 }, land: { coarse: 2 }, clouds: { paint: 3 }, far: { rim: 2, snow: 'small/far/hima.bin' }, houses: { far: 110, tile: 125, farms: 2000, posts: 900 },
});
// Lite: an older or cheap laptop: a chip in the processor that shares 4 or 8 GB of memory with Windows (HD, UHD). Everything beside the road that isn't solid is
// thin; the light is the same sun, sky and haze with a tenth of the readings
export const LITE = over(FULL, {
  pictures: { dir: 'small/512/', size: 512, workers: 2, spare: 2, sharp: 4, trees: { leaves: 512, cards: 1024, bark: 256 } },
  light: { kind: 'lite', find: 0, taps: 1, range: 75, landShadow: false },
  paint: 'lite',
  trees: { levels: [{ at: 0, hyst: 0 }, { at: 0, hyst: 0 }, { at: 48, hyst: 8 }], far: 460, fade: 80, shadow: 26, thinFrom: 130, thin: 0.55, room: { full: 1, half: 1, low: 1100, card: 2800, far: 7600 }, mirror: false, ms: 1 },
  stones: { near: 14, far: 150, pebbles: 0, room: [200, 1400, 1] },
  grass: [{ n: 104, step: 0.62, boost: 1.55, from: 0, to: 32, blocks: 4 }],
  plants: { near: 0, far: 60 }, kit: { near: 26, far: 260 }, tea: { near: 62, fine: 0, sprig: 15, cloth: 2 },
  land: { coarse: 4, tile: 256, farTile: 1200, roadTile: 420, rockwall: 2 }, far: { rim: 3, snow: 'small/far/hima.bin' }, houses: { far: 55, block: 120, tile: 70, farms: 1500, small: 600, posts: 700 },
  props: { shadow: false, near: 0.6 }, clouds: { steps: 0.5, paint: 12 }, car: { shadow: 'body' }, ambient: false,
});
const SETS = { lite: LITE, low: LOW };
export const S = SETS[LEVEL] || FULL, PAINT_LITE = S.paint === 'lite';
export const DIRECT = !!QUALITY[LEVEL].direct;      // drawn straight on the screen (direct.js)
