#!/usr/bin/env python3
"""The foam's pattern (water/foam.webp), made from scratch: python3 tools/water/make_foam.py. Needs numpy, scipy, Pillow.

A square that repeats, about 3.6 m of river across. Air beaten into water rises as bubbles; the raft of bubbles thins from
the middle of each patch of clear water that wells up, so ageing foam turns to a net of threads round clear cells.
  red    the order the foam goes in: bright threads last, the middles of the cells first. Spread as a bell curve
         (mean 0.5, spread 0.17), so the shader can say 'cover 30% of the water' and get 30%
  green  the bubbles themselves, fine
  blue   a slow, soft unevenness (the eddies that stir the foam)"""
import os, numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image
N = 1024; rng = np.random.default_rng(11); y, x = np.mgrid[0:N, 0:N] / N
def fbm(f0, octaves, fall=.5):
    q = np.zeros((N, N)); a = 1.0
    for o in range(octaves):
        f = f0 * 2 ** o; g = rng.normal(size=(f, f)); q += a * nd.zoom(np.pad(g, 3, mode='wrap'), N / f, order=3, mode='grid-wrap', grid_mode=True)[3 * N // f:3 * N // f + N, 3 * N // f:3 * N // f + N]; a *= fall
    return (q - q.mean()) / q.std()
def net(cells, warp, seed):
    r = np.random.default_rng(seed); m = int(np.sqrt(cells)); gx, gy = np.meshgrid(np.arange(m), np.arange(m)); pts = (np.stack([gx.ravel(), gy.ravel()], 1) + r.uniform(0, 1, (m * m, 2))) / m
    q = np.stack([(x + warp[0]) % 1, (y + warp[1]) % 1], -1).reshape(-1, 2); d, _ = cKDTree(pts % 1, boxsize=1).query(q, k=2, workers=-1)
    return ((d[:, 1] - d[:, 0]) * m).reshape(N, N), (d[:, 0] * m).reshape(N, N)          # 0 on the threads; and the distance to a cell's middle
w1 = (.030 * fbm(4, 5), .030 * fbm(4, 5)); w2 = (.012 * fbm(8, 5), .012 * fbm(8, 5))
big, _ = net(9 ** 2, w1, 1); mid, _ = net(22 ** 2, w2, 2); small, _ = net(58 ** 2, (.004 * fbm(16, 4), .004 * fbm(16, 4)), 3); _, bub = net(150 ** 2, (0 * x, 0 * x), 4)
clump, soft = fbm(3, 5, .55), fbm(5, 3, .45)
order = 1.15 * np.exp(-big / .16) + .8 * np.exp(-mid / .2) + .45 * np.exp(-small / .3) + .42 * clump + .12 * fbm(64, 3)
def bell(q, spread=.17):
    r = np.empty(q.size); r[np.argsort(q, axis=None)] = (np.arange(q.size) + .5) / q.size; from scipy.special import ndtri; return np.clip(.5 + spread * ndtri(r), 0, 1).reshape(q.shape)
im = np.stack([bell(order), bell(-bub + .5 * np.exp(-small / .25) + .25 * fbm(32, 4)), bell(soft)], -1)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'water', 'foam.webp')
Image.fromarray((im * 255 + .5).astype('u1')).save(out, quality=88, method=6); print(os.path.getsize(out) // 1024, 'KB')
