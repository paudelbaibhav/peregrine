// The sun's position for Bhaktapur, checked against SunCalc (an independent, widely used solar library),
// values worked out once and written here so this test needs nothing installed. Tolerance 0.15 degrees.
//   node test/sun.mjs
import { sunPosition, sunDirection, PLACE } from '../sun.js';
const cases = [ // [month, day, Nepal clock hour, elevation, azimuth] in 2026
  [11, 20, 13, 39.61, 201.91], [11, 20, 15, 23.83, 229.63], [11, 20, 16, 13.05, 239.20],
  [6, 21, 12, 85.62, 164.59], [3, 1, 9, 31.05, 119.33],
];
let fail = 0;
for (const [month, day, hour, el, az] of cases) {
  const p = sunPosition(PLACE, { year: 2026, month, day, hour });
  const ok = Math.abs(p.elevation - el) < 0.15 && Math.abs(p.azimuth - az) < 0.15;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  sun ${month}/${day} ${hour}:00  elevation ${p.elevation.toFixed(2)} (want ${el}), azimuth ${p.azimuth.toFixed(2)} (want ${az})`);
}
// the direction vector points the same way: west-south-west and up in the afternoon
const d = sunDirection(PLACE, { year: 2026, month: 11, day: 20, hour: 15 });
const okDir = d[0] < 0 && d[1] > 0 && d[2] > 0 && Math.abs(Math.hypot(...d) - 1) < 1e-9;
if (!okDir) fail++;
console.log(`${okDir ? 'PASS' : 'FAIL'}  sun direction in the game world (x east, y up, z south): ${d.map((v) => v.toFixed(3)).join(', ')}`);
process.exit(fail ? 1 : 0);
