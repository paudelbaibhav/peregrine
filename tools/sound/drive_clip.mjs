// A drive at the game's own mix, nothing turned up or down: city, jungle, the fast mountain road, a stop to listen, then crashes.
//   node tools/sound/drive_clip.mjs out.wav [seat]
import fs from 'node:fs';
import { realWorld } from './world.mjs';
import { record, replay, LAYERS } from './layers.mjs';
import { crashInto } from './crash.mjs';
import { wav, peak } from './measure.mjs';
const SR = 48000, W = await realWorld(), L = [], R = [], inside = process.argv[3] === 'seat' ? 1 : 0; let n = 0, seed = 5;
const add = (P, name, lead = 0.6) => { const x = replay(P, LAYERS.all, inside, seed++), a = Math.round(lead * SR), f0 = SR * 0.25; console.log(`${(n / SR).toFixed(1)} s ${name}`); for (let i = a; i < x.L.length; i++) { const e = Math.min(1, (i - a) / f0, (x.L.length - i) / f0); L.push(x.L[i] * e * 0.81); R.push(x.R[i] * e * 0.81); } n = L.length; };      // (0.81: the volume the game starts at)
// on the gas up to a speed, then off it until the car has slowed a little
const gas = (top) => { let on = true; return (t, x) => { const v = x.car.vx * 3.6; if (v > top) on = false; else if (v < top * 0.86) on = true; return { throttle: on ? 1 : 0, brake: !on && v > top * 0.92 ? 0.25 : 0 }; }; };
add(record(W, { s0: 160, kmh: 20, seconds: 15, throttle: gas(105) }), 'city, 20 to 105 km/h'); add(record(W, { s0: 805, kmh: 55, seconds: 11, throttle: gas(85) }), 'jungle, up to 85 km/h'); add(record(W, { s0: 2410, kmh: 80, seconds: 13, throttle: gas(140) }), 'fast mountain road, up to 140 km/h');
add(record(W, { s0: 950, kmh: 0, seconds: 14 }), 'standing still in the jungle');
for (const [k, v] of [['house wall, at an angle', 30], ['rail', 60], ['trunk', 60], ['house wall, square', 100]]) { const c = crashInto(W, k, v, 3.2); add(c.P.filter((p) => p.t > c.at - 0.9 && p.t < c.at + 2), `${k}, ${v} km/h`, 0.25); }
fs.writeFileSync(process.argv[2] || 'drive.wav', wav(Float32Array.from(L), Float32Array.from(R), SR)); console.log(`${(n / SR).toFixed(1)} s, peak ${peak(L).toFixed(2)}`);
