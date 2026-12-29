// The light while the day goes on (Dec 29). The first worlds stand still at one hour, and everything the light needs is made once, in one go of tens of milliseconds. Here the sun moves,
// clouds draw over and fog lifts while one drives, so nothing may be made in one go. Two kinds of work:
//   in every frame    the numbers that cost nothing: where the sun stands, how strong it is, how far one sees, how far the eye has opened
//   in a round        the pictures: the sky's two tables, the light's cube, what the sun reaches on the ground, what the ground throws back. A round takes about thirty frames, a small
//                     helping in each, beside the pictures that are shown; then the next begins, but only when the light has moved on enough to be seen
import * as THREE from 'three';
import { sunDirection } from '../sun.js';
import { sunThrough, skyMore, domeMore } from '../sky.js';
import { CLEAR, moonAt } from './almanac.js';
import { airOf } from './air.js';

const RAD = Math.PI / 180, V = new THREE.Vector3();
export const FLOW = { cube: 64, turn: 0.09, again: 0.14 };      // the light's cube (points a side), degrees the sun goes before the shadows follow, and before a round is due

export function createFlow({ renderer, scene, air, pmrem, envScene, ground, LOOK, haze, place }) {
  let light = null, A = null, job = [], made = null, envRT = null; const st = { rounds: 0, frames: 0, busy: false }, flash = { k: 0, dir: new THREE.Vector3(0, 1, 0) };
  const cube = new THREE.WebGLCubeRenderTarget(FLOW.cube, { type: THREE.HalfFloatType, generateMipmaps: false }), cam = new THREE.CubeCamera(0.1, 2000, cube), dir = new THREE.Vector3(9, 9, 9);
  const f = { time: null, weather: { ...CLEAR }, world: null, st, cube: null,
    takes(l) { light = l; },
    get A() { return A; },
    // everything at once: at the start, and when another hour or another weather is picked
    setTime(t) { f.time = { ...t }; numbers(true); air.update(light.state.sunDir, LOOK.sunLux * A.boost, LOOK.sky.gain * A.thin, LOOK.sky.light * A.thin); for (let k = 0; k < 6; k++) side(k); soften(); air.paint(); made = mark(); job = []; if (light.onTime) light.onTime(); },
    // once a frame. t: the date and the hour, w: the weather
    step(t, w, dt = 0) { f.time = t; f.weather = w; const R = domeMore.skRough.value; R.x = (R.x + (6 + 2.2 * w.wind) * dt) % 21000 ; R.y = (R.y + (1.5 + 0.7 * w.wind) * dt) % 21000; numbers(false); st.busy = job.length > 0; if (!job.length && due()) round(); if (job.length) { job.shift()(); st.frames++; if (!job.length) st.rounds++; } },
    // lightning: k 0 to 1, from where
    flash(k, d) { flash.k = k; if (d) flash.dir.copy(d); domeMore.skFlash.value.set(flash.dir.x, flash.dir.y, flash.dir.z, k * 1.6); },
    look(at) { domeMore.skWx.value = at; },
    now() { f.setTime(f.time); }, airOf: () => A,
  };
  function numbers(all) {
    const s = sunDirection(place, f.time), moon = moonAt(place, f.time), w = f.weather, L = light.state; A = airOf(s, moon, w, { seen: LOOK.sky.gain, given: LOOK.sky.light * LOOK.skyLight, lux: LOOK.sunLux });
    L.time = f.time; L.sunDir = s; L.night = A.night; light.lux = A.light * 128000; light.dark = light.lux < 1800 || w.fog < 0.6 || w.rain > 0.35 ? 1 : 0; air.sunDir.value.set(...s);
    // the light that throws shadows. Its shadows are drawn anew when it has gone on by a twelfth of a degree: a hand's breadth at the top of a house
    V.set(...A.shine.dir).normalize(); if (all || V.angleTo(dir) > FLOW.turn * RAD) { dir.copy(V); light.sun.position.copy(V); light.sun.updateMatrixWorld(); L.dir = A.shine.dir; }
    const c = A.shine.color, peak = Math.max(c[0], c[1], c[2], 1e-6); light.sun.color.setRGB(c[0] / peak, c[1] / peak, c[2] / peak); light.sun.intensity = peak > 2e-6 ? peak : 0;
    light.glare = A.shine.moon ? 0.05 : A.veil * Math.min(1, peak / 12) ; { const k = A.E * LOOK.sunLux * 0.30 / Math.PI + 0.012 * A.night; light.skyRad = [k * 0.9, k, k * 1.12]; }
    haze.hazeSunDir.value.copy(A.shine.moon ? dir : V.set(...s)); haze.hazeSunColor.value.setRGB(...c).multiplyScalar(LOOK.haze.sunGlow); haze.hazeDust.value = A.dust; haze.hazeFog.value.set(A.mist[0], A.mist[1], 0, 0);
    const E = LOOK.sunLux * A.boost * (1 + 2.2 * flash.k * (0.25 + A.night)); air.power(E, LOOK.sky.gain * A.thin, LOOK.sky.light * A.thin); scene.environmentIntensity = LOOK.skyLight;
    if (all) tables(); domeMore.skVeil.value = A.veil; domeMore.skRough.value.z = 0.62 + 0.45 * w.dark; domeMore.skRough.value.w = 0.22 + 0.36 * w.dark; domeMore.skStar.value = A.star * 0.55; domeMore.skMoon.value.set(...moon.dir, 0.25 + 0.75 * moon.lit);
    // the sky's own axes: x to the point the stars are counted from, z to the pole
    const la = place.lat * RAD, a = moon.turn, ca = Math.cos(a), sa = Math.sin(a), east = [1, 0, 0], pole = [0, Math.sin(la), -Math.cos(la)], eq = [0, Math.cos(la), Math.sin(la)];      // (eq: where the equator crosses the south)
    const X = eq.map((v, k) => v * ca - east[k] * sa), Y = eq.map((v, k) => v * sa + east[k] * ca); domeMore.skTurn.value.set(X[0], X[1], X[2], Y[0], Y[1], Y[2], pole[0], pole[1], pole[2]);
    const g = LOOK.groundAlbedo * A.E * LOOK.sunLux / Math.PI / LOOK.skyLight; ground.material.color.setRGB(g, g * 0.97, g * 0.9);
  }
  // what the tables are painted from
  function tables() { skyMore.skDust.value = A.dust; skyMore.skDeck.value.set(...A.deck); skyMore.skFog.value.set(...A.fog); skyMore.skGlow.value.set(...A.glow); skyMore.skNight.value.set(...A.nightSky); skyMore.skTown.value.set(...A.town); skyMore.skTint.value.set(...A.tint); }
  const mark = () => ({ sun: air.sunDir.value.clone(), shine: dir.clone(), A, dust: A.dust, w: { ...f.weather } }), off = (a, b) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9);
  function due() {
    if (!made) return true; const B = made.A; if (made.sun.angleTo(air.sunDir.value) > FLOW.again * RAD * (A.night > 0.99 ? 6 : 1)) return true;
    return Math.abs(A.deck[3] - B.deck[3]) > 0.012 || Math.abs(A.fog[3] - B.fog[3]) > 0.012 + 0.03 * B.fog[3] || off(A.dust, B.dust) > 0.02 || off(A.deck[1], B.deck[1]) > 0.03 && A.deck[3] > 0.05 || off(A.boost, B.boost) > 0.05 || off(light.sun.intensity, made.power || light.sun.intensity) > 0.04;
  }
  const side = (k) => { const prev = renderer.getRenderTarget(), tm = renderer.toneMapping, sh = renderer.shadowMap.autoUpdate; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); } cam.updateMatrixWorld(true); renderer.setRenderTarget(cube, k); renderer.clear(); renderer.render(envScene, cam.children[k]); renderer.setRenderTarget(prev); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = sh; };
  const soften = () => { envRT = pmrem.fromCubemap(cube.texture, envRT); scene.environment = envRT.texture; };
  function round() {
    const airToo = !made || off(A.dust, made.dust) > 0.004 || A.deck[3] !== made.A.deck[3] || A.fog[3] !== made.A.fog[3], next = mark(); next.power = light.sun.intensity; job = [];
    if (!made || off(A.dust, made.dust) > 0.004) job.push(() => air.slow.air(0), () => air.slow.air(1));
    job.push(() => { tables(); air.slow.begin(); air.slow.strip(0, 0, 6); }); for (let k = 1; k < 6; k++) job.push(() => air.slow.strip(0, k, 6)); if (airToo) for (let k = 0; k < 3; k++) job.push(() => air.slow.strip(1, k, 3)); job.push(() => air.slow.done(airToo));
    for (let k = 0; k < 6; k += 2) job.push(() => { side(k); side(k + 1); }); job.push(soften);
    const W = f.world; if (W) { const moved = made && made.shine.angleTo(dir) > 0.03 * RAD; if (moved || !made) { const n = W.parts; job.push(() => W.aim()); for (let k = 0; k < n; k++) job.push(() => W.sun(k, n)); job.push(() => W.turn()); } for (let k = 0; k < 3; k++) job.push(() => W.ground(k, 3)); }
    if (f.relight) job.push(f.relight); made = next;
  }
  return f;
}
