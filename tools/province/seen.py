"""What the photos of the road say about the houses beside it: how many floors, which colour the wall. Only these numbers go on, no picture does. The houses' places come from the map (homes.pkl), the camera's from
the photo's own place, set on the driving line. python3 seen.py photos index.json lap.json -> tools/province/seen.json: [x, y, floors, r, g, b, photos] with r g b as the share of light a white wall would send back.
index.json: { id, seq, x, y, s } of each photo. A house counts when at least two photos see it, away from trees and with no nearer house before it."""
import glob, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from common import *
SEQ = {'W0Byp5e4IRcDvAEngQZbfF': (.87, .607, .850), 'rQN9FExoZ2gnyPqIT5Vs0H': (.87, .572, .872), 'tAhX7fFRWoauyLx580cvIp': (.87, .598, .866)}; CAM, ROLL = .87, 4.5      # (fitted on upright poles and on the stripes of the crossings) focal length, vanishing point of the road (shares of the picture), height of the camera; how far the phone was turned, left side down
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def place(o, LAP):
    i = int(o['s']); k = np.arange(max(0, i - 25), min(len(LAP) - 13, i + 25)); k = k[np.hypot(LAP[k, 0] - o['x'], LAP[k, 1] - o['y']).argmin()]; a, b = LAP[k + 12], LAP[k]; return b[0], b[1], np.arctan2(a[1] - b[1], a[0] - b[0])
def sky(im):      # True where the open sky stands over a column, wires and poles forgiven
    f = im.astype(float) / 255; b = np.stack([nd.gaussian_filter(f[..., k], 1.5) for k in range(3)], -1); g = b.mean(2); H, W = g.shape; hi = np.percentile(g[:H // 3], 60); s = (g > hi * .58) & (b.max(2) - b.min(2) < .22) & (nd.gaussian_gradient_magnitude(f.mean(2), 1.2) < .022); s[int(H * .86):] = False
    # the sky's own colour, a smooth sheet over the picture, fitted to what fits it: a pale wall lies off the sheet
    v, u = np.mgrid[0:H, 0:W]; u, v = u / W - .5, v / H - .5; A = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, v ** 3, u * v * v, u * u * v], -1); fit = s.copy()
    for lim in (.12, .08, .06): q = np.flatnonzero(fit)[::37]; X = np.linalg.lstsq(A.reshape(-1, 9)[q], b.reshape(-1, 3)[q], rcond=None)[0]; off = np.abs(b - A @ X).max(2); fit = s & (off < lim)
    s = s & (off < max(.05, min(.10, 3.2 * off[fit].std() + .02))); s = nd.binary_closing(np.pad(s, 12, mode='edge'), np.ones((11, 9)))[12:-12, 12:-12]; lab, n = nd.label(s); top = np.unique(lab[:4]); return np.isin(lab, top[top > 0]), f
