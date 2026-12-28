"""Everybody's clothes: cut on the standing body (tailor.py), put on once in the pose of a shot (dress.run) and kept in a file; after that they go with the body point by point.
A piece: (kind, how it is cut, what it is made of). Kinds: top, trousers, skirt, band."""
import os, sys, json, hashlib, numpy as np; from tailor import *; import dress; from scipy.sparse import csr_matrix; from dress import plane, yoke, sm; from gnm import about, quat, unit; from scipy.spatial import cKDTree
SH, WR = np.array([.0, .176, 1.371]), np.array([.03, .532, 1.017])
class Wearer:      # what dress.run wants of a body
    def __init__(s, p, t):
        s.p = p; f = p.f; inner = (f.group['eyes'] > .5) | p.mouth; F = f.F[~inner[f.F].any(1)]; s.k = np.unique(F); m = np.full(len(f.V), -1); m[s.k] = np.arange(len(s.k)); s.F = m[F]; s.wrist, s.wz = WR[1], WR[2]; p.pose(t); s.G = dict(p.G); s.root = f.root.copy(); s.V = p.own_V.copy(); s.M = f.M.copy(); s.L = {n: (s.G[f.names[f.par[f.id[n]]]].T if f.par[f.id[n]] >= 0 and f.names[f.par[f.id[n]]] in s.G else np.eye(3)) @ M for n, M in s.G.items()}
    def stand(s): return s.p.base[s.k]
    def at(s, i): return s.V[s.k]
    def way(s, u):
        f = s.p.f; H = {}
        for n in f.names:
            if n not in s.L: continue
            q = quat(s.L[n]); q = q if q[0] >= 0 else -q; a = 2 * np.degrees(np.arccos(np.clip(q[0], -1, 1))); R = about(q[1:], a * u) if a > 1e-3 else np.eye(3); p = f.par[f.id[n]]; H[n] = (H.get(f.names[p], np.eye(3)) if p >= 0 else np.eye(3)) @ R
        f.V = s.p.base; return f.pose(H, f.root * 0 + s.root * u)[s.k]
def top(B, ease=.011, hem=.82, neck=.080, vee=None, sleeve=1., slit=None, open_=0., vox=.0074, body=.012, arms=.010, blur=1.3, flare=0.):
    """vee: (how low, how wide at the top); slit: down to this height; open_: how wide the front stands open (all the way down); sleeve: share of the arm (0: none)"""
    V = B.stand(); ay = lambda c: np.abs(c[:, 1]); end = SH + (WR - SH) * sleeve if sleeve > 0 else np.array([0, .172, 1.40]); mx = end[1] + .05; keep = lambda P: (P[:, 2] > hem - .05) & (P[:, 2] < 1.495 - .5 * np.clip(P[:, 0], 0, .2)) & (ay(P) < mx) & ~((ay(P) < .27) & (P[:, 2] < hem - .02)) & ~((ay(P) > .30) & (P[:, 2] < .99)); lo, G, D = field(V, B.F, keep, vox, blur); g = G.reshape(-1, 3); y = np.abs(g[:, 1])
    e = ease + body * sm(g[:, 2], 1.28, 1.02) * (y < .24) + arms * sm(y, .18, .30) * (1 - .6 * sm(y, .42, .50)) + flare * sm(g[:, 2], .98, hem) * (y < .3); P, F = nets(lo, D - e.reshape(D.shape), vox); dn = unit([0, WR[1] - SH[1], WR[2] - SH[2]]) if sleeve > 0 else np.array([0, 1., .12]); T = [plane((0, 0, hem), (0, 0, -1), lambda c: ay(c) < .31), plane((0, end[1], end[2]), dn, lambda c: c[:, 1] > .15), plane((0, -end[1], end[2]), dn * [1, -1, 1], lambda c: c[:, 1] < -.15), lambda c: (np.hypot(c[:, 0] + .008, c[:, 1]) < neck) & (c[:, 2] > 1.36), lambda c: c[:, 2] > 1.478 - .5 * np.clip(c[:, 0], 0, .2)]
    if vee: T.append(lambda c: (c[:, 0] > 0) & (c[:, 2] > vee[0]) & (ay(c) < vee[1] * np.clip((c[:, 2] - vee[0]) / (1.44 - vee[0]), 0, 1) ** .8))
    if slit: T.append(lambda c: (ay(c) < .0042) & (c[:, 0] > 0) & (c[:, 2] > slit))
    if open_: T.append(lambda c: (c[:, 0] > 0) & (ay(c) < open_ * (.75 + .25 * np.sin(c[:, 2] * 9))))
    return cut(P, F, T)
