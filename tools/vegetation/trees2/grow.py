# The trees themselves (Dec 22): trunk, limbs and twigs grown to the crown each tree had before (crowns.json: where the first
# trees' twigs sat, so every tree keeps its height, spread and place), each twig ending in a leafy branch end (sprays.py).
#   python grow.py <sprays folder> <out folder> [tree id]        (numpy, Pillow; about 20 s for all)
# How: 1 a stem; 2 each twig joined to the wood by the way that is short and still leads back to the foot quickly (Cuntz et al.
# 2010, "One rule to grow them all"), limbs leaving the stem upward; 3 thickness from what a limb carries (da Vinci's rule);
# 4 how much open sky each leaf sees through the crown, and from where (its shade and the way it is lit).
# Three levels, as vegstream.js LEVELS. Writes <id>.glb: leaves_0..2, trunk_0..2 (POSITION, NORMAL, TEXCOORD_0, _AO).
import sys, json, math, struct, os
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); SPR, OUT = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
os.makedirs(OUT, exist_ok=True); INFO = json.load(open(SPR + '/sprays.json')); ATL = np.asarray(Image.open(SPR + '/leaves_col.png').convert('RGBA'))[..., 3] / 255.; AN = ATL.shape[0]
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
# n: twigs with leaves; stem: radius of the foot (as before: the car's collisions know it); rise: how far below its twig a limb leaves the stem
TREES = {
 'broad_3': dict(shade=16.0, spray='broad_a', n=900, stem=.24, top=.74, size=.86, up=.55, rise=.55, bf=.35, clear=2.9, tris=(3500, 640, 200), bark='broad', flare=1.45),
 'broad_7': dict(shade=11.0, spray='broad_b', n=1180, stem=.225, top=.66, size=.69, up=.5, rise=.6, bf=.35, clear=1.4, tris=(3500, 640, 200), bark='broad', flare=1.5),
 'sal_1': dict(shade=12.0, spray='sal', n=880, stem=.17, top=.80, size=.70, up=.55, rise=.75, bf=.35, clear=6.6, tris=(3000, 560, 190), bark='sal', flare=1.7),      # (Dec 25, the jungle: straight as a column, no limb for the first 11 m)
 'pine_1': dict(shade=13.0, spray='pine', n=1500, stem=.150, top=.97, size=.56, up=.55, rise=.10, bf=.42, clear=1.8, tris=(3900, 640, 190), bark='pine', flare=1.3, share=(1, .42, .28)),
 'pine_2': dict(shade=15.5, spray='pine', n=1500, stem=.155, top=.97, size=.56, up=.55, rise=.10, bf=.42, clear=2.2, tris=(3900, 640, 190), bark='pine', flare=1.3, share=(1, .42, .28)),
 'pine_5': dict(shade=13.5, spray='pine', n=1500, stem=.155, top=.97, size=.56, up=.55, rise=.10, bf=.42, clear=.9, tris=(3900, 640, 190), bark='pine', flare=1.3, share=(1, .42, .28)),
 'bush_1': dict(shade=.65, spray='bush_a', n=170, stem=.03, top=.5, size=.80, up=.6, rise=.5, bf=.7, clear=.0, tris=(420, 90, 0), bark='broad', flare=1.0, stems=6),
 'bush_2': dict(shade=.76, spray='bush_b', n=190, stem=.03, top=.5, size=.80, up=.6, rise=.5, bf=.7, clear=.0, tris=(420, 90, 0), bark='broad', flare=1.0, stems=7),
}
SHARE = (1, .56, .37)                       # of the leafy twigs, at each level

def near5(P, k=5): return np.array([np.partition(np.linalg.norm(P - p, axis=1), k)[k] for p in P])      # how lonely each point is
def pick(P, n, rnd):                        # n of the points, evenly spread
    i = int(np.argmax(P[:, 1])); keep = [i]; d = np.linalg.norm(P - P[i], axis=1)
    while len(keep) < min(n, len(P)): i = int(np.argmax(d)); keep.append(i); d = np.minimum(d, np.linalg.norm(P - P[i], axis=1))
    return P[keep]
