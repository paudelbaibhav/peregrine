# The leaf pictures of the trees seen close by (Dec 22; drawn anew Dec 25, "trees, clouds and grass real on every road").
# Every leaf is modelled (bent, folded along its middle rib, with veins). A branch end is a handful of CLUSTERS of leaves, each at the end of its own
# little twig, at different heights, with air between them: photos of sal and chilaune show exactly that, bright leaves on top, dark ones under
# them, sky in the gaps. The pictures before were one flat fan of leaves, and from 15 m on every fan read as one big paddle.
# shoot.mjs photographs each from above and from the side: colour with the shade the leaves throw on each other, and which way each bit of leaf faces.
#   GLENV=<folder with gl> python3 sprays.py <outdir> [px per tile, 512] [kind]        (numpy, Pillow, Node; no Blender; about a minute)
# Writes tiles/, leaves for atlas.py and sprays.json (which tile is what, and its size in metres).
import sys, os, json, math, subprocess
import numpy as np
OUT = sys.argv[1]; PX = int(sys.argv[2]) if len(sys.argv) > 2 else 512; SS = 2
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT + '/tiles', exist_ok=True)
def lin(r, g, b): return ((np.array([r, g, b]) / 255.0) ** 2.2)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def frame(d, up=np.array([0., 0., 1.])):
    d = unit(np.asarray(d, float)); s = np.cross(d, up); s = unit(s) if np.linalg.norm(s) > 1e-4 else np.array([1., 0, 0]); return d, s, unit(np.cross(s, d))
def rot(v, axis, a):
    axis = unit(np.asarray(axis, float)); return v * math.cos(a) + np.cross(axis, v) * math.sin(a) + axis * np.dot(axis, v) * (1 - math.cos(a))

class Mesh:
    def __init__(s): s.v = []; s.f = []; s.c = []; s.n = 0
    def add(s, v, f, c): s.v.append(v); s.f.append(f + s.n); s.c.append(c); s.n += len(v)

# ---- one leaf: NL along x NW across; shape(t) half width; colours by ribs, edge and age
def leaf(M, base, d, up, L, W, sp, rnd):
    NL, NW = sp.get('mesh', (22, 12))
    t = np.linspace(0, 1, NL + 1); u = np.linspace(-1, 1, NW + 1); T, U = np.meshgrid(t, u, indexing='ij')
    half = sp['shape'](t)[:, None] * W / 2
    if sp.get('teeth'): half = half * (1 + sp['teeth'] * (np.abs(((t * sp['nteeth']) % 1) - 0.5) * 2 - 0.5))[:, None] * 1.0
    d, s, n = frame(d, up)
    bend = rnd.uniform(*sp['bend']); fold = rnd.uniform(*sp['fold']); wav = sp['wave'] * W; ph = rnd.uniform(0, 6.28)
    a = bend * T; along = L * (np.sin(a) / bend if abs(bend) > 1e-3 else T); drop = -L * ((1 - np.cos(a)) / bend if abs(bend) > 1e-3 else 0 * T)
    x = U * half; z = np.abs(U) * half * math.tan(fold) + wav * np.sin(T * 11 + ph + np.sign(U)) * np.abs(U) ** 2
    P = base + along[..., None] * d + x[..., None] * s + (drop + z)[..., None] * n
    # veins: the middle rib, and pairs curving forward to the edge
    mid = np.exp(-(x / (0.022 * W)) ** 2) * (1 - .5 * T)
    k = (T - 0.42 * np.abs(U) * (W / L)) * sp['veins']; side = np.exp(-(((k % 1) - 0.5) / 0.13) ** 2) * (1 - 0.35 * np.abs(U)) * (T < 0.93)
    age = rnd.random(); base_c = sp['cols'][min(len(sp['cols']) - 1, int(rnd.random() ** 2.4 * len(sp['cols'])))]
    c = np.ones(T.shape + (3,)) * base_c * (0.62 + 0.76 * age)
    c = c * (1 - 0.16 * (np.abs(U) ** 4))[..., None]
    c = c * (1 + 0.30 * side)[..., None]; c = c * (1 - mid[..., None]) + mid[..., None] * (base_c * 1.2 + sp['rib'] * 0.12)
    blot = 0.5 + 0.5 * np.sin(T * 9 + ph * 3 + U * 4) * np.sin(U * 5 - ph + T * 5); c = c * (0.92 + 0.16 * blot)[..., None]
    if rnd.random() < sp.get('sick', 0.08):                                         # brown tip or edge: no leaf is perfect
        k = np.clip((T - rnd.uniform(0.55, 0.85)) * 6, 0, 1)[..., None] * 0.8; c = c * (1 - k) + k * lin(120, 92, 48)
    idx = np.arange((NL + 1) * (NW + 1)).reshape(NL + 1, NW + 1)
    q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    M.add(P.reshape(-1, 3), q, c.reshape(-1, 3))