def trousers(B, ease=.010, wide=.012, vox=.0085): V = B.stand(); keep = lambda P: (P[:, 2] > .05) & (P[:, 2] < 1.02) & (np.abs(P[:, 1]) < .30); lo, G, D = field(V, B.F, keep, vox, 1.4); g = G.reshape(-1, 3); e = ease + wide * sm(g[:, 2], .75, .30); P, F = nets(lo, D - e.reshape(D.shape), vox); return cut(P, F, [plane((0, 0, .97), (0, 0, 1)), plane((0, 0, .10), (0, 0, -1)), lambda c: np.abs(c[:, 1]) > .33])
def skirt(B, hem=.14, ease=.012, full=.05, n=170, step=.010):
    V = B.stand(); z = np.arange(1.0, hem, -step); a = np.linspace(0, 2 * np.pi, n, endpoint=False); d = np.stack([np.cos(a), np.sin(a)], 1); R = []; last = None
    for q in z: v = V[(np.abs(V[:, 2] - q) < .02) & (np.abs(V[:, 1]) < .28)][:, :2]; h = (v @ d.T).max(0); last = h if last is None else np.maximum(h, last - .0006); R.append(last + ease + full * (1 - q) ** 1.2 * (.6 + .4 * np.sin(a * 9 + 1)))
    P = np.array([np.c_[d * r[:, None], np.full(n, q)] for r, q in zip(R, z)]).reshape(-1, 3); i = np.arange(len(P)).reshape(len(z), n); F = np.c_[i[1:].ravel(), np.roll(i[1:], -1, 1).ravel(), np.roll(i[:-1], -1, 1).ravel(), i[:-1].ravel()]; e = np.zeros(len(P), bool); e[:n] = e[-n:] = True; return P, F, e
def band(B, n=(0, .80, -.60), c=-.62, w=.13, ease=.024, low=.80, vox=.0078, blur=2.2, **k):
    """a shawl or the end of a sari: over the left shoulder and slanting down across front and back"""
    V = B.stand(); nn = unit(n); keep = lambda P: (P[:, 2] > low - .05) & (P[:, 2] < 1.47) & (np.abs(P[:, 1]) < .27); lo, G, D = field(V, B.F, keep, vox, blur); P, F = nets(lo, D - ease, vox); return cut(P, F, [lambda q: q @ nn - c > w, lambda q: q @ nn - c < -w, plane((0, 0, low), (0, 0, -1)), lambda q: (np.hypot(q[:, 0] + .008, q[:, 1]) < .072) & (q[:, 2] > 1.36), lambda q: np.abs(q[:, 1]) > .25, lambda q: q[:, 2] > 1.47])
def loop(P, F):      # the edge that goes round the neck, in order
    R = np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]); q = np.sort(R, 1); _, ix, c = np.unique(q, axis=0, return_index=True, return_counts=True); R = R[ix[c == 1]]; nb = {}; [(nb.setdefault(a, []).append(b), nb.setdefault(b, []).append(a)) for a, b in R.tolist()]; near = [i for i in nb if P[i, 2] > 1.36 and abs(P[i, 1]) < .05 and P[i, 0] < .0]; s0 = min(near, key=lambda i: P[i, 0] * 1 + abs(P[i, 1]) * 2); path = [s0, nb[s0][0]]
    while len(path) < 5000:
        n = [b for b in nb[path[-1]] if b != path[-2]]
        if not n or n[0] == s0: break
        path.append(n[0])
    return path
