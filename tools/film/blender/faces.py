"""Faces after the portraits in story/faces: marks read off each drawing (its own 288 x 288 pixels, the person's right side is on the left), and the GNM face whose marks fall there when it is turned the same way. What the drawing's face is doing (a smile, a frown) goes into the expression, not into the person.
python3 faces.py  -> faces/<name>.npy"""
import numpy as np, sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from gnm import *; from fabric import normals
# eye: outer, inner of his right, inner, outer of his left; the lids top and bottom; nose tip, wings, base; mouth right, left, upper, lower; chin; brows: right inner, outer, left inner, outer; then the outline at the mouth, the eyes, the jaw
N = 'eRo eRi eLi eLo lidRt lidRb lidLt lidLb tip aR aL nb mR mL ul ll chin bRi bRo bLi bLo cMR cML cER cEL cJR cJL'.split()
M = dict(
 bikram=[(121, 97.5), (150, 92), (174, 92), (198, 92), (136, 90), (136, 98.5), (185, 88), (185, 95), (168.6, 114), (148, 117), (184, 116), (167, 127), (138.5, 146), (191.7, 141), (169, 139), (169, 147), (170, 183), (152, 73), (114.6, 88), (172, 72), (200.5, 79), (97, 146), (210, 146), (98, 91), (208.5, 91), (108, 167.5), (201, 167.5)],
 hari=[(112, 110.5), (139.5, 114.5), (162.5, 116.7), (187, 117.5), (125, 104.6), (125, 114.5), (173, 111), (173, 120), (151, 136), (134, 138), (164, 139.7), (150, 146.8), (115.5, 149.4), (170.4, 161.3), (145.6, 154), (149, 165), (145.6, 200), (146.5, 103.4), (106, 98), (162, 104), (194, 109.6), (89, 166), (188, 166), (86, 113), (197, 115), (105, 182), (175, 182)],
 kriti=[(113, 84), (139.7, 92), (163.6, 97), (190, 102.6), (129, 79.6), (129, 92), (176, 91), (176, 102), (148.5, 112), (131.7, 114), (161, 118.5), (147, 122), (116.7, 130), (165.7, 141.6), (143, 131), (136, 152), (139.7, 178), (147.7, 76), (112, 74), (165.7, 78), (197, 93.7), (94.5, 136), (192, 147), (97, 88), (200.8, 104), (108, 157.5), (182, 159)],
 nirmala=[(111.7, 98), (135, 98), (158.6, 99), (180, 98), (123, 91.6), (123, 100), (168, 91.6), (168, 100), (145, 118.5), (130, 122), (160, 122), (145, 129), (123, 140.7), (167.5, 140), (145, 137.5), (145, 146), (145, 171), (138, 85), (107, 88.4), (152, 85), (184, 88.4), (98, 138), (192, 138), (98, 95.5), (192, 95.5), (109, 157.5), (179, 157.5)],
 phulmaya=[(84.5, 107), (107.5, 113), (133, 116.8), (160.7, 118.5), (98.7, 102.6), (98.7, 115), (149, 109.7), (149, 120.7), (111, 136), (99.6, 140), (129, 141.6), (111, 148), (92.5, 159), (135, 166), (106, 158), (111, 170), (108, 197), (110, 102), (84.5, 92), (125, 102.6), (167, 108), (77, 160), (np.nan, 0), (77, 112), (np.nan, 0), (86, 182), (170, 178)],
 riya=[(104, 109), (131.7, 113.5), (157.4, 116), (185.4, 118), (120, 103), (120, 114), (169.8, 109.6), (169.8, 120.6), (142, 140), (128, 142.7), (158, 144.5), (142, 149.4), (115, 157.8), (163.6, 163), (139.7, 159.5), (140.6, 172), (138, 198.5), (139.7, 90.5), (100.7, 97.6), (157, 90.5), (189, 106.4), (87.4, 155), (191, 158.7), (88, 111), (198, 114), (100.7, 181.7), (176.9, 183.4)])