def tube(M, pts, r0, r1, col, sides=7):
    pts = np.asarray(pts); n = len(pts); vs = []; up = np.array([0.1, 0.2, 1.0])
    for i, p in enumerate(pts):
        d = pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]; d, s, u = frame(d, up); r = r0 + (r1 - r0) * i / (n - 1)
        a = np.linspace(0, 2 * math.pi, sides, endpoint=False); vs.append(p + r * (np.cos(a)[:, None] * s + np.sin(a)[:, None] * u))
    v = np.concatenate(vs); f = [[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(n - 1) for j in range(sides)]
    c = np.ones((len(v), 3)) * col * (0.75 + 0.5 * np.random.default_rng(len(v)).random((len(v), 1))); M.add(v, np.array(f), c)
def path(p0, d, L, n, curve, rnd, droop=0.0):
    pts = [np.array(p0, float)]; d = unit(np.array(d, float))
    for i in range(n): d = unit(d + rnd.normal(0, curve, 3) * [1, 1, 0.5] + [0, 0, -droop / n]); pts.append(pts[-1] + d * L / n)
    return np.array(pts), d
def along(pts, t):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); x = t * s[-1]; i = min(len(pts) - 2, max(0, np.searchsorted(s, x) - 1)); f = (x - s[i]) / (s[i + 1] - s[i]); return pts[i] * (1 - f) + pts[i + 1] * f, unit(pts[i + 1] - pts[i])


# ---- a leafy branch end from (0,0,0) along +y: clusters spread over a rough oval, the twig that carries them, leaves round each twig's end
def broad_spray(sp, seed):
    rnd = np.random.default_rng(seed); M = Mesh(); S = sp['size']; twig = sp['twig']; wide = sp['wide']; deep = sp['deep']; C = []
    main, _ = path([0, 0, 0], [rnd.normal(0, .08), 1, .05], S * .80, 12, .09, rnd, .15)
    for k in range(4000):                                       # where the clusters sit: never too near each other, fewer toward the foot
        if len(C) >= sp['clusters']: break
        if k == 1500 or k == 2500: sp = {**sp, 'gap': sp['gap'] * .85}
        y = rnd.uniform(.20, 1.0); half = wide * .5 * math.sin(math.pi * min(1, (y - .06) / .98) ** .8) ** .6; p = np.array([rnd.uniform(-1, 1) * half, y, 0]) * S
        if all(np.linalg.norm((p - q)[:2]) > sp['gap'] * S for q in C): p[2] = rnd.uniform(-.5, .5) * deep * S; C.append(p)
    tube(M, main, S * .0085, S * .003, twig); C.sort(key=lambda p: -p[1])
    for q in C:
        t = np.clip((q[1] / S - .10 - abs(q[0]) / S * .42) / .80, .06, .93); p, d = along(main, t); v = q - p; L = np.linalg.norm(v); e = unit(v * .8 + d * L * .35)
        pts = np.array([p + e * L * .5 * f * (1 - f) * .9 + v * f for f in np.linspace(0, 1, 7)]); tube(M, pts, S * .0052, S * .002, twig, 5)
        out = unit(pts[-1] - pts[-2]); n = int(sp['leaves'] * rnd.uniform(.7, 1.25)); L0, W0 = sp['leaf'][:2]; a0 = rnd.uniform(0, 6.283); high = q[2] / (deep * S) + .5
        for k in range(n):                                      # a loose rosette: the outer leaves lie flat, the inner stand up; each on its own stalk
            f = (k + .5) / n; az = a0 + k * 2.39996 + rnd.normal(0, .25); op = (.35 + 1.15 * f ** .6) * rnd.uniform(.85, 1.15); _, s, u = frame(out)
            e = unit(out * math.cos(op) + (s * math.cos(az) + u * math.sin(az)) * math.sin(op) * [1, 1, .55] + np.array([0, 0, .10]))
            back = rnd.uniform(0, .62) * f; b, _ = along(pts, 1 - back); grow = rnd.uniform(.62, 1.12) * (.72 + .28 * f)
            tilt = unit(np.array([rnd.normal(0, sp['tilt']), rnd.normal(0, sp['tilt']), 1.0])); b2 = b + e * L0 * sp['stalk'] * rnd.uniform(.6, 1.5); tube(M, [b, b2], S * .0016, S * .0013, lin(104, 112, 58), 4)
            leaf(M, b2, e, tilt, L0 * grow, W0 * grow, sp, rnd)
    return M
