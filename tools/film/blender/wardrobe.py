"""Everybody's clothes: cut on the standing body (tailor.py), put on once in the pose of a shot (dress.run) and kept in a file; after that they go with the body point by point.
A piece: (kind, how it is cut, what it is made of). Kinds: top, trousers, skirt, band."""
import os, sys, json, hashlib, numpy as np; from tailor import *; import dress; from scipy.sparse import csr_matrix; from dress import plane, yoke, sm; from gnm import about, quat, unit; from scipy.spatial import cKDTree
DOWN = 38.      # clothes are cut with the arms this far from the body (degrees): then the shoulders lie smooth when the arms hang
class Wearer:      # what dress.run wants of a body
    def __init__(s, p, t):
        s.p = p; f = p.f; inner = (f.group['eyes'] > .5) | p.mouth; F = f.F[~inner[f.F].any(1)]; s.k = np.unique(F); m = np.full(len(f.V), -1); m[s.k] = np.arange(len(s.k)); s.F = m[F]; p.pose(t); s.G = dict(p.G); s.root = f.root.copy(); s.V = p.own_V.copy(); s.M = f.M.copy(); J = f.J; i = f.id
        d = J[i['left_hand']] - J[i['left_arm']]; now = np.degrees(np.arctan2(d[1], -d[2])); rx = lambda a: about((1, 0, 0), a); G0 = {n: np.eye(3) for n in f.names}
        for q, g in (('left', 1), ('right', -1)):
            for n in (q + '_arm', q + '_elbow'): G0[n] = rx(-g * (now - DOWN))
            for n in f.names: 
                if n.startswith(q + '_hand'): G0[n] = rx(-g * (now - DOWN))
        loc = lambda G: {n: (G[f.names[f.par[f.id[n]]]].T if f.par[f.id[n]] >= 0 and f.names[f.par[f.id[n]]] in G else np.eye(3)) @ M for n, M in G.items()}; full = {}
        for n in f.names: pr = f.par[f.id[n]]; full[n] = s.G.get(n, full[f.names[pr]] if pr >= 0 else np.eye(3))
        s.L0, s.L = loc(G0), loc(full); f.V = p.base; s.S = f.pose(G0, np.zeros(3))[s.k]; O = f.O; s.SH, s.EL, s.WR = (O[i['left_' + n]].copy() for n in ('arm', 'elbow', 'hand'))
    def stand(s): return s.S
    def at(s, i): return s.V[s.k]
    def way(s, u):
        f = s.p.f; H = {}
        for n in f.names:
            D = s.L0[n].T @ s.L[n]; q = quat(D); q = q if q[0] >= 0 else -q; a = 2 * np.degrees(np.arccos(np.clip(q[0], -1, 1))); R = s.L0[n] @ (about(q[1:], a * u) if a > 1e-3 else np.eye(3)); p = f.par[f.id[n]]; H[n] = (H[f.names[p]] if p >= 0 else np.eye(3)) @ R
        f.V = s.p.base; return f.pose(H, s.root * u)[s.k]
def sleeve_of(B, P):
    """for points: how far down the arm (0 the shoulder, 1 the wrist), how far from its middle line, on either side alike"""
    Q = np.c_[P[:, 0], np.abs(P[:, 1]), P[:, 2]]; l1 = np.linalg.norm(B.EL - B.SH); l2 = np.linalg.norm(B.WR - B.EL); out = []
    for a, b, o, l in ((B.SH, B.EL, 0, l1), (B.EL, B.WR, l1, l2)): d = (b - a) / l; t = (Q - a) @ d; tc = np.clip(t, 0 if o else -.2, l if not o else 9); out.append(((o + tc) / (l1 + l2), np.linalg.norm(Q - a - np.clip(tc, 0, l)[:, None] * d, axis=1)))
    k = out[1][1] < out[0][1]; return np.where(k, out[1][0], out[0][0]), np.where(k, out[1][1], out[0][1])
