"""Plain building blocks beside sdfkit: turned parts, tubes, bevelled boxes, plates, and normals for hard-edged parts."""
import numpy as np
from sdfkit import *


def shade(P, T, angle=40):
    """Normals for a hard-edged part: smooth across edges flatter than `angle`, split at sharper ones."""
    P, T = np.asarray(P, float), np.asarray(T, int)
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fn = np.cross(b - a, c - a); L = np.linalg.norm(fn, axis=1); ok = L > 1e-14; T, fn, L = T[ok], fn[ok], L[ok]
    un = fn / L[:, None]; co = np.cos(np.radians(angle))
    _, w = np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_inverse=True); w = w.ravel()
    corner = w[T].ravel(); face = np.repeat(np.arange(len(T)), 3); o = np.argsort(corner, kind='stable')
    st = np.flatnonzero(np.r_[True, np.diff(corner[o]) > 0]); en = np.r_[st[1:], len(o)]
    N = np.empty((len(corner), 3))
    # weight by the corner's angle, so long thin triangles do not pull the shine
    e = [P[T[:, (i + 1) % 3]] - P[T[:, i]] for i in range(3)]; e = [q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-12) for q in e]
    ang = np.stack([np.arccos(np.clip(-(e[i] * e[i - 1]).sum(1), -1, 1)) for i in range(3)], 1).ravel()
    for s, t in zip(st, en):
        q = o[s:t]; f = un[face[q]]; k = (f @ f.T) > co
        N[q] = k @ (f * ang[q][:, None])
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    key = np.c_[T.ravel(), np.round(N * 500).astype(int)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    m = Mesh(P[T.ravel()[first]], inv.reshape(-1, 3), N=N[first]); m.src = T.ravel()[first]
    return m


def frame(d):
    d = np.asarray(d, float); d = d / np.linalg.norm(d); h = np.array([0, 0, 1.0]) if abs(d[2]) < .9 else np.array([1.0, 0, 0])
    u = np.cross(h, d); u /= np.linalg.norm(u); return u, np.cross(d, u), d


def turn(profile, at=(0, 0, 0), axis=(0, 1, 0), seg=48, angle=40, arc=(0, 2 * np.pi), uv=False):
    """Spin [(radius, height along the axis)] round the axis."""
    pr = np.array(profile, float); u, v, d = frame(axis); full = abs(arc[1] - arc[0] - 2 * np.pi) < 1e-9
    n = len(pr); th = np.linspace(arc[0], arc[1], seg + 1); k = seg + 1
    P = (np.cos(th)[:, None, None] * u + np.sin(th)[:, None, None] * v) * pr[None, :, :1] + d * pr[None, :, 1:]
    P = P.reshape(-1, 3) + np.asarray(at, float)
    i, j = np.meshgrid(np.arange(seg), np.arange(n - 1), indexing='ij'); a = (i * n + j).ravel(); b = a + n
    T = np.concatenate([np.stack([a, b, b + 1], 1), np.stack([a, b + 1, a + 1], 1)])
    r, h = pr.T; area = (r * np.roll(h, -1) - np.roll(r, -1) * h).sum(); T = T if area > -1e-12 else T[:, ::-1]      # the outside is outside, whichever way the profile was written
    m = shade(P, T, angle)
    if uv:
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]; s = s / s[-1]
        q = np.stack([np.repeat(np.linspace(0, 1, k), n), np.tile(s, k)], 1); m.UV = q[m.src]
    return m


def tube(path, r, seg=10, closed=False, caps=True, up=None):
    """A round bar along a path; r may be a list (one a point)."""
    C = np.asarray(path, float); n = len(C); r = np.broadcast_to(np.asarray(r, float), (n,))
    t = np.roll(C, -1, 0) - np.roll(C, 1, 0) if closed else np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
    u = frame(t[0])[0]; U = []
    for k in range(n):
        u = u - (u @ t[k]) * t[k]; u /= np.linalg.norm(u); U.append(u)
    U = np.array(U); V = np.cross(t, U); th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    D = np.cos(th)[None, :, None] * U[:, None] + np.sin(th)[None, :, None] * V[:, None]
    P = (C[:, None] + D * r[:, None, None]).reshape(-1, 3); N = D.reshape(-1, 3); T = []
    for k in range(n if closed else n - 1):
        k2 = (k + 1) % n; a = k * seg + np.arange(seg); b = k * seg + (np.arange(seg) + 1) % seg; c = a - k * seg + k2 * seg; d = b - k * seg + k2 * seg
        T += [np.stack([a, b, d], 1), np.stack([a, d, c], 1)]
    m = Mesh(P, np.concatenate(T), N=N)
    if caps and not closed:
        for k, s in ((0, -1), (n - 1, 1)):
            q = np.r_[P[k * seg:(k + 1) * seg], C[k:k + 1]]; i = np.arange(seg); T2 = np.stack([i, (i + 1) % seg, np.full(seg, seg)], 1)
            m = join([m, Mesh(q, T2 if s > 0 else T2[:, ::-1], N=np.tile(t[k] * s, (seg + 1, 1)))])
    return m


