// The inner loops of bcpack.js again, for the machine (WebAssembly): the same sums in the same order with the same
// roundings, so every byte that comes out is the same one (test/bcpack.mjs holds the two against each other).
// Built into bcfast.js by tools/bake/bcfast.mjs (clang, no library).
#include <stdint.h>
#include <wasm_simd128.h>
#define EXPORT(n) __attribute__((export_name(n)))
#define floor __builtin_floor
#define fabs __builtin_fabs
static const double W3[4] = {1, 0, 2 / 3.0, 1 / 3.0};
extern unsigned char __heap_base;
EXPORT("base") uint32_t base(void) { return ((uint32_t)&__heap_base + 63) & ~63u; }
static inline double rnd(double x) { return floor(x + 0.5); }        // Math.round
static inline double lim(double x, double hi) { return x < 0 ? 0 : x > hi ? hi : x; }
static inline uint32_t to565(double r, double g, double b) {
  return ((uint32_t)lim(rnd(r * 31 / 255), 31) << 11) | ((uint32_t)lim(rnd(g * 63 / 255), 63) << 5) | (uint32_t)lim(rnd(b * 31 / 255), 31);
}
static inline void from565(uint32_t c, uint32_t *o) { uint32_t r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31; o[0] = (r << 3) | (r >> 2); o[1] = (g << 2) | (g >> 4); o[2] = (b << 3) | (b >> 2); }

