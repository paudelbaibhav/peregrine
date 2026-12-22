// Light checks for the polish lighting (worldmap.js): the sky-light integral the shaders use, and the world height map.
//   node test/worldmap.mjs
import { sliceIntegral, buildWorldMap, shadeAt, MAP, ALBEDO } from '../worldmap.js';

let fail = 0;
const check = (ok, what) => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };
const H = Math.PI / 2, N = 720;
const ring = (a, b, nx, ny, nz) => {        // sum over the compass of one slice integral, like the shader's loop
  let s = 0;
  for (let i = 0; i < N; i++) {
    const ph = (i + 0.5) * 2 * Math.PI / N, dx = Math.cos(ph), dz = Math.sin(ph);
    s += sliceIntegral(typeof a === 'function' ? a(dx, dz) : a, b, nx * dx + nz * dz, ny) * 2 * Math.PI / N;
  }
  return s;
};
check(Math.abs(ring(0, H, 0, 1, 0) - Math.PI) < 1e-3, 'open sky over flat ground gives pi (cos-weighted hemisphere)');
check(Math.abs(ring(0, H, 1, 0, 0) - Math.PI / 2) < 1e-3, 'a wall sees half of that from the sky');
check(Math.abs(ring(-H, H, 1, 0, 0) - Math.PI) < 1e-3, 'a wall sees pi from sky and ground together');
check(Math.abs(ring(-H, 0, 0, 1, 0)) < 1e-9, 'flat ground sees nothing below the horizontal');
// a street 10 m wide between 9 m walls: from the middle of the road, the sky left is cos^2 of the horizon on each side
{
  const h = Math.atan(9 / 5);
  const v = ring((dx) => Math.atan(9 / Math.max(5 / Math.max(Math.abs(dx), 1e-6), 5)) * (Math.abs(dx) > 1e-6 ? 1 : 0), H, 0, 1, 0) / Math.PI;
  check(v < 0.7 && v > 0.3, `street canyon: about half the sky is left in the middle of the road (${v.toFixed(2)}; horizon ${(h * 180 / Math.PI).toFixed(0)} deg across)`);
}

// a small world: flat land, one house, one tree, a road
const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 60 };
const m = buildWorldMap({
  bounds, BASE: 1000, heightAt: () => 1005,
  blocks: [{ x: 40, y: 30.5, nx: 0, ny: 1, width: 8, depth: 6, pad: MAP.eaves, top: 14, albedo: ALBEDO.wall.plaster }],
  crowns: [{ x: 80, y: 30, r: 4, top: 10 }],
  road: [{ x: 20, y: 30, width: 8, heading: 0, surface: 'asphalt' }],
  ground: () => ({ grass: 1 }),
});
const at = (x, y) => m.height[Math.floor((y - m.minY) / m.step) * m.nx + Math.floor((x - m.minX) / m.step)];
const col = (x, y) => { const k = (Math.floor((y - m.minY) / m.coarse) * m.cnx + Math.floor((x - m.minX) / m.coarse)) * 4; return [...m.albedo.slice(k, k + 4)]; };
check(m.nx === m.cnx * MAP.coarse / MAP.step && m.ny === m.cny * MAP.coarse / MAP.step, 'height map and colour map cover the same ground');
check(Math.abs(at(10, 10) - 5) < 1e-6, 'land height is metres above BASE');
check(Math.abs(at(40, 33) - 14) < 1e-6 && Math.abs(at(40, 30.2) - 14) < 1e-6 && Math.abs(at(40, 28.2) - 5) < 1e-6, 'a house raises the map to its roof, eaves included');
check(Math.abs(at(40, 38) - 5) < 1e-6 && Math.abs(at(52, 33) - 5) < 1e-6, 'and nothing past its footprint');
check(m.crown[Math.floor(30 / 2) * m.nx + 40] > 30, 'a tree crown is in the crown map, over the land');
check(m.crown[Math.floor(30 / 2) * m.nx + 20] === 0, 'not inside a house');
check(col(40, 33)[3] === 255 && col(10, 10)[3] === 0, 'walls are marked in the colour map');
const sq = (c) => (c / 255) ** 2;
check(Math.abs(sq(col(20, 30)[0]) - ALBEDO.road.asphalt[0]) < 0.01, 'the road has its own colour (asphalt)');
check(Math.abs(sq(col(10, 50)[1]) - ALBEDO.grass[1]) < 0.01, 'land takes its ground colour (grass)');

{ // the sun's flare (ambient.js): stopped by a house, dimmed by a crown, free over them, under the crown and past the map
  const cx = m.crown.findIndex((c) => c > 20), x = m.minX + (cx % m.nx + 0.5) * m.step, y = m.minY + (Math.floor(cx / m.nx) + 0.5) * m.step, g = m.height[cx], t = m.crown[cx] / 4;
  const hx = m.height.indexOf(m.height.reduce((a, b) => Math.max(a, b))), ax = m.minX + (hx % m.nx + 0.5) * m.step, ay = m.minY + (Math.floor(hx / m.nx) + 0.5) * m.step;
  check(shadeAt(m, ax, ay, m.height[hx] - 1) === 1 && shadeAt(m, ax, ay, m.height[hx] + 1) === 0 && shadeAt(m, x, y, g + 0.8 * t) > 0 && shadeAt(m, x, y, g + 0.8 * t) < 1 && shadeAt(m, x, y, g + 0.1 * t) === 0 && shadeAt(m, 1e6, 0, 0) === 0, 'the sun\'s flare stops at a house and dims in a tree');
}
console.log(fail ? `${fail} failed` : 'all passed');
process.exit(fail ? 1 : 0);
