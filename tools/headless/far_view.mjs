// The far world alone (sky, clouds, the Himalaya, the hills) seen over a plain copy of the near land: a few seconds a picture.
//   node --expose-gc tools/headless/far_view.mjs out-folder [az:el:fov[:x:north:up] ...]     (W, H, CLOUDS=off, T=seconds, FRAMES=3, HILLS=off, JS=code to run first, to try numbers)
import { setup, ROOT, savePNG } from './env.mjs';
const [out = '/tmp/far', ...views] = process.argv.slice(2);
setup({ w: +(process.env.W || 1600), h: +(process.env.H || 700) });
const THREE = await import(ROOT + '/vendor/three/three.module.js'), fs = await import('node:fs');
const { createLight } = await import(ROOT + '/light.js'); await import(ROOT + '/worldlight.js');
const { createClouds, CLOUDS } = await import(ROOT + '/clouds.js'); const { createPost } = await import(ROOT + '/post.js');
const { buildFarWorld } = await import(ROOT + '/farworld.js'), { loadFarLand } = await import(ROOT + '/himalaya.js'), { loadGroundNode } = await import(ROOT + '/ground.js');
CLOUDS.size = [2048, 512];
const r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene(), light = createLight(r, scene), cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 80000);
const meta = JSON.parse(fs.readFileSync(ROOT + '/terrain/terrain.json')), ground = await loadGroundNode(), b = meta.bounds, B = meta.BASE;
let s = performance.now(); const lap = (n) => { console.log(n, ((performance.now() - s) / 1000).toFixed(1), 's'); s = performance.now(); };
const land = await loadFarLand(ROOT + '/far/', { renderer: r }); lap('far land loaded');
const far = buildFarWorld({ meta, heightAt: (x, y) => ground.height(x, y), BASE: B, ...land }); scene.add(far.group); lap('hills made');
if (process.env.HILLS === 'off') far.group.children.forEach((o) => (o.visible = o === land.himalaya));
{ const n = 220, g = new THREE.PlaneGeometry(b.maxX - b.minX, b.maxY - b.minY, n, n), p = g.attributes.position, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, y = p.getY(i) + cy; p.setXYZ(i, x, ground.height(x, y) - B, -y); } g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5d6038, roughness: 1 }))); }
const clouds = createClouds({ renderer: r, light, params: new URLSearchParams('clouds=' + (process.env.CLOUDS || '')) }); if (clouds) clouds.still(true); lap('clouds ready');
if (process.env.JS) await (new (Object.getPrototypeOf(async () => {}).constructor)('THREE', 'light', 'clouds', 'land', 'ROOT', process.env.JS))(THREE, light, clouds, land, ROOT);
const post = createPost(r, { light }), t = +(process.env.T || 100);
for (const v of views.length ? views : ['8:4:60', '8:4:30', '50:4:30', '-35:4:30']) {
  const [az, el, fov = 60, x = 0, n = 0, up = 0] = v.split(':').map(Number), a = az * Math.PI / 180, e = el * Math.PI / 180, y = up || ground.height(x, n) - B + 2;
  cam.position.set(x, y, -n); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(x + Math.sin(a) * Math.cos(e) * 100, y + Math.sin(e) * 100, -n - Math.cos(a) * Math.cos(e) * 100); cam.updateMatrixWorld();
  light.update(cam); if (clouds) clouds.update(cam, t);
  for (let k = 0; k < +(process.env.FRAMES || 3); k++) post.render(scene, cam, 1 / 60);
  savePNG(r.getContext(), `${out}/${v.replace(/:/g, '_')}.png`); lap(v);
}
process.exit(0);
