// The house textures' block compression (bcpack.js): what the graphics card decodes is close to what went in.
//   node test/bcpack.mjs        (part of node test/all.mjs)
import { encodeBC3, encodeBC5, decodeBC4, decodeColour, halve } from '../bcpack.js';

let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }

// a test picture like a wall texture: soft shading, coloured noise, hard edges (brick joints), a gradient in alpha
function picture(w, h, seed = 1) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const joint = (y % 24 < 3) || ((x + (Math.floor(y / 24) % 2) * 24) % 48 < 3);
    const n = (rnd() - 0.5) * 30, base = joint ? [170, 160, 150] : [120 + 30 * Math.sin(x / 37), 55 + 10 * Math.sin(y / 23), 40];
    const o = (y * w + x) * 4;
    p[o] = Math.max(0, Math.min(255, base[0] + n)); p[o + 1] = Math.max(0, Math.min(255, base[1] + n * 0.6)); p[o + 2] = Math.max(0, Math.min(255, base[2] + n * 0.4));
    p[o + 3] = Math.round(255 * (0.3 + 0.5 * x / w) + (rnd() - 0.5) * 20);
  }
  return p;
}
function decode3(enc, w, h) {
  const out = new Uint8Array(w * h * 4), blk = new Float32Array(64), bw = w / 4;
  for (let k = 0; k < enc.length / 16; k++) {
    decodeBC4(enc, k * 16, blk, 4, 3); decodeColour(enc, k * 16 + 8, blk);
    const bx = k % bw, by = Math.floor(k / bw);
    for (let i = 0; i < 16; i++) for (let c = 0; c < 4; c++) out[((by * 4 + (i >> 2)) * w + bx * 4 + (i & 3)) * 4 + c] = Math.round(blk[i * 4 + c]);
  }
  return out;
}
function psnr(a, b, chans) {
  let e = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) for (const c of chans) { e += (a[i + c] - b[i + c]) ** 2; n++; }
  return 10 * Math.log10(255 * 255 / (e / n));
}

const W = 256, H = 256, img = picture(W, H);
// 1. BC3: colour and the alpha channel (roughness)
{
  const enc = encodeBC3(img, W, H), dec = decode3(enc, W, H);
  const pc = psnr(img, dec, [0, 1, 2]), pa = psnr(img, dec, [3]);
  check('BC3 size', enc.length === W * H, `${enc.length} bytes for ${W * H} pixels (1 byte a pixel)`);
  check('BC3 colour', pc > 32, `PSNR ${pc.toFixed(1)} dB (above 32 dB: block artefacts hard to see in a noisy texture)`);
  check('BC3 roughness', pa > 38, `PSNR ${pa.toFixed(1)} dB`);
}
// 2. BC5: two channels (the normal's x and y)
{
  const enc = encodeBC5(img, W, H, 0, 3), out = new Uint8Array(W * H * 4), blk = new Float32Array(32), bw = W / 4;
  for (let k = 0; k < enc.length / 16; k++) {
    decodeBC4(enc, k * 16, blk, 2, 0); decodeBC4(enc, k * 16 + 8, blk, 2, 1);
    const bx = k % bw, by = Math.floor(k / bw);
    for (let i = 0; i < 16; i++) { const o = ((by * 4 + (i >> 2)) * W + bx * 4 + (i & 3)) * 4; out[o] = Math.round(blk[i * 2]); out[o + 3] = Math.round(blk[i * 2 + 1]); }
  }
  const p = psnr(img, out, [0, 3]);
  check('BC5 two channels', p > 38, `PSNR ${p.toFixed(1)} dB`);
}
// 3. flat blocks are exact, small mip levels encode
{
  const flat = new Uint8Array(16 * 4).fill(100), e = encodeBC5(flat, 4, 4), d = new Float32Array(16); decodeBC4(e, 0, d, 1, 0);
  let m = halve(img, W, H), n = 1; while (m.width > 1) { m = halve(m.data, m.width, m.height); n++; }
  const tiny = encodeBC3(m.data, 1, 1);
  check('Flat block and tiny mips', d.every((v) => v === 100) && tiny.length === 16 && n === 8, `a flat block decodes exactly; ${n} halvings to 1x1, a 1x1 level is one block`);
}
// 3b. every colour block reads the same on every card: colour 0 above colour 1 (else some cards switch to the
//     3-colour mode, where index 3 is black: black specks in 4x4 squares), or a flat block using index 0 only
{
  const enc = encodeBC3(picture(256, 256, 3), 256, 256), flat = new Uint8Array(64).fill(90); for (let i = 3; i < 64; i += 4) flat[i] = 255;
  const all = [enc, encodeBC3(flat, 4, 4)];
  let bad = 0, blocks = 0;
  for (const e of all) for (let o = 0; o < e.length; o += 16) {
    blocks++;
    const c0 = e[o + 8] | (e[o + 9] << 8), c1 = e[o + 10] | (e[o + 11] << 8), bits = (e[o + 12] | (e[o + 13] << 8) | (e[o + 14] << 16) | (e[o + 15] << 24)) >>> 0;
    if (!(c0 > c1 || (c0 === c1 && bits === 0))) bad++;
  }
  check('BC3 colour blocks safe on every card', bad === 0, `${blocks} blocks, ${bad} that a card could read in the 3-colour mode (black specks)`);
}
// 4. speed: the city's 13 layers x 2 at 2048 (with mips) must not hold up loading for long
{
  const big = picture(1024, 1024, 7), t0 = performance.now();
  encodeBC3(big, 1024, 1024); const t1 = performance.now(); encodeBC5(big, 1024, 1024); const t2 = performance.now();
  const city = 13 * 4 * 1.33 * ((t1 - t0) + (t2 - t1)) / 1000;
  console.log(`      1024x1024: BC3 ${(t1 - t0).toFixed(0)} ms, BC5 ${(t2 - t1).toFixed(0)} ms; the whole city at 2048 about ${city.toFixed(1)} s on one core`);
}
process.exit(fails ? 1 : 0);