def skeleton(T, crown, rnd):
    H = crown[:, 1].max(); q5 = near5(crown); crown = crown[(q5 < 2.1 * np.median(q5)) | bool(T.get('stems'))]; pine = T['spray'] == 'pine'; P = pick(crown, T['n'], rnd); P = P + rnd.normal(0, .05 * min(1, H / 5), P.shape)
    if len(P) < T['n']: k = rnd.integers(0, len(P), T['n'] - len(P)); P = np.concatenate([P, P[k] + rnd.normal(0, .16 * min(1, H / 6), (len(k), 3))])
    sl = INFO['sprays'][T['spray']][0]['half'] * 2 * T['size']; q = P - np.array([0, H * .45, 0]); P = P - unit(q) * np.minimum(np.linalg.norm(q, axis=1) * .45, sl * .62)[:, None]        # (the leaves reach out from the twig's end, so the end stands back)
    P[:, 1] = np.maximum(P[:, 1], .06); nodes, par, stemlen = [], [], 0
    if T.get('stems'):                      # a shrub: several stems from one foot
        nodes = [np.array([0., -.05, 0.])]; par = [-1]; cost = [0.]
        for s in range(T['stems']):
            a = 6.283 * (s + rnd.random() * .6) / T['stems']; k = 0; p = nodes[0]; d = unit(np.array([math.cos(a) * .55, 1, math.sin(a) * .55]))
            for m in range(5): d = unit(d + rnd.normal(0, .12, 3)); q = p + d * H * T['top'] / 5; nodes.append(q); par.append(k); k = len(nodes) - 1; cost.append(cost[par[-1]] + H * T['top'] / 5); p = q
        ns = len(nodes)
    else:
        h = np.linspace(-.12, H * T['top'], 34); ns = len(h); c = np.zeros((ns, 2)); w = rnd.normal(0, 1, (4, 2))
        for i, y in enumerate(h):
            near = crown[np.abs(crown[:, 1] - y) < H * .16]; m = near[:, [0, 2]].mean(0) if len(near) > 8 else np.zeros(2); t = max(0, y / H); c[i] = m * .55 * t + sum(w[k] * math.sin((k + 1.3) * t * 2.6) * .022 * (1 if not pine else .5) / (k + 1) for k in range(4)) * H / 8 * min(1, t * 3)
        for _ in range(14): c[1:-1] = c[1:-1] * .5 + .25 * (c[:-2] + c[2:]); c[0] = 0
        nodes = [np.array([c[i][0], h[i], c[i][1]]) for i in range(ns)]; par = [-1] + list(range(ns - 1)); cost = list(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.array(nodes), axis=0), axis=1))]))
    order = np.arange(len(P)); open_ = np.ones(len(P), bool); N = np.array(nodes); C = np.array(cost); best = np.full(len(P), 1e9); who = np.zeros(len(P), int)
    def offer(ids):
        for i in ids:
            v = P - N[i]; d = np.linalg.norm(v, axis=1); r = np.hypot(v[:, 0], v[:, 2]); stem = i < ns
            c = d + T['bf'] * (C[i] + d)
            if stem: c = c + 1.1 * np.abs(v[:, 1] - T['rise'] * r) + (3 if N[i][1] < T['clear'] else 0)                 # (limbs leave at the angle of their kind)
            else: a = unit(N[i] - N[par[i]]); cs = (v @ a) / (d + 1e-9); c = c + d * 1.6 * np.clip(.45 - cs, 0, 2)         # (and go on the way they went)
            m = c < best; best[m] = c[m]; who[m] = i
    offer(range(1, ns)); leaf = np.full(ns, -1).tolist()
    while open_.any():
        k = int(np.argmin(np.where(open_, best, 1e9))); i = who[k]; open_[k] = False; d = np.linalg.norm(P[k] - N[i]); N = np.vstack([N, P[k]]); C = np.append(C, C[i] + d); par.append(int(i)); leaf.append(k); offer([len(N) - 1])
    # what each piece of wood carries
    par = np.array(par); n = len(N); kids = [[] for _ in range(n)]
    for i in range(1, n): kids[par[i]].append(i)
    ln = np.zeros(n); ln[1:] = np.linalg.norm(N[1:] - N[par[1:]], axis=1); seq = np.argsort(-C); load = np.zeros(n)
    for i in seq: load[i] += (1 if leaf[i] >= 0 else .02) + ln[i] * .6; load[par[i]] += load[i] if par[i] >= 0 else 0
    rt = .0062 if not T.get('stems') else .0042; ex = math.log(T['stem'] * (1.7 if T.get('stems') else 1) / rt) / math.log(load[0] / 1.); rad = rt * np.maximum(load, 1) ** ex
    if not T.get('stems'):
        t = np.clip(N[:ns, 1] / H, 0, 1); rad[:ns] = np.maximum(rad[:ns], T['stem'] * (1 - .55 * t)* (1 - t ** 5 * .8)); rad[:ns] = np.minimum(rad[:ns], T['stem'] * (1 - .62 * t))
    # soften the corners the joining made, keeping the leafy ends and the stem
    for it in range(3):
        M = N.copy()
        for i in range(ns, n):
            if kids[i]: big = max(kids[i], key=lambda k: load[k]); M[i] = N[i] * .55 + .225 * (N[par[i]] + N[big])
        N = M
    return N, par, kids, rad, load, np.array(leaf), ns, H

