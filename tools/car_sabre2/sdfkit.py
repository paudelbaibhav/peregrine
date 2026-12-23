"""Shapes as functions, turned into clean game meshes (the tool every car part is made with).

A part is a function F(P) of points (n, 3): negative inside, positive outside. The mesh comes from it in four steps:
  1. surface nets on a grid of `cell` metres give an even net of faces;
  2. every corner is moved exactly onto F = 0;
  3. edges are split where the surface turns more than a few degrees, and only there (flat panels stay cheap);
  4. each corner's normal is the function's own gradient. The shine on a panel is then as smooth as the function, however
     the panel is cut. (The first Sabre copied normals between meshes and got comb marks along every line.)
Cuts (panel gaps, windows, lamps) are functions too: a triangle that crosses the line is split on it.
Metres; x forward, y left, z up."""
import numpy as np

EPS = 4e-4


def smin(a, b, k):
    """Smooth union with a round of about k metres."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * h * k / 6.0


def smax(a, b, k):
    return -smin(-a, -b, k)


def S(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def grad(F, P, e=EPS):
    g = np.empty_like(P)
    for i in range(3):
        d = np.zeros(3); d[i] = e
        g[:, i] = (F(P + d) - F(P - d)) / (2 * e)
    return g


def normals(F, P, e=EPS):
    g = grad(F, P, e)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def project(F, P, it=5, maxstep=0.03):
    P = P.copy()
    for _ in range(it):
        g = grad(F, P)
        s = F(P)[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), 1e-6)
        n = np.linalg.norm(s, axis=1, keepdims=True)
        P -= s * np.minimum(1, maxstep / np.maximum(n, 1e-12))
    return P


class Mesh:
    """P points, T triangles, tag: one whole number a triangle (which piece it belongs to)."""

    def __init__(self, P, T, tag=None, N=None):
        self.P, self.T = np.asarray(P, float), np.asarray(T, int).reshape(-1, 3)
        self.tag = np.zeros(len(self.T), int) if tag is None else np.asarray(tag, int)
        self.N = N
        self.fix = np.zeros(len(self.P), bool)     # corners that sit on a cut already: later cuts leave them there

    def copy(self):
        return Mesh(self.P.copy(), self.T.copy(), self.tag.copy(), None if self.N is None else self.N.copy())

    def pick(self, keep):
        """The triangles in `keep`, with only the points they use."""
        T = self.T[keep]
        used, inv = np.unique(T, return_inverse=True)
        return Mesh(self.P[used], inv.reshape(-1, 3), self.tag[keep], None if self.N is None else self.N[used])

    def mirrored(self):
        P = self.P * [1, -1, 1]
        return Mesh(P, self.T[:, ::-1], self.tag.copy(), None if self.N is None else self.N * [1, -1, 1])


def join(ms):
    ms = [m for m in ms if len(m.T)]
    P, T, G, N, a = [], [], [], [], 0
    for m in ms:
        P.append(m.P); T.append(m.T + a); G.append(m.tag); a += len(m.P)
        N.append(m.N if m.N is not None else flat_normals(m))
    if not ms:
        return Mesh(np.zeros((0, 3)), np.zeros((0, 3), int))
    return Mesh(np.concatenate(P), np.concatenate(T), np.concatenate(G), np.concatenate(N))


def flat_normals(m):
    a, b, c = (m.P[m.T[:, i]] for i in range(3))
    fn = np.cross(b - a, c - a)
    N = np.zeros_like(m.P)
    for i in range(3):
        np.add.at(N, m.T[:, i], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def nets(F, lo, hi, cell, half=False):
    """Surface nets. half: only y >= 0 is made, with its edge exactly on y = 0 (mirror it afterwards)."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    if half:
        lo[1] = -cell
    n = np.ceil((hi - lo) / cell).astype(int) + 1
    ax = [lo[i] + cell * np.arange(n[i]) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    V = np.concatenate([F(G[i:i + 400000]) for i in range(0, len(G), 400000)]).reshape(n)
    s = V < 0
    c = np.zeros(n - 1, int); acc = np.zeros(tuple(n - 1) + (3,)); cnt = np.zeros(n - 1)
    cor = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    sl = lambda o, m: tuple(slice(o[i], m[i] - 1 + o[i]) for i in range(3))
    for a in cor:
        c += s[sl(a, n)]
    for a in cor:
        for d in range(3):
            if a[d]:
                continue
            b = list(a); b[d] = 1
            va, vb = V[sl(a, n)], V[sl(b, n)]
            x = (va < 0) != (vb < 0)
            t = np.where(x, va / np.where(x, va - vb, 1), 0)
            p = np.array(a, float) + np.zeros(tuple(n - 1) + (3,)); p[..., d] += t
            acc += np.where(x[..., None], p, 0); cnt += x
    act = (c > 0) & (c < 8)
    idx = -np.ones(n - 1, int); idx[act] = np.arange(act.sum())
    I = np.argwhere(act)
    P = lo + cell * (I + acc[act] / cnt[act][:, None])
    quads = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3
        m = n.copy(); m[d] -= 1
        o0 = [slice(None)] * 3; o1 = [slice(None)] * 3
        o0[d] = slice(0, n[d] - 1); o1[d] = slice(1, n[d])
        sa, sb = s[tuple(o0)], s[tuple(o1)]
        E = np.argwhere(sa != sb)
        E = E[(E[:, u] > 0) & (E[:, v] > 0) & (E[:, u] < n[u] - 1) & (E[:, v] < n[v] - 1)]
        def at(du, dv):
            q = E.copy(); q[:, u] -= du; q[:, v] -= dv
            return idx[q[:, 0], q[:, 1], q[:, 2]]
        q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
        inside = sa[tuple(E.T)]
        q[~inside] = q[~inside][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    P = project(F, P)
    d02 = np.linalg.norm(P[Q[:, 0]] - P[Q[:, 2]], axis=1); d13 = np.linalg.norm(P[Q[:, 1]] - P[Q[:, 3]], axis=1)
    k = d02 <= d13
    T = np.concatenate([Q[k][:, [0, 1, 2]], Q[k][:, [0, 2, 3]], Q[~k][:, [0, 1, 3]], Q[~k][:, [1, 2, 3]]])
    m = Mesh(P, T)
    if half:                                    # trim at the middle and put the edge exactly on it
        cut(m, lambda p: -p[:, 1], F)
        m = m.pick(m.P[m.T].mean(1)[:, 1] > 0)
        m.P[np.abs(m.P[:, 1]) < 1e-5, 1] = 0
    return m


def _edges(T):
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    U, inv = np.unique(E, axis=0, return_inverse=True)
    return U, inv.reshape(3, -1).T              # the three edge numbers of each triangle


def split(m, mark, U, te, newP):
    """Split the marked edges at newP, each triangle by its own pattern (no cracks)."""
    nid = -np.ones(len(U), int); nid[mark] = len(m.P) + np.arange(mark.sum())
    P = np.concatenate([m.P, newP]); T, tag = m.T, m.tag
    k = nid[te]; c = (k >= 0).sum(1); out, og = [T[c == 0]], [tag[c == 0]]
    for r in range(3):                          # one edge
        q = (c == 1) & (k[:, r] >= 0)
        a, b, d, x = T[q, r], T[q, (r + 1) % 3], T[q, (r + 2) % 3], k[q, r]
        out += [np.stack([a, x, d], 1), np.stack([x, b, d], 1)]; og += [tag[q]] * 2
        q = (c == 2) & (k[:, r] < 0)            # two edges: r is the whole one
        a, b, d = T[q, r], T[q, (r + 1) % 3], T[q, (r + 2) % 3]; x, y = k[q, (r + 1) % 3], k[q, (r + 2) % 3]
        out.append(np.stack([x, d, y], 1)); og.append(tag[q])
        s = np.linalg.norm(P[a] - P[x], axis=1) <= np.linalg.norm(P[b] - P[y], axis=1)
        out += [np.where(s[:, None], np.stack([a, b, x], 1), np.stack([a, b, y], 1)), np.where(s[:, None], np.stack([a, x, y], 1), np.stack([b, x, y], 1))]; og += [tag[q]] * 2
    q = c == 3
    a, b, d = T[q].T; x, y, z = k[q].T
    out += [np.stack([a, x, z], 1), np.stack([x, b, y], 1), np.stack([y, d, z], 1), np.stack([x, y, z], 1)]; og += [tag[q]] * 4
    m.P, m.T, m.tag, m.N = P, np.concatenate(out), np.concatenate(og), None
    m.fix = np.concatenate([m.fix, np.zeros(len(newP), bool)])
    return nid


def refine(m, F, deg=9, tiny=0.004, rounds=3, where=None):
    """Split edges whose ends face more than `deg` degrees apart, down to `tiny` metres."""
    for _ in range(rounds):
        N = normals(F, m.P); U, te = _edges(m.T)
        L = np.linalg.norm(m.P[U[:, 0]] - m.P[U[:, 1]], axis=1)
        mark = ((N[U[:, 0]] * N[U[:, 1]]).sum(1) < np.cos(np.radians(deg))) & (L > tiny * 2)
        mid = (m.P[U[:, 0]] + m.P[U[:, 1]]) / 2
        if where is not None:
            mark &= where(mid)
        # a triangle with one split edge splits its longest edge too, so slivers do not build up
        Lt = L[te]; lon = te[np.arange(len(te)), Lt.argmax(1)]
        for _ in range(3):
            hit = mark[te].any(1); mark[lon[hit]] = True
        mark &= L > tiny
        if not mark.any():
            break
        Q = mid[mark]; on = np.abs(Q[:, 1]) < 1e-6
        Q = project(F, Q, 3); Q[on, 1] = 0
        split(m, mark, U, te, Q)
    return m


def cut(m, C, F=None, level=0.0, snap=0.18, where=None):
    """Split triangles along C = level. A corner very near the line is moved onto it (no slivers)."""
    f = C(m.P) - level
    U, te = _edges(m.T); a, b = U.T
    L = np.linalg.norm(m.P[a] - m.P[b], axis=1)
    x = (f[a] < 0) != (f[b] < 0)
    if where is not None:
        x &= where((m.P[a] + m.P[b]) / 2)
    if x.any():
        t = f[a] / np.where(f[a] == f[b], 1, f[a] - f[b])
        near = np.full(len(m.P), np.inf); to = np.zeros((len(m.P), 3))
        X = _cross(m, C, F, level, a[x], b[x])
        for e, w in ((a[x], np.linalg.norm(X - m.P[a[x]], axis=1) / L[x]), (b[x], np.linalg.norm(X - m.P[b[x]], axis=1) / L[x])):
            o = np.argsort(-w); better = w[o] < near[e[o]]
            near[e[o][better]] = w[o][better]; to[e[o][better]] = X[o][better]
        mv = (near < snap) & ~m.fix
        e = np.unique(border(m)); mv[e[np.abs(m.P[e, 1]) > 1e-9]] = False           # an open edge stays where it is
        mv &= ~((np.abs(m.P[:, 1]) < 1e-9) & (np.abs(to[:, 1]) > 1e-6))      # the middle line stays on the middle
        m.P[mv] = to[mv]; f[mv] = 0; m.fix[mv] = True
    f[np.abs(f) < 2e-6] = 0
    x = ((f[a] < 0) & (f[b] > 0)) | ((f[a] > 0) & (f[b] < 0))
    if where is not None:
        x &= where((m.P[a] + m.P[b]) / 2)
    if x.any():
        n0 = len(m.P); split(m, x, U, te, _cross(m, C, F, level, a[x], b[x])); m.fix[n0:] = True
    m.N = None
    return m


def _cross(m, C, F, level, a, b):
    A, B = m.P[a], m.P[b]; lo, hi = np.zeros(len(a)), np.ones(len(a)); sa = C(A) - level < 0
    for _ in range(18):
        t = (lo + hi) / 2; q = (C(A + (B - A) * t[:, None]) - level < 0) == sa
        lo, hi = np.where(q, t, lo), np.where(q, hi, t)
    X = A + (B - A) * ((lo + hi) / 2)[:, None]
    if F is not None:
        y = X[:, 1].copy(); X = project(F, X, 2, 0.004); on = np.abs(y) < 1e-6; X[on, 1] = 0
    return X


def tag_inside(m, C, tag, among=None, level=0.0):
    c = C(m.P[m.T].mean(1)) < level
    if among is not None:
        c &= np.isin(m.tag, among)
    m.tag[c] = tag
    return c.sum()


def border(m):
    """The open edges of a piece, as directed pairs (the piece on their left)."""
    E = np.concatenate([m.T[:, [0, 1]], m.T[:, [1, 2]], m.T[:, [2, 0]]])
    key = np.sort(E, 1); U, inv, c = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    return E[c[inv.ravel()] == 1]


def weld(m, tol=1e-5):
    q = np.round(m.P / tol).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    T = inv.ravel()[m.T]; ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])
    return Mesh(m.P[first], T[ok], m.tag[ok], None if m.N is None else m.N[first])


