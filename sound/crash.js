// A crash, as sound: real recordings (`Takes`, files in files/crash/, mixed by tools/sound/make_crash.py), a light, a middle and a hard one, each in several takes, with the thing hit
// and what breaks laid over it. The player asked for "a normal crash sound, like game crash sound" (Dec 23), and no made one was good enough for him.
//
// Under it, only for when the recordings could not be loaded (and for the pots, baskets and crates, which need no recording), the made crash (SOUND_NOTES.md section 3b):
//
//   1 the hit      metal meets the thing: a hard front, then the whole body shoved for a tenth of a second (a crash takes 60 to 130 ms, it is no drum beat)
//   2 the crush    beams and sheets fold one after the other: thousands of tiny snaps, most of them small, a few big (their energies follow 1/E, Kramer and Lobkovsky 1995)
//   3 the thing    a rail rings and buzzes, a trunk cracks and splinters, stones knock and roll, a brick wall is dead and crumbles
//   4 what breaks  panes, lamps, parts that hang or fall: told by the damage itself (cardamage.js, `broke`), so you hear what you see
//
// No two snaps, splinters or bits share a pitch. The version before struck the same few tones again and again: that is a xylophone, and a swept tone under it a
// drum machine. Everything is made ready beforehand: a crash makes nothing big in the audio thread.
import { Rnd, Pole, Svf, Modes, TAU, clamp, smooth } from './kit.js';

// a cloud of short sounds, each with its own pitch and place: splinters, bits, drops of glass. dry 0: a clean tink (glass), 1: a rough crack (wood, stone, plastic: struck
// many times over in a few thousandths of a second, not once)
class Bits {
  constructor(sr, n) { this.sr = sr; this.n = n; for (const k of ['c', 'r', 'y1', 'y2', 'l', 'q', 'left', 'e', 'd', 's']) this[k] = new Float64Array(n); this.i = 0; this.L = 0; this.R = 0; this.on = 0; }
  // f Hz, t60 s, a strength, pan -1..1
  add(f, t60, a, pan, dry = 0) {
    let i = this.i; for (let k = 0; k < 6 && this.left[i] > 0; k++) i = (i + 1) % this.n;      // (a free one if there is one near)
    this.i = (i + 1) % this.n; if (!(this.left[i] > 0)) this.on++;
    const w = TAU * Math.min(f, this.sr * 0.42) / this.sr, r = Math.pow(0.001, 1 / (t60 * this.sr)), p = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
    this.c[i] = 2 * r * Math.cos(w); this.r[i] = r * r; this.s[i] = Math.sin(w); this.y1[i] = a * (1 - dry) * this.s[i]; this.y2[i] = 0; this.e[i] = a * dry * 3.2 * Math.sqrt(1 - r); this.d[i] = 1 - 9 / (t60 * this.sr); this.l[i] = Math.cos(p); this.q[i] = Math.sin(p); this.left[i] = t60 * this.sr * 1.1;
  }
  sample(z) {
    this.L = 0; this.R = 0; if (!this.on) return; const { n, c, r, y1, y2, l, q, left, e, d, s } = this;
    for (let i = 0; i < n; i++) { if (!(left[i] > 0)) continue; if (--left[i] <= 0) { this.on--; continue; } const y = y1[i]; y1[i] = c[i] * y - r[i] * y2[i] + (i & 1 ? z : -z) * e[i] * s[i]; e[i] *= d[i]; y2[i] = y; this.L += y * l[i]; this.R += y * q[i]; }
  }
}
// (noise at 1 in gives each tone about its own strength out, however long it rings; a knock has to be 10 to 20 for the same)
const retune = (M, list) => { for (let i = 0; i < M.n; i++) { const [f, t60, a] = list(i), r = Math.pow(0.001, 1 / (t60 * M.sr)), w = TAU * Math.min(f, M.sr * 0.42) / M.sr; M.c[i] = 2 * r * Math.cos(w); M.r2[i] = r * r; M.g[i] = a * Math.sin(w) * 2 * Math.sqrt(1 - r); M.y1[i] = M.y2[i] = 0; } };
const bank = (sr, n) => { const M = new Modes(sr, Array.from({ length: n }, () => [500, 0.05, 0])); M.sr = sr; return M; };