def strands(N, par, kids, load, rad, ns):      # runs of wood: each goes on into its thickest child
    out = []; stack = [0]; 
    while stack:
        i = stack.pop(); run = [par[i], i] if par[i] >= 0 else [i]
        while kids[i]:
            k = sorted(kids[i], key=lambda q: -(load[q] + (1e6 if q < ns and i < ns and par[q] == i else 0))); stack += k[1:]; i = k[0]; run.append(i)
        out.append(run)
    return out
def curve(P, r, step):                         # Catmull-Rom through the points, evenly walked
    P = np.asarray(P); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); pts, rs = [], []
    for i in range(len(P) - 1):
        a, b, c, d = Q[i:i + 4]; m = max(1, int(round(np.linalg.norm(c - b) / step)))
        for k in range(m): t = k / m; pts.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); rs.append(r[i] * (1 - t) + r[i + 1] * t)
    return np.array(pts + [P[-1]]), np.array(rs + [r[-1]])
def simplify(P, r, tol):                        # leave out points a straight piece can do without
    keep = np.zeros(len(P), bool); keep[[0, -1]] = True; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        t = np.linspace(0, 1, b - a + 1)[1:-1, None]; e = np.linalg.norm(P[a + 1:b] - (P[a] * (1 - t) + P[b] * t), axis=1) + .6 * np.abs(r[a + 1:b] - (r[a] * (1 - t[:, 0]) + r[b] * t[:, 0])); k = int(np.argmax(e))
        if e[k] > tol: k += a + 1; keep[k] = True; st += [(a, k), (k, b)]
    return P[keep], r[keep]
class Geo:
    def __init__(s): s.p, s.n, s.u, s.f, s.k = [], [], [], [], 0
    def add(s, p, n, u, f): s.p.append(p); s.n.append(n); s.u.append(u); s.f.append(np.asarray(f) + s.k); s.k += len(p)
    def done(s): return dict(pos=np.concatenate(s.p), nrm=np.concatenate(s.n), uv=np.concatenate(s.u), idx=np.concatenate(s.f)) if s.p else None