def hem(m, steps, keep=None):
    """A sheet-metal edge: the piece's open border rolled inward. steps: (out along the edge, in along the normal,
    how far the normal has turned 0..1). Its first ring shares the piece's own normals, so the roll catches light."""
    E = border(m)
    if keep is not None:
        E = E[keep(m.P[E].mean(1))]
    if not len(E):
        return Mesh(np.zeros((0, 3)), np.zeros((0, 3), int), N=np.zeros((0, 3)))
    ids, inv = np.unique(E, return_inverse=True); E = inv.reshape(-1, 2)
    P, N = m.P[ids], m.N[ids]
    d = P[E[:, 1]] - P[E[:, 0]]; O = np.zeros_like(P)
    o = np.cross(d, N[E[:, 0]] + N[E[:, 1]]); o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)
    np.add.at(O, E[:, 0], o); np.add.at(O, E[:, 1], o)
    O -= (O * N).sum(1, keepdims=True) * N; O /= np.maximum(np.linalg.norm(O, axis=1, keepdims=True), 1e-9)
    rp, rn = [P], [N]
    for out, down, turn in steps:
        rp.append(P + O * out - N * down); q = N * np.cos(turn * np.pi / 2) + O * np.sin(turn * np.pi / 2); rn.append(q)
    k = len(P); T = []
    for r in range(len(steps)):
        a, b = E[:, 0] + r * k, E[:, 1] + r * k
        T += [np.stack([b, a, a + k], 1), np.stack([b, a + k, b + k], 1)]
    return Mesh(np.concatenate(rp), np.concatenate(T), N=np.concatenate(rn))


