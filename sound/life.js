// The life of the place, beside the wind, water and birds of nature.js: the market and its cloth, people talking, kitchens and tea
// shops, farm animals, goat bells on the hill, the water mill, the chorten's wind bell, cicadas in the jungle, stones coming down a
// rock face, leaves the car stirs, fruit on the road, the wash the car leaves in the river, and what rushes past the car's side.
// All made here from noise, buzz and ringing bodies: no recording, no words anybody could know, nothing that comes round again.
//
// Levels and sides come from around.js. A sound with a level of 0 costs nothing.
import { Rnd, Pole, Svf, Modes, Turns, TAU, clamp, mix } from './kit.js';

// ---------------------------------------------------------------- throats: people and animals
// A buzz (the vocal folds) through three resonances (the mouth). A note: at, dur (s), f: pitch along it (Hz), F: the resonances
// along it, a: loudness, br: breath in it, am: [times a second, depth] (a goat's tremble)
const VOWELS = [[730, 1150, 2500], [560, 1750, 2500], [320, 2200, 2900], [480, 920, 2400], [350, 800, 2300], [620, 1250, 2450]];
export const THROATS = {
  goat: (r) => { const f = r.pick(330, 500); return Array.from({ length: r.unit() < 0.35 ? 2 : 1 }, (_, k) => ({ at: k * 1.15, dur: r.pick(0.55, 0.95), f: [f * 0.96, f * 1.05, f, f * 0.86], F: [[780, 1500, 2700], [640, 1420, 2600]], a: 0.8, br: 0.3, am: [r.pick(8.5, 11), 0.8] })); },
  cow: (r) => { const f = r.pick(88, 118); return [{ at: 0, dur: r.pick(1.3, 2.1), f: [f, f * 1.35, f * 1.45, f * 1.25, f * 0.9], F: [[330, 780, 2200], [620, 1050, 2400], [430, 860, 2250]], a: 1, br: 0.15 }]; },
  dog: (r) => { const f = r.pick(330, 460); let t = 0; return Array.from({ length: 2 + (r.unit() * 4 | 0) }, () => { const n = { at: t, dur: r.pick(0.12, 0.18), f: [f, f * 1.55, f * 0.8], F: [[680, 1300, 2700], [480, 1000, 2400]], a: r.pick(0.7, 1), br: 0.7 }; t += r.pick(0.3, 0.62); return n; }); },
  rooster: (r) => { const f = r.pick(560, 660), n = (at, dur, p) => ({ at, dur, f: p.map((x) => x * f), F: [[950, 1800, 3100], [820, 1500, 2900]], a: 0.9, br: 0.22 }); return [n(0, 0.16, [0.85, 1.05]), n(0.25, 0.13, [1.05, 1.15]), n(0.46, 0.3, [1.2, 1.45, 1.3]), n(0.84, r.pick(0.9, 1.3), [1.25, 1.35, 1.2, 0.8])]; },
  hen: (r) => { const f = r.pick(400, 520); let t = 0; const N = Array.from({ length: 3 + (r.unit() * 6 | 0) }, () => { const n = { at: t, dur: r.pick(0.05, 0.09), f: [f, f * 1.25, f * 0.85], F: [[900, 1700, 2900]], a: r.pick(0.4, 0.8), br: 0.4 }; t += r.pick(0.17, 0.5); return n; }); if (r.unit() < 0.4) N.push({ at: t, dur: 0.4, f: [f, f * 1.7, f * 1.3], F: [[900, 1700, 2900]], a: 0.8, br: 0.35 }); return N; },
  // somebody talking: syllables with the pitch and the pace of speech, and no language at all
  talk: (r) => { const f = r.unit() < 0.5 ? r.pick(98, 145) : r.pick(170, 235), long = 4 + (r.unit() * 11 | 0); let t = 0; return Array.from({ length: long }, (_, k) => { const V = VOWELS[(r.unit() * 6) | 0], W = VOWELS[(r.unit() * 6) | 0], d = r.pick(0.09, 0.2) * (k === long - 1 ? 1.7 : 1), p = f * (1.12 - 0.22 * k / long) * r.pick(0.92, 1.1), n = { at: t, dur: d, f: [p, p * r.pick(0.93, 1.1)], F: [V, V.map((x, i) => x + (W[i] - x) * 0.4)], a: r.pick(0.45, 1), br: 0.2 }; t += d + (r.unit() < 0.16 ? r.pick(0.12, 0.4) : r.pick(0.01, 0.05)); return n; }); },
  // a seller's call across the market: two or three long notes that rise and fall
  seller: (r) => { const f = r.pick(190, 300); let t = 0; return Array.from({ length: 2 + (r.unit() * 2 | 0) }, (_, k) => { const d = r.pick(0.3, 0.75), p = f * [1, 1.26, 1.12, 0.94][k], V = VOWELS[[0, 3, 5, 0][k]], n = { at: t, dur: d, f: [p * 0.94, p * 1.04, p, p * 0.88], F: [V], a: 0.95, br: 0.16 }; t += d + r.pick(0.03, 0.14); return n; }); },
};
class Throat {
  constructor(sr, r) { this.sr = sr; this.r = r; this.on = false; this.F = [0, 1, 2].map(() => new Svf(sr, 800, 7)); this.air = new Pole(sr, 4000); this.ph = 0; this.c = 0; }
  call(notes, gain, pan, far) {
    this.notes = notes; this.k = 0; this.t = 0; this.c = 0; this.on = true; this.len = Math.max(...notes.map((n) => n.at + n.dur)) + 0.08;
    this.gl = gain * Math.cos((pan + 1) * Math.PI / 4); this.gr = gain * Math.sin((pan + 1) * Math.PI / 4); this.air.set(clamp(5200 - 26 * far, 700, 5200));
  }
  sample() {
    const { notes, t, sr } = this; let x = 0;
    while (this.k < notes.length && t > notes[this.k].at + notes[this.k].dur) this.k++;
    const n = notes[this.k];
    if (n && t >= n.at) {
      const s = t - n.at, u = s / n.dur, m = (n.f.length - 1) * u, i = Math.min(n.f.length - 2, m | 0), f = mix(n.f[i], n.f[i + 1], m - i) * (1 + this.jit);
      if (this.c-- <= 0) {
        this.c = 48; this.jit = this.r.next() * 0.012; const L = n.F, q = (L.length - 1) * u, j = Math.min(Math.max(0, L.length - 2), q | 0), A = L[j], B = L[Math.min(L.length - 1, j + 1)];
        for (let e = 0; e < 3; e++) this.F[e].set(mix(A[e], B[e], q - j), [6, 9, 10][e]);
      }
      this.ph += f / sr; if (this.ph > 1) this.ph -= 1;
      const o = this.ph - 0.6, d = o < 0 ? 0.30 * Math.sin(Math.PI * this.ph / 0.6) : -0.95 * Math.exp(-o * 11);     // (the folds open softly and snap shut: the snap is what the mouth rings with)
      let env = Math.min(1, s / 0.025, (n.dur - s) / 0.04) * n.a; if (n.am) env *= 1 - n.am[1] * (0.5 - 0.5 * Math.cos(TAU * n.am[0] * s));
      x = (d + this.r.next() * n.br * 0.5) * env;
    } else this.c = 0;
    this.t += 1 / sr; if (this.t > this.len) this.on = false;
    return 2.3 * this.air.lp(this.F[0].bp(x) * 0.9 + this.F[1].bp(x) * 0.8 + this.F[2].bp(x) * 0.6);
  }
}
Throat.prototype.jit = 0;

