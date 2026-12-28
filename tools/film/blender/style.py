"""Hair that has been to a barber or in front of a mirror: whole locks that lie one beside the other, each strand with its lock, nothing flying. No Blender here.
Every style gives: strands (n x k x 3), how thick, which lock each belongs to."""
import numpy as np; from scipy.spatial import cKDTree; from gnm import sm, unit
def roots(p, grows, n, rng):
    f, L = p.f, p.L; V, N = f.V, L.N; Q = f.F[L.H]; T = np.vstack([Q[:, :3], Q[:, [0, 2, 3]]]); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * np.clip(grows((a + b + c) / 3), 0, 1); m = int(n * 1.0); t = rng.choice(len(T), m, p=ar / ar.sum()); u, v = rng.random((2, m)); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; w = np.stack([1 - u - v, u, v], 1)[..., None]; S = (V[T[t]] * w).sum(1); M = unit((N[T[t]] * w).sum(1)); g = rng.random(m) < np.clip(grows(S) * 1.4, 0, 1); return S[g], M[g]
def even(S, k, rng, times=4):      # k places spread evenly over the roots
    C = S[rng.choice(len(S), k, replace=False)]
    for _ in range(times): j = cKDTree(C).query(S)[1]; c = np.bincount(j, minlength=k); C = np.where(c[:, None] > 0, np.stack([np.bincount(j, S[:, i], k) for i in range(3)], 1) / np.maximum(c, 1)[:, None], C)
    j = cKDTree(S).query(C)[1]; return j