# ---- flat outlines, as distances (negative inside)

def poly(pts, r=0.0):
    """Distance to a closed outline [(u, v), ...], corners rounded by r. Returns f(u, v)."""
    A = np.array(pts, float); B = np.roll(A, -1, 0)
    def f(u, v):
        p = np.stack([u, v], -1); d = np.full(len(p), np.inf); s = np.zeros(len(p), bool)
        for a, b in zip(A, B):
            e = b - a; w = p - a; t = np.clip((w @ e) / (e @ e), 0, 1); q = w - t[:, None] * e
            d = np.minimum(d, (q * q).sum(1))
            c = ((a[1] > p[:, 1]) != (b[1] > p[:, 1]))
            c &= p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / np.where(b[1] == a[1], 1, b[1] - a[1]) + a[0]
            s ^= c
        return np.sqrt(d) * np.where(s, -1, 1)
    if r <= 0:
        return f
    C = _inset(A, r); g = poly(C)
    return lambda u, v: g(u, v) - r


def _inset(A, r):
    area = 0.5 * np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]); s = np.sign(area); n = len(A); out = []
    for i in range(n):
        a, b, c = A[i - 1], A[i], A[(i + 1) % n]; u, v = b - a, c - b; u, v = u / np.linalg.norm(u), v / np.linalg.norm(v)
        n1, n2 = s * np.array([-u[1], u[0]]), s * np.array([-v[1], v[0]]); k = 1 + n1 @ n2
        out.append(b + (n1 + n2) * r / max(k, 0.25))
    return np.array(out)


