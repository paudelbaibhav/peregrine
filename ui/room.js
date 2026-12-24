// The garage's measures, its light and its shape, as plain numbers (test/controls.mjs asks them); ui/showroom.js draws it.
export const ROOM = {
  wall: -7.5, side: 12, front: 18, high: 8,      // m: where its walls stand
  ring: 2.95,                                    // m, the gold ring round the car
  pitch: [1.5, 26], dist: [5, 16],               // how far the camera may go: never over the lamps or through the floor
  sky: 0.12,                                     // the open sky's share on what takes its light from there (tyres, brake discs)
  sun: 0.3, sunLite: 0.75, skyLite: 0.25,        // the sun's share in here (Lite has no reflection of the room, so more), and there the sky's in the paint: with all of it black looked blue and red looked chalky
  steer: 0.3, head: 1,                           // the front wheels turned a little, the headlamps on
  // the light: [from, to, how wide, how strong]; all of it glows, lights the room and shows in the floor or the paint
  strips: [[[-11, 3.55, -7.28], [11, 3.55, -7.28], 0.07, 15], [[-11.8, 0.25, -7.2], [-11.8, 4.4, -7.2], 0.06, 10], [[10.2, 0.25, -7.25], [10.2, 4.4, -7.25], 0.06, 10]],
  // panels: [x from, to, y from, to, z from, to, strength]: two over the car, a big soft one behind the camera
  panels: [[-3.4, 3.4, 4.7, 4.7, -1.5, -0.9, 11], [-3.4, 3.4, 4.7, 4.7, 0.9, 1.5, 11], [-7, 7, 1.2, 6, 17.5, 17.5, 1.3]],
};
const KIND = { floor: 0, brick: 1, glow: 2 };

// how much light falls on a point p with the normal n, from every strip and panel (each cut in small pieces). Plain numbers, so a test can ask it
export function lightAt(p, n, R = ROOM) {
  let e = 0; const add = (q, dir, power) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], r2 = Math.max(0.02, d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), r = Math.sqrt(r2), c = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r; if (c <= 0) return; const own = dir ? Math.abs(d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / r : 1; e += power * c * own / r2; };
  for (const [a, b, w, s] of R.strips) { const N = 40, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (let k = 0; k < N; k++) { const t = (k + 0.5) / N; add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], null, s * w * len / N); } }
  for (const [x0, x1, y0, y1, z0, z1, s] of R.panels) { const lies = y0 === y1, U = 8, V = 3, area = (x1 - x0) * (lies ? z1 - z0 : y1 - y0) / (U * V); for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const u = x0 + (x1 - x0) * (i + 0.5) / U, v = (j + 0.5) / V; add([u, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v], lies ? [0, 1, 0] : [0, 0, 1], s * area); } }
  return e;
}

// the shape: floor, three walls, and what glows; light in every corner. About 5,000 corners
export function roomShape(R = ROOM) {
  const pos = [], lit = [], kind = [], idx = [];
  // a sheet from o along u and v, in nu x nv pieces; bend(t) puts the rows closer together where the light changes fast
  const sheet = (o, u, v, nu, nv, k, n, glow = 0, bend = (t) => t) => { const at = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, b = bend(j / nv), p = [0, 1, 2].map((c) => o[c] + u[c] * a + v[c] * b); pos.push(...p); lit.push(glow || lightAt(p, n, R)); kind.push(k); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at + j * (nu + 1) + i; idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } };
  const S = R.side, near = (y) => { const c = 3.55 / R.high; return y < 0.5 ? c * (1 - (1 - 2 * y) ** 1.7) : c + (1 - c) * (2 * y - 1) ** 1.7; };      // (rows crowd round the long strip)
  sheet([-S, 0, R.front], [2 * S, 0, 0], [0, 0, R.wall - R.front], 32, 40, KIND.floor, [0, 1, 0]);
  sheet([-S, 0, R.wall], [2 * S, 0, 0], [0, R.high, 0], 40, 44, KIND.brick, [0, 0, 1], 0, near);
  sheet([S, 0, R.wall], [0, 0, R.front - R.wall], [0, R.high, 0], 16, 12, KIND.brick, [-1, 0, 0]); sheet([-S, 0, R.front], [0, 0, R.wall - R.front], [0, R.high, 0], 16, 12, KIND.brick, [1, 0, 0]);
  for (const [a, b, w, s] of R.strips) { const up = a[0] === b[0]; sheet([a[0] - (up ? w / 2 : 0), a[1] - (up ? 0 : w / 2), a[2]], up ? [w, 0, 0] : [b[0] - a[0], 0, 0], [0, up ? b[1] - a[1] : w, 0], 1, 1, KIND.glow, null, s); }
  for (const [x0, x1, y0, y1, z0, z1, s] of R.panels) sheet([x0, y0, z0], [x1 - x0, 0, 0], [0, y1 - y0, z1 - z0], 1, 1, KIND.glow, null, s);
  return { pos, lit, kind, idx };
}