def locks(p, grows, field, length, height, n=62000, tufts=900, k=18, close=.75, blend=0., seed=5, thick=.0022, fine=.0005, vary=.08, sharp=1.2, wave=None, stop=None, body=False, hold=(.9, .35), first=.35, part=None, flat=.9, taper=.10):
    """field(where it is now, how far along 0..1, where it is rooted, which lock) the way it goes; height(root, along, now) how far it stands off the head; close: how much a lock comes together at its end; blend: 1 a smooth sheet, 0 separate locks; first: how much it rises at the root"""
    rng = np.random.default_rng(seed); f, L = p.f, p.L; S, M = roots(p, grows, n, rng); n = len(S); g = even(S, tufts, rng); G, GM = S[g], M[g]; use = (f.skin & (f.V[:, 2] > 1.05)) if body else L.skin; Vs, Ns = f.V[use], L.N[use]; tree = cKDTree(Vs); le = length(G) * rng.uniform(1 - vary, 1 + vary, tufts); st = (le / (k - 1))[:, None]; P = np.zeros((tufts, k, 3)); P[:, 0] = G - GM * .0015; d0 = unit(field(G, 0., G, np.arange(tufts)) * (1 - first) + GM * first); q = P[:, 0]; done = np.zeros(tufts, bool); D = d0
    for i in range(1, k):
        u = i / (k - 1); D = unit(D * .45 + unit(field(q, u, G, np.arange(tufts))) * .55) if i > 1 else d0; nn = Ns[tree.query(q)[1]]; D = unit(D - nn * (D * nn).sum(1, keepdims=True) * flat * min(1, (i - 1) / 2)) if flat else D; q = q + D * st; j = tree.query(q)[1]; h = ((q - Vs[j]) * Ns[j]).sum(1); t = height(G, u, q); e = t - h; q = q + Ns[j] * np.clip(np.where(e > 0, e * hold[0], e * hold[1]), -.02, .03)[:, None]
        if stop is not None: now = stop(q); done |= now; q[done] = P[done, i - 1] + (q[done] - P[done, i - 1]) * .02
        P[:, i] = q
    m = 4; d, j = cKDTree(G).query(S, k=m)
    if part is not None: zz = rng.normal(0, .0034, n)[:, None]; d = d + 9 * ((G[j][..., 1] > part) != (S[:, None, 1] + zz > part))      # (hair on one side of the parting goes with that side)
    j0 = np.take_along_axis(j, d.argmin(1)[:, None], 1)[:, 0]; w = 1 / (d + .0015) ** 2; w /= w.sum(1, keepdims=True); sheet = np.einsum('nm,nmkc->nkc', w, P[j]); off = S - np.einsum('nm,nmc->nc', w, G[j]); X = P[j0] * (1 - blend) + sheet * blend; o = (S - G[j0]) * (1 - blend) + off * blend; s = np.linspace(0, 1, k)[None, :, None]; c = close * np.clip((s - .10) * sharp * 1.1, 0, 1) ** .8; X = X + o[:, None] * (1 - c); lay = (rng.random(n) ** .7)[:, None, None] * thick * np.clip(s * 4, 0, 1) * (1 - .75 * close * s ** 1.5); J = tree.query(X[:, k // 2])[1]; X = X + Ns[J][:, None] * lay + rng.normal(0, 1, (n, 1, 3)) * fine * s
    if wave is not None: X = X + wave(X, s, G[j0], j0)
    cut = 1 - rng.random((n, 1)) ** 1.6 * taper; q = np.linspace(0, 1, k)[None] * cut * (k - 1); i0 = np.clip(q.astype(int), 0, k - 2); fr = (q - i0)[..., None]; r = np.arange(n)[:, None]; X = X[r, i0] * (1 - fr) + X[r, i0 + 1] * fr; return X, rng.uniform(.000040, .000056, n), j0
def place(p, up=0., deep=0.):
    """what the styles need to know of a head"""
    L = p.L; top = p.f.V[L.skin][:, 2].max(); return L.ez, L.ex, L.earx, L.earz, top, (lambda q: p.line_(q, up, deep))
def short(p, top=.040, side=.010, way=(.5, .3, 0), lift=.010, tufts=620, up=0., deep=0., fade=.05, spike=0., close=.85, wave=0., crown=True, part=None, n=60000, fringe=0., seed=5):
    """cut short at the sides, longer on top. way: how the top is combed (x to the front); spike: how much the locks stand up; part: where the parting is (metres from the middle, + the person's left); fringe: longer over the forehead"""
    ez, ex, ax, az, tp, line = place(p, up, deep); rng = np.random.default_rng(seed); W = np.array(way, float); cr = np.array([ax - .060, .012, tp]); tilt = rng.normal(0, 1, (tufts, 3)); T = lambda q: sm(q[:, 2], ez + .040, ez + .078)
    def grows(q): burn = (q[:, 0] > ax + .008) & (q[:, 0] < ax + .026) & (q[:, 2] > az - .012) & (np.abs(q[:, 1]) > .05); return np.maximum(line(q), burn * .8)
    def field(q, u, G, i):
        t = T(G)[:, None]; r = q - cr; r = unit(r * [1, 1, .3]); w = np.tile(W, (len(q), 1)); 
        if part is not None: s = np.where(G[:, 1] > part, 1., -1.); w[:, 1] = np.where(np.sign(W[1]) == s, W[1], s * .75)
        o = (w + (.30 * r if crown else 0)) * t + (np.array([-.42, 0, -.9])) * (1 - t); o = o + spike * t * (np.array([0, 0, 1.]) + .55 * tilt[i] * [1, 1, .2]) + .05 * tilt[i]; return o
    def length(G): t = T(G); return side * (1 - fade * 6 * sm(G[:, 2], az + .01, az - .04)) * (1 - t) + top * t + fringe * t * sm(G[:, 0], .05, .10)
    def height(G, u, q): t = T(G); return .0015 + .0010 * u + t * lift * (np.sin(np.clip(u * 1.25, 0, 1) * np.pi / 2) if not spike else u * 1.5 + .3)
    wv = (lambda X, s, G, j: wave * np.clip(s * 1.6 - .2, 0, 1) * T(G)[:, None, None] * np.stack([np.sin(s[..., 0] * 7 + (G[:, 1] * 90)[:, None]), np.cos(s[..., 0] * 7 + (G[:, 0] * 80)[:, None]), .5 * np.sin(s[..., 0] * 9 + (G[:, 1] * 60)[:, None])], -1)) if wave else None
    return locks(p, grows, field, length, height, n=n, tufts=tufts, k=14, close=close, blend=.15, seed=seed, thick=.0024, fine=.0004, vary=.10, wave=wv, first=.12 + .30 * bool(spike), hold=(.9, .1 if spike else .4), part=part, flat=0. if spike else .8, taper=.42)
def swept(p, long=.10, side=.052, part=None, over=.35, lift=.017, up=.004, deep=0., tufts=420, wave=.0035, n=66000, seed=5):
    """combed back from the forehead, full in front, over the tops of the ears at the sides; part: a side parting, over: how much the top goes across"""
    ez, ex, ax, az, tp, line = place(p, up, deep); T = lambda q: sm(q[:, 2], ez + .038, ez + .075)
    def field(q, u, G, i):
        t = T(G)[:, None]; fr = sm(q[:, 0], .02, .10)[:, None]; dn = sm(q[:, 0], .0, -.045)[:, None]; g = np.sign(G[:, 1] - (part or 0))[:, None]; o = np.array([-1., 0, 0]) + fr * [0, 0, .75] - dn * [0, 0, 1.2] + (over * np.array([0, -1., 0]) * np.where(g > 0, -.6, 1) if part is not None else g * [0, .18, 0]) * (1 - dn * .6); sd = np.array([-.92, 0, -.42]) - dn * [0, 0, .9]; return o * t + sd * (1 - t)
    def height(G, u, q): t = T(G); fr = sm(G[:, 0], .03, .10); return .003 + .004 * np.sin(u * np.pi) + t * (.35 + .65 * fr) * lift * np.sin(np.clip(.18 + u * 1.1, 0, 1) * np.pi) ** .7
    wv = lambda X, s, G, j: wave * np.clip(s * 1.5 - .2, 0, 1) * np.stack([0 * s[..., 0] + 0 * G[:, :1], np.sin(s[..., 0] * 9 + (G[:, 1] * 70 + G[:, 2] * 40)[:, None]), .8 * np.cos(s[..., 0] * 9 + (G[:, 1] * 70 + G[:, 2] * 40)[:, None])], -1)
    return locks(p, line, field, lambda G: side + (long - side) * T(G) - .03 * sm(G[:, 2], az + .0, az - .05), height, n=n, tufts=tufts, k=20, close=.62, blend=.35, seed=seed, thick=.003, vary=.07, wave=wv, first=.40, part=part)
def waves(p, long=.268, part=.016, wave=.0100, seed=5, n=130000, tufts=560, full=1., turn=.135, up=-.004, crown=.0085, thick=.0062, back=1., layer=.24, scale=1., ends=.200):
    """loose and layered, in soft separate waves: up from a side parting, back over the ears, full beside the jaw, the ends curling"""
    ez, ex, ax, az, tp, line = place(p, up); rng = np.random.default_rng(seed); ph = rng.normal(0, .55, tufts); ly = rng.uniform(0, 1, tufts); am = rng.uniform(.75, 1.3, tufts); k_ = scale; sm_ = lambda z, a, b: sm(z, ez + a * k_, ez + b * k_)
    def field(q, u, G, i):
        g = np.where(G[:, 1] > part, 1., -1.)[:, None]; top = sm_(q[:, 2], .045, .095)[:, None]; low = 1 - sm_(q[:, 2], -.035, .040)[:, None]; fr = sm(q[:, 0], ax - .004 * k_, ax + .060 * k_)[:, None] * (1 - low)
        o = g * [0, 1., 0] * (.25 + .85 * top) + np.array([-1., 0, 0]) * (.22 + 1.05 * fr * back * (1 - .35 * top)) + np.array([0, 0, -1.]) * (.12 + .55 * (1 - top)) + np.array([0, 0, .42]) * sm(q[:, 0], .070 * k_, .105 * k_)[:, None] * top; fall = np.array([.05, 0, -1.]) + g * [0, .16, 0] * (1 - sm(u, .50, .72)) - g * [0, .42, 0] * sm(u, .66, .90) + .13 * (rng_i[i] - .5) * [1., 1., 0]; return o * (1 - low) + fall * low
    rng_i = rng.uniform(0, 1, (tufts, 3))
    def height(G, u, q):
        top = (.0035 + crown * full * sm(np.abs(q[:, 1] - part), .002, .030 * k_)) * sm(u, 0, .10) + .0022; w = np.exp(-((q[:, 2] - (ez - .075 * k_)) / (.078 * k_)) ** 2); sd = sm(np.abs(q[:, 1]), .020, .060); L_ = ly[:len(u)] if hasattr(u, '__len__') else ly; return (top * (.55 + .75 * L_) + (.010 + .036 * full * sd) * w * (.45 + .75 * L_)) * k_
    def wv(X, s, G, j):
        a = np.arctan2(G[:, 1], G[:, 0] - ax); q = s[..., 0]; w = (a * 1.6 + ph[j])[:, None] + (q + .22 * q ** 2) * long / turn * 6.283; A = wave * am[j][:, None, None] * np.clip(s * 1.7 - .30, 0, 1.) * (1 - .35 * sm(s, .75, 1.)); r = np.stack([X[..., 0] - ax + .01, X[..., 1], 0 * X[..., 0]], -1); r = r / (np.linalg.norm(r, axis=-1, keepdims=True) + 1e-6); t_ = np.stack([-r[..., 1], r[..., 0], 0 * r[..., 0]], -1); return A * (r * .75 * np.cos(w)[..., None] + t_ * np.sin(w)[..., None] + np.array([0, 0, .30]) * np.sin(w)[..., None])
    P, R, T = locks(p, line, field, lambda G: long * (1 - layer * ly) * (.76 + .24 * sm_(G[:, 2], -.02, .08)), height, n=n, tufts=tufts, k=36, close=.74, blend=.22, seed=seed, thick=thick, fine=.0007, vary=.06, body=True, wave=wv, first=.42, hold=(.9, .60), sharp=1., part=part, flat=.45, taper=.22)
    for _ in range(2): P[:, 1:-1] = (P[:, :-2] + 2 * P[:, 1:-1] + P[:, 2:]) / 4
    d = P[:, 0, 1] - part; m = np.exp(-(np.abs(d) / .016) ** 2) * sm(P[:, 0, 2], ez + .040, ez + .055); P[..., 1] -= (np.sign(d) * np.minimum(np.abs(d) * .85, .0090) * m)[:, None] * (1 - np.linspace(0, 1, P.shape[1])[None]) ** 9
    f, L = p.f, p.L; ok = f.skin & (f.V[:, 2] > 1.05); Vs, Ns = f.V[ok], L.N[ok]; tr = cKDTree(Vs); lift = np.random.default_rng(8).uniform(.0008, .0040, len(P))
    for i in range(1, P.shape[1]): X = P[:, i]; j = tr.query(X)[1]; h = ((X - Vs[j]) * Ns[j]).sum(1); P[:, i] = X + Ns[j] * np.clip(lift - h, 0, .03)[:, None]
    n_, k = P.shape[:2]; zc = ez - k_ * (ends - .060 * sm(np.abs(P[..., 1]), .055 * k_, .105 * k_)) + rng.normal(0, .007, tufts)[T][:, None] + rng.normal(0, .004, (n_, 1)); low = P[..., 2] < zc; e = np.where(low.any(1), low.argmax(1), k - 1).clip(6); q = np.linspace(0, 1, k)[None] * e[:, None]; i0 = np.clip(q.astype(int), 0, k - 2); fr = (q - i0)[..., None]; r = np.arange(n_)[:, None]; P = P[r, i0] * (1 - fr) + P[r, i0 + 1] * fr      # cut in one line, a little higher outside
    return P, R, T
def tied(p, bun=(-.098, 0., .0), size=.034, part=None, lift=.008, front=(), seed=5, n=60000, side=.0, braid=0., puff=1.):
    """long hair drawn back smooth into a knot (or a plait); part: a parting; front: locks left out beside the face [(side, how long, how far out)]"""
    ez, ex, ax, az, tp, line = place(p, .003); rng = np.random.default_rng(seed); B = np.array([ax + bun[0], bun[1], ez + bun[2]])
    def field(q, u, G, i):
        to = unit(B - q); fr = (sm(q[:, 0], .0, .075) * sm(q[:, 2], ez + .035, ez + .07))[:, None]; g = np.sign(G[:, 1] - (part or 0))[:, None]; go = np.array([-1., 0, 0]) + [0, 0, .75] * sm(q[:, 0], .06, .115)[:, None]
        if part is not None: go = go * .55 + g * [0, .85, 0] - [0, 0, .10]
        return go * fr + to * (1 - fr)
    comb = lambda G: .0009 * np.sin((G[:, 1] * 520 + G[:, 2] * 260))
    def height(G, u, q): c = .62 + .38 * sm(np.abs(q[:, 1] - part), .002, .040) if part is not None else 1.; return (.0025 + comb(G) + puff * lift * np.sin(np.clip(u * 1.15 + .12, 0, 1) * np.pi) ** .8 * sm(np.maximum(G[:, 2], q[:, 2]), ez + .025, ez + .085)) * c
    P, R, T = locks(p, line, field, lambda G: np.linalg.norm(G - B, axis=1) * 1.35 + .02, height, n=n, tufts=700, k=26, close=.35, blend=.82, seed=seed, thick=.0028, fine=.0003, vary=0., first=.22, stop=lambda q: np.linalg.norm(q - B, axis=1) < size * .85, part=part); k = P.shape[1]
    if braid: Q, R2, T2 = plait(B + [0, 0, -size * .2], braid, rng, k, p)
    else: Q, R2, T2 = knot(B, size, rng, k)
    out, ro, to = [P, Q], [R, R2], [T, T2 + T.max() + 1]
    for g, le, wd in front:      # a lock left out in front of the ear, all of it together
        for w0, sw, ln in ((.0034, .0, 1.), (.0026, .35, .84), (.0014, .8, .95)):
            m = 170; r0 = np.array([ex - .050, g * .068, ez + .036]); vi = np.where(p.L.skin)[0]; j = vi[cKDTree(p.f.V[vi]).query(r0)[1]]; r0 = p.f.V[j]; s = np.linspace(0, 1, k)[None, :, None]; a = rng.uniform(0, 6.283, m); r0 = r0 - [.006 * sw, 0, .004 * sw]; rr = np.sqrt(rng.random(m)) * w0; w = np.stack([np.cos(a), np.sin(a) * .30, np.sin(a)], 1) * rr[:, None]; path = r0 + np.concatenate([.012 * np.sin(s * 2.6) - .006 * s, g * (.010 * np.sin(np.clip(s * 1.3, 0, 1) * 1.57) + wd * np.sin(s * (5.2 + sw)) * s + .010 * sw * s), -le * ln * s ** 1.05], -1); X = path + w[:, None] * (np.sin(np.clip(.25 + .75 * s, 0, 1) * np.pi) ** .6 + .10); cut = 1 - rng.random((m, 1, 1)) * .06; out.append(r0 + (X - r0) * cut); ro.append(rng.uniform(.00005, .00006, m)); to.append(np.full(m, to[-1].max() + 1))
    return np.concatenate(out), np.concatenate(ro), np.concatenate(to)
def knot(B, size, rng, k):
    """a bun: three thick ropes of hair wound round"""
    P, T = [], []; t = np.linspace(0, 1, k)[None]
    for r in range(4):
        m = 4200; a0 = r * 1.571; A = a0 + t * 4.6; rad = size * (.98 - .62 * t); dep = -size * .15 - size * .55 * t; c = np.stack([dep, rad * np.cos(A), rad * np.sin(A)], -1); al = np.stack([0 * A, -np.sin(A), np.cos(A)], -1); ou = np.stack([0 * A, np.cos(A), np.sin(A)], -1); ph = rng.uniform(0, 6.283, (m, 1)); w = size * .34 * np.sqrt(rng.random((m, 1)) * .5 + .5) * (1 - .25 * t); tw = ph + t * 3.5; P.append(B + c + ou * (w * np.cos(tw))[..., None] + np.array([-1., 0, 0]) * (w * np.sin(tw))[..., None]); T.append(r * 9 + (ph[:, 0] / 6.283 * 8.99).astype(int))
    P = np.concatenate(P); return P + rng.normal(0, .0002, (len(P), 1, 3)), rng.uniform(.00005, .000065, len(P)), np.concatenate(T)
def plait(B, long, rng, k, p, over=None):
    """three strands crossing, down the back"""
    P, T = [], []; kk = 90; t = np.linspace(0, 1, kk); V = p.f.V[p.f.skin]; tr = cKDTree(V); N = p.L.N[p.f.skin]; path = [B + [0, 0, 0]]; d = np.array([-.35, 0, -.9])
    for i in range(kk - 1): d = unit(d * .8 + np.array([0, 0, -1.]) * .2); q = path[-1] + d * long / (kk - 1); j = tr.query(q)[1]; h = (q - V[j]) @ N[j]; q = q + N[j] * max(0, .019 - h); path.append(q)
    path = np.array(path); from scipy.ndimage import gaussian_filter1d; path = gaussian_filter1d(path, 3, axis=0); tg = unit(np.gradient(path, axis=0)); sd = np.array([0, 1., 0]); ou = unit(np.cross(sd, tg)); w = .0135 * (1 - .45 * t ** 2) * np.where(t > .93, 1.1 - 8 * (t - .93), 1); turns = long / .062
    for r in range(3):
        a = t * turns * 6.283 + r * 2.094; c = path + np.outer(np.sin(a) * w * 1.05, sd) + ou * (np.sin(2 * a) * w * .55)[:, None]; tc = unit(np.gradient(c, axis=0)); u1 = unit(np.cross(tc, ou)); u2 = np.cross(tc, u1); m = 3600; ph = rng.uniform(0, 6.283, (m, 1)); rr = np.sqrt(rng.random((m, 1)) * .45 + .55); X = c + (u1 * w[:, None] * .72)[None] * (rr * np.cos(ph + t * 5))[..., None] + (u2 * w[:, None] * .60)[None] * (rr * np.sin(ph + t * 5))[..., None]
        for a_, b_ in ((0, 26), (22, 48), (44, 70), (64, 90)): i = np.linspace(a_, b_ - 1, k).astype(int); P.append(X[:, i]); T.append(np.full(m, r * 9) + (ph[:, 0] / 6.283 * 8.99).astype(int))
    P = np.concatenate(P); return P, rng.uniform(.00005, .00006, len(P)), np.concatenate(T)
def loose(p, long=.29, part=.018, wave=.010, seed=5, n=110000, tufts=900, out=.021, turn=.105, tuck=0., thick=.010):
    """long, open, parted at the side, in full soft waves to the shoulders"""
    ez, ex, ax, az, tp, line = place(p, .003); rng = np.random.default_rng(seed); ph = rng.normal(0, .35, tufts)
    def field(q, u, G, i): g = np.where(G[:, 1] > part, 1., -1.)[:, None]; t = sm(G[:, 2], ez + .03, ez + .09)[:, None]; hi = sm(q[:, 2], ez - .0, ez + .085)[:, None]; return (g * [0, 1., 0] * (.35 + .75 * t) + np.array([-.42, 0, .10])) * hi + np.array([-.06, 0, -1.]) * (1.02 - hi) + g * [0, .10, 0] * sm(u, .5, .9)
    def height(G, u, q): c = np.exp(-((q[:, 1] - part) / .006) ** 2) * sm(q[:, 2], ez + .07, ez + .09); return (.004 + out * np.sin(np.clip(u * 2.2, 0, 1) * 1.571) + .012 * sm(q[:, 2], az, az - .10)) * (.35 + .65 * np.maximum(sm(np.abs(q[:, 1] - part), .002, .055), 1 - sm(q[:, 2], ez + .03, ez + .07)))
    def wv(X, s, G, j):
        a = np.arctan2(G[:, 1], G[:, 0] - ax); w = (a * 2.2 + ph[j])[:, None] + s[..., 0] * long / turn * 6.283; A = wave * np.clip(s * 1.8 - .35, 0, 1); return A * np.stack([np.cos(w), .8 * np.sin(w), .25 * np.sin(w)], -1)
    P, R, T = locks(p, line, field, lambda G: long * (.62 + .38 * sm(G[:, 2], ez - .02, ez + .08)), height, n=n, tufts=tufts, k=30, close=.34, blend=.62, seed=seed, thick=thick, fine=.0006, vary=.05, body=True, wave=wv, first=.30, sharp=1., part=part, flat=.75)
    w = sm(P[..., 0], ex - .040, ex - .012) * (1 - sm(P[..., 2], ez + .014, ez + .052)); s = np.where(P[:, -1:, 1] > part, 1., -1.) * np.ones(P.shape[1]); y = np.abs(P[..., 1]) * np.where(np.sign(P[..., 1]) == s, 1, 0); need = .064 + .30 * np.maximum(0, y - .050); P[..., 1] = P[..., 1] * (1 - w) + s * np.maximum(y, need) * w
    for _ in range(3): P[:, 1:-1] = (P[:, :-2] + 2 * P[:, 1:-1] + P[:, 2:]) / 4
    d = P[:, 0, 1] - part; m = np.exp(-(np.abs(d) / .016) ** 2) * sm(P[:, 0, 2], ez + .040, ez + .055); P[..., 1] -= (np.sign(d) * np.minimum(np.abs(d) * .8, .0085) * m)[:, None] * (1 - np.linspace(0, 1, P.shape[1])[None]) ** 9      # a parting as thin as a comb draws it
    f, L = p.f, p.L; Vs, Ns = f.V[L.skin], L.N[L.skin]; near = np.where(np.abs(P[:, 0, 1] - part) < .030)[0]; tr = cKDTree(Vs); lift = np.random.default_rng(8).uniform(.0008, .0034, len(near))
    for i in range(1, 6): X = P[near, i]; j = tr.query(X)[1]; h = ((X - Vs[j]) * Ns[j]).sum(1); P[near, i] = X + Ns[j] * np.maximum(0, lift - h)[:, None]      # (none of it under the skin)
    return P, R, T
