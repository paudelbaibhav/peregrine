// The co-driver (codriver.js, sound/codriver.js): every corner is called once a lap, the right way round, in time at every speed, and the car still leads the sound.
//   node test/codriver.mjs
import fs from 'node:fs';
import { SABRE_WRS } from '../cars/sabre_wrs.js';
import { makeTrack } from '../track.js';
import { computeSigns } from '../signs.js';
import { createCoDriver, makeCalls, CALL } from '../codriver.js';
import { robotLap } from './robot.mjs';
import { SoundCore } from '../sound/mixer.js';
import { VOICE } from '../sound/codriver.js';
import { voiceOf } from '../sound/sound.js';
import { calls as recordings, withCalls } from '../tools/sound/takes.mjs';
let bad = 0; const check = (n, what, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${what}: ${got}`); };
const track = makeTrack(), L = track.length, { seconds, events } = recordings(), corners = track.turns.length, long = (w) => w.reduce((a, x) => a + seconds[x] + CALL.gap, 0);

{ // the words
  const C = makeCalls(track), S = computeSigns(track), wrong = S.filter((s) => { const c = C.find((x) => x.name === s.turn && Math.abs(((x.s - s.s) % L + L) % L) < 200); return !c || c.dir !== s.dir || (s.kind === 'hairpin') !== (c.kind === 'hairpin'); }), pt = (c) => c.words[0];
  check(560, 'every corner has its call, with the sign beside the road: same way round, hairpin for hairpin', C.filter((c) => c.dir).length === corners && !wrong.length, `${C.length} calls, ${corners} corners, ${S.length} signs${wrong.length ? ', wrong: ' + wrong.map((s) => s.turn) : ''}`);
  const need = new Set(C.flatMap((c) => [...c.words, ...(c.dir ? [c.link] : [])])), all = ['hairpin', 'sharp', 'medium', 'easy'].flatMap((k) => ['left', 'right'].flatMap((w) => [`${k}-${w}`, `into-${k}-${w}`, ...(k === 'medium' || k === 'easy' ? [`long-${k}-${w}`] : [])])).concat('tightens', 'over-crest', 'onto-gravel', 'water', 'gravel');
  const txt = fs.readFileSync(new URL('../sound/files/codriver/SOURCES.md', import.meta.url), 'utf8'), size = fs.readdirSync(new URL('../sound/files/codriver/', import.meta.url)).reduce((a, f) => a + fs.statSync(new URL('../sound/files/codriver/' + f, import.meta.url)).size, 0), order = C.filter((c) => c.dir && c.kind !== 'hairpin').every((c) => (c.kind === 'sharp') === (c.radius <= CALL.sharp));
  check(561, 'every word any track can need is recorded, short, with its licence written down', [...need, ...all].every((w) => seconds[w] > 0.3 && seconds[w] < 1.3) && /Apache/.test(txt) && size < 1.2e6 && order, `${all.length} words, ${events.length} recordings, ${(size / 1024).toFixed(0)} KB, ${Math.min(...Object.values(seconds)).toFixed(2)} to ${Math.max(...Object.values(seconds)).toFixed(2)} s; first: ${pt(C[0])}`);
}
{ // the moment, driven: a slow, a middling and a fast driver
  const told = [], late = [], miss = []; const leads = {};
  for (const [g, top] of [[0.45, 80], [0.6, 120], [0.85, 200]]) {
    const cd = createCoDriver(track, seconds), got = []; let k = 0;
    robotLap(track, SABRE_WRS, g, top, (car, st, t) => { if (k++ % 4) return; const c = Math.cos(car.yaw), s = Math.sin(car.yaw), v = (car.vx * c - car.vy * s) * st.loc.tx + (car.vx * s + car.vy * c) * st.loc.ty, w = cd.step(st.loc.s, v, 1 / 60); if (w) got.push({ t, ...cd.last }); });
    const named = new Set(); for (const c of got) { named.add(c.i); if (c.words.some((w) => /^into/.test(w))) named.add((c.i + 1) % cd.calls.length); const C = cd.calls[c.i], left = c.d / c.v - long(c.words), brake = Math.max(0, c.v - C.speed) / 9.5 / 2; (leads[c.name] ||= []).push([c.v, c.d]); if (left < 0.5 + brake) late.push(`${c.name} at ${(c.v * 3.6).toFixed(0)}: ${left.toFixed(1)} s`); }
    if (named.size !== cd.calls.length) miss.push(`${top} km/h: ${named.size} of ${cd.calls.length}`); told.push(`up to ${top} km/h ${Math.min(...got.map((c) => c.d / c.v)).toFixed(1)} to ${Math.max(...got.map((c) => c.d / c.v)).toFixed(1)} s before`);
  }
  check(562, 'every corner is called on every lap, whoever drives', !miss.length, miss.join('; ') || 'slow, middling and fast');
  check(563, 'the words are over before a hard driver has to brake, with half a second to spare', !late.length, late.join('; ') || told.join(', '));
  const cd = createCoDriver(track, seconds), i = cd.calls.findIndex((c) => c.kind === 'hairpin'), m = [10, 20, 30, 40].map((v) => cd.lead(i, v)); check(564, 'the faster the car, the earlier the call', m.every((x, k) => !k || x > m[k - 1] + 10), m.map((x, k) => `${(k + 1) * 36} km/h ${x.toFixed(0)} m`).join(', '));
}
{ // R, standing, the wrong way, a second lap
  const cd = createCoDriver(track, seconds), at = cd.calls.findIndex((c) => c.kind === 'hairpin'), s0 = cd.calls[at].s, go = (from, to, v, dt = 1 / 60) => { const out = []; for (let s = from; v > 0 ? s < to : s > to; s += v * dt) { const w = cd.step((s % L + L) % L, v, dt); if (w) out.push(cd.last.name + ' ' + w[0]); } return out; };
  const once = go(s0 - 150, s0 + 5, 25), again = go(s0 - 60, s0 + 5, 12); check(565, 'put back before a corner (R), its call comes again; without that it is said once', once.length === 1 && again.length === 1 && once[0] === again[0], `${once} / ${again}`);
  const c2 = createCoDriver(track, seconds); let still = 0; for (let k = 0; k < 600; k++) if (c2.step(s0 - 20, 0.5, 1 / 60)) still++; const c3 = createCoDriver(track, seconds); let back = 0; for (let k = 0; k < 600; k++) if (c3.step(((s0 + 50 - k * 0.2) % L + L) % L, -12, 1 / 60)) back++; check(566, 'standing still or driving the wrong way it keeps quiet', !still && !back, `${still} and ${back} calls`);
  const lap = () => { let n = 0; for (let s = 0; s < L; s += 0.4) if (cd2.step(s, 24, 1 / 60)) n++; return n; }, cd2 = createCoDriver(track, seconds), a = lap(), b = lap(); check(567, 'the next lap it says them all again', a === b && a > 15, `${a} and ${b}`);
}
{ // the sound: nothing added while it is quiet, under the engine when it speaks, and none of it after "off"
  const SR = 48000, V = { ...voiceOf(SABRE_WRS), seed: 3 }, run = (core, sec, rpm = 5200, load = 1, inside = 0) => { const x = new Float32Array(SR * sec), y = new Float32Array(SR * sec); core.set({ rpm, load, inside, ground: { v: 28, surface: 0 } }); for (let i = 0; i < x.length; i += 800) core.render(x.subarray(i, i + 800), y.subarray(i, i + 800)); return x; }, mk = (v) => { const c = new SoundCore(SR, V); c.event({ type: 'running' }); return v ? withCalls(c) : c; };
  const rms = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length), A = mk(false), B = mk(true), qa = run(A, 2), qb = run(B, 2); check(568, 'while it says nothing, the game sounds the same to the last bit', qa.every((v, i) => v === qb[i]), `${qa.length} samples`);
  const say = { type: 'say', words: ['hairpin-left'] }, res = []; for (const [rpm, load, inside] of [[5200, 1, 0], [5200, 1, 1], [900, 0, 0]]) { const a = mk(false), b = mk(true); run(a, 1.5, rpm, load, inside); run(b, 1.5, rpm, load, inside); b.event(say); const p = run(a, 0.7, rpm, load, inside), q = run(b, 0.7, rpm, load, inside); let e = 0; for (let i = 0; i < p.length; i++) e += (q[i] - p[i]) ** 2; res.push([Math.sqrt(e / p.length), rms(p), rms(q.map(Math.abs)), Math.max(...q)]); }
  check(569, 'the car leads: pulling, the voice is quieter than the car, and it does not shout at idle', res[0][0] < 0.9 * res[0][1] && res[1][0] < 0.9 * res[1][1] && res[2][0] < 0.6 * res[0][0] && res.every((r) => r[0] > 0.01 && r[3] < 1), res.map((r) => `${r[0].toFixed(3)} beside ${r[1].toFixed(3)}`).join(', ') + ' (behind the car, in the seat, at idle)');
  const c = mk(true); run(c, 0.5); c.event({ type: 'say', words: ['sharp-left', 'into-sharp-right', 'nobody-recorded-this'] }); run(c, 0.3); const on = c.voice.busy; c.event({ type: 'hush' }); run(c, 0.2); const off = !c.voice.busy && !c.voice.line.length, first = []; for (let k = 0; k < 4; k++) { c.event(say); first.push(c.voice.now.c); run(c, 0.1); }
  check(570, 'switched off it stops at once, a word nobody recorded is left out, and two recordings of a word take turns', on && off && first[0] !== first[1] && first[0] === first[2] && VOICE.gap < 0.1, `${on} ${off}`);
}
{ // the browser side (sound/sound.js) with a page made of nothing: it loads the recordings at the first key, speaks while you drive, and remembers that you switched it off
  const G = globalThis, on = {}, sent = [], kept = {}; G.addEventListener = (t, f) => (on[t] ||= []).push(f); G.document = { hidden: false, addEventListener() {} }; Object.defineProperty(G, 'localStorage', { configurable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } } });
  G.fetch = async (u) => { try { const b = fs.readFileSync(new URL(u)); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b }; } catch (e) { return { ok: false, status: 404 }; } };
  G.AudioContext = class { constructor() { this.state = 'running'; this.audioWorklet = { addModule: async () => {} }; } async decodeAudioData(b) { const { readWav } = await import('../tools/sound/takes.mjs'), w = readWav(Buffer.from(b)); return { numberOfChannels: w.data.length, sampleRate: w.rate, duration: w.data[0].length / w.rate, getChannelData: (c) => w.data[c] }; } };
  G.AudioWorkletNode = class { constructor() { this.port = { postMessage: (m) => sent.push(m) }; } connect() {} };
  const { createSound } = await import('../sound/sound.js'), { createCar } = await import('../physics.js'), { placeOnGrid } = await import('../track.js'), car = createCar(SABRE_WRS), state = placeOnGrid(track, car, 0), env = { cam: { x: 0, y: 0, z: 0, yaw: 0 }, inside: false, wind: 2 };
  const make = () => createSound({ car, spec: SABRE_WRS, track, state, world: () => env }), said = () => sent.flatMap((m) => (m.events || []).filter((e) => e.type === 'say')), S = make(); for (const f of on.keydown) f(); for (let k = 0; k < 200 && sent.filter((m) => (m.events || []).some((e) => e.slot === 'codriver')).length < events.length; k++) await new Promise((r) => setTimeout(r, 10)); await new Promise((r) => setTimeout(r, 30));
  const loaded = sent.filter((m) => (m.events || []).some((e) => e.slot === 'codriver')).length, drive = (snd) => { const n = said().length; for (let i = 0; i < 700; i++) { const p = track.points[(track.turns[6].i - 600 + i + track.points.length) % track.points.length]; car.x = p.x; car.y = p.y; car.yaw = p.heading; car.vx = 30; Object.assign(state, { loc: { ...state.loc, s: p.s, tx: Math.cos(p.heading), ty: Math.sin(p.heading) } }); snd.frame({}, 1 / 30); } return said().length - n; };
  const a = drive(S); env.watching = true; const w = drive(S); env.watching = false; S.coDriver = false; const b = drive(S), hush = sent.some((m) => (m.events || []).some((e) => e.type === 'hush')), again = make(); check(571, 'in the page: every recording is loaded, it speaks in a drive, not in a replay, not when it is off, and that is remembered', loaded === events.length && a > 1 && w === 0 && b === 0 && hush && again.coDriver === false && /coDriver/.test(kept['peregrine.sound']), `${loaded} loaded, ${a} calls, ${w} in a replay, ${b} when off`);
}
process.exit(bad ? 1 : 0);
