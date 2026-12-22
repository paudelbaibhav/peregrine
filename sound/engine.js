// The engine's own sound, built from the engine: no recording. Every cylinder's bang is worked out from the crank's
// angle, then sent down the car's own pipes. This is how the racing games that do it best make a car they can't record
// (Gran Turismo's AES: a virtual crankshaft fires each cylinder's pulse into virtual manifold pipes, a muffler and a
// tailpipe) and it follows Baldan, Lachambre, Delle Monache and Boussard, "Physically informed car engine sound
// synthesis for virtual and augmented environments" (2015). Sources: SOUND_NOTES.md.
//
//   crank -> exhaust valve opens -> pressure pulse per cylinder (a sharp blowdown, then the piston's push)
//         -> its own header pipe (length = delay; unequal lengths make the boxer rumble) -> turbo (smooths, adds hiss)
//         -> main pipe (reflects at its open end) -> muffler (four short chambers) -> tailpipe        = EXHAUST
//   intake valve opens -> air rushing in (noise shaped by the valve) -> airbox resonance, louder with the throttle = INTAKE
//   the bang and the injectors through the block                                                      = MECH
//   the turbo's shaft whistle, and the air let go when you lift                                       = TURBO
//
// Everything about one car is in its own settings (the car file's `sound`), so another car gets another engine.
import { Rnd, Pole, Svf, Delay, TAU, clamp } from './kit.js';

export const ENGINE_DEFAULTS = {
  // firing: each cylinder's place in the 720-degree cycle (deg) and its header pipe (m)
  cylinders: [{ at: 0, pipe: 0.5 }, { at: 180, pipe: 0.5 }, { at: 360, pipe: 0.5 }, { at: 540, pipe: 0.5 }],
  uneven: 0.10,          // how much one cylinder's bang differs from the next, always the same way (gives the half orders)
  jitter: 0.07,          // and from one turn to the next, at random; more at idle
  pipe: 3.2, tail: [0.23, 0.31, 0.43, 0.57], muffle: 0.45, cutoff: 2300,   // main pipe m, muffler chambers m, how much they reflect, Hz
  airbox: [[92, 1.8, 1.0], [205, 1.8, 0.8], [410, 1.6, 0.7], [760, 1.5, 0.5]],             // intake resonances: Hz, sharpness, strength
  block: [[165, 3, 0.8], [430, 4, 0.6], [980, 5, 0.45], [2150, 5, 0.3]],   // the block and covers ringing
  turbo: { shaft: 170000, whistle: 0.5, up: 0.45, down: 0.9, from: 1500, full: 3000, vent: 0.7, flutter: 0.15 },
  pops: 0.25,            // crackles when you lift at high revs
  idle: 800, redline: 6100,
};

