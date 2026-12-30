"""What tools/film/perform.js wrote down about a film, and ways to stand with a camera in it. No Blender here."""
import json, math, os, numpy as np
S3 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); BN = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
def qm(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
class Act:
    """one film's performance; everything in metres from `origin` (x, y, z as in the game's world)"""
    def __init__(s, folder, film, origin=None):
        import gzip; op = lambda n: gzip.open(n + '.gz') if os.path.exists(n + '.gz') else open(n, 'rb'); s.J = J = json.load(op(f'{folder}/{film}.act.json')); s.B = np.frombuffer(op(f'{folder}/{film}.act.bin').read(), np.float32); s.n, s.t0 = J['n'], J['from']; s.o = np.array(origin if origin is not None else J.get('origin', J['cams'][0]['p']), float); s.o3 = s.o - [0, 0, J['base']]; s.P = {}
        for p in J['people']: s.P.setdefault(p['key'], []).append(dict(p, idx={f: i for i, f in enumerate(p['on'])}, root=s.B[p['root']:p['root'] + 16 * len(p['on'])].reshape(-1, 4, 4).transpose(0, 2, 1).astype(float), bones=s.B[p['bones']:p['bones'] + 119 * len(p['on'])].reshape(-1, 17, 7).astype(float)))
        s.said = {k: (t, w) for k, t, w in J['said']}; s.cams = J['cams']
    def frame(s, t): return min(s.n - 1, max(0, int(round((t - s.t0) * 24))))
    def track(s, key, t):
        """the joints of a person at t: {bone: (place, turn)} in the shot's world, the way they face, their size; None if they are not there"""
        f = s.frame(t)
        for p in s.P.get(key, []):
            if f in p['idx']:
                i = p['idx'][f]; R = p['root'][i]; A = S3 @ R[:3, :3]; k = np.linalg.norm(A[:, 0]); A = A / k; o = S3 @ R[:3, 3] - s.o3; return {b: (o + A @ (p['bones'][i][j][:3] * k), A @ qm(p['bones'][i][j][3:])) for j, b in enumerate(BN)}, A, o, k, p['who']
    def cam(s, t): c = s.cams[s.frame(t)]; f = c['focus']; return np.array(c['p']) - s.o, np.array(c['at']) - s.o, c['fov'], None if f is None else np.array(f) - s.o
    def moved(s, key, t):      # -> 4 x 4 in the shot's world, or None (not there), or True (never moves)
        q = s.J['moves'].get(key)
        if q is None: return True
        f = s.frame(t); i = f if q['on'] is None else f - q['on'][0]
        if i < 0 or i >= q['n']: return None
        if q['m'] is None: return True
        m = s.B[q['m'] + 16 * i:q['m'] + 16 * i + 16].reshape(4, 4).T.astype(float); T = np.eye(4); S4 = np.eye(4); S4[:3, :3] = S3; m = S4 @ m @ S4.T; m[:3, 3] -= s.o3; return m
def ez(k): k = min(1, max(0, k)); return k + (k * k * (3 - 2 * k) - k) * .6
def hand(t, s, k=1.): return np.array([.0030 * math.sin(t * 1.3 + s) + .0014 * math.sin(t * 3.7 + s * 2), .0030 * math.sin(t * 1.1 + s + 2) + .0012 * math.sin(t * 3.1 + s), .0024 * math.sin(t * 1.5 + s + 4)]) * k      # held by a person: it breathes
def fov_of(mm): return 2 * math.degrees(math.atan(36 / 2 / mm * 9 / 16))      # upright, as the game counts it
def mm_of(fov): return 36 / 2 * 9 / 16 / math.tan(math.radians(fov / 2))
class Cams:
    """ways to stand with a camera. Each gives a function of t -> (where, at what, mm, sharp point, f-stop)"""
    def __init__(s, act): s.act = act
    def head(s, k, t): T = s.act.track(k, t) or s.act.track(k, t + .4) or s.act.track(k, t - .4); H = T[0]['head']; return H[0] + H[1] @ (np.array([.05, 0, .075]) * T[3]), H[1]
    def yaw(s, k, t): T = s.act.track(k, t) or s.act.track(k, t + .4) or s.act.track(k, t - .4); C = T[0]['chest'][1]; return math.atan2(C[1, 0], C[0, 0])
    def face(s, k, a, b, az=25, d=1.5, mm=85, f=2.2, up=0., side=0., low=.05, push=.12, tilt=0., ref=None, drift=0., follow=.35, far=None, seed=1, wider=1.17, ride=0, since=0):
        """a face: az: from how far round to their left (degrees), d: metres, side/low: where the face lies in the picture (metres), push: how much nearer at the end"""
        m = (a + b) / 2 if ref is None else ref; h0, _ = s.head(k, m); y = s.yaw(k, m) + math.radians(az); inn = lambda t: min(max(t, a + .001, since), b - .045)      # (nobody is followed across a cut: there they may stand somewhere else, or still move into their place until 'since')
        def own(t): T = s.act.track(k, t) or s.act.track(k, t + .4) or s.act.track(k, t - .4); return T[1], T[2]
        def ridden(t):      # in a moving car: the camera is fixed to the car, not to the road
            u = ez((t - a) / (b - a)); A0, o0 = own(m); A, o = own(t); lo = lambda e: (lambda W: W[0].T @ (s.head(k, t + e)[0] - W[1]))(own(t + e)); l0 = A0.T @ (h0 - o0); l = np.mean([lo(inn(t + e) - t) for e in (-.25, 0, .25)], 0); h = o + A @ l; c = o + A @ (l0 + (l - l0) * follow); dd = d * wider * (1 - push * u)
            D = A @ (A0.T @ np.array([math.cos(y), math.sin(y), 0])); L = np.cross([0, 0, 1], D); L /= np.linalg.norm(L); p = c + D * dd + [0, 0, up] + hand(t, seed); return p, c + L * side - [0, 0, low * .7] + hand(t, seed + 3) * .5, mm, h + D * .035, f
        if ride: return ridden
        def cam(t):
            u = ez((t - a) / (b - a)); q = y + math.radians(drift) * (u - .5); h = np.mean([s.head(k, inn(t + e))[0] for e in (-.25, 0, .25)], 0); c = h0 + (h - h0) * follow; dd = d * wider * (1 - push * u); D = np.array([math.cos(q), math.sin(q), 0]); L = np.array([-D[1], D[0], 0]); p = c + D * dd + [0, 0, up] + hand(t, seed); return p, c + L * side - [0, 0, low * .7] + hand(t, seed + 3) * .5, mm, s.head(k, t)[0] + D * .035, f
        return cam
    def old(s, a, b, mm=None, f=8., focus=None, k=1.):      # the camera that the scene already had
        def cam(t): p, at, fov, fo = s.act.cam(min(b - .001, max(a, t))); fo = at if fo is None else fo; fo = focus(t) if callable(focus) else fo if focus is None else np.array(focus, float); return p, at, mm or mm_of(fov) * k, fo, f
        return cam
    def move(s, a, b, p0, p1, at0, at1, mm=50, f=4., focus=None, mm1=None, seed=2, shake=1.):
        p0, p1, at0, at1 = (np.array(v, float) for v in (p0, p1, at0, at1))
        def cam(t): u = ez((t - a) / (b - a)); at = at0 + (at1 - at0) * u; return p0 + (p1 - p0) * u + hand(t, seed, shake), at + hand(t, seed + 3, shake) * .5, mm + ((mm1 or mm) - mm) * u, at if focus is None else (focus(t) if callable(focus) else np.array(focus, float)), f
        return cam
