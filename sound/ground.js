// What the car does to the ground and the air, as sound: the tyres rolling on each kind of road, sliding, water under
// them, the air rushing past, the body scraping, and hits. Made from the physics' own numbers, no recordings.
//
//   asphalt  a broad rush round 800-1,000 Hz (where tyre noise peaks on real roads) over a low rumble
//   brick    a buzz whose pitch is speed / 0.11 m, the joints between the bricks
//   slabs    a thud for the front axle, then the rear, at every joint (0.8 m, as ride.js has them)
//   gravel   thousands of little stones, each its own click, and now and then one on the floor of the car
//   verge    softer: earth, grass, a few stones
//   sliding  on hard ground the rubber sticks and slips hundreds of times a second: a squeal. On loose ground it digs.
import { Rnd, Pole, Svf, Modes, TAU, clamp, smooth } from './kit.js';

export const SURFACE_LIST = ['asphalt', 'brick', 'slabs', 'gravel', 'verge'];

export class Ground {
  constructor(sr, seed = 11) {
    this.sr = sr; this.r = new Rnd(seed); this.q = new Rnd(seed + 5);
    this.w = new Float64Array(5); this.w[0] = 1;                       // how much of each surface, eased over ~50 ms
    this.tyre = new Svf(sr, 900, 0.75); this.tyreHi = new Pole(sr, 2600); this.rum = new Svf(sr, 95, 0.8); this.cav = new Svf(sr, 215, 6);
    this.brP = 0; this.brA = 0; this.brJ = 1; this.brB = new Svf(sr, 165, 0.8); this.brC = new Svf(sr, 620, 0.7);
    this.jF = 0; this.jR = -1; this.th = new Modes(sr, [[62, 0.16, 1], [118, 0.12, 0.6], [240, 0.07, 0.35], [610, 0.03, 0.18]]);
    this.gr = [new Svf(sr, 1250, 2.2), new Svf(sr, 2500, 2.6), new Svf(sr, 4600, 2.2)]; this.grE = new Float64Array(3);
    this.ping = new Modes(sr, [[640, 0.09, 0.5], [1130, 0.07, 0.6], [1870, 0.05, 0.5], [2950, 0.03, 0.4]]);
    this.dig = new Svf(sr, 330, 0.8);
    this.grass = new Svf(sr, 2400, 0.7);
    this.sq = [0, 1, 2, 3].map((k) => ({ ph: k * 0.23, f: 850, a: 0, wob: 0, by: 1 + [0, 0.043, -0.09, -0.052][k] }));
    this.scrub = new Svf(sr, 1250, 0.9); this.sqB = new Svf(sr, 1900, 0.6);
    this.wet = new Svf(sr, 3200, 0.5); this.wetL = new Svf(sr, 480, 0.8); this.splE = 0;
    this.airA = new Svf(sr, 420, 0.55); this.airB = new Svf(sr, 1900, 0.5);
    this.scr = [[340, 0.9, 0.55], [870, 1.3, 0.8], [1900, 1.1, 1.0], [4100, 0.8, 0.75]].map(([f, q, a]) => ({ f, a, w: 0, s: new Svf(sr, f, q) }));   // (wide: a scrape has no note)
    this.scE = 0;
    this.v = 0; this.tyres = 0; this.low = 0; this.skid = 0; this.wind = 0; this.body = 0; this.water = 0;
    this.lv = { roll: 0, brick: 0, slab: 0, grav: 0, verge: 0, wet: 0, air: 0, scrape: 0, scrub: 0, dig: 0 }; this.now = { ...this.lv };
  }
  // s: { v m/s, surface 0-4, slide [front, rear] 0..1, slideV m/s, press 0..1.5 (how loaded the sliding tyres are),
  //      water m, scrape 0..1, scrapeV m/s, bump m/s, abs 0..1, gust m/s }
  block(n, s) {
    const sr = this.sr, dt = n / sr, k = 1 - Math.exp(-dt / 0.05), v = Math.abs(s.v), T = this.lv;
    for (let i = 0; i < 5; i++) this.w[i] += ((i === s.surface ? 1 : 0) - this.w[i]) * k;
    const u = v / 27.8, w = this.w;                                    // u: 1 at 100 km/h
    const hard = w[0] + w[1] + w[2], loose = w[3] + 0.6 * w[4];
    // rolling noise grows about 30-35 dB for every ten times the speed
    T.roll = (0.95 * w[0] + 1.05 * w[1] + 0.85 * w[2] + 0.30 * w[3] + 0.18 * w[4]) * Math.pow(u, 1.65) * 0.52;
    T.brick = w[1] * Math.pow(Math.min(u, 1.6), 1.15) * 0.75;
    T.slab = w[2] * Math.pow(Math.min(u, 1.4), 0.8);
    T.grav = w[3]; T.verge = w[4];
    const slide = Math.max(s.slide[0], s.slide[1]);
    T.scrub = hard * slide * 0.34; T.dig = loose * slide * 0.8 * Math.min(1, 0.3 + s.slideV / 9);
    const dry = 1 - smooth(0.0005, 0.004, s.water);
    for (let i = 0; i < 4; i++) {
      const q = this.sq[i], a = s.slide[i >> 1];
      q.to = a * hard * (0.35 + 0.65 * dry) * (1 - 0.35 * w[1] - 0.25 * w[2]) * [1, 0.7, 1, 0.75][i];
      // heavier and faster sliding: a lower, rougher squeal
      q.fTo = (i < 2 ? 960 : 840) * q.by * (1.12 - 0.20 * clamp(s.press, 0, 1.5)) * (1 + 0.10 * Math.min(1, s.slideV / 8));
    }
    T.wet = smooth(0.0003, 0.005, s.water) * Math.min(1.6, Math.pow(v / 14, 1.35)) * 0.8;
    T.air = Math.pow(Math.hypot(v, 0) / 38.9, 2.7) * (1 + 0.10 * (s.gust || 0));
    T.scrape = s.scrape * Math.min(1, 0.25 + s.scrapeV / 14);
    const e = 1 - Math.exp(-dt / 0.03);
    for (const key in T) this.now[key] += (T[key] - this.now[key]) * e;
    for (const q of this.sq) { q.a += (q.to - q.a) * (1 - Math.exp(-dt / (q.to > q.a ? 0.05 : 0.09))); q.f += (q.fTo - q.f) * k; }
    this.tyre.set(700 + 260 * Math.min(1.6, u), 0.75);
    this.brStep = Math.max(0.0001, v / 0.11 / sr); this.jStep = v / 0.8 / sr; this.jWait = v > 0.5 ? 2.672 / v * sr : 1e9;
    this.grRate = (0.9 * w[3] + 0.28 * w[4]) * Math.min(1, v / 2) * (90 + 42 * v) / sr + loose * slide * 1300 / sr;
    this.pingRate = (w[3] * Math.max(0, v - 5) * 0.55 + loose * slide * 7) / sr;
    this.grAmp = 0.35 + 0.65 * Math.min(1.3, v / 22);
    this.absA = s.abs || 0; this.absP = (this.absP || 0) + 13 * dt; this.absG = 1 - this.absA * (this.absP % 1 < 0.5 ? 0.75 : 0);
    this.scrRate = (120 + 60 * s.scrapeV) / sr;
    if (T.scrape > 0.002) for (const m of this.scr) { m.w += (this.q.next() - m.w) * 0.02; m.s.set(m.f * (1 + 1.6 * m.w)); }   // the metal's tone wanders as it bends
    if (s.bump > 0.35) this.kick(Math.min(1.2, (s.bump - 0.35) * 0.55));
    this.v = v;
  }
  kick(a) { this.thK = Math.max(this.thK || 0, a); }                   // a wheel dropping into something
  splash(a) { this.splE = Math.max(this.splE, a); }                    // the car meets the water
  sample() {
    const r = this.r, q = this.q, L = this.now, sr = this.sr, n1 = r.next(), n2 = r.next();
    // rolling
    const roll = this.tyre.bp(n1) * 1.1 + this.tyreHi.hp(n1) * 0.05;
    this.rum.run(n2); const rumble = this.rum.low * 0.9 + this.cav.bp(n2) * 0.35;
    let t = roll * L.roll, low = rumble * (L.roll * 1.5 + (L.grav * 0.8 + L.verge * 0.8 + L.brick * 0.5) * Math.min(1, this.v / 18));
    // brick joints: a buzz, never quite even
    if (L.brick > 0.002) {
      this.brP += this.brStep * this.brJ; let hit = 0;
      if (this.brP >= 1) { this.brP -= 1; this.brJ = q.pick(0.62, 1.6); hit = 0.25 + 0.75 * q.unit(); this.brA = hit; }   // (laid by hand: no two gaps alike)
      this.brA *= 1 - 700 / sr;
      const x = this.brA * (0.55 + 0.45 * n1);
      t += this.brC.bp(x) * L.brick * 0.75; low += this.brB.bp(x) * L.brick * 0.45;
    }
    // slab joints: front axle, then the rear
    let th = this.thK || 0; this.thK = 0;
    if (L.slab > 0.002) {
      this.jF += this.jStep;
      if (this.jF >= 1) { this.jF -= 1; th += L.slab * q.pick(0.15, 0.26); if (this.jR < 0) this.jR = this.jWait; }
      if (this.jR >= 0 && (this.jR -= 1) < 0) th += L.slab * q.pick(0.11, 0.2);
    }
    const thud = this.th.run(th * 0.9);
    low += thud * 0.8; t += thud * 0.35;
    // loose stones
    const g = L.grav + L.verge;
    if (g > 0.002) {
      if (q.unit() < this.grRate) { const k = (q.unit() * 3) | 0, a = q.unit(); this.grE[k] += (0.25 + 2.2 * a * a * a) * this.grAmp; }
      let s = 0;
      for (let k = 0; k < 3; k++) { this.grE[k] *= 1 - [900, 1500, 2400][k] / sr; s += this.gr[k].bp(this.grE[k] * n1) * [1.0, 0.9, 0.55][k]; }
      t += s * (L.grav * 1.35 + L.verge * 0.55);
      low += this.dig.bp(n2) * (0.42 * L.grav + 0.3 * L.verge) * Math.min(1, this.v / 15);
      let pg = 0; if (q.unit() < this.pingRate) pg = q.pick(0.3, 1.2);
      low += this.ping.run(pg * 0.5) * 0.4;
      t += this.grass.bp(n2) * L.verge * 0.10 * Math.min(1.2, this.v / 14);
      t += this.dig.band * L.dig * 1.1;
    }
    this.tyres = t; this.low = low;
    // sliding on hard ground: each tyre sticks and slips; the pitch wanders and never holds still
    let sk = 0;
    for (let i = 0; i < 4; i++) {
      const o = this.sq[i]; if (o.a < 0.003) continue;
      o.wob += (r.next() * 1.0 - o.wob) * 0.0028;
      o.ph += o.f * (1 + 1.5 * o.wob) / sr; if (o.ph > 1) o.ph -= 1;
      const p = TAU * o.ph, bend = Math.sin(p + 0.9 * Math.sin(p));
      sk += (bend + 0.35 * Math.sin(2 * p + 0.6) + 0.22 * Math.sin(3 * p)) * o.a * o.a * (0.62 + 0.38 * n1 + 6 * o.wob);
    }
    this.sqB.run(sk);
    this.skid = (sk * 0.42 + this.sqB.band * 0.35) * 0.42 * this.absG + this.scrub.bp(n2) * L.scrub * this.absG;
    // water under the tyres
    let wa = 0;
    if (L.wet > 0.002 || this.splE > 0.002) {
      this.splE *= 1 - 5.5 / sr; const a = L.wet + this.splE;
      this.wet.run(n1); wa = (this.wet.band * 0.55 + this.wet.high * 0.10) * a + this.wetL.bp(n2) * (0.35 * L.wet + 1.3 * this.splE);
    }
    this.water = wa;
    // the air past the car
    this.wind = L.air > 0.0005 ? (this.airA.bp(n2) * 0.85 + this.airB.bp(n1) * 0.35) * L.air : 0;
    // the body scraping along something: metal dragged over grit
    let sc = 0;
    if (L.scrape > 0.002) {
      if (q.unit() < this.scrRate) this.scE = q.pick(0.4, 1.4);
      this.scE *= 1 - 140 / sr;
      const x = n1 * (0.22 + this.scE); for (const m of this.scr) sc += m.s.bp(x) * m.a;
      sc *= L.scrape * 0.42;
    }
    this.body = sc;
  }
}