def look(o, F, LAP, H, tree):
    fo, cx, cy = SEQ[o['seq']]; im = Image.open(F[o['id']]).convert('RGB'); w, h = im.size; im = np.asarray(im.rotate(-ROLL, Image.BILINEAR, center=(cx * w, cy * h))); f = fo * w; S, rgb = sky(im); X, Y, A = place(o, LAP); ca, sa = np.cos(A), np.sin(A); out = []; near = np.full(w, 1e9); ref = np.median(rgb[: int(h * .7)][S[: int(h * .7)]], axis=0) if S[: int(h * .7)].any() else np.ones(3) * .8
    c = []
    for n in tree.query_ball_point((X + 28 * ca, Y + 28 * sa), 42):
        q = H[n]; fx, fy = np.cos(q[2]), np.sin(q[2]); mx, my = q[0] + fx * q[4] / 2, q[1] + fy * q[4] / 2; e = np.array([(mx - fy * s * q[3] / 2, my + fx * s * q[3] / 2) for s in (-1, 1)]) - (X, Y); u, v = e @ (ca, sa), e @ (sa, -ca)
        if u.min() < 5: continue
        c.append((u.mean(), n, u, v, (-fx * ca - fy * sa), np.hypot(X - mx, Y - my), (X - mx) * fx + (Y - my) * fy))
    for um, n, u, v, facing, dist, before in sorted(c):
        p = cx * w + f * v / u; a, b = (0, 1) if p[0] < p[1] else (1, 0); x0, x1 = p[a], p[b]; L, R = int(max(0, x0)), int(min(w, x1))
        if R <= L: continue
        free = near[L:R] > um; was = free.copy(); near[L:R] = np.minimum(near[L:R], um)
        if before < 2 or u.min() > 48 or x1 - x0 < 16 or R - L < .4 * (x1 - x0) or R - L < 14 or free.mean() < .7: continue
        m0, m1 = int(L + (R - L) * .22), int(L + (R - L) * .8); cols = np.arange(m0, m1); 
        if len(cols) < 8: continue
        t = (cols - cx * w) / f; du, dv = u[b] - u[a], v[b] - v[a]; k = (t * u[a] - v[a]) / (dv - t * du + 1e-9); U = u[a] + k * du; blk = ~S[:, cols]; foot = np.clip((cy * h + CAM * f / U).astype(int), 0, h - 1); top = np.full(len(cols), np.nan); col = []
        for i in range(len(cols)):
            z = np.flatnonzero(S[: min(foot[i], int(cy * h)), cols[i]]); top[i] = CAM + (cy * h - (z[-1] if len(z) else 0)) / f * U[i] if len(z) else 99
        hi = np.median(top); 
        if hi > 24 or hi < 2.3 or np.percentile(top, 80) - np.percentile(top, 20) > 2.2: continue
        lo = 3.6 if hi > 5.2 else 1.0
        for i in range(0, len(cols), 2):
            r0, r1 = int(cy * h - (hi - .5 - CAM) * f / U[i]), int(cy * h - (lo - CAM) * f / U[i]); col.append(rgb[max(0, r0): max(0, r1), cols[i]])
        col = np.concatenate(col) if col else np.zeros((0, 3))
        if len(col) < 60: continue
        g = (col[:, 1] > col[:, 0] * 1.10) & (col[:, 1] > col[:, 2] * 1.12) & (col.max(1) < .55); green = g.mean(); C = lin(col) / lin(ref); lum = C.mean(1); keep_ = lum > np.percentile(lum, 35); q = C[keep_]
        # the colour most of the wall has: the fullest place in the space of colours
        e = np.sqrt(np.clip(q, 0, 2)); hist, ed = np.histogramdd(e, bins=(14, 14, 14), range=((0, 1.2),) * 3); hist = nd.uniform_filter(hist, 3); b_ = np.unravel_index(hist.argmax(), hist.shape); mid = np.array([(ed[j][b_[j]] + ed[j][b_[j] + 1]) / 2 for j in range(3)]); sel = (np.abs(e - mid) < .11).all(1); 
        out.append((n, hi, *(q[sel].mean(0) if sel.sum() > 5 else q.mean(0)), green, um, sel.mean()))
    return out
if __name__ == '__main__':
    from scipy.spatial import cKDTree; from multiprocessing import Pool
    F = {os.path.basename(p)[:-4]: p for p in glob.glob(sys.argv[1] + '/**/*.jpg', recursive=True)}; O = [o for o in json.load(open(sys.argv[2])) if o['seq'] in SEQ and o['s'] is not None and (o.get('d') or 0) < 9]; LAP = np.array(json.load(open(sys.argv[3]))); H = np.asarray(kept('homes'), float); H = H[H[:, 6] != 0]; tree = cKDTree(H[:, :2]); print(len(O), 'photos')
    def one(o):
        try: return look(o, F, LAP, H, tree)
        except Exception as e: return [str(e)]
    import multiprocessing as mp; mp.set_start_method('fork', force=True)
    with mp.Pool(4) as P: R = P.map(one, O, chunksize=8)
    bad = [r for q in R for r in q if isinstance(r, str)]; print('errors', len(bad), bad[:2]); G = {}
    for q in R:
        for r in q:
            if not isinstance(r, str) and r[5] < .35: G.setdefault(r[0], []).append(r[1:])
    out = []
    for n, r in G.items():
        r = np.array(r)
        if len(r) < 2: continue
        hi = np.median(r[:, 0]); c = np.median(r[:, 1:4], axis=0); out.append([round(H[n, 0], 1), round(H[n, 1], 1), round(float(hi), 1), *[round(float(v), 3) for v in c], len(r), round(float(np.percentile(r[:, 0], 75) - np.percentile(r[:, 0], 25)), 1)])
    json.dump(out, open(sys.argv[4] if len(sys.argv) > 4 else 'seen_raw.json', 'w')); a = np.array(out); print(len(out), 'houses seen; height', np.percentile(a[:, 2], [5, 25, 50, 75, 95]), 'light', np.percentile(a[:, 3:6].mean(1), [5, 25, 50, 75, 95]).round(2), 'spread', np.median(a[:, 7]))