def top(B, ease=.011, hem=.82, neck=.071, vee=None, sleeve=1., slit=None, open_=0., vox=.0074, body=.012, arms=.008, blur=1.15, flare=0.):
    """vee: (how low, how wide at the top); slit: down to this height; open_: how wide the front stands open (all the way down); sleeve: share of the arm (0: none)"""
    V = B.stand(); ay = lambda c: np.abs(c[:, 1])
    def arm(c): t, r = sleeve_of(B, c); return t, (r < .085 - .03 * np.clip(t, 0, 1)) & (t > .12)
    def keep(P): t, on = arm(P); return (P[:, 2] < 1.495 - .5 * np.clip(P[:, 0], 0, .2)) & np.where(on, t < min(1.03, sleeve + .1 if sleeve else .22), P[:, 2] > hem - .05)
    lo, G, D = field(V, B.F, keep, vox, blur); g = G.reshape(-1, 3); t, on = arm(g); y = np.abs(g[:, 1]); e = np.where(on, ease * .75 + arms * sm(t, .15, .5), ease * (.55 + .45 * sm(g[:, 2], 1.44, 1.34)) + body * sm(g[:, 2], 1.28, 1.02) + flare * sm(g[:, 2], .98, hem)); P, F = nets(lo, D - e.reshape(D.shape), vox)
    T = [lambda c: (c[:, 2] < hem) & ~arm(c)[1], lambda c: (np.hypot((c[:, 0] - .012 - (neck - .066) * .5) / .82, c[:, 1]) < neck) & (c[:, 2] > 1.33), lambda c: c[:, 2] > 1.478 - .5 * np.clip(c[:, 0], 0, .2)]
    T.append((lambda c: (arm(c)[0] > sleeve * .985) & arm(c)[1]) if sleeve else (lambda c: (c[:, 2] > B.SH[2] - .165) & (sleeve_of(B, c)[1] < .13) & (ay(c) > B.SH[1] - .026 + .25 * np.maximum(0, B.SH[2] - .115 - c[:, 2]))))
    if vee: T.append(lambda c: (c[:, 0] > 0) & (c[:, 2] > vee[0]) & (ay(c) < vee[1] * np.clip((c[:, 2] - vee[0]) / (1.44 - vee[0]), 0, 1) ** .8))
    if slit: T.append(lambda c: (ay(c) < .0042) & (c[:, 0] > 0) & (c[:, 2] > slit))
    if open_: T.append(lambda c: (c[:, 0] > 0) & (ay(c) < open_ * (.75 + .25 * np.sin(c[:, 2] * 9))) & ~arm(c)[1])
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
def collar(P0, P, F, stand=.022, rise=.75, wide=.042, low=1.36, lapel=0., rows=12, point=.55):
    """sewn on the edge round the neck: stands up, then lies over; lapel: how wide the front edges are turned back below it (down to low). P0: the cloth as it was cut (heights are meant there), P: as it lies now -> all points as cut, as they lie, squares, which are the collar's"""
    L = loop(P0, F); n = len(L); ok = (P0[L, 2] > low) & (np.abs(P0[L, 1]) < .17); a = 0
    if ok.all(): k = int(P0[L, 0].argmax()); L = L[k:] + L[:k]      # a closed ring: it begins and ends at the throat
    while a < n - 1 and ok[a + 1]: a += 1
    b = 0
    while b > -(n - 1) + a and ok[b - 1]: b -= 1
    path = np.array([L[i] for i in range(b, a + 1)]); m = len(path); X = P[path]; N = normals(P, F)[path]; tr = cKDTree(P); mid = np.array([P[tr.query_ball_point(x, .035)].mean(0) for x in X]); inn = mid - X; inn -= N * (inn * N).sum(1, keepdims=True); inn = unit(inn); sm_ = lambda A, k: [A.__setitem__(slice(1, -1), (A[:-2] + A[1:-1] * 2 + A[2:]) / 4) for _ in range(k)] and A
    inn, N, X = unit(sm_(inn, 90)), unit(sm_(N, 90)), sm_(X.copy(), 24); P = P.copy(); P[path] = X; z0 = P0[path, 2]; nk = sm(z0, 1.375, 1.405) if lapel else np.ones(m); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; en = np.minimum(arc, arc[-1] - arc); st = stand * nk * (.45 + .55 * sm(en, 0, .05) if not lapel and wide else 1); wd = wide * nk * (1 + point * np.exp(-(en / .016) ** 2) * (not lapel)); wd = np.where(nk < 1, np.maximum(wd, lapel * sm(z0, low, low + .14) * (1 - .5 * np.exp(-((z0 - 1.388) / .010) ** 2))), wd); k = len(P); V, Q, last = [P], [], path; tree = cKDTree(P); Nall = normals(P, F)
    rs = rise * nk * (0 if lapel else 1); go = unit(-inn * (1 - .6 * rs)[:, None] + np.array([0, 0, 1.]) * rs[:, None]); back = unit(inn - go * ((inn * go).sum(1, keepdims=True) + 0) * 0)
    for r in range(1, rows + 1):
        u = r / rows * (st + wd); up = np.minimum(u, st); ov = np.maximum(0, u - st); thin = .0011 + .0021 * np.sin(np.clip(ov / .008, 0, 1) * np.pi / 2) * (st > .004); Y = X + go * up[:, None] + back * ov[:, None] + N * (thin + .0016 * np.clip(up / .012, 0, 1) * (ov == 0))[:, None]
        q = tree.query(Y)[1]; h = ((Y - P[q]) * Nall[q]).sum(1); over = ov > stand * nk * .9 + .002; Y[over] += (Nall[q] * np.clip(.0026 - h, -.004, .02)[:, None])[over]      # it lies on the cloth, close
        Y = sm_(Y, 10); ids = np.arange(m) + k + (r - 1) * m; V.append(Y); Q.append(np.c_[last[:-1], last[1:], ids[1:], ids[:-1]]); last = ids
    Q = np.vstack(Q); e0 = None
    for f in F[(np.isin(F, path)).sum(1) >= 2]:      # squares turned the way of the cloth they are sewn to
        for i in range(4):
            x, y = f[i], f[(i + 1) % 4]; w = np.where(path == x)[0]
            if len(w) and w[0] + 1 < m and path[w[0] + 1] == y: e0 = True
            if len(w) and w[0] > 0 and path[w[0] - 1] == y: e0 = False
            if e0 is not None: break
        if e0 is not None: break
    Q = Q[:, ::-1] if e0 else Q; s = np.zeros(k + rows * m, bool); s[k:] = True; V = np.vstack(V); return np.vstack([P0, V[k:]]), V, np.vstack([F, Q]), s
