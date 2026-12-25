"""A picture of the plucked top of a tea bush, 0.7 m of it, painted leaf by leaf: dark old leaves below, young yellow-green ones on top. Writes tea/leaves.webp (colour, how high in alpha) and tea/leaves_n.webp (the way it faces)."""
import numpy as np, cv2, os
N, K = 512, 2; W = N * K; r = np.random.default_rng(11); col = np.zeros((W, W, 3), 'f4') + (.030, .052, .022); H = np.zeros((W, W), 'f4')
yy, xx = np.meshgrid(np.arange(W), np.arange(W), indexing='ij')
def leaf(cx, cy, an, L, B, z, tilt, c):
    R = int(L * .62); X, Y = np.meshgrid(np.arange(-R, R + 1), np.arange(-R, R + 1)); u = (X * np.cos(an) + Y * np.sin(an)) / L + .5; v = (-X * np.sin(an) + Y * np.cos(an)) / B
    w = np.sin(np.pi * np.clip(u, 0, 1) ** .82) ** .8 * .5; inn = (u > 0) & (u < 1) & (np.abs(v) < w); saw = 1 - .1 * (np.sin(u * 95) > .5) * (np.abs(v) > w * .82)
    h = z + tilt * (u - .3) * 14 - 26 * np.abs(v) ** 1.4 * -1 * .35 + 3 * np.sin(u * np.pi); rib = np.exp(-(v / .035) ** 2); vein = .5 + .5 * np.cos((u * 1.0 - np.abs(v) * .55) * 58); shade = (.86 + .16 * vein) * (1 + .5 * rib) * saw * (.75 + .5 * u * (tilt > 0) + .25 * (np.abs(v) < w * .6))
    J, I = (Y + int(cy)) % W, (X + int(cx)) % W; top = inn & (h > H[J, I]); j, i = J[top], I[top]; H[j, i] = h[top] - 2.2 * rib[top]; col[j, i] = (np.array(c) * shade[top][:, None])
for k in range(2600):
    t = (k / 2600) ** .8; z = 8 + 62 * t + r.normal() * 7; L = r.uniform(70, 118) * K / 2 * (1 - .28 * t); old, new = np.array([.052, .105, .030]), np.array([.235, .335, .062]); m = np.clip((t - .55) * 1.9 + r.normal() * .22, 0, 1); c = (old * (1 - m) + new * m) * r.uniform(.8, 1.22) * (.45 + .55 * t)
    if r.random() < .012: c = np.array([.30, .20, .06]) * r.uniform(.6, 1)
    leaf(r.uniform(0, W), r.uniform(0, W), r.uniform(0, 6.283), L, L * r.uniform(.40, .52), z, r.uniform(-.2, 1.1), c)
occ = np.clip(1 + (H - cv2.GaussianBlur(np.tile(H, (3, 3)), (0, 0), 9 * K)[W:2 * W, W:2 * W]) / 34, .35, 1.15); col *= occ[..., None]
T = np.tile(cv2.GaussianBlur(H, (0, 0), .8), (3, 3)); gx = cv2.Sobel(T, cv2.CV_32F, 1, 0)[W:2 * W, W:2 * W] / 8; gy = cv2.Sobel(T, cv2.CV_32F, 0, 1)[W:2 * W, W:2 * W] / 8; n = np.dstack([-gx * .8, gy * .8, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
dn = lambda q: cv2.resize(q.astype('f4'), (N, N), interpolation=cv2.INTER_AREA); s = np.clip(dn(col), 0, 1); s = np.where(s < .0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - .055); h = dn(H); h = (h - h.min()) / (h.max() - h.min())
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tea/'); cv2.imwrite(root + 'leaves.webp', np.dstack([s[..., ::-1]]).clip(0, 1) * 255, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(root + 'leaves_n.webp', (dn(n)[..., ::-1] * .5 + .5) * 255, [cv2.IMWRITE_WEBP_QUALITY, 90]); print('mean colour (linear)', dn(col).mean((0, 1)).round(3), {f: os.path.getsize(root + f) // 1000 for f in os.listdir(root)})
