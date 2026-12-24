// Block compression for the house textures (housemat.js): squeezes RGBA pixels into the formats graphics cards read
// directly, so a 2048 texture array takes about the memory a 1024 one took uncompressed. Plain maths, no three.js, so
// the tests (test/bcpack.mjs) check it in node.
//   BC3 (DXT5):  RGB in a 4-colour block + one channel (here: roughness) in an 8-level block. 1 byte a pixel.
//   BC5 (RGTC2): two channels (here: the normal's x and y), each in an 8-level block. 1 byte a pixel.
// Every desktop browser has both (WEBGL_compressed_texture_s3tc, EXT_texture_compression_rgtc); housemat.js falls
// back to plain 1024 textures where one is missing (most phones).
// Encoder: principal axis of the block's colours (a few power iterations), the extremes along it with a small
// inset, one least-squares refit of the two end colours to the chosen indices (as stb_dxt and squish do).
// Sources: the BC1-BC5 layouts in the Khronos Data Format Specification 1.3, sections 19-20 (S3TC, RGTC).

const W3 = [1, 0, 2 / 3, 1 / 3];          // weight of colour 0 for each 2-bit index (4-colour mode)

function to565(r, g, b) {
  return (Math.min(31, Math.max(0, Math.round(r * 31 / 255))) << 11) | (Math.min(63, Math.max(0, Math.round(g * 63 / 255))) << 5) | Math.min(31, Math.max(0, Math.round(b * 31 / 255)));
}
function from565(c, out, o) {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  out[o] = (r << 3) | (r >> 2); out[o + 1] = (g << 2) | (g >> 4); out[o + 2] = (b << 3) | (b >> 2);
}

// --- one 4x4 block ---------------------------------------------------------------------------------------------
const px = new Float32Array(48), pal = new Float32Array(12), idx = new Uint8Array(16), ep = new Uint8Array(6);

function colourIndices(c0, c1) {
  from565(c0, ep, 0); from565(c1, ep, 3);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) pal[k * 3 + j] = W3[k] * ep[j] + (1 - W3[k]) * ep[3 + j];
  let err = 0;
  for (let i = 0; i < 16; i++) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < 4; k++) {
      const dr = px[i * 3] - pal[k * 3], dg = px[i * 3 + 1] - pal[k * 3 + 1], db = px[i * 3 + 2] - pal[k * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bd) { bd = d; best = k; }
    }
    idx[i] = best; err += bd;
  }
  return err;
}

// px (16 RGB) -> 8 bytes of a BC1 colour block (4-colour mode, as BC3 always reads it) at out[o]
function colourBlock(out, o) {
  let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < 16; i++) { mr += px[i * 3]; mg += px[i * 3 + 1]; mb += px[i * 3 + 2]; }
  mr /= 16; mg /= 16; mb /= 16;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  let lr = 255, lg = 255, lb = 255, hr = 0, hg = 0, hb = 0;
  for (let i = 0; i < 16; i++) {
    const r = px[i * 3] - mr, g = px[i * 3 + 1] - mg, b = px[i * 3 + 2] - mb;
    xx += r * r; xy += r * g; xz += r * b; yy += g * g; yz += g * b; zz += b * b;
    lr = Math.min(lr, px[i * 3]); lg = Math.min(lg, px[i * 3 + 1]); lb = Math.min(lb, px[i * 3 + 2]);
    hr = Math.max(hr, px[i * 3]); hg = Math.max(hg, px[i * 3 + 1]); hb = Math.max(hb, px[i * 3 + 2]);
  }
  // principal axis: power iteration from the bounding box's diagonal
  let ax = hr - lr, ay = hg - lg, az = hb - lb;
  for (let k = 0; k < 4; k++) {
    const nx = xx * ax + xy * ay + xz * az, ny = xy * ax + yy * ay + yz * az, nz = xz * ax + yz * ay + zz * az;
    const l = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz));
    if (l < 1e-6) break;
    ax = nx / l; ay = ny / l; az = nz / l;
  }
  let tmin = Infinity, tmax = -Infinity;
  for (let i = 0; i < 16; i++) {
    const t = (px[i * 3] - mr) * ax + (px[i * 3 + 1] - mg) * ay + (px[i * 3 + 2] - mb) * az;
    if (t < tmin) tmin = t; if (t > tmax) tmax = t;
  }
  const al = ax * ax + ay * ay + az * az || 1, ins = (tmax - tmin) / 16;
  const t1 = (tmax - ins) / al, t0 = (tmin + ins) / al;
  let c0 = to565(mr + ax * t1, mg + ay * t1, mb + az * t1), c1 = to565(mr + ax * t0, mg + ay * t0, mb + az * t0);
  let err = colourIndices(c0, c1);
  // refit the two end colours to these indices (least squares), keep it if it is better
  let a2 = 0, b2 = 0, ab = 0, ar = 0, ag = 0, abl = 0, br = 0, bg = 0, bb = 0;
  for (let i = 0; i < 16; i++) {
    const a = W3[idx[i]], b = 1 - a;
    a2 += a * a; b2 += b * b; ab += a * b;
    ar += a * px[i * 3]; ag += a * px[i * 3 + 1]; abl += a * px[i * 3 + 2];
    br += b * px[i * 3]; bg += b * px[i * 3 + 1]; bb += b * px[i * 3 + 2];
  }
  const det = a2 * b2 - ab * ab;
  if (Math.abs(det) > 1e-6) {
    const f = 1 / det;
    const n0 = to565((ar * b2 - br * ab) * f, (ag * b2 - bg * ab) * f, (abl * b2 - bb * ab) * f);
    const n1 = to565((br * a2 - ar * ab) * f, (bg * a2 - ag * ab) * f, (bb * a2 - abl * ab) * f);
    const save = idx.slice();
    const e2 = colourIndices(n0, n1);
    if (e2 < err) { c0 = n0; c1 = n1; err = e2; } else { idx.set(save); }
  }
  // colour 0 must be the larger: many graphics cards (NVIDIA's among them) read a BC3 colour block whose colour 0 is not
  // above colour 1 in the 3-colour mode, where index 3 is BLACK. So swap the ends (and the indices with them), and a
  // flat block (both ends equal) uses index 0 only.
  if (c0 < c1) { const t = c0; c0 = c1; c1 = t; for (let i = 0; i < 16; i++) idx[i] = [1, 0, 3, 2][idx[i]]; }
  if (c0 === c1) idx.fill(0);
  out[o] = c0 & 255; out[o + 1] = c0 >> 8; out[o + 2] = c1 & 255; out[o + 3] = c1 >> 8;
  let bits = 0;
  for (let i = 15; i >= 0; i--) bits = (bits << 2) | idx[i];
  out[o + 4] = bits & 255; out[o + 5] = (bits >>> 8) & 255; out[o + 6] = (bits >>> 16) & 255; out[o + 7] = (bits >>> 24) & 255;
}