export const HIT_KINDS = {
  // body: how much of the car is in it; dead: how fast the noise closes up; bright: its top at the start, Hz; own: what was hit, ringing: [lo Hz, hi Hz, decay s at lo, at hi, strength];
  // loose: what comes off it: [how many, lo Hz, hi Hz, decay s, strength, over s, how dry]
  wall:    { body: 1.0, bright: 6200, own: [120, 700, 0.06, 0.02, 0.7], loose: [60, 500, 3800, 0.010, 0.30, 0.9, 1] },            // brick, plaster, rock: dead, then crumbs
  rail:    { body: 0.9, bright: 7600, own: [150, 3400, 0.75, 0.13, 2.1], buzz: 1, loose: [8, 900, 4200, 0.05, 0.12, 0.5, 0.6] },    // a steel beam on posts rings and rattles on its bolts
  barrier: { body: 1.0, bright: 5400, own: [210, 1500, 0.06, 0.03, 1.8], loose: [64, 260, 1900, 0.024, 0.60, 1.2, 0.9] },           // stones knock and roll
  car:     { body: 1.1, bright: 5600, own: [110, 1300, 0.10, 0.04, 1.3], loose: [46, 700, 5200, 0.014, 0.42, 0.9, 0.7] },              // another car: sheet metal on both sides, then plastic and glass
  trunk:   { body: 1.0, bright: 4600, own: [95, 620, 0.20, 0.06, 3.0], loose: [60, 500, 3400, 0.012, 0.62, 0.7, 1] },             // wood: a deep knock, splinters
  fence:   { body: 0.85, bright: 5000, own: [150, 1100, 0.09, 0.03, 1.6], loose: [80, 260, 2900, 0.020, 0.75, 0.8, 0.9] },         // a wooden fence that holds: planks crack
  ground:  { body: 1.1, bright: 5200, own: [70, 420, 0.10, 0.04, 0.4], loose: [26, 600, 3400, 0.010, 0.14, 0.7, 0.9] },             // onto its side or roof
  pot:     { body: 0, thud: [520, 0.016, 0.5], loose: [60, 700, 6400, 0.035, 0.62, 0.60, 0.35], dust: 1.1 },                         // fired clay
  basket:  { body: 0, thud: [300, 0.012, 0.25], loose: [70, 500, 4200, 0.005, 0.75, 0.30, 1], dust: 0.6 },                        // cane: dry crackle
  wood:    { body: 0, thud: [240, 0.022, 0.5], loose: [44, 230, 2600, 0.024, 0.75, 0.60, 0.85], dust: 0.9 },                         // crates, firewood, fences
};
// the crunch: seven bands of noise, each let through by its own snaps. Hz, how fast a snap dies there (1/s), level
const BANDS = [[170, 60, 0.45], [330, 85, 0.85], [640, 120, 1.15], [1150, 190, 1.25], [2100, 310, 1.2], [3800, 500, 1.0], [6800, 850, 0.75]];
// how loud each part of it is. Set with a trained listener (tools/sound/ear.py, SOUND_NOTES.md 3b), then looked at as pictures
export const LEVEL = { rush: 0.55, rushMid: 0.15, low: 0.54, front: 1.3, crunch: 1.15, chassis: 0.10, sheet: 0.11, own: 0.10, thing: 0.034, press: 0.82, bright: 1.5, dull: 0.20, top: 2.7, long: 1.1, stay: 0.65, bits: 1.05, glass: 1.3, ring: 0.95 };
const CARS = 3, SHEET = 56, OWN = 36, CHASSIS = 9;

