"""The baby, a few weeks old, asleep: a head made small and round out of GNM's, a knitted cap, and the blanket pressed by the hands that hold it."""
import numpy as np, sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cast import *; import fabric
SCALE = .655
def head():
    """-> points (metres, the eyes' middle at 0, x where the face looks, z up to the crown), squares of the skin, cap points, cap squares, what lies where"""
    f = Folk(face=[0, .6, 0, 0, 0, .8]); L = Look(f); q = f.V.copy(); f.face(lids(f, L) + solve(f, ['lower_face'], [int(np.where(f.group['lower_lip'] > .5)[0][0])], [[0, 0, 0]], (), 1.)); V = f.V.copy(); f.V = q; N = normals(V, f.F); c = np.array([L.ex, 0, L.ez]); P = V - c
    nose = np.clip(f.group['nose_region'], 0, 1); nb = P[(nose > .5)].mean(0); low = np.clip(-P[:, 2], 0, None); P[:, 2] += low * .30; up = sm(P[:, 2], .0, .06); P[:, 2] += up * .010; P[:, 0] += .010 * sm(P[:, 2], .02, .06) * sm(P[:, 0], -.09, -.02); P[:, 1] *= 1 + .07 * sm(P[:, 2], -.02, .05) - .03 * sm(-P[:, 2], .02, .07); k = sm(nose, 0, 1)[:, None]; P += k * (np.array([nb[0] - .014, 0, nb[2] * .7 + .004]) - P) * [.42, .22, .22]
    for g in (1, -1): d = np.linalg.norm(P - [-.012, .040 * g, -.034], axis=1); P += N * (.0085 * np.exp(-(d / .026) ** 2))[:, None]      # cheeks
    d = np.linalg.norm(P - [-.0, 0, -.074], axis=1); P += N * (.004 * np.exp(-(d / .022) ** 2))[:, None]; jaw = sm(-P[:, 2], .04, .08) * (P[:, 0] > -.06); P[:, 0] -= .006 * jaw; use = f.skin & (f.group['head'] > .3) & (P[:, 2] > -.13); F = f.F[use[f.F].all(1)]; N = normals(P, f.F)
    y = np.abs(P[:, 1]); line = .034 - .55 * np.clip(-P[:, 0] + .0, 0, .055) - .15 * np.clip(-P[:, 0] - .055, 0, .1); on = f.skin & (f.group['ears'] < .5) & (P[:, 2] > line); CF = f.F[on[f.F].all(1)]; C = P + N * .0065 + np.array([0, 0, 1.]) * (.010 * sm(P[:, 2], .07, .125))[:, None]; m = dict(dark=.25 * np.exp(-((np.abs(P[:, 2]) / .006) ** 2)) * (P[:, 0] > -.02), red=.9 * np.exp(-(np.minimum(np.linalg.norm(P - [-.012, .040, -.030], axis=1), np.linalg.norm(P - [-.012, -.040, -.030], axis=1)) / .02) ** 2) + .7 * np.minimum(1, np.maximum(f.group['upper_lip'], f.group['lower_lip'])) + .4 * nose, oil=.3 * nose, line=0 * y); L2 = lashes(f, L)
    return P * SCALE, F, C * SCALE, CF, m, f
def place(P, at=(.232, .205, .845), up=(-.10, 1, .12), look=(.22, -.05, 1)):
    M = frame(look, up); M = np.stack([M[:, 0], np.cross(M[:, 1], M[:, 0]), M[:, 1]], 1); return P @ M.T + np.array(at)
def held(K, out):
    """the blanket round the child, dented by Kaji's hands and arms"""
    import math; W = np.load(os.environ.get('WRAP', '/tmp/wrap.npz')); R = lambda a, ax: about({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[ax], a); H = R(82, 'z') @ R(-6, 'y') @ R(-30, 'x'); from bench_act import BABY; T = lambda v: v @ H.T + BABY; B = T(W['B'] * [1, .90, .90]); BN = fabric.normals(B, W['BF']); ax = B.reshape(160, 160, 3).mean(1); o = B - np.repeat(ax, 160, 0); BN *= np.sign((BN * o).sum()); Vs = [K.pose(t)[0][K.keep] for t in (0., .7, 1.4)]; m = np.full(len(K.f.V), -1); m[K.keep] = np.arange(len(K.keep)); arm = np.maximum.reduce([K.f.group[g][K.keep] for g in ('left_hand', 'right_hand', 'left_forearm', 'right_forearm')]) > .3
    c = fabric.Cloth(T(W['V']), W['F'], loose=1.02, bend=.35, press=.5, thick=.0032); F = m[K.F]; N0 = fabric.normals(Vs[0], F)
    for n in range(110): g = .0035 * min(1, n / 50) - .03 * max(0, 1 - n / 50); Q = np.vstack([B, Vs[0][arm] + N0[arm] * g]); c.step(1 / 160, (Q, np.vstack([BN, N0[arm]])), gap=.003, rub=.25, pull=4, its=9, n=n)
    np.savez(out, V=c.P, F=W['F'], Q=W['Q'], A=W['A'])
if __name__ == '__main__': from bench_act import Kaji; held(Kaji(), sys.argv[1])
