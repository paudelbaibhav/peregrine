// Crashes in the whole real game, as they are heard: main.js runs with nothing drawn, every message it sends to the audio thread is kept, and the very same code plays them back.
// So what bends, breaks, hangs and lands is in it (tools/sound/crash.mjs has only the hits).
//   node --expose-gc tools/sound/game_crash.mjs out_folder [seat] [name of one crash]        about half a minute; <name>.wav each, all.wav one after the other, <name>.json what was told
import fs from 'node:fs';
import { setup } from '../measure/env.mjs';
import { SoundCore } from '../../sound/mixer.js';
import { voiceOf } from '../../sound/sound.js';
import { wav } from './measure.mjs';
import { readWav } from './takes.mjs';
const [dir = 'crashes', ...more] = process.argv.slice(2), seat = more.includes('seat'), only = more.find((m) => m !== 'seat'), G = globalThis, SR = 48000; fs.mkdirSync(dir, { recursive: true });
const out = console.log.bind(console); console.log = console.warn = () => {}; let vt = 1000; setup({ query: '?adapt=off&q=low', w: 1424, h: 695 });
const on = {}, kept = {}; G.addEventListener = (t, f) => (on[t] ||= []).push(f); G.KeyboardEvent = class { constructor(type, o) { Object.assign(this, { type }, o); } };
G.dispatchEvent = (e) => { e.preventDefault ||= () => {}; e.stopImmediatePropagation ||= () => {}; e.stopPropagation ||= () => {}; for (const f of on[e.type] || []) f(e); return true; };
Object.defineProperty(G, 'localStorage', { configurable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } } });
Object.defineProperty(G, 'navigator', { configurable: true, value: { getGamepads: () => [], userAgent: 'node', hardwareConcurrency: 4 } });
// the browser's sound, only far enough to be spoken to
let P = []; const loaded = [];      // (loaded: the recordings, as sound.js itself fetched, decoded and sent them)
 G.AudioContext = class { constructor() { this.state = 'running'; this.destination = {}; this.audioWorklet = { addModule: async () => {} }; } resume() {} suspend() {} async decodeAudioData(b) { const w = readWav(Buffer.from(b)); return { sampleRate: w.rate, numberOfChannels: w.data.length, getChannelData: (c) => w.data[c] }; } };
G.AudioWorkletNode = class { constructor() { this.port = { postMessage: (p) => { if (p.events?.[0]?.type === 'tape') loaded.push(...p.events); else P.push(JSON.parse(JSON.stringify(p))); } }; } connect() {} };
const real = performance.now.bind(performance); performance.now = () => vt; const st = G.setTimeout; await import('../../main.js'); const g = G.__g, wait = (ms) => new Promise((r) => st(r, ms)); for (let i = 0; i < 900 && !g.model; i++) await wait(50);
const { VIEW } = await import('../../damageview.js'), { SPEC } = await import('../../car.js'); VIEW.now = real;
const run = (n) => { for (let k = 0; k < n; k++) { vt += 1000 / 60; __tick(vt); } }, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })), tap = (c) => { key('keydown', c); key('keyup', c); run(2); };
const place = (s, v) => { const c = g.car; c.tip = null; Object.assign(g.trackState, g.placeOnGrid(g.track, c, g.START_FINISH_AT - s)); c.vx = v; let k = 1; while (k < SPEC.gears.length && v / SPEC.wheelRadius * SPEC.gears[k - 1] * SPEC.finalDrive * 9.549 > 3800) k++; c.gear = k; };
const pose = () => { for (const p of [g.poseA, g.poseB, g.pose]) g.capture(g.car, p); };
const into = (s, kmh, deg, slip = 0) => () => { place(s, kmh / 3.6); const c = g.car; c.yaw += deg * Math.PI / 180; c.vx = kmh / 3.6 * Math.cos(slip); c.vy = kmh / 3.6 * Math.sin(slip); pose(); };
const tree = (kmh) => () => { for (let s = 900; s < g.track.length; s += 3) { const q = g.track.points[s], o = g.track.solids(q.x, q.y, 15).find((x) => !x.top && x.r > 0.12 && Math.hypot(x.x - q.x, x.y - q.y) < 14); if (!o) continue; place(s, kmh / 3.6); const a = Math.atan2(o.y - q.y, o.x - q.x), c = g.car; c.x = o.x - Math.cos(a) * 9; c.y = o.y - Math.sin(a) * 9; c.yaw = a; c.vx = kmh / 3.6; pose(); return; } };
export const CRASHES = { 'a bump, 15 km/h': into(60, 15, 80), 'house wall, 40 km/h': into(60, 40, 75), 'house wall, 90 km/h': into(60, 90, 83), 'along a house wall, 70 km/h': into(60, 70, 14), 'rail, 80 km/h': into(1700, 80, 40), 'rock, 70 km/h': into(1990, 70, 45), 'tree, 60 km/h': tree(60),
  'sideways, 50 km/h': into(60, 50, 0, 1.45), 'a roll': () => { place(200, 15); g.car.tip = { phi: 0.5, w: 4.2, piv: 0, onBody: false }; pose(); } };
key('keydown', 'KeyW'); key('keyup', 'KeyW'); for (let i = 0; i < 20; i++) await wait(5); run(40); if (seat) { for (let i = 0; i < 8 && !g.cams?.inside; i++) tap('KeyV'); }
for (let i = 0; i < 200 && loaded.length < 29; i++) await wait(20); out(`${loaded.length} recordings loaded by the game`); if (loaded.length < 29) process.exit(1);
const L = [], R = []; let seed = 3;
for (const [name, set] of Object.entries(CRASHES)) {
  if (only && !name.includes(only)) continue; tap('KeyR'); run(20); set(); g.car.ghost = 0; P = []; run(200);
  const c = new SoundCore(SR, { ...voiceOf(SPEC), seed: seed++ }); for (const e of loaded) c.event(e); const n = SR / 60, a = new Float32Array(P.length * n), b = new Float32Array(P.length * n), told = [];
  P.forEach((p, i) => { for (const e of p.events) if (/hit|broke/.test(e.type)) told.push({ t: +(i / 60).toFixed(2), ...e }); if (!i) p.events.unshift({ type: 'running' }); if (seat) p.inside = 1; c.set(p); c.render(a.subarray(i * n, (i + 1) * n), b.subarray(i * n, (i + 1) * n)); });
  const id = name.replace(/[ ,/]+/g, '_'); fs.writeFileSync(`${dir}/${id}.wav`, wav(a, b, SR)); fs.writeFileSync(`${dir}/${id}.json`, JSON.stringify(told)); out(name.padEnd(30), told.map((e) => `${e.t} ${e.what || e.kind + ' ' + e.power.toFixed(2) + (e.crush ? ' ' + e.crush.toFixed(2) + ' m' : '')}${e.v ? ' ' + e.v.toFixed(1) : ''}`).join('; '));
  const f = SR * 0.05; for (let i = 0; i < a.length; i++) { const e = Math.min(1, i / f, (a.length - i) / f); L.push(a[i] * e); R.push(b[i] * e); }
}
fs.writeFileSync(`${dir}/all.wav`, wav(Float32Array.from(L), Float32Array.from(R), SR)); process.exit(0);
