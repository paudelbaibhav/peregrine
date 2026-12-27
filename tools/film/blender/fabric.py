"""Cloth for the films: points held together by threads (position based), lying on a body, on itself and on the ground. Quick enough to dress a person in a minute."""
import numpy as np, numba as nb; from scipy.spatial import cKDTree
J = dict(cache=True, fastmath=True)
@nb.njit(**J)
def threads(P, w, A, B, L, K, S):
    for c in range(len(A)):
        a, b = A[c], B[c]; wa, wb = w[a], w[b]; W = wa + wb
        if W == 0: continue
        x, y, z = P[b, 0] - P[a, 0], P[b, 1] - P[a, 1], P[b, 2] - P[a, 2]; d = (x * x + y * y + z * z) ** .5 + 1e-9; k = K[c] if d > L[c] else S[c]; f = (d - L[c]) / d * k / W; P[a, 0] += x * f * wa; P[a, 1] += y * f * wa; P[a, 2] += z * f * wa; P[b, 0] -= x * f * wb; P[b, 1] -= y * f * wb; P[b, 2] -= z * f * wb
@nb.njit(**J)
def onto(P, O, w, I, Q, N, S, gap, rub):      # out of the body: the nearest points' surface
    for a in range(len(P)):
        if w[a] == 0: continue
        px = py = pz = nx = ny = nz = s = ux = uy = uz = 0.
        for k in range(I.shape[1]):
            i = I[a, k]; dx, dy, dz = P[a, 0] - Q[i, 0], P[a, 1] - Q[i, 1], P[a, 2] - Q[i, 2]; q = 1 / (dx * dx + dy * dy + dz * dz + 1e-6); s += q; px += Q[i, 0] * q; py += Q[i, 1] * q; pz += Q[i, 2] * q; nx += N[i, 0] * q; ny += N[i, 1] * q; nz += N[i, 2] * q; ux += S[i, 0] * q; uy += S[i, 1] * q; uz += S[i, 2] * q
        l = (nx * nx + ny * ny + nz * nz) ** .5 + 1e-9; nx /= l; ny /= l; nz /= l; h = (P[a, 0] - px / s) * nx + (P[a, 1] - py / s) * ny + (P[a, 2] - pz / s) * nz
        if h < gap[a] and h > -.06: u = gap[a] - h; P[a, 0] += nx * u; P[a, 1] += ny * u; P[a, 2] += nz * u; m = min(1., rub * (1 + u * 200)); vx, vy, vz = P[a, 0] - O[a, 0] - ux / s, P[a, 1] - O[a, 1] - uy / s, P[a, 2] - O[a, 2] - uz / s; t = vx * nx + vy * ny + vz * nz; P[a, 0] -= (vx - t * nx) * m; P[a, 1] -= (vy - t * ny) * m; P[a, 2] -= (vz - t * nz) * m
@nb.njit(**J)
def pairs(P, O, w, A, B, thick):
    for c in range(len(A)):
        a, b = A[c], B[c]; W = w[a] + w[b]
        if W == 0: continue
        x, y, z = P[b, 0] - P[a, 0], P[b, 1] - P[a, 1], P[b, 2] - P[a, 2]; d = (x * x + y * y + z * z) ** .5 + 1e-9
        if d < thick: f = (d - thick) / d / W * .6; P[a, 0] += x * f * w[a]; P[a, 1] += y * f * w[a]; P[a, 2] += z * f * w[a]; P[b, 0] -= x * f * w[b]; P[b, 1] -= y * f * w[b]; P[b, 2] -= z * f * w[b]