// ---------------------------------------------------------------- knocks: things that are struck
// modes: [Hz, s to die away, strength]; noise: [Hz, width, how fast it dies (1/s), strength]
export const KNOCKS = {
  fruit: { modes: [[135, 0.06, 1], [290, 0.04, 0.7], [610, 0.018, 0.35]], noise: [700, 0.7, 160, 0.35] },              // an apple on stone: round and dull
  juice: { modes: [[95, 0.05, 0.6]], noise: [1500, 0.5, 55, 0.7] },                                                         // one that meets the car
  bell: { modes: [[690, 0.30, 0.8], [1085, 0.22, 0.9], [1770, 0.16, 0.6], [2640, 0.10, 0.4], [3900, 0.05, 0.25]], noise: [2400, 0.8, 500, 0.12] },   // a goat's: folded iron, not cast
  cowbell: { modes: [[410, 0.36, 1], [655, 0.26, 0.8], [1120, 0.18, 0.5], [1890, 0.10, 0.3]], noise: [1600, 0.8, 400, 0.12] },
  chime: { modes: [[1480, 2.4, 0.7], [1486, 2.2, 0.4], [3010, 1.5, 0.4], [4930, 0.8, 0.22], [7100, 0.4, 0.1]], noise: [5000, 0.7, 700, 0.05] },     // the small bell under a chorten's spire
  clink: { modes: [[2950, 0.12, 0.6], [4620, 0.09, 0.5], [7300, 0.06, 0.3]], noise: [5200, 0.7, 700, 0.12] },           // tea glasses
  clay: { modes: [[390, 0.05, 0.9], [820, 0.035, 0.6], [1510, 0.02, 0.35]], noise: [1200, 0.7, 300, 0.3] },
  pan: { modes: [[930, 0.16, 0.5], [1720, 0.13, 0.5], [2880, 0.09, 0.35]], noise: [3000, 0.7, 350, 0.2] },
  stone: { modes: [[880, 0.022, 0.6], [1740, 0.016, 0.8], [3150, 0.011, 0.5]], noise: [2300, 0.6, 330, 0.55] },
  beak: { modes: [[860, 0.028, 1], [1420, 0.022, 0.7], [2300, 0.014, 0.4]], noise: [1800, 0.8, 600, 0.25] },              // a woodpecker on a dry trunk
  wood: { modes: [[205, 0.07, 1], [372, 0.055, 0.7], [690, 0.035, 0.4]], noise: [900, 0.7, 220, 0.25] },
  creak: { modes: [[285, 0.030, 0.6], [640, 0.026, 0.8], [1130, 0.018, 0.5], [1900, 0.010, 0.25]], noise: [900, 1, 900, 0.10] },
};
class Knock {
  constructor(sr, kind, times, gain, pan, far, r) {
    const K = KNOCKS[kind], b = r.pick(0.9, 1.12); this.sr = sr; this.r = r; this.m = new Modes(sr, K.modes.map(([f, t, a]) => [f * b * r.pick(0.985, 1.015), t, a]));
    this.n = new Svf(sr, K.noise[0] * b, K.noise[1]); this.de = 1 - K.noise[2] / sr; this.na = K.noise[3]; this.times = times; this.k = 0; this.t = 0; this.e = 0;
    this.len = times[times.length - 1][0] + Math.max(...K.modes.map((m) => m[1])) + 0.12; this.air = new Pole(sr, clamp(9000 - 40 * far, 900, 9000));
    this.gl = gain * Math.cos((pan + 1) * Math.PI / 4); this.gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  }
  sample() {
    let x = 0; const T = this.times; while (this.k < T.length && T[this.k][0] <= this.t) { x = T[this.k++][1]; this.e = Math.max(this.e, x); }
    this.e *= this.de; this.t += 1 / this.sr;
    return this.air.lp(this.m.run(x) * 0.8 + this.n.bp(this.r.next()) * this.e * this.na);
  }
}

