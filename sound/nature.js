// The world's own sound: wind, trees, the river and the waterfall, birds, the temple bell, prayer flags, insects, a plane
// far up. All made here; each has a place, so it gets louder as you come near and moves across as you turn.
//
// Quiet matters as much: on the summit there is almost nothing but the wind, and now and then the world holds its
// breath for a while (hush), so a single bird far away is an event.
import { Rnd, Pole, Svf, Modes, Turns, TAU, clamp, mix } from './kit.js';

// ---------------------------------------------------------------- birds
// Each call is a few notes: at (s), dur (s), f: pitch along the note (Hz, evenly spaced points), a: loudness,
// trill: [times a second, share of the pitch], h: strength of the 2nd and 3rd overtones, rough: 0 clear .. 1 hoarse.
// The species are ones of the Kathmandu valley and the Helambu hills; the shapes follow how field guides describe
// their calls [my own shapes, not measured from recordings].
export const BIRDS = {
  sparrow: (r) => Array.from({ length: 2 + (r.unit() * 5 | 0) }, (_, k) => ({ at: k * r.pick(0.17, 0.30), dur: r.pick(0.045, 0.09), f: [r.pick(3300, 3900), r.pick(4600, 5400), r.pick(2900, 3500)], a: r.pick(0.4, 0.9), h: [0.25, 0.08] })),
  bulbul: (r) => { const b = r.pick(0.93, 1.07); return [[1900, 2350, 2100], [2500, 2900, 2300], [2050, 1750, 1900], [2400, 2000, 1700]].slice(0, 3 + (r.unit() * 2 | 0)).map((f, k) => ({ at: k * 0.17 + r.pick(0, 0.02), dur: 0.13, f: f.map((x) => x * b), a: 0.8, h: [0.18, 0.05] })); },
  myna: (r) => Array.from({ length: 4 + (r.unit() * 4 | 0) }, (_, k) => { const f = r.pick(1300, 3100); return { at: k * 0.19, dur: r.pick(0.07, 0.15), f: [f, f * r.pick(0.7, 1.4)], a: r.pick(0.5, 0.9), h: [0.5, 0.3], rough: r.unit() < 0.35 ? 0.5 : 0.05 }; }),
  crow: (r) => { const f = r.pick(430, 520); return Array.from({ length: 1 + (r.unit() * 4 | 0) }, (_, k) => ({ at: k * 0.52, dur: 0.30, f: [f * 0.92, f * 1.08, f * 0.86], a: 0.6, h: [1.1, 1.3], rough: 0.75 })); },
  // the great barbet's wail, the sound of these hills: a rising "pee-aoh", over and over, carried across a valley
  barbet: (r) => { const f = r.pick(1050, 1220), n = 5 + (r.unit() * 6 | 0); return Array.from({ length: n }, (_, k) => ({ at: k * 0.98, dur: 0.52, f: [f * 0.92, f * 1.32, f * 1.18, f * 0.98], a: 0.6 + 0.4 * Math.min(1, k / 3), h: [0.12, 0.03] })); },
  kite: (r) => { const f = r.pick(2500, 2900); return [{ at: 0, dur: 0.38, f: [f * 0.9, f * 1.12, f * 1.05], a: 0.8, h: [0.15, 0.04] }, { at: 0.40, dur: 0.95, f: [f * 1.08, f * 0.98, f * 0.82], a: 0.8, trill: [15, 0.055], h: [0.15, 0.04] }]; },
  // the blue whistling thrush sings beside mountain streams, high and sweet enough to be heard over them
  thrush: (r) => Array.from({ length: 5 + (r.unit() * 6 | 0) }, (_, k) => { const f = r.pick(2300, 4600); return { at: k * r.pick(0.24, 0.34), dur: r.pick(0.12, 0.26), f: [f, f * r.pick(0.8, 1.2), f * r.pick(0.8, 1.15)], a: r.pick(0.4, 0.9), h: [0.05, 0.01] }; }),
  coo: (r) => { const f = r.pick(285, 335); return [{ at: 0, dur: 0.34, f: [f, f * 1.12], a: 0.6, h: [0.25, 0.08], trill: [22, 0.03] }, { at: 0.42, dur: 0.75, f: [f * 1.05, f * 1.3, f * 0.95], a: 0.9, h: [0.25, 0.08], trill: [22, 0.03] }]; },
  tit: (r) => { const f = r.pick(4300, 5200); return Array.from({ length: 4 + (r.unit() * 5 | 0) }, (_, k) => ({ at: k * 0.2, dur: 0.085, f: k & 1 ? [f * 0.78, f * 0.76] : [f, f * 0.98], a: 0.6, h: [0.05, 0.02] })); },
  // the Indian cuckoo: four notes, which Nepalis hear as "kafal pakyo", the bayberries are ripe
  cuckoo: (r) => { const f = r.pick(690, 760), n = 1 + (r.unit() * 3 | 0), N = []; for (let k = 0; k < n; k++) [[0, 1], [0.24, 0.99], [0.50, 0.84], [0.80, 0.70]].forEach(([t, m]) => N.push({ at: k * 1.75 + t, dur: 0.18, f: [f * m * 0.97, f * m * 1.02, f * m * 0.98], a: 0.75, h: [0.10, 0.03] })); return N; },
  // laughingthrushes: a whole party setting each other off
  babbler: (r) => { let t = 0; return Array.from({ length: 12 + (r.unit() * 12 | 0) }, () => { const f = r.pick(1250, 2500), n = { at: t, dur: r.pick(0.06, 0.12), f: [f, f * r.pick(1.1, 1.5), f * 0.9], a: r.pick(0.35, 0.85), h: [0.45, 0.2], rough: r.pick(0.1, 0.5) }; t += n.dur + r.pick(0.005, 0.07); return n; }); },
  egret: (r) => { const f = r.pick(270, 340); return Array.from({ length: 1 + (r.unit() * 3 | 0) }, (_, k) => ({ at: k * 0.42, dur: 0.17, f: [f * 1.05, f, f * 0.85], a: 0.8, h: [1.2, 1.1], rough: 0.95 })); },
  // the wide land's own (Dec 25). Red-billed choughs over the dry north: a high ringing "chee-ow", two or three answering each other off the cliffs
  chough: (r) => { const f = r.pick(2500, 2950), n = 1 + (r.unit() * 3 | 0); return Array.from({ length: n }, (_, k) => ({ at: k * r.pick(0.42, 0.6), dur: 0.27, f: [f * 1.05, f * 1.22, f * 0.92, f * 0.66], a: 0.85 - 0.18 * k, h: [0.55, 0.22], rough: 0.12 })); },
  // a raven's deep, wooden croak
  raven: (r) => { const f = r.pick(235, 290); return Array.from({ length: 2 + (r.unit() * 2 | 0) }, (_, k) => ({ at: k * 0.44, dur: 0.24, f: [f * 1.06, f, f * 0.9], a: 0.85, h: [1.3, 1.2], rough: 0.62 })); },
  // a lark high over open ground: a long quick ripple with no end to it
  lark: (r) => { let t = 0; return Array.from({ length: 26 + (r.unit() * 22 | 0) }, () => { const f = r.pick(2700, 4900), n = { at: t, dur: r.pick(0.04, 0.085), f: [f, f * r.pick(0.82, 1.25)], a: r.pick(0.3, 0.7), h: [0.06, 0.02] }; t += n.dur + r.pick(0.012, 0.04); return n; }); },
  // the peacock's scream across the sal forest: "may-aw", up and long down
  peacock: (r) => { const f = r.pick(620, 700); return Array.from({ length: 2 + (r.unit() * 4 | 0) }, (_, k) => ({ at: k * 0.98, dur: 0.66, f: [f, f * 1.75, f * 1.85, f * 1.4, f * 1.02], a: 0.95, h: [0.75, 0.55], rough: 0.10 })); },
  // the red-wattled lapwing by the river: "did he do it?", sharp, over and over when it is disturbed
  lapwing: (r) => { const f = r.pick(2050, 2350), N = [], n = 1 + (r.unit() * 3 | 0); for (let k = 0; k < n; k++) [[0, 1, 0.07], [0.12, 1.18, 0.07], [0.24, 1.0, 0.07], [0.36, 1.32, 0.16]].forEach(([t, m, d]) => N.push({ at: k * 0.78 + t, dur: d, f: [f * m, f * m * 1.12, f * m * 0.96], a: 0.8, h: [0.4, 0.15], rough: 0.08 })); return N; },
  // the white-throated kingfisher: a hard rattling laugh that falls
  kingfisher: (r) => { const f = r.pick(3000, 3500); return Array.from({ length: 11 + (r.unit() * 6 | 0) }, (_, k) => ({ at: k * 0.085, dur: 0.06, f: [f * (1.1 - 0.022 * k), f * (0.86 - 0.022 * k)], a: 0.8, h: [0.4, 0.12], rough: 0.15 })); },
  // small birds scolding as they go up
  alarm: (r) => { const f = r.pick(2700, 3600); let t = 0; return Array.from({ length: 5 + (r.unit() * 6 | 0) }, () => { const n = { at: t, dur: r.pick(0.035, 0.06), f: [f * 1.2, f * r.pick(0.75, 0.95)], a: r.pick(0.5, 0.95), h: [0.35, 0.12], rough: 0.25 }; t += r.pick(0.07, 0.14); return n; }); },
};
// who calls where, and how often (weight)
export const HABITAT = {
  city: { sparrow: 5, coo: 3, myna: 2, crow: 2.2, bulbul: 1 },
  river: { thrush: 4, bulbul: 2, tit: 1, kite: 0.6 },
  forest: { barbet: 2.2, tit: 2.6, bulbul: 2.3, thrush: 0.8, cuckoo: 1.3, babbler: 1.3 },
  mountain: { kite: 1.6, barbet: 1.2, tit: 0.7, crow: 0.5, cuckoo: 0.5 },
  // the wide land (wide.js)
  hills: { barbet: 1.8, tit: 1.8, bulbul: 1.8, cuckoo: 1.1, babbler: 1, kite: 0.8, crow: 0.8 }, tea: { bulbul: 2.6, tit: 2, cuckoo: 1.4, babbler: 1.2, barbet: 1, myna: 0.8 }, dry: { chough: 3, raven: 1, lark: 1.6, kite: 0.9, sparrow: 0.7 },
  jungle: { peacock: 1.7, barbet: 1.4, babbler: 2, myna: 1.6, coo: 1.8, cuckoo: 0.9, bulbul: 1 }, plain: { myna: 2, coo: 1.6, egret: 0.9, lark: 1.2, crow: 1, bulbul: 1.2, lapwing: 0.7 }, shore: { lapwing: 2.2, kingfisher: 1.8, egret: 1.3, kite: 0.9, myna: 0.7 },
};