def normals(V, F):
    T = np.vstack([F[:, :3], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F; n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V); [np.add.at(N, T[:, k], n) for k in range(3)]; return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
class Cloth:
    def __init__(s, V, F, rest=None, loose=1., bend=.12, soft=.35, press=.5, w=None, thick=.004, stiff=None):
        """rest: the shape its threads are cut to; loose: their length against that; press: how much a thread resists being pushed together (little: fine folds)"""
        s.P = np.array(V, float); s.O = s.P.copy(); s.F = np.asarray(F); R = s.P if rest is None else np.asarray(rest, float); n = len(R); s.w = np.ones(n) if w is None else np.asarray(w, float); s.thick = thick; E = set(); X = set(); E2 = {}
        for f in s.F.tolist():
            k = len(f)
            for i in range(k): a, b = f[i], f[(i + 1) % k]; e = (min(a, b), max(a, b)); E.add(e); E2.setdefault(a, set()).add(b); E2.setdefault(b, set()).add(a)
            if k == 4: X.add((f[0], f[2])); X.add((f[1], f[3]))
        E = np.array(sorted(E)); X = np.array(sorted(X)) if X else np.zeros((0, 2), int); B = set()      # bending: a point to the one straight on behind its neighbour
        for a, nb_ in E2.items():
            for b in nb_:
                d = R[b] - R[a]; best, q = None, .5
                for c in E2[b]:
                    if c == a or c in nb_: continue
                    g = R[c] - R[b]; m = d @ g / (np.linalg.norm(d) * np.linalg.norm(g) + 1e-12)
                    if m > q: q, best = m, c
                if best is not None: B.add((min(a, best), max(a, best)))
        B = np.array(sorted(B)) if B else np.zeros((0, 2), int); A = np.vstack([E, X, B]); s.A, s.B = A[:, 0].astype(np.int64), A[:, 1].astype(np.int64); l = np.asarray(loose, float); L = np.linalg.norm(R[s.A] - R[s.B], axis=1); s.L = L * (l if l.ndim == 0 else (l[s.A] + l[s.B]) / 2); s.K = np.r_[np.full(len(E), 1.), np.full(len(X), soft), np.full(len(B), bend)]; s.S = np.r_[np.full(len(E), press), np.full(len(X), soft * press), np.full(len(B), bend)]
        if stiff is not None: g = np.minimum(stiff[s.A], stiff[s.B]); b0 = len(E) + len(X); s.K[b0:] += (.95 - s.K[b0:]) * g[b0:]; s.S[b0:] = s.K[b0:]; s.S[:b0] += (.95 - s.S[:b0]) * g[:b0]
        rng = np.random.default_rng(1); q = rng.permutation(len(A)); s.A, s.B, s.L, s.K, s.S = s.A[q], s.B[q], s.L[q], s.K[q], s.S[q]; s.near = [set(E2.get(a, ())) for a in range(n)]
    def step(s, dt, body=None, gap=.003, rub=.3, pull=9.8, keep=.985, its=12, every=4, self_=True, floor=None, pins=None, n=0):
        P, O = s.P, s.O; v = (P - O) * keep; m = np.linalg.norm(v, axis=1, keepdims=True); v *= np.minimum(1, .02 / (m + 1e-9)); O[:] = P; P += v * (s.w[:, None] > 0); P[:, 2] -= pull * dt * dt * (s.w > 0)
        if pins is not None: i, q = pins; P[i] = q
        S = None if body is None else body[2] if len(body) > 2 else np.zeros_like(body[0])      # (how far the body itself moved in this step: it carries the cloth along)
        g = np.broadcast_to(np.asarray(gap, float), (len(P),)).copy()
        if body is not None and (n % every == 0 or not hasattr(s, 'I')): Q = body[0]; s.I = cKDTree(Q).query(P, k=4, workers=-1)[1]
        if self_ and n % every == 0:
            q = cKDTree(P).query_pairs(s.thick * 1.6, output_type='ndarray'); r = getattr(s, 'R0', None)
            if r is None: r = s.R0 = s.L.min()
            if len(q): d = np.fromiter((b not in s.near[a] and not (s.near[a] & s.near[b]) for a, b in q.tolist()), bool, len(q)); q = q[d]
            s.q = q.astype(np.int64).reshape(-1, 2)
        for k in range(its):
            threads(P, s.w, s.A, s.B, s.L, s.K, s.S)
            if k % 3 == 2 or k == its - 1:
                if self_: pairs(P, O, s.w, s.q[:, 0], s.q[:, 1], s.thick)
                if body is not None: onto(P, O, s.w, s.I, body[0], body[1], S, g, rub)
                if floor is not None: l = P[:, 2] < floor; P[l, 2] = floor
