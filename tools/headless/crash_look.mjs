// The car alone on a plain floor under a plain sky, hit as the game's physics would hit it, in seconds a picture: for shaping crash damage
// and for giving a new car its part list (DAMAGE_NOTES.md). The game's own damage code, paint and glass; not its world.
//   GLENV=<folder with gl> xvfb-run -a node --expose-gc tools/headless/crash_look.mjs shots.json out_folder
// shots.json: [{ name, hits: [{ n: [-1,0,0], v: 15, kind, at, r, low, high, slide, e }], cam: { pos, look, fov }, seconds, scrape }] in the car's frame
import { setup, ROOT, savePNG } from './env.mjs'; import fs from 'node:fs';
const W = +(process.env.W || 960), H = +(process.env.H || 540), [, , file, out] = process.argv; fs.mkdirSync(out, { recursive: true });
setup({ query: process.env.QUERY || '', w: W, h: H });
const THREE = await import(ROOT + '/vendor/three/three.module.js'), { GLTFLoader } = await import(ROOT + '/vendor/three/addons/loaders/GLTFLoader.js');
await import(ROOT + '/specaa.js'); const { CAR, SPEC } = await import(ROOT + '/car.js'), { joinCar } = await import(ROOT + '/carjoin.js'), { createDamageView } = await import(ROOT + '/damageview.js'), { createCarLook } = await import(ROOT + '/carlook.js');
const DAMAGE = CAR.damage || (await import(ROOT + '/cars/sabre_damage.js')).DAMAGE;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); renderer.setSize(W, H); document.body.appendChild(renderer.domElement); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, W / H, 0.05, 400);
// a sky with a bright band and a darker wall, so folds have something to reflect
const sky = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec3 v; void main(){ vec3 d = normalize( v ); float h = d.y; vec3 c = mix( vec3( 1.5, 1.55, 1.6 ), vec3( 0.45, 0.75, 1.5 ), smoothstep( 0.0, 0.7, h ) ); c = mix( c, vec3( 0.35, 0.33, 0.30 ), smoothstep( 0.03, - 0.02, h ) ); float b = step( 0.0, sin( atan( d.z, d.x ) * 9.0 ) ) * smoothstep( 0.24, 0.20, h ) * step( 0.0, h ); c = mix( c, vec3( 0.30, 0.26, 0.24 ), b * 0.85 ); gl_FragColor = vec4( c, 1.0 ); }' })); sky.add(dome);
const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(sky, 0, 0.1, 100).texture; scene.environment = env; scene.background = new THREE.Color(0.62, 0.66, 0.70);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.6); sun.position.set(5, 8, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 }); sun.shadow.bias = -0.0006; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const load = (f) => new Promise((ok, no) => new GLTFLoader().load(f, ok, undefined, no)), gltf = await load(CAR.look.model), model = gltf.scene; model.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (!o.material.transparent) o.material.blending = THREE.NoBlending; if (/Paint|BlackPlastic|GlossBlack|Body/.test(o.material.name)) o.material.shadowSide = THREE.DoubleSide; if (/DRL|Beam/.test(o.material.name)) o.material.emissiveIntensity = 0.6; } });
await joinCar(model); let inner = null; if (DAMAGE.inner && fs.existsSync(ROOT + '/' + DAMAGE.inner)) inner = (await load(DAMAGE.inner)).scene; scene.add(model);
const view = await createDamageView({ spec: SPEC, list: DAMAGE, model, scene, inner }), look = createCarLook(); look.attach(model); model.traverse((o) => { if (o.isMesh && o.material.envMapIntensity != null) o.material.envMapIntensity = 1; }); scene.updateMatrixWorld(true);
console.log('prepared in', view.readyIn.toFixed(0), 'ms', JSON.stringify(view.count), 'skin', view.D.skin.area.length, 'triangles whole', view.meshes.reduce((s, m) => s + m.coarse / 3, 0), 'bent', view.meshes.reduce((s, m) => s + m.count / 3, 0));
const body = { dirtLow: 0, dirtArch: 0, dirtRear: 0, wet: 0, dirtCol: [0.5, 0.45, 0.4] }, gl = renderer.getContext(), m = SPEC.mass;
for (const s of JSON.parse(fs.readFileSync(file, 'utf8'))) {
  view.repair(); let most = 0, hitMs = 0, frames = 0, deep = [];
  for (const q of s.hits || []) { const e = q.e ?? Math.max(0.12, 0.45 - 0.33 * (q.v - 5) / 13), k = q.v > 2.2 ? 1 - (2.2 / q.v) ** 2 : 0; const t9 = performance.now(), h = view.hit({ kind: 'wall', at: [2.2, 0.5, 0], vn: q.v, energy: q.energy ?? 0.5 * m * (q.share ?? 1) * q.v * q.v * (1 - e * e) * k, ...q }); deep.push(h ? +h.depth.toFixed(3) : 0); hitMs = Math.max(hitMs, performance.now() - t9); for (let i = 0; i < 400 && (view.busy() || i < 3); i++) { const t = performance.now(); view.update({ dt: 1 / 60, a: [0, 0, 0] }); most = Math.max(most, performance.now() - t); frames++; } }
  if (s.scrape) for (let i = 0; i < 30; i++) { view.scrape(s.scrape, 0.02); view.update({ dt: 0.12, a: [0, 0, 0] }); }
  for (let i = 0; i < (s.seconds || 0) * 60; i++) view.update({ dt: 1 / 60, a: s.a || [0, 0, 0], v: [0, 0, 0] });
  scene.updateMatrixWorld(true); look.update(model, body, [20, 20, 20, 20]);
  for (const [i, c] of [].concat(s.cam).entries()) { cam.position.set(...c.pos); cam.fov = c.fov || 35; cam.updateProjectionMatrix(); cam.lookAt(...c.look); renderer.render(scene, cam); gl.finish(); savePNG(gl, `${out}/${s.name}${i ? '_' + i : ''}.png`);
    for (const p of c.pick || []) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(p[0] * 2 - 1, 1 - p[1] * 2), cam); for (const o of r.intersectObjects(scene.children, true).slice(0, 3)) { const f = o.face, E = view.meshes.find((e) => e.mesh === o.object), k = view.chunks.find((q) => (E ? q.E === E : o.object.geometry.attributes.position === q.E.at.position) && f.a >= q.v0 && f.a < q.v0 + q.vn); console.log('  at', p.join(), o.object.name, k ? `${k.part} ${k.path} ${k.mat}` : '', 'd', o.distance.toFixed(2)); } } }
  console.log(s.name, 'depth', JSON.stringify(deep), 'frames', frames, 'longest', most.toFixed(1), 'ms, the hit itself', hitMs.toFixed(1), 'ms', Object.values(view.D.parts).filter((p) => p.state !== 'whole').map((p) => p.name + ':' + p.state).join(' '));
}
process.exit(0);
