"""How water and time shape hills: uplift against rivers cutting down (stream power, solved from the sea upward: Braun and Willett 2013) and soil creeping
downhill. Gives branching valleys and spurs between them, as in Nepal's middle hills, instead of noise."""
import numpy as np, numba as nb
@nb.njit(cache=True)
def _order(z, rec, w):
    ny, nx = z.shape; n = nx * ny; dist = np.ones(n)
    for j in range(ny):
        for i in range(nx):
            k = j * nx + i; rec[k] = k; best = 0.0
            if w[j, i]: continue
            for dj in (-1, 0, 1):
                for di in (-1, 0, 1):
                    a, b = j + dj, i + di
                    if (di or dj) and 0 <= a < ny and 0 <= b < nx:
                        L = 1.41421356 if di and dj else 1.0; s = (z[j, i] - z[a, b]) / L
                        if s > best: best = s; rec[k] = a * nx + b; dist[k] = L
    nd = np.zeros(n + 1, nb.int64)
    for k in range(n): nd[rec[k] + 1] += 1
    nd = np.cumsum(nd); D = np.empty(n, nb.int64); f = nd.copy()
    for k in range(n): D[f[rec[k]]] = k; f[rec[k]] += 1
    st = np.empty(n, nb.int64); m = 0; q = np.empty(n, nb.int64)
    for r in range(n):
        if rec[r] != r: continue
        t = 0; q[0] = r; t = 1
        while t:
            t -= 1; k = q[t]; st[m] = k; m += 1
            for u in range(nd[k], nd[k + 1]):
                c = D[u]
                if c != k: q[t] = c; t += 1
    return st, dist
@nb.njit(cache=True)
def _cut(z, st, rec, dist, up, w, Kdt, cell):
    zf = z.ravel(); n = zf.size; A = np.full(n, cell * cell); uf = up.ravel(); wf = w.ravel()
    for m in range(n - 1, -1, -1):
        k = st[m]
        if rec[k] != k: A[rec[k]] += A[k]
    for m in range(n):
        k = st[m]
        if wf[k]: continue
        zf[k] += uf[k]
        if rec[k] != k: c = Kdt * np.sqrt(A[k]) / (dist[k] * cell); zf[k] = (zf[k] + c * zf[rec[k]]) / (1 + c)
    return A
def hills(up, fixed, cell, steps=160, K=.055, creep=.18, seed=3, z0=None):
    """up: metres raised a step, fixed: where the ground is held at 0 (river, plain, the world's rim)"""
    z = np.random.default_rng(seed).random(up.shape) * 2 if z0 is None else z0.copy(); z[fixed] = 0 if z0 is None else z[fixed]; rec = np.empty(z.size, np.int64)
    for t in range(steps):
        st, d = _order(z, rec, fixed); A = _cut(z, st, rec, d, up, fixed, K, cell); L = np.zeros_like(z); L[1:-1, 1:-1] = z[2:, 1:-1] + z[:-2, 1:-1] + z[1:-1, 2:] + z[1:-1, :-2] - 4 * z[1:-1, 1:-1]; z = np.where(fixed, z, z + creep * L)
    return z, A.reshape(z.shape)
import heapq
@nb.njit(cache=True)
def fill(z, out):
    """no hollow without a way out: every one is filled to its lowest rim (Barnes 2014)"""
    ny, nx = z.shape; f = z.copy(); done = out.copy(); h = [(0.0, 0)]; h.pop()
    for j in range(ny):
        for i in range(nx):
            if done[j, i] or j == 0 or i == 0 or j == ny - 1 or i == nx - 1: done[j, i] = True; heapq.heappush(h, (f[j, i], j * nx + i))
    while len(h):
        v, k = heapq.heappop(h); j = k // nx; i = k % nx
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                a, b = j + dj, i + di
                if 0 <= a < ny and 0 <= b < nx and not done[a, b]: done[a, b] = True; f[a, b] = max(f[a, b], v); heapq.heappush(h, (f[a, b], a * nx + b))
    return f
