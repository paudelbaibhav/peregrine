// What you really hear, layer by layer, at the game's own mix: drives past a place, then plays the very same drive again with one layer at a time.
// Loudness is weighted like the ear (A-weighting) behind a laptop's speakers: Susheel plays on a laptop, and a thud nobody's speakers play is no thud.
//   node tools/sound/layers.mjs ["city 60" "road 130" ...]
import { realWorld, visit } from './world.mjs';
import { SABRE_WRS } from '../../cars/sabre_wrs.js';
import { SoundCore, MIX } from '../../sound/mixer.js';
import { voiceOf } from '../../sound/sound.js';
import { spectrum } from './measure.mjs';
import { withTakes } from './takes.mjs';

const SR = 48000, KEEP = JSON.parse(JSON.stringify(MIX));
// (and a laptop's small speakers give next to nothing under 250 Hz: 24 dB less for every octave down)
const small = (f) => { const x = (f / 250) ** 8; return x / (1 + x); };
const ear = (f) => { const q = f * f, a = 12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); return a * a * 1.584 * small(f); };
export const loud = (x) => { const size = x.length < 32768 ? 4096 : 16384, p = spectrum(x, size); let s = 0; for (let k = 1; k < p.length; k++) s += p[k] * ear(k * SR / size); return 10 * Math.log10(s + 1e-12); };
export const LAYERS = { all: Object.keys(KEEP.out), engine: ['exhaust', 'intake', 'mech', 'turbo'], tyres: ['tyres', 'low'], skid: ['skid'], air: ['wind'], hits: ['hits', 'body'], water: ['water'], world: ['world'] };
export const DRIVES = {
  'city idle': { s0: 200, kmh: 0, seconds: 7 }, 'city 60': { s0: 100, kmh: 60, seconds: 8 }, 'city 100': { s0: 20, kmh: 100, seconds: 8 }, 'market 70': { s0: 640, kmh: 70, seconds: 6 }, 'jungle 80': { s0: 800, kmh: 80, seconds: 8 },
  'gravel 70': { s0: 985, kmh: 70, seconds: 8 }, 'road 90': { s0: 2420, kmh: 90, seconds: 8 }, 'road 130': { s0: 2420, kmh: 130, seconds: 8 }, 'road 110 off the gas': { s0: 2420, kmh: 110, seconds: 5, coast: true }, 'farm 90': { s0: 3200, kmh: 90, seconds: 7 },
};
// a drive written down picture by picture
export function record(W, o) {
  const P = [], v = o.kmh / 3.6, keep = o.kmh ? { throttle: (t, x) => ({ throttle: o.coast ? 0 : x.car.vx < v ? 1 : 0.35 }) } : {};
  visit(W, { seed: 3, engine: 1, road: 1, ...keep, ...o, log: (p) => P.push(JSON.parse(JSON.stringify(p))) }); return P;
}
export function replay(P, parts, inside, seed = 21) {
  for (const m of ['out', 'in']) for (const k in KEEP[m]) MIX[m][k] = parts.includes(k) ? KEEP[m][k] : 0;
  const c = withTakes(new SoundCore(SR, { ...voiceOf(SABRE_WRS), seed })), n = SR / 60, L = new Float32Array(P.length * n), R = new Float32Array(P.length * n);
  P.forEach((p, i) => { const q = { ...p, inside }; if (!i) q.events = [{ type: 'running' }]; c.set(q); c.render(L.subarray(i * n, (i + 1) * n), R.subarray(i * n, (i + 1) * n)); });
  for (const m of ['out', 'in']) Object.assign(MIX[m], KEEP[m]); return { L, R, core: c };
}
export function layers(W, name) { const P = record(W, DRIVES[name]), out = []; for (const inside of [0, 1]) { const r = { inside }; for (const k in LAYERS) r[k] = loud(replay(P, LAYERS[k], inside).L.subarray(SR * 1.5)); out.push(r); } return out; }
if (process.argv[1] && process.argv[1].endsWith('layers.mjs')) {
  const W = await realWorld(), want = process.argv.slice(2);
  for (const n of want.length ? want : Object.keys(DRIVES)) for (const r of layers(W, n)) console.log(`${(r.inside ? 'seat  ' : 'chase ') + n.padEnd(22)}`, Object.keys(LAYERS).map((k) => `${k} ${r[k] < -90 ? '-' : r[k].toFixed(0)}`).join('  '));
}
