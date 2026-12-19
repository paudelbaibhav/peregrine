// Writes what the road and the river decide about the ground, on the terrain grids, for the Blender terrain
// add-on (blender/peregrine_terrain). Blender adds the land shape on top; the road itself never changes.
// Run: node tools/export_terrain_fields.mjs [outDir]   (default terrain/src)
import fs from 'node:fs';
import path from 'node:path';
import { makeTrack } from '../track.js';
import { makeTerrain, riverPath, BASE } from '../trackmesh.js';

const out = process.argv[2] || new URL('../terrain/src/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const track = makeTrack();
const T = makeTerrain(track);
const KEYS = ['C', 'A', 'F', 'E', 'road', 'wR', 'bed', 's', 'river', 'roadDist', 'riverDist', 'city', 'riverPart', 'mountain'];
function grid(name, b, step) {
  const nx = Math.ceil((b.maxX - b.minX) / step) + 1, ny = Math.ceil((b.maxY - b.minY) / step) + 1;
  const data = new Float32Array(nx * ny * KEYS.length);
  let k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const f = T.fieldsAt(b.minX + i * step, b.minY + j * step);
    for (const key of KEYS) data[k++] = f[key];
  }
  fs.writeFileSync(path.join(out, name + '.f32'), Buffer.from(data.buffer));
  return { file: name + '.f32', minX: b.minX, minY: b.minY, step, nx, ny };
}
const near = grid('fields_near', T.inner, T.spacing);
const far = grid('fields_far', T.bounds, T.farSpacing);
const P = track.points;
const road = P.filter((_, i) => i % 2 === 0).map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +(p.h - BASE).toFixed(3), +p.heading.toFixed(4),
  p.width, +p.wall.toFixed(2), p.section]);
const river = riverPath(track).pts.map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +(p.level - BASE).toFixed(3)]);
fs.writeFileSync(path.join(out, 'fields.json'), JSON.stringify({
  note: 'x = east, y = north (Blender axes), heights in metres above BASE. Grids row by row (j = north), each cell holds keys in order.',
  BASE, keys: KEYS, near, far, bounds: T.bounds, road, river }, null, 0));
console.log('wrote', out, near.nx + 'x' + near.ny, far.nx + 'x' + far.ny);
