"""What Kaji does on the bench, picture by picture (24 a second, 8.8 s): python3 bench_act.py <out.npz>. Also gives dress.py the body it dresses."""
import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cast import *
LEN = 8.8; FPS = 24; SEAT = np.array([-.015, 0, .575]); BIK = np.array([.66, 1.10, 0]); BABY = np.array([.245, .015, .800])
def ease(t, a, b): return float(sm(t, a, b))
class Kaji:
    def __init__(s):
        s.f = f = Folk(face=np.load(HERE + '/faces/kaji.npy'), body=[-.45, -2.0]); s.L = Look(f); s.wrist = f.wrist; q = f.V.copy(); f.face(lids(f, s.L)); s.shut = f.V - q; f.V = q; V, L = f.V, s.L; e = np.zeros(383)      # sorrow: the inner ends of the brows up and together, the corners of the mouth down
        near = lambda p: int(np.where(f.skin)[0][np.linalg.norm(V[f.skin] - p, axis=1).argmin()]); up, mv = [], []
        for g in (1, -1): up += [near([L.ex + .02, .016 * g, L.ez + .020]), near([L.ex + .015, .036 * g, L.ez + .022])]; mv += [[.0005, -.0014 * g, .0034], [0, 0, -.0008]]
        lip = np.where(f.group['lower_lip'] > .5)[0]; cor = [int(np.where(f.skin & (f.group['lower_lip_region'] + f.group['upper_lip_region'] > .5))[0][(g * V[f.skin & (f.group['lower_lip_region'] + f.group['upper_lip_region'] > .5)][:, 1]).argmax()]) for g in (1, -1)]; up += cor; mv += [[-.0005, 0, -.0022]] * 2; f.face(solve(f, ['left_eye', 'right_eye', 'lower_face'], up, mv, (), .5)); s.sad = f.V - q; f.V = q; ei = f.group['eyes'] > .5; s.shut[ei] = 0; s.sad[ei] = 0
        inner = (f.group['eyes'] > .5) | (f.group['teeth'] > .5) | (f.group['gums'] > .5) | (f.group['tongue'] > .5); s.F = f.F[~inner[f.F].any(1)]; s.keep = np.unique(s.F); s.n = int(LEN * FPS)
    def gaze(s, t):      # head: turned left, down (degrees); eyes: a point in the world; lids: how far down
        up = ease(t, .3, 1.1) * (1 - ease(t, 5.0, 6.0)); look2 = ease(t, 6.75, 7.5) * (1 - ease(t, 7.85, 8.75)); yaw = 5 + 33 * up + 32 * look2; down = 32 - 44 * up - 41 * look2; yaw += .8 * np.sin(t * 1.7) + .4 * np.sin(t * 3.1); down += .6 * np.sin(t * 1.3 + 1) - 2.5 * np.exp(-((t - 4.4) / .25) ** 2)
        eu = ease(t, .22, .55) * (1 - ease(t, 4.85, 5.1)); e2 = ease(t, 6.95, 7.4) * (1 - ease(t, 7.95, 8.15)); a = max(eu, e2); far = np.array([1.02 - .9 * ease(t, 6.8, 8.2), 1.02 + 1.3 * ease(t, 6.8, 8.2), 1.40]); at = far * a + (BABY + [-.02, .17, .06]) * (1 - a); lid = .06 + .42 * (1 - a) + .03 * np.sin(t * .9)
        for b, w in ((.42, .16), (3.95, .17), (4.95, .22), (6.75, .17), (8.08, .24)): lid = max(lid, min(1, 1.15 * np.exp(-((t - b) / (w * .42)) ** 2)))
        return yaw, down, at, lid
    def lift(s, t): return .004 * np.sin(t * 2 * np.pi / 3.6) + .010 * np.exp(-((t - 5.6) / .5) ** 2)      # the arms, and the child with them, rise with his breath
    def pose(s, t, still=False):
        f = s.f; br = 0 if still else np.sin(t * 2 * np.pi / 3.6); G = {}; ry = lambda a: about((0, 1, 0), a); rz = lambda a: about((0, 0, 1), a); f.root = SEAT - f.J[0]; yaw, down, at, lid = s.gaze(t); up = 1 - down / 32; sigh = 0 if still else np.exp(-((t - 5.6) / .5) ** 2); b = 15 - 3.5 * up - .8 * br - 1.5 * sigh
        G['hips'] = ry(-8); G['spine_1'] = ry(b * .2); G['spine_2'] = rz(2) @ ry(b * .7); G['spine_3'] = rz(3 * up) @ ry(b + 3); G['neck'] = rz(yaw * .35) @ ry(b + 8 + down * .35); G['head'] = rz(yaw) @ ry(down + 6)
        lift = 0 if still else s.lift(t); G['left_shoulder'] = G['spine_3'] @ about((1, 0, 0), 3 + 1.2 * br) @ rz(-10); G['right_shoulder'] = G['spine_3'] @ about((1, 0, 0), -3 - 1.2 * br) @ rz(10)
        f.leg(G, 'left', (.43, .155, .085), (1, .16, .75), (1, .12, 0)); f.leg(G, 'right', (.40, -.15, .085), (1, -.16, .75), (1, -.14, 0)); c = BABY + [0, 0, lift]; pat = 0 if still else .5 + .5 * np.sin(t * 2.3)
        f.arm(G, 'left', c + [.050, .035, -.112], (-.35, 1, -.75), ((.16, -1, .02), (.45, .10, -.85))); f.arm(G, 'right', c + [-.020, -.190, .120], (-.5, -1, -.45), ((.42, .90, -.10 - .015 * pat), (.10, .10, 1)))
        f.fingers(G, 'left', [(14, 22, 14), (14, 22, 15), (15, 23, 16), (17, 24, 17)], 3, (4, 5, 10, 0)); q = 2.5 * pat; f.fingers(G, 'right', [(16 + q, 15, 8), (17 + q, 16, 9), (19 + q, 17, 10), (20 + q, 19, 11)], 3, (4, 6, 8, 0))
        H = G['head']; e0 = {}
        for sd in ('left', 'right'): p = f.at_joint(G, sd + '_eye'); d = H.T @ unit(at - p); ya, pi = np.degrees(np.arctan2(d[1], d[0])), np.degrees(np.arcsin(d[2])); G[sd + '_eye'] = H @ rz(np.clip(ya, -24, 24)) @ ry(-np.clip(pi, -34, 4)); e0[sd] = pi
        lid = min(1, max(lid, .10 - min(0, np.mean(list(e0.values()))) / 60)) if not still else 0; base = f.base; s.last = s.shut * lid + s.sad * (0 if still else 1.2 + .25 * sigh); f.V = base + s.last; V = f.pose(G, f.root); f.V = base; return V, G
    def stand(s): return s.f.base[:]
    def at(s, i): return s.pose(min(s.n - 1, i) / FPS)[0]
    def way(s, u):
        """from standing to sitting: every turn a share of the way"""
        f = s.f; _, G = s.pose(0); H = {}
        for n, M in G.items(): p = f.par[f.id[n]]
        L = {n: (G[f.names[f.par[f.id[n]]]].T if f.par[f.id[n]] >= 0 and f.names[f.par[f.id[n]]] in G else np.eye(3)) @ M for n, M in G.items()}
        for n in f.names:
            if n not in L: continue
            q = quat(L[n]); q = q if q[0] >= 0 else -q; a = 2 * np.degrees(np.arccos(np.clip(q[0], -1, 1))); R = about(q[1:], a * u) if a > 1e-3 else np.eye(3); p = f.par[f.id[n]]; H[n] = (H.get(f.names[p], np.eye(3)) if p >= 0 else np.eye(3)) @ R
        return f.pose(H, f.root * u)
if __name__ == '__main__':
    K = Kaji(); V = np.array([K.at(i) for i in range(K.n)], np.float32); np.savez(sys.argv[1], V=V); print(V.shape)
