"""The sprigs that stand out of a tea bush close by, leaf by leaf (after photos of tea fields in Nepal and Assam: long young leaves point up out of the plucked top, light and yellow-green; the old ones under them are dark
and glossy; bare grey stems below; brown fallen leaves on the dark soil). Writes tea/sprigs.webp, 4 x 2 tiles: shoots, shoots, shoots, a lone tall shoot / a dark spray, a dark spray, stems, the ground under the bush."""
import numpy as np, cv2, os
T, K = 256, 3; S = T * K; out = np.zeros((2 * T, 4 * T, 4), 'f4'); OLD, NEW, STEM = np.array([.030, .064, .020]), np.array([.190, .290, .058]), np.array([.085, .066, .046])
def tile(seed, draw, fill):
    r = np.random.default_rng(seed); col = np.zeros((S, S, 3), 'f4') + fill; al = np.zeros((S, S), 'f4'); Y, X = np.mgrid[0:S, 0:S].astype('f4'); Y = S - 1 - Y
    def put(m, c): j = m > .5; col[j] = c[j] if c.ndim == 3 else c; al[j] = 1
    def leaf(x, y, an, L, B, c, bend=0.):      # from its stalk at (x, y), pointing along an (0: right, pi/2: up)
        dx, dy = X - x, Y - y; u = (dx * np.cos(an) + dy * np.sin(an)) / L; v = (-dx * np.sin(an) + dy * np.cos(an)) / B - bend * u * u; w = .5 * np.sin(np.pi * np.clip(u, 0, 1) ** .86) ** .82; m = ((u > 0) & (u < 1) & (np.abs(v) < w)).astype('f4')
        rib = np.exp(-(v / .035) ** 2); vein = .5 + .5 * np.cos((u - np.abs(v) * .6) * 62); half = np.where(v > 0, 1.12, .84); gloss = np.exp(-((v - .20) / .10) ** 2) * np.sin(np.pi * np.clip(u, 0, 1)); sh = (.80 + .16 * vein) * (1 + .55 * rib) * half * (.72 + .45 * np.clip(u, 0, 1)); put(m, np.array(c)[None, None] * sh[..., None] + (gloss * .045)[..., None] * m[..., None])
    def stem(x0, y0, x1, y1, w0, w1, c):
        t = np.clip(((X - x0) * (x1 - x0) + (Y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1); d = np.hypot(X - x0 - t * (x1 - x0), Y - y0 - t * (y1 - y0)); w = w0 + (w1 - w0) * t; put((d < w).astype('f4'), np.array(c)[None, None] * (.55 + .75 * (1 - (d / np.maximum(w, 1e-3)).clip(0, 1) ** 2))[..., None])
    draw(r, leaf, stem, put, X, Y); a = cv2.resize(al, (T, T), interpolation=cv2.INTER_AREA); c = cv2.resize(col * al[..., None], (T, T), interpolation=cv2.INTER_AREA) / np.maximum(a, 1e-3)[..., None]; c[a < .004] = fill; return np.dstack([c, a])
mix = lambda t, r: (OLD * (1 - t) + NEW * t) * r.uniform(.8, 1.2)
def shoots(r, leaf, stem, put, X, Y, n=9):
    for _ in range(16): leaf(r.uniform(.12, .88) * S, r.uniform(0, .16) * S, r.normal(np.pi / 2, .75), r.uniform(.26, .40) * S, r.uniform(.11, .15) * S, mix(r.uniform(0, .25), r), r.normal(0, .3))      # the old leaves they come out of
    for x in r.permutation(np.linspace(.14, .86, n)):
        x = x * S; h = r.uniform(.30, .62) * S; lean = r.normal(0, .13); x1 = x + lean * h; stem(x, 0, x1, h, 5, 3, NEW * .55)
        for k in range(3): t = .35 + .25 * k; side = 1 if (k + int(x)) % 2 else -1; leaf(x + lean * h * t, h * t, np.pi / 2 - lean - side * r.uniform(.45, .95), r.uniform(.22, .33) * S * (1 - .12 * k), r.uniform(.085, .12) * S, mix(np.clip(.35 + .3 * k + r.normal(0, .12), 0, 1), r), r.normal(0, .35))
        leaf(x1, h * .97, np.pi / 2 - lean + r.normal(0, .15), r.uniform(.15, .24) * S, .05 * S, mix(1.0, r) * 1.08)      # the bud
def lone(r, leaf, stem, put, X, Y): shoots(r, leaf, stem, put, X, Y, 4)
def spray(r, leaf, stem, put, X, Y):
    for _ in range(7): stem(S * .5, S * .02, r.uniform(.15, .85) * S, r.uniform(.45, .8) * S, 7, 3, STEM)
    for k in range(62): t = k / 62; x, y = r.uniform(.12, .88), r.uniform(.10, .74); leaf(x * S, y * S, np.pi / 2 + (.5 - x) * 1.6 + r.normal(0, .8), r.uniform(.19, .30) * S, r.uniform(.085, .13) * S, mix(np.clip(.32 * t + r.normal(0, .12), 0, .7), r) * (.55 + .6 * t), r.normal(0, .35))
def stems(r, leaf, stem, put, X, Y):
    for _ in range(8):
        x, y, an, w = r.uniform(.28, .72) * S, 0., r.normal(np.pi / 2, .30), r.uniform(17, 30)
        for k in range(4): L = r.uniform(.20, .30) * S; x1, y1 = x + np.cos(an) * L, y + np.sin(an) * L; stem(x, y, x1, y1, w, w * .74, STEM * r.uniform(.7, 1.25)); (stem(x, y, x + np.cos(an + .7) * L, y + np.sin(an + .7) * L, w * .5, w * .25, STEM) if r.random() < .5 else None); x, y, an, w = x1, y1, an + r.normal(0, .35), w * .74
    for _ in range(12): leaf(r.uniform(.1, .9) * S, r.uniform(.45, .85) * S, r.uniform(0, 6.283), r.uniform(.14, .22) * S, .085 * S, OLD * r.uniform(.6, 1.1))
def ground(r, leaf, stem, put, X, Y):
    n = sum(cv2.resize(r.random((k, k)).astype('f4'), (S, S), interpolation=cv2.INTER_CUBIC) / i for i, k in ((1, 6), (2, 17), (3, 60))) / 1.83; e = np.minimum(1, 2.6 * np.minimum(Y, S - Y) / S) ; f = (n + .75 * e - .55 > .42).astype('f4'); put(f, np.array([.050, .037, .025])[None, None] * (.5 + 1.0 * n + .25 * r.random((S, S)))[..., None])
    for _ in range(150): x, y = r.random(), .5 + .42 * (2 * r.random() - 1); c = [[.150, .092, .046], [.105, .066, .036], [.190, .130, .060], [.075, .085, .030]][r.integers(4)]; leaf(x * S, y * S, r.uniform(0, 6.283), r.uniform(.07, .12) * S, r.uniform(.03, .048) * S, np.array(c) * r.uniform(.7, 1.2), r.normal(0, .5))
for k, (seed, d, fill) in enumerate([(3, shoots, NEW * .6), (4, shoots, NEW * .6), (5, shoots, NEW * .6), (6, lone, NEW * .6), (7, spray, OLD), (8, spray, OLD), (9, stems, STEM), (10, ground, np.array([.05, .037, .025]))]): out[(k // 4) * T:(k // 4 + 1) * T, (k % 4) * T:(k % 4 + 1) * T] = tile(seed, d, fill)
s = out[..., :3].clip(0, 1); s = np.where(s < .0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - .055); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tea/sprigs.webp')
from PIL import Image
Image.fromarray((np.dstack([s, out[..., 3]]) * 255 + .5).astype('u1'), 'RGBA').save(f, 'WEBP', quality=88, method=6, exact=True); print(os.path.getsize(f) // 1000, 'KB')
