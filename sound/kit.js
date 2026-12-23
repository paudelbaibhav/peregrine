// Small sound building blocks, plain maths (no browser), used by every sound of the game and by the tests in Node.
// Everything runs one sample at a time; nothing here makes an object while sound is playing.

export const TAU = 2 * Math.PI;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const db = (d) => Math.pow(10, d / 20);

// white noise (xorshift32): next() is -1..1, unit() 0..1. The same seed gives the same sound, so tests repeat.
export class Rnd {
  constructor(seed = 1) { this.s = (seed * 2654435761) | 0 || 1; }
  next() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s * 4.656612875245797e-10; }
  unit() { return (this.next() + 1) * 0.5; }
  pick(a, b) { return a + (b - a) * this.unit(); }
}

// one-pole low-pass; hp() gives what it takes away
export class Pole {
  constructor(sr, f) { this.sr = sr; this.y = 0; this.set(f); }
  set(f) { this.a = 1 - Math.exp(-TAU * Math.min(f, this.sr * 0.45) / this.sr); }
  lp(x) { return (this.y += this.a * (x - this.y)); }
  hp(x) { return x - (this.y += this.a * (x - this.y)); }
}

// state-variable filter (Simper's trapezoidal form: stays stable while its frequency moves). After run(x): .low .band .high
export class Svf {
  constructor(sr, f, q = 0.7) { this.sr = sr; this.s1 = 0; this.s2 = 0; this.low = 0; this.band = 0; this.high = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q; const g = Math.tan(Math.PI * Math.min(f, this.sr * 0.45) / this.sr), k = 1 / q;
    this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
  }
  run(x) {
    const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
    this.low = v2; this.band = v1 * this.k; this.high = x - this.band - v2;     // band: 1 at its middle, whatever its width
    return this.low;
  }
  bp(x) { this.run(x); return this.band; }
}

// a delay line read between its samples
export class Delay {
  constructor(max) { let n = 1; while (n < max + 4) n <<= 1; this.b = new Float32Array(n); this.m = n - 1; this.i = 0; }
  push(x) { this.i = (this.i + 1) & this.m; this.b[this.i] = x; }
  read(d) { const k = d | 0, f = d - k, i = this.i - k; return this.b[i & this.m] * (1 - f) + this.b[(i - 1) & this.m] * f; }
}

// a ringing body (metal sheet, clay pot, bell): a set of decaying tones, struck by hit() or fed by run(x)
export class Modes {
  // list: [frequency Hz, time to fall 60 dB s, strength]
  constructor(sr, list) {
    const n = this.n = list.length;
    this.c = new Float64Array(n); this.r2 = new Float64Array(n); this.g = new Float64Array(n); this.y1 = new Float64Array(n); this.y2 = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const [f, t60, a] = list[i], r = Math.pow(0.001, 1 / (t60 * sr)), w = TAU * Math.min(f, sr * 0.45) / sr;
      this.c[i] = 2 * r * Math.cos(w); this.r2[i] = r * r; this.g[i] = a * Math.sin(w);
    }
  }
  run(x) {
    let s = 0;
    const { n, c, r2, g, y1, y2 } = this;
    for (let i = 0; i < n; i++) { const y = c[i] * y1[i] - r2[i] * y2[i] + g[i] * x; y2[i] = y1[i]; y1[i] = y; s += y; }
    return s;
  }
}

// Whose turn it is. The world speaks one thing at a time and leaves long gaps: every bird, voice, bell or bleat that comes by chance asks here
// first (Susheel's first drive, Dec 23: "too repetitive, too much, everywhere on the map"). Slowly 7 to 18 s apart, at speed 22 to 55 s, and the same kind not again
// for a minute and a half
export class Turns {
  constructor(r) { this.r = r; this.t = 0; this.next = r.pick(2, 6); this.last = {}; this.pace = 1; this.count = 0; }
  block(dt, speed) { this.t += dt; this.pace = 1 + 2.1 * smooth(4, 16, speed); }
  ask(kind) {
    if (this.t < this.next || this.t < (this.last[kind] ?? -1e9)) return false;
    this.last[kind] = this.t + 90; this.next = this.t + this.r.pick(7, 18) * this.pace; this.count++; return true;
  }
}

// a value that glides to its target, once per block (tau s), with a straight ramp inside the block
export class Glide {
  constructor(v = 0, tau = 0.03) { this.v = v; this.to = v; this.tau = tau; this.d = 0; this.x = v; }
  block(n, sr) { this.x = this.v; const next = this.v + (this.to - this.v) * (1 - Math.exp(-n / (this.tau * sr))); this.d = (next - this.v) / n; this.v = next; }
  next() { return (this.x += this.d); }
}