// 16 values (0..255) -> 8 bytes of a BC4 block at out[o] (8-level mode: a0 > a1)
const ch = new Float32Array(16);
function channelBlock(out, o) {
  let lo = 255, hi = 0;
  for (let i = 0; i < 16; i++) { if (ch[i] < lo) lo = ch[i]; if (ch[i] > hi) hi = ch[i]; }
  lo = Math.round(lo); hi = Math.round(hi);
  out[o] = hi; out[o + 1] = lo;
  let b0 = 0, b1 = 0;                      // 48 bits of 3-bit indices, as two 24-bit halves
  for (let i = 0; i < 16; i++) {
    let code = 0;                          // (hi == lo: every index 0 is exact)
    if (hi > lo) {
      const k = Math.round((ch[i] - lo) * 7 / (hi - lo));    // 0 = lo ... 7 = hi
      code = k === 7 ? 0 : k === 0 ? 1 : 8 - k;
    }
    if (i < 8) b0 |= code << (3 * i); else b1 |= code << (3 * (i - 8));
  }
  out[o + 2] = b0 & 255; out[o + 3] = (b0 >> 8) & 255; out[o + 4] = (b0 >> 16) & 255;
  out[o + 5] = b1 & 255; out[o + 6] = (b1 >> 8) & 255; out[o + 7] = (b1 >> 16) & 255;
}

// --- whole images (RGBA8, w x h; sizes below 4 repeat their edge pixels) -----------------------------------------
function blocks(w, h, fn) {
  const bw = Math.max(1, Math.ceil(w / 4)), bh = Math.max(1, Math.ceil(h / 4));
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) fn(bx, by, (by * bw + bx));
  return bw * bh;
}
function gather(rgba, w, h, bx, by, fill) {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const sx = Math.min(w - 1, bx * 4 + x), sy = Math.min(h - 1, by * 4 + y);
    fill(y * 4 + x, (sy * w + sx) * 4);
  }
}

// RGB + channel a (default alpha) -> BC3
export function encodeBC3(rgba, w, h, a = 3) {
  const out = new Uint8Array(Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * 16);
  blocks(w, h, (bx, by, k) => {
    gather(rgba, w, h, bx, by, (i, p) => { px[i * 3] = rgba[p]; px[i * 3 + 1] = rgba[p + 1]; px[i * 3 + 2] = rgba[p + 2]; ch[i] = rgba[p + a]; });
    channelBlock(out, k * 16);
    colourBlock(out, k * 16 + 8);
  });
  return out;
}
// colour alone, half the size of BC3 -> BC1
export function encodeBC1(rgba, w, h) {
  const out = new Uint8Array(Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * 8);
  blocks(w, h, (bx, by, k) => { gather(rgba, w, h, bx, by, (i, p) => { px[i * 3] = rgba[p]; px[i * 3 + 1] = rgba[p + 1]; px[i * 3 + 2] = rgba[p + 2]; }); colourBlock(out, k * 8); });
  return out;
}
// two channels (default red, green) -> BC5
export function encodeBC5(rgba, w, h, c0 = 0, c1 = 1) {
  const out = new Uint8Array(Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * 16);
  blocks(w, h, (bx, by, k) => {
    gather(rgba, w, h, bx, by, (i, p) => { ch[i] = rgba[p + c0]; });
    channelBlock(out, k * 16);
    gather(rgba, w, h, bx, by, (i, p) => { ch[i] = rgba[p + c1]; });
    channelBlock(out, k * 16 + 8);
  });
  return out;
}

