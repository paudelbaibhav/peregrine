// What the driver's hands do, as sound: the horn, the turn signal's relay, stalks, switches and buttons, the wipers, the handbrake,
// window motors. Heard from the seat; from outside only the horn is (and the wipers, faintly). Read from the cabin (carlive.js): readControls
// below is the one place that knows its names.
import { Rnd, Pole, Svf, Modes, TAU, clamp } from './kit.js';

// small knocks: modes [Hz, s, strength], noise [Hz, width, how fast it dies 1/s, strength]
export const CLICKS = {
  tick: { modes: [[1850, 0.007, 0.8], [3250, 0.005, 0.6], [620, 0.010, 0.35]], noise: [3000, 0.8, 1100, 0.35] },      // the relay closes ...
  tock: { modes: [[1420, 0.008, 0.8], [2500, 0.005, 0.5], [510, 0.011, 0.4]], noise: [2300, 0.8, 1000, 0.30] },       // ... and lets go, a little lower
  stalk: { modes: [[390, 0.020, 1], [1080, 0.012, 0.7], [2450, 0.007, 0.4]], noise: [1700, 0.7, 600, 0.35] },          // a stalk into its notch
  button: { modes: [[760, 0.010, 0.8], [1900, 0.007, 0.6], [3900, 0.004, 0.3]], noise: [2600, 0.7, 900, 0.35] },
  pawl: { modes: [[980, 0.014, 0.8], [1720, 0.012, 0.8], [3100, 0.008, 0.5]], noise: [2400, 0.8, 700, 0.3] },          // the handbrake's ratchet, a tooth at a time
  drop: { modes: [[180, 0.045, 1], [420, 0.030, 0.7], [1250, 0.014, 0.4]], noise: [900, 0.7, 220, 0.5] },              // the lever let down
  thunk: { modes: [[125, 0.040, 1], [310, 0.028, 0.6], [830, 0.012, 0.25]], noise: [600, 0.7, 260, 0.35] },            // a wiper turning round, a window reaching its end
};
// the horn: two discs a third apart, as nearly every car since the 1970s carries [the pair 415 and 510 Hz is the usual one: textbook, not measured on this car].
// Each is a steel membrane slammed against its magnet hundreds of times a second: a row of snaps, ringing in the disc round 2 to 3.5 kHz
export const HORN = [415, 511];

