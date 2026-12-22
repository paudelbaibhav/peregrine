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
    src += `\n;globalThis.__g = { THREE, scene, camera, renderer, light, clouds, post, veg, plants, edgeKit, houses, props, water, farWorld, track, heightAt, baked, VIEW, BASE, POST, LOOK, reflections, worldLight, ssao, makeViews, drawFrame, car, placeModel, get model() { return model; }, frame, envfx, ambient, wind, parts, trackState, wlUniforms, TREE_WIND, placeOnGrid, capture, pose, START_FINISH_AT, carView, held, poseA, poseB, camPos, set camYaw(v) { camYaw = v; }, get menu() { return menu; }, get orbit() { return orbit; } };`;
    // drive.mjs: the car put on the road at metre s, going v m/s (as the benchmark lap does), and frames that move the world without drawing it
    src += `\n;Object.assign(globalThis.__g, { setCam(v) { camMode = v; }, rails: null, putCar(q, v) { Object.assign(trackState, placeOnGrid(track, car, START_FINISH_AT - q.i)); car.x = q.x; car.y = q.y; car.z += q.up; car.yaw = q.heading; car.vx = v; car.vy = 0; car.ax = car.ay = 0; car.steer = 0; capture(car, poseA); capture(car, poseB); },
      jump() { camYaw = car.yaw; camPos.set(car.x - 5.4 * Math.cos(camYaw), car.z - BASE + 2.07, -car.y + 5.4 * Math.sin(camYaw)); post && post.cut(); } });
      if (bench) { const was = bench.drive; bench.drive = (dt) => (globalThis.__g.rails ? globalThis.__g.rails(dt) : was(dt)); }`;
    src = src.replace('function drawFrame() {', 'function drawFrame() { if (globalThis.__noDraw) return;');
    return { format: 'module', source: src, shortCircuit: true };
  }
  return n(url, c);
}
