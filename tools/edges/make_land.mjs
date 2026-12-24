// Everything that is done to the land after the Blender bake, in order, in one go (about 45 s). Safe to run again at any
// time: each step starts from the bake as it came (terrain/*_base.*), and a new bake is noticed by the first step.
//   node tools/edges/make_land.mjs
// If the land changed near the river, its current has to be baked again (test 370 tells):
//   node tools/water/river_grid.mjs /tmp/river && python3 tools/water/bake_river.py /tmp/river
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { WORLD } from '../../world.js';      // another world: WORLD=<name> node tools/edges/make_land.mjs
const here = new URL('../', import.meta.url).pathname;
// (after a new bake, or a change to the lap or the edges: `node tools/edges/make_land.mjs plan` works out first what stands at each edge)
const fresh = !JSON.parse(fs.readFileSync(here + '../' + WORLD.files.land + 'terrain.json')).near.base;
const plan = fresh ? ['edges/shape_land.mjs', 'edges/make_edge_plan.mjs'] : process.argv[2] === 'plan' ? ['edges/make_edge_plan.mjs'] : [];
for (const f of [...plan, 'edges/shape_land.mjs', 'water/paint_water_ground.mjs', 'fill/make_fields.mjs', 'edges/carve_hills.mjs', 'edges/shape_home.mjs']) {
  console.log(`-- ${f}`);
  const r = spawnSync(process.execPath, [here + f], { stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status || 1);
}