class Wreck {      // one hit of the car, kept and used again
  constructor(sr, r) {
    this.sr = sr; this.on = false; this.t = 0;
    this.f = BANDS.map(([f]) => new Svf(sr, f, 0.95)); this.e = new Float64Array(BANDS.length);
    this.main = new Svf(sr, 4000, 0.55); this.side = new Svf(sr, 3000, 0.5); this.low = new Svf(sr, 170, 0.8); this.hp = new Pole(sr, 55); this.hp2 = new Pole(sr, 55);
    this.sheet = bank(sr, SHEET); this.own = bank(sr, OWN); this.chassis = bank(sr, CHASSIS); this.r = r; this.sig = 0; this.wide = 0;
  }
  start(K, p, big, pan) {
    const r = this.r, log = (lo, hi, u) => lo * Math.pow(hi / lo, u);
    Object.assign(this, { on: true, t: 0, K, p, big, n: 0, fold: 1, next: 0, snap: 0, lump: 1, hush: 0, buzz: 0, force: 0, slow: 0,
      T: 0.035 + 0.105 * big, tail: 0.022 + 0.060 * big, crunchFor: (0.05 + 0.25 * big) * LEVEL.long, g: 0.03 + 0.31 * Math.pow(p, 1.4), life: 0.45 + 1.5 * big + (K.buzz ? 0.7 : 0),
      pl: Math.cos((pan + 1) * Math.PI / 4) * 1.41, pr: Math.sin((pan + 1) * Math.PI / 4) * 1.41 });
    this.e.fill(0); this.f.forEach((f, k) => f.set(BANDS[k][0] * r.pick(0.85, 1.18)));
    // the body's sheets, spread evenly over the scale and moved about, so close together that none is a note
    retune(this.sheet, (i) => { const f = log(170, 5600, (i + r.unit()) / SHEET); return [f, r.pick(0.6, 1.3) * 0.20 * LEVEL.ring * Math.pow(400 / f, 0.42), r.pick(0.4, 1) * Math.pow(600 / f, 0.25)]; });
    retune(this.chassis, (i) => [log(58, 330, (i + r.unit()) / CHASSIS), r.pick(0.08, 0.20), r.pick(0.5, 1)]);
    if (K.own) { const [lo, hi, a, b, g] = K.own; retune(this.own, (i) => { const u = (i + r.unit()) / OWN; return [log(lo, hi, u), a * Math.pow(b / a, u) * r.pick(0.6, 1.2), g * r.pick(0.4, 1) * (1 - 0.45 * u)]; }); }
  }
  sample(n, m) {
    const { r, K, big, sr } = this, dt = 1 / sr, t = this.t;
    if ((this.n++ & 31) === 0) {
      // how hard the car is being shoved now, in uneven lumps: each beam holds, gives, and the next one holds
      this.slow = t < this.T ? 1 - 0.3 * t / this.T : 0.7 * Math.exp(-(t - this.T) / this.tail);
      this.main.set(LEVEL.bright * K.bright * (0.35 + 0.65 * Math.min(1, this.p + 0.2)) * Math.exp(-t / (LEVEL.dull + 0.22 * big)) + 420); this.side.set(2600 * Math.exp(-t / 0.3) + 500);
      this.rate = (260 + 2300 * big) * (this.slow + 0.55 * Math.exp(-t / this.crunchFor) * big) / sr;
      this.end = Math.min(1, (this.life - t) * 7); this.fade = 0.75 * this.slow + (0.08 + LEVEL.stay * big) * Math.exp(-t / (this.crunchFor * 0.75)) + 0.05 * big;
    }
    if (t >= this.next && t < this.T + 3 * this.tail) { this.fold = r.pick(0.7, 1.25); this.next = t + r.pick(0.006, 0.022); this.hit = this.fold; } else this.hit = 0;
    this.fold *= 1 - 52 * dt; const F = this.slow * (0.40 + 0.75 * this.fold) * Math.min(1, t * 1400);
    // snaps: many small, few big, each in its own part of the scale (the big ones deeper)
    if (r.unit() < this.rate) {
      const a = Math.min(3.2, 0.16 / (r.unit() + 0.045)), k = clamp((r.unit() * 1.25 - 0.10 * a) * BANDS.length, 0, BANDS.length - 1) | 0, x = a * this.fade;
      this.e[k] = Math.min(2.6, this.e[k] + x); if (k) this.e[k - 1] += x * 0.45; if (k < BANDS.length - 1) this.e[k + 1] += x * 0.45;
    }
    let crunch = 0; for (let k = 0; k < BANDS.length; k++) { const e = this.e[k]; if (e < 1e-4) continue; this.e[k] = e * (1 - BANDS[k][1] * dt); crunch += this.f[k].bp((k & 1 ? m : n) * e) * BANDS[k][2] * (k > 3 ? LEVEL.top : 1); }
    const front = t < 0.004 ? 1 - t * 250 : 0, amount = 0.30 + 0.70 * big;
    this.main.run(n * F); this.side.run(m * F); this.low.run(m * F);
    let s = K.body * (this.main.low * LEVEL.rush + this.main.band * LEVEL.rushMid + this.low.band * LEVEL.low + n * front * LEVEL.front + crunch * LEVEL.crunch * amount);
    s += this.chassis.run(this.hit * 9 + m * F * 0.8) * LEVEL.chassis * K.body + this.sheet.run(crunch * 0.9 + n * F * 0.5) * LEVEL.sheet * amount;
    if (K.own) { let o = this.own.run((t === 0 ? 40 : 0) + n * F * 1.0 + (K.buzz ? this.hit * 5 + crunch * 0.6 : 0)); if (K.buzz) { this.buzz += (Math.abs(o) - this.buzz) * 0.0006; o = o * 0.75 + Math.max(0, Math.abs(o) - this.buzz * 0.8) * n * 1.8; } s += o * LEVEL.own; this.thing = o; } else this.thing = 0;
    // everything at once is more than air, ear or microphone can follow: pressed together, as every recording of a crash is
    s = this.hp2.hp(this.hp.hp(s)); const d = s * LEVEL.press; s = d / Math.sqrt(1 + d * d);
    this.sig = (s + this.thing * LEVEL.thing) * this.g * this.end; this.wide = (this.side.band * 0.5 + crunch * 0.10) * this.g * this.end;
    this.t += dt; if (this.t >= this.life) this.on = false;
  }
}

