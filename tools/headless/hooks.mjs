import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = process.env.GAME || path.resolve(import.meta.dirname, '../..');
export async function resolve(s, c, n) {
  if (s === 'three') return { url: pathToFileURL(ROOT + '/vendor/three/three.module.js').href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: pathToFileURL(ROOT + '/vendor/three/addons/' + s.slice(13)).href, shortCircuit: true };
  return n(s, c);
}
export async function load(url, c, n) {
  if (url.startsWith('file:') && fileURLToPath(url) === ROOT + '/main.js') {
    let src = fs.readFileSync(ROOT + '/main.js', 'utf8');
    src += `\n;globalThis.__g = { THREE, scene, camera, renderer, light, clouds, post, veg, plants, edgeKit, houses, props, water, farWorld, track, heightAt, baked, VIEW, BASE, POST, LOOK, reflections, worldLight, ssao, makeViews, drawFrame, car, placeModel, get model() { return model; }, get damage() { return typeof damage === 'undefined' ? null : damage; }, frame, envfx, ambient, wind, parts, trackState, wlUniforms, TREE_WIND, placeOnGrid, capture, pose, START_FINISH_AT, carView, held, poseA, poseB, cams, get menu() { return menu; }, get orbit() { return orbit; }, get tale() { return typeof tale === 'undefined' ? null : tale; }, get missions() { return typeof missions === 'undefined' ? null : missions; }, standAt: (b) => freshCar((c) => standAt(track, c, b)) };`;
    // drive.mjs: the car put on the road at metre s, going v m/s (as the benchmark lap does), and frames that move the world without drawing it
    src += `\n;Object.assign(globalThis.__g, { setCam(v) { cams.set(v); }, rails: null, putCar(q, v) { Object.assign(trackState, placeOnGrid(track, car, START_FINISH_AT - q.i)); car.x = q.x; car.y = q.y; car.z += q.up; car.yaw = q.heading; car.vx = v; car.vy = 0; car.ax = car.ay = 0; car.steer = 0; capture(car, poseA); capture(car, poseB); },
      jump() { cams.snap(car); }, run: (code) => eval(code) });      // (run: tools/film reaches the rest of the game by it)
      if (bench) { const was = bench.drive; bench.drive = (dt) => (globalThis.__g.rails ? globalThis.__g.rails(dt) : was(dt)); }`;
    if (process.env.FILM) src = src.replace('moveCamera(dt); drawGhost(dt, !menu.driving);', 'if (globalThis.__film) globalThis.__film(dt); else moveCamera(dt); drawGhost(dt, true);').replace('missionBoxes.update(missions, pose, renderer.toneMappingExposure, quiet', 'missionBoxes.update(missions, pose, renderer.toneMappingExposure, true || quiet').replace('  drivePicture(dt, now, acc / PHYSICS_DT);\n', '  if (globalThis.__filmcar) { acc = 0; globalThis.__filmcar(dt); } drivePicture(dt, now, 1);\n').replace('while (acc >= PHYSICS_DT) {', 'while (!globalThis.__filmcar && acc >= PHYSICS_DT) {');
    src = src.replace('function drawFrame() {', 'function drawFrame() { if (globalThis.__noDraw) return;');
    return { format: 'module', source: src, shortCircuit: true };
  }
  return n(url, c);
}