VERSION = '17'      # (change it when the cut or the way they are put on changes: everybody is dressed anew)
KIND = dict(top=top, trousers=trousers, skirt=skirt, band=band)
def sew(B, kind, kw):
    kw = dict(kw); kw.pop('collar', None); return KIND[kind](B, **kw)
def lie(B, C, P, F, under, uf, far=.055, gap=.0030):
    """the edge round the neck does not stand off: it lies on the body, or on what is worn below"""
    L = loop(C, F); L = [i for i in L if C[i, 2] > 1.34]
    if len(L) < 8: return P
    V = B.at(1.); surf = [(V, normals(V, B.F), gap)] + [(np.asarray(u, float), normals(np.asarray(u, float), f), gap) for u, f in zip(under, uf)]; w = 1 - sm(cKDTree(C[L]).query(C)[0], .010, far); k = np.where(w > 0)[0]; P = P.copy()
    for _ in range(3):
        h = np.full(len(k), 1.); N0 = None
        for X, N, g in surf:
            d, q = cKDTree(X).query(P[k], k=3); q0 = q[:, 0]; hh = ((P[k] - X[q0]) * N[q0]).sum(1) - g; ok = d[:, 0] < .06; h = np.where(ok, np.minimum(h, hh), h); N0 = N[q0] if N0 is None else N0
        P[k] -= N0 * (np.where(h < .5, h, 0) * w[k])[:, None] * .8
    E = np.unique(np.sort(np.vstack([F[:, [a, (a + 1) % 4]] for a in range(4)]), 1), axis=0); dg = np.bincount(E.ravel(), minlength=len(P))[:, None] + 1e-9
    for _ in range(4): m = np.zeros_like(P); np.add.at(m, E[:, 0], P[E[:, 1]]); np.add.at(m, E[:, 1], P[E[:, 0]]); P = P + (m / dg - P) * (w * .4)[:, None]
    for _ in range(2):
        for X, N, g in surf: d, q = cKDTree(X).query(P[k]); hh = ((P[k] - X[q]) * N[q]).sum(1); P[k] += N[q] * (np.clip(g * .85 - hh, 0, .02) * (d < .03))[:, None]
    return P