export class Controls {
  constructor(sr, seed = 83) {
    this.sr = sr; this.r = new Rnd(seed); this.q = new Rnd(seed + 2); this.v = [];
    this.h = HORN.map((f, k) => ({ f, ph: 0, a: 0, j: 0, r1: new Svf(sr, 2150 + 350 * k, 4), r2: new Svf(sr, 3250 + 280 * k, 5), lo: new Svf(sr, f * 1.5, 0.8) }));
    this.horn = 0; this.hornOut = 0; this.blades = new Svf(sr, 1500, 0.8); this.bladeLo = new Svf(sr, 420, 0.9); this.wv = 0; this.wet = 0; this.wp = 0;
    this.pump = 0; this.puP = 0; this.jet = new Svf(sr, 3600, 0.6); this.win = 0; this.winP = 0; this.winLp = new Pole(sr, 900); this.left = 0; this.right = 0; this.outside = 0; this.count = {};
  }
  click(kind, times, g, pan = 0) {
    const K = CLICKS[kind]; if (!K) return; g *= 0.65; if (this.v.length > 9) this.v.shift(); const b = this.q.pick(0.97, 1.03);
    this.v.push({ m: new Modes(this.sr, K.modes.map(([f, t, a]) => [f * b, t, a])), n: new Svf(this.sr, K.noise[0], K.noise[1]), de: 1 - K.noise[2] / this.sr, na: K.noise[3], times, k: 0, t: 0, e: 0, len: times[times.length - 1][0] + 0.12, l: g * (1 - pan), r: g * (1 + pan) });
    this.count[kind] = (this.count[kind] || 0) + 1;
  }
  // e: { what, a }
  event(e) {
    const one = [[0, e.a ?? 1]];
    if (e.what === 'tick' || e.what === 'tock') this.click(e.what, one, 0.15, -0.12);
    else if (e.what === 'stalk') this.click('stalk', [[0, 0.8], [0.022, 0.35]], 0.2, e.side ?? -0.3);
    else if (e.what === 'button') this.click('button', [[0, 0.8], [this.q.pick(0.07, 0.11), 0.45]], 0.17, e.side ?? 0.2);
    else if (e.what === 'handUp') this.click('pawl', Array.from({ length: 6 }, (_, k) => [k * 0.033 * (1 + 0.1 * k), 0.55 + 0.08 * k]), 0.2, 0.2);
    else if (e.what === 'handDown') { this.click('button', one, 0.12, 0.2); this.click('drop', [[0.05, 0.9]], 0.24, 0.2); }
    else if (e.what === 'thunk') this.click('thunk', one, 0.2, e.side ?? 0);
  }
  // s: { horn 0/1, wipe: how fast the blades go (sweeps a second, signed), wet 0..1 (the glass), window 0/1 }
  block(n, s) { const dt = n / this.sr; this.horn = s.horn ? 1 : 0; this.wv += (Math.min(3, Math.abs(s.wipe || 0)) - this.wv) * Math.min(1, dt * 40); this.wet = s.wet || 0; this.pump += ((s.pump ? 1 : 0) - this.pump) * Math.min(1, dt * 22); this.win += ((s.window ? 1 : 0) - this.win) * Math.min(1, dt * 18);
    this.blades.set(1050 + 420 * Math.min(2, this.wv), 0.8); for (const h of this.h) { if (this.q.unit() < 0.2) h.j = this.q.next() * 0.0016; } }
  sample() {
    const sr = this.sr, dt = 1 / sr; let L = 0, R = 0;
    for (let i = this.v.length - 1; i >= 0; i--) { const c = this.v[i]; let x = 0; while (c.k < c.times.length && c.times[c.k][0] <= c.t) { x = c.times[c.k++][1]; c.e = x; } c.e *= c.de; c.t += dt; const y = c.m.run(x) * 0.8 + c.n.bp(this.r.next()) * c.e * c.na; L += y * c.l; R += y * c.r; if (c.t > c.len) this.v.splice(i, 1); }
    let H = 0;
    for (const h of this.h) {
      h.a += (this.horn - h.a) * dt * (this.horn ? 85 : 60); if (!this.horn && h.a < 0.002) { h.a = 0; continue; }
      h.ph += h.f * (0.965 + 0.035 * h.a + h.j) * dt; if (h.ph > 1) h.ph -= 1;
      const o = h.ph - 0.55, x = (o < 0 ? 0.4 * Math.sin(Math.PI * h.ph / 0.55) : -Math.exp(-o * 14)) * h.a;
      H += h.lo.bp(x) * 0.55 + h.r1.bp(x) * 0.62 + h.r2.bp(x) * 0.42;
    }
    this.hornOut = H * 0.62;
    // wipers: rubber over glass, and the motor's gear behind the dash; wet glass is a soft swish, dry glass drags
    let w = 0; if (this.wv > 0.01) { const n = this.r.next(); this.wp += (92 + 26 * this.wv) * dt; if (this.wp > 1) this.wp -= 1; w = (this.blades.bp(n) * (0.075 + 0.05 * (1 - this.wet)) + this.bladeLo.bp(n) * 0.05) * this.wv + (Math.sin(TAU * this.wp) + 0.5 * Math.sin(2 * TAU * this.wp + 1)) * 0.010 * Math.min(1, this.wv * 2); }
    if (this.win > 0.01) { this.winP += (118 + 40 * this.win) * dt; if (this.winP > 1) this.winP -= 1; w += this.winLp.lp((this.winP < 0.5 ? 1 : -1) * 0.022 + this.r.next() * 0.05) * this.win; }
    // the washer: a small pump, and the jets on the glass
    if (this.pump > 0.01) { this.puP += 236 * dt; if (this.puP > 1) this.puP -= 1; const n = this.r.next(); w += (Math.sin(TAU * this.puP) * 0.016 + Math.sin(2 * TAU * this.puP) * 0.010 + this.jet.bp(n) * 0.055) * this.pump; }
    this.outside = w; this.left = L + w; this.right = R + w;
  }
}

const STALKS = ['signal', 'lights', 'beam', 'wiper', 'washer'], BUTTONS = ['hazard', 'down', 'dome', 'fog', 'dsc', 'lock', 'mode'];
// The cabin's own names turned into events and levels. c: carlive.js' cabin (any part of it may be missing); m: what it said last time
export function readControls(m, c, input, dt, ev) {
  const out = { horn: 0, wipe: 0, wet: 0, window: 0, open: 0, pump: 0 }, say = (what, more) => ev.push({ type: 'cabin', what, ...more });
  const turned = (k, v) => { const was = m[k]; m[k] = v; return was !== undefined && was !== v; };
  if (turned('hand', !!input.handbrake)) say(m.hand ? 'handUp' : 'handDown');
  if (!c) return out;
  out.horn = c.horn ? 1 : 0;
  if (turned('blink', !!c.blink)) say(m.blink ? 'tick' : 'tock');
  for (const k of STALKS) if (turned(k, c[k] ?? 0)) say('stalk', { side: k === 'wiper' || k === 'washer' ? 0.3 : -0.3 });
  for (const k of BUTTONS) if (turned(k, c[k] ?? 0)) say('button');
  // the blades: how fast they sweep, and a knock where they turn round
  if (typeof c.wipe === 'number') { const v = (c.wipe - (m.wipe ?? c.wipe)) / Math.max(dt, 1e-3); m.wipe = c.wipe; out.wipe = v / 2.4; if (Math.abs(v) > 0.05) { if (m.way && Math.sign(v) !== m.way) say('thunk', { a: 0.6 }); m.way = Math.sign(v); } }
  if (turned('motor', !!c.window) && !m.motor) say('thunk', { a: 0.45, side: -0.2 });      // (the glass reaches its end)
  out.pump = c.washer ? 1 : 0; out.window = c.window ? 1 : 0; out.open = clamp(c.wound || 0, 0, 1);      // (open: how far the front windows are down) out.wet = c.wet || 0;
  return out;
}
