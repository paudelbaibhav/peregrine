// A simple robot driver laps track v1 using the real physics on the real ground (hills, banking, surfaces),
// to check it is drivable and to time a lap. Run from the game folder:  node test/lap.mjs
import { spec } from './spec.mjs';
import { makeTrack } from '../track.js';
import { robotLap, mmss } from './robot.mjs';

const track = makeTrack();
let minR = Infinity; for (const p of track.points) minR = Math.min(minR, p.radius);
console.log(`Track v1: ${(track.length / 1000).toFixed(2)} km loop, ${track.turns.length} turn markers, tightest bend ${minR.toFixed(0)} m radius`);
let fails = 0;
for (const [name, g, top] of [['Easy pace (0.5 g corners, up to 110 km/h)', 0.5, 110], ['Normal pace (0.7 g, up to 150 km/h)', 0.7, 150], ['Fast (0.85 g, flat out)', 0.85, 230]]) {
  const r = robotLap(track, spec, g, top);
  const flatOut = top > 200; // the robot itself isn't good at the limit; this one is for information
  const ok = r.done && (flatOut || (r.worstOff < 0 && r.wallHits === 0));
  if (!ok) fails++;
  console.log(`${flatOut ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${name}: lap ${mmss(r.t)}, top ${r.top.toFixed(0)} km/h, ` +
    `${r.worstOff < 0 ? `always on the road (closest ${(-r.worstOff).toFixed(1)} m from the edge)` : `went ${r.worstOff.toFixed(1)} m past the edge`}, wall hits ${r.wallHits}`);
}
process.exit(fails ? 1 : 0);