// ---------------------------------------------------------------- everything together
const BEDS = ['crowd', 'cloth', 'stove', 'cups', 'clay', 'home', 'farm', 'goats', 'mill', 'shrine', 'rapid', 'wash', 'jungle', 'devil', 'stones', 'wood'];
export class Life {
  constructor(sr, seed = 67, turns = null) {
    this.turns = turns || new Turns(new Rnd(seed + 17)); this.own = !turns;
    this.sr = sr; this.r = new Rnd(seed); this.q = new Rnd(seed + 4); this.q2 = new Rnd(seed + 9);
    this.g = {}; this.p = {}; this.wait = {}; for (const k of BEDS) { this.g[k] = 0; this.p[k] = 0; this.wait[k] = this.q.pick(0.3, 4); }
    this.throats = Array.from({ length: 8 }, () => new Throat(sr, this.r)); this.knocks = [];
    const S = (f, q) => new Svf(sr, f, q);
    this.murA = S(430, 0.9); this.murB = S(980, 0.9); this.mur = [0, 0, 0]; this.murT = [0, 0, 0];
    this.clL = S(330, 0.7); this.clH = S(1350, 0.6); this.flaps = Array.from({ length: 5 }, () => ({ e: 0, up: 0, d: 0, a: 0, hi: 0, p: 0 }));
    this.siz = S(4300, 0.5); this.sizE = 0;
    this.miP = 0; this.miA = S(780, 0.6); this.miB = S(240, 0.8);
    this.ra = [S(300, 0.6), S(330, 0.6)]; this.rb = [S(1250, 0.5), S(1400, 0.5)]; this.ram = [0, 0]; this.raT = [0, 0];
    this.wa = S(620, 0.7); this.wb = S(1700, 0.6); this.waP = 0;
    this.ci = [[4650, 122], [5700, 164], [6900, 143]].map(([f, am], k) => ({ s: S(f, 9), am, ph: 0, a: 0, to: 0, wait: 8 + 27 * k, pan: [-0.6, 0.55, 0.05][k] }));
    this.dv = S(640, 0.8); this.dvH = S(2600, 0.7); this.dvP = 0;
    this.leafT = 0; this.fruitT = 0; this.fruits = 4; this.passT = 0; this.brush = { t: 9, d: 0.3, a: 0, p: 0, s: S(1350, 0.6), l: new Pole(sr, 2400) };
    this.rush = Array.from({ length: 6 }, () => ({ on: false, s: S(700, 0.7) })); this.puff = { e: 0, d: 0, up: 0, s: S(2700, 2.2) };
    this.left = 0; this.right = 0; this.count = {};
  }
  note(k) { this.count[k] = (this.count[k] || 0) + 1; }
  throat(who, gain, pan, far) { const v = this.throats.find((x) => !x.on); if (!v) return false; v.call(THROATS[who](this.q), gain, pan, far); this.note(who); return true; }
  knock(kind, times, gain, pan = 0, far = 10) { if (this.knocks.length > 15) this.knocks.shift(); this.knocks.push(new Knock(this.sr, kind, times, gain, clamp(pan, -1, 1), far, this.q)); this.note(kind); }
  // the car goes by something standing close beside it: the air between them is squeezed and let go. w: s it takes to pass
  pass(g, pan, w) { if (this.passT > 0) return; this.passT = this.q.pick(0.5, 1.4); const v = this.rush.find((x) => !x.on) || this.rush[0]; Object.assign(v, { on: true, t: -3 * w, w, g, pl: Math.cos((pan + 1) * Math.PI / 4), pr: Math.sin((pan + 1) * Math.PI / 4), f: this.q.pick(520, 820) }); this.note('pass'); }
  // the car goes through a drift of leaves under the trees: one soft brush of air, and not again for a while (around.js says where)
  leaves(n, pan = 0) { if (this.leafT > 0) return; this.leafT = this.q.pick(5, 14); this.brush.t = 0; this.brush.d = this.q.pick(0.22, 0.45); this.brush.a = this.q.pick(0.5, 1) * Math.min(1, 0.4 + n / 8); this.brush.p = pan; this.note('leaves'); }
  // fruit: v m/s down onto the ground, or into the car
  fruit(v, pan, far, car) { if (this.fruitT > 0 || this.fruits < 1) return; this.fruits--; this.fruitT = 0.09; const a = Math.min(1, v / 5), g = 0.55 / (1 + far / 9); if (car) this.knock('juice', [[0, 0.5 + 0.5 * a]], g * 1.3, pan, far); else this.knock('fruit', [[0, 0.25 + 0.75 * a]], g, pan, far); }
  // e: levels 0..1 by BEDS' names, pans { same names }, wind m/s, gust 0..1 (the car's own wake on the cloth)
  block(n, e) {
    const dt = n / this.sr, q = this.q, G = this.g, P = this.p, k = 1 - Math.exp(-dt / 0.2); let any = 0;
    for (const b of BEDS) { G[b] += ((e[b] || 0) - G[b]) * k; if (G[b] < 1e-4) G[b] = 0; any += G[b]; P[b] += ((e.pans?.[b] || 0) - P[b]) * k; }
    this.any = any > 0.002; const wind = e.wind || 0;
    if (this.own) this.turns.block(dt, e.speed || 0); this.fruitT -= dt; this.leafT -= dt; this.passT -= dt; this.fruits = Math.min(4, this.fruits + dt * 0.4); const far = (b, near) => near / Math.sqrt(Math.max(0.02, G[b]));                     // how far off a source of this level sounds
    const due = (b, lo, hi, least = 0.03) => { if (G[b] < least) return false; this.wait[b] -= dt; if (this.wait[b] > 0) return false; if (!this.turns.ask(b)) { this.wait[b] = q.pick(2, 9); return false; } this.wait[b] = q.pick(lo, hi); return true; };
    const side = (b, w = 0.35) => clamp(P[b] + q.next() * w, -1, 1);
    if (G.crowd > 0.03) {
      for (let i = 0; i < 3; i++) { if (q.unit() < dt * 5) this.murT[i] = q.unit(); this.mur[i] += (this.murT[i] - this.mur[i]) * Math.min(1, dt * 9); }
      if (due('crowd', 0.35, 1.9)) { const w = q.unit() < 0.10 && G.crowd > 0.3 ? 'seller' : 'talk', d = q.pick(6, 34); this.throat(w, (w === 'seller' ? 0.55 : 0.36) * Math.min(1, G.crowd * 1.3) / (1 + d / 14), side('crowd', 0.8), d + far('crowd', 8)); }
    }
    if (due('cups', 1.5, 6)) { const c = 1 + (q.unit() * 3 | 0), T = [[0, q.pick(0.3, 1)]]; for (let i = 1; i < c; i++) T.push([T[i - 1][0] + q.pick(0.07, 0.4), q.pick(0.2, 0.8)]); this.knock('clink', T, 0.24 * G.cups, side('cups', 0.2), far('cups', 6)); }
    if (due('stove', 2.5, 8)) { const T = []; for (let i = 0, t = 0; i < 2 + q.unit() * 4; i++) { T.push([t, q.pick(0.3, 0.9)]); t += q.pick(0.12, 0.3); } this.knock('pan', T, 0.17 * G.stove, side('stove', 0.2), far('stove', 6)); }
    if (due('clay', 1.2, 5)) { const T = []; for (let i = 0, t = 0; i < 1 + q.unit() * 4; i++) { T.push([t, q.pick(0.3, 0.9)]); t += q.pick(0.22, 0.5); } this.knock('clay', T, 0.22 * G.clay, side('clay', 0.2), far('clay', 6)); }
    // from the houses: a pressure cooker lets go, somebody calls indoors, a dog in a lane
    if (due('home', 6, 19)) { const x = q.unit(); if (x < 0.4) { this.puff.up = 1; this.puff.d = q.pick(1.2, 2.6); this.puff.a = G.home * q.pick(0.05, 0.13); this.puff.p = side('home', 0.9); this.note('cooker'); } else if (x < 0.75) { const d = q.pick(35, 110); this.throat('dog', 0.55 * G.home / (1 + d / 16), side('home', 0.9), d); } else this.throat('talk', 0.16 * G.home, side('home', 0.9), 30); }
    if (due('farm', 3.5, 12, 0.12)) { const x = q.unit(), d = far('farm', 14); if (x < 0.42) this.throat('hen', 0.42 * G.farm, side('farm'), d); else if (x < 0.60) this.throat('rooster', 0.6 * Math.sqrt(G.farm) * 0.7, side('farm'), d); else if (x < 0.78) this.throat('cow', 0.95 * G.farm, side('farm'), d); else if (x < 0.90) this.throat('dog', 0.5 * G.farm, side('farm'), d); else this.bells('cowbell', G.farm * 0.5, side('farm'), d); }
    if (due('goats', 1.6, 7)) { const d = far('goats', 12); if (q.unit() < 0.42) this.throat('goat', 0.62 * G.goats, side('goats', 0.5), d); else this.bells('bell', G.goats * 0.42, side('goats', 0.5), d); }
    if (due('shrine', 3, 11) && wind > 0.6) { const T = [[0, q.pick(0.3, 0.8)]]; for (let i = 0; i < q.unit() * 3; i++) T.push([T[i][0] + q.pick(0.15, 0.8), q.pick(0.2, 0.7)]); this.knock('chime', T, 0.20 * G.shrine, side('shrine', 0.1), far('shrine', 8)); }
    if (due('mill', 20, 50)) { this.creak(0.42 * G.mill, side('mill', 0.05), 26, 60, 0.7); this.knock('wood', [[0.8, 0.8], [1.02, 0.5]], 0.5 * G.mill, P.mill, 30); }
    // the wood itself: a woodpecker now and then, a trunk that groans when the wind leans on it
    if (due('wood', 7, 24, 0.25)) { if (q.unit() < 0.5 || wind < 1.4) { const c = 13 + (q.unit() * 9 | 0), T = []; for (let i = 0; i < c; i++) T.push([i * (0.047 - 0.0006 * i), 0.35 + 0.65 * Math.sin(Math.PI * (i + 1) / (c + 2))]); const d = q.pick(30, 120); this.knock('beak', T, 0.6 * G.wood / (1 + d / 25), q.next() * 0.9, d); } else this.creak(0.16 * G.wood * Math.min(1.4, wind / 3), q.next() * 0.8, 16, 42, 1.1); }
    // a few stones let go of the rock face and come down
    if (due('stones', 9, 34, 0.2)) this.trickle(0.36 * G.stones, side('stones', 0.15), q.pick(12, 60));
    if (G.jungle > 0.004) for (const c of this.ci) { c.wait -= dt; if (c.wait <= 0) { c.to = c.to > 0.3 ? 0 : q.pick(0.5, 1); c.wait = c.to ? q.pick(3, 7) : q.pick(35, 110); } c.a += (c.to - c.a) * Math.min(1, dt * (c.to > c.a ? 0.7 : 1.3)); }
    this.flapRate = (0.25 + 3 * (e.gust || 0)) / this.sr; this.flapA = Math.min(1.3, 0.25 + wind / 6 + 0.9 * (e.gust || 0));
    for (let c = 0; c < 2; c++) { if (q.unit() < dt * 11) this.raT[c] = q.unit(); this.ram[c] += (this.raT[c] - this.ram[c]) * Math.min(1, dt * 14); }
    for (const v of this.rush) if (v.on) v.s.set(v.f * (1 - 0.28 * Math.tanh(v.t / v.w)), 0.7);     // (coming, then going: the pitch falls)
    this.alive = this.throats.some((v) => v.on);
  }
  bells(kind, g, pan, d) { const q = this.q, T = []; for (let i = 0, t = 0; i < 2 + q.unit() * 6; i++) { T.push([t, q.pick(0.2, 0.9)]); t += q.pick(0.14, 0.55); } this.knock(kind, T, g, pan, d); }
  creak(g, pan, lo, hi, s) { const q = this.q, T = []; for (let t = 0; t < s;) { const u = t / s; T.push([t, (0.3 + 0.5 * q.unit()) * Math.sin(Math.PI * Math.min(1, u + 0.06))]); t += 1 / (lo + (hi - lo) * Math.sin(Math.PI * u * 0.7)) * q.pick(0.9, 1.12); } this.knock('creak', T, g, pan, 25); }
  trickle(g, pan, d) { const q = this.q; for (let c = 0; c < 3; c++) { const T = []; for (let i = 0, t = c * q.pick(0.05, 0.3), gap = q.pick(0.16, 0.34); i < 5 + q.unit() * 7; i++) { T.push([t, q.pick(0.25, 1) * Math.exp(-t / 1.6)]); t += gap * q.pick(0.5, 1.2); gap *= 0.93; } this.knock('stone', T, g * (1 - 0.25 * c) / (1 + d / 30), pan, d); } this.note('trickle'); }
  sample() {
    const G = this.g, P = this.p, r = this.r, q = this.q2, sr = this.sr, dt = 1 / sr; let L = 0, R = 0;
    if (this.alive) for (const v of this.throats) if (v.on) { const y = v.sample(); L += y * v.gl; R += y * v.gr; }
    for (let i = this.knocks.length - 1; i >= 0; i--) { const v = this.knocks[i], y = v.sample(); L += y * v.gl; R += y * v.gr; if (v.t > v.len) this.knocks.splice(i, 1); }
    const B = this.brush; if (B.t < B.d) { B.t += dt; const u = B.t / B.d, y = B.l.lp(B.s.bp(r.next())) * Math.sin(Math.PI * Math.sqrt(u)) ** 2 * B.a * 0.16; L += y * (1 - B.p); R += y * (1 + B.p); }
    for (const v of this.rush) if (v.on) { v.t += dt; const u = v.t / v.w, y = v.s.bp(r.next()) * v.g / (1 + u * u * 1.6) * Math.min(1, (3 - Math.abs(u)) * 2); L += y * v.pl; R += y * v.pr; if (u > 3) v.on = false; }
    const f = this.puff; if (f.up) { f.e += ((f.d > 0 ? 1 : 0) - f.e) * dt * (f.d > 0 ? 14 : 5); f.d -= dt; const n = r.next(), y = (f.s.bp(n) * 0.9 + f.s.high * 0.22) * f.e * f.a; L += y * (1 - f.p); R += y * (1 + f.p); if (f.d < 0 && f.e < 0.003) f.up = 0; }
    if (this.any) {
      const n = r.next(), m = r.next();
      if (G.crowd > 0.002) { const a = this.mur, y = (this.murA.bp(n) * (0.25 + a[0] * 0.8) + this.murB.bp(m) * (0.06 + a[1] * 0.30)) * G.crowd * 0.13, w = (a[2] - 0.5) * 0.8; L += y * (1 - w); R += y * (1 + w); }
      if (G.cloth > 0.002) {
        if (q.unit() < this.flapRate) { const c = this.flaps[(q.unit() * 5) | 0]; c.up = 1; c.a = this.flapA * q.pick(0.25, 1); c.d = q.pick(9, 26); c.hi = q.unit() * q.unit(); c.p = clamp(P.cloth + q.next() * 0.6, -1, 1); }
        this.clL.run(n); this.clH.run(m); const lo = this.clL.low, hi = this.clH.band;
        for (const c of this.flaps) { if (c.up) { c.e += (c.a - c.e) * dt * 210; if (c.e > c.a * 0.93) c.up = 0; } else { if (c.e < 0.003) continue; c.e *= 1 - c.d * dt; } const y = (lo * 1.5 + hi * (0.10 + 0.5 * c.hi)) * c.e * G.cloth * 0.75; L += y * (1 - c.p); R += y * (1 + c.p); }
      }
      if (G.stove > 0.002) { if (q.unit() < 55 * dt) this.sizE = q.pick(0.5, 2.4); this.sizE *= 1 - 260 * dt; const y = this.siz.bp(n) * (0.22 + this.sizE) * G.stove * 0.07; L += y * (1 - P.stove); R += y * (1 + P.stove); }
      if (G.mill > 0.002) { this.miP += dt * 1.05; const s = Math.max(0, Math.sin(TAU * this.miP)), t = Math.max(0, Math.sin(TAU * this.miP - 1.9)), y = (this.miA.bp(n) * (0.10 + 0.55 * s * s) + this.miB.bp(m) * (0.12 + 0.6 * t * t)) * G.mill * 0.6; L += y * (1 - P.mill); R += y * (1 + P.mill); }
      if (G.rapid > 0.002) for (let c = 0; c < 2; c++) { const x = c ? n : m, y = (this.ra[c].bp(x) * (0.25 + 0.75 * this.ram[c]) + this.rb[c].bp(x) * (0.2 + 0.4 * this.ram[1 - c]) + this.rb[c].high * 0.05) * G.rapid * 0.55 * (1 + (c ? 1 : -1) * 0.7 * P.rapid); if (c) R += y; else L += y; }
      if (G.wash > 0.002) { this.waP += dt; const s = 0.5 + 0.5 * Math.sin(TAU * 0.62 * this.waP + 1.7 * Math.sin(TAU * 0.23 * this.waP)), t = 0.5 + 0.5 * Math.sin(TAU * 0.81 * this.waP + 2), y = (this.wa.bp(n) * s * s * 0.8 + this.wb.bp(m) * t * t * t * 0.42) * G.wash * 0.5; L += y * (1 - P.wash) * (0.6 + 0.4 * s); R += y * (1 + P.wash) * (0.6 + 0.4 * t); }
      if (G.jungle > 0.004) for (const c of this.ci) { if (c.a < 0.01) continue; c.ph += c.am * dt; if (c.ph > 1) c.ph -= 1; const y = c.s.bp(n) * (0.25 + 0.75 * (c.ph < 0.45 ? 1 : 0.1)) * c.a * G.jungle * 0.42; L += y * (1 - c.pan); R += y * (1 + c.pan); }
      if (G.devil > 0.002) { this.dvP += dt * 2.3; const s = Math.sin(TAU * this.dvP), y = (this.dv.bp(n) * 0.6 + this.dvH.bp(m) * 0.25 * (0.6 + 0.4 * s)) * G.devil * 0.5 * (0.7 + 0.3 * Math.sin(TAU * 0.37 * this.dvP)), p = clamp(P.devil + 0.25 * s, -1, 1); L += y * (1 - p); R += y * (1 + p); }
    }
    this.left = L; this.right = R;
  }
}
