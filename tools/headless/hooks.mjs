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
    src += `\n;globalThis.__g = { THREE, scene, camera, renderer, light, clouds, post, veg, plants, edgeKit, houses, props, water, farWorld, track, heightAt, baked, VIEW, BASE, POST, LOOK, reflections, worldLight, ssao, makeViews, drawFrame, car, placeModel, get model() { return model; }, frame, wlUniforms, TREE_WIND, placeOnGrid, capture, pose, START_FINISH_AT, trackState, held, poseA, poseB, camPos, set camYaw(v) { camYaw = v; } };`;
    return { format: 'module', source: src, shortCircuit: true };
  }
  return n(url, c);
}
