"""Who is who: the people of the films on GNM's body, each after their portrait in story/faces."""
import os, numpy as np; from gnm import *; from fabric import normals; from scipy.spatial import cKDTree; HERE = os.path.dirname(os.path.abspath(__file__))
def solve(f, regions, verts, move, hold=(), lam=.6, scale=1000):
    """the expression that brings verts to where they should go (metres) and leaves the held ones"""
    pick = [i for i, n in enumerate(f.enames) if any(n.startswith(r) for r in regions)]; v = np.r_[np.asarray(verts, int), np.asarray(hold, int)]; T = np.vstack([np.asarray(move, float), np.zeros((len(hold), 3))]); w = np.r_[np.ones(len(verts)), np.full(len(hold), .5)]; B = f.E[pick][:, v][:, :, SW] * f.scale; A = (B * w[None, :, None]).reshape(len(pick), -1).T * scale; y = (T * w[:, None]).ravel() * scale; e = np.zeros(383); e[pick] = np.linalg.solve(A.T @ A + lam * np.eye(len(pick)), A.T @ y); return e
class Look:
    """places on the standing head"""
    def __init__(s, f): s.f = f; V = f.V; s.N = normals(V, f.F); s.eye = {q: f.J[f.id[q + '_eye']] for q in ('left', 'right')}; s.ez = s.eye['left'][2]; s.ex = s.eye['left'][0]; k = f.group['ears'] > .5; s.ear = {q: V[k & (V[:, 1] * g > 0)] for q, g in (('left', 1), ('right', -1))}; s.earx = s.ear['left'][:, 0].mean(); s.earz = s.ear['left'][:, 2].mean(); s.skin = f.skin & (f.group['head'] > .5); s.H = s.skin[f.F].all(1)
EYE = .0187
def rims(f, L):
    """the edges of the lids: side -> (upper points, lower points), from the nose outwards"""
    out = {}; ex = f.skin; E = f.edges; sock = f.group['eye_sockets'] > .2; rim = np.zeros(len(f.V), bool); m = ex[E[:, 0]] != ex[E[:, 1]]; rim[E[m].ravel()] = True; rim &= ex
    for q, g in (('left', 1), ('right', -1)):
        r = f.V - L.eye[q]; eb = r[(f.group['eyes'] > .5) & (r[:, 1] * r[:, 1] < .03 ** 2)]; big = max(1., np.percentile(np.linalg.norm(eb, axis=1), 95) / EYE); i = np.where(rim & (np.linalg.norm(r, axis=1) < .024 * big) & (r[:, 0] > 0))[0]; y = r[i, 1] * g; o = i[np.argmax(y)]; n = i[np.argmin(y)]; t = np.clip((r[i, 1] - r[n, 1]) / (r[o, 1] - r[n, 1]), 0, 1); mid = r[n, 2] * (1 - t) + r[o, 2] * t; up = i[(r[i, 2] > mid + 1e-5)]; lo = i[(r[i, 2] < mid - 1e-5)]; out[q] = (up[np.argsort(r[up, 1] * g)], lo[np.argsort(r[lo, 1] * g)], n, o)
    return out
def lids(f, L, close=1., lam=.12):
    """both eyes shut (close 1): each point of the upper lid's edge comes down to the lower one"""
    out = np.zeros(383); V = f.V; R = rims(f, L)
    for q in ('left', 'right'):
        up, lo, n, o = R[q]; r = V - L.eye[q]; wide = max(1., np.linalg.norm(V[o] - V[n]) / .034); tz = np.interp(np.abs(V[up, 1]), np.abs(V[lo, 1]), V[lo, 2]); tx = np.interp(np.abs(V[up, 1]), np.abs(V[lo, 1]), V[lo, 0]); mv = np.stack([tx + .0006 - V[up, 0], 0 * tz, tz + .0004 - V[up, 2]], 1) * close; hold = np.where(f.skin & (np.linalg.norm(r, axis=1) > .036 * wide) & (np.linalg.norm(r, axis=1) < .05 * wide))[0][::6]; out += solve(f, [q + '_eye'], np.r_[up, lo, n, o], np.vstack([mv, np.zeros((len(lo) + 2, 3))]), hold, lam)
    return out