def needle_spray(sp, seed):           # chir and blue pine: thin shoots fanning forward, bare at the foot; long needles in bundles along the outer half, pointing forward and hanging a little, loose at the tip: a feather, not a pad
    rnd = np.random.default_rng(seed); M = Mesh(); S = sp['size']; twig = sp['twig']; side = 1
    main, _ = path([0, 0, 0], [rnd.normal(0, .06), 1, .08], S * .76, 10, .07, rnd, .08); tube(M, main, S * .0095, S * .005, twig); runs = [(main, .40, 1.)]
    for k in range(sp['shoots']):
        t = .14 + .76 * (k + rnd.uniform(-.25, .25)) / sp['shoots']; p, d = along(main, t); side = -side; ln = S * .46 * (1 - .50 * t) * rnd.uniform(.62, 1.12)
        e = rot(d, [0, 0, 1], side * rnd.uniform(.40, .80)) + np.array([0, 0, rnd.uniform(-.38, .45)]); sh, _ = path(p, e, ln, 8, .07, rnd, .10); tube(M, sh, S * .0068, S * .0036, twig, 5); runs.append((sh, .36, 1.))
        if ln > .26 * S and rnd.random() < .75: p2, d2 = along(sh, rnd.uniform(.35, .55)); s2, _ = path(p2, rot(d2, [0, 0, 1], rnd.choice([-1, 1]) * rnd.uniform(.5, .8)) + np.array([0, 0, rnd.uniform(-.3, .3)]), ln * .5, 6, .06, rnd, .1); tube(M, s2, S * .005, S * .003, twig, 4); runs.append((s2, .25, .9))
    for pts, t0, big in runs:
        length = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum(); n = int(length * (1 - t0) / sp['every'] + 9); br = sp['cols'][rnd.integers(len(sp['cols']))] * rnd.uniform(.86, 1.16)
        for k in range(n):
            f = 1 - ((k + rnd.random()) / n) ** 1.25; p, d = along(pts, min(.999, t0 + (1 - t0) * f)); d, s, u = frame(d); az0 = rnd.uniform(0, 6.283); op0 = (.16 + .72 * (1 - f) ** .6 + .16 * rnd.random())
            for j in range(3):                               # (needles stand in threes, out of one sheath)
                az = az0 + rnd.normal(0, .30); op = op0 * rnd.uniform(.8, 1.2); g = unit(d * math.cos(op) + (s * math.cos(az) + u * math.sin(az)) * math.sin(op)); L1 = sp['leaf'][0] * big * rnd.uniform(.66, 1.10); W = sp['leaf'][1]; q1 = [p]
                for m in range(5): g = unit(g + np.array([0, -.06, -sp['droop']]) / 5 * (.35 + m * .22)); q1.append(q1[-1] + g * L1 / 5)
                q1 = np.array(q1); w = unit(np.cross(g, [rnd.normal(0, .35), rnd.normal(0, .35), 1])); wd = np.array([1, 1, 1, .95, .75, .3]) * W / 2; v2 = np.concatenate([q1 - w * wd[:, None], q1 + w * wd[:, None]]); fc = np.array([[m, m + 1, m + 7, m + 6] for m in range(5)])
                old = rnd.random() < .03; c0 = lin(150, 104, 58) if old else br * rnd.uniform(.60, 1.42); shade = np.array([.55, .82, .96, 1.04, 1.10, 1.14]); M.add(v2, fc, np.concatenate([c0 * shade[:, None]] * 2))
    return M