def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def move(m, R=None, at=(0, 0, 0)):
    q = m.copy(); q.P = (m.P @ R.T if R is not None else m.P) + np.asarray(at, float)
    if m.N is not None and R is not None: q.N = m.N @ R.T
    if hasattr(m, 'UV'): q.UV = m.UV
    return q


def box(at, half, bevel=.002, R=None):
    h = np.asarray(half, float); b = min(bevel, h.min() * .95); P, idx = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for d in range(3):
                    s = np.array([sx, sy, sz]); q = s * (h - b); q[d] = s[d] * h[d]; idx[(sx, sy, sz, d)] = len(P); P.append(q)
    T = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3
        for s in (-1, 1):
            def g(a, c):
                k = [0, 0, 0]; k[d] = s; k[u] = a; k[v] = c; return idx[(*k, d)]
            q = [g(-1, -1), g(1, -1), g(1, 1), g(-1, 1)]; q = q if s > 0 else q[::-1]; T += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        for a in (-1, 1):
            for c in (-1, 1):
                def g(e, w):
                    k = [0, 0, 0]; k[d] = e; k[u] = a; k[v] = c; return idx[(*k, w)]
                q = [g(-1, u), g(1, u), g(1, v), g(-1, v)]; q = q if a * c < 0 else q[::-1]; T += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    for s in [(i, j, k) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]:
        q = [idx[(*s, d)] for d in range(3)]; T.append(q if s[0] * s[1] * s[2] > 0 else q[::-1])
    P = np.array(P); T = np.array(T); c = P[T].mean(1); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T[(f * c).sum(1) < 0] = T[(f * c).sum(1) < 0][:, ::-1]
    return move(shade(P, T, 50), R, at)


def ears(A):
    """Triangles of a flat outline (ear clipping)."""
    A = np.asarray(A, float); I = list(range(len(A)))
    if np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]) < 0: I = I[::-1]
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); T = []; guard = 0
    while len(I) > 3 and guard < 5000:
        guard += 1; done = False
        for k in range(len(I)):
            i, j, l = I[k - 1], I[k], I[(k + 1) % len(I)]
            if cr(A[i], A[j], A[l]) <= 1e-14: continue
            if any(cr(A[i], A[j], A[p]) >= 0 and cr(A[j], A[l], A[p]) >= 0 and cr(A[l], A[i], A[p]) >= 0 for p in I if p not in (i, j, l)): continue
            T.append((i, j, l)); I.pop(k); done = True; break
        if not done: I.pop(0)
    T.append(tuple(I)); return np.array(T)


def plate(outline, thick, bevel=.001, O=(0, 0, 0), U=(0, 1, 0), V=(0, 0, 1), uv=False):
    """A flat piece with a bevelled front edge: outline in (u, v), front face `thick` ahead of O along U x V."""
    A = np.asarray(outline, float)
    if np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]) < 0: A = A[::-1]
    B = _inset(A, bevel) if bevel else A; n = len(A); U, V = np.asarray(U, float), np.asarray(V, float); W = np.cross(U, V)
    pt = lambda Q, h: np.asarray(O, float) + Q[:, :1] * U + Q[:, 1:] * V + h * W
    P = np.concatenate([pt(B, thick), pt(A, thick - bevel), pt(A, 0)]); i = np.arange(n); j = (i + 1) % n
    T = [ears(B)]
    for k in range(2):
        T += [np.stack([i + k * n, i + (k + 1) * n, j + (k + 1) * n], 1), np.stack([i + k * n, j + (k + 1) * n, j + k * n], 1)]
    m = shade(P, np.concatenate(T), 30)
    if uv:
        lo, hi = A.min(0), A.max(0); q = np.concatenate([B, A, A]); m.UV = ((q - lo) / (hi - lo))[m.src]
    return m


from sdfkit import _inset  # noqa: E402


def solid(F, lo, hi, cell, deg=10, tiny=.0015, rounds=2, half=False):
    m = nets(F, lo, hi, cell, half); refine(m, F, deg=deg, tiny=tiny, rounds=rounds); m.N = normals(F, m.P, min(EPS, cell / 20)); return thin(m, cell * .035)


# distances of simple solids, for `solid`
def rbox(P, c, h, r):
    q = np.abs(P - np.asarray(c)) - (np.asarray(h) - r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def capsule(P, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((P - a) @ d / (d @ d), 0, 1); return np.linalg.norm(P - a - t[:, None] * d, axis=1) - r
def cyl(P, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; h = (P - a) @ d; q = np.linalg.norm(P - a - h[:, None] * d, axis=1) - r
    return np.maximum(q, np.maximum(-h, h - L))
