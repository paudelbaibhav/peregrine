// Do two cars sound like two engines? Each pulls from a standstill through its gears; what is measured is heard from behind:  node tools/sound/compare.mjs sabre_wrs talwar_v10 ...
// For each car, at full throttle: the strongest engine orders (a four fires at order 2, a six at 3, an eight at 4, a ten at 5, a twelve at 6), how bright it is, how loud, and its highest note.
import { specOf } from '../../car.js'; import { makeTrack, placeOnGrid, trackStep } from '../../track.js'; import { createCar } from '../../physics.js'; import { recorder, SR } from './render_drive.mjs'; import { spectrum, dB, order, rms, peak, centroid } from './measure.mjs';
for (const id of process.argv.slice(2)) {
  const spec = specOf(await import(`../../cars/${id}.js`)), track = makeTrack(), car = createCar(spec), st = placeOnGrid(track, car, 0), rec = recorder({ track, spec }), revs = []; let k = 0;
  for (; k < 240 * 9; k++) { const input = { throttle: k > 240 ? 1 : 0, brake: 0, steer: 0 }; trackStep(track, car, input, 1 / 240, st); revs.push(car.rpm); rec.step(car, st, input); }
  const [L] = rec.done(), n = 16384, seen = {}, bright = []; let top = 0;
  for (let t = 2; t < 8.4; t += 0.2) { const a = Math.round(t * SR), rpm = revs[Math.round((t + n / SR / 2) * 240)], p = spectrum(L.subarray(a, a + n * 2)); if (rpm < 3000) continue; top = Math.max(top, rpm); let best = 0, at = 0; for (let o = 0.5; o <= 12; o += 0.5) { const v = order(p, SR, rpm, o); if (v > best) { best = v; at = o; } } seen[at] = (seen[at] || 0) + 1; bright.push(centroid(p, SR)); }
  const by = Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o, c]) => `${o} (${c}x)`).join(', '); console.log(`${id.padEnd(16)} strongest orders ${by}; brightness ${Math.round(bright.reduce((a, b) => a + b, 0) / bright.length)} Hz; ${dB(rms(L, SR * 2) ** 2).toFixed(1)} dB, peak ${peak(L).toFixed(2)}; fires ${Math.round(top / 60 * spec.sound.cylinders.length / 2)} times a second at ${Math.round(top)} rpm`);
}
