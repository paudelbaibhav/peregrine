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
def broad(H, R, low, n, seed, k, full=1.):         # a hill broadleaf: one clump on top, two uneven rings of them below, lower ones out on the big limbs
    r = np.random.default_rng(seed); L = [(r.normal(0, .1) * R, H - .30 * R, r.normal(0, .1) * R, .46 * R, .85)]; C = H - low
    for ring, (y, rad, m, s) in enumerate(((.66, .50, k, .44), (.34, .64, k + 1, .43), (.10, .52, k - 1, .33))):
        a0 = r.uniform(0, 6.28)
        for j in range(m): a = a0 + (j + r.uniform(-.25, .25)) * 6.283 / m; q = r.uniform(.78, 1.2); L.append((np.cos(a) * rad * R * q, low + C * (y + r.uniform(-.07, .07)), np.sin(a) * rad * R * q, s * R * r.uniform(.8, 1.15) * full, r.uniform(.62, .82) * full))
    P = lobes(L, n, seed + 1); P[:, 1] = np.clip(P[:, 1], low, H); return P * [1, 1, 1]
def sal(H, R, low, n, seed):              # sal: a long narrow crown, clumps up the stem at every height, a gap here and there
    r = np.random.default_rng(seed); L = [(0, H - .42 * R, 0, .52 * R, 1.0)]; m = 11
    for j in range(m): t = (j + .3) / m; a = j * 2.4 + r.uniform(-.4, .4); wide = np.sin(np.pi * min(1, .20 + .72 * t)) ** .7; q = r.uniform(.42, .66) * wide; L.append((np.cos(a) * R * q, low + .25 + (H - low - .9 * R) * t, np.sin(a) * R * q, R * r.uniform(.40, .56), r.uniform(.7, .95)))
    P = lobes(L, n, seed + 1); P[:, 1] = np.clip(P[:, 1], low, H); return P
def pine(H, R, low, n, seed, old, step):  # chir and blue pine: one straight stem to the very top, limbs in whorls that get shorter upward, each limb a flat feather that rises at its end, sky between the storeys
    r = np.random.default_rng(seed); out = [(0, H, 0), (0.03, H - .14, 0), (-.05, H - .26, .05), (.05, H - .38, -.05), (.02, H - .5, .07)]; y = low; a0 = 0
    while y < H - .42:
        t = (y - low) / (H - low); reach = R * ((1 - t) ** old * .94 + .06) * min(1, .70 + 2.6 * t); m = int(r.integers(4, 7)) if t < .8 else 4; a0 += .9 + r.uniform(-.3, .3)
        for j in range(m):                                   # one limb: some short, some broken off, the odd one far out, so the outline is ragged
            q = reach * (r.uniform(.78, 1.16) if r.random() < .8 else r.uniform(.42, .72)); a = a0 + (j + r.uniform(-.24, .24)) * 6.283 / m; y0 = y + r.uniform(-.09, .09); up = (-.10 + .62 * t) * q; tip = .20 * q; bare = .38 if t < .6 else .16
            dx, dz = np.cos(a), np.sin(a); s = bare * q
            while s < q:
                f = s / q; side = .36 * q * np.sin(np.pi * min(1, (f - bare * .6) / (1.10 - bare * .6))) ** .8; h = y0 + up * f - .10 * q * np.sin(np.pi * f) + tip * f ** 3
                for e in ([0] if side < .08 else [-.5, .5] if side < .20 else [0, -1, 1] if side < .36 else [-.36, .36, -1, 1]): z = e * side * r.uniform(.8, 1.15); g = s - abs(z) * .25 + r.normal(0, .04); out.append((dx * g - dz * z, h + r.normal(0, .025) + abs(e) * .03, dz * g + dx * z))
                s += .118 * r.uniform(.85, 1.15)
        y += step * r.uniform(.82, 1.2) * (1.15 - .50 * t)
    P = np.array(out); print('points', len(P)); q = r.permutation(np.arange(1, len(P)))[:n - 1] if len(P) > n else np.arange(1, len(P)); P = P[np.concatenate([[0], np.sort(q)])]; P[:, 1] = np.clip(P[:, 1], low * .8, H); return P
N = {'broad_3': broad(10.1, 3.75, 2.9, 1500, 31, 5, 1.16), 'broad_7': broad(6.75, 3.0, 1.35, 1200, 57, 4), 'sal_1': sal(13.7, 2.55, 7.3, 1150, 11),
     'pine_1': pine(7.4, 2.25, 1.6, 1500, 5, .98, .60), 'pine_2': pine(8.35, 2.2, 2.0, 1500, 8, .84, .60), 'pine_5': pine(6.35, 2.65, .95, 1500, 12, .74, .58)}
for k, P in N.items(): D[k] = np.round(P, 2).tolist(); r = np.hypot(P[:, 0], P[:, 2]); print(k, len(P), 'height', P[:, 1].max().round(2), 'from', P[:, 1].min().round(2), 'reach', np.percentile(r, [50, 95, 100]).round(2))
json.dump(D, open(F, 'w'), separators=(',', ':'))
