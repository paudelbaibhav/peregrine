// The gold boxes on the road (Dec 24, "we can do like boxes, and if the car goes on boxes"): where a mission starts, where the passenger gets out, where the car is parked. Light and nothing else,
// like the ghost and the finish, and drawn with their one shader (ghostcar.js), so they add none: a low curtain round the box that thins out upwards, and a bright line on the ground.
// No collisions, no shadow; the physics never reads them. Of the start boxes only those near you are drawn (two draws at most), and in a mission only the one where it ends.
import * as THREE from 'three';
import { locate, groundAt } from './track.js';
import { light, uniforms } from './ghostcar.js';
import { CLASSES, endOf, inClass, onMission } from './missions.js';

export const BOX = { high: 1.7, line: 0.3, lift: 0.05, step: 1, far: 420, fade: 120, clear: 9, least: 0.35, gold: [1.15, 0.42, 0.015], green: [0.16, 1.1, 0.35] };      // m; least: how much of it still shows while the car stands in it
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// b: { x, y, yaw, long, wide }; groundZ(x, y): m, in the scene
export function boxShape(b, groundZ, { high = BOX.high } = {}) {
  const P = [], V = [], I = [], c = Math.cos(b.yaw), s = Math.sin(b.yaw), at = (u, v) => [b.x + c * u - s * v, b.y + s * u + c * v], A = b.long / 2, B = b.wide / 2, put = (u, v, up, k) => { const [x, y] = at(u, v); P.push(x, groundZ(x, y) + BOX.lift + up, -y); V.push(k, 0); };
  for (const [u0, v0, u1, v1] of [[-A, -B, A, -B], [A, -B, A, B], [A, B, -A, B], [-A, B, -A, -B]]) {
    const far = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(far / BOX.step)), iu = -Math.sign(v1 - v0) * BOX.line, iv = Math.sign(u1 - u0) * BOX.line;      // (the line lies inside the box)
    for (let k = 0; k <= n; k++) { const t = k / n, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t, o = P.length / 3; put(u, v, 0, -1); put(u + iu, v + iv, 0, -1); put(u, v, 0, 0); put(u, v, high, 1); if (k) I.push(o - 4, o, o - 3, o, o + 1, o - 3, o - 2, o + 2, o - 1, o + 2, o + 3, o - 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('wheel', new THREE.BufferAttribute(new Uint8Array(P.length / 3).fill(9), 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(P.length).fill(1), 3)); g.setIndex([...I, ...I.slice().reverse()]);
  return g;
}
export function createMissionBoxes({ scene, track, base, list }) {
  const root = new THREE.Group(); root.name = 'fx-missions'; scene.add(root); const all = [];
  const make = (b) => {
    const i = b.hint ?? locate(track, b.x, b.y).i, U = uniforms(), m = new THREE.Mesh(boxShape(b, (x, y) => groundAt(track, locate(track, x, y, i)).height - base), light(U, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    U.tint.value.set(...BOX.gold, 1); m.visible = false; m.renderOrder = 958; m.updateMatrix(); m.matrixAutoUpdate = false; root.add(m); const e = { b, m, U }; all.push(e); return e;
  };
  const starts = list.map((q) => make(q.box)), ends = new Map(); for (const q of list) for (const b of q.stops || []) ends.set(b, make(b)); for (const q of list) if (q.to) for (const c of CLASSES) if (!ends.has(q.to[c])) ends.set(q.to[c], make(q.to[c]));
  function show(e, on, me, exposure, green, whole) {
    const d = Math.hypot(e.b.x - me.x, e.b.y - me.y), k = on ? (1 - smooth(BOX.far - BOX.fade, BOX.far, d)) * (whole ? 1 : BOX.least + (1 - BOX.least) * smooth(e.b.long / 2, BOX.clear + e.b.long / 2, d)) : 0; e.m.visible = k > 0.01; if (!e.m.visible) return;
    e.U.show.value = k; e.U.gain.value = 1 / exposure; const c = green ? BOX.green : BOX.gold; e.U.tint.value.set(c[0], c[1], c[2], 1);
  }
  // P: the missions (missions.js); me: your car as it is drawn; off: nothing of it shows (a time lap, the lap that measures the game, a replay)
  return { root, starts, ends, get drawn() { return all.filter((e) => e.m.visible).length; }, update(P, me, exposure, off) { const free = !off && !onMission(P), end = !off && onMission(P) ? endOf(P) : null; starts.forEach((e, i) => show(e, free && inClass(list[i], P.cls), me, exposure, false, false)); for (const [b, e] of ends) show(e, b === end, me, exposure, P.there, true); } };
}