def line(pts):
    """A smooth line through points: returns f(t) (monotone cubic, no overshoot)."""
    from scipy.interpolate import PchipInterpolator
    a = np.array(sorted(pts), float); p = PchipInterpolator(a[:, 0], a[:, 1])
    return lambda t: p(np.clip(t, a[0, 0], a[-1, 0]))


def curve(pts):
    """The same with continuous curvature (for lines whose shine matters)."""
    from scipy.interpolate import Akima1DInterpolator
    a = np.array(sorted(pts), float); p = Akima1DInterpolator(a[:, 0], a[:, 1], method='makima')
    return lambda t: p(np.clip(t, a[0, 0], a[-1, 0]))


def rounded(pts, n=8):
    """A closed outline through the points, bent smoothly (centripetal Catmull-Rom). (u, v, 1) keeps a sharp corner."""
    A = np.array([p[:2] for p in pts], float); hard = [len(p) > 2 for p in pts]; k = len(A); out = []
    for i in range(k):
        p0, p1, p2, p3 = A[i - 1], A[i], A[(i + 1) % k], A[(i + 2) % k]
        if hard[i]: p0 = 2 * p1 - p2
        if hard[(i + 1) % k]: p3 = 2 * p2 - p1
        t = [0]
        for a, b in ((p0, p1), (p1, p2), (p2, p3)): t.append(t[-1] + max(np.linalg.norm(b - a), 1e-9) ** .5)
        for u in np.linspace(t[1], t[2], n, endpoint=False):
            L = lambda a, b, ta, tb: (a * (tb - u) + b * (u - ta)) / (tb - ta)
            a1, a2, a3 = L(p0, p1, t[0], t[1]), L(p1, p2, t[1], t[2]), L(p2, p3, t[2], t[3])
            out.append(L(L(a1, a2, t[0], t[2]), L(a2, a3, t[1], t[3]), t[1], t[2]))
    return [tuple(q) for q in out]