def tube(G, P, r, sides, T, foot, rnd, tile, cap):
    n = len(P); D = unit(np.gradient(P, axis=0)); ref = np.array([1., 0, 0]) if abs(D[0][0]) < .8 else np.array([0, 0, 1.]); s = unit(np.cross(D[0], ref)); rings, nor = [], []; a = np.linspace(0, 2 * math.pi, sides + 1)
    ph = rnd.uniform(0, 6.28, 3); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); reps = max(1, round(2 * math.pi * r[0] * (.8 if foot else 1) / tile)); v = 0; uvs = []
    for i in range(n):
        s = unit(s - D[i] * (s @ D[i])); b = np.cross(D[i], s); rr = np.full(sides + 1, r[i])
        if foot:                                    # the foot spreads into its roots; the stem is never quite round
            y = max(0., P[i][1]); fl = (T['flare'] - 1) * math.exp(-y / .16); rr = rr * (1 + fl * (.55 + .45 * np.cos(a * 5 + ph[0]) + .25 * np.cos(a * 3 + ph[1])) + .045 * np.cos(a * 2 + ph[2] + y * .8) + .035 * np.cos(a * 3 + ph[1] - y * 1.1))
        o = np.cos(a)[:, None] * s + np.sin(a)[:, None] * b; rings.append(P[i] + o * rr[:, None]); nor.append(o)
        if i: v += (L[i] - L[i - 1]) * reps / (2 * math.pi * max(.5 * (r[i] + r[i - 1]), .012)) * 1.0
        uvs.append(np.stack([a / (2 * math.pi) * reps, np.full(sides + 1, v)], 1))
    p = np.concatenate(rings); W = sides + 1; f = [[i * W + j, i * W + j + 1, (i + 1) * W + j + 1, i * W + j, (i + 1) * W + j + 1, (i + 1) * W + j] for i in range(n - 1) for j in range(sides)]; q = np.array(f).reshape(-1, 3)
    nn = np.zeros_like(p); fn = np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]])
    for c in range(3): np.add.at(nn, q[:, c], fn)
    g = nn.reshape(n, W, 3); g[:, 0] += g[:, -1]; g[:, -1] = g[:, 0]; nn = unit(g.reshape(-1, 3)); 
    if (nn * np.concatenate(nor)).sum() < 0: q = q[:, ::-1]; nn = -nn
    G.add(p, nn, np.concatenate(uvs), q)
def wood(T, N, par, kids, rad, load, ns, budget, rnd, level):
    S = strands(N, par, kids, load, rad, ns); lone = near5(N); S.sort(key=lambda s: - .35 * max(0, lone[s[-1]] - np.median(lone) * 1.3) - rad[s[min(1, len(s) - 1)]] - .05 * np.linalg.norm(N[s[-1]] - N[s[0]]) - (9 if s[0] == 0 else 0)); tol = (.010, .035, .08)[level]; sd = ((14, 8, 5, 3), (8, 5, 3, 3), (5, 3, 3, 3))[level]; G = Geo(); used = 0; need = [0]; tile = dict(broad=1.15, sal=1.0, pine=1.05)[T['bark']]
    for k, run in enumerate(S):
        if len(run) < 2: continue
        r = rad[run].copy(); main = run[0] == 0 and k == 0 or (T.get('stems') and run[0] == 0)
        if not main: r[0] = min(r[0], r[1] * 1.25)            # (a limb starts at its own thickness, a little swollen at the collar)
        P, r = curve(N[run], r, .10 if level == 0 else .2); foot = main and not T.get('stems')
        if foot: y = np.array([-.12, 0, .06, .14, .26, .45, .8]) if level == 0 else np.array([-.12, .0, .12, .4]); keep = P[:, 1] > y[-1] + .1; base = np.stack([np.interp(y, P[:, 1], P[:, c]) for c in range(3)], 1); rb = np.interp(y, P[:, 1], r); Q, q = simplify(P[keep], r[keep], tol); P, r = np.vstack([base, Q]), np.concatenate([rb, q])
        else: P, r = simplify(P, r, tol * min(1, .35 + r[0] * 8))
        big = r[min(1, len(r) - 1)]; sides = sd[0] if big > .12 else sd[1] if big > .045 else sd[2] if big > .02 else sd[3]; t = 2 * sides * (len(P) - 1)
        need[0] += t
        if used + t > budget: continue
        used += t; r[-1] *= .5; tube(G, P, r, sides, T, foot, rnd, tile, 0)
    if level == 0: print('  wood wants', need[0], 'gets', used)
    return G.done(), used

