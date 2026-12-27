"""Clothes cut on a standing body (arms a little out), then worn: the body sits down inside them and they fall as they fall.
body: points V, triangles or quads F, joints J (name -> place). Everything in metres, x forward, y left, z up."""
import numpy as np; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter; from fabric import Cloth, normals
def field(V, F, keep, vox, blur, pad=.06):
    """how far each point of a grid lies outside the part of the body that keep(points) picks"""
    N = normals(V, F); k = keep(V); P, N = V[k], N[k]; lo, hi = P.min(0) - pad, P.max(0) + pad; ax = [np.arange(lo[i], hi[i], vox) for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1); d, i = cKDTree(P).query(G.reshape(-1, 3), k=6, workers=-1); w = 1 / (d ** 2 + 1e-7); w /= w.sum(1, keepdims=True); s = np.einsum('nk,nkj,nkj->n', w, G.reshape(-1, 3)[:, None] - P[i], N[i]); return lo, G, gaussian_filter((np.where(s < 0, -1, 1) * d[:, 0]).reshape(G.shape[:3]), blur)
def nets(lo, s, vox, smooth_=8):
    """the zero of a field as a skin of even squares (one point in every cell that the skin crosses)"""
    n = s.shape; I = s < 0; C = [np.ix_(*[np.arange(n[a] - 1) + o[a] for a in range(3)]) for o in np.ndindex(2, 2, 2)]; k = sum(I[c].astype(int) for c in C); on = (k > 0) & (k < 8); id_ = np.full(on.shape, -1); id_[on] = np.arange(on.sum()); acc = np.zeros(on.shape + (3,)); cnt = np.zeros(on.shape)
    corner = np.array(list(np.ndindex(2, 2, 2)))
    for a in range(3):
        for o in corner[corner[:, a] == 0]:
            q = o.copy(); q[a] = 1; A, B = s[np.ix_(*[np.arange(n[i] - 1) + o[i] for i in range(3)])], s[np.ix_(*[np.arange(n[i] - 1) + q[i] for i in range(3)])]; x = (A < 0) != (B < 0); t = np.where(x, A / (A - B + 1e-12 * (A == B)), 0); e = np.zeros(on.shape + (3,)); e[...] = o; e[..., a] = t; acc += e * x[..., None]; cnt += x
    P = (np.stack(np.nonzero(on), -1) + acc[on] / cnt[on][:, None]) * vox + lo; F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3; sl = [slice(1, n[i] - 1) for i in range(3)]; sl[a] = slice(0, n[a] - 1); s2 = list(sl); s2[a] = slice(1, n[a]); A, B = I[tuple(sl)], I[tuple(s2)]; x = np.stack(np.nonzero(A != B), -1); ins = A[A != B]; base = x + np.array([sl[i].start for i in range(3)])
        def at(db, dc): q = base.copy(); q[:, b] -= db; q[:, c] -= dc; return id_[tuple(q.T)]
        f = np.stack([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], -1); f[~ins] = f[~ins][:, ::-1]; F.append(f)
    F = np.vstack(F); F = F[(F >= 0).all(1)]; E = np.unique(np.sort(np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0); deg = np.bincount(E.ravel(), minlength=len(P))[:, None] + 1e-9
    for r in range(smooth_): m = np.zeros_like(P); np.add.at(m, E[:, 0], P[E[:, 1]]); np.add.at(m, E[:, 1], P[E[:, 0]]); P = P + (m / deg - P) * (.5 if r % 2 == 0 else -.52)
    return P, F
def cut(P, F, tests):
    """takes away the squares whose middle passes one of the tests; keeps the largest piece -> points, squares, which points lie on an edge"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; m = P[F].mean(1); gone = np.zeros(len(F), bool)
    for t in tests: gone |= t(m)
    F = F[~gone]; r = np.repeat(F[:, 0], 3), F[:, 1:].ravel(); n, l = connected_components(coo_matrix((np.ones(len(r[0])), r), shape=(len(P),) * 2), directed=False); F = F[l[F[:, 0]] == np.bincount(l[F[:, 0]]).argmax()]; u, i = np.unique(F, return_inverse=True); F = i.reshape(-1, 4); E, c = np.unique(np.sort(np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0, return_counts=True); e = np.zeros(len(u), bool); e[E[c == 1].ravel()] = True; P = P[u].copy(); R = E[c == 1]; dg = np.bincount(R.ravel(), minlength=len(P))[:, None] + 1e-9
    for _ in range(5): m = np.zeros_like(P); np.add.at(m, R[:, 0], P[R[:, 1]]); np.add.at(m, R[:, 1], P[R[:, 0]]); P[e] += .5 * ((m / dg)[e] - P[e])      # (the scissors cut a clean line)
    return P, F, e
def wear(cloth, body, t_in=1.2, settle=.8, fps=24, sub=8, gap=.004, log=None, **k):
    """body(u): the body's points on its way from standing (0) to the pose (1); then it is left to settle"""
    dt = 1 / fps / sub; n = 0
    for f in range(int((t_in + settle) * fps)):
        for q in range(sub):
            u = min(1, (n * dt) / t_in); u = u * u * (3 - 2 * u); B = body(u); cloth.step(dt, B, gap=gap, n=n, **k); n += 1
        if log and f % 8 == 0: log(f)
    return cloth