def wear(p, t, tag=''):
    """the clothes of a person as they lie at time t of the shot -> [(points, squares, cut, spec, sewn on)], from the store if they were worn like this before"""
    spec = p.spec.get('clothes', []); store = os.environ.get('WORN', os.path.dirname(os.path.abspath(__file__)) + '/../made/worn'); os.makedirs(store, exist_ok=True); B = Wearer(p, t); key = hashlib.md5((json.dumps([[a, b] for a, b, *_ in spec], sort_keys=True) + p.name + VERSION).encode() + (np.round(B.V[::97], 2) if not tag else np.round(p.base[::97], 3)).tobytes() + tag.encode()).hexdigest()[:12]; key = f'{p.name}_{tag}_{key}'; fn = f'{store}/{key}.npz'
    if not os.path.exists(fn):
        under, out = [], {'V': B.V.astype(np.float32), 'M': B.M.astype(np.float32)}
        for i, (kind, kw, *_) in enumerate(spec):
            w = sew(B, kind, kw); pin = {'top': yoke(.055, .135), 'band': lambda P: (P[:, 1] > .05) & (P[:, 1] < .15) & (P[:, 2] > 1.36), 'trousers': lambda P: P[:, 2] > .945, 'skirt': lambda P: P[:, 2] > .97}[kind]
            tr, tf, _, skip = dress.run(B, w, f'{p.name} {kind}', 1, 1.012 if kind == 'top' else 1.03, .12, .0045, under=under, pin=pin, gap=.0030 + .0008 * (kind != 'top'), rub=.28, its=10, pull=.9, t_in=.6, settle=.4, sub=7); under.append((tr, tf)); C, Pn, Fn, S_ = w[0], tr[-1].astype(float), tf, np.zeros(len(w[0]), bool)
            if kind == 'top': Pn = lie(B, C, Pn, Fn, [np.vstack([u_[0][-1]]) for u_ in under[:-1]], [u_[1] for u_ in under[:-1]])
            if kw.get('collar') is not None: C, Pn, Fn, S_ = collar(C, Pn, Fn, **kw['collar'])
            out.update({f'P{i}': Pn.astype(np.float32), f'F{i}': Fn, f'C{i}': C.astype(np.float32), f'S{i}': S_})
        np.savez(fn, **out)
    D = np.load(fn); return Worn(p, D, spec, B)