# ---- the leafy ends: how each picture is cut out (as little empty picture as can be)
def alpha(s): x, y, t = (round(q * AN) for q in s['at']); return ATL[y:y + t, x:x + t][::-1]          # row 0 at the foot
def cut(A, x0, x1, inner=None, room=2.):
    TN = len(A)       # smallest shape with level top and bottom and two slanted sides that holds the leaves between columns x0, x1
    ys, xs = np.nonzero(A[:, x0:x1] > .12); xs = xs + x0; lo, hi = max(0, ys.min() - room), min(TN, ys.max() + 1 + room); rows = np.unique(ys); L = np.array([xs[ys == y].min() for y in rows]) - room; Rr = np.array([xs[ys == y].max() for y in rows]) + 1 + room; out = []
    for side, E in ((-1, L), (1, Rr)):
        best = None
        for k in np.tan(np.linspace(-1.1, 1.1, 45)):
            b = (E - k * rows).min() if side < 0 else (E - k * rows).max(); a, c = b + k * lo, b + k * hi; area = side * (a + c)
            a, c = (max(a, 0), max(c, 0)) if side < 0 else (min(a, TN), min(c, TN))
            if best is None or area < best[0]: best = (area, a, c)
        out.append(best[1:])
    if inner is not None: out[inner] = ((x0 if inner == 0 else x1),) * 2
    (l0, l1), (r0, r1) = out; return np.array([[l0, lo], [r0, lo], [r1, hi], [l1, hi]]) / TN
CUTS = {}
def shapes(s, level):
    if (s['name'], level) not in CUTS:
        A = alpha(s); n = len(A); m = int(np.clip(s['base'][0], .2, .8) * n); CUTS[s['name'], level] = ([cut(A, 0, m, 1), cut(A, m, n, 0)], [cut(A, 0, n, None, (2, 5, 8)[level] * n / 512)])
    return CUTS[s['name'], level]
def leaves(T, tw, level, grow, only=2):
    near = INFO['sprays'][T['spray']]; sp = [s for s in near if s['far'] == (level > 0)] or near; tops = [s for s in sp if s['view'] == 'top']; sides = [s for s in sp if s['view'] == 'side']; p, u, f, card, k = [], [], [], [], 0
    for q, (B0, D, Nn, turn, sz, a, b, flip) in enumerate(tw):
        S = np.cross(D, Nn); S = unit(S)
        for which, s in ((0, tops[a % len(tops)]), (1, sides[b % len(sides)]))[:only]:
            halves, whole = shapes(s, level); x0, y0, t0 = s['at']; B = B0 - D * (s['half'] * .62 * sz * T['size'] * grow if s['far'] else 0); h = s['half'] * 2 * sz * T['size'] * grow; polys = halves if which == 0 and level == 0 and T['spray'] != 'pine' else whole      # (needles: more and smaller branch ends, each one piece)
            ax, ay = (S, Nn) if which == 0 else (-Nn, S); fold = .30 if which == 0 and level == 0 else 0; bend = .20
            for c in polys:
                x = (c[:, 0] - s['base'][0]) * h * flip; y = (c[:, 1] - s['base'][1]) * h
                P = B + D * y[:, None] + ax * x[:, None] - ay * (np.abs(x) * fold)[:, None] - np.array([0, 1., 0]) * (y * np.abs(y) / max(h, .01) * bend)[:, None]
                p.append(P); u.append(np.stack([x0 + c[:, 0] * t0, y0 + (1 - c[:, 1]) * t0], 1)); f += [[k, k + 1, k + 2], [k, k + 2, k + 3]]; card.append(np.tile(ay if which == 0 else ay, (4, 1))); k += 4
    return dict(pos=np.concatenate(p), uv=np.concatenate(u), idx=np.array(f), card=np.concatenate(card))
