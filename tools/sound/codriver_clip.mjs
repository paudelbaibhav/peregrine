// A lap with the co-driver, at the game's own mix: the test driver, the real physics, the real sound code. Writes what you hear, and where each call came.
//   node tools/sound/codriver_clip.mjs out.wav [seat] [km/h at most, 150] [from s] [to s]
// With OUT_PARTS=folder: also each call by itself with a second round it, with and without the voice (for a speech recogniser: which words can still be made out?)
import fs from 'node:fs';
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { makeTrack } from '../../track.js';
import { createCoDriver } from '../../codriver.js';
import { robotLap } from '../../test/robot.mjs';
import { recorder, SR } from './render_drive.mjs';
import { withCalls, calls } from './takes.mjs';
import { loud } from './layers.mjs';
import { wav, peak, rms, dB } from './measure.mjs';

export function talkingLap({ inside = 0, top = 150, corner = 0.75, voice = true, stop = 1e9, voiceOnly = false } = {}) {
  const track = makeTrack(), rec = recorder({ track, inside }), mate = createCoDriver(track, calls().seconds), said = []; withCalls(rec.core); let k = 0, end = false;
  if (voiceOnly) { const s = rec.core.voice.sample.bind(rec.core.voice); rec.core.voice.sample = (e, h) => { rec.core.only = s(e, h); return rec.core.only; }; }
  robotLap(track, SABRE_WRS, corner, top, (car, st, t, input) => {
    if (end || t > stop) return;
    if (k++ % 4 === 0) { const c = Math.cos(car.yaw), s = Math.sin(car.yaw), v = (car.vx * c - car.vy * s) * st.loc.tx + (car.vx * s + car.vy * c) * st.loc.ty, w = mate.step(st.loc.s, v, 1 / 60); if (w) { said.push({ t, ...mate.last }); if (voice) rec.core.event({ type: 'say', words: w }); } }
    rec.step(car, st, input);
  });
  const [L, R] = rec.done(); return { L, R, said, seconds: calls().seconds, core: rec.core };
}
if (process.argv[1] && process.argv[1].endsWith('codriver_clip.mjs')) {
  const [out = 'codriver.wav', ...a] = process.argv.slice(2), inside = a.includes('seat') ? 1 : 0, N = a.filter((x) => /^\d/.test(x)).map(Number), o = { inside, top: N[0] || 150, stop: N[2] || 1e9 };
  const x = talkingLap(o), y = talkingLap({ ...o, voice: false }), from = Math.round((N[1] || 0) * SR), G = [], dir = process.env.OUT_PARTS;
  for (const c of x.said) {
    const long = c.words.reduce((q, w) => q + x.seconds[w] + 0.05, 0), i = Math.round(c.t * SR), j = i + Math.round(long * SR); if (j > x.L.length) continue; const v = new Float32Array(j - i); for (let k = 0; k < v.length; k++) v[k] = x.L[i + k] - y.L[i + k];
    const under = loud(v) - loud(y.L.subarray(i, j)); G.push(under); console.log(`${c.t.toFixed(1).padStart(6)} s  ${c.words.join(', ').padEnd(34)} ${(c.v * 3.6).toFixed(0).padStart(3)} km/h, ${c.d.toFixed(0).padStart(3)} m and ${(c.d / c.v).toFixed(1)} s before ${c.name}; voice ${under.toFixed(1)} dB against the rest`);
    if (dir) { const p = Math.round(0.3 * SR), n = `${dir}/${String(G.length).padStart(2, '0')}_${c.words.join('+')}`; fs.writeFileSync(`${n}.wav`, wav(x.L.subarray(Math.max(0, i - p), j + p), x.R.subarray(Math.max(0, i - p), j + p), SR)); }
  }
  console.log(`${G.length} calls, the voice ${Math.min(...G).toFixed(1)} to ${Math.max(...G).toFixed(1)} dB against everything else; peak ${peak(x.L).toFixed(2)}, without it ${peak(y.L).toFixed(2)}`);
  const n = x.L.length - from, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { const e = Math.min(1, i / SR / 0.4, (n - i) / SR / 0.8) * 0.9; L[i] = x.L[from + i] * e; R[i] = x.R[from + i] * e; } fs.writeFileSync(out, wav(L, R, SR));
}