def collar(piece, stand=.022, wide=.042, low=1.36, lapel=0., rows=12, point=.75):
    """sewn on the edge round the neck: stands up, then lies over; lapel: how wide the front edges are turned back below it (down to low)"""
    P, F, e = piece; L = loop(P, F); n = len(L); ok = (P[L, 2] > low) & (np.abs(P[L, 1]) < .17); a = 0
    if ok.all(): k = int(P[L, 0].argmax()); L = L[k:] + L[:k]      # a closed ring: it begins and ends at the throat
    while a < n - 1 and ok[a + 1]: a += 1
    b = 0
    while b > -(n - 1) + a and ok[b - 1]: b -= 1
    path = np.array([L[i] for i in range(b, a + 1)]); X = P[path]; N = normals(P, F)[path]; tr = cKDTree(P); mid = np.array([P[tr.query_ball_point(x, .035)].mean(0) for x in X]); inn = mid - X; inn -= N * (inn * N).sum(1, keepdims=True); inn = unit(inn); m = len(path)
    for _ in range(14): inn[1:-1] = (inn[:-2] + inn[1:-1] * 2 + inn[2:]) / 4; N[1:-1] = (N[:-2] + N[1:-1] * 2 + N[2:]) / 4; X = X.copy(); X[1:-1] = (X[:-2] + X[1:-1] * 2 + X[2:]) / 4
    inn, N = unit(inn), unit(N); P = P.copy(); P[path] = X; nk = sm(X[:, 2], 1.375, 1.405) if lapel else np.ones(m); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; en = np.minimum(arc, arc[-1] - arc); st = stand * nk * (.35 + .65 * sm(en, 0, .05) if not lapel else 1); wd = wide * nk * (1 + point * np.exp(-(en / .016) ** 2) * (not lapel)); wd = np.where(nk < 1, np.maximum(wd, lapel * sm(X[:, 2], low, low + .14) * (1 - .45 * np.exp(-((X[:, 2] - 1.388) / .010) ** 2))), wd); k = len(P); V, Q, last = [P], [], path
    for r in range(1, rows + 1):
        u = r / rows * (st + wd); up = np.minimum(u, st); ov = np.maximum(0, u - st); lift = .0012 + .0065 * np.sin(np.clip(ov / .012, 0, 1) * np.pi / 2) * (st > .004) + .0034 * (ov > 0) + .0040 * np.clip(ov / .03, 0, 1) + .0030 * sm(ov, wd - .012, wd) * (ov > 0); Y = X - inn * up[:, None] + inn * (ov * 1.0)[:, None] + N * lift[:, None] - (inn * np.minimum(up, ov)[:, None] * 0); ids = np.arange(m) + k + (r - 1) * m; V.append(Y); Q.append(np.c_[last[:-1], last[1:], ids[1:], ids[:-1]]); last = ids
    Q = np.vstack(Q); 
    a0 = F[(np.isin(F, path)).sum(1) >= 2][:1]; e0 = None
    for f in F[(np.isin(F, path)).sum(1) >= 2]:      # squares turned the way of the cloth they are sewn to
        for i in range(4):
            x, y = f[i], f[(i + 1) % 4]; w = np.where(path == x)[0]
            if len(w) and w[0] + 1 < m and path[w[0] + 1] == y: e0 = True
            if len(w) and w[0] > 0 and path[w[0] - 1] == y: e0 = False
            if e0 is not None: break
        if e0 is not None: break
    Q = Q[:, ::-1] if e0 else Q; s = np.zeros(k + rows * m, bool); s[k:] = True; return (np.vstack(V), np.vstack([F, Q]), np.r_[e, np.zeros(rows * m, bool)]), s
VERSION = '3'      # (change it when the cut or the way they are put on changes: everybody is dressed anew)
KIND = dict(top=top, trousers=trousers, skirt=skirt, band=band)
def sew(B, kind, kw):
    kw = dict(kw); col = kw.pop('collar', None); kw.update({'hem': kw.get('hem', .82) + .035} if kind == 'top' else {}); kw.update({'vee': (kw['vee'][0] + .035, kw['vee'][1])} if kw.get('vee') else {}); w = KIND[kind](B, **kw); s = np.zeros(len(w[0]), bool)
    if col is not None: w, s = collar(w, **{**col, **({'low': col['low'] + .025} if 'low' in col else {})})
    return w, s