def shiny(m, F_ERR=.0003, bend=.010, deg=1.0, rounds=4):
    """thin() for paint: a panel can lie a hair off the true surface and still show folds in its shine. So what thin() leaves is held against the whole mesh, every point where
    the drawn normal is more than `deg` degrees off the true one stays where it was, with its neighbours, and it is thinned again."""
    import bpy; from mathutils.bvhtree import BVHTree
    E = np.concatenate([m.T[:, [0, 1]], m.T[:, [1, 2]], m.T[:, [2, 0]]]); lock = np.zeros(len(m.P), bool); used = np.unique(m.T); q = thin(m, F_ERR, bend)
    for _ in range(rounds):
        t = BVHTree.FromPolygons(q.P.tolist(), q.T.tolist()); near = [t.find_nearest(p) for p in m.P[used].tolist()]; at = np.array([n[0][:] for n in near]); T = q.T[[n[2] for n in near]]
        a, b, c = (q.P[T[:, i]] for i in range(3)); n = np.cross(b - a, c - a); w = np.stack([(np.cross(c - b, at - b) * n).sum(1), (np.cross(a - c, at - c) * n).sum(1), (np.cross(b - a, at - a) * n).sum(1)], 1) / np.maximum((n * n).sum(1), 1e-20)[:, None]
        N = (q.N[T] * np.clip(w, 0, 1)[..., None]).sum(1); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; off = (N * m.N[used]).sum(1) < np.cos(np.radians(deg)); far = np.linalg.norm(at - m.P[used], axis=1) > .004; bad = np.zeros(len(m.P), bool); bad[used[off & ~far]] = True
        if off.mean() < .002: break
        lock |= bad; q = thin(m, F_ERR, bend, lock)
    return q


def thin(m, err=.00025, bend=None, lock=None):
    """Fewer triangles, never more than about `err` metres off, and sparing where the surface bends (its shine is kept):
    `bend` is what a full turn of the normal counts for, in metres. Corners stay where they were, so their exact normals
    stay true. Needs the package `meshoptimizer` (while building only)."""
    import ctypes as C
    from meshoptimizer._loader import lib
    if len(m.T) < 8: return m
    if m.N is None: m.N = flat_normals(m)
    bend = err * 9 if bend is None else bend; out = []; p = lambda a, t: a.ctypes.data_as(C.POINTER(t)); L = C.c_size_t
    for g in np.unique(m.tag):
        T = m.T[m.tag == g]; u, inv = np.unique(T, return_inverse=True); I = np.ascontiguousarray(inv.ravel().astype(np.uint32)); d = np.zeros(I.size, np.uint32)
        P, N = np.ascontiguousarray(m.P[u].astype(np.float32)), np.ascontiguousarray(m.N[u].astype(np.float32)); w = np.full(3, bend / np.ptp(P, 0).max(), np.float32)
        k_ = np.ascontiguousarray(lock[u].astype(np.uint8)) if lock is not None else None
        lib.meshopt_simplifyWithAttributes.restype = C.c_size_t; lib.meshopt_simplifyWithAttributes.argtypes = None
        n = lib.meshopt_simplifyWithAttributes(p(d, C.c_uint), p(I, C.c_uint), L(I.size), p(P, C.c_float), L(len(P)), L(12), p(N, C.c_float), L(12), p(w, C.c_float), L(3), p(k_, C.c_ubyte) if lock is not None else None, L(0), C.c_float(err), C.c_uint(4), None)
        out.append((u[d[:n]].reshape(-1, 3), np.full(n // 3, g)))
    q = Mesh(m.P, np.concatenate([a for a, _ in out]), np.concatenate([b for _, b in out]), m.N); return q.pick(np.ones(len(q.T), bool))
