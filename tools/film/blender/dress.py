"""Dresses the people of a shot and lets their clothes move: python3 dress.py <out.npz> [pictures]      (no pictures drawn here: bench_people.py takes the points)
A body gives: at(i) -> points at picture i (or 'stand', 'u' on the way down), its squares, its size. BODY=old: the figure of the first films, only to try the clothes on."""
import sys, os, time, json, numpy as np; here = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [here, here + '/../people']; from tailor import *
class Old:
    PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
    def __init__(s, who='kaji', poses='/tmp/pose.json'):
        from skin import Person, REST; s.R = REST; s.p = Person(f'{here}/../people/bin/{who}.bin'); _, s.ix, same = np.unique(np.round(s.p.P * 4000).astype(int), axis=0, return_index=True, return_inverse=True); F = same.ravel()[s.p.T]; s.F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; s.rest = np.concatenate([REST, np.tile([0, 0, 0, 1.], (17, 1))], 1); s.poses = np.array(json.load(open(poses))).reshape(-1, 17, 7); s.wrist = .455
    def pts(s, b): return s.p.at(b.ravel())[s.ix].astype(float)
    def stand(s): return s.pts(s.rest)
    def at(s, i): return s.pts(s.poses[min(len(s.poses) - 1, i)])
    def way(s, u):
        A, B = s.rest, s.poses[0]; Q = A[:, 3:] * (1 - u) + B[:, 3:] * np.sign((A[:, 3:] * B[:, 3:]).sum(1, keepdims=True)) * u; Q /= np.linalg.norm(Q, axis=1, keepdims=True); O = np.zeros((17, 3)); O[0] = s.R[0] * (1 - u) + B[0, :3] * u
        def rot(q, v): t = 2 * np.cross(q[:3], v); return v + q[3] * t + np.cross(q[:3], t)
        for i in range(1, 17): O[i] = O[s.PAR[i]] + rot(Q[s.PAR[i]], s.R[i] - s.R[s.PAR[i]])
        return s.pts(np.concatenate([O, Q], 1))
class New:
    def __init__(s):
        from bench_act import Kaji; s.K = K = Kaji(); m = np.full(len(K.f.V), -1); m[K.keep] = np.arange(len(K.keep)); s.F = m[K.F]; s.k = K.keep; h = K.f.J[K.f.id['left_hand']]; s.wrist, s.wz = h[1], h[2]; s.poses = range(K.n)
    def stand(s): return s.K.stand()[s.k]
    def at(s, i): return s.K.at(i)[s.k]
    def way(s, u): return s.K.way(u)[s.k]
sm = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
def plane(p, n, test=lambda c: True): p, n = np.array(p), np.array(n, float); return lambda c: ((c - p) @ n > 0) & test(c)
def jacket(B, vox=.0066):
    """a field jacket: wide in the body, a high collar open at the front, cuffs drawn in"""
    V = B.stand(); w, wz = B.wrist, B.wz; ay = lambda c: np.abs(c[:, 1]); neck = 1.462; keep = lambda P: (P[:, 2] > .78) & (P[:, 2] < neck + .02 - .10 * np.clip(P[:, 0], 0, .2)) & (ay(P) < w + .05) & ~((ay(P) < .27) & (P[:, 2] < .80)); lo, G, D = field(V, B.F, keep, vox, 1.4); g = G.reshape(-1, 3); y = np.abs(g[:, 1])
    ease = .011 + .012 * sm(g[:, 2], 1.28, 1.05) * (y < .24) + .010 * sm(y, .18, .30) * (1 - sm(y, .42, .50)) + .014 * sm(g[:, 2], 1.39, 1.45) * (y < .12); P, F = nets(lo, D - ease.reshape(D.shape), vox); dn = np.array([0, .72, -.69])
    return cut(P, F, [plane((0, 0, .82), (0, 0, -1), lambda c: ay(c) < .30), plane((0, 0, neck), (.22, 0, 1), lambda c: ay(c) < .14), plane((0, w, wz), dn, lambda c: c[:, 1] > .3), plane((0, -w, wz), dn * [1, -1, 1], lambda c: c[:, 1] < -.3), lambda c: (ay(c) < .0045) & (c[:, 0] > 0) & (c[:, 2] > 1.27)])
def trousers(B, vox=.0080):
    V = B.stand(); keep = lambda P: (P[:, 2] > .05) & (P[:, 2] < 1.02) & (np.abs(P[:, 1]) < .24); lo, G, D = field(V, B.F, keep, vox, 1.4); g = G.reshape(-1, 3); ease = .010 + .012 * sm(g[:, 2], .75, .30); P, F = nets(lo, D - ease.reshape(D.shape), vox); return cut(P, F, [plane((0, 0, .97), (0, 0, 1)), plane((0, 0, .10), (0, 0, -1))])
def follow(P0, B, V0):      # a piece of clothing pinned where it is worn: its points kept to the body's nearest ones
    from scipy.spatial import cKDTree; i = cKDTree(V0).query(P0, k=1)[1]; return i, P0 - V0[i]
def run(B, piece, name, frames, loose, bend, thick, under=(), t_in=1.1, settle=.7, sub=7, pin=None, **k):
    """under: what is worn beneath (lists of points per moment, squares)"""
    P, F, edge = piece; t0 = time.time(); w = np.ones(len(P)); V0 = B.stand(); pins = None
    if pin is not None: q = np.nonzero(pin(P))[0]; w[q] = 0; ni, off = follow(P[q], B, V0)
    c = Cloth(P, F, loose=loose(P) if callable(loose) else loose, bend=bend, press=.45, thick=thick, w=w); n = 0; dt = 1 / 24 / sub; track = []; into = int(t_in * 24); calm = int(settle * 24); last = None
    for f in range(into + calm + frames):
        A = B.way(sm(f / into, 0, 1)) if f < into else B.at(0) if f < into + calm else B.at(f - into - calm); last = A if last is None else last
        for q_ in range(sub):
            m = (q_ + 1) / sub; Q = last * (1 - m) + A * m; QF = [(Q, normals(Q, B.F))]
            for tr, tf in under: a, b = tr[max(0, f - 1)], tr[f]; R = a * (1 - m) + b * m; QF.append((R, normals(R, tf)))
            body = (np.vstack([x[0] for x in QF]), np.vstack([x[1] for x in QF])); p = None if pin is None else (q, Q[ni] + off); c.step(dt, body, n=n, pins=p, **k); n += 1
        last = A; track.append(c.P.astype(np.float32).copy())
    print(name, len(P), 'points', round(time.time() - t0, 1), 's', flush=True); return track, F, edge, into + calm
if __name__ == '__main__':
    B = Old() if os.environ.get('BODY') == 'old' else New(); fr = int(sys.argv[2]) if len(sys.argv) > 2 else len(B.poses); out = {}
    tr, tf, te, skip = run(B, trousers(B), 'trousers', fr, 1.03, .16, .005, pin=lambda P: P[:, 2] > .945, gap=.004, rub=.25, its=10)
    cuffs = lambda P: np.where(np.abs(P[:, 1]) > B.wrist - .045, .86, np.where((P[:, 2] < .85) & (np.abs(P[:, 1]) < .28), .97, 1.05)); jk, jf, je, _ = run(B, jacket(B), 'jacket', fr, cuffs, .20, .005, under=[(tr, tf)], gap=.0035, rub=.22, its=11)
    np.savez(sys.argv[1], jacket=np.array(jk[skip:]), jf=jf, je=je, jr=jacket(B)[0], trousers=np.array(tr[skip:]), tf=tf)
