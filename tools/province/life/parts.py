"""Shapes for the things that stand along the streets of the province (life.py). Metres; x forward, y to the left, z up.
Every part is a list of corners and faces with one paint: colour (0..1, as seen), roughness, metal, and `tint` = 1 where the game may repaint it."""
import math
import numpy as np

class Paint:
    def __init__(s, rgb, rough=.6, metal=0., tint=0.): s.rgb, s.rough, s.metal, s.tint = rgb, rough, metal, tint
P = Paint
BODY = P((.92, .92, .92), .28, .0, 1); RUBBER = P((.045, .045, .048), .9); DARK = P((.07, .07, .075), .55); PLAST = P((.10, .10, .105), .7); CHROME = P((.78, .78, .80), .22, 1.); STEEL = P((.46, .47, .49), .42, .85); ALLOY = P((.62, .63, .65), .4, .8)
SEAT = P((.055, .05, .05), .62); GLASS = P((.10, .13, .15), .08); LAMP = P((.90, .91, .90), .12); AMBER = P((.95, .45, .04), .25); RED = P((.62, .03, .03), .25); WOOD = P((.42, .29, .18), .85); WOOD2 = P((.55, .42, .29), .88); BAMBOO = P((.66, .55, .34), .7); RUST = P((.34, .19, .12), .85, .2); CLOTH = P((.85, .85, .85), .92, 0, 1); JUTE = P((.62, .51, .35), .95); WHITE = P((.86, .86, .84), .5)

