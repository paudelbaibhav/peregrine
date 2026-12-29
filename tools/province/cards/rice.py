"""Draws the standing rice of October: stems, long leaves and the bent, heavy ears, seen from the side, 0.9 m of a field's edge. python rice.py province/rice.webp"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = np.random.default_rng(5); S = 2048; img = Image.new('RGBA', (S, S), (120, 118, 40, 0)); d = ImageDraw.Draw(img)
def ribbon(P, w, c):      # a leaf: a line that gets thinner
    P = np.array(P); n = len(P); T = np.gradient(P, axis=0); N = np.stack([-T[:, 1], T[:, 0]], 1); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; W = np.array(w)[:, None] / 2; d.polygon([tuple(p) for p in np.vstack([P + N * W, (P - N * W)[::-1]])], fill=c)
def shade(c, k): return tuple(int(max(0, min(255, v * k))) for v in c) + (255,)
t = np.linspace(0, 1, 14)
for k in range(360):
    deep = k / 360; x = R.uniform(0.04, 0.96) * S; H = S * R.uniform(0.55, 0.86) * (0.86 + 0.14 * deep); lean = R.normal(0, 0.10) * S; light = 0.50 + 0.55 * deep + R.normal(0, 0.06)
    X = x + lean * t ** 1.6; Y = S - 4 - H * t; kind = R.random()
    if kind < 0.70:      # a leaf that bends over at its tip
        b = R.uniform(0.0, 0.5) * H; s = R.choice([-1, 1]); X = X + s * b * np.clip(t - 0.45, 0, 1) ** 2 * 1.6; Y = Y + b * np.clip(t - 0.62, 0, 1) ** 2 * 2.6; g = R.random(); c = (142, 156, 50) if g < 0.45 else (178, 166, 66) if g < 0.85 else (196, 172, 98); ribbon(np.stack([X, Y], 1), 17 * (1 - t ** 3) * R.uniform(0.6, 1.1) + 1.5, shade(c, light))
    else:                # a stem with its ear
        ribbon(np.stack([X, Y], 1), 9 - 4 * t, shade((160, 158, 70), light)); s = 1 if lean > 0 else -1; L = R.uniform(0.16, 0.24) * S; u = np.linspace(0, 1, 26); ex = X[-1] + s * L * 0.62 * np.sin(u * 1.5); ey = Y[-1] - L * 0.22 * np.sin(u * 2.2) + L * 0.80 * u ** 2.2
        for q in range(26):
            for m in range(4):
                a = R.uniform(0, 6.28); rr = R.uniform(0, 17) * (1.05 - 0.5 * u[q]); px, py = ex[q] + rr * np.cos(a), ey[q] + rr * np.sin(a) + 8 * u[q]; r1, r2 = 6.0, 11.5; g = R.uniform(0.82, 1.18); c = (214, 172, 74) if R.random() < 0.8 else (188, 170, 84); d.ellipse([px - r1, py - r2, px + r1, py + r2], fill=shade(c, light * g * 1.02))
a = np.asarray(img).astype(float); al = a[..., 3:] / 255; rgb = a[..., :3] * al; out = np.zeros((512, 512, 4)); k = S // 512
def down(v): return v.reshape(512, k, 512, k, -1).mean((1, 3))
A = down(al); C = down(rgb) / np.maximum(A, 1e-3); blur = C.copy(); 
for r in (2, 5, 12, 30):      # colour runs out under the holes, so no dark rim shows in the small copies
    w = np.asarray(Image.fromarray((A[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)[..., None] / 255; b = np.stack([np.asarray(Image.fromarray(np.clip(C[..., q] * A[..., 0], 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float) for q in range(3)], -1) / np.maximum(w, 1e-3); hole = (A < 0.5) & (w > 0.02) if r == 2 else (A < 0.5) & (w > 0.02) & (~done); done = hole if r == 2 else (done | hole); C = np.where(hole, b, C)
C = np.where((A < 0.5) & ~done, np.array([150, 146, 60.0]), C); Image.fromarray(np.concatenate([np.clip(C, 0, 255), A * 255], -1).astype('uint8')).save(sys.argv[1], quality=88, method=6, exact=True)