class BirdVoice {
  constructor(sr, r) { this.sr = sr; this.r = r; this.on = false; this.air = new Pole(sr, 6000); this.ph = 0; }
  // far: metres. Distance takes the loudness and, first, the high tones.
  call(notes, gain, pan, far) {
    this.notes = notes; this.k = 0; this.t = 0; this.on = true; this.len = Math.max(...notes.map((n) => n.at + n.dur)) + 0.05;
    this.gl = gain * Math.cos((pan + 1) * Math.PI / 4); this.gr = gain * Math.sin((pan + 1) * Math.PI / 4);
    this.air.set(clamp(9000 - 22 * far, 1500, 9000));
  }
  sample() {
    const { notes, t, sr, r } = this; let y = 0;
    while (this.k < notes.length && t > notes[this.k].at + notes[this.k].dur) this.k++;
    const n = notes[this.k];
    if (n && t >= n.at) {
      const u = (t - n.at) / n.dur, m = (n.f.length - 1) * u, i = Math.min(n.f.length - 2, m | 0);
      let f = mix(n.f[i], n.f[i + 1], m - i); if (n.trill) f *= 1 + n.trill[1] * Math.sin(TAU * n.trill[0] * t);
      this.ph += f / sr; if (this.ph > 1) this.ph -= 1;
      const p = TAU * this.ph, env = Math.sin(Math.PI * Math.pow(u, 0.75));
      y = (Math.sin(p) + n.h[0] * Math.sin(2 * p) + n.h[1] * Math.sin(3 * p)) * env * n.a * (n.rough ? 1 - n.rough * 0.5 + n.rough * r.next() * 0.9 : 1);
      if (n.rough > 0.5) y += Math.sin(4 * p) * env * 0.7 * n.a;
    }
    this.t += 1 / sr; if (this.t > this.len) this.on = false;
    return this.air.lp(y);
  }
}

