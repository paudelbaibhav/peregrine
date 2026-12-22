// The sky alone (sky.js, clouds.js) over a plain ground, quick to draw: for shaping clouds.
//   node --expose-gc tools/headless/cloud_view.mjs out-folder [seconds,seconds] [az:el:fov ...]      (SIZE=2048: the cloud map's width)
import { setup, ROOT, savePNG } from './env.mjs';
const [out = '/tmp/clouds', times = '100', ...views] = process.argv.slice(2);
setup({ w: +(process.env.W || 960), h: +(process.env.H || 540) });
const THREE = await import(ROOT + '/vendor/three/three.module.js');
const { createLight } = await import(ROOT + '/light.js'); const { createClouds, CLOUDS } = await import(ROOT + '/clouds.js'); const { createPost } = await import(ROOT + '/post.js');
const SZ = +(process.env.SIZE || 2048); CLOUDS.size = [SZ, SZ / 4];
const r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene(), light = createLight(r, scene), cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 80000);
const t0 = performance.now(), clouds = createClouds({ renderer: r, light, params: new URLSearchParams(process.env.Q || '') }); if (clouds) clouds.still(true); r.getContext().finish(); console.log('noises', ((performance.now() - t0) / 1000).toFixed(1), 's');
const g = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshStandardMaterial({ color: 0x6b6a45, roughness: 1 })); g.rotation.x = -Math.PI / 2; scene.add(g);
const post = createPost(r, { light });
for (const t of times.split(',').map(Number)) for (const v of views.length ? views : ['0:12:60', '90:20:60', '221:25:60', '300:12:60']) {
  const [az, el, fov = 60] = v.split(':').map(Number), a = az * Math.PI / 180, e = el * Math.PI / 180;
  cam.position.set(0, 120, 0); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(Math.sin(a) * Math.cos(e) * 100, 120 + Math.sin(e) * 100, -Math.cos(a) * Math.cos(e) * 100); cam.updateMatrixWorld();
  const s = performance.now(); light.update(cam); if (clouds && (!clouds.t || clouds.t !== t)) { clouds.all(cam.position, t); clouds.t = t; } if (clouds) clouds.update(cam, t);
  for (let k = 0; k < 2; k++) post.render(scene, cam, 1 / 60);
  savePNG(r.getContext(), `${out}/t${t}_az${az}_el${el}.png`); console.log(v, t, ((performance.now() - s) / 1000).toFixed(1), 's', r.getContext().getError());
}
process.exit(0);
