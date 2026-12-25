# The shape of each crown: points strewn where its leafy ends hang (Dec 25, "trees real on every road"). The first crowns came from Infinigen's trees, a
# young tree's few bare arms; photos show heaps of round clumps with dark hollows between them. Height and spread stay as they were, so every tree stands
# where it stood and hides about what it hid.       python3 crowns.py      writes crowns.json (the shrubs' are kept)
import json, os, numpy as np
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'crowns.json'); D = json.load(open(F)); unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def lobes(L, n, seed, low=-.55):          # L: (x, y, z, radius, how flat); points in the outer shell of each clump, none in the heart of another one, few on its under side
    r = np.random.default_rng(seed); L = np.array(L, float); w = L[:, 3] ** 2; out = []
    while len(out) < n:
        i = r.choice(len(L), p=w / w.sum()); d = unit(r.normal(0, 1, 3)); 
        if d[1] < low and r.random() < .75: continue
        p = L[i, :3] + d * L[i, 3] * r.uniform(.62, 1) ** .6 * np.array([1, L[i, 4], 1]); q = np.linalg.norm((p - L[:, :3]) / np.stack([L[:, 3], L[:, 3] * L[:, 4], L[:, 3]], 1), axis=1); q[i] = 1
        if q.min() > .58: out.append(p)
    return np.array(out)
def broad(H, R, low, n, seed, k):         # a hill broadleaf: one clump on top, two uneven rings of them below, lower ones out on the big limbs
    r = np.random.default_rng(seed); L = [(r.normal(0, .1) * R, H - .30 * R, r.normal(0, .1) * R, .46 * R, .85)]; C = H - low
    for ring, (y, rad, m, s) in enumerate(((.66, .50, k, .44), (.34, .64, k + 1, .43), (.10, .52, k - 1, .33))):
        a0 = r.uniform(0, 6.28)
        for j in range(m): a = a0 + (j + r.uniform(-.25, .25)) * 6.283 / m; q = r.uniform(.78, 1.2); L.append((np.cos(a) * rad * R * q, low + C * (y + r.uniform(-.07, .07)), np.sin(a) * rad * R * q, s * R * r.uniform(.8, 1.15), r.uniform(.62, .82)))
    P = lobes(L, n, seed + 1); P[:, 1] = np.clip(P[:, 1], low, H); return P * [1, 1, 1]
def sal(H, R, low, n, seed):              # sal: a long narrow crown, clumps up the stem at every height, a gap here and there
    r = np.random.default_rng(seed); L = [(0, H - .42 * R, 0, .52 * R, 1.0)]; m = 11
    for j in range(m): t = (j + .3) / m; a = j * 2.4 + r.uniform(-.4, .4); wide = np.sin(np.pi * min(1, .20 + .72 * t)) ** .7; q = r.uniform(.42, .66) * wide; L.append((np.cos(a) * R * q, low + .25 + (H - low - .9 * R) * t, np.sin(a) * R * q, R * r.uniform(.40, .56), r.uniform(.7, .95)))
    P = lobes(L, n, seed + 1); P[:, 1] = np.clip(P[:, 1], low, H); return P
def pine(H, R, low, n, seed, k, old):     # chir pine: a bare stem, then whorls of limbs with sky between them, each limb's needles in a light round pad at its end; the top round when old
    r = np.random.default_rng(seed); L = [(0, H - .42, 0, .50, .85)]; s = 0
    while len(L) < k and s < 4000:
        s += 1; t = (len(L) - .5) / k + r.uniform(-.06, .06); t = float(np.clip(t, 0, .97)); reach = R * (.80 + 1.0 * t if t < .2 else (1 - ((t - .2) / .86) ** old) ** .75); a = len(L) * 2.4 + r.uniform(-.7, .7); f = r.uniform(.60, 1.0) if r.random() < .8 else r.uniform(.2, .5); q = r.uniform(.42, .66) * (1 - .22 * t)
        p = np.array([np.cos(a) * (reach * f - q * .3), low + .3 + (H - low - .9) * t, np.sin(a) * (reach * f - q * .3)]); M = np.array(L); d = np.linalg.norm((p - M[:, :3]) * [1, 1.5, 1], axis=1)
        if (d < (.80 if s < 3000 else .6) * (q + M[:, 3])).any(): continue
        L.append((*p, q, r.uniform(.58, .75)))
    r = np.random.default_rng(seed + 1); M = np.array(L); w = M[:, 3] ** 2; w = w / w.sum(); out = []
    while len(out) < n:
        i = r.choice(len(M), p=w); d = unit(r.normal(0, 1, 3))
        if d[1] < -.35 and r.random() < .8: continue
        c = M[i, :3]; g = np.hypot(c[0], c[2]); out.append(c + d * M[i, 3] * r.uniform(.15, 1) ** .5 * np.array([1, M[i, 4], 1]) + np.array([0, .10 * np.hypot(*(c + d * M[i, 3])[[0, 2]]) - .10 * g, 0]))
    P = np.array(out); P[:, 1] = np.clip(P[:, 1], low, H); P[int(np.argmax(P[:, 1]))] = (0, H, 0); print('pads', len(L)); return P
N = {'broad_3': broad(10.1, 3.75, 2.9, 1100, 31, 5), 'broad_7': broad(6.75, 3.0, 1.35, 1200, 57, 4), 'sal_1': sal(13.7, 2.55, 7.3, 1150, 11),
     'pine_1': pine(7.4, 2.35, 2.3, 1150, 5, 24, 1.9), 'pine_2': pine(8.35, 2.4, 3.0, 1150, 8, 26, 1.55), 'pine_5': pine(6.35, 2.5, 1.0, 1150, 12, 27, 1.1)}
for k, P in N.items(): D[k] = np.round(P, 2).tolist(); r = np.hypot(P[:, 0], P[:, 2]); print(k, len(P), 'height', P[:, 1].max().round(2), 'from', P[:, 1].min().round(2), 'reach', np.percentile(r, [50, 95, 100]).round(2))
json.dump(D, open(F, 'w'), separators=(',', ':'))
