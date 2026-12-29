// Is this world ready? Its lap, its land, its edges and what stands on them, checked in Node in a few seconds.
//   WORLD=<name> node tools/worlds/check_world.mjs        (test/template.mjs runs it for every world in the list)
import fs from 'node:fs';
import { WORLD } from '../../world.js'; import { SPEC } from '../../car.js';
import { makeTrack } from '../../track.js'; import { loadGroundNode } from '../../ground.js'; import { makeFillPlan } from '../../fill.js'; import { riverPath, buildTrackMesh, BASE } from '../../trackmesh.js';
import { makeWaterway } from '../../waterway.js'; import { computeSigns } from '../../signs.js'; import { makePlaces } from '../../sound/signals.js'; import { makeViews } from '../../views.js'; import { robotLap } from '../../test/robot.mjs';
if (WORLD.province) { const { spawnSync } = await import('node:child_process'), r = spawnSync(process.execPath, ['test/province.mjs', 'quick'], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' }); process.stdout.write(r.stdout + r.stderr); process.exit(r.status); }      // (a piece of the real country has its own checks)
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${WORLD.name}: ${name}: ${detail}`); };
const root = new URL('../../', import.meta.url), track = makeTrack(), P = track.points, n = P.length;
let near = Infinity, where = ''; for (let i = 0; i < n; i += 4) for (let j = i + 60; j < n; j += 4) { if (n - j + i < 60) continue; const d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) - (P[i].width + P[j].width) / 2; if (d < near) { near = d; where = `${i} m and ${j} m`; } }
check('no two parts of the lap touch', near > 4, `nearest ${near.toFixed(0)} m apart, at ${where}`);
const steep = P.reduce((a, q) => (Math.abs(q.grade) > Math.abs(a.grade) ? q : a), P[0]); check('no slope is too steep for a road', Math.abs(steep.grade) < 0.18, `steepest ${(100 * steep.grade).toFixed(0)} % at ${steep.s.toFixed(0)} m`);
const missing = ['terrain.json', 'height_near.f32', 'splat_a.png', 'splat_b.png'].filter((f) => !fs.existsSync(new URL(WORLD.files.land + f, root)));
if (missing.length) { check('the land is there', false, `${missing.join(', ')} missing in ${WORLD.files.land}: node tools/worlds/first_land.mjs ${WORLD.id}, then WORLD=${WORLD.id} node tools/edges/make_land.mjs`); process.exit(1); }
check('the edges were worked out for this lap', track.edgePlan, track.edgePlan ? 'the plan fits' : `out of date: WORLD=${WORLD.id} node tools/edges/make_land.mjs plan`);
const G = await loadGroundNode(), meta = JSON.parse(fs.readFileSync(new URL(WORLD.files.land + 'terrain.json', root)));
check('the land has the world\'s own zero height', meta.BASE === BASE, `${meta.BASE} and ${BASE} m`);
let over = 0, at = 0, gap = 0; for (const q of P) { if (q.water > 0.001 || q.ford) continue; for (const d of [-0.45, 0, 0.45]) { const e = d * q.width, h = G.height(q.x - Math.sin(q.heading) * e, q.y + Math.cos(q.heading) * e) - (q.h - e * Math.tan(q.bank)); if (h > over) { over = h; at = q.s; } gap = Math.min(gap, h); } }
check('no land comes up through the road', over < 0.05, over > 0 ? `${over.toFixed(2)} m over it at ${at.toFixed(0)} m` : `always under it, at most ${(-gap).toFixed(1)} m`);
track.ground = G; const way = makeWaterway(track), plan = makeFillPlan(track, G.height, riverPath(track)), signs = computeSigns(track), parts = buildTrackMesh(track, { land: false }).parts, views = makeViews(track, G.height), places = makePlaces(track, way.dry ? null : way);
const sound = [...plan.map((p) => p.x + p.y), ...signs.map((s) => s.x + s.y), ...parts.flatMap((p) => p.pos.slice(0, 3000)), ...Object.values(views).flatMap((v) => v.cam.pos), ...places.trees, ...places.high].every(Number.isFinite);
check('farms, signs, views and the sounds\' places all work out', sound, `${plan.length} pieces, ${signs.length} signs, ${Object.keys(views).length} views`);
const r = robotLap(track, SPEC, 0.6, 120);
check('a careful driver gets round', r.done && !r.wallHits, `a lap of ${track.length.toFixed(0)} m in ${r.t.toFixed(1)} s, ${r.wallHits ? 'touching a wall' : 'no wall touched'}`);
process.exit(fails ? 1 : 0);