// ---------------------------------------------------------------- hits
// A hit is built from what gets hit: a low thud (the car's mass), the body's sheet metal crumpling (many short knocks
// close together, longer the harder the hit), the thing itself ringing (a rail rings, a wall doesn't), glass and grit.
const spread = (r, n, lo, hi, t0, t1, a) => Array.from({ length: n }, () => { const u = r.unit(), f = lo * Math.pow(hi / lo, u); return [f, t0 + (t1 - t0) * (1 - u) * r.pick(0.6, 1.2), a * r.pick(0.4, 1)]; });
export const HIT_KINDS = {
  //        thud, crumple, own: [n, lo Hz, hi Hz, decay s hi, lo, level], grit, brightness
  wall:    { thud: 1.0, crumple: 1.0, own: null, grit: 0.7 },          // houses, rock: dead and hard
  rail:    { thud: 0.6, crumple: 0.8, own: [9, 190, 2600, 0.15, 1.3, 0.5], grit: 0.1 },   // a steel beam on posts rings on
  barrier: { thud: 0.9, crumple: 0.7, own: [5, 240, 1100, 0.03, 0.09, 0.5], grit: 1.0 },  // stones, gabions, boulders
  trunk:   { thud: 1.1, crumple: 0.8, own: [5, 110, 620, 0.05, 0.16, 0.8], grit: 0.2 },   // wood: a deep knock
  ground:  { thud: 1.2, crumple: 1.0, own: null, grit: 0.5 },          // landing on the side or the roof
  pot:     { thud: 0.05, crumple: 0, own: [12, 850, 6200, 0.03, 0.10, 0.9], shards: 14, grit: 0.35 },   // fired clay
  basket:  { thud: 0.05, crumple: 0, own: [6, 500, 2600, 0.01, 0.03, 0.4], shards: 7, grit: 0.4 },
  wood:    { thud: 0.25, crumple: 0, own: [9, 210, 1700, 0.03, 0.09, 1.0], shards: 6, grit: 0.15 },     // crates, firewood, fences
};
export class Hits {
  constructor(sr, seed = 23) { this.sr = sr; this.r = new Rnd(seed); this.v = []; this.out = 0; this.pan = 0; this.left = 0; this.right = 0; }
  // power 0..1 (a 60 km/h square hit is 1), pan -1..1
  add(kind, power, pan = 0) {
    const K = HIT_KINDS[kind] || HIT_KINDS.wall, r = this.r, sr = this.sr, p = clamp(power, 0.02, 1.3);
    if (this.v.length >= 5) this.v.shift();
    const big = K.crumple * smooth(0.10, 0.8, p);
    const knocks = [];                                               // [time s, strength]
    if (K.crumple) for (let k = 0, t = 0; k < 3 + 26 * big; k++) { knocks.push([t, (k ? r.pick(0.15, 0.7) : 1) * Math.exp(-t / (0.10 + 0.22 * big))]); t += r.pick(0.002, 0.012 + 0.03 * k / 20); }
    const own = K.own ? new Modes(sr, spread(r, K.own[0], K.own[1], K.own[2], K.own[3], K.own[4], K.own[5])) : null;
    const shards = []; for (let k = 0; k < (K.shards || 0) * (0.5 + p); k++) shards.push([0.01 + 0.45 * r.unit() * r.unit(), r.pick(0.08, 0.5)]);
    this.v.push({
      t: 0, p, K, pl: Math.cos((pan + 1) * Math.PI / 4), pr: Math.sin((pan + 1) * Math.PI / 4),
      thud: new Modes(sr, [[46 + 10 * r.unit(), 0.32, 1], [83, 0.22, 0.8], [148, 0.14, 0.45]]),
      metal: K.crumple ? new Modes(sr, spread(r, 30, 170, 6500, 0.008, 0.07 + 0.08 * big, 0.42)) : null, knocks, ki: 0, e: 0,
      own, shards: shards.sort((a, b) => a[0] - b[0]), si: 0, se: 0,
      big, cr: K.crumple * (0.35 + 0.65 * big), crush: new Svf(sr, 1500, 0.4),
      glass: p > 0.55 && K.crumple ? new Modes(sr, spread(r, 9, 3300, 9800, 0.04, 0.16, 0.5)) : null, ge: 0,
      grit: new Svf(sr, 1500, 0.6), gritE: 1, life: 1.0 + 1.6 * big + (kind === 'rail' ? 1.2 : 0),
    });
  }
  sample() {
    let L = 0, R = 0; const r = this.r, sr = this.sr, dt = 1 / sr;
    for (let i = this.v.length - 1; i >= 0; i--) {
      const h = this.v[i], K = h.K, n = r.next();
      const first = h.t === 0;
      while (h.ki < h.knocks.length && h.knocks[h.ki][0] <= h.t) { h.e = Math.max(h.e, h.knocks[h.ki][1]); h.ki++; }
      h.e *= 1 - 420 / sr;
      let s = h.thud.run(first ? K.thud : 0) * 1.1;
      if (h.metal) { h.cr *= 1 - 13 / (sr * (0.35 + h.big)); const c = h.crush.bp(n) * h.cr; s += h.metal.run((h.e * 1.2 + h.cr * 0.2) * n) * 0.10 + h.e * n * 0.5 + c * 1.3 + h.crush.high * h.cr * 0.5; }
      if (h.own) {
        while (h.si < h.shards.length && h.shards[h.si][0] <= h.t) h.se = h.shards[h.si++][1];
        const x = first ? 0.9 : h.se * 0.8; h.se = 0;
        s += h.own.run(x) * 0.36;
      }
      if (h.glass) { if (h.t < 0.7 && r.unit() < 70 * (1 - h.t / 0.7) / sr) h.ge = r.unit(); s += h.glass.run(h.ge) * 0.14 * h.p; h.ge = 0; }   // splinters, each its own little ping
      h.gritE *= 1 - 7 / sr;
      s += h.grit.bp(n) * h.gritE * K.grit * 0.22;
      s *= Math.pow(h.p, 0.8) * Math.min(1, (h.life - h.t) * 12);
      L += s * h.pl; R += s * h.pr;
      h.t += dt; if (h.t >= h.life) this.v.splice(i, 1);
    }
    this.left = L * 1.41; this.right = R * 1.41;
  }
}
