// What the sound costs the audio thread, in a program of its own as in the browser: ms of work for each second of sound. Everything at once, after
// a drive's worth of changes (hits, gear changes, in and out of the car), so code that slows down once things vary shows up here.
//   node tools/sound/cost.mjs
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { SoundCore } from '../../sound/mixer.js';
import { voiceOf } from '../../sound/sound.js';
const SR = 48000, c = new SoundCore(SR, voiceOf(SABRE_WRS)), L = new Float32Array(128), R = new Float32Array(128), life = { wind: 5, gust: 1, pans: { crowd: 0.2, farm: -0.4 } };
for (const k of ['crowd', 'cloth', 'stove', 'cups', 'clay', 'home', 'farm', 'goats', 'mill', 'shrine', 'rapid', 'wash', 'jungle', 'devil', 'stones', 'wood']) life[k] = 1;
const full = { rpm: 5000, load: 1, ground: { v: 25, surface: 3, slide: [1, 1], slideV: 8, water: 0.006, scrape: 1, scrapeV: 20 }, world: { place: 'forest', trees: 1, high: 0.5, stream: 1, fall: 1, insects: 1, flag: 1, plane: 1 }, echo: { room: 0.3, left: 1, right: 1, valley: 0.1 }, life, controls: { horn: 1, wipe: 1, wet: 1, window: 1 } };
const run = (s) => { const t = process.cpuUsage().user; for (let i = 0; i < s * SR; i += 128) c.render(L, R, 128); return (process.cpuUsage().user - t) / 1000 / s; };
c.event({ type: 'running' }); c.set(JSON.parse(JSON.stringify({ rpm: 1500 }))); run(1);
for (let k = 0; k < 24; k++) { const p = JSON.parse(JSON.stringify(k % 3 ? full : { rpm: 2000, load: 0, ground: { v: 5, surface: k % 5, slide: [0, 0], water: 0, scrape: 0 }, controls: { horn: 0, wipe: 0, wet: 0, window: 0 } }));
  p.inside = k % 4 === 0 ? 1 : 0; p.events = [{ type: 'shift', power: 1 }, { type: 'hit', kind: ['wall', 'rail', 'pot', 'trunk'][k % 4], power: 0.8, pan: 0 }, { type: 'fruit', v: 3, pan: 0.1, far: 4 }, { type: 'leaves', n: 4, pan: 0 }, { type: 'pass', g: 1, pan: 1, w: 0.05 }, { type: 'cabin', what: 'tick' }, { type: 'flap', near: 1, pan: 0, kind: 'myna' }]; c.set(p); run(0.25); }
c.set(JSON.parse(JSON.stringify({ ...full, inside: 0 }))); run(1); console.log(run(2).toFixed(0));
