// The game's sound, browser side: starts it at the first key or click (browsers allow no sound before that), sends the
// audio thread what the car and the world are doing once a frame, and keeps the volume. Every sound is made while
// you drive (SOUND_NOTES.md), only the crash is recorded (files/crash/). A car's own voice is its file's `sound`.
import { makePlaces, makeHearing, hearStep, hear } from './signals.js';
import { makeAround } from './around.js';
import { createCoDriver } from '../codriver.js';

const KEY = 'peregrine.sound';
// a car's voice: its own `sound`, with the revs its physics runs to
export const voiceOf = (spec) => ({ idle: spec.idleRpm, redline: spec.redline, ...structuredClone(spec.sound || {}) });
// world(): what signals.js hear() calls env; land: what stands along the lap (around.js makeAround); note(text): a word on the screen
export function createSound({ car, spec, track, state, way = null, land = {}, world, note = () => {}, params = new URLSearchParams() }) {
  const places = makePlaces(track, way), around = makeAround(track, way, land), seed = Math.floor(Math.random() * 1e6); let ears = makeHearing(spec), voice = { ...voiceOf(spec), seed };      // (seed: other birds, other voices, every time you play)
  const rumble = () => { if (params.get('rumble') === 'on' && voice.rumble) voice.cylinders = voice.cylinders.map((c, i) => ({ ...c, pipe: voice.rumble[i] })); }; rumble();
  let volume = 0.9, muted = false, talk = true, mate = null, quiet = 0, low = 1;             // (talk: the co-driver speaks; mate: which words, and when, codriver.js)
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { volume = Math.max(0, Math.min(1, +s.volume)); muted = !!s.muted; talk = s.coDriver !== false; } } catch (e) { /* storage blocked */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ volume, muted, coDriver: talk })); } catch (e) { /* storage blocked */ } };
  let ctx = null, node = null, tried = false, far = false, seen = false;

  async function begin() {
    if (tried) { if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    tried = true;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      if (!ctx.audioWorklet) throw new Error('this address is not one the browser allows sound code on (use localhost or https)');
      await ctx.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
      turnOver();
      if (ctx.state === 'suspended') await ctx.resume();
      tapes().then(calls);
    } catch (err) { console.warn('No sound:', err); note(`no sound: ${err.message || err}`); }
  }
  // this car's own engine, for as long as it is driven
  function turnOver() {
      const mine = node = new AudioWorkletNode(ctx, 'peregrine-sound', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { spec: voice } });
      node.onprocessorerror = () => { note('sound stopped: something went wrong in it'); if (node === mine) node = null; };
      node.connect(ctx.destination);
      // standing still, the starter turns the engine over first; already moving, it simply runs
      node.port.postMessage({ volume: volume * volume, on: muted ? 0 : 1, rpm: car.rpm, events: [{ type: Math.abs(car.vx) < 1 ? 'start' : 'running' }] });
  }
  // the real recordings (sound/files/list.json): the crash's, { "slot": "crash", "as": "heavy", "file": "crash/heavy1.wav" }, and a place's, if there is one, { "slot": "forest", "file": "forest.ogg", "gain": 1 }
  async function tapes() {
    let list = []; try { const r = await fetch(new URL('./files/list.json', import.meta.url)); if (r.ok) list = await r.json(); } catch (e) { /* none */ }
    await Promise.all(list.map(one));
  }
  // the co-driver's recordings: a folder with a voice.json in it (SOUND_NOTES.md: how to put in your own)
  async function calls() {
    try {
      const dir = './files/codriver/', r = await fetch(new URL(dir + 'voice.json', import.meta.url)); if (!r.ok) return; const V = await r.json(), long = {};
      await Promise.all(Object.entries(V.clips).flatMap(([as, files]) => files.map(async (f) => { const s = await one({ slot: 'codriver', as, file: 'codriver/' + f }); if (s) long[as] = Math.max(long[as] || 0, s); })));
      if (Object.keys(long).length) mate = createCoDriver(track, long);
    } catch (e) { console.warn('no co-driver:', e.message || e); }
  }
  // -> how long it is (s)
  async function one(t) { try {
      const r = await fetch(new URL('./files/' + t.file, import.meta.url)); if (!r.ok) throw new Error(`not found (${r.status})`);
      const b = await ctx.decodeAudioData(await r.arrayBuffer()), data = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c).slice());
      if (node) node.port.postMessage({ events: [{ type: 'tape', slot: t.slot, as: t.as, gain: t.gain ?? 1, rate: b.sampleRate, data }] }, data.map((d) => d.buffer));
      return b.duration;
    } catch (e) { console.warn(`sound file ${t.file}:`, e.message || e); return 0; } }   // (the made sound carries on without it)
  for (const e of ['keydown', 'pointerdown', 'touchstart']) addEventListener(e, begin, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });

  return {
    // another car (main.js takeCar)
    change(s) { ears = makeHearing(s); voice = { ...voiceOf(s), seed }; rumble(); if (!node) return; node.onprocessorerror = null; node.port.postMessage({ on: 0 }); node.disconnect(); node = null; mate = null; turnOver(); tapes().then(calls); },
    wake: begin,                                                        // a first key that the menu took for itself
    step(dt) { hearStep(ears, car, state, dt); },                       // after each physics step
    frame(input, dt) {                                                  // once a picture
      const env = world(), p = hear(ears, car, state, input || {}, { track, places, around, ...env }, Math.max(1e-3, dt));
      if (!node) return; if (env.away || far) p.away = env.away || null; far = !!env.away; if (env.watching && !seen) (p.events ||= []).push({ type: 'hush' }); seen = !!env.watching;      // (a replay: from the roadside, and nobody reads the road out)
      // the co-driver: only in a drive of your own, not on the lap that measures the game nor while you watch one again
      if (mate && talk && performance.now() > quiet && !env.onRails && !env.watching && state.loc && !state.loc.away) {
        const c = Math.cos(car.yaw), s = Math.sin(car.yaw), words = mate.step(state.loc.s, (car.vx * c - car.vy * s) * state.loc.tx + (car.vx * s + car.vy * c) * state.loc.ty, dt);
        if (words) (p.events ||= []).push({ type: 'say', words });
      }
      low += ((performance.now() < quiet ? 0.42 : 1) - low) * Math.min(1, dt * 5); if (low > 0.995) low = 1; p.volume = volume * volume * low; p.on = muted ? 0 : 1;      // (somebody speaks: the engine steps back)
      node.port.postMessage(p);
    },
    louder(by) { volume = Math.max(0, Math.min(1, Math.round((volume + by) * 10) / 10)); if (by > 0) muted = false; save(); note(`sound ${Math.round(volume * 100)}%${muted ? ' (off)' : ''}`); },
    mute() { muted = !muted; save(); note(muted ? 'sound off' : `sound on, ${Math.round(volume * 100)}%`); },
    // the co-driver on or off (Settings, Sound)
    get coDriver() { return talk; }, set coDriver(on) { talk = !!on; if (mate) mate.hush(); if (!talk && node) node.port.postMessage({ events: [{ type: 'hush' }] }); save(); },
    // a few soft notes for what a mission says (missions.js): 'aboard', 'paid', 'late'; and for the story: 'phone', 'tape', 'radio'. Two sine tones each, straight to the speakers, well under the engine
    // still: in a menu, where the game's own sound stands still: the notes get a way out of their own for a moment
    chime(kind, still = false) {
      if (still && ctx && !muted && ctx.state !== 'running') { const quiet = ctx; try { ctx = new AudioContext(); const own = ctx; setTimeout(() => own.close(), 1500); this.chime(kind); } catch (e) { /* no second one: silent */ } ctx = quiet; return; }
      if (!ctx || ctx.state !== 'running' || muted) return; const notes = { aboard: [[659, 0], [880, 0.13]], paid: [[659, 0], [880, 0.11], [1109, 0.22], [1319, 0.33]], late: [[440, 0], [330, 0.2]], phone: [0, 0.09, 0.18, 0.27, 0.36, 0.45, 1.1, 1.19, 1.28, 1.37, 1.46, 1.55].map((t, i) => [i % 2 ? 1397 : 1175, t]), tape: [[196, 0], [147, 0.05]], radio: [[988, 0], [784, 0.12], [988, 0.24]] }[kind] || [], t0 = ctx.currentTime + 0.02;
      for (const [f, at] of notes) for (const [k, a] of [[1, 0.075], [2, 0.022]]) { const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + at; o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * volume * volume, t + 0.012); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.55); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.6); }
    },
    // somebody else speaks for s seconds (his voice on a tape, story/play.js): the co-driver is quiet meanwhile, and the car softer
    rest(s) { quiet = performance.now() + 1000 * s; if (mate) mate.hush(); if (node) node.port.postMessage({ events: [{ type: 'hush' }] }); },
    get ears() { return ears; }, get ctx() { return ctx; }, get muted() { return muted; }, get volume() { return volume; },
  };
}
