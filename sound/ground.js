// What the car does to the ground and the air, as sound: the tyres rolling on each kind of road, sliding, water under
// them, the air rushing past, the body scraping (hits: crash.js). Made from the physics' own numbers, no recordings.
//
//   asphalt  a broad rush round 800-1,000 Hz (where tyre noise peaks on real roads) over a low rumble
//   brick    a buzz whose pitch is speed / 0.11 m, the joints between the bricks
//   slabs    a thud for the front axle, then the rear, at every joint (0.8 m, as ride.js has them)
//   gravel   thousands of little stones, each its own click, and now and then one on the floor of the car
//   verge    softer: earth, grass, a few stones
//   sliding  on hard ground the rubber sticks and slips hundreds of times a second: a squeal. On loose ground it digs.
import { Rnd, Pole, Svf, Modes, TAU, clamp, smooth } from './kit.js';
import { Scrape } from './crash.js';

export const SURFACE_LIST = ['asphalt', 'brick', 'slabs', 'gravel', 'verge'];
const SAME = { dirt: 'verge', sand: 'verge' };      // (an earth track and river sand sound as the roadside does: soft, a few stones)
export const soundOf = (surface) => Math.max(0, SURFACE_LIST.indexOf(SAME[surface] || surface));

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
    this.rub = new Scrape(sr, new Rnd(seed + 9));
    this.v = 0; this.tyres = 0; this.low = 0; this.skid = 0; this.wind = 0; this.body = 0; this.water = 0;
    this.lv = { roll: 0, brick: 0, slab: 0, grav: 0, verge: 0, wet: 0, air: 0, scrape: 0, scrub: 0, dig: 0 }; this.now = { ...this.lv };
  }
  // s: { v m/s, surface 0-4, slide [front, rear] 0..1, slideV m/s, press 0..1.5 (how loaded the sliding tyres are),
  //      water m, scrape 0..1, scrapeV m/s, scrapeOn what it scrapes along (RUB in crash.js), bump m/s, abs 0..1, gust m/s }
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
    T.scrape = s.scrape * smooth(0.6, 9, s.scrapeV);                  // (leaning still against a wall makes no sound)
    const e = 1 - Math.exp(-dt / 0.03);
    for (const key in T) this.now[key] += (T[key] - this.now[key]) * e;
    for (const q of this.sq) { q.a += (q.to - q.a) * (1 - Math.exp(-dt / (q.to > q.a ? 0.05 : 0.09))); q.f += (q.fTo - q.f) * k; }
    this.tyre.set(700 + 260 * Math.min(1.6, u), 0.75);
    this.brStep = Math.max(0.0001, v / 0.11 / sr); this.jStep = v / 0.8 / sr; this.jWait = v > 0.5 ? 2.672 / v * sr : 1e9;
    this.grRate = (0.9 * w[3] + 0.28 * w[4]) * Math.min(1, v / 2) * (90 + 42 * v) / sr + loose * slide * 1300 / sr;
    this.pingRate = (w[3] * Math.max(0, v - 5) * 0.55 + loose * slide * 7) / sr;
    this.grAmp = 0.35 + 0.65 * Math.min(1.3, v / 22);
    this.absA = s.abs || 0; this.absP = (this.absP || 0) + 13 * dt; this.absG = 1 - this.absA * (this.absP % 1 < 0.5 ? 0.75 : 0);
    this.rub.block(s.scrapeOn, s.scrapeV);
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
    // the body scraping along something (crash.js)
    this.body = L.scrape > 0.002 ? this.rub.sample(n1) * L.scrape * 0.75 : 0;
  }
}