def twigs(T, N, par, kids, load, leaf, H, rnd):
    out = []; ids = np.nonzero(leaf >= 0)[0]; mid = np.array([0, N[ids][:, 1].min() + .35 * (H - N[ids][:, 1].min()), 0]); pine = T['spray'] == 'pine'
    for i in ids:
        D = unit(N[i] - N[par[i]]); o = N[i] - mid; o = unit(o * [1, .7, 1]); tip = not kids[i]
        if not tip: D = unit(D * .35 + rnd.normal(0, .55, 3) + o * .5)
        D = unit(D * .75 + o * .55 + np.array([0, .22 if not pine else .30, 0]) + rnd.normal(0, .22, 3)); show = rnd.random() < (.5 if not pine else .34)
        if show: D = unit(D * .45 + np.cross(o, [0, 1., 0]) * rnd.normal(0, .55) + np.array([0, rnd.uniform(-.35, .5), 0]) + o * .15)         # (half of them turn their face to who stands beside the tree; seen along their edge, leaves are only streaks)
        up = unit(np.array([0, .30, 0]) + o * 1.0 + rnd.normal(0, .3, 3)) if show else unit(np.array([0, T['up'], 0]) + o * .55 + rnd.normal(0, .42, 3)); Nn = unit(up - D * (up @ D)); sz = rnd.uniform(.82, 1.16) * (1 if tip else .9) * (1 if not pine else 1.10 - .50 * max(0, N[i][1] / H - .35) / .65)       # (a pine's young shoots at the top are short: it ends in a point)
        out.append((N[i] - D * .05 * T['size'], D, Nn, 0, sz, int(rnd.integers(99)), int(rnd.integers(99)), 1 if rnd.random() < .5 else -1))
    return out
# ---- how much open sky, and from which side, through the crown's own leaves
def openness(Q, tw, T, kind):
    s = INFO['sprays'][T['spray']][0]['half'] * T['size']; cell = s * .62; C = np.array([t[0] + t[1] * s * .95 for t in tw]); lo = C.min(0) - 2 * cell; dim = np.ceil((C.max(0) + 2 * cell - lo) / cell).astype(int) + 1; V = np.zeros(dim)
    for t in tw:
        for y in (.5, 1., 1.5):
            for x in (-.45, .45): q = t[0] + t[1] * s * y + np.cross(t[1], t[2]) * s * x; i = tuple(np.clip(((q - lo) / cell).astype(int), 0, dim - 1)); V[i] += (s * s * 1.6 * t[4] ** 2 / 6)
    dens = V / cell ** 3; m = 72; k = np.arange(m) + .5; y = 1 - 2 * k / m; ph = k * 2.39996; dirs = np.stack([np.sqrt(1 - y * y) * np.cos(ph), y, np.sqrt(1 - y * y) * np.sin(ph)], 1); w = np.clip(.45 + .75 * y, .08, None)
    tr = np.zeros((len(Q), m)); 
    for a, d in enumerate(dirs):
        od = np.zeros(len(Q))
        for st in range(1, 15): q = Q + d * cell * (st - .35); i = np.floor((q - lo) / cell).astype(int); ok = ((i >= 0) & (i < dim)).all(1); od[ok] += dens[i[ok, 0], i[ok, 1], i[ok, 2]] * cell
        tr[:, a] = np.exp(-.42 * od)
    ao = (tr * w).sum(1) / w.sum(); bent = (tr * w[:, None].T)[..., None] * dirs[None]; return ao, unit(bent.sum(1))
def cover(parts, uvA, d):                       # m2 of background hidden, from 6 sides: points strewn over every triangle, counted by pixel
    px = 803 / d; tot = 0
    pts = []
    for m, isleaf in parts:
        a, b, c = (m['pos'][m['idx'][:, k]] for k in range(3)); ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; n = np.maximum(1, np.ceil(ar * px * px * 5).astype(int)); w = np.repeat(np.arange(len(ar)), n); r = np.random.default_rng(1).random((len(w), 2)); s = np.sqrt(r[:, 0]); A, B = 1 - s, s * (1 - r[:, 1]); K = 1 - A - B
        P = a[w] * A[:, None] + b[w] * B[:, None] + c[w] * K[:, None]
        if isleaf: ua, ub, uc = (m['uv'][m['idx'][:, k]] for k in range(3)); U = ua[w] * A[:, None] + ub[w] * B[:, None] + uc[w] * K[:, None]; i = np.clip((U * AN).astype(int), 0, AN - 1); P = P[ATL[i[:, 1], i[:, 0]] > .5]
        pts.append(P)
    P = np.concatenate(pts)
    for k in range(6): t = k * 1.0472 + .3; x = P[:, 0] * math.cos(t) + P[:, 2] * math.sin(t); tot += len(np.unique(np.floor(x * px).astype(np.int64) * 100003 + np.floor(P[:, 1] * px).astype(np.int64))) / px / px
    return tot / 6