class Model:
    def __init__(s, name): s.name, s.V, s.F, s.M, s.n, s.fine = name, [], [], [], 0, []
    def add(s, v, f, paint, fine=False, solid=False):
        v = np.asarray(v, float)
        if solid:      # a closed body: its faces must look outwards
            c = v.mean(0); vol = sum(np.dot(v[q[0]] - c, np.cross(v[q[i]] - c, v[q[i + 1]] - c)) for q in f for i in range(1, len(q) - 1)); f = [q[::-1] for q in f] if vol < 0 else f
        s.V.append(v)
        for q in f: s.F.append([i + s.n for i in q]); s.M.append(paint); s.fine.append(fine)
        s.n += len(v); return s
    # a box, its edges cut off by `b`
    def box(s, c, size, paint, b=.006, rot=None, taper=(1, 1), fine=False):
        hx, hy, hz = [d / 2 for d in size]; b = min(b, hx * .9, hy * .9, hz * .9); P_, F_ = [], []
        ids = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    tx, ty = (taper if sz > 0 else (1, 1))
                    for ax in range(3):
                        q = [sx * (hx - (0 if ax == 0 else b)), sy * (hy - (0 if ax == 1 else b)), sz * (hz - (0 if ax == 2 else b))]; q[0] *= tx; q[1] *= ty; ids[(sx, sy, sz, ax)] = len(P_); P_.append(q)
        g = lambda *k: ids[k]
        for e in (-1, 1):
            F_.append([g(e, -1, -1, 0), g(e, 1, -1, 0), g(e, 1, 1, 0), g(e, -1, 1, 0)][::e]); F_.append([g(-1, e, -1, 1), g(-1, e, 1, 1), g(1, e, 1, 1), g(1, e, -1, 1)][::e]); F_.append([g(-1, -1, e, 2), g(1, -1, e, 2), g(1, 1, e, 2), g(-1, 1, e, 2)][::e])
            for u in (-1, 1):
                F_.append([g(-1, e, u, 1), g(1, e, u, 1), g(1, e, u, 2), g(-1, e, u, 2)][::e * u]); F_.append([g(e, -1, u, 0), g(e, -1, u, 2), g(e, 1, u, 2), g(e, 1, u, 0)][::e * u]); F_.append([g(e, u, -1, 0), g(e, u, 1, 0), g(e, u, 1, 1), g(e, u, -1, 1)][::-e * u])
        for (sx, sy, sz) in [(a, b_, c_) for a in (-1, 1) for b_ in (-1, 1) for c_ in (-1, 1)]: F_.append([g(sx, sy, sz, 0), g(sx, sy, sz, 1), g(sx, sy, sz, 2)][::sx * sy * sz])
        v = np.array(P_); 
        if rot is not None: v = v @ np.asarray(rot).T
        return s.add(v + np.asarray(c, float), F_, paint, fine, True)
    # a tube along points; r one number or one for each point
    def tube(s, pts, r, paint, n=8, caps=True, flat=1., fine=False, smooth=0):
        p = np.asarray(pts, float)
        if smooth: p = curve(p, smooth)
        m = len(p); r = np.full(m, r, float) if np.isscalar(r) else np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r)
        t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12; up = np.array([0, 0, 1.]) if abs(t[0][2]) < .9 else np.array([1., 0, 0]); V, F = [], []
        a = np.cross(up, t[0]); a /= np.linalg.norm(a)
        for k in range(m):
            a = a - t[k] * a.dot(t[k]); a /= np.linalg.norm(a) + 1e-12; b = np.cross(t[k], a)
            for i in range(n): w = 2 * math.pi * i / n; V.append(p[k] + r[k] * (math.cos(w) * a + math.sin(w) * b * flat))
        for k in range(m - 1):
            for i in range(n): j = (i + 1) % n; F.append([k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i])
        if caps: F.append(list(range(n))[::-1]); F.append([(m - 1) * n + i for i in range(n)])
        return s.add(V, F, paint, fine, True)
    def bar(s, a, b, r, paint, n=6, fine=False): return s.tube([a, b], r, paint, n, fine=fine)
    # turned round an axis through c: profile = [(radius, along)]
    def lathe(s, c, prof, paint, n=16, axis='z', closed=False, fine=False, arc=None, raw=False):
        c = np.asarray(c, float); V, F = [], []; m = len(prof); full = arc is None; a0, a1 = (0, 2 * math.pi) if full else arc; N = n if full else n + 1
        for i in range(N):
            w = a0 + (a1 - a0) * i / n; cu, su = math.cos(w), math.sin(w)
            for r, h in prof: V.append(c + (np.array([r * cu, r * su, h]) if axis == 'z' else np.array([r * cu, h, r * su]) if axis == 'y' else np.array([h, r * cu, r * su])))
        q = [(prof[k], prof[(k + 1) % m]) for k in range(m if closed else m - 1)]; way = sum((a[0] + b[0]) * (b[1] - a[1]) for a, b in q) if closed else sum((a[0] + b[0]) ** 2 * (b[1] - a[1]) for a, b in q); flip = (axis == 'y') != (way < 0 and not raw)
        for i in range(n):
            j = (i + 1) % N if full else i + 1
            for k in range(m if closed else m - 1): l = (k + 1) % m; q = [i * m + k, j * m + k, j * m + l, i * m + l]; F.append(q[::-1] if flip else q)
        return s.add(V, F, paint, fine)
    # a skin through rings of points (each ring the same number), closed round if `ring`
    def loft(s, rings, paint, ring=True, caps=True, fine=False):
        m, n = len(rings), len(rings[0]); V = [q for r in rings for q in r]; F = []
        for k in range(m - 1):
            for i in range(n if ring else n - 1): j = (i + 1) % n; F.append([k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i])
        if caps and ring: F.append(list(range(n))[::-1]); F.append([(m - 1) * n + i for i in range(n)])
        return s.add(V, F, paint, fine, bool(caps and ring))
    # a flat outline (x, z) with thickness across y
    def plate(s, xz, y0, y1, paint, fine=False):
        a = np.asarray(xz, float); area = sum(a[i][0] * a[(i + 1) % len(a)][1] - a[(i + 1) % len(a)][0] * a[i][1] for i in range(len(a))); a = a if area > 0 else a[::-1]; n = len(a); y0, y1 = min(y0, y1), max(y0, y1)
        V = [(x, y0, z) for x, z in a] + [(x, y1, z) for x, z in a]; F = [list(range(n)), [n + i for i in range(n)][::-1]] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
        return s.add(V, F, paint, fine, True)
    # a thin sheet with two sides: grid of points [rows][columns]
    def sheet(s, G, paint, thick=.008):
        G = np.asarray(G, float); a, b, _ = G.shape; du = np.gradient(G, axis=0); dv = np.gradient(G, axis=1); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2)[..., None] + 1e-12; V = np.concatenate([(G + N * thick / 2).reshape(-1, 3), (G - N * thick / 2).reshape(-1, 3)]); o = a * b; F = []
        for i in range(a - 1):
            for j in range(b - 1): q = [i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]; F.append(q); F.append([o + k for k in q[::-1]])
        rim = [i * b for i in range(a)] + [(a - 1) * b + j for j in range(1, b)] + [i * b + b - 1 for i in range(a - 2, -1, -1)] + [j for j in range(b - 2, 0, -1)]
        for k in range(len(rim)): p, q = rim[k], rim[(k + 1) % len(rim)]; F.append([q, p, o + p, o + q])
        return s.add(V, F, paint)
    def ball(s, c, r, paint, n=10, squash=(1, 1, 1), fine=False):
        m = max(4, n // 2 + 1); prof = [(math.sin(math.pi * k / m), -math.cos(math.pi * k / m)) for k in range(m + 1)]; q = Model(''); q.lathe((0, 0, 0), prof, paint, n); return s.add(q.V[0] * r * np.asarray(squash) + np.asarray(c, float), q.F, paint, fine)
    # a wheel standing in the x-z plane: tyre, rim, and spokes ('wire', 'star' or 'disc')
    def wheel(s, c, R, w, kind='wire', rim=ALLOY, n=26, spokes=18, hub=.03, tyre=RUBBER):
        t = w; s.lathe(c, [(R - t * 1.0, -t * .42), (R - t * .55, -t * .52), (R - t * .12, -t * .38), (R, -t * .12), (R, t * .12), (R - t * .12, t * .38), (R - t * .55, t * .52), (R - t * 1.0, t * .42)], tyre, n, 'y')
        r = R - t; k = max(.012, t * .32); s.lathe(c, [(r + .006, -t * .45), (r - k * .4, -t * .45), (r - k, -t * .12), (r - k, t * .12), (r - k * .4, t * .45), (r + .006, t * .45)], rim, n, 'y', True)
        hw = max(.045, t * .6); s.lathe(c, [(0, -hw), (hub, -hw), (hub, hw), (0, hw)], rim if kind == 'star' else STEEL, 10, 'y')
        if kind == 'wire':
            for i in range(spokes):
                a = 2 * math.pi * i / spokes; e = 1 if i % 2 else -1; b = a + e * .5 * (1 if (i // 2) % 2 else -1); s.bar((c[0] + hub * math.cos(a), c[1] + e * hw * .8, c[2] + hub * math.sin(a)), (c[0] + (r - k) * math.cos(b), c[1], c[2] + (r - k) * math.sin(b)), .0022, CHROME, 3, fine=True)
        elif kind == 'star':
            for i in range(spokes):
                a = 2 * math.pi * i / spokes; d = np.array([math.cos(a), 0, math.sin(a)]); e = np.array([-math.sin(a), 0, math.cos(a)]); y = np.array([0, 1., 0]); C = np.asarray(c, float); ring = lambda q, wd, th: [C + d * q + e * wd - y * th, C + d * q + e * wd + y * th, C + d * q - e * wd + y * th, C + d * q - e * wd - y * th]; s.loft([ring(hub * .7, .020, .022), ring((r + hub) * .5, .013, .016), ring(r - k * .9, .017, .018)], rim, caps=False)
        else: s.lathe(c, [(hub, -t * .10), (r * .55, -t * .30), (r - k, -t * .05), (r - k, t * .05), (r * .55, t * .16), (hub, t * .30)], rim, n, 'y')
        return s
    # everything so far, moved; for things put on others
    def put(s, m, at=(0, 0, 0), turn=0., scale=1., tilt=(0, 0)):
        c, q = math.cos(turn), math.sin(turn); R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1]]) @ rx(tilt[0]) @ ry(tilt[1]); v = np.concatenate(m.V) * scale @ R.T + np.asarray(at, float); s.V.append(v)
        for f, p, e in zip(m.F, m.M, m.fine): s.F.append([i + s.n for i in f]); s.M.append(p); s.fine.append(e)
        s.n += len(v); return s

def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def curve(p, n):      # Catmull-Rom through the points, n steps each
    p = np.asarray(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        for k in range(n): t = k / n; o.append(.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return np.array(o + [p[-1]])
def oval(c, w, h, n=12, p=2.4, axis='x', drop=0):      # a rounded ring across the way: width w (y), height h (z)
    o = []
    for i in range(n): a = 2 * math.pi * i / n; u, v = math.cos(a), math.sin(a); y = abs(u) ** (2 / p) * math.copysign(1, u) * w / 2; z = abs(v) ** (2 / p) * math.copysign(1, v) * h / 2; o.append((c[0] + drop * z, c[1] + y, c[2] + z))
    return o