# ---- a bough (Dec 25: "loose dark clumps with sky between" at 15 to 40 m): what a tree further off is hung with. Fewer cards must hide as much sky there, and one branch end
# blown up to do it reads as one big paddle; so the picture itself holds five of them, leaves at their true size, on one limb, with the gaps real branches leave.
def bough(sp, seed):
    rnd = np.random.default_rng(seed); M = Mesh(); S = sp['size']; k = sp.get('ends', 6); far = {**sp, 'mesh': (8, 4), 'clusters': int(sp.get('clusters', 0) * .60), 'gap': sp.get('gap', 0) * 1.22, 'shoots': max(5, sp.get('shoots', 0) - 2)}; limb, _ = path([0, 0, 0], [rnd.normal(0, .08), 1, .06], S * 1.02, 12, .10, rnd, .1); tube(M, limb, S * .016, S * .007, sp['twig'])
    for j in range(k):
        t = .16 + .84 * j / (k - 1); p, d = along(limb, min(.98, t)); a = 0 if j == k - 1 else (1 if j % 2 else -1) * rnd.uniform(.62, 1.02) * (1.12 - .55 * t); b = rnd.uniform(-.38, .38); q = sp['f'](far, seed * 31 + j); z = rnd.uniform(.66, .84); ca, sa, cb, sb = math.cos(a), math.sin(a), math.cos(b), math.sin(b); roll = rnd.uniform(-.35, .35); cr, sr = math.cos(roll), math.sin(roll)
        R = np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]]) @ np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]])
        for v, f, c in zip(q.v, q.f, q.c): v2 = v * z; M.v.append(v2 @ R.T + p); M.c.append(c)
        n0 = M.n; M.f += [f + n0 for f in q.f]; M.n += q.n
    return M

ell = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 0.86) ** 0.85 * (1 - 0.25 * np.clip((t - .75) / .25, 0, 1))        # chilaune: long oval, pointed
ova = lambda t: np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** 0.62) ** 0.8, 0, 1) * (1 - .72 * np.clip((t - .72) / .28, 0, 1)) + .06 * (t < .97)   # peepal, fig: broad, drawn-out tip
salf = lambda t: np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** 0.70) ** 0.62, 0, 1) * (1 - .55 * np.clip((t - .70) / .30, 0, 1) ** 1.3)            # sal: broad egg, round at the stalk, a short point
obo = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 1.35) ** 0.75
lan = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 0.8) ** 1.05
G = lambda *a: [lin(*x) for x in a]
SP = {
 # sizes in the model's own metres (the game draws broad trees 1.5 x, sal 1.7 x, pines 2 x, bushes 0.9 x); clusters: how many, gap: how far apart, wide, deep: of the branch end's length
 'broad_a': dict(f=broad_spray, size=.80, clusters=30, gap=.108, wide=.98, deep=.42, leaves=19, leaf=(.078, .030), shape=ell, tilt=.40, stalk=.14, bend=(.15, .9), fold=(.08, .34), wave=.05, veins=9, rib=lin(160, 166, 92), twig=lin(84, 68, 54),
   cols=G((58, 84, 34), (66, 92, 38), (50, 74, 34), (84, 104, 42), (122, 124, 56)), tiles=3),
 'broad_b': dict(f=broad_spray, size=.78, clusters=28, gap=.112, wide=1.0, deep=.42, leaves=15, leaf=(.074, .050), shape=ova, tilt=.44, stalk=.42, bend=(.1, .8), fold=(.05, .28), wave=.04, veins=8, rib=lin(172, 176, 104), twig=lin(112, 100, 84),
   cols=G((64, 92, 34), (74, 102, 38), (56, 82, 34), (92, 112, 44), (130, 130, 58)), tiles=3),
 'sal': dict(f=broad_spray, size=.80, clusters=24, gap=.122, wide=1.0, deep=.44, leaves=13, leaf=(.104, .060), shape=salf, tilt=.46, stalk=.16, bend=(.1, .8), fold=(.06, .30), wave=.05, veins=12, rib=lin(168, 172, 98), twig=lin(92, 72, 56),
   cols=G((54, 82, 30), (64, 94, 34), (46, 70, 30), (88, 108, 40), (134, 124, 52)), sick=.12, tiles=3),
 'pine': dict(f=needle_spray, size=.80, shoots=8, every=.0080, leaf=(.150, .0036), droop=.75, twig=lin(98, 74, 56), cols=G((62, 86, 44), (72, 96, 48), (54, 76, 44), (84, 102, 50)), tiles=3),
 'bush_a': dict(f=broad_spray, size=.44, clusters=22, gap=.125, wide=1.0, deep=.46, leaves=15, leaf=(.060, .028), shape=obo, tilt=.45, stalk=.10, bend=(.1, .6), fold=(.1, .35), wave=.03, veins=7, rib=lin(160, 158, 96), twig=lin(96, 78, 60),
   cols=G((70, 88, 40), (80, 96, 44), (62, 78, 38), (104, 110, 52)), tiles=2),
 'bush_b': dict(f=broad_spray, size=.46, clusters=22, gap=.125, wide=1.0, deep=.46, leaves=16, leaf=(.080, .023), shape=lan, tilt=.4, stalk=.10, bend=(.2, .95), fold=(.1, .4), wave=.05, veins=10, rib=lin(156, 154, 92), twig=lin(90, 72, 56),
   cols=G((64, 86, 38), (74, 94, 42), (56, 76, 36), (96, 106, 48), (124, 112, 52)), tiles=2),
}
# Where each picture goes on the sheet (parts of its side; 2048 wide in the game): the trees' branch ends seen close by, a quarter each way; boughs for further off and the small bushes, an eighth
jobs, info, big, little = [], {}, [(x, y) for y in range(4) for x in range(4)], []
def room(small):
    if not small: x, y = big.pop(0); return [x / 4, y / 4, 1 / 4]
    if not little: x, y = big.pop(-1); little.extend([(2 * x + i, 2 * y + j) for j in (0, 1) for i in (0, 1)])
    x, y = little.pop(0); return [x / 8, y / 8, 1 / 8]
