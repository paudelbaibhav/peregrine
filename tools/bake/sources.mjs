// Which files the world is built from, as one short number: the squares carry it, and a test sees when they no longer fit (test/engine.mjs)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const CODE = ['track.js', 'net.js', 'drynorth.js', 'cliffs.js', 'netside.js', 'netmesh.js', 'naya.js', 'nayamesh.js', 'netsigns.js', 'rivers.js', 'landgrid.js', 'litepaint.js', 'homestead.js', 'homemesh.js', 'trackmesh.js', 'ground.js', 'hills.js', 'terrain.js', 'edges.js', 'road.js', 'roadmat.js', 'rockwall.js', 'edgekit.js', 'edgekitmat.js', 'plantkit.js', 'fill.js', 'fillmesh.js', 'villagewindows.js', 'houses.js', 'housemat.js', 'windows.js', 'citywalls.js', 'galli.js', 'housekit.js', 'props.js', 'vegplace.js',
  'water.js', 'waterway.js', 'riverflow.js', 'watermat.js', 'mountain.js', 'worldmap.js', 'grass.js', 'clouds.js', 'envfx_sim.js', 'particles.js', 'propsmat.js', 'cull.js', 'slim.js', 'scenery.js', 'draworder.js', 'engine/pack.js', 'engine/graph.js', 'engine/made.js', 'engine/known.js', 'engine/near.js', 'engine/spots.js', 'tools/bake/bake.mjs', 'tools/bake/near.mjs'];
const files = (dir, ok) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name), ok) : ok.test(e.name) ? [path.join(dir, e.name)] : [])) : []);
export function sources(root, world) {
  const data = ['terrain', 'houses', 'edges', 'vegetation', 'fill', 'water', 'far'].flatMap((d) => files(path.join(root, d), /\.(json|f32|bin|js|glb)$|^(hills|splat_[ab])\.png$/));
  return [...CODE.map((f) => path.join(root, f)), ...files(path.join(root, 'worlds', world), /\.js$/), ...data].sort();
}
export function fingerprint(root, world) { const h = crypto.createHash('md5'); for (const f of sources(root, world)) { h.update(path.relative(root, f)); h.update(fs.readFileSync(f)); } return h.digest('hex').slice(0, 16); }
