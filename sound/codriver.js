// The co-driver's voice in the audio thread (which words, and when: ../codriver.js). It plays short recordings (files/codriver/, or anyone's own: SOUND_NOTES.md),
// one breath at a time, close and dry as over an intercom, so there is no echo and no pan on it.
// The car leads the sound, so the voice goes by the engine: it sits a fixed step under it, louder only as the engine gets louder, and never shouts at idle.
// Not saying anything it adds exactly nothing: the rest of the game's sound is the same to the last bit.
import { clamp, mix } from './kit.js';

export const VOICE = {
  under: [1.5, 0.55],     // how loud next to the engine (its own loudness times this), from outside the car and from the seat, where less of the rest is in the way
  least: 0.045, most: 0.20,   // and between these: at idle and on the limiter
  gap: 0.05,              // s between two recordings of one breath
  give: 0.35,             // what is left of it for a moment while a crash bangs
};
export class CoDriver {
  constructor(sr) { this.sr = sr; this.clips = {}; this.took = {}; this.line = []; this.now = null; this.out = 0; this.loud = 0; this.g = 0; this.sum = 0; this.n = 0; this.wait = 0; }
  // one recording: several of the same name take turns
  load(name, data, rate) { let s = 0, k = 0; for (const x of data) if (Math.abs(x) > 0.02) { s += x * x; k++; } (this.clips[name] ||= []).push({ data, up: rate / this.sr, level: 0.24 / Math.max(0.02, Math.sqrt(s / Math.max(1, k))) }); }      // (level: whoever records them, all are equally loud)
  say(names) { this.line = names.filter((w) => this.clips[w]); this.now = null; this.next(); }
  hush() { this.line = []; if (this.now) this.now.end = Math.min(this.now.end, this.now.t + 0.06 * this.sr); }
  next() { const w = this.line.shift(); if (!w) { this.now = null; return; } const L = this.clips[w], i = this.took[w] = ((this.took[w] ?? -1) + 1) % L.length, c = L[i]; this.now = { c, p: 0, t: 0, end: c.data.length / c.up }; this.last = w; }
  get busy() { return !!this.now; }
  // once a block: how loud the engine was in it (its own bus)
  block(n, inside = 0) { this.loud += (Math.sqrt(this.sum / Math.max(1, this.n)) - this.loud) * (1 - Math.exp(-n / (0.35 * this.sr))); this.sum = 0; this.n = 0; this.to = clamp(this.loud * mix(...VOICE.under, inside), VOICE.least, VOICE.most) / 0.24; }
  // eng: the engine's own sample; hush: how far everything steps back behind a crash (1: not at all)
  sample(eng, hush) {
    this.sum += eng * eng; this.n++;
    if (this.wait > 0) { if (--this.wait === 0) this.next(); return 0; }
    const v = this.now; if (!v) return 0;
    const d = v.c.data, i = v.p | 0, f = v.p - i, x = (d[i] || 0) * (1 - f) + (d[i + 1] || 0) * f, fade = Math.min(1, (v.end - v.t) / (0.02 * this.sr)); v.p += v.c.up; v.t++;
    this.g += (this.to * v.c.level - this.g) * 0.002;
    if (v.t >= v.end) { this.now = null; if (this.line.length) this.wait = Math.round(VOICE.gap * this.sr); }
    return x * this.g * Math.max(0, fade) * (hush < 1 ? Math.max(VOICE.give, hush) : 1);
  }
}