for nm, sp in SP.items():
    n = sp['tiles']; info[nm] = []; bush = nm.startswith('bush')
    for k in range(n + (0 if bush else 3)):
        far = k >= n; view = 'side' if k in (n - 1, n + 2) else 'top'; name = f"{nm}_{'far_' if far else ''}{k - n if far else k}"
        M = (bough if far else sp['f'])(sp, 100 + k * 7 + len(nm)); v = np.concatenate(M.v); lo, hi = v.min(0), v.max(0); ax = 0 if view == 'top' else 2; h = float(max((hi[ax] - lo[ax]) / 2, hi[1] / 2) * (1.05 if far or bush else 1.02))
        m = float(lo[ax] + hi[ax]) / 2; f = f'{OUT}/tiles/{name}'; at = room(far or bush); px = PX * SS // (2 if far or bush else 1)
        if not ONLY or ONLY == nm:
            fc = np.concatenate([np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) for q in M.f]).astype('<u4'); print(name, view, 'tris', len(fc), 'half', round(h, 3), 'lo', lo.round(2), 'hi', hi.round(2), flush=True)
            v.astype('<f4').tofile(f + '.v'); np.concatenate(M.c).astype('<f4').tofile(f + '.c'); fc.tofile(f + '.i'); jobs.append(dict(f=f, view=view, half=h, mid=m, px=px))
        info[nm].append(dict(name=name, at=at, view=view, far=far, half=h, base=[.5 - m / (2 * h) if ax == 0 else .5 + m / (2 * h), .015 if not far else .03]))
json.dump(jobs, open(OUT + f'/jobs{ONLY}.json', 'w')); json.dump(dict(sprays=info), open(OUT + '/sprays.json', 'w'), indent=1)
subprocess.run(['xvfb-run', '-a', 'node', HERE + '/shoot.mjs', OUT + f'/jobs{ONLY}.json'], check=True)
from PIL import Image
for j in jobs:
    for w in ('col', 'nrm'): N = j['px']; a = np.fromfile(f"{j['f']}_{w}.raw", 'u1').reshape(N, N, 4)[::-1]; Image.fromarray(a, 'RGBA').save(f"{j['f']}_{w}.png"); os.remove(f"{j['f']}_{w}.raw")
    for w in 'vci': os.remove(f"{j['f']}.{w}")