// ---------------------------------------------------------------- everything together
// a temple bell: a cast bell's partials (hum, prime, tierce, quint, nominal ...), each a slightly split pair that beats
const BELL = [[0.5, 9, 0.5], [1, 6.5, 0.9], [1.004, 6.2, 0.5], [1.19, 5, 0.7], [1.5, 3.4, 0.4], [2, 3.2, 0.9], [2.008, 3, 0.4], [2.66, 1.8, 0.4], [3.01, 1.3, 0.35], [4.1, 0.8, 0.22], [5.4, 0.5, 0.15]];
const PROP = [0, 0.7, 0.62, 0.48, 0.40, 0.28, 0.24, 0.16, 0.13];      // (the third of three blades' beat: a buzz, not a hum)
const WINGS = { pigeon: { n: 11, f: [9.5, 13], a: 1, s: 'wiN', d: 55 }, dove: { n: 13, f: [11, 14], a: 0.75, s: 'wiH', d: 48 }, myna: { n: 12, f: [14, 19], a: 0.55, s: 'wiN', d: 80 }, egret: { n: 7, f: [4, 5], a: 0.6, s: 'wiL', d: 22 } };
export class Nature {
  constructor(sr, seed = 41, turns = null) {
    this.turns = turns || new Turns(new Rnd(seed + 17)); this.own = !turns; this.blow = 0; this.blowTo = 0; this.blowT = 6;
    this.sr = sr; this.r = new Rnd(seed); this.q = new Rnd(seed + 3); this.q2 = new Rnd(seed + 8);
    const two = (mk) => [mk(), mk()];
    this.wL = two(() => new Svf(sr, 260, 0.6)); this.wM = two(() => new Svf(sr, 720, 0.6)); this.wH = two(() => new Svf(sr, 3400, 0.5));
    this.howl = [[0, 340], [1, 505]].map(([k, f]) => ({ k, f0: f, f, w: 0, s: new Svf(sr, f, 18) }));
    this.ri = two(() => new Svf(sr, 560, 0.5)); this.riH = two(() => new Svf(sr, 2300, 0.5));
    this.fa = two(() => new Svf(sr, 210, 0.45)); this.faM = two(() => new Svf(sr, 1100, 0.4));
    this.bub = Array.from({ length: 10 }, () => ({ e: 0, f: 600, ph: 0, up: 0, p: 0 }));
    this.voices = Array.from({ length: 10 }, () => new BirdVoice(sr, this.r));
    this.bell = null; this.bellT = 0; this.bellWait = 14;
    this.flN = new Svf(sr, 620, 0.8); this.flP = 0; this.fl2 = new Svf(sr, 1900, 0.8);
    this.wings = Array.from({ length: 6 }, () => ({ e: 0, t: 0, n: 0, wait: 0, pl: 0.7, pr: 0.7 })); this.wiN = new Svf(sr, 1150, 0.7); this.wiH = new Svf(sr, 2600, 0.6); this.wiL = new Svf(sr, 380, 0.7);
    this.gulp = Array.from({ length: 5 }, () => ({ e: 0, up: 0, a: 0, d: 0, p: 0 })); this.faB = new Svf(sr, 95, 0.7); this.faAir = two(() => new Pole(sr, 6000)); this.plR = 1;
    this.plP = 0; this.plLp = new Pole(sr, 850);
    this.next = 1.5; this.hush = 0; this.hushT = 25;
    this.g = {}; for (const k of ['wind', 'trees', 'high', 'stream', 'fall', 'flag', 'plane', 'calm', 'pass', 'beep']) this.g[k] = 0;
    this.pan = { stream: 0, fall: 0, plane: 0, flag: 0, pass: 0, beep: 0 }; this.paP = 0; this.paR = 1; this.paV = 0; this.bpP = 0; this.paN = new Svf(sr, 850, 0.7); this.paLo = new Pole(sr, 420); this.gust = 0; this.left = 0; this.right = 0;
    this.count = {}; this.gulps = 0;
  }
  // e: { place: 'city'|'river'|'forest'|'mountain', wind m/s, trees 0..1, high 0..1, stream 0..1, fall 0..1, flag 0..1,
  //      plane 0..1, pans { stream, fall, plane, flag }, temple 0..1 (how near the bell is), templePan, speed m/s }
  block(n, e) {
    const sr = this.sr, dt = n / sr, q = this.q, G = this.g, k = 1 - Math.exp(-dt / 0.25), kp = 1 - Math.exp(-dt / 0.08);
    // now and then everything goes still for a while
    this.hushT -= dt; if (this.hushT <= 0) { this.hush = this.hush ? 0 : 1; this.hushT = this.hush ? q.pick(9, 20) : q.pick(35, 80); }
    G.calm += (this.hush - G.calm) * (1 - Math.exp(-dt / 2.5));
    const still = 1 - 0.65 * G.calm;
    // the wind comes in slow gusts of its own on top of the game's wind
    this.gust += (q.next() * 1.0 - this.gust) * Math.min(1, dt * 0.9);
    const w = Math.max(0, e.wind) * (1 + 0.5 * this.gust) * still, s = Math.min(1.6, w / 5);
    // wind is never a steady hiss: most of the time there is none to hear, then a gust comes through and is gone; long and strong only high up
    this.blowT -= dt; if (this.blowT <= 0) { this.blowTo = this.blowTo > 0.1 ? 0 : q.pick(0.4, 1); this.blowT = this.blowTo ? q.pick(2.5, 6) : q.pick(14, 45) / (1 + 1.5 * e.high); }
    this.blow += (this.blowTo - this.blow) * (1 - Math.exp(-dt / 1.3)); const b = this.blow;
    const to = { wind: b * (0.05 + 0.30 * e.high) * Math.pow(s, 1.25), trees: b * e.trees * 0.5 * Math.pow(s, 1.4), high: b * e.high * Math.pow(s, 1.5) * 0.7,
      stream: e.stream, fall: e.fall, flag: e.flag * Math.min(1.2, 0.25 + s), plane: e.plane };
    for (const key in to) G[key] += (to[key] - G[key]) * k;
    for (const key in this.pan) this.pan[key] += ((e.pans?.[key] || 0) - this.pan[key]) * kp;
    for (let c = 0; c < 2; c++) { this.wL[c].set(170 + 190 * s, 0.6); this.wM[c].set(520 + 380 * s, 0.6); }
    for (const h of this.howl) { h.w += (q.next() - h.w) * Math.min(1, dt * 0.7); h.f = h.f0 * (0.85 + 0.25 * s + 0.55 * h.w); h.s.set(Math.max(120, h.f), 18); }
    // someone calls: more often when it is quiet round the car (birds near a loud car fall silent)
    if (this.own) this.turns.block(dt, e.speed || 0);
    this.next -= dt * (1 - 0.55 * G.calm);
    if (this.next <= 0) { this.next = q.pick(0.5, 1) * ({ city: 14, river: 18, forest: 10, mountain: 24, hills: 14, tea: 12, dry: 26, jungle: 8, plain: 14, shore: 15 }[e.place] || 16); this.random(e.place); }
    // the bell at the temple, struck by whoever passes: one or two, then nothing for a while
    this.bellWait -= dt;
    if (e.temple > 0.02 && this.bellWait <= 0 && this.turns.ask('temple')) { this.bellWait = q.pick(80, 200); this.ring(e.temple, e.templePan || 0, q.pick(0.5, 1)); }
    this.plR += ((e.planeRate || 1) - this.plR) * kp;
    // a car of the traffic going by: quick to come and go, so not on the slow ease above
    { const kq = 1 - Math.exp(-dt / 0.05); G.pass += ((e.pass || 0) - G.pass) * kq; G.beep += ((e.beep || 0) - G.beep) * (1 - Math.exp(-dt / 0.012)); this.paR += ((e.passRate || 1) - this.paR) * kq; this.paV += ((e.passV || 0) - this.paV) * kp; this.paN.set((420 + 38 * this.paV) * this.paR, 0.6); }
    // (the fall from afar is a low roar; close by you hear the spray: G.fall is near 1 there)
    if (G.fall > 0.002) for (const p of this.faAir) p.set(900 + 9000 * Math.min(1, G.fall) ** 1.3);
  }
  random(place) {
    const H = HABITAT[place] || HABITAT.mountain, q = this.q; let sum = 0; for (const k in H) sum += H[k];
    let x = q.unit() * sum, who = null; for (const k in H) { x -= H[k]; if (x <= 0) { who = k; break; } }
    who ||= Object.keys(H)[0]; if (!this.turns.ask(who)) { this.next = q.pick(0.8, 3); return; }
    const far = who === 'barbet' || who === 'peacock' ? q.pick(90, 320) : who === 'chough' || who === 'raven' ? q.pick(40, 190) : who === 'kite' ? q.pick(70, 220) : q.pick(8, 90);
    this.bird(who, far, q.next() * 0.95);
  }
  bird(who, far, pan) {
    const v = this.voices.find((b) => !b.on); if (!v || !BIRDS[who]) return false;
    v.call(BIRDS[who](this.q), 0.42 / (1 + far / 22), pan, far); this.count[who] = (this.count[who] || 0) + 1; return true;
  }
  ring(near, pan, hard) {
    const f = 392; this.bell = new Modes(this.sr, BELL.map(([m, t, a]) => [f * m, t, a * 0.2]));
    this.bellHit = hard * 2; this.bl = near * Math.cos((pan + 1) * Math.PI / 4); this.br = near * Math.sin((pan + 1) * Math.PI / 4); this.bellT = 9;
  }
  // wings going up: a pigeon's clap a dozen times, a small bird's whirr, an egret's row the air
  flap(near, pan, kind = 'pigeon') {
    let w = this.wings.find((x) => x.n <= 0); if (!w) return;
    const K = WINGS[kind] || WINGS.pigeon; w.n = K.n + (this.q.unit() * 6 | 0); w.wait = this.q.pick(0, 0.05); w.g = near * K.a; w.s = K.s; w.d = K.d; w.pl = Math.cos((pan + 1) * Math.PI / 4); w.pr = Math.sin((pan + 1) * Math.PI / 4); w.gap = 1 / this.q.pick(K.f[0], K.f[1]);
  }
  sample() {
    const G = this.g, r = this.r, q = this.q2, sr = this.sr, dt = 1 / sr, P = this.pan;
    let L = 0, R = 0;
    for (let c = 0; c < 2; c++) {
      const n = r.next(), m = r.next();
      this.wL[c].run(n);
      let y = this.wL[c].low * G.wind * 0.55 + this.wM[c].bp(n) * (G.wind * 0.13 + G.trees * 0.20) + this.wH[c].bp(m) * G.trees * 0.16 * (1 + 0.6 * this.gust);
      const h = this.howl[c]; y += h.s.bp(n) * G.high * 0.8;
      if (G.stream > 0.002) { const g = G.stream * (1 + (c ? 1 : -1) * 0.7 * P.stream); y += (this.ri[c].bp(m) * 0.42 + this.riH[c].bp(n) * 0.20) * g; }
      if (G.fall > 0.002) { const g = G.fall * (1 + (c ? 1 : -1) * 0.7 * P.fall); this.fa[c].run(m); const h = this.faM[c].bp(m) * 0.62 + this.riH[c].high * 0.22; y += (this.fa[c].low * 0.72 + this.faAir[c].lp(h * (0.8 + this.gulps * 0.5))) * g; }
      if (c) R += y; else L += y;
    }
    // a fall never comes down evenly: lumps of water land one after another, each a soft blow in the pool
    if (G.fall > 0.002) {
      if (q.unit() < 9 * dt) { const b = this.gulp[(q.unit() * 5) | 0]; b.up = 1; b.a = q.pick(0.25, 1); b.d = q.pick(6, 20); b.p = q.next() * 0.5; }
      let s = 0; const n = this.faB.bp(r.next());
      for (const b of this.gulp) { if (b.up) { b.e += (b.a - b.e) * 70 * dt; if (b.e > b.a * 0.9) b.up = 0; } else b.e *= 1 - b.d * dt; if (b.e < 0.002) continue; s += b.e; const y = n * b.e * G.fall * 0.75, p = clamp(b.p + P.fall, -1, 1); L += y * (1 - p); R += y * (1 + p); }
      this.gulps += (Math.min(1.6, s) - this.gulps) * 60 * dt;
    }
    // bubbles: each one rings at a pitch set by its size and rises as it nears the surface (Minnaert)
    if (G.stream > 0.01) {
      if (q.unit() < 130 / sr) { const b = this.bub[(q.unit() * 10) | 0]; b.e = q.pick(0.15, 1); b.f = 420 * Math.pow(5.5, q.unit()); b.up = q.pick(0.5, 3.5); b.p = clamp(P.stream + q.next() * 0.5, -1, 1); b.ph = 0; }
      for (const b of this.bub) {
        if (b.e < 0.003) continue;
        b.f *= 1 + b.up * dt; b.ph += b.f * dt; b.e *= 1 - (18 + 0.028 * b.f) * dt;
        const y = Math.sin(TAU * b.ph) * b.e * G.stream * 0.085; L += y * (1 - b.p); R += y * (1 + b.p);
      }
    }
    for (const v of this.voices) if (v.on) { const y = v.sample(); L += y * v.gl; R += y * v.gr; }
    if (this.bellT > 0) { const y = this.bell.run(this.bellHit) * 0.30; this.bellHit = 0; this.bellT -= dt; L += y * this.bl; R += y * this.br; }
    if (G.flag > 0.004) {
      this.flP += dt * (8.5 + 5 * this.gust); const n = r.next(), a = Math.pow(Math.abs(Math.sin(Math.PI * this.flP)), 6) + 0.5 * Math.pow(Math.abs(Math.sin(2.7 * this.flP + 1)), 8);
      const y = (this.flN.bp(n) * 0.5 + this.fl2.bp(n) * 0.25) * a * G.flag * 0.5; L += y * (1 - P.flag); R += y * (1 + P.flag);
    }
    for (const w of this.wings) {
      if (w.n <= 0 && w.e < 0.002) continue;
      w.wait -= dt; if (w.n > 0 && w.wait <= 0) { w.e = 0.35 + 0.65 * Math.min(1, w.n / 8); w.n--; w.wait = w.gap * q.pick(0.92, 1.08); }
      w.e *= 1 - w.d * dt; const y = this[w.s].bp(r.next()) * w.e * w.g * 0.6; L += y * w.pl; R += y * w.pr;
    }
    if (G.plane > 0.002) {   // two propellers, never quite together
      this.plP += dt * this.plR; let y = 0; for (let h = 1; h <= 8; h++) y += (Math.sin(TAU * 83 * h * this.plP) + Math.sin(TAU * 84.3 * h * this.plP + h)) * PROP[h];
      y = this.plLp.lp(y * 0.085 + r.next() * 0.15) * G.plane; L += y * (1 - 0.6 * P.plane); R += y * (1 + 0.6 * P.plane);
    }
    if (G.pass > 0.002) {     // tyres on the road, and a small engine under them
      this.paP += dt * this.paR * (34 + 2.6 * this.paV); const p = TAU * this.paP; let y = Math.sin(p) + 0.7 * Math.sin(2 * p + 0.6) + 0.35 * Math.sin(3 * p) + 0.3 * Math.sin(4 * p + 1.1);
      y = this.paLo.lp(y) * 0.10 + this.paN.bp(r.next()) * (0.25 + 0.05 * this.paV); y *= G.pass * 0.5; L += y * (1 - 0.75 * P.pass); R += y * (1 + 0.75 * P.pass);
    }
    if (G.beep > 0.002) { this.bpP += dt * this.paR; let y = 0; for (const f of [392, 494]) for (let h = 1; h <= 6; h++) y += Math.sin(TAU * f * h * this.bpP + h) / (0.8 + 0.5 * h); y *= 0.045 * G.beep; L += y * (1 - 0.5 * P.beep); R += y * (1 + 0.5 * P.beep); }
    this.left = L; this.right = R;
  }
}