T = {'eLo': (420, 597), 'eLi': (528, 603), 'eRi': (675, 603), 'eRo': (782, 597), 'lidLt': (475, 574), 'lidRt': (728, 574), 'lidLb': (475, 604), 'lidRb': (728, 604), 'tip': (600, 752), 'aL': (528, 745), 'aR': (675, 745), 'nb': (600, 787), 'mL': (505, 877), 'mR': (697, 877), 'ul': (600, 828), 'll': (600, 900), 'chin': (600, 1035), 'bLi': (530, 535), 'bRi': (670, 535), 'bLo': (420, 515), 'bRo': (780, 515)}
def fit(name, lam=None):
    lam = lam or (9. if name in ('kriti', 'riya') else 3.5)      # (young faces: nearer to the even one)
    f = Folk(); D = Folk.D; V = f.V; ex = np.where(f.skin & (f.group['head'] > .5))[0]; Nn = normals(V, f.F)
    def near(px, py): y = (px - 600) * .00025; z = 1.60 - (py - 600) * .00025; k = ex[Nn[ex, 0] > .05]; d = (V[k, 1] - y) ** 2 + (V[k, 2] - z) ** 2; q = k[d < d.min() + 4e-6]; return q[np.argmax(V[q, 0])]
    # (T was read from a picture of the standing head seen from the front: its left is the person's right)
    pts = {n: near(*T[{'eRo': 'eLo', 'eRi': 'eLi', 'eLi': 'eRi', 'eLo': 'eRo', 'lidRt': 'lidLt', 'lidRb': 'lidLb', 'lidLt': 'lidRt', 'lidLb': 'lidRb', 'aR': 'aL', 'aL': 'aR', 'mR': 'mL', 'mL': 'mR', 'bRi': 'bLi', 'bRo': 'bLo', 'bLi': 'bRi', 'bLo': 'bRo'}.get(n, n)]) for n in N[:21]}
    B = D['vertex_identity_basis'][161:261][:, :, SW]; pick = [i for i, n in enumerate(f.enames)]; E = D['expression_basis'][:, :, SW]; m = M[name]; P0 = np.array(m, float) * [1, -1]; m = m[:21] if np.isnan(P0).any() else m; P = np.array(m, float) * [1, -1]; n = len(P); w = np.ones(n); w[4:8] = .35; w[0:4] = .9; w[16] = 1.2; w[17:21] = .7; b = np.zeros(100); e = np.zeros(len(pick)); R = np.eye(3); hz = {21: 880, 22: 880, 23: 600, 24: 600, 25: 975, 26: 975}
    for it in range(14):
        v = [pts[N[i]] for i in range(min(n, 21))]; X_ = V + np.tensordot(b, B, 1) * 1.
        for i in range(21, n):      # the outline: whichever point stands out furthest at that height, as the head is turned
            z = 1.60 - (hz[i] - 600) * .00025; k = ex[np.abs(V[ex, 2] - z) < .005]; k = k[f.group['ears'][k] < .3]; q = X_[k] @ R.T; v.append(k[np.argmin(q[:, 1])] if i % 2 else k[np.argmax(q[:, 1])])
        v = np.array(v); X = V[v] + np.tensordot(b, B[:, v], 1) + np.tensordot(e, E[pick][:, v], 1); c = X.mean(0); Y = X - c
        # how it is turned: seen from the front the person's right is on the left: picture x = +y(left) of the head... mirrored to -y
        q = P - (P * w[:, None]).sum(0) / w.sum(); A = Y - (Y * w[:, None]).sum(0) / w.sum(); G = np.linalg.lstsq(A * w[:, None], q * w[:, None], rcond=None)[0].T; s = (np.linalg.norm(G[0]) + np.linalg.norm(G[1])) / 2; r1 = unit(G[0]); r2 = G[1] - r1 * (G[1] @ r1); r2 = unit(r2); R = np.stack([np.cross(r1, r2), r1, r2])
        S2 = R[1:]; tgt = q / s; r = tgt - A @ S2.T; Bi = np.einsum('ij,knj->kni', S2, B[:, v]); Ei = np.einsum('ij,knj->kni', S2, E[pick][:, v]); J = np.concatenate([Bi, Ei]); W = w[None, :, None]; J = J - (J * W).sum(1, keepdims=True) / w.sum(); L = (J * W).reshape(len(J), -1).T * 1000; y = ((tgt - (A - np.tensordot(b, Bb := np.einsum('knj->knj', B[:, v]), 1) + 0 * A) @ S2.T) * w[:, None]) if False else None
        cur = np.r_[b, e]; res = (r * w[:, None]).ravel() * 1000 + L @ cur; reg = np.r_[np.full(100, lam), np.full(len(e), 2.5)]; new = np.linalg.solve(L.T @ L + np.diag(reg), L.T @ res); b, e = new[:100], new[100:]
    er = np.abs((L @ np.r_[b, e] - res)).mean(); print(name, 'mm off', er.round(2), 'largest', np.abs(b).max().round(2), 'yaw', np.degrees(np.arctan2(-R[1, 0], R[1, 1])).round(1)); return dict(b=b, R=R, v=v[:21], px=P0, scale=s, expr=np.tensordot(e, E[pick][:, v[:21]], 1) @ S2.T)
