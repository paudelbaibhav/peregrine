// Works out the boundary plan (edges.js) from the baked land and saves it as edges/plan.js.
// Run from the game folder after any terrain bake or track change:   node tools/edges/make_edge_plan.mjs
import fs from 'node:fs';
import { WORLD } from '../../world.js';
import { makeTrack } from '../../track.js';
import { riverPath } from '../../trackmesh.js';
import { loadGroundNode } from '../../ground.js';
import { makeEdgePlan, packPlan, BOUNDARY_KINDS } from '../../edges.js';

const root = new URL('../../', import.meta.url).pathname;
const track = makeTrack({ noEdgePlan: true }), ground = await loadGroundNode(root + WORLD.files.land, { base: true });
if (!ground) { console.log('no baked terrain'); process.exit(1); }
const plan = makeEdgePlan(track, ground.height, riverPath(track).pts);
const n = track.points.length, pack = packPlan(plan, n);
fs.writeFileSync(root + WORLD.files.plan, '// Made by tools/edges/make_edge_plan.mjs from the baked land: do not edit by hand. See edges.js.\n' +
  `export const EDGE_PLAN = ${JSON.stringify({ n, ...pack })};\n`);
const len = {};
for (const side of [1, -1]) for (let i = 0; i < n; i++) { const k = plan[side][i].kind; len[k] = (len[k] || 0) + track.points[i].ds; }
console.log(Object.entries(len).map(([k, v]) => `${k} ${v.toFixed(0)} m`).join(', '));
console.log('runs:', pack.L.runs.length + pack.R.runs.length, ' bytes:', fs.statSync(root + WORLD.files.plan).size);