def wear(p, t, tag=''):
    """the clothes of a person as they lie at time t of the shot -> [(points, squares, cut, spec, sewn on)], from the store if they were worn like this before"""
    spec = p.spec.get('clothes', []); store = os.environ.get('WORN', os.path.dirname(os.path.abspath(__file__)) + '/../made/worn'); os.makedirs(store, exist_ok=True); B = Wearer(p, t); key = hashlib.md5((json.dumps([[a, b] for a, b, *_ in spec], sort_keys=True) + p.name + VERSION).encode() + (np.round(B.V[::97], 2) if not tag else np.round(p.base[::97], 3)).tobytes() + tag.encode()).hexdigest()[:12]; key = f'{p.name}_{tag}_{key}'; fn = f'{store}/{key}.npz'
    if not os.path.exists(fn):
        under, out = [], {'V': B.V.astype(np.float32), 'M': B.M.astype(np.float32)}
        for i, (kind, kw, *_) in enumerate(spec):
            w, s = sew(B, kind, kw); st = (lambda s: (lambda P: .9 * s))(s) if s.any() else None; free = kw.get('open_') or kw.get('slit'); pin = {'top': yoke(.055, .14), 'band': lambda P: (P[:, 1] > .05) & (P[:, 1] < .15) & (P[:, 2] > 1.36), 'trousers': lambda P: P[:, 2] > .945, 'skirt': lambda P: P[:, 2] > .97}[kind]
            tr, tf, _, skip = dress.run(B, w, f'{p.name} {kind}', 1, 1.03, .10, .0045, under=under, pin=pin, stiff=st, gap=.0032 + .0008 * (kind != 'top'), rub=.28, its=10, pull=.9, t_in=.75, settle=.45, sub=7); under.append(((lambda k: [x[k] for x in tr])(~s), (np.cumsum(~s) - 1)[tf[~s[tf].any(1)]]) if s.any() else (tr, tf)); out.update({f'P{i}': tr[-1], f'F{i}': tf, f'C{i}': w[0].astype(np.float32), f'S{i}': s})
        np.savez(fn, **out)
    D = np.load(fn); return Worn(p, D, spec)
class Worn:
    def __init__(s, p, D, spec):
        s.p = p; V0, M0 = D['V'].astype(float), D['M'].astype(float); s.items = []; f = p.f; ok = np.where(f.skin)[0]; tree = cKDTree(V0[ok]); inv = np.linalg.inv(M0)
        for i, sp in enumerate(spec):
            P = D[f'P{i}'].astype(float); F = D[f'F{i}']; s.add(P, F, D[f'C{i}'], sp, D[f'S{i}'], tree, ok, V0, inv)
        for i, a in enumerate(s.items):      # a collar lies over what is worn above its shirt
            if not a['sewn'].any(): continue
            for b in s.items[i + 1:]:
                N = normals(b['P'], b['F']); k = np.where(a['sewn'])[0]; d, q = cKDTree(b['P']).query(a['P'][k]); h = ((a['P'][k] - b['P'][q]) * N[q]).sum(1); mv = np.zeros_like(a['P']); mv[k] = N[q] * (np.clip(.0045 - h, 0, .03) * (d < .03))[:, None]; E = a['E']
                for _ in range(8): m = np.zeros_like(mv); np.add.at(m, E[:, 0], mv[E[:, 1]]); np.add.at(m, E[:, 1], mv[E[:, 0]]); m = m / a['deg']; lo_ = np.linalg.norm(m, axis=1) > np.linalg.norm(mv, axis=1); mv[lo_] = m[lo_] * .97
                mv[~a['sewn']] *= .3; a['P'] = a['P'] + mv; a['off'] = np.einsum('nkij,nkj->nki', inv[a['j']], a['P'][:, None] - V0[a['j']])
        s.V0, s.inv, s.tree, s.ok = V0, inv, tree, ok
    def add(s, P, F, C, sp, S, tree=None, ok=None, V0=None, inv=None):
        tree = tree or s.tree; ok = s.ok if ok is None else ok; V0 = s.V0 if V0 is None else V0; inv = s.inv if inv is None else inv; d, j = tree.query(P, k=14); w = 1 / (d ** 2 + 1.2e-4); w /= w.sum(1, keepdims=True); j = ok[j]; s.items.append(dict(P=P, F=F, C=C, spec=sp, sewn=S, j=j, w=w, off=np.einsum('nkij,nkj->nki', inv[j], P[:, None] - V0[j])))
        E = np.unique(np.sort(np.vstack([F[:, [a, (a + 1) % F.shape[1]]] for a in range(F.shape[1])]), 1), axis=0); s.items[-1]['E'] = E; dg = np.bincount(E.ravel(), minlength=len(P)) + 1e-9; s.items[-1]['deg'] = dg[:, None]; n = len(P); s.items[-1]['A'] = csr_matrix((np.r_[1 / dg[E[:, 0]], 1 / dg[E[:, 1]]], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)); return s.items[-1]
    def at(s, it, soft=6):
        """where a piece is now (own space of the person), after p.pose"""
        V, M = s.p.own_V, s.p.f.M; j = it['j']; Q = np.einsum('nk,nki->ni', it['w'], np.einsum('nkij,nkj->nki', M[j], it['off']) + V[j]); D = Q - it['P']; A = it['A']
        for _ in range(soft): D = D * .4 + (A @ D) * .6
        return it['P'] + D