// the recordings: { heavy: [take, take ...], mid, light, rail, wood, stone, glass, crack, metal, plastic }
const VOICES = 16, REAL = 0.60;
// how loud each set is played, and what the thing hit lays over the crash
export const TAKE = { heavy: 1.0, mid: 0.80, light: 0.62, rail: 0.42, wood: 0.60, stone: 0.50, glass: 0.36, crack: 0.30, metal: 0.30, plastic: 0.30 };
const OVER = { rail: 'rail', trunk: 'wood', fence: 'wood', barrier: 'stone' };
export class Takes {
  constructor(sr, r) { this.sr = sr; this.r = r; this.sets = {}; this.last = {}; this.v = Array.from({ length: VOICES }, () => ({ on: false, x: null, y: null, p: 0, up: 1, l: 0, q: 0, wait: 0, a: 1, zl: 0, zr: 0 })); this.live = 0; this.L = 0; this.R = 0; }
  load(as, L, R, rate) { (this.sets[as] ||= []).push({ L, R: R || L, up: rate / this.sr }); }
  get ready() { const s = this.sets; return !!(s.heavy && s.mid && s.light); }
  // never the same take twice running, never at quite the same pitch. top: how bright, Hz (0: as it is)
  play(as, g, pan = 0, { up = 1, after = 0, top = 0 } = {}) {
    const S = this.sets[as]; if (!S || g < 0.004) return; const r = this.r; let k = Math.min(S.length - 1, r.unit() * S.length | 0); if (k === this.last[as]) k = (k + 1) % S.length; this.last[as] = k;
    let v = this.v[0], far = -1; for (const c of this.v) { if (!c.on) { v = c; break; } const d = c.p / c.x.length; if (d > far) { far = d; v = c; } }
    if (!v.on) this.live++; const T = S[k], w = (clamp(pan, -1, 1) + 1) * Math.PI / 4; g *= TAKE[as] * 1.414;
    v.on = true; v.x = T.L; v.y = T.R; v.p = 0; v.up = T.up * up * r.pick(0.95, 1.05); v.l = g * Math.cos(w); v.q = g * Math.sin(w); v.wait = after * this.sr | 0; v.a = top ? 1 - Math.exp(-TAU * Math.min(top, this.sr * 0.45) / this.sr) : 1; v.zl = v.zr = 0;
  }
  sample() {
    this.L = this.R = 0; if (!this.live) return;
    for (const v of this.v) {
      if (!v.on) continue; if (v.wait > 0) { v.wait--; continue; }
      const i = v.p | 0, f = v.p - i, x = v.x, y = v.y; if (i >= x.length - 2) { v.on = false; this.live--; continue; }
      v.zl += v.a * (x[i] + (x[i + 1] - x[i]) * f - v.zl); v.zr += v.a * (y[i] + (y[i + 1] - y[i]) * f - v.zr); this.L += v.zl * v.l; this.R += v.zr * v.q; v.p += v.up;
    }
  }
}

