import fs from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = process.env.GAME;
export async function resolve(s, c, n) {
  if (s === 'three') return { url: pathToFileURL(ROOT + '/vendor/three/three.module.js').href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: pathToFileURL(ROOT + '/vendor/three/addons/' + s.slice(13)).href, shortCircuit: true };
  return n(s, c);
}
export async function load(url, c, n) {
  if (process.env.WHY && url.endsWith('/three.module.js')) { let src = fs.readFileSync(fileURLToPath(url), 'utf8').split('\n'); src = src.map((l, i) => l.replace('needsProgramChange = true;', `needsProgramChange = true; (globalThis.__why ||= {})[${i + 1}] = (globalThis.__why[${i + 1}] || 0) + 1;`)); return { format: 'module', source: src.join('\n'), shortCircuit: true }; }
  if (url.startsWith('file:') && fileURLToPath(url) === ROOT + '/main.js') {
    let src = fs.readFileSync(ROOT + '/main.js', 'utf8');
    src += `\n;globalThis.__g = { get CAR() { return CAR; }, get SPEC() { return SPEC; }, get ready() { return typeof ready === 'undefined' ? null : ready; }, get takeCar() { return typeof takeCar === 'undefined' ? null : takeCar; }, get farShade() { return typeof farShade === 'undefined' ? null : farShade; }, get shell() { return typeof shell === 'undefined' ? null : shell; }, get shelf() { return typeof shelf === 'undefined' ? null : shelf; }, get near() { return typeof near === 'undefined' ? null : near; }, get squares() { return typeof squares === 'undefined' ? null : squares; }, get veg() { return typeof veg === 'undefined' ? null : veg; }, get bigMap() { return typeof bigMap === 'undefined' ? null : bigMap; }, get pacer() { return typeof pacer === 'undefined' ? null : pacer; }, get adapter() { return typeof adapter === 'undefined' ? null : adapter; }, get bench() { return typeof bench === 'undefined' ? null : bench; }, get run() { return typeof run === 'undefined' ? null : run; }, get book() { return typeof book === 'undefined' ? null : book; }, get ghostCar() { return typeof ghostCar === 'undefined' ? null : ghostCar; }, get finish() { return typeof finish === 'undefined' ? null : finish; }, THREE, scene, camera, renderer, light, clouds, post, veg, plants, edgeKit, houses, props, water, farWorld, track, heightAt, baked, VIEW, BASE, POST, LOOK, reflections, worldLight, ssao, makeViews, drawFrame, car, frame, placeOnGrid, capture, pose, poseA, poseB, START_FINISH_AT, trackState, held, camPos: { set() { cams.snap(car); } }, get cams() { return cams; }, trackStep, get model() { return model; }, get damage() { return typeof damage === 'undefined' ? null : damage; }, set camYaw(v) {}, get menu() { return menu; }, orbitYaw(v) { if (orbit) { orbit.yaw = v; orbit.auto = 0; } }, laps, crashWatch, get camMode() { return cams.id; }, get carView() { return carView; }, settings: typeof settings === 'undefined' ? null : settings, get details() { return details; } };`;
    return { format: 'module', source: src, shortCircuit: true };
  }
  return n(url, c);
}
