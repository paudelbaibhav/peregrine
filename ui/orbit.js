// The camera that goes round the standing car: in the garage by itself, slowly, and in the photo stop as the player moves it. Plain maths in the
// physics' axes (x east, y north, z up, metres above the sea); clear(from, to) says how much of the way out is free (camera.js), so it never goes into a wall, a
// house or the ground. test/controls.mjs
export const ORBIT = { near: 2.6, far: 16, low: -4, high: 72, turn: 7, first: 38, drag: 0.28, key: 70, fov: [16, 75], up: 0.75 };
const D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// fit: { long, wide, share } keeps a car of that size (m) inside that share of the picture's width, whichever side it shows (the garage: the rest is the menu's);
//      turns: the car turns and the camera stands, so it keeps the distance that shows the whole side
// yaw: degrees round from straight ahead of the car (+ to its left); pitch: degrees up; aside: how far the car stands from the middle of the picture (share of its half width)
export const createOrbit = (o = {}) => ({ yaw: 38, pitch: 9, dist: 6.4, fov: 36, aside: 0, auto: 0, fit: null, share: 1, moved: true, ...o });
export function turnOrbit(o, { x = 0, y = 0, zoom = 0, lens = 0 }) {
  if (!x && !y && !zoom && !lens) return false; if (zoom || lens) o.fit = null; o.yaw = ((o.yaw - x) % 360 + 360) % 360; o.pitch = clamp(o.pitch + y, ORBIT.low, ORBIT.high); o.dist = clamp(o.dist * Math.exp(zoom), ORBIT.near, ORBIT.far); o.fov = clamp(o.fov * Math.exp(lens), ...ORBIT.fov); o.moved = true; return true;
}
// where the camera stands and looks for a car at { x, y, z, yaw }; aspect: the picture's
export function orbitView(o, car, dt, clear = () => 1, aspect = 1.8) {
  if (o.auto) { o.yaw = (o.yaw + o.auto * dt) % 360; o.moved = true; }
  if (o.fit) { const c = o.fit.turns ? 0 : Math.abs(Math.cos(o.yaw * D)), n = o.fit.turns ? 1 : Math.abs(Math.sin(o.yaw * D)); o.dist = clamp((o.fit.long * n + o.fit.wide * c) / (2 * Math.tan(o.fov * D / 2) * aspect * o.fit.share) + o.fit.wide / 2, 6.4, ORBIT.far); }
  const a = car.yaw + o.yaw * D, p = o.pitch * D, from = { x: car.x, y: car.y, z: car.z + ORBIT.up }, dir = [Math.cos(p) * Math.cos(a), Math.cos(p) * Math.sin(a), Math.sin(p)], to = { x: from.x + dir[0] * o.dist, y: from.y + dir[1] * o.dist, z: from.z + dir[2] * o.dist };
  const free = clear(from, to); o.share = free < o.share ? free : o.share + (free - o.share) * Math.min(1, dt * 2.5); const s = Math.max(o.share, Math.min(1, 1.6 / o.dist));
  const pos = { x: from.x + dir[0] * o.dist * s, y: from.y + dir[1] * o.dist * s, z: from.z + dir[2] * o.dist * s }, side = o.aside * Math.tan(o.fov * D / 2) * aspect * o.dist * s;     // (looking past the car puts it aside)
  return { pos, look: { x: from.x + Math.sin(a) * side, y: from.y - Math.cos(a) * side, z: from.z }, fov: o.fov };
}