// the block's 16 points: as doubles (whole numbers 0..255), one row a channel
static double pr[16], pg[16], pb[16], ch[16];
static double indices(uint32_t c0, uint32_t c1, uint8_t *idx) {
  uint32_t e[6]; from565(c0, e); from565(c1, e + 3);
  double p[4][3];
  for (int k = 0; k < 4; k++) for (int j = 0; j < 3; j++) p[k][j] = (double)(float)(W3[k] * e[j] + (1 - W3[k]) * e[3 + j]);
  double err = 0;
  for (int i = 0; i < 16; i += 2) {
    v128_t r = wasm_v128_load(pr + i), g = wasm_v128_load(pg + i), b = wasm_v128_load(pb + i), bd = wasm_f64x2_const(1e300, 1e300), best = wasm_i64x2_const(0, 0);
    for (int k = 0; k < 4; k++) {
      v128_t dr = wasm_f64x2_sub(r, wasm_f64x2_splat(p[k][0])), dg = wasm_f64x2_sub(g, wasm_f64x2_splat(p[k][1])), db = wasm_f64x2_sub(b, wasm_f64x2_splat(p[k][2]));
      v128_t d = wasm_f64x2_add(wasm_f64x2_add(wasm_f64x2_mul(dr, dr), wasm_f64x2_mul(dg, dg)), wasm_f64x2_mul(db, db)), m = wasm_f64x2_lt(d, bd);
      bd = wasm_f64x2_pmin(bd, d); best = wasm_v128_bitselect(wasm_i64x2_splat(k), best, m);
    }
    idx[i] = (uint8_t)wasm_i64x2_extract_lane(best, 0); idx[i + 1] = (uint8_t)wasm_i64x2_extract_lane(best, 1);
    err += wasm_f64x2_extract_lane(bd, 0); err += wasm_f64x2_extract_lane(bd, 1);
  }
  return err;
}
static void colour(uint8_t *out) {
  double mr = 0, mg = 0, mb = 0;
  for (int i = 0; i < 16; i++) { mr += pr[i]; mg += pg[i]; mb += pb[i]; }
  mr /= 16; mg /= 16; mb /= 16;
  double xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0, lr = 255, lg = 255, lb = 255, hr = 0, hg = 0, hb = 0;
  for (int i = 0; i < 16; i++) {
    double r = pr[i] - mr, g = pg[i] - mg, b = pb[i] - mb;
    xx += r * r; xy += r * g; xz += r * b; yy += g * g; yz += g * b; zz += b * b;
    if (pr[i] < lr) lr = pr[i]; if (pg[i] < lg) lg = pg[i]; if (pb[i] < lb) lb = pb[i];
    if (pr[i] > hr) hr = pr[i]; if (pg[i] > hg) hg = pg[i]; if (pb[i] > hb) hb = pb[i];
  }
  double ax = hr - lr, ay = hg - lg, az = hb - lb;
  for (int k = 0; k < 4; k++) {
    double nx = xx * ax + xy * ay + xz * az, ny = xy * ax + yy * ay + yz * az, nz = xz * ax + yz * ay + zz * az;
    double l = fabs(nx), m = fabs(ny), n = fabs(nz); if (m > l) l = m; if (n > l) l = n;
    if (l < 1e-6) break;
    ax = nx / l; ay = ny / l; az = nz / l;
  }
  double tmin = 1e300, tmax = -1e300;
  for (int i = 0; i < 16; i++) { double t = (pr[i] - mr) * ax + (pg[i] - mg) * ay + (pb[i] - mb) * az; if (t < tmin) tmin = t; if (t > tmax) tmax = t; }
  double al = ax * ax + ay * ay + az * az; if (al == 0) al = 1; double ins = (tmax - tmin) / 16, t1 = (tmax - ins) / al, t0 = (tmin + ins) / al;
  uint32_t c0 = to565(mr + ax * t1, mg + ay * t1, mb + az * t1), c1 = to565(mr + ax * t0, mg + ay * t0, mb + az * t0);
  uint8_t idx[16], two[16]; double err = indices(c0, c1, idx);
  double a2 = 0, b2 = 0, ab = 0, ar = 0, ag = 0, abl = 0, br = 0, bg = 0, bb = 0;
  for (int i = 0; i < 16; i++) {
    double a = W3[idx[i]], b = 1 - a;
    a2 += a * a; b2 += b * b; ab += a * b;
    ar += a * pr[i]; ag += a * pg[i]; abl += a * pb[i]; br += b * pr[i]; bg += b * pg[i]; bb += b * pb[i];
  }
  double det = a2 * b2 - ab * ab;
  if (fabs(det) > 1e-6) {
    double f = 1 / det;
    uint32_t n0 = to565((ar * b2 - br * ab) * f, (ag * b2 - bg * ab) * f, (abl * b2 - bb * ab) * f), n1 = to565((br * a2 - ar * ab) * f, (bg * a2 - ag * ab) * f, (bb * a2 - abl * ab) * f);
    double e2 = indices(n0, n1, two);
    if (e2 < err) { c0 = n0; c1 = n1; for (int i = 0; i < 16; i++) idx[i] = two[i]; }
  }
  if (c0 < c1) { uint32_t t = c0; c0 = c1; c1 = t; for (int i = 0; i < 16; i++) idx[i] ^= 1; }
  if (c0 == c1) for (int i = 0; i < 16; i++) idx[i] = 0;
  uint32_t bits = 0; for (int i = 15; i >= 0; i--) bits = (bits << 2) | idx[i];
  ((uint32_t *)out)[0] = c0 | (c1 << 16); ((uint32_t *)out)[1] = bits;
}
static void channel(uint8_t *out) {
  double lo = 255, hi = 0; for (int i = 0; i < 16; i++) { if (ch[i] < lo) lo = ch[i]; if (ch[i] > hi) hi = ch[i]; }
  uint64_t v = (uint64_t)hi | ((uint64_t)lo << 8);
  if (hi > lo) { double d = hi - lo; for (int i = 0; i < 16; i++) { int k = (int)rnd((ch[i] - lo) * 7 / d); uint64_t c = k == 7 ? 0 : k == 0 ? 1 : 8 - k; v |= c << (16 + 3 * i); } }
  *(uint64_t *)out = v;
}
// kind 1: BC1, 3: BC3 (a: the channel in the 8-level block), 5: BC5 (a, b: its two channels)
EXPORT("encode") void encode(const uint8_t *rgba, int w, int h, uint8_t *out, int kind, int a, int b) {
  int bw = (w + 3) / 4, bh = (h + 3) / 4;
  for (int by = 0; by < bh; by++) for (int bx = 0; bx < bw; bx++) {
    const uint8_t *q[16];
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { int sx = bx * 4 + x, sy = by * 4 + y; if (sx > w - 1) sx = w - 1; if (sy > h - 1) sy = h - 1; q[y * 4 + x] = rgba + (sy * w + sx) * 4; }
    if (kind != 1) { for (int i = 0; i < 16; i++) ch[i] = q[i][a]; channel(out); out += 8; }
    if (kind == 5) { for (int i = 0; i < 16; i++) ch[i] = q[i][b]; channel(out); }
    else { for (int i = 0; i < 16; i++) { pr[i] = q[i][0]; pg[i] = q[i][1]; pb[i] = q[i][2]; } colour(out); }
    out += 8;
  }
}
EXPORT("halve") void halve(const uint8_t *s, int w, int h, uint8_t *o) {
  int W = w >> 1, H = h >> 1; if (W < 1) W = 1; if (H < 1) H = 1;
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    int x0 = 2 * x, x1 = x0 + 1, y0 = 2 * y, y1 = y0 + 1; if (x0 > w - 1) x0 = w - 1; if (x1 > w - 1) x1 = w - 1; if (y0 > h - 1) y0 = h - 1; if (y1 > h - 1) y1 = h - 1;
    const uint8_t *a = s + (y0 * w + x0) * 4, *b = s + (y0 * w + x1) * 4, *c = s + (y1 * w + x0) * 4, *d = s + (y1 * w + x1) * 4;
    for (int k = 0; k < 4; k++) *o++ = (a[k] + b[k] + c[k] + d[k] + 2) >> 2;
  }
}