export class Engine {
  constructor(sr, spec = {}, seed = 3) {
    const S = this.S = { ...ENGINE_DEFAULTS, ...spec, turbo: spec.turbo === null ? null : { ...ENGINE_DEFAULTS.turbo, ...(spec.turbo || {}) } };
    this.sr = sr; this.rnd = new Rnd(seed); this.rq = new Rnd(seed + 9);
    const n = S.cylinders.length;
    this.n = n;
    this.at = S.cylinders.map((c) => c.at / 720);
    this.pipe = S.cylinders.map((c) => c.pipe);
    // the same small difference between cylinders every time (no two are quite equal)
    this.lean = S.cylinders.map((_, i) => 1 + S.uneven * [1, -0.7, 0.35, -0.9, 0.6, -0.2, 0.8, -0.5][i % 8]);
    this.amp = this.lean.slice(); this.prev = new Float64Array(n); this.sharp = new Float64Array(n).fill(1); this.wait = new Float64Array(n).fill(20);
    this.runner = S.cylinders.map((c) => new Delay(sr * 0.012));
    this.cyc = 0;
    this.rpm = S.idle; this.load = 0; this.spool = 0; this.boost = 0;
    this.state = 0; this.t = 0;          // 0 off, 1 the starter turning it, 2 running
    this.flare = 0;
    this.gas = 0;                        // what the cylinders really burn (0 with the fuel cut)
    this.cutT = 0; this.cut = false;     // the rev limiter
    this.turb1 = new Pole(sr, 2200); this.turb2 = new Pole(sr, 3200); this.flowN = new Svf(sr, 1900, 0.45);
    this.main = new Delay(sr * 0.06); this.mainLp = new Pole(sr, 1700);
    this.ch = S.tail.map((L) => new Delay(sr * 0.01)); this.chLen = S.tail.map((L) => 2 * L / 480 * sr);
    this.outLp = new Pole(sr, S.cutoff); this.outLp2 = new Pole(sr, S.cutoff * 2.4); this.dc = new Pole(sr, 22); this.rad = new Pole(sr, 420);
    this.box = S.airbox.map(([f, q]) => new Svf(sr, f, q)); this.airN = new Svf(sr, 900, 0.7); this.inDc = new Pole(sr, 30);
    this.blk = S.block.map(([f, q]) => new Svf(sr, f, q)); this.tick = new Svf(sr, 4200, 1.6); this.tickE = 0;
    this.wh = 0; this.whN = new Svf(sr, 2000, 14); this.vib = 0; this.hiss = new Pole(sr, 3500);
    this.ventE = 0; this.ventF = 1; this.ventB = new Svf(sr, 1800, 1.1); this.ventP = 0;
    this.popE = 0; this.popN = new Svf(sr, 420, 0.8); this.overrun = 0;
    this.gearPh = 0; this.stP = 0; this.stN = new Svf(sr, 900, 1.5);
    this.exhaust = 0; this.intake = 0; this.mech = 0; this.turbo = 0;
  }
  start() { if (this.state === 0) { this.state = 1; this.t = 0; } }
  stop() { this.state = 0; this.t = 0; }

  // once per block: rpm and load are where the car's own engine is now (load 0..1: how far the throttle is open)
  // gear: +1 shaft speed (rev/s) for the gearbox whine, reverse: true for its straight-cut gears
  block(n, { rpm, load, shaft = 0, reverse = 0 }) {
    const sr = this.sr, S = this.S, dt = n / sr;
    this.t += dt;
    let to = rpm;
    if (this.state === 0) to = 0;
    else if (this.state === 1) { to = 235 + 55 * Math.sin(this.t * 52); load = 0; if (this.t > 0.62) { this.state = 2; this.t = 0; this.flare = 1; } }
    else { this.flare *= Math.exp(-dt / 0.32); to = rpm + this.flare * 750 * (1 - rpm / S.redline); }
    // the rev limiter: fuel off at the redline, back on a moment later, so it stutters
    const atTop = this.state === 2 && rpm > S.redline - 25 && load > 0.4;
    this.cutT -= dt;
    if (atTop && this.cutT <= 0) { this.cut = !this.cut; this.cutT = this.cut ? 0.062 : 0.055; }
    if (!atTop) this.cut = false;
    if (this.cut) to -= 130;
    const k = 1 - Math.exp(-dt / (this.state === 1 ? 0.05 : 0.018));
    const r1 = this.rpm + (to - this.rpm) * k;
    this.rpm0 = this.rpm; this.rpmD = (r1 - this.rpm) / n; this.rpm = r1;
    // the throttle plate moves in about 50 ms
    const was = this.load;
    this.load += ((this.cut ? 0 : load) - this.load) * (1 - Math.exp(-dt / (load > this.load ? 0.05 : 0.035)));
    this.load0 = was; this.loadD = (this.load - was) / n;
    // the turbo: its shaft needs exhaust to spin up, and coasts down after a lift
    const T = S.turbo;
    if (T) {
      const flow = clamp((this.rpm - T.from) / (T.full - T.from), 0, 1.25) * this.load;
      const want = Math.min(1, 0.12 * Math.min(1, this.rpm / 3000) + 0.95 * Math.pow(Math.min(1, flow), 0.7));
      const tau = want > this.spool ? T.up * (1.7 - 0.9 * Math.min(1, this.rpm / 4000)) : T.down;
      this.spool += (want - this.spool) * (1 - Math.exp(-dt / tau));
      const boost = this.spool * this.spool;
      // lifting with boost in the pipes: the valve lets it go
      if (load < 0.15 && boost > 0.25 && this.armed) { this.ventE = boost; this.ventF = 1; this.armed = false; }
      if (load > 0.5) this.armed = true;
      this.boost = boost;
      this.ventE *= Math.exp(-dt / 0.13); this.ventF *= Math.exp(-dt / 0.35);
      this.ventB.set(750 + 2300 * this.ventF, 1.1);
      this.whF = this.spool * (0.80 + 0.20 * Math.min(1, this.rpm / S.redline)) * T.shaft / 60;   // (more air at high revs: the shaft still climbs at full boost)
      this.whN.set(clamp(this.whF, 200, 9000), 7);
      this.whA = T.whistle * Math.pow(this.spool, 3) * (0.25 + 0.75 * this.load);
    }
    // overrun: a lift from high revs burns a little fuel in the pipe
    this.overrun = this.load < 0.06 && this.rpm > 2700 && this.state === 2 ? Math.min(1, this.overrun + dt * 6) * Math.exp(-dt / 1.1) : 0;
    this.popRate = S.pops * this.overrun * (this.rpm / S.redline) * 26 / sr;
    // hot gas is quicker: the pipes sound shorter under load
    const c = 480 + 130 * this.load;
    for (let i = 0; i < this.n; i++) this.wait[i] = 1 + this.pipe[i] / c * sr;
    this.mainD = 2 * S.pipe / c * sr;
    const rev = clamp(this.rpm / S.redline, 0, 1);
    this.turb1.set(1300 + 4200 * this.load + 1400 * rev); this.turb2.set(3200 + 5200 * this.load);
    this.outLp.set(S.cutoff * (0.75 + 0.55 * this.load + 0.35 * rev));
    this.rise = 9 + 0.0021 * this.rpm * (1 - 0.35 * this.load);      // deg of crank: the blowdown's rise, partly fixed in time
    this.jit = S.jitter * (1 + 2.2 * Math.max(0, 1 - this.rpm / 1800));
    this.shaft = shaft; this.reverse = reverse;
    this.tick0 = 0.09 * clamp((1700 - this.rpm) / 800, 0, 1);         // ticking over it burns a fuller charge than when it is dragged along
  }