PAIR = [('aR', 'aL'), ('mR', 'mL'), ('cMR', 'cML'), ('cER', 'cEL'), ('cJR', 'cJL')]
def match(f, d, share=.85, eye=.85, long=None, times=5, say=None, sig=.026):
    """the finished head pushed until its marks lie where the drawing has them (share: how much of the way), the same on either side. long: from the eyes to the chin, metres"""
    I = {n: i for i, n in enumerate(N)}; R, v, px = d['R'], d['v'], d['px'].copy(); S2 = R[1:]; ec = lambda P: np.mean([P[I[n]] for n in ('eRo', 'eRi', 'eLi', 'eLo')], 0); J = f.J; el, er = f.id['left_eye'], f.id['right_eye']; ez = J[el, 2]; X0 = f.V[v]; now = np.linalg.norm((X0[I['chin']] - ec(X0)) @ S2.T); T = (px - ec(px)) ; mm = (long or now) / np.linalg.norm(T[I['chin']]); T = T * mm; T[:21] -= d['expr'] - ec(d['expr']); ok = ~np.isnan(px[:, 0]); base = f.V.copy(); out = {}; ex = np.where(f.skin & (f.group['head'] > .5) & (f.group['ears'] < .2))[0]
    # the eyes first: how wide, how open, how they slant, where
    q = lambda P, a, b: P[I[b]] - P[I[a]]; F2 = X0 @ S2.T; import cast; Lk = cast.Look(f); rm = cast.rims(f, Lk); real = np.mean([np.linalg.norm(f.V[r[3]] - f.V[r[2]]) for r in rm.values()]); wide = np.mean([np.linalg.norm(q(T, 'eRo', 'eRi')), np.linalg.norm(q(T, 'eLi', 'eLo'))]) / real; sl = lambda P: np.degrees(np.arctan2(*q(P, 'eLi', 'eLo')[::-1])) - np.degrees(np.arctan2(*(q(P, 'eRo', 'eRi') * [1, 1])[::-1])); tilt = (sl(T) - sl(F2)) / 2; apart = lambda P: np.linalg.norm((P[I['eLo']] + P[I['eLi']] - P[I['eRo']] - P[I['eRi']]) / 2); gap = apart(T) / apart(F2); big = 1 + np.clip(wide - 1, -.1, .4) * eye; tilt = np.clip(tilt, -9, 9) * .5
    if say: print(say, 'eye mm', (real * 1000).round(1), 'wider', wide.round(2), 'slant', tilt.round(1), 'apart', gap.round(2), 'mm from eye to chin', (now * 1000).round(1))
    dy = J[el, 1] * (gap - 1) * share; r0 = {q_: np.linalg.norm(f.V - J[i], axis=1) for q_, i in (('l', el), ('r', er))}
    for q_, i, g in (('l', el, 1), ('r', er, -1)): c = J[i].copy(); k = np.exp(-(r0[q_] / .026) ** 4)[:, None]; an = np.radians(tilt * g) * k; D = (f.V - c) * np.c_[1 + (big - 1) * k * np.exp(-(r0[q_] / .0185) ** 8)[:, None], 1 + (big - 1) * k, 1 + (big - 1) * k]; cs, sn = np.cos(an[:, 0]), np.sin(an[:, 0]); f.V = c + np.c_[D[:, 0], D[:, 1] * cs - D[:, 2] * sn, D[:, 1] * sn + D[:, 2] * cs] + np.array([0, g * dy, 0]) * np.exp(-(r0[q_] / .030) ** 4)[:, None]; J[i, 1] += g * dy
    # then the rest
    rigid = np.maximum(1 - sm(r0['l'], .019, .028), 1 - sm(r0['r'], .019, .028))[:, None]; hx = J[f.id['head'], 0]; still = np.array([[hx, g * .072, ez - .01] for g in (1, -1)] + [[hx + .09, 0, ez + .080], [hx, 0, ez + .115], [hx + .03, .035, ez - .175], [hx + .03, -.035, ez - .175], [J[el, 0] + .02, .032, ez], [J[el, 0] + .02, -.032, ez], [J[el, 0] + .02, 0, ez + .02]])
    for it in range(times):
        c0 = ec(f.V[v]); mv = {}; P2 = (f.V[ex] - c0) @ S2.T
        for n in ('tip', 'aR', 'aL', 'nb', 'mR', 'mL', 'ul', 'll', 'chin'): x = f.V[v[I[n]]]; e = T[I[n]] - (x - c0) @ S2.T; mv[n] = (x, e @ S2)
        for i in range(21, len(px)):
            if not ok[i]: continue
            k = np.where((np.abs(P2[:, 1] - T[i, 1]) < .005) & (f.V[ex, 0] > hx + (.028 if i > 24 else .012)))[0]; b = k[np.argmin(P2[k, 0]) if i % 2 else np.argmax(P2[k, 0])]; mv[N[i]] = (f.V[ex[b]], np.array([T[i, 0] - P2[b, 0], 0]) @ S2)
        A, D, er_ = [], [], []
        for a, b in PAIR:
            H = [mv[n][1] * [1, s_, 1] for n, s_ in ((a, -1), (b, 1)) if n in mv]; Q = [mv[n][0] * [1, s_, 1] for n, s_ in ((a, -1), (b, 1)) if n in mv]
            if H: m, p = np.mean(H, 0), np.mean(Q, 0); m[0] = 0; m = m * [1, 1, a in ('aR', 'mR')]; A += [p, p * [1, -1, 1]]; D += [m, m * [1, -1, 1]]; er_.append(abs(m[1]))
        for n in ('tip', 'nb', 'ul', 'll', 'chin'): p, m = mv[n]; A.append(p * [1, 0, 1]); D.append(m * [0, 0, 1]); er_.append(abs(m[2]))
        A, D = np.vstack([A, still]), np.vstack([D, still * 0]); K = lambda X: np.exp(-((X[:, None] - A[None]) ** 2).sum(-1) / sig ** 2); W = np.linalg.solve(K(A) + .10 * np.eye(len(A)), D); on = f.V[:, 2] > ez - .20; g = np.zeros_like(f.V); g[on] = (K(f.V[on]) @ W) * sm(f.V[on, 2], ez - .195, ez - .13)[:, None]; f.V = f.V + g * (1 - rigid); say and it in (0, times - 1) and print('   off by', np.round(np.array(er_) * 1000, 1))
    f.V = base + (f.V - base) * share + (1 - share) * rigid * (f.V - base) ; return big
if __name__ == '__main__':
    H = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'faces')
    
    for n in (sys.argv[1:] or M):
        np.savez(f'{H}/{n}.npz', **fit(n))
