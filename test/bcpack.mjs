// The house textures' block compression (bcpack.js): what the graphics card decodes is close to what went in.
//   node test/bcpack.mjs        (part of node test/all.mjs)
import { encodeBC3, encodeBC5, decodeBC4, decodeColour, halve, joinMips, splitMips, encodeBC1 } from '../bcpack.js';
import { fast } from '../bcfast.js';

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
// 4b. the machine-code twin (bcfast.js) gives the same bytes: noise, soft shading, flat areas, odd and tiny sizes
{
  const F = fast(), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]); let n = 0, bad = 0, seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), noise = (w, h) => new Uint8Array(w * h * 4).map(() => rnd() * 256), flat = (w, h) => new Uint8Array(w * h * 4).map((_, i) => (Math.floor(i / 4) % w < w / 2 ? 90 : 91 + (i & 3)));
  const steps = (w, h) => new Uint8Array(w * h * 4).map((_, i) => ((i >> 2) % w) * 3 + (i & 3) * 20 + (rnd() < 0.1 ? 1 : 0));
  if (F) for (const [w, h] of [[256, 256], [64, 32], [5, 7], [2, 2], [1, 1]]) for (const p of [picture(w, h, 9), noise(w, h), flat(w, h), steps(w, h)])
    for (const ok of [same(encodeBC1(p, w, h), F.encode(p, w, h, 1)), same(encodeBC3(p, w, h), F.encode(p, w, h, 3, 3)), same(encodeBC5(p, w, h), F.encode(p, w, h, 5, 0, 1)), same(encodeBC5(p, w, h, 2, 3), F.encode(p, w, h, 5, 2, 3)), same(halve(p, w, h).data, F.halve(p, w, h))]) { n++; if (!ok) bad++; }
  const big = picture(1024, 1024, 7), t0 = performance.now(); if (F) F.encode(big, 1024, 1024, 3, 3); const t1 = performance.now(); encodeBC3(big, 1024, 1024); const t2 = performance.now();
  check('the machine code squeezes to the same bytes', F && n === 100 && bad === 0, F ? `${n} pictures, ${bad} different; 1024x1024 BC3 in ${(t1 - t0).toFixed(0)} ms, ${(t2 - t1).toFixed(0)} without it` : 'it does not run here');
}
// 5. the worker's own way (bcworker.js): fetch, unpack, squeeze, keep; the next start reads the same bytes back from the store,
//    and a changed file is packed anew
{
  const same = (a, b) => a.length === b.length && a.every((m, i) => m.length === b[i].length && m.every((v, k) => v === b[i][k]));
  const one = { mips: [new Uint8Array([1, 2, 3, 4, 5]), new Uint8Array([6])], half: [new Uint8Array([7, 8])] }, back = splitMips(joinMips(one));
  let cut = false; try { splitMips(joinMips(one).subarray(0, 18)); } catch { cut = true; }
  check('a finished layer goes to one file and back', same(one.mips, back.mips) && same(one.half, back.half) && splitMips(joinMips({ mips: one.mips })).half === null && cut, 'levels the same; a cut-short file is refused');
  const S = 64, shown = picture(S, S, 5), kept = new Map(), out = []; let fetched = 0;
  const clean = (k) => k.split('?')[0];
  globalThis.self = { postMessage: (m) => out.push(m) }; globalThis.postMessage = () => {};
  globalThis.caches = { open: async () => ({ match: async (k) => (kept.has(k) ? new Response(kept.get(k)) : undefined), put: async (k, r) => { kept.set(k, new Uint8Array(await r.arrayBuffer())); }, keys: async (k, o) => [...kept.keys()].filter((x) => (o && o.ignoreSearch ? clean(x) === clean(k) : x === k)).map((url) => ({ url })),
    delete: async (k, o) => { k = k.url || k; for (const x of [...kept.keys()]) if (o && o.ignoreSearch ? clean(x) === clean(k) : x === k) kept.delete(x); return true; } }) };
  globalThis.fetch = async () => { fetched++; return new Response(new Uint8Array(4)); }; globalThis.createImageBitmap = async () => ({ close() {} });
  globalThis.OffscreenCanvas = class { getContext() { return { drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(shown) }) }; } };
  await import('../bcworker.js');
  const ask = (key) => self.onmessage({ data: { id: 1, url: 'http://x/a_normal.webp', size: S, format: 'bc5', half: true, key } });
  await ask('http://x/a_normal.webp?bc5&1'); await ask('http://x/a_normal.webp?bc5&1'); await ask('http://x/a_normal.webp?bc5&2'); await ask(null);
  const up = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) up.set(shown.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  check('the store gives back the same bytes, a changed file is packed anew', out.map((o) => o.from).join() === 'new,store,new,new' && fetched === 3 && kept.size === 1 && same(out[0].mips, out[1].mips) && same(out[0].half, out[1].half), out.map((o) => o.error || o.from).join(', '));
  check('the worker packs the picture bottom row first, as the main page does', same([out[0].mips[0]], [encodeBC5(up, S, S)]) && out[0].half[0].length === (S / 2) ** 2 && out[0].mips.length === 7 && out[0].half.length === 6, `${out[0].mips.length} levels, ${out[0].half.length} at half size`);
  // two different ones made from one file lie side by side; the smallest copy's is kept until a better one takes its place
  kept.clear(); out.length = 0; const say = async (d) => { await self.onmessage({ data: { id: 1, size: S, format: 'bc5', half: true, ...d } }); return out.at(-1); }, names = () => [...kept.keys()].map((k) => k.slice(9)).sort().join(' ');
  await ask('http://x/a.webp?sheet-one&1'); await ask('http://x/a.webp?sheet-two&1'); await ask('http://x/a.webp?sheet-one&2'); const two = names(); kept.clear();
  const T = { what: 'first', url: 'http://x/b.webp', small: 'http://x/512/b.webp', tiny: true, key: 'http://x/b.half?n&1', smallKey: 'http://x/1024/b.webp?n&1', tinyKey: 'http://x/512/b.webp?n&1' }, t1 = await say(T), t2 = await say(T), after = names(), t3 = await say({ ...T, tiny: false }), better = names(), t4 = await say(T);
  await say({ what: 'whole', url: 'http://x/b.webp', key: 'http://x/b.webp?w&1', halfKey: T.key, tinyKey: T.tinyKey }); const t5 = await say(T);
  check('one file may lie in the store in two kinds', two === 'a.webp?sheet-one&2 a.webp?sheet-two&1', two);
  check('the smallest copy is squeezed once and stays until a better one is there', [t1, t2, t3, t4, t5].map((r) => r.from + (r.rough ? ' rough' : '') + (r.exact ? ' exact' : '')).join() === 'new rough,store rough,new,store,store exact' && after === '512/b.webp?n&1' && better === '1024/b.webp?n&1', `${after} then ${better}`);
}
process.exit(fails ? 1 : 0);