export class Hits {
  constructor(sr, seed = 23) {
    this.sr = sr; this.r = new Rnd(seed); this.nz = new Rnd(seed + 7); this.cars = Array.from({ length: CARS }, () => new Wreck(sr, this.r)); this.bits = new Bits(sr, 96);
    this.takes = new Takes(sr, new Rnd(seed + 3)); this.big = -9; this.many = 0; this.wasAt = 0; this.wait = []; this.t = 0; this.due = 1e9; this.left = 0; this.right = 0; this.shock = 0;
    this.puff = new Svf(sr, 1500, 0.5); this.puffE = 0; this.puffD = 9; this.puffP = 0; this.fizz = new Svf(sr, 5200, 0.6); this.fizzE = 0; this.fizzP = 0; this.hiss = new Svf(sr, 4300, 0.55); this.hissE = 0; this.hissT = 0; this.steam = 0;
  }
  later(t, f, t60, a, pan, dry = 0) { t += this.t; this.wait.push([t, f, t60, a, pan, dry]); if (t < this.due) this.due = t; }
  // n bits between lo and hi Hz, most of them early, over `over` seconds from t0
  shower(n, lo, hi, t60, a, over, pan, t0 = 0, wide = 0.55, dry = 0) {
    const r = this.r; for (let k = 0; k < n; k++) { const u = r.unit(), w = r.unit(), f = lo * Math.pow(hi / lo, u); this.later(t0 + over * w * w, f, t60 * r.pick(0.5, 1.6) * Math.pow(lo / f, 0.25), a * Math.min(1.6, 0.14 / (r.unit() + 0.08)) * (1 - 0.6 * w), pan + r.pick(-wide, wide), dry); }
  }
  dust(e, f, d, pan) { if (e > this.puffE) { this.puff.set(f); this.puffE = e; this.puffD = d; this.puffP = pan; } }
  // a hit of the car, recorded. p as in add()
  real(kind, p, pan) {
    const T = this.takes, g = 0.10 + 0.90 * Math.pow(Math.min(p, 1.7), 1.15), on = kind === 'ground' ? 0.9 : 1, soon = this.t - this.big < 0.7;      // (soon: the second knock of the same crash is no new crash)
    if (p < 0.32) T.play('light', g * 1.5, pan, { top: 3500 + 26000 * p });
    else if (p < 0.55 || soon) T.play('mid', g * 1.15, pan, { up: 1.10 - 0.20 * Math.min(1, p), top: 7000 + 22000 * p });
    else { T.play('heavy', g, pan, { up: 1.08 - 0.12 * Math.min(1.2, p) }); this.big = this.t; }
    if (OVER[kind]) T.play(OVER[kind], g * on, pan, { after: 0.012, up: 1.05 - 0.12 * Math.min(1, p) });
    this.shock = Math.max(this.shock, Math.min(1, p * 1.25));
  }
  // power 0..1 (a 60 km/h square hit is 1), pan -1..1; more.crush: metres the body gave, more.seen: the damage tells what breaks (broke), don't guess it
  add(kind, power, pan = 0, more = {}) {
    const K = HIT_KINDS[kind] || HIT_KINDS.wall, r = this.r, p = clamp(power, 0.02, 1.7), g = Math.pow(p, 0.9);
    if (!K.body) {
      const [f, t60, a] = K.thud, [n, lo, hi, d, b, over, dry] = K.loose; for (let k = 0; k < 5; k++) this.bits.add(f * r.pick(0.7, 1.9), t60 * r.pick(0.8, 1.6), a * 0.55 * g, pan, dry);
      this.shower(Math.round(n * (0.45 + 0.55 * p)), lo, hi, d, b * g, 0.11, pan, 0, 0.55, dry); this.shower(Math.round(n * 0.8 * (0.4 + 0.6 * p)), lo, hi, d, b * 0.50 * g, over, pan, 0.10, 0.8, dry); this.dust(K.dust * g, (lo * hi) ** 0.5, 26, pan); return;
    }
    if (this.takes.ready) return this.real(kind, p, pan);
    const hard = smooth(0.08, 1.3, p), big = more.crush == null ? hard : 0.5 * hard + 0.5 * smooth(0.0, 0.55, more.crush);
    let w = this.cars[0]; for (const c of this.cars) { if (!c.on) { w = c; break; } if (c.t > w.t) w = c; } w.start(K, p, big, pan); this.shock = Math.max(this.shock, Math.min(1, p * 1.25));
    this.shower(Math.round(75 * big), 480, 4600, 0.015, 0.60 * g, 0.22 + 0.35 * big, pan, 0.015, 0.6, 0.85);      // grille, lamps' housings, clips, the plastic behind the bumper
    const [n, lo, hi, d, b, over, dry] = K.loose; this.shower(Math.round(n * (0.15 + p)), lo, hi, d, b * g, over * (0.4 + 0.6 * big), pan, 0.03, 0.55, dry); if (kind !== 'rail') this.dust(0.16 * g, 1500, 6, pan);
    if (!more.seen) { if (p > 0.45) this.broke('glass', { size: 0.4 + 0.8 * smooth(0.45, 1, p), pan }); if (p > 0.3) { this.broke('lamp', { pan }); this.broke('land', { v: 1 + 2 * p, pan, after: r.pick(0.35, 0.6) }); this.broke('land', { v: 1.6 * p, pan, after: r.pick(0.7, 1.0), metal: 1 }); } }
  }
  // what the damage did, once each: glass, screen (cracks and stays), lamp, hang (tears half off), part (comes off), land (a part meets the road, v m/s), knock (a hanging part swings against the car, v)
  broke(what, { size = 0.6, pan = 0, v = 1, far = 1, metal = 0, after = 0 } = {}) {
    const r = this.r; let a = far;
    if (this.takes.ready) {      // recorded too: glass, a crack, a sheet or a piece of plastic coming down
      // (a hard crash tears ten things off in one moment and its recording has them in it already: they stay under it, and a rain of parts is a few clatters, not forty)
      const T = this.takes, n = this.many = this.many * Math.exp((this.wasAt - this.t) / 0.22) + 1, g = Math.pow(clamp(v / 5, 0.03, 1.2), 0.8) * a; this.wasAt = this.t; if (n > 5) return;
      a *= (this.t - this.big < 0.12 ? 0.5 : 1) / (0.6 + 0.4 * n);
      if (what === 'glass') T.play('glass', a * (0.5 + 0.5 * size), pan, { after }); else if (what === 'screen') T.play('crack', a, pan, { after }); else if (what === 'lamp') T.play('glass', 0.45 * a, pan, { up: 1.35, after });
      else if (what === 'hang' || what === 'part') T.play(metal ? 'metal' : 'plastic', 0.8 * a, pan, { after }); else T.play(metal ? 'metal' : 'plastic', g * (what === 'knock' ? 0.45 : 1.2) / (0.6 + 0.4 * n), pan, { after, top: 2500 + 16000 * g }); return;
    }
    if (what === 'glass') { a *= LEVEL.glass;      // a side pane goes into a thousand crumbs at once; they patter onto the road half a second later
      this.fizzE = Math.max(this.fizzE, 1.1 * size * a); this.fizzP = pan; this.shower(Math.round(70 * Math.min(1.5, 0.4 + size)), 2300, 11500, 0.034, 0.46 * a, 0.30, pan, 0.012 + after, 0.7); this.shower(Math.round(48 * Math.min(1.5, 0.4 + size)), 2800, 10500, 0.024, 0.26 * a, 0.60, pan, 0.36 + after, 0.9);
    } else if (what === 'screen') { this.shower(16, 900, 5200, 0.012, 0.55 * a, 0.09, pan, 0.01 + after, 0.4, 0.8); this.fizzE = Math.max(this.fizzE, 0.16 * a); this.fizzP = pan; }
    else if (what === 'lamp') { this.shower(34, 1300, 8500, 0.020, 0.75 * a, 0.16, pan, 0.004 + after, 0.3, 0.3); this.shower(16, 1800, 7500, 0.018, 0.22 * a, 0.5, pan, 0.32 + after, 0.5); }
    else if (what === 'hang' || what === 'part') { this.shower(14, metal ? 260 : 380, metal ? 3600 : 2400, metal ? 0.05 : 0.018, 0.62 * a, 0.14, pan, 0.02 + after, 0.3, metal ? 0.6 : 1); }      // clips and bolts tearing out
    else {      // a part against the road or against the car: a sheet clangs and dies, plastic clacks
      const g = Math.pow(clamp(v / 5, 0.03, 1.2), 0.8) * a * (what === 'knock' ? 0.5 : 1); if (g < 0.02) return;
      for (let k = 0; k < (metal ? 16 : 8); k++) { const f = metal ? 210 * Math.pow(20, r.unit()) : 190 * Math.pow(11, r.unit()); this.later(after + r.unit() * 0.012, f, metal ? 0.085 * Math.pow(400 / f, 0.35) * r.pick(0.5, 1.6) : 0.028 * r.pick(0.6, 1.5), (metal ? 0.34 : 0.50) * g * r.pick(0.4, 1), pan, metal ? 0.65 : 1); }
      if (!after) this.dust(0.22 * g, metal ? 2300 : 1300, 60, pan);
    }
  }
  sample() {
    const r = this.nz, n = r.next(), dt = 1 / this.sr; let L = 0, R = 0; this.t += dt; this.shock *= 1 - 1.25 * dt;
    if (this.t >= this.due) { const W = this.wait; let due = 1e9, j = 0; for (let i = 0; i < W.length; i++) { const w = W[i]; if (w[0] <= this.t) this.bits.add(w[1], w[2], w[3], w[4], w[5]); else { if (w[0] < due) due = w[0]; W[j++] = w; } } W.length = j; this.due = due; }
    for (let i = 0; i < CARS; i++) { const w = this.cars[i]; if (!w.on) continue; w.sample(n, r.next()); L += (w.sig + w.wide) * w.pl; R += (w.sig - w.wide) * w.pr; }
    this.takes.sample(); L += this.takes.L * REAL; R += this.takes.R * REAL;
    this.bits.sample(n); L += this.bits.L * LEVEL.bits; R += this.bits.R * LEVEL.bits;
    if (this.puffE > 1e-4) { this.puffE *= 1 - this.puffD * dt; const x = this.puff.bp(n) * this.puffE; L += x * (1 - 0.5 * this.puffP); R += x * (1 + 0.5 * this.puffP); }
    if (this.fizzE > 1e-4) { this.fizzE *= 1 - 24 * dt; this.fizz.run(r.next()); const x = (this.fizz.band * 0.6 + this.fizz.high * 0.5) * this.fizzE * 0.5; L += x * (1 - 0.5 * this.fizzP); R += x * (1 + 0.5 * this.fizzP); }
    this.hissT = this.steam ? this.hissT + dt : 0; this.hissE += (this.steam * Math.exp(-this.hissT / 7) - this.hissE) * 3 * dt; if (this.hissE > 1e-3) { const x = this.hiss.bp(r.next()) * this.hissE * 0.022; L += x; R += x; }      // the radiator, open
    this.left = L; this.right = R;
  }
}

