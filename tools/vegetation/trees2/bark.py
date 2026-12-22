# Two barks that repeat without a seam, made from nothing (Dec 22): chir pine (plates that flake in layers, dark cracks between
# them) and a hill broadleaf such as chilaune (long interlocked ridges, grey, with pale lichen). Colour + roughness, and
# facing + height + shade.     python3 bark.py <outdir>
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
OUT = sys.argv[1]; N = 1024; rng = np.random.default_rng(5); Y, X = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')
def vn(fx, fy, seed):                                             # value noise that repeats: fx, fy whole numbers of cells
    g = np.random.default_rng(seed).random((fy, fx)); x = X * fx; y = Y * fy; i = np.floor(x).astype(int); j = np.floor(y).astype(int); u = x - i; v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    a = lambda p, q: g[q % fy, p % fx]; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v
def fbm(fx, fy, seed, o=5, g=.5):
    s = 0; a = 1.; t = 0.
    for k in range(o): s = s + a * vn(fx << k, fy << k, seed + k); t += a; a *= g
    return s / t
def warp(img, dx, dy): return map_coordinates(img, [(Y + dy) * N % N, (X + dx) * N % N], order=1, mode='grid-wrap')
def vor(nx, ny, seed, wx, wy, jit=.85):                             # distances to the two nearest centres of a repeating jittered grid, and whose cell
    r = np.random.default_rng(seed); ox = r.random((ny, nx)) * jit; oy = r.random((ny, nx)) * jit; x = (X + wx) * nx; y = (Y + wy) * ny; i = np.floor(x).astype(int); j = np.floor(y).astype(int)
    d1 = np.full(X.shape, 9.); d2 = d1.copy(); who = np.zeros(X.shape, int)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            p, q = (i + a) % nx, (j + b) % ny; d = np.hypot(i + a + ox[q, p] + .08 - x, (j + b + oy[q, p] + .08 - y)); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); who = np.where(m, q * nx + p, who); d1 = np.where(m, d, d1)
    return d1, d2, who
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lin = lambda *c: (np.array(c) / 255.) ** 2.2
def save(name, h, col, rough, depth):                             # depth: height of h = 1 in tile widths
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2 * depth; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 2 * depth
    l = np.sqrt(gx * gx + gy * gy + 1); nx, ny = -gx / l, gy / l       # (picture rows run down, the normal's y up)
    ao = np.clip(1 + (h - gaussian_filter(h, 22, mode='wrap')) * 1.1 + (h - gaussian_filter(h, 6, mode='wrap')) * 1.3, .34, 1)
    c = np.clip(col * ao[..., None] ** .55, 0, 1) ** (1 / 2.2)
    Image.fromarray((np.dstack([c, rough]) * 255 + .5).astype('u1'), 'RGBA').save(f'{OUT}/{name}_col.png')
    Image.fromarray((np.dstack([nx * .5 + .5, ny * .5 + .5, h, ao]) * 255 + .5).clip(0, 255).astype('u1'), 'RGBA').save(f'{OUT}/{name}_nrm.png')
    print(name, 'mean', (c.reshape(-1, 3).mean(0) * 255).round(), 'height', h.mean().round(2))
# ---- pine: plates taller than wide, each worn to a different layer
wx = (fbm(4, 4, 1) - .5) * .09 + (fbm(16, 16, 9, 4) - .5) * .022; wy = (fbm(4, 4, 21) - .5) * .10 + (fbm(16, 16, 33, 4) - .5) * .02
d1, d2, who = vor(8, 4, 3, wx * 1.15, wy); e = d2 - d1; e1, e2, w2 = vor(15, 11, 8, wx * 1.3, wy * 1.3); f = e2 - e1
R = np.random.default_rng(11); lev = R.random(64)[who % 64]; lev2 = R.random(400)[w2 % 400]
crack = sm(.0, .17, e + (fbm(24, 24, 40, 4) - .5) * .17); small = sm(.0, .10, f + (fbm(32, 32, 60, 3) - .5) * .09)
relief = fbm(7, 5, 70, 5); steps = relief * 11 + lev2 * 1.0 + (fbm(20, 14, 66, 4) - .5) * 2.4; layer = np.clip((np.floor(steps) + sm(.0, .30, steps % 1)) / 11 - .12, 0, 1)
grain = fbm(48, 20, 80, 4)
h = crack * (.34 + .14 * lev + .50 * layer) * (.94 + .06 * small) + .06 * grain * crack + .05 * (1 - crack) * grain; h = np.clip(h, 0, 1)
tone = np.clip(layer * .9 + lev * .25 + (grain - .5) * .5, 0, 1)[..., None]
col = lin(84, 64, 52) * (1 - tone) + lin(158, 134, 114) * tone; red = sm(.45, .75, fbm(5, 5, 90, 4))[..., None] * .35; col = col * (1 - red) + red * lin(136, 96, 74)
grey = sm(.5, .8, fbm(9, 7, 95, 4))[..., None] * .4; col = col * (1 - grey) + grey * lin(142, 134, 124); k = (1 - crack)[..., None]; col = col * (1 - k) + k * lin(66, 48, 38); col *= (.84 + .32 * fbm(64, 64, 97, 3))[..., None]
save('bark_pine', h, col, np.clip(.82 + .12 * grain, 0, 1), .055)
# ---- broadleaf: long ridges that run into each other, thin cracks across them
wx = (fbm(3, 2, 101) - .5) * .20 + (fbm(12, 6, 109, 4) - .5) * .045; wy = (fbm(5, 3, 121) - .5) * .06
d1, d2, who = vor(11, 3, 103, wx, wy, .95); e = d2 - d1; ridge = sm(.0, .42, e + (fbm(30, 14, 140, 4) - .5) * .16)
d1, d2, w2 = vor(20, 13, 108, wx * 1.2, wy + (fbm(8, 8, 118) - .5) * .08); cr = sm(.0, .09, d2 - d1 + (fbm(40, 30, 150, 3) - .5) * .10)
fib = fbm(60, 9, 160, 4); lump = fbm(9, 7, 170, 5); lv = R.random(97)[w2 % 97]
h = np.clip(ridge * (.50 + .24 * lump + .12 * lv) * (.80 + .20 * cr) + .14 * fib * (.35 + .65 * ridge), 0, 1)
tone = np.clip(.15 + .55 * ridge * lump * 1.4 + (fib - .5) * .6 + (lv - .5) * .25, 0, 1)[..., None]; col = lin(84, 74, 62) * (1 - tone) + lin(150, 140, 124) * tone
br = sm(.45, .7, fbm(6, 4, 180, 4))[..., None] * .5; col = col * (1 - br) + br * lin(118, 96, 74); k = (1 - ridge)[..., None] * .8; col = col * (1 - k) + k * lin(46, 38, 31); col *= (.85 + .30 * fbm(64, 64, 197, 3))[..., None]
save('bark_broad', h, col, np.clip(.84 + .1 * fib, 0, 1), .05)
