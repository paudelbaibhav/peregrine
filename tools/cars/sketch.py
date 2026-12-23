"""A quick look at a car's skin and its cutting lines, before anything is built: side, front, rear, top and two corners, in some twenty seconds.
   python3 sketch.py falcata [out.png] [side,front,rear,top,fq,rq]"""
import os, sys, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import coach
COL = dict(HOLE=(18, 18, 20), WSCREEN=(40, 52, 62), SPINE=(30, 30, 33), BGLASS=(48, 60, 70), LOUVRE=(60, 60, 64), SILL=(60, 60, 62), LAMP_F=(235, 240, 250), SPLIT=(55, 55, 58), BLACK_R=(60, 60, 63), COWL=(35, 35, 38), BAND=(20, 20, 22), PANE=(48, 60, 70))
def colour(n): return next((c for k, c in COL.items() if n == k), (210, 30, 30) if n.startswith('LAMP_R') else (24, 24, 26))
def view(a):
    """One picture: where from (degrees round, up), its middle, how many metres wide, pixels."""
    name, az, el, c, wide, W, H = a; B = coach.load(name); az, el = np.radians(az), np.radians(el); d = -np.array([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)]); r = np.cross(d, [0, 0, 1.0]); r = r / np.linalg.norm(r) if np.linalg.norm(r) > 1e-3 else np.array([0, -1.0, 0]); u = np.cross(r, d); s = wide / W
    X, Y = np.meshgrid((np.arange(W) - W / 2 + .5) * s, (H / 2 - np.arange(H) - .5) * s); P = np.array(c) + X.reshape(-1, 1) * r + Y.reshape(-1, 1) * u - d * 3.6; t = np.zeros(len(P)); live = np.arange(len(P)); hit = np.zeros(len(P), bool); f = lambda q: B.skin(q * [1, np.where(True, 1, 1), 1])
    for _ in range(90):
        q = P[live] + t[live, None] * d; v = B.skin(np.c_[q[:, 0], np.abs(q[:, 1]), q[:, 2]]); box = np.abs(q[:, 0]) > 3.2; h = v < .0012; hit[live[h]] = True; t[live] += np.where(h, 0, np.clip(v, .001, .35) * .92); live = live[~h & (t[live] < 7.2)]
        if not len(live): break
    I = np.full((len(P), 3), 226.0); i = np.flatnonzero(hit); q = P[i] + t[i, None] * d; Q = np.c_[q[:, 0], np.abs(q[:, 1]), q[:, 2]]; n = np.stack([B.skin(Q + e) - B.skin(Q - e) for e in np.eye(3) * .002], 1); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; n[:, 1] *= np.where(q[:, 1] < 0, -1, 1)
    col = np.tile(np.array(B.D['sketch'] if 'sketch' in B.D else (205, 180, 60), float), (len(i), 1)); tag = np.array(['BODY'] * len(i), object)
    for nm, C, among in B.REGIONS: m = np.isin(tag, among) & (C(Q) < 0); tag[m] = nm; col[m] = colour(nm)
    for nm, C, among in B.SEAMS: v = C(Q); on = np.isin(tag, among); g = np.linalg.norm(np.stack([C(Q + e) - C(Q - e) for e in np.eye(3) * .002], 1) / .004, axis=1); col[on & (np.abs(v) < s * .75 * np.maximum(g, .3))] = (20, 20, 20); tag[on & (v < 0)] = nm
    for e in B.D.get('stripes', ()): on = np.isin(tag, ['BODY', 'HOOD', 'LID', 'BUMP_F', 'BUMP_R', 'DOOR_F']) & (B.stripe(e)(Q) < 0) & (col.max(1) > 25); col[on] = B.D.get('sketch2', (28, 28, 32))
    L = np.array([.35, .45, .82]); L = L / np.linalg.norm(L); rf = d - 2 * (n @ d)[:, None] * n; sh = .42 + .5 * np.clip(n @ L, 0, 1) + .12 * np.clip(n[:, 2], -1, 1); stripe = .5 + .5 * np.tanh(np.sin(np.degrees(np.arcsin(np.clip(rf[:, 2], -1, 1))) / 6.0) * 4); I[i] = np.clip(col * (sh + .10 * (stripe - .5))[:, None], 0, 255)
    # the wheels, as plain rings
    for ax_, tr, R in ((B.AX, B.TRACK_F, B.R_F), (-B.AX, B.TRACK_R, B.R_R)):
        if abs(np.sin(az)) > .9 and abs(el) < .1: e = np.hypot(P[:, 0] - ax_, P[:, 2] - R); I[e < R] = (28, 28, 30); I[e < R * .74] = (120, 122, 126); I[e < R * .2] = (50, 50, 52)
    return np.uint8(I.reshape(H, W, 3))
VIEWS = dict(side=(90, 0, (0, 0, .62), 4.9, 980, 300), front=(0, 0, (0, 0, .62), 2.3, 460, 300), rear=(180, 0, (0, 0, .62), 2.3, 460, 300), top=(90, 89.9, (0, 0, .6), 4.9, 980, 420), fq=(38, 14, (0, 0, .55), 4.6, 920, 420), rq=(142, 16, (0, 0, .55), 4.6, 920, 420))
if __name__ == '__main__':
    t = time.time(); nm = sys.argv[1]; out = next((a for a in sys.argv[2:] if a.endswith('.png')), '/tmp/sketch.png'); vs = next((a for a in sys.argv[2:] if not a.endswith('.png')), 'side,front,fq,rq').split(',')
    with ProcessPoolExecutor(4) as ex: I = dict(zip(vs, ex.map(view, [(nm, *VIEWS[v]) for v in vs])))
    rows = [r for r in ([v for v in g if v in I] for g in (('side', 'front', 'rear'), ('fq', 'rq'), ('top',))) if r]; W = max(sum(I[v].shape[1] for v in r) for r in rows); H = sum(max(I[v].shape[0] for v in r) for r in rows); Z = np.full((H, W, 3), 226, np.uint8); y = 0
    for r in rows:
        x = 0
        for v in r: h, w = I[v].shape[:2]; Z[y:y + h, x:x + w] = I[v]; x += w
        y += max(I[v].shape[0] for v in r)
    Image.fromarray(Z).save(out); print(out, round(time.time() - t, 1), 's')