def sunstop(m, px=20, el=math.radians(31)):       # m2 of sunlight these leaves stop, from 6 sides, the November sun 31 degrees up
    a, b, c = (m['pos'][m['idx'][:, k]] for k in range(3)); ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; n = np.maximum(1, np.ceil(ar * px * px * 4).astype(int)); w = np.repeat(np.arange(len(ar)), n); r = np.random.default_rng(1).random((len(w), 2)); s = np.sqrt(r[:, 0]); X, Y = 1 - s, s * (1 - r[:, 1]); K = 1 - X - Y; tot = 0
    P = a[w] * X[:, None] + b[w] * Y[:, None] + c[w] * K[:, None]; ua, ub, uc = (m['uv'][m['idx'][:, k]] for k in range(3)); i = np.clip(((ua[w] * X[:, None] + ub[w] * Y[:, None] + uc[w] * K[:, None]) * AN).astype(int), 0, AN - 1); P = P[ATL[i[:, 1], i[:, 0]] > .5]
    for k in range(6): t = k * 1.047 + .3; f = np.array([math.cos(t), 0, math.sin(t)]); q = np.array([-math.sin(t), 0, math.cos(t)]); u = np.array([0, math.cos(el), 0]) - f * math.sin(el); tot += len(np.unique(np.floor(P @ q * px).astype(np.int64) * 100003 + np.floor(P @ u * px).astype(np.int64))) / px / px
    return tot / 6
def glb(path, meshes):
    ch, bv, ac, at = [], [], [], 0
    def put(a, typ, tgt, mm=False):
        nonlocal at; b = a.tobytes(); pad = -at % 4; ch.append(b'\0' * pad); at += pad; bv.append(dict(buffer=0, byteOffset=at, byteLength=len(b), target=tgt)); ch.append(b); at += len(b); d = dict(bufferView=len(bv) - 1, componentType={'f4': 5126, 'u2': 5123, 'u4': 5125}[a.dtype.str[1:]], count=len(a) if typ != 'SCALAR' or tgt == 34963 else len(a), type=typ)
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        ac.append(d); return len(ac) - 1
    ms = []
    for nm, m, mat in meshes: ms.append(dict(name=nm, primitives=[dict(attributes=dict(POSITION=put(m['pos'].astype('<f4'), 'VEC3', 34962, True), NORMAL=put(m['nrm'].astype('<f4'), 'VEC3', 34962), TEXCOORD_0=put(m['uv'].astype('<f4'), 'VEC2', 34962), _AO=put(m['ao'].astype('<f4'), 'SCALAR', 34962)), indices=put(m['idx'].astype('<u2' if len(m['pos']) < 65535 else '<u4').ravel(), 'SCALAR', 34963), material=mat)]))
    j = dict(asset=dict(version='2.0', generator='tools/vegetation/trees2/grow.py'), scene=0, scenes=[dict(nodes=list(range(len(ms))))], nodes=[dict(name=m['name'], mesh=i) for i, m in enumerate(ms)], meshes=ms, materials=[dict(name='leaves', doubleSided=True), dict(name='bark')], accessors=ac, bufferViews=bv, buffers=[dict(byteLength=at)]); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); body = b''.join(ch); body += b'\0' * (-len(body) % 4); j['buffers'][0]['byteLength'] = len(body)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(body)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(body), 0x004E4942) + body); return 28 + len(js) + len(body)