def kaji_head(f, L, seed=5):
    """hair, brows, lashes, stubble of Kaji (after his portrait: thick black hair, untidy, short at the sides; heavy straight brows; two days' beard) -> name: (strands, thickness)"""
    import hair; V, N = f.V, L.N; F = f.F[L.H]; ez, ex, earx, earz = L.ez, L.ex, L.earx, L.earz; rng = np.random.default_rng(seed); out = {}
    def grows(p):
        y = np.abs(p[:, 1]); front = ez + .062 - .012 * sm(y, .02, .055) + .004 * np.sin(p[:, 1] * 160); side = np.where(p[:, 0] > earx + .024, ez + .026 + (p[:, 0] - earx - .024) * .9, earz - .008); side = np.where(p[:, 0] < earx - .012, earz - .052 + .02 * sm(p[:, 0], earx - .06, earx - .012), side); burn = (p[:, 0] > earx + .010) & (p[:, 0] < earx + .026) & (p[:, 2] > earz - .010) & (y > .05); line = np.where(y > .052, side, front); line = np.where((y <= .052) & (p[:, 0] < 0), earz - .052, line); line = np.where((y > .045) & (p[:, 0] > ex - .055), np.maximum(line, ez + .030), line); g = sm(p[:, 2], line - .002, line + .009); return np.maximum(g, burn * .8) * (cKDTree(np.vstack([L.ear['left'], L.ear['right']])).query(p)[0] > .0035)
    crown = np.array([L.earx - .055, .014, V[L.skin][:, 2].max()])
    def comb(p): d = p - crown; d = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6); s = np.cross([0, 0, 1.], d) * .3; top = sm(p[:, 2], ez + .05, ez + .09)[:, None]; return d + s + np.array([.55, .30, .0]) * top + np.array([-.25, 0, -.9]) * (1 - top) * .8
    def length(p): t = sm(p[:, 2], ez + .030, ez + .075); return .011 + .034 * t + .006 * sm(p[:, 0], .02, .08) * t
    P, R = hair.head(V, F, N, grows, comb, length, count=82000, tufts=1700, lift=lambda p: .07 + .23 * sm(p[:, 2], ez + .035, ez + .085), mess=.27, seed=seed, stray=0.); out['hair'] = (P, R * 1.15)
    def brow(p): y = np.abs(p[:, 1]); u = (y - .0125) / .040; mid = ez + .0195 + .0040 * np.sin(np.clip(u, 0, 1) * 2.0) - .005 * sm(u, .72, 1.05); th = .0056 * (1 - .55 * sm(u, .55, 1.05)); return ((u > 0) & (u < 1.03) & (p[:, 0] > ex - .03)) * np.clip(1.0 - np.abs(p[:, 2] - mid) / th, 0, 1) * (.25 + .75 * sm(u, -.02, .22))
    P, R = hair.stubble(V, F, N, brow, 1150, (.0045, .0085), 11, (.0, 0, .0)); Y = np.sign(P[:, :1, 1]); u = np.clip((np.abs(P[:, 0, 1]) - .0125) / .040, 0, 1); d = np.stack([-.10 - .5 * u, Y[:, 0] * (.55 + .5 * u), .75 - 1.0 * u], 1); d = unit(d + rng.normal(0, .22, d.shape)); ln = np.linalg.norm(P[:, 2] - P[:, 0], axis=1)[:, None]; n = N[cKDTree(V).query(P[:, 0])[1]]; P[:, 1] = P[:, 0] + d * ln * .5 + n * .0010; P[:, 2] = P[:, 0] + d * ln + n * .0012; out['brow'] = (P, R * 1.3)
    mouth = V[f.group['lower_lip'] > .5].mean(0); 
    def beard(p): y = np.abs(p[:, 1]); low = 1 - sm(p[:, 2], mouth[2] + .004 + .55 * np.clip(y - .03, 0, 1), mouth[2] + .020 + .55 * np.clip(y - .03, 0, 1)); up = (np.abs(p[:, 2] - mouth[2] - .020) < .009) * (y < .032) * 1.; lip = np.minimum(1, cKDTree(V[(f.group['upper_lip'] > .3) | (f.group['lower_lip'] > .3)]).query(p)[0] / .004); return np.maximum(low * (p[:, 0] > L.earx + .012), up) * lip ** 2 * sm(p[:, 2], mouth[2] - .085, mouth[2] - .06)
    P, R = hair.stubble(V, F, N, beard, 15000, (.0010, .0026)); out['beard'] = (P, R); s = dict(dark=beard(V) * .9, red=np.zeros(len(V)), oil=np.zeros(len(V)), line=np.zeros(len(V))); nose = V[f.group['nose_region'] > .5]; tip = nose[nose[:, 0].argmax()]
    s['red'] +=   .35 * np.exp(-(np.linalg.norm(V - tip, axis=1) / .018) ** 2) + .45 * (f.group['ears'] > .5) + .75 * np.minimum(1, np.maximum(f.group['upper_lip_region'] * (f.group['upper_lip'] > .3), f.group['lower_lip_region'] * (f.group['lower_lip'] > .3))); s['oil'] += np.exp(-(np.linalg.norm(V - tip, axis=1) / .02) ** 2) + .8 * f.group['forehead_region']
    for q in ('left', 'right'): s['dark'] += .22 * np.exp(-((np.linalg.norm(V - L.eye[q] - [.012, 0, -.012], axis=1)) / .012) ** 2)
    for n in f.names:      # knuckles
        if '_hand_' in n and n[-1] in '23': d = np.linalg.norm(V - f.J[f.id[n]], axis=1); s['red'] += .7 * np.exp(-(d / .010) ** 2)
        if n[-7:] in ('index_4', 'iddle_4', '_ring_4', 'pinky_4', 'thumb_4'): s['red'] += .5 * np.exp(-(np.linalg.norm(V - f.J[f.id[n]], axis=1) / .012) ** 2)
    out['marks'] = s; out['lash'] = lashes(f, L); return out
