// Measuring sound with numbers (nobody can listen inside a test): spectrum, engine orders, bands, loudness, clicks.
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
// power spectrum, Hann windows averaged over the whole piece; p[k] is at k * sr / size Hz
export function spectrum(x, size = 16384) {
  const p = new Float64Array(size / 2); let m = 0;
  for (let s = 0; s + size <= x.length; s += size / 2, m++) {
    const re = new Float64Array(size), im = new Float64Array(size);
    for (let i = 0; i < size; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
    fft(re, im); for (let k = 0; k < size / 2; k++) p[k] += re[k] * re[k] + im[k] * im[k];
  }
  const c = 8 / 3 / (size * size) * 2 / Math.max(1, m); for (let k = 0; k < p.length; k++) p[k] *= c;
  return p;
}
export const dB = (p) => 10 * Math.log10(p + 1e-14);
export const band = (p, sr, lo, hi) => { const df = sr / (2 * p.length); let s = 0; for (let k = Math.max(1, Math.ceil(lo / df)); k < Math.min(p.length, hi / df); k++) s += p[k]; return s; };
// the engine's orders: order n = n times the crank's speed. A four-cylinder four-stroke fires twice a turn: order 2
export const order = (p, sr, rpm, n) => { const f = rpm / 60 * n, w = Math.max(3, rpm / 60 * 0.12); return band(p, sr, f - w, f + w); };
export const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
export const peak = (x) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return m; };
export const centroid = (p, sr) => { const df = sr / (2 * p.length); let a = 0, b = 0; for (let k = 1; k < p.length; k++) { a += k * df * p[k]; b += p[k]; } return a / b; };
// 16-bit stereo WAV
export function wav(L, R, sr) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); }
  return b;
}