// the next mip level: 2x2 box average (RGBA8)
export function halve(rgba, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.min(w - 1, 2 * x), x1 = Math.min(w - 1, 2 * x + 1), y0 = Math.min(h - 1, 2 * y), y1 = Math.min(h - 1, 2 * y + 1);
    for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = (rgba[(y0 * w + x0) * 4 + c] + rgba[(y0 * w + x1) * 4 + c] + rgba[(y1 * w + x0) * 4 + c] + rgba[(y1 * w + x1) * 4 + c] + 2) >> 2;
  }
  return { data: out, width: W, height: H };
}

// the same for colours as a screen shows them (sRGB): averaged as light, the way a graphics card does it
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), SRGB = new Uint8Array(4097).map((_, i) => { const c = i / 4096; return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); });
export function halveLight(rgba, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.min(w - 1, 2 * x), x1 = Math.min(w - 1, 2 * x + 1), y0 = Math.min(h - 1, 2 * y), y1 = Math.min(h - 1, 2 * y + 1), a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, o = (y * W + x) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = SRGB[Math.round((LIN[rgba[a + k]] + LIN[rgba[b + k]] + LIN[rgba[c + k]] + LIN[rgba[d + k]]) * 1024)]; out[o + 3] = (rgba[a + 3] + rgba[b + 3] + rgba[c + 3] + rgba[d + 3] + 2) >> 2;
  }
  return { data: out, width: W, height: H };
}

// --- one file for a finished layer (bcworker.js keeps it in the browser's store) ----------------------------------
// [how many levels, how many at half size, each level's length ...] as Uint32, then the levels one after the other
export function joinMips({ mips, half = null }) {
  const all = [...mips, ...(half || [])], head = new Uint32Array(2 + all.length); head[0] = mips.length; head[1] = half ? half.length : 0; all.forEach((m, i) => { head[2 + i] = m.length; });
  const out = new Uint8Array(head.byteLength + all.reduce((a, m) => a + m.length, 0)); out.set(new Uint8Array(head.buffer)); let o = head.byteLength; for (const m of all) { out.set(m, o); o += m.length; }
  return out;
}
export function splitMips(bytes) {
  const n = new Uint32Array(bytes.slice(0, 8).buffer), head = new Uint32Array(bytes.slice(0, 8 + 4 * (n[0] + n[1])).buffer); let o = head.byteLength;
  const all = [...head.subarray(2)].map((l) => { const m = bytes.subarray(o, o + l); o += l; return m; });
  if (o !== bytes.length) throw new Error('cut short');
  return { mips: all.slice(0, n[0]), half: n[1] ? all.slice(n[0]) : null };
}

// --- decoders (for the tests, and to measure the error) ----------------------------------------------------------
export function decodeBC4(src, o, dst, stride, off) {
  const a0 = src[o], a1 = src[o + 1], v = [a0, a1];
  if (a0 > a1) for (let k = 1; k < 7; k++) v.push(((7 - k) * a0 + k * a1) / 7);
  else { for (let k = 1; k < 5; k++) v.push(((5 - k) * a0 + k * a1) / 5); v.push(0, 255); }
  const b0 = src[o + 2] | (src[o + 3] << 8) | (src[o + 4] << 16), b1 = src[o + 5] | (src[o + 6] << 8) | (src[o + 7] << 16);
  for (let i = 0; i < 16; i++) dst[i * stride + off] = v[(i < 8 ? b0 >> (3 * i) : b1 >> (3 * (i - 8))) & 7];
}
export function decodeColour(src, o, dst) {     // 4-colour mode -> dst[16*4] (RGB)
  const c0 = src[o] | (src[o + 1] << 8), c1 = src[o + 2] | (src[o + 3] << 8), e = new Uint8Array(6);
  from565(c0, e, 0); from565(c1, e, 3);
  const bits = (src[o + 4] | (src[o + 5] << 8) | (src[o + 6] << 16) | (src[o + 7] << 24)) >>> 0;
  for (let i = 0; i < 16; i++) { const k = (bits >>> (2 * i)) & 3; for (let j = 0; j < 3; j++) dst[i * 4 + j] = W3[k] * e[j] + (1 - W3[k]) * e[3 + j]; }
}
