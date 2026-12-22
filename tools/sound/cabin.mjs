// Every control of the car, pressed one after the other as the keys press them (carlive.js press), in the seat; then the horn from outside, in the
// street and on the pass:  node tools/sound/cabin.mjs out.wav        (used by test/sound.mjs too)
import fs from 'node:fs';
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { createCar } from '../../physics.js';
import { createCabin, stepCabin, press, SWITCHES, HELD } from '../../carlive.js';
import { SoundCore } from '../../sound/mixer.js';
import { readControls } from '../../sound/controls.js';
import { voiceOf } from '../../sound/sound.js';
import { wav, peak } from './measure.mjs';

export const SR = 48000;
export function bench({ inside = 1, engine = 0, echo = { left: 0, right: 0, room: 0, valley: 0 }, world = { wind: 0 } } = {}) {
  const core = new SoundCore(SR, voiceOf(SABRE_WRS)), cabin = createCabin(), car = createCar(SABRE_WRS), told = {}, L = [], R = [], said = []; let hand = false;
  core.quiet = { engine, road: engine }; core.event({ type: 'running' }); core.set({ inside, echo, world });
  const b = { core, cabin, said, L, R,
    run(s) { for (let k = 0; k < s * 60; k++) { const input = { throttle: 0, brake: 0, handbrake: hand }, ev = []; stepCabin(cabin, car, SABRE_WRS, input, { steer: 0, crashed: false, night: false }, 1 / 60); const controls = readControls(told, cabin, input, 1 / 60, ev); said.push(...ev.map((e) => e.what)); core.set({ controls, events: ev }); const l = new Float32Array(SR / 60), r = l.slice(); core.render(l, r); L.push(...l); R.push(...r); } },
    press(name, hold = 0.35) { press(cabin, name, true); if (HELD.includes(name)) { b.run(hold); press(cabin, name, false); } },
    brake(on) { hand = on; } };
  b.run(1.8); L.length = R.length = said.length = 0; return b;       // (the dials' sweep at the start is over)
}
export const NAMES = Object.keys(SWITCHES);
if (process.argv[1] && process.argv[1].endsWith('cabin.mjs')) {
  const L = [], R = [], add = (b) => { for (const x of b.L) L.push(x); for (const x of b.R) R.push(x); };
  const seat = bench({ engine: 0.35, world: { place: 'city', wind: 1.5 } }), mark = (t) => console.log(`${((L.length + seat.L.length) / SR).toFixed(1)} s ${t}`);
  mark('turn signal'); seat.press('left'); seat.run(3); seat.press('left'); seat.run(0.6);
  mark('lights, high beam, fog, cabin light'); for (const k of ['lights', 'beam', 'beam', 'fog', 'dome']) { seat.press(k); seat.run(0.55); }
  mark('washer and wipers'); seat.press('washer', 0.8); seat.run(4.6);
  mark('handbrake'); seat.brake(true); seat.run(1); seat.brake(false); seat.run(0.8);
  mark('window down and up'); seat.press('window'); seat.run(4.6); seat.press('window'); seat.run(3.9);
  mark('horn from the seat'); seat.press('horn', 0.25); seat.run(0.15); seat.press('horn', 0.7); seat.run(1); add(seat); seat.L.length = 0;
  for (const [t, o] of [['horn in the street', { echo: { left: 1, right: 1, wallL: 5, wallR: 7, room: 0.22, valley: 0 }, world: { place: 'city', wind: 1.5 } }], ['horn on the pass', { echo: { left: 0.95, right: 0.1, wallL: 6, wallR: 9, room: 0.1, valley: 0.1 }, world: { place: 'mountain', high: 1, wind: 2 } }]]) {
    mark(t); const b = bench({ inside: 0, engine: 0.35, ...o }); b.press('horn', 0.25); b.run(0.15); b.press('horn', 0.8); b.run(2.4); add(b); }
  const g = 0.85 / Math.max(peak(L), peak(R)); fs.writeFileSync(process.argv[2] || 'cabin.wav', wav(L.map((x) => x * g), R.map((x) => x * g), SR)); console.log(`${(L.length / SR).toFixed(1)} s, lifted ${g.toFixed(1)} times`);
}
