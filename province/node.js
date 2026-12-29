// The province outside the browser, for the tests: opened from its files, with what stands along its streets
import fs from 'node:fs';
import { inflate, readLand, readHomes, readFar } from './data.js';
import { createLand } from './land.js';
import { createStreets } from './street.js';
import { createPlants } from './plants.js';
import { treeSolid } from '../solids.js';
export async function openProvinceNode(dir = new URL('../worlds/sudurpashchim/', import.meta.url)) { const read = async (f) => inflate(fs.readFileSync(new URL(f, dir))), P = readLand(await read('land.bin')), H = readHomes(await read('homes.bin')); P.far = readFar(await read('far.bin')); const L = createLand(P); return { land: P, L, homes: H, streets: createStreets(L, H), plants: createPlants(L, H) }; }
// what a car can hit along the streets: every square it comes near is worked out there and then. And the trees' stems
export function standThings(track, prov) { const done = new Set(), was = track.province.blocks.near; track.province.blocks.near = (x, y, r) => { for (let i = Math.floor((x - r) / 256); i <= Math.floor((x + r) / 256); i++) for (let j = Math.floor((y - r) / 256); j <= Math.floor((y + r) / 256); j++) { const k = i * 4096 + j; if (!done.has(k)) { done.add(k); track.province.standing(i, j, prov.streets.block(i, j, 0).hits); } } return was(x, y, r); };
  const V = Object.fromEntries(['broad', 'sal', 'bush', 'pine'].map((k) => [k, JSON.parse(fs.readFileSync(new URL('../vegetation/trees.json', import.meta.url))).variants.filter((v) => v.kind === k)])), cells = new Map(), cell = (i, j) => { const k = i * 4096 + j; if (!cells.has(k)) cells.set(k, prov.plants.cellTrees(i, j).map((t) => treeSolid(t, V[t.kind][t.v])).filter(Boolean)); return cells.get(k); }; track.solids = (x, y, reach = 4) => { const o = [], R = reach + 3; for (let i = Math.floor((x - R) / 48); i <= Math.floor((x + R) / 48); i++) for (let j = Math.floor((y - R) / 48); j <= Math.floor((y + R) / 48); j++) for (const t of cell(i, j)) if (Math.hypot(t.x - x, t.y - y) < reach + t.r) o.push(t); return o; }; }
