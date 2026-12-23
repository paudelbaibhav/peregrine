// Writes a sound file of a drive, made by the game's own physics and the game's own sound code (no browser):
//   node tools/sound/render_drive.mjs out.wav [scenario] [inside|outside] [rumble]
// scenarios: tour (idle, launch, lift, drift, each ground, hits: about 75 s), lap (a whole robot lap), or a name from SCENES
import { writeFileSync } from 'fs';
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { makeTrack } from '../../track.js';
import { makeWaterway } from '../../waterway.js';
import { voiceOf } from '../../sound/sound.js';
import { SoundCore } from '../../sound/mixer.js';
import { makeAround } from '../../sound/around.js';
import { makePlaces, makeHearing, hearStep, hear } from '../../sound/signals.js';
import { robotLap, DT } from '../../test/robot.mjs';
import { wav, rms, peak, dB } from './measure.mjs';
import { withTakes } from './takes.mjs';

export const SR = 48000;
// records a drive: feed step() after every physics step (240 Hz); a picture every 4th, as at 60 fps
export function recorder({ spec = SABRE_WRS, inside = 0, rumble = false, track, land = {}, seed = 0, log = null }) {
  const way = makeWaterway(track), places = makePlaces(track, way), around = makeAround(track, way, land), ears = makeHearing(spec), voice = { ...voiceOf(spec), seed };
  if (rumble) voice.cylinders.forEach((c, i) => { c.pipe = voice.rumble[i]; });
  const core = withTakes(new SoundCore(SR, voice)), L = [], R = [], n = SR / 60; let k = 0, started = false;
  const r = { core, ears, inside, cam: null, extra: {}, L, R,
    step(car, st, input) {
      hearStep(ears, car, st, DT);
      if (++k % 4) return;
      const back = r.inside ? -0.24 : -5.4, up = r.inside ? 1.17 : 2.1;
      const cam = r.cam || { x: car.x + Math.cos(car.yaw) * back, y: car.y + Math.sin(car.yaw) * back, z: track.points[st.loc ? st.loc.i : 0].h + up, yaw: car.yaw };
      const p = hear(ears, car, st, input, { track, places, around, cam, inside: r.inside, wind: 2.2, ...r.extra }, 1 / 60);
      if (!started) { p.events.unshift({ type: Math.abs(car.vx) < 1 ? 'start' : 'running' }); started = true; }
      if (log) log(p, k * DT, car, st);
      core.set(p);
      const a = new Float32Array(n), b = new Float32Array(n); core.render(a, b); L.push(a); R.push(b);
    },
    done() { const flat = (x) => { const o = new Float32Array(x.length * n); x.forEach((c, i) => o.set(c, i * n)); return o; }; return [flat(L), flat(R)]; } };
  return r;
}
if (process.argv[1] && process.argv[1].endsWith('render_drive.mjs')) {
  const [out = 'drive.wav', scene = 'lap', where = 'outside', rumble] = process.argv.slice(2), track = makeTrack();
  const rec = recorder({ track, inside: where === 'inside' ? 1 : 0, rumble: rumble === 'rumble' });
  if (scene === 'lap') robotLap(track, SABRE_WRS, 0.8, 160, (car, st, t, input) => rec.step(car, st, input));
  else (await import('./scenes.mjs')).SCENES[scene](rec, track);
  const [L, R] = rec.done(); writeFileSync(out, wav(L, R, SR));
  console.log(`${out}: ${(L.length / SR).toFixed(1)} s, loudness ${dB(rms(L) ** 2).toFixed(1)} dB, peak ${peak(L).toFixed(2)}`);
}