def lashes(f, L, seed=3):
    """strands on the edges of the lids, on the standing figure -> strands, thickness, for each the two edge points it stands between and how far"""
    rng = np.random.default_rng(seed); P, T = [], []; R = rims(f, L); V = f.V
    for q, g in (('left', 1), ('right', -1)):
        for part, cnt, ln, upw in ((0, 130, .0088, 1), (1, 60, .0050, -1)):
            i = np.r_[R[q][2], R[q][part], R[q][3]]; X = V[i]; c = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; u = np.sort(rng.uniform(.06, .985, cnt)) * c[-1]; r = np.stack([np.interp(u, c, X[:, k]) for k in range(3)], 1); s_ = u / c[-1]; out = np.stack([np.full(cnt, 1.), g * (-.35 + 1.15 * s_), np.full(cnt, -.12 * upw)], 1) + rng.normal(0, .10, (cnt, 3)); out = unit(out); l = ln * (.55 + .55 * np.sin(np.clip(s_ * 1.1, 0, 1) * 2.6)) * rng.uniform(.75, 1.1, cnt); k = np.linspace(0, 1, 6)[None, :, None]; up = np.array([0, 0, 1.]) * upw; S = r[:, None] + out[:, None] * l[:, None, None] * k + up * (l[:, None, None] * .55 * k ** 2.2) + np.array([.0004, 0, 0]); P.append(S); T.append(np.full(cnt, .000058))
    return np.vstack(P), np.concatenate(T)
def bind(f, P):      # strands -> what they stand on, to be carried along
    r = P[:, 0]; i = cKDTree(f.V).query(r, k=3)[1]; return i
def carry(f, P, i, V, Nr, Np):
    """strands P (made on the standing figure f.V) moved with the skin to V"""
    a, b, c = i.T; 
    def fr(X): e = unit(X[b] - X[a]); n = unit(np.cross(e, X[c] - X[a])); return np.stack([e, n, np.cross(e, n)], 2)
    A, B = fr(f.V), fr(V); M = np.einsum('nij,nkj->nik', B, A); return np.einsum('nij,nkj->nki', M, P - f.V[a][:, None]) + V[a][:, None]