if __name__ == '__main__':
    crowns = json.load(open(HERE + '/crowns.json')); stats = {}
    for name, T in TREES.items():
        if ONLY and ONLY != name: continue
        rnd = np.random.default_rng(sum(map(ord, name))); N, par, kids, rad, load, leaf, ns, H = skeleton(T, np.array(crowns[name]), rnd); tw = twigs(T, N, par, kids, load, leaf, H, rnd); C = np.array([t[0] for t in tw]); meshes, note, full = [], [], None
        order = [int(np.argmax(C[:, 1]))]; d = np.linalg.norm(C - C[order[0]], axis=1)
        while len(order) < len(C): i = int(np.argmax(d)); order.append(i); d = np.minimum(d, np.linalg.norm(C - C[i], axis=1)); d[order] = -1
        for l in range(3):
            W, used = wood(T, N, par, kids, rad, load, ns, T['tris'][l], np.random.default_rng(3), l) if T['tris'][l] else (None, 0); tl = [tw[i] for i in sorted(order[:round(len(tw) * T.get('share', SHARE)[l])])]; grow = 1.
            if l:
                dist = (0, 32 * 1.2, 100 * 1.1)[l] / {'b': 1.5, 'p': 2., 's': 1.7}[name[0]] if not name.startswith('bush') else (0, 32, 60)[l]; want = cover(full, None, dist); lo, hi = .5, 2.4
                for k in range(9): grow = (lo + hi) / 2; L = leaves(T, tl, l, grow); c = cover([(L, True)] + ([(W, False)] if W else []), None, dist) / want; lo, hi = (lo, grow) if c > 1 else (grow, hi)
            L = leaves(T, tl, l, grow)
            if not l: full = [(L, True)] + ([(W, False)] if W else [])
            ao, bent = openness(L['pos'], tw, T, 0); out = unit(L['pos'] - np.array([0, H * .5, 0])); card = L['card'] * np.sign((L['card'] * (bent + out * .3)).sum(1, keepdims=True) + 1e-6); L['nrm'] = unit(bent * .75 + out * .30 + card * .28); L['ao'] = ao; meshes.append((f'{name}_leaves_{l}', L, 0))
            if W: a, _ = openness(W['pos'] + W['nrm'] * .02, tw, T, 0); W['ao'] = a * np.clip(.55 + np.maximum(W['pos'][:, 1], 0) * 1.6, .55, 1); meshes.append((f'{name}_trunk_{l}', W, 1))
            note.append(f"{len(L['idx'])}+{used} (x{grow:.2f})"); 
            if l == 0: st = dict(height=round(float(L['pos'][:, 1].max()), 2), r=round(float(np.hypot(L['pos'][:, 0], L['pos'][:, 2]).max()), 2), triangles=int(len(L['idx']) + used), ao=[round(float(x), 2) for x in np.percentile(ao, [5, 50, 95])])
        # what throws the shadow: as few leafy ends as stop about the sun the first trees did, or a little less, so spots of it still reach the road
        lo, hi = 8, len(tw)
        for k in range(9):
            m = (lo + hi) // 2; Sh = leaves(T, [tw[i] for i in order[:m]], 2, .9, 1)
            if sunstop(Sh) > T['shade']: hi = m
            else: lo = m
        if m > 280:
            lo, hi = .9, 1.8
            for k in range(7): size = (lo + hi) / 2; Sh = leaves(T, [tw[i] for i in order[:280]], 2, size, 1); lo, hi = (lo, size) if sunstop(Sh) > T['shade'] else (size, hi)
        Sh['nrm'] = np.tile(np.array([0., 1, 0]), (len(Sh['pos']), 1)); Sh['ao'] = np.ones(len(Sh['pos'])); meshes.append((f'{name}_shade', Sh, 0)); note.append(f"shade {len(Sh['idx'])}")
        b = glb(f'{OUT}/{name}.glb', meshes); stats[name] = st; print(name, ' | '.join(note), st, f'{b/1e6:.2f} MB', flush=True)
    json.dump(stats, open(f'{OUT}/stats.json', 'w'), indent=1)
