// Real recordings, laid under or in place of the made sounds. None ships with the game yet; one that Susheel downloads
// goes in sound/files/ with a line in sound/files/list.json (SOUND_NOTES.md section 5 says which and where).
// A recording never runs round in a loop: two heads read it, each from a new random spot, one fading into the other,
// so even a short one can't be learned.
import { Rnd, Glide } from './kit.js';

export const SLOTS = ['city', 'forest', 'river', 'fall', 'mountain', 'asphalt', 'gravel', 'crash'];
export class Tape {
  // data: [left, right] samples at `rate`; gain: how loud next to the made sounds
  constructor(sr, { slot, data, rate = sr, gain = 1 }, seed = 71) {
    this.sr = sr; this.slot = slot; this.L = data[0]; this.R = data[1] || data[0]; this.n = this.L.length; this.up = rate / sr; this.gain = gain;
    this.r = new Rnd(seed + slot.length * 7); this.level = new Glide(0, slot === 'asphalt' || slot === 'gravel' ? 0.08 : 0.9);
    this.once = slot === 'crash'; this.fade = Math.min(1.5 * sr, this.n / this.up / 4);
    this.heads = [this.head(), null]; this.shot = null; this.left = 0; this.right = 0;
  }
  head() { const len = Math.min(this.n / this.up - 4, this.sr * this.r.pick(9, 22)); return { p: this.r.unit() * Math.max(0, this.n - 4 - len * this.up), t: 0, len }; }
  strike(power) { if (this.once) this.shot = { p: 0, g: power * this.gain, up: this.up * this.r.pick(0.9, 1.1) }; }
  read(x, p) { const i = p | 0, f = p - i; return x[i] * (1 - f) + x[i + 1] * f; }
  sample() {
    this.left = this.right = 0;
    if (this.once) {
      const s = this.shot; if (!s) return; if (s.p >= this.n - 2) { this.shot = null; return; }
      this.left = this.read(this.L, s.p) * s.g; this.right = this.read(this.R, s.p) * s.g; s.p += s.up; return;
    }
    const g = this.level.next() * this.gain, H = this.heads;
    for (let k = 0; k < 2; k++) {
      const h = H[k]; if (!h) continue;
      const e = Math.sin(Math.PI / 2 * Math.min(1, h.t / this.fade, (h.len - h.t) / this.fade));
      if (g > 1e-4) { this.left += this.read(this.L, h.p) * e * g; this.right += this.read(this.R, h.p) * e * g; }
      h.p += this.up; h.t++;
      if (h.t >= h.len - this.fade && !H[1 - k]) H[1 - k] = this.head();
      if (h.t >= h.len) H[k] = null;
    }
  }
}
