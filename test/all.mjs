// The physics bundle: runs every test against one car. Run from the game folder:
//   node test/all.mjs                 (the MX-5)
//   node test/all.mjs cars/other.js   (any other car file)
// Exit code 0 = every case passed. GitHub runs this on every push (.github/workflows/physics.yml).
import { spawnSync } from 'child_process';
const car = process.argv[2] || 'cars/mx5_nd2.js';
const files = ['test/check.mjs', 'test/cars.mjs', 'test/awd.mjs', 'test/edge.mjs', 'test/physics_edge.mjs', 'test/feel.mjs', 'test/lap.mjs', 'test/track.mjs', 'test/net.mjs', 'test/routes.mjs', 'test/naya.mjs', 'test/terrain.mjs', 'test/home.mjs', 'test/vegetation.mjs', 'test/vegstream.mjs', 'test/solids.mjs', 'test/road.mjs', 'test/ride.mjs', 'test/race.mjs', 'test/water.mjs', 'test/riverflow.mjs', 'test/hills.mjs', 'test/camera.mjs', 'test/cameras.mjs', 'test/carviews.mjs', 'test/carworld.mjs', 'test/minimap.mjs', 'test/houses.mjs', 'test/citywalls.mjs', 'test/windows.mjs', 'test/drawpose.mjs', 'test/camfeel.mjs', 'test/wheelblur.mjs', 'test/laps.mjs', 'test/runs.mjs', 'test/missions.mjs', 'test/story.mjs', 'test/passenger.mjs', 'test/presents.mjs', 'test/names.mjs', 'test/province.mjs', 'test/climate.mjs', 'test/flow.mjs', 'test/ways.mjs', 'test/traffic.mjs', 'test/skyhills.mjs', 'test/shop.mjs', 'test/vfx.mjs', 'test/envfx.mjs', 'test/cockpit.mjs', 'test/drops.mjs', 'test/crash.mjs', 'test/damage.mjs', 'test/bcpack.mjs', 'test/engine.mjs', 'test/shaderbook.mjs', 'test/props.mjs', 'test/edges.mjs', 'test/lowend.mjs', 'test/farworld.mjs', 'test/fill.mjs', 'test/bench.mjs', 'test/carjoin.mjs', 'test/carlive.mjs', 'test/driver.mjs', 'test/smoothing.mjs', 'test/loading.mjs', 'test/pack.mjs', 'test/controls.mjs', 'test/paint.mjs', 'test/template.mjs', 'test/bigmap.mjs', 'test/worldmap.mjs', 'test/sound.mjs', 'test/soundmix.mjs', 'test/codriver.mjs', 'test/replay.mjs', 'test/replayfilm.mjs', 'test/friends.mjs', 'test/friendsrace.mjs'];
let pass = 0, fail = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [f], { env: { ...process.env, CAR: car }, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  pass += (out.match(/^PASS/gm) || []).length;
  const failed = out.split('\n').filter((l) => /^FAIL/.test(l));
  fail += failed.length + (r.status !== 0 && failed.length === 0 ? 1 : 0);
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'}  ${f}`);
  for (const l of failed) console.log('      ' + l);
  if (r.status !== 0 && failed.length === 0) console.log(out.split('\n').slice(-15).join('\n'));
}
console.log(`\n${car}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
