// The sound of the weather (Dec 29): rain on the road and, from the seat, on the roof; thunder that comes as late as it is far, a crack when near, a long roll when not; the wind before a storm.
// Made here from noise, no recordings. A few nodes of the browser's own beside the game's mixer (sound/sound.js), silent and unplugged in dry weather.
export function createWeatherSound() {
  let ctx = null, N = null; const clamp = (v) => Math.min(1, Math.max(0, v));
  function noise(c, s, shape) { const n = Math.floor(c.sampleRate * s), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) shape(b.getChannelData(ch), n, c.sampleRate); return b; }
  function make(c) {
    ctx = c; const out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    // rain: a soft hiss of thousands of drops, with single near ones on top
    const hiss = noise(c, 4.1, (d, n) => { let a = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.72 * a + 0.28 * w; d[i] = 0.55 * w * 0.4 + a * 0.5; } const m = 4000; for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } });
    const taps = noise(c, 5.3, (d, n, sr) => { for (let k = 0; k < 900; k++) { const at = Math.floor(Math.random() * (n - 900)), f = 900 + Math.random() * 3800, a = 0.05 + 0.5 * Math.random() ** 4; for (let i = 0; i < 700; i++) d[at + i] += a * Math.exp(-i / 90) * Math.sin(i * f * 6.283 / sr) * (Math.random() * 0.5 + 0.5); } });
    const roof = noise(c, 4.7, (d, n, sr) => { for (let k = 0; k < 1500; k++) { const at = Math.floor(Math.random() * (n - 2600)), f = 130 + Math.random() * 330, a = 0.05 + 0.6 * Math.random() ** 3; for (let i = 0; i < 2400; i++) d[at + i] += a * Math.exp(-i / 420) * Math.sin(i * f * 6.283 / sr); } });
    const loop = (b, f, type) => { const s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(); s.buffer = b; s.loop = true; q.type = type; q.frequency.value = f; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(out); s.start(); return { g, q }; };
    N = { out, hiss: loop(hiss, 6500, 'lowpass'), taps: loop(taps, 700, 'highpass'), roof: loop(roof, 900, 'lowpass'), wind: loop(hiss, 260, 'lowpass') };
  }
  function thunder(far, side, vol) {
    const c = ctx, near = clamp(1 - far / 2200), s = 3.5 + 4 * Math.random() + far / 2500, b = noise(c, s, (d, n, sr) => { let a = 0, e = 0; const rolls = Array.from({ length: 5 + Math.floor(Math.random() * 5) }, (_, k) => [k ? Math.random() * s * 0.6 : 0, (k ? 0.25 + 0.6 * Math.random() : 1), 0.25 + 0.9 * Math.random()]); for (let i = 0; i < n; i++) { const t = i / sr; a += ((Math.random() * 2 - 1) - a) * 0.06; e = 0; for (const [at, k, l] of rolls) if (t > at) e += k * Math.min(1, (t - at) / 0.03) * Math.exp(-(t - at) / l); d[i] = a * e * 2.6 + near * (Math.random() * 2 - 1) * Math.exp(-t / 0.09) * 0.7; } for (let i = 0; i < 4000; i++) d[n - 1 - i] *= i / 4000; });
    const src = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : null; src.buffer = b; q.type = 'lowpass'; q.frequency.value = 180 + 5200 * near * near + 500 * near; g.gain.value = vol * (0.35 + 0.75 * near); src.connect(q); q.connect(g); if (p) { p.pan.value = side * 0.6; g.connect(p); p.connect(c.destination); } else g.connect(c.destination); src.start(); src.onended = () => { src.disconnect(); g.disconnect(); q.disconnect(); if (p) p.disconnect(); };
  }
  return { get on() { return !!N; },
    // once a frame. sound: the game's (its context and volume), C: the climate, inside: the ears are in the car
    step(sound, C, { inside = false, speed = 0 } = {}) {
      const S = C.S, due = S.thunder.filter((q) => q.in <= 0); if (due.length) S.thunder = S.thunder.filter((q) => q.in > 0); if (!sound || !sound.ctx || sound.ctx.state !== 'running') return; const r = S.w.rain, gust = clamp((S.w.wind - 4) / 8), vol = sound.muted ? 0 : sound.volume ** 2;
      if (!N && r < 0.01 && gust < 0.05 && !due.length) return; if (ctx !== sound.ctx) make(sound.ctx); const to = (g, v) => g.gain.setTargetAtTime(v, ctx.currentTime, 0.25);
      to(N.out, vol); N.hiss.q.frequency.setTargetAtTime(inside ? 1500 : 7000, ctx.currentTime, 0.2); to(N.hiss.g, Math.sqrt(r) * (inside ? 0.16 : 0.26)); to(N.taps.g, r * (inside ? 0.05 : 0.20)); to(N.roof.g, inside ? Math.sqrt(r) * 0.42 * (1 + speed / 60) : 0); to(N.wind.g, gust * (inside ? 0.25 : 0.7));
      for (const q of due) if (vol > 0) thunder(q.far, q.side, vol * (inside ? 0.7 : 1)); } };
}