  // one sample: sets exhaust, intake, mech, turbo
  sample() {
    const S = this.S, sr = this.sr, rnd = this.rnd, rq = this.rq;
    const rpm = (this.rpm0 += this.rpmD), load = (this.load0 += this.loadD);
    if (rpm < 5 && this.state === 0) { this.exhaust *= 0.999; this.intake *= 0.999; this.mech *= 0.999; this.turbo *= 0.999; return; }
    this.cyc += rpm / 120 / sr; if (this.cyc >= 1) this.cyc -= 1;
    const run = this.state === 2 ? 1 : 0;
    const bang = run * (0.13 + this.tick0 + 0.87 * load * (0.62 + 0.38 * this.boost)), push = 0.05 + 0.22 * load, rise = this.rise;
    const breath = 0.16 + 0.84 * load;
    let ex = 0, inn = 0, knock = 0;
    for (let i = 0; i < this.n; i++) {
      let p = this.cyc - this.at[i]; if (p < 0) p += 1;
      if (p < this.prev[i]) {                                 // this cylinder's exhaust valve opens: a new bang, never quite the last one
        this.amp[i] = this.lean[i] * (1 + this.jit * (rnd.next() + rnd.next())); this.sharp[i] = 1 + 0.22 * rnd.next();
        this.tickE = Math.max(this.tickE, 0.5 + 0.5 * rnd.unit());
      }
      this.prev[i] = p;
      const deg = p * 720;
      let e = 0;
      if (deg < 250) {
        const x = deg / (rise * this.sharp[i]);
        e = this.amp[i] * (bang * x * Math.exp(1 - x) * (x < 14 ? 1 : 0) + push * Math.sin(Math.PI * deg / 250));
      } else if (deg < 480) { const x = (deg - 250) / 42; inn += this.amp[i] * x * Math.exp(1 - x) * Math.min(1, (480 - deg) / 40); }   // the intake stroke: a sharp first gulp
      else if (deg > 575 && deg < 620) knock += this.amp[i] * Math.sin(Math.PI * (deg - 575) / 45);          // the burn, through the block
      const R = this.runner[i]; R.push(e); ex += R.read(this.wait[i]);
    }
    // --- exhaust: through the turbo, down the pipe, through the muffler, out
    const w = rnd.next();
    const flow = this.flowN.bp(w) * ex * (0.14 + 0.50 * load);          // the gas itself hisses, strongest in each pulse
    let x = this.turb2.lp(this.turb1.lp(ex)) + flow;
    if (this.popRate > 0 && rq.unit() < this.popRate) this.popE = 0.5 + 1.1 * rq.unit();
    this.popE *= 1 - 260 / sr;
    if (this.popE > 0.003) x += this.popN.bp(rnd.next()) * this.popE * 2.4;
    x = this.dc.hp(x);
    x = Math.tanh(x * 0.85) / 0.85;                                       // loud pressure waves steepen and flatten
    const back = this.mainLp.lp(this.main.read(this.mainD));
    const m = x - 0.52 * back; this.main.push(m);
    let y = 0;
    for (let k = 0; k < this.ch.length; k++) { const D = this.ch[k], v = m + S.muffle * D.read(this.chLen[k]) * (k & 1 ? -1 : 1); D.push(v); y += v; }
    y /= this.ch.length;
    y = this.outLp2.lp(this.outLp.lp(y)) + 0.16 * flow;
    this.exhaust = y * 0.62 + 0.95 * this.rad.hp(y);                     // a small open pipe sends out the higher tones better
    // --- intake: the air each cylinder draws, through the throttle and the airbox
    const air = inn * breath, an = this.airN.bp(rnd.next());
    const src = this.inDc.hp(air) * 0.8 + an * air * 0.55 * (0.35 + 0.65 * rpm / S.redline);
    let ib = src * 0.12;
    for (let k = 0; k < this.box.length; k++) ib += this.box[k].bp(src) * S.airbox[k][2];
    this.intake = ib;
    // --- the block: each burn, and the injectors' and valves' ticking (easy to hear at idle)
    this.tickE *= 1 - 900 / sr;
    const kn = knock * (0.12 + 0.6 * load) * run + rnd.next() * 0.03 * (rpm / S.redline);
    let mb = 0;
    for (let k = 0; k < this.blk.length; k++) mb += this.blk[k].bp(kn) * S.block[k][2];
    mb += this.tick.bp(rnd.next() * this.tickE) * 0.20 * run;
    // the starter motor, straining against each compression
    if (this.state === 1) {
      this.stP += (rpm * 13 / 60) / sr; if (this.stP > 1) this.stP -= 1;
      const strain = 0.6 + 0.4 * Math.sin(this.cyc * TAU * this.n);
      mb += (0.30 * (this.stP * 2 - 1) + 0.35 * this.stN.bp(rnd.next())) * strain;
    }
    // the gearbox: a faint whine, loud in reverse (straight-cut gears)
    if (this.shaft > 0.5) {
      this.gearPh += this.shaft * (this.reverse ? 23 : 31) / sr; if (this.gearPh > 1) this.gearPh -= Math.floor(this.gearPh);
      const g = Math.sin(TAU * this.gearPh) + 0.35 * Math.sin(2 * TAU * this.gearPh);
      mb += g * (this.reverse ? 0.10 : 0.010) * (0.4 + 0.6 * load);
    }
    this.mech = mb;
    // --- turbo: shaft whistle (a tone with a little breath round it), rushing air, the vent when you lift
    if (S.turbo) {
      this.vib += (rnd.next() - this.vib) * 0.0008;
      this.wh += this.whF * (1 + 0.25 * this.vib) / sr; if (this.wh > 1) this.wh -= 1;
      const n0 = rnd.next(), tone = Math.sin(TAU * this.wh) * 0.035 + this.whN.bp(n0) * 0.55;
      let t = tone * this.whA + this.hiss.hp(n0) * 0.05 * this.boost * load;
      if (this.ventE > 0.002) {
        this.ventP += 27 / sr; if (this.ventP > 1) this.ventP -= 1;
        const fl = 1 - S.turbo.flutter * (0.5 + 0.5 * Math.sin(TAU * this.ventP));
        t += this.ventB.bp(rnd.next()) * this.ventE * S.turbo.vent * fl;
      }
      this.turbo = t;
    }
  }
}