// ---------------------------------------------------------------- the body dragged along something
// Sheet metal catches and lets go: at every joint, stone or bolt it passes (speed / gap a second), and in between by itself, many times a second (stick and slip: a groan on brick, a
// screech on steel). Each catch shakes the panel, whose tones drift as it bends. (Before: an even hiss, which is what a waterfall is.)
export const RUB = {
  // gap m between what it catches on; slip: how fast it sticks and slips, Hz (low, high), and how much of the sound that is; grit: loose noise; top: brightness
  wall: { gap: 0.11, slip: [70, 190], tone: 0.55, grit: 0.55, top: 1.0 }, rail: { gap: 0.42, slip: [420, 980], tone: 3.2, grit: 0.30, top: 1.5, even: 0.45 }, car: { gap: 0.30, slip: [260, 620], tone: 1.6, grit: 0.35, top: 1.2 }, barrier: { gap: 0.30, slip: [55, 130], tone: 0.5, grit: 0.7, top: 0.8 },
  trunk: { gap: 0.20, slip: [60, 150], tone: 0.35, grit: 0.6, top: 0.6 }, fence: { gap: 0.16, slip: [80, 210], tone: 0.4, grit: 0.45, top: 0.7 }, ground: { gap: 0.045, slip: [90, 260], tone: 0.6, grit: 0.7, top: 1.0 },
};
export const RUBBED = { slip: 3.2, hit: 2.8, noise: 1.5, burst: 0.83, grit: 0.55, spray: 1.56, panel: 0.10, jit: 2.3, press: 0.76, still: 0.49, ring: 0.41, hiss: 0.51 };
const PANEL = 22;
export class Scrape {
  constructor(sr, r) {
    this.sr = sr; this.r = r; this.panel = bank(sr, PANEL); this.f = new Float64Array(PANEL); this.w = new Float64Array(PANEL); this.k = 0; this.on = 'wall'; this.K = RUB.wall; this.e = 0; this.ph = 0; this.fs = 120; this.wob = 0; this.hold = 1; this.holdTo = 1; this.n = 0; this.v = 0;
    retune(this.panel, (i) => { const f = this.f[i] = 260 * Math.pow(22, (i + r.unit()) / PANEL); return [f, 0.075 * RUBBED.ring * Math.pow(700 / f, 0.35) * r.pick(0.6, 1.4), r.pick(0.4, 1)]; }); this.grit = new Svf(sr, 1700, 0.5); this.hp = new Pole(sr, 150);
  }
  block(kind, v) { if (RUB[kind] && kind !== this.on) { this.on = kind; this.K = RUB[kind]; } this.v = v; this.rate = Math.min(900, v / this.K.gap) / this.sr; this.grit.set(900 * this.K.top + 55 * Math.min(30, v)); }
  sample(n) {
    const { r, K, sr } = this;
    if ((this.n++ & 63) === 0) {      // the tones wander, the grip comes and goes
      const i = this.k = (this.k + 1) % PANEL; this.w[i] += (r.next() - this.w[i]) * 0.25; const f = this.f[i] * (1 + 0.16 * this.w[i]); this.panel.c[i] = 2 * Math.sqrt(this.panel.r2[i]) * Math.cos(TAU * f / sr);
      this.wob += (r.next() - this.wob) * 0.06; this.fs = K.slip[0] + (K.slip[1] - K.slip[0]) * clamp(0.5 + 2.6 * this.wob, 0, 1.2) * (0.6 + 0.4 * Math.min(1, this.v / 18)); if (r.unit() < 0.018) this.holdTo = Math.pow(r.unit(), 1.4) * 1.5; this.hold += (this.holdTo - this.hold) * 0.10;
    }
    let hit = 0; if (r.unit() < this.rate) { hit = Math.min(3, 0.22 / (r.unit() + 0.07)); this.e = Math.max(this.e, hit * 0.6); }
    this.e *= 1 - 130 / sr; this.ph += this.fs * (1 + RUBBED.jit * (K.even || 1) * r.next() * 3) / sr; let slip = 0; if (this.ph >= 1) { this.ph -= 1; slip = r.pick(0.5, 1.3); }
    const T = RUBBED, x = slip * K.tone * this.hold * T.slip + hit * T.hit + n * (this.e * T.burst + T.noise * this.hold), g = (this.grit.bp(n) + this.grit.high * T.hiss) * (T.grit * this.hold + T.spray * this.e) * K.grit;
    const s = this.hp.hp(this.panel.run(x) * T.panel * (T.still + (1 - T.still) * this.hold + 0.4 * this.e) + g) * T.press; return s / Math.sqrt(1 + s * s);
  }
}