class Worn:
    def __init__(s, p, D, spec, B=None):
        s.p = p; s.B = B; V0, M0 = D['V'].astype(float), D['M'].astype(float); s.items = []; f = p.f; ok = np.where(f.skin)[0]; tree = cKDTree(V0[ok]); inv = np.linalg.inv(M0)
        for i, sp in enumerate(spec):
            P = D[f'P{i}'].astype(float); F = D[f'F{i}']; s.add(P, F, D[f'C{i}'], sp, D[f'S{i}'], tree, ok, V0, inv)
        for i, a in enumerate(s.items):      # a collar lies over what is worn above its shirt
            if not a['sewn'].any(): continue
            for b in s.items[i + 1:]:
                N = normals(b['P'], b['F']); k = np.where(a['sewn'])[0]; d, q = cKDTree(b['P']).query(a['P'][k]); h = ((a['P'][k] - b['P'][q]) * N[q]).sum(1); mv = np.zeros_like(a['P']); suit = bool((b['spec'][1].get('collar') or {}).get('lapel')); near = np.linalg.norm(a['P'][k] - b['P'][q] - N[q] * h[:, None], axis=1) < .008; mv[k] = N[q] * (np.clip(.0062 - h, 0, .03) * (d < .03))[:, None] if not suit else -N[q] * (np.clip(h + .0035, 0, .02) * (d < .02) * near)[:, None]; E = a['E']      # (under a suit's lapels, over anything else)
                for _ in range(8): m = np.zeros_like(mv); np.add.at(m, E[:, 0], mv[E[:, 1]]); np.add.at(m, E[:, 1], mv[E[:, 0]]); m = m / a['deg']; lo_ = np.linalg.norm(m, axis=1) > np.linalg.norm(mv, axis=1); mv[lo_] = m[lo_] * .97
                mv[~a['sewn']] *= .3; a['P'] = a['P'] + mv; a['off'] = np.einsum('nkij,nkj->nki', inv[a['j']], a['P'][:, None] - V0[a['j']])
        Nb = normals(V0, f.F); bt = cKDTree(V0[ok])
        for i, a in enumerate(s.items):      # what is worn underneath stays underneath
            for b in s.items[i + 1:]:
                if b['spec'][0] == 'band' or a['spec'][0] != 'top': continue
                fr = np.where(~b['sewn'])[0]; N = normals(b['P'], b['F'][~b['sewn'][b['F']].any(1)]); tb = cKDTree(b['P'][fr])
                for _ in range(3): d, q = tb.query(a['P']); q = fr[q]; h = ((a['P'] - b['P'][q]) * N[q]).sum(1); on = (d < .03) & (np.linalg.norm(a['C'] - b['C'][q], axis=1) < .05) & ~a['sewn']; mv = -N[q] * (np.clip(h + .0030, 0, .03) * on)[:, None]; m = a['A'] @ mv; big = np.linalg.norm(m, axis=1) > np.linalg.norm(mv, axis=1); mv[big & ~a['sewn']] = m[big & ~a['sewn']]; P = a['P'] + mv; j = ok[bt.query(P)[1]]; hb = ((P - V0[j]) * Nb[j]).sum(1); P += Nb[j] * (np.clip(.0024 - hb, 0, .01) * on)[:, None]; a['P'] = P
                a['off'] = np.einsum('nkij,nkj->nki', inv[a['j']], a['P'][:, None] - V0[a['j']])
        for a in s.items:      # and nothing goes into the skin
            for _ in range(3): d, j = bt.query(a['P']); j = ok[j]; h = ((a['P'] - V0[j]) * Nb[j]).sum(1); mv = Nb[j] * (np.clip(.0024 - h, 0, .02) * (d < .025))[:, None]; m = a['A'] @ mv; big = np.linalg.norm(m, axis=1) > np.linalg.norm(mv, axis=1); mv[big] = m[big] * .9; a['P'] = a['P'] + mv
            a['off'] = np.einsum('nkij,nkj->nki', inv[a['j']], a['P'][:, None] - V0[a['j']])
        s.V0, s.inv, s.tree, s.ok = V0, inv, tree, ok
        for i, a in enumerate(s.items):      # a shirt under a jacket keeps a little further in, so nothing of it comes through when they move
            a['tuck'] = np.zeros(len(a['P']))
            for b in s.items[i + 1:]:
                if a['spec'][0] == 'top' and b['spec'][0] == 'top': d = cKDTree(b['C'][~b['sewn']]).query(a['C'])[0]; a['tuck'] = np.maximum(a['tuck'], (1 - sm(d, .018, .035)) * ~a['sewn'])
            for _ in range(3): a['tuck'] = np.minimum(a['tuck'], a['A'] @ a['tuck'])
    def add(s, P, F, C, sp, S, tree=None, ok=None, V0=None, inv=None):
        tree = tree or s.tree; ok = s.ok if ok is None else ok; V0 = s.V0 if V0 is None else V0; inv = s.inv if inv is None else inv; s.Nb0 = getattr(s, 'Nb0', None) if getattr(s, 'Nb0', None) is not None else normals(V0, s.p.f.F); Nc = normals(P, F)
        if not hasattr(s, 'limb'):      # the skin of the arms, and the skin without the lower arms and hands
            f = s.p.f; ln = [f.id[n] for n in f.names if n.startswith(('left_hand', 'right_hand', 'left_elbow', 'right_elbow'))]; low = f.W[:, ln].sum(1); arm = low + f.W[:, [f.id['left_arm'], f.id['right_arm']]].sum(1); all_ = f.W[:, [i for i, c in enumerate(f.ctrl) if any(q in f.names[c] for q in ('_hand', '_elbow', '_arm'))]].sum(1); s.limb = [(k, cKDTree(V0[k])) for k in (ok[arm[ok] > .5], ok[low[ok] < .25], ok[arm[ok] < .22], ok[all_[ok] < .22])]      # (all_: with the joints that only twist an arm)
        d, j = (np.zeros((len(P), 30)), np.zeros((len(P), 30), int)); sl = np.zeros(len(P), bool); side = sl.copy()
        if sp[0] == 'top' and s.B is not None and sp[1].get('sleeve', 1.): t_, r_ = sleeve_of(s.B, C); sl = (t_ > .15) & (r_ < .098 - .02 * np.clip(t_, 0, 1)) & ~S; side = ~sl & ((t_ < .06) | (r_ > .100) | (t_ > .22)) & (C[:, 2] < 1.36) & ~S      # (the sides hang on the ribs, not on the arm that hangs beside them)
        if sp[0] == 'top' and not sp[1].get('sleeve', 1.): side = (C[:, 2] < 1.40) & ~S      # (a waistcoat never goes with an arm)
        if sp[0] == 'band': side = C[:, 2] < 1.36      # (nor does a shawl, below the shoulder: where a hand passed before it, it was pulled along in streaks)
        for m_, (k_, tr_) in ((sl, s.limb[0]), (~sl & ~side, s.limb[1]), (side, s.limb[2 if sp[0] != 'band' else 3])):
            if m_.any(): d[m_], q_ = tr_.query(P[m_], k=30); j[m_] = k_[q_]
        w = np.clip((s.Nb0[j] * Nc[:, None]).sum(-1) * 1.4 + .1, .004, 1) ; w = np.where(S[:, None], 1., w) / (d ** 2 + 1.2e-4); o_ = np.argpartition(-w, 14, 1)[:, :14]; w, j = np.take_along_axis(w, o_, 1), np.take_along_axis(j, o_, 1); w /= w.sum(1, keepdims=True);      # (the inside of a sleeve goes with the arm, not with the ribs beside it)
        s.items.append(dict(sl=sl, side=side, P=P, F=F, C=C, spec=sp, sewn=S, j=j, w=w, off=np.einsum('nkij,nkj->nki', inv[j], P[:, None] - V0[j])))
        E = np.unique(np.sort(np.vstack([F[:, [a, (a + 1) % F.shape[1]]] for a in range(F.shape[1])]), 1), axis=0); s.items[-1]['E'] = E; dg = np.bincount(E.ravel(), minlength=len(P)) + 1e-9; s.items[-1]['deg'] = dg[:, None]; n = len(P); s.items[-1]['A'] = csr_matrix((np.r_[1 / dg[E[:, 0]], 1 / dg[E[:, 1]]], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)); return s.items[-1]
    def over(s, items):
        """where everything lies now ('now', in every picture): what is worn above a shirt goes under the shirt's collar, however the shoulders move (a suit's lapels lie over it)"""
        T = [q for q in items if q['spec'][0] == 'top']
        for i, a in enumerate(T):
            if not a['sewn'].any(): continue
            for b in T[i + 1:]:
                if (b['spec'][1].get('collar') or {}).get('lapel'): continue
                Y = a['now'][a['sewn']]; tr = cKDTree(Y); deep = .0030 + {'knit': .0024, 'wool': .0016, 'leather': .0016}.get(b['spec'][2][0], .0012); moved = np.zeros_like(b['now'])
                for _ in range(6):
                    X = b['now'] + moved; D = normals(X, b['F'])
                    for _ in range(8): D = b['A'] @ D
                    D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-9; k = np.where(~b['sewn'] & (tr.query(X, distance_upper_bound=.026)[0] < .026))[0]
                    if not len(k): break
                    N = D[k]; q = tr.query(X[k], k=24)[1]; o_ = Y[q] - X[k][:, None]; h = (o_ * N[:, None]).sum(-1); side = np.linalg.norm(o_ - h[..., None] * N[:, None], axis=-1); near = side + 9. * (np.abs(h) > .022); top_ = np.where(near < near.min(1, keepdims=True) + .004, h, -9.).max(1); v = np.zeros(len(X)); v[k] = np.clip(deep - top_, 0, .014) * (1 - sm(near.min(1), .004, .010))
                    if v.max() < 2e-4: break
                    u = v
                    for _ in range(6): u = np.maximum(u, (b['A'] @ u) * .9)      # (what lies beside it comes along: no dents)
                    for _ in range(3): u = np.maximum(v, b['A'] @ u)
                    moved -= D * u[:, None]
                if not moved.any(): continue
                m = np.where(~a['sewn'])[0]; d, q = cKDTree(b['now']).query(a['now'][m]); a['now'][m] += moved[q] * (1 - sm(d, .010, .025))[:, None]; b['now'] = b['now'] + moved      # (and the shirt below it as well)
    def at(s, it, soft=6):
        """where a piece is now (own space of the person), after p.pose"""
        V, M = s.p.own_V, s.p.f.M; j = it['j']; Q = np.einsum('nk,nki->ni', it['w'], np.einsum('nkij,nkj->nki', M[j], it['off']) + V[j]); D = Q - it['P']; A = it['A']
        for _ in range(soft): D = D * .4 + (A @ D) * .6
        X = it['P'] + D
        if it['spec'][0] == 'top':      # cloth hardly stretches: where an arm pulls a web out of the side, it draws together again and lies on the skin
            E = it['E']; L = it.setdefault('len', np.linalg.norm(it['P'][E[:, 0]] - it['P'][E[:, 1]], axis=1)); n = len(X); d = X[E[:, 1]] - X[E[:, 0]]; bad = np.linalg.norm(d, axis=1) > 1.35 * L + .001
            if bad.sum() > 40:
                hot = np.zeros(n); hot[E[bad].ravel()] = 1
                for _ in range(6): hot = np.maximum(hot, A @ hot)
                k = np.where(hot[E].min(1) > 0)[0]; e0, e1, l0 = E[k, 0], E[k, 1], L[k]; X = X.copy(); m = np.bincount(np.r_[e0, e1], minlength=n) + 1e-9
                for q in range(60):
                    d = X[e1] - X[e0]; l = np.linalg.norm(d, axis=1) + 1e-9; c = d * (np.clip(l - 1.12 * l0, 0, None) / l * .5)[:, None]; X = X + np.stack([np.bincount(e0, c[:, a], n) - np.bincount(e1, c[:, a], n) for a in range(3)], 1) / m[:, None] * 1.7
                h_ = np.where(hot > 0)[0]
                for _ in range(3): m_ = A @ X; X[h_] += (m_[h_] - X[h_]) * .35 * np.minimum(1, hot[h_])[:, None]
                N = normals(V, s.p.f.F); ok = s.ok
                if getattr(s, 'nowV', None) is not V: s.nowV, s.nowT = V, cKDTree(V[ok])
                for _ in range(2): dd, j_ = s.nowT.query(X[h_]); j_ = ok[j_]; h = ((X[h_] - V[j_]) * N[j_]).sum(1); X[h_] += N[j_] * (np.clip(.0035 - h, 0, .02) * (dd < .03))[:, None]
        if it.get('tuck') is not None and it['tuck'].any(): X = X - normals(X, it['F']) * (.0012 * it['tuck'])[:, None]
        return X
