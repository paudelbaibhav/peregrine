"""Everything you see from outside, built onto the panels: seams, glass, lamps, grille, trims, mirrors, handles, wheels."""
import numpy as np
import body as B
import shell as H
from geo import *
from sdfkit import _inset

V = np.array


# ---- spots on the skin
def hits(O, D, far=3.0, n=200):
    """Where rays first meet the skin, and the skin's direction there (all rays at once; a miss is nan)."""
    O, D = np.atleast_2d(V(O, float)), np.atleast_2d(V(D, float)); D = np.broadcast_to(D / np.linalg.norm(D, axis=1, keepdims=True), O.shape); t = np.linspace(0, far, n); k = len(O)
    f = B.skin((O[:, None] + t[None, :, None] * D[:, None]).reshape(-1, 3)).reshape(k, n); x = (f[:, :-1] > 0) & (f[:, 1:] <= 0); ok = x.any(1); i = x.argmax(1); a, b = t[i], t[i + 1]
    for _ in range(22):
        c = (a + b) / 2; out = B.skin(O + c[:, None] * D) > 0; a, b = np.where(out, c, a), np.where(out, b, c)
    p = O + a[:, None] * D; q = normals(B.skin, p); p[~ok] = np.nan; q[~ok] = np.nan; return p, q
def hit(o, d, far=3.0):
    p, q = hits(o, d, far); return (None, None) if np.isnan(p[0, 0]) else (p[0], q[0])
def on_side(x, z): return hit((x, 1.6, z), (0, -1, 0))
def on_front(y, z): return hit((2.6, y, z), (-1, 0, 0))
def on_rear(y, z): return hit((-3.0, y, z), (1, 0, 0))
def on_top(x, y): return hit((x, y, 2.0), (0, 0, -1))
class Round:                       # points by (s, z) along the front or rear corner
    def __init__(s, rear=False): s.r, s.c = rear, {}
    def row(s, k):
        if k not in s.c:
            z = k * .004; sg = -1 if s.r else 1; C = V([1.35 * sg, .35, z]); a = np.linspace(-.42, 1.75, 110); U = np.stack([np.cos(a) * sg, np.sin(a), 0 * a], 1); p, nn = hits(C + U * 1.6, -U, 1.6); pts = np.c_[p, nn][~np.isnan(p[:, 0])]
            sv = (B.s_rear if s.r else B.s_front)(pts[:, :3]); o = np.argsort(sv); s.c[k] = (sv[o], pts[o])
        return s.c[k]

    def __call__(s, q, z, depth=0.0):
        i = int(np.floor(z / .004)); t = z / .004 - i; v = 0
        for k, w in ((i, 1 - t), (i + 1, t)): sv, pts = s.row(k); v = v + w * V([np.interp(q, sv, pts[:, j]) for j in range(6)])
        return v[:3] - depth * v[3:] / np.linalg.norm(v[3:])


def pod(rnd, o, depth, thick, bevel=.0016, step=.007):
    """A moulded lamp element: an outline in (s, z), laid on the body's curve at a depth, with a bevelled edge."""
    from scipy.spatial import Delaunay
    A = V(o, float); A = A if np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]) > 0 else A[::-1]; Q = []
    for i in range(len(A)): d = A[(i + 1) % len(A)] - A[i]; n = max(int(np.linalg.norm(d) / step), 1); Q += [A[i] + d * j / n for j in range(n)]
    Q = V(Q); f = poly([tuple(q) for q in A], 0); I = V(_inset(Q, bevel)); I = np.where((f(I[:, 0], I[:, 1]) < 0)[:, None], I, Q); lo, hi = Q.min(0), Q.max(0); g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2); g = g[f(g[:, 0], g[:, 1]) < -bevel - step * .4]; X = np.r_[I, g]; T = Delaunay(X).simplices; c = X[T].mean(1); fi = poly([tuple(q) for q in I], 0); T = T[fi(c[:, 0], c[:, 1]) < 0]
    P = V([rnd(s, z, depth) for s, z in X]); E = V([rnd(s, z, depth + bevel) for s, z in Q]); D = V([rnd(s, z, depth + thick) for s, z in Q]); n, k = len(X), len(Q); i = np.arange(k); j = (i + 1) % k; W = [T]
    for a_, b_ in ((i, n + i), (n + i, n + k + i)): W += [np.stack([a_, b_, b_[j]], 1), np.stack([a_, b_[j], a_[j]], 1)]
    m = shade(np.r_[P, E, D], np.concatenate(W), 30); out = rnd(A[0][0], A[0][1], 0) - rnd(A[0][0], A[0][1], .01)
    f_ = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]).sum(0)
    if f_ @ out < 0: T = T[:, ::-1]
    W[0] = T; c = P.mean(0); side = np.concatenate(W[1:]); R = np.r_[P, E, D]; sf = np.cross(R[side[:, 1]] - R[side[:, 0]], R[side[:, 2]] - R[side[:, 0]]); mid_ = R[side].mean(1); m2 = Q.mean(0); 
    if (sf * (mid_ - c)).sum() < 0: side = side[:, ::-1]
    return shade(R, np.concatenate([T, side]), 30)


LIP = [(.0008, .0008, .35), (.0024, .0036, .75), (.0028, .013, 1.0)]        # moulded plastic, thicker and rounder than steel
INSET = [(-.0004, .0012, .45), (-.001, .004, .9), (-.0012, .009, 1.0)]


def steel(book, name, m, mat='Sabre_Paint', parent='Car_Body', keep=None, both=True, at=(0, 0, 0)):
    """A painted panel: its face, the rolled edge in paint, then the dark return behind it."""
    e = hem(m, H.ROLL, keep); d = hem(m, H.ROLL + H.DEEP, keep)
    n = len(d.T) // 4; d = Mesh(d.P, d.T[3 * n:], N=d.N) if len(d.T) else d
    f = join([m, e])
    if both: f, d = join([f, f.mirrored()]), join([d, d.mirrored()])
    book.add(name, f, mat, parent, at); book.more(name, d, 'Sabre_Jamb')


def moulded(m, out, keep=None, lip=LIP):
    q = H.off(m, out); return join([q, hem(q, lip, keep)])


def bucket(m, depth, draft=.15, keep=None):
    """An opening: walls going in and a dark back."""
    w = hem(m, [(-.0015, .002, .7), (-depth * draft, depth, 1.0)], keep); w.N = -w.N; w.T = w.T[:, ::-1]
    k = m.copy(); k.P = m.P - m.N * depth; return w, k


def lattice(book_add, C, s, field, pitch, bar, lo, hi, out=.0, deep=.016):
    """A wide honeycomb of bevelled bars laid on the skin's front, kept inside `field` (y, z)."""
    pw, ph = pitch; segs = []; s = pw / 1.5                    # wide six-sided cells, every other column half a cell up
    for i in range(int((hi[0] - lo[0]) / pw) + 3):
        for j in range(-1, int((hi[1] - lo[1]) / ph) + 2):
            i2 = i - (int((hi[0] - lo[0]) / pw) + 3) // 2; cy, cz = i2 * pw, lo[1] + (j + .5 * (i2 % 2)) * ph
            v = [(cy - s / 2, cz + ph / 2), (cy + s / 2, cz + ph / 2), (cy + s, cz), (cy + s / 2, cz - ph / 2)]
            segs += [(v[0], v[1]), (v[1], v[2]), (v[2], v[3])]
    P, T = [], []
    for a, b in segs:
        a, b = V(a), V(b); t = np.linspace(0, 1, 9); q = a + (b - a) * t[:, None]; f = field(np.abs(q[:, 0]), q[:, 1])
        if (f > 0).all(): continue
        ins = f < 0
        if not ins.all():                        # end the bar at the frame
            ta = t[ins]; a, b = a + (b - a) * max(ta.min() - .12, 0), a + (b - a) * min(ta.max() + .12, 1)
        n = (b - a) / max(np.linalg.norm(b - a), 1e-9); u = V([-n[1], n[0]]); k = len(P)
        for e in (a, b):
            x = C(e[0], e[1])
            for w, dx in ((-bar * .5, -deep), (-bar * .5, -.004), (-bar * .22, 0), (bar * .22, 0), (bar * .5, -.004), (bar * .5, -deep)):
                p = e + u * w; P.append((x + out + dx, p[0], p[1]))
        for r in range(5): T += [(k + r, k + r + 1, k + r + 7), (k + r, k + r + 7, k + r + 6)]
    P, T = V(P), V(T)[:, ::-1]; return shade(P, T, 25)


def lamps(book, m):
    # ---- front
    F, R = Round(), Round(True)
    sf, sr = B.s_front, B.s_rear
    p = H.piece(m, H.LAMP_F); seal = p.copy(); cut(seal, B.lamp_f, B.skin, -.0045); seal.N = normals(B.skin, seal.P)
    c = B.lamp_f(seal.P[seal.T].mean(1)) < -.0045; lens, ring = seal.pick(c), seal.pick(~c)
    wall, back = bucket(p, .050, .10)
    def slab(poly_, depth, thick, base=lens):
        q = base.copy(); C = lambda P: poly_(sf(P), P[:, 2]); cut(q, C, B.skin); q.N = normals(B.skin, q.P); q = q.pick(C(q.P[q.T].mean(1)) < 0); q = H.off(q, -depth); return join([q, hem(q, [(.0004, .0006, .4), (.0012, .002, .9), (.0012, thick, 1)])])
    slab = lambda pts, d, t: pod(F, pts, d, t)
    chrome = slab([(.852, .753), (.915, .770), (.869, .740), (.836, .688), (.829, .669), (.842, .700)], .013, .02)
    amber = slab([(.876, .740), (.936, .765), (.940, .752), (.914, .708), (.884, .686), (.844, .666), (.836, .670)], .016, .012)
    cool = slab([(.757, .727), (.818, .742), (.812, .712), (.791, .672), (.766, .652), (.728, .642), (.741, .668), (.752, .698)], .016, .015)
    top_bar = slab([(.536, .6835), (.556, .6965), (.655, .727), (.735, .7455), (.816, .762), (.925, .788), (.905, .776), (.822, .7515), (.70, .7235), (.60, .6995), (.560, .6865)], .010, .012)
    hook = slab([(.822, .748), (.846, .7535), (.839, .714), (.818, .667), (.787, .641), (.736, .6275), (.603, .6165), (.605, .6235), (.73, .6365), (.768, .6485), (.796, .672), (.815, .713)], .011, .012)
    rim_ = slab([(.7495, .7245), (.7555, .7255), (.7505, .697), (.7395, .667), (.7265, .642), (.700, .632), (.640, .6275), (.640, .632), (.697, .637), (.7205, .6465), (.7335, .669), (.7445, .698)], .018, .010)
    ctr = F(.686, .676, .034); n = V([1, .20, 0]); n = n / np.linalg.norm(n)
    ball = turn([(.0, .020), (.009, .0185), (.017, .0145), (.022, .008), (.024, 0)], ctr, n, 28, 60)
    ring2 = turn([(.0245, -.004), (.0245, .004), (.027, .0065), (.0295, .004), (.0305, -.02)], ctr, n, 28)
    bowl = turn([(.0305, -.004), (.036, .003), (.0395, .0045), (.0405, .001)], ctr, n, 28)
    for sg, mir in (('L', False), ('R', True)):
        q = lambda a: a.mirrored() if mir else a
        book.add(f'Sabre_Headlamp_{sg}', q(H.off(lens, -.0004)), 'Sabre_LensClear')
        book.more(f'Sabre_Headlamp_{sg}', q(join([H.off(ring, .0002), hem(p, INSET)])), 'Sabre_GlossBlack')
        book.add(f'Sabre_Headlamp_{sg}_In', q(join([wall, back])), 'Sabre_LampBlack'); b = f'Sabre_Headlamp_{sg}_In'
        book.more(b, q(join([chrome, ring2, rim_])), 'Sabre_LampChrome'); book.more(b, q(cool), 'Sabre_LampRibs'); book.more(b, q(bowl), 'Sabre_LampBlack')
        book.more(b, q(ball), 'Sabre_HeadBeam')
        book.add(f'Sabre_DRL_{sg}', q(join([top_bar, hook])), 'Sabre_DRL'); book.add(f'Sabre_Indicator_F{sg}', q(amber), f'Sabre_Indicator_{sg}')
    # ---- rear
    p = H.piece(m, H.LAMP_R); wall, back = bucket(p, .045, .10)
    CB = [(.540, .950), (.556, .971), (.900, .957), (.908, .930), (.899, .891), (.842, .8765), (.615, .8425), (.437, .809), (.458, .836), (.616, .865), (.742, .892), (.731, .922), (.716, .9405)]       # the red band: a C lying on its back
    CL = [(.541, .931), (.700, .9235), (.676, .9035), (.498, .8635), (.486, .8635), (.515, .898)]
    cb, cl_ = poly(CB, .003), poly(CL, .002); RB, IN = lambda P: cb(sr(P), P[:, 2]), lambda P: cl_(sr(P), P[:, 2])
    refine(p, B.skin, .001, .003, 3); cut(p, RB, B.skin); cut(p, IN, B.skin); p.N = normals(B.skin, p.P); ce = p.P[p.T].mean(1); rd_ = RB(ce) < 0; cl = IN(ce) < 0
    red, clear, ring = p.pick(rd_), p.pick(cl), p.pick(~rd_ & ~cl)
    path = lambda pts, d: [R(s, z, d) for s, z in pts]
    slab_r = lambda pts, d, t: pod(R, pts, d, t); ins = lambda o, d: [tuple(q) for q in _inset(V(o), d)]
    guide = slab_r([(.556, .967), (.893, .9535), (.901, .930), (.893, .8955), (.838, .8815), (.612, .8475), (.455, .818), (.463, .8275), (.615, .8555), (.834, .889), (.884, .902), (.891, .930), (.885, .9445), (.560, .958)], .007, .008)
    stop = slab_r([(.566, .953), (.880, .9405), (.886, .930), (.880, .906), (.832, .894), (.615, .861), (.480, .832), (.474, .836), (.616, .8635), (.745, .8905), (.7335, .9235), (.718, .942), (.560, .950)], .018, .014)
    ind = slab_r([(.541, .929), (.696, .9215), (.679, .9075), (.600, .901), (.520, .9005)], .013, .02); rev = slab_r([(.516, .8965), (.600, .897), (.664, .902), (.498, .866), (.490, .867)], .013, .02)
    for sg, mir in (('L', False), ('R', True)):
        q = lambda a: a.mirrored() if mir else a; nm = f'Sabre_Taillamp_{sg}'
        book.add(nm, q(H.off(red, -.0004)), 'Sabre_LensRed'); book.more(nm, q(H.off(clear, -.0004)), 'Sabre_LensClear'); book.more(nm, q(join([ring, hem(H.piece(m, H.LAMP_R), INSET)])), 'Sabre_GlossBlack')
        book.add(nm + '_In', q(join([wall, back])), 'Sabre_LampBlack')
        book.add(f'Sabre_Tail_{sg}', q(guide), 'Sabre_TailLight'); book.add(f'Sabre_Stop_{sg}', q(stop), 'Sabre_BrakeLight')
        book.add(f'Sabre_Reverse_{sg}', q(rev), 'Sabre_ReverseLight'); book.add(f'Sabre_Indicator_R{sg}', q(ind), f'Sabre_Indicator_{sg}')


def grille(book, m):
    p = H.piece(m, H.GRILLE); k = H.mid(p); w, back = bucket(p, .075, .10, k)
    fr = p.copy(); cut(fr, B.grille, B.skin, -.013); fr.N = normals(B.skin, fr.P); fr = fr.pick(B.grille(fr.P[fr.T].mean(1)) > -.013)
    f2 = H.off(fr, .003); frm = join([f2, hem(f2, [(.0008, .001, .5), (.0014, .0035, .9), (.0014, .03, 1)], k)])
    both = lambda a: join([a, a.mirrored()])
    xs = {}
    def C(y, z):
        key = (round(abs(y), 3), round(z, 3))
        if key not in xs: q, _ = on_front(abs(y), z); xs[key] = q[0]
        return xs[key]
    g = lattice(None, C, None, lambda a, z: B.GRILLE(a, z) + .008, (.0715, .0425), .0100, (-.46, .474), (.46, .71), out=-.014)
    # the bar through the badge: wide in the middle, running to a point in the grille's corners
    ys = np.linspace(0, .420, 30); P, T = [], []; prof = [(-.030, -1), (-.004, -1), (.004, -.72), (.0065, -.1), (.0060, .5), (.0, 1), (-.030, 1)]
    for y in ys:
        k_ = y / .420; hi, lo = .652 - .013 * k_, .612 + .021 * k_; zc, hh = (hi + lo) / 2, (hi - lo) / 2; x = C(y, zc) - .004
        for dx, dz in prof: P.append((x + dx * (1 - .4 * k_), y, zc + dz * hh))
    n = len(prof)
    for i in range(len(ys) - 1):
        for j in range(n - 1): a = i * n + j; T += [(a, a + n, a + n + 1), (a, a + n + 1, a + 1)]
    W = [shade(V(P), V(T), 40)]
    wing = W[0]; f = wing.N[:, 0].mean()
    if f < 0: wing.T = wing.T[:, ::-1]; wing.N = -wing.N
    book.add('Sabre_Grille', g, 'Sabre_GrilleBlack', 'Sabre_Bumper_Front'); book.more('Sabre_Grille', both(join([w, back])), 'Sabre_Void'); book.more('Sabre_Grille', both(frm), 'Sabre_GlossBlack'); book.more('Sabre_Grille', both(wing), 'Sabre_BlackPlastic')
    # an empty oval where our own badge goes later
    for nm, c, d, par in (('Front', V([C(0, .622) + .004, 0, .622]), V([1, 0, .10]), 'Sabre_Bumper_Front'), ('Rear', None, None, 'Sabre_Trunk_Lid')):
        if c is None: c, d = on_rear(0, 1.004)
        u = V([0, 1.0, 0]); d = d / np.linalg.norm(d); v = np.cross(d, u); v /= np.linalg.norm(v); th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        rim = []; prof = [(1.0, -.004), (1.0, .003), (.96, .0052), (.90, .0052), (.87, .0035)]
        P = V([c + u * np.cos(t) * .070 * r + v * np.sin(t) * .036 * (r if r > .95 else r - .03) + d * h for t in th for r, h in prof]); n = len(prof); T = []
        for i in range(40):
            for j in range(n - 1): a, b = i * n + j, ((i + 1) % 40) * n + j; T += [(a, b, b + 1), (a, b + 1, a + 1)]
        o = shade(P, V(T), 40); s = np.sign((o.N @ d).sum()); o = o if s > 0 else Mesh(o.P, o.T[:, ::-1], N=-o.N)
        disc = V([c + d * .0036] + [c + u * np.cos(t) * .063 + v * np.sin(t) * .0305 + d * .0034 for t in th]); T = V([(0, 1 + i, 1 + (i + 1) % 40) for i in range(40)]); q = Mesh(disc, T, N=np.tile(d, (41, 1)))
        if (np.cross(disc[1] - disc[0], disc[2] - disc[0]) @ d) < 0: q.T = q.T[:, ::-1]
        book.add('Sabre_Badge_' + nm, o, 'Sabre_Chrome', par); book.more('Sabre_Badge_' + nm, q, 'Sabre_GlossBlack')
    # the corner openings (mesh above a shelf, the fog lamp below it) and the low intake
    F_ = Round()
    for tag_, nm, dp in ((H.FOG, 'Fog', .060), (H.SLOT, 'LowSlot', .095)):
        p = H.piece(m, tag_); k = H.mid(p) if tag_ == H.SLOT else None; w, back = bucket(p, dp, .10, k)
        book.add('Sabre_' + nm, both(join([w, back])), 'Sabre_Void', 'Sabre_Bumper_Front')
    g = lattice(None, C, None, lambda a, z: np.maximum(B.FOG(a + .55 * np.maximum(a - .70, 0) * .6, z) + .004, .371 - z), (.064, .036), .0068, (-.82, .165), (.82, .455), out=-.020)
    book.add('Sabre_FogMesh', g, 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    def blade(s0, s1, z0, z1, dep, back_, hh, n=26):       # a moulded shelf that follows the corner
        P, T = [], []; pr = [(back_, -hh), (dep + .003, -hh), (dep, -hh * .4), (dep, hh * .4), (dep + .003, hh), (back_, hh)]
        for t in np.linspace(0, 1, n):
            for d, h_ in pr: P.append(F_(s0 + (s1 - s0) * t, z0 + (z1 - z0) * t + h_, d))
        k = len(pr); T = [q for i in range(n - 1) for j in range(k - 1) for q in ((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1), (i * k + j, (i + 1) * k + j + 1, i * k + j + 1))]
        q = shade(V(P), V(T), 40); return q if q.N[:, 0].mean() > 0 else Mesh(q.P, q.T[:, ::-1], N=-q.N)
    sh = join([blade(.488, .820, .366, .365, .004, .058, .0065), blade(.555, .640, .345, .345, .030, .058, .0035), blade(.575, .640, .322, .322, .030, .058, .0035), blade(.60, .815, .285, .284, .014, .058, .004)])
    book.more('Sabre_FogMesh', both(sh), 'Sabre_BlackPlastic')
    P, T = [], []
    for sg in (1,):
        for y, zz in ((ys_, .343) for ys_ in np.linspace(0, .455, 26)):
            x = C(y, zz) - .022
            for dx, dz in ((-.05, -.006), (0, -.0055), (.004, 0), (0, .0055), (-.05, .006)): P.append((x + dx, y, zz + dz))
        T = [q for i in range(25) for j in range(4) for q in ((i * 5 + j, i * 5 + j + 5, i * 5 + j + 6), (i * 5 + j, i * 5 + j + 6, i * 5 + j + 1))]
    q = shade(V(P), V(T), 35); q = q if q.N[:, 0].mean() > 0 else Mesh(q.P, q.T[:, ::-1], N=-q.N); bars = [both(q)]
    for y in (.0, .105, .21, .315): bars += [box((C(y, .335) - .062, y * sg, .336), (.022, .0022, .052), .001) for sg in ((1, -1) if y else (1,))]
    book.add('Sabre_LowBars', join(bars), 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    for sg in (1, -1):
        nm = 'Sabre_FogLamp_' + ('L' if sg > 0 else 'R'); m_ = (lambda a: a) if sg > 0 else (lambda a: a.mirrored())
        hou = pod(F_, [(.655, .3505), (.722, .352), (.733, .341), (.731, .314), (.722, .305), (.666, .3055), (.650, .322)], .020, .030); lens_ = pod(F_, [(.661, .3465), (.719, .348), (.728, .339), (.726, .317), (.719, .3095), (.669, .310), (.656, .324)], .0175, .010)
        book.add(nm, m_(hou), 'Sabre_LampChrome', 'Sabre_Bumper_Front'); book.more(nm, m_(lens_), 'Sabre_FogBeam')
    # the small winglets low on the corners
    p, n = on_side(1.862, .245); f = solid(lambda P: smax(rbox(np.stack([P[:, 0] - 1.862 + .35 * (P[:, 1] - p[1]), P[:, 1] - p[1] - .008, P[:, 2] - .240 - .15 * (P[:, 0] - 1.862)], 1), (0, 0, 0), (.045, .022, .012), .008), -(P[:, 1] - p[1] + .035), .004), (1.77, p[1] - .06, .20), (1.95, p[1] + .06, .29), .008, 16, .003, 1)
    book.add('Sabre_Winglets', both(f), 'Sabre_BlackPlastic', 'Sabre_Bumper_Front')


def wheel(front):
    """One wheel, axle along y, outside towards +y, middle at 0: (rim, tyre, disc, caliper, nuts, cap)."""
    R, rr, hw = B.R_TYRE, .2286, .1225
    y0 = .090                                            # the face of the rim, out from the wheel's middle
    pol = lambda deg, r: V([-r * np.sin(np.radians(deg)), r * np.cos(np.radians(deg))])             # angles as you see them from outside, clockwise from the top
    ARMS = [(6.5, .040, 6.5, .238, .0125, .0098, 0), (18.0, .056, 33.0, .094, .0110, .0128, 0), (33.0, .094, 32.0, .238, .0128, .0215, .0005), (35.0, .098, 60.5, .238, .0066, .0068, .0055)]
    def sector(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; r = np.hypot(x, z); q = np.stack([x, z], 1); f = np.full(len(P), 9.0)
        face = y0 - .030 * (1 - np.clip(r / .222, 0, 1) ** 1.6)          # dished towards the hub
        for k in (-72, 0, 72):
            for a0, r0, a1, r1, w0, w1, drop in ARMS:
                a, b = pol(a0 + k, r0), pol(a1 + k, r1); e = b - a; t = np.clip((q - a) @ e / (e @ e), 0, 1); d = np.linalg.norm(q - a - t[:, None] * e, axis=1) - (w0 + (w1 - w0) * t)
                g = smax(d, y - (face - drop), .006); g = smax(g, (face - drop - .032) - y, .005); f = smin(f, np.maximum(g, r - .2335), .007)
        hub = smax(r - .066, np.maximum(y - (y0 - .031), (y0 - .075) - y), .010)
        for k in range(-1, 2):                                   # wells round the nuts
            c = pol(45 + 72 * k, .0572); w_ = np.hypot(x - c[0], z - c[1]) - .0135; f = np.maximum(f, np.maximum(-w_, -9 + 0 * w_) * (y > y0 - .056) - 9 * (y <= y0 - .056)); hub = smax(hub, np.maximum(-w_, (y0 - .055) - y), .003)
        f = smin(f, hub, .010)
        lip = np.maximum(np.abs(r - .3345) - .0045, np.abs(y - (y0 - .012)) - .013)
        return smin(f, lip, .009)
    w = np.pi / 5
    m = nets(sector, (-.152, y0 - .085, .0), (.152, y0 + .006, .242), .0062)
    a = lambda s: (lambda P: s * P[:, 0] * np.cos(w) - P[:, 2] * np.sin(w))
    refine(m, sector, deg=14, tiny=.0025, rounds=2)
    for s in (1, -1):
        cut(m, a(s), sector); m = m.pick(a(s)(m.P[m.T].mean(1)) < 0)
    m.N = normals(sector, m.P, 2e-4); m = thin(m, .0003, .006)
    # what faces the brake is never seen: drop the back faces deep inside
    fn = m.N[m.T].mean(1); m = m.pick(~((fn[:, 1] < -.75)))
    rim = [move(m, rot((0, 1, 0), 72 * k)) for k in range(5)]
    rim.append(turn([(.230, .083), (.2335, .0995), (.2380, .1020), (.2440, .1015), (.2472, .0985), (.2456, .092), (.238, .088), (.233, .070), (.222, .045), (.219, .0), (.219, -.075), (.2365, -.100), (.244, -.104)], seg=72, angle=50))
    inner = turn([(.2175, -.075), (.2175, .0), (.2205, .045), (.2305, .071)], seg=48, angle=60); inner = inner if (inner.N[:, [0, 2]] * inner.P[:, [0, 2]]).sum() < 0 else Mesh(inner.P, inner.T[:, ::-1], N=-inner.N)
    s = [(.2455, .0905), (.2505, .1060), (.2550, .1120), (.2610, .1168), (.270, .1212), (.281, .1236), (.293, .1228), (.304, .1185), (.3125, .1125), (.3178, .1055), (.3215, .0985), (.3245, .0900)]
    t = [(.3262, .0780), (.3266, .0640), (.3190, .0620), (.3190, .0525), (.3269, .0505), (.3270, .0170), (.3190, .0150), (.3190, .0050), (.3270, .0030)]
    prof = s + t; prof = prof + [(r, -y) for r, y in prof[::-1]]
    ty = turn(prof, seg=88, angle=38); r = np.hypot(ty.P[:, 0], ty.P[:, 2])
    # pictures: across 0..1 = left bead to right bead, round 0..1 = once round
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(V(prof), axis=0), axis=1))]; arc /= arc[-1]
    th = np.linspace(0, 1, 89); n = len(prof); uv = np.stack([np.repeat(th, n), np.tile(arc, 89)], 1)
    q = turn(prof, seg=88, angle=38, uv=True); q.UV = q.UV * [-1, 1]; ty = q
    rd, wd = (.1575, .030) if front else (.145, .018); yb = .028
    disc = [turn([(.074, yb), (rd - .001, yb), (rd, yb - .001), (rd, yb - wd * .34), (rd - .012, yb - wd * .34), (rd - .012, yb - wd * .66), (rd, yb - wd * .66), (rd, yb - wd), (.074, yb - wd)], seg=64, angle=30)]
    hat = [turn([(.0, y0 - .062), (.066, y0 - .062), (.072, y0 - .066), (.074, yb)], seg=40, angle=40)]
    # one floating caliper, two pistons in front and one behind
    ra = rd - .022; A = np.radians(100 if front else 80); half = .36 if front else .27
    def cal(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; r = np.hypot(x, z); th = np.arctan2(z, x); d = np.arctan2(np.sin(th - (np.pi if front else 0) + (.12 if front else -.12)), np.cos(th - (np.pi if front else 0) + (.12 if front else -.12)))
        w = np.abs(d) * ra - half * ra
        f = smax(smax(w, r - (rd + .020), .012), (rd - .062) - r, .012); f = smax(f, np.abs(y - (yb - wd / 2)) - (.052 if front else .042), .010)
        slot = np.maximum(np.abs(y - (yb - wd / 2)) - wd / 2 - .004, r - (rd + .006)); f = smax(f, -slot, .003)
        win = np.maximum(np.abs(d) * ra - half * ra * .42, np.abs(y - (yb - wd / 2)) - .018); f = smax(f, -np.maximum(win, rd - .01 - r), .004)
        for k in ((-.5, .5) if front else (0,)):
            c = k * half * .95; px = np.cos((np.pi if front else 0) - (.12 if front else -.12) + c) * (rd - .028); pz = np.sin((np.pi if front else 0) - (.12 if front else -.12) + c) * (rd - .028)
            f = smin(f, np.maximum(np.hypot(x - px, z - pz) - .020, np.abs(y - (yb + .030)) - .012), .006)
        return f
    sg = -1 if front else 1; lo, hi = sorted((sg * (rd - .10), sg * (rd + .03)))
    cm = solid(cal, (lo, -.06, -.085), (hi, .09, .085), .0062, 16, .003, 1)
    nuts = join([turn([(.0085, 0), (.0085, .014), (.0070, .017), (0, .0175)], (pol(45 + 72 * k, .0572)[0], y0 - .056, pol(45 + 72 * k, .0572)[1]), (0, 1, 0), 6, 30) for k in range(5)])
    cap = turn([(0, y0 - .0255), (.018, y0 - .026), (.027, y0 - .0275), (.0295, y0 - .033)], seg=32, angle=50)
    return dict(rim=join(rim), barrel=inner, tyre=ty, disc=join(disc), hat=join(hat), caliper=cm, nuts=nuts, cap=cap)


def wheels(book):
    for ax_, tr, tags, front in ((B.AX, B.TRACK_F, ('FL', 'FR'), True), (-B.AX, B.TRACK_R, ('RL', 'RR'), False)):
        w = wheel(front)
        for tg, sg in zip(tags, (1, -1)):
            at = V([ax_, sg * tr / 2, B.R_TYRE]); f = (lambda m: m) if sg > 0 else mir_uv
            put = lambda m: move(f(m), None, at); same = put if sg > 0 else (lambda m: move(m, rot((0, 0, 1), 180), at))       # rims are one casting for both sides, so the right one is turned, not mirrored
            book.node(f'Wheel_{tg}', 'Car', at); book.node(f'Wheel_{tg}_Steer', f'Wheel_{tg}', at); book.node(f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer', at)
            S_, T_ = f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer'
            book.add(f'Sabre_Rim_{tg}', same(w['rim']), 'Sabre_Rim', S_, at); book.more(f'Sabre_Rim_{tg}', put(w['barrel']), 'Sabre_RimInner'); book.more(f'Sabre_Rim_{tg}', same(w['nuts']), 'Sabre_Chrome'); book.more(f'Sabre_Rim_{tg}', put(w['cap']), 'Sabre_GlossBlack')
            book.add(f'Sabre_Tyre_{tg}', put(w['tyre']), 'Sabre_Tyre', S_, at); book.add(f'Sabre_Disc_{tg}', put(w['disc']), 'Sabre_Disc', S_, at); book.add(f'Sabre_DiscHat_{tg}', put(w['hat']), 'Sabre_RimInner', S_, at)
            book.add(f'Sabre_Caliper_{tg}', put(w['caliper']), 'Sabre_Caliper', T_, at)


def mir_uv(m):
    q = m.mirrored()
    if hasattr(m, 'UV'): q.UV = [1, 0] + m.UV * [-1, 1]
    return q


def mirrors(book):
    """Door mirrors: a shaped shell on a black foot. The glass is its own piece: the game puts a live picture on it."""
    p, n = on_side(.665, .925); c = V([.527, .908, 1.003])
    def shell_(P):
        q = P - c; x, y, z = q[:, 0], q[:, 1], q[:, 2]; t = np.clip((y + .11) / .22, 0, 1)
        h = .071 * (1 - .32 * t ** 2); L = .100 * (1 - .50 * t ** 1.6)
        f = (np.sqrt((np.maximum(x + .03, 0) / L) ** 2 + (z / h) ** 2 + 1e-6) - 1) * .05; f = smax(f, np.abs(y) - .112, .035); return smax(f, -x - .036, .008)
    F, open_ = shell_, lambda P: (c[0] - .029) - P[:, 0]
    m = thin(solid(F, c - [.05, .13, .075], c + [.10, .13, .075], .0095, 11, .003, 2), .0003); low = lambda P: P[:, 2] - (c[2] - .026 - .010 * (P[:, 1] - c[1]) / .1)
    cut(m, open_, F); cut(m, low, F); m.N = normals(F, m.P); m = m.pick(open_(m.P[m.T].mean(1)) < 0); b = low(m.P[m.T].mean(1)) < 0; lip = hem(m, [(.0012, .0006, .4), (.0022, .0030, .85), (.0010, .0055, 1), (-.004, .0070, 1), (-.012, .0075, 1)])
    foot = solid(lambda P: smin(capsule(P, (p[0] - .005, p[1] - .01, .922), (c[0] + .030, c[1] - .035, c[2] - .056), .021), rbox(P, (p[0] - .010, p[1] - .010, .918), (.050, .020, .015), .012), .03), (p[0] - .13, p[1] - .06, .88), (p[0] + .10, c[1] + .02, 1.03), .010, 14, .004, 1)
    ys = np.linspace(-.105, .102, 9); zs = np.linspace(-1, 1, 7); P = []
    for y in ys:
        t = np.clip((y + .11) / .22, 0, 1); hh = (.071 * (1 - .32 * t ** 2) - .0055) * np.sqrt(max(0, 1 - max(0, abs(y) - .082) ** 2 / .016 ** 2 * .35))
        for z in zs: P.append((-.0245, y, z * hh))
    P = V(P); k = len(zs); T = V([t for i in range(8) for j in range(6) for t in ((i * k + j, i * k + j + 1, (i + 1) * k + j + 1), (i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j))])
    gl = Mesh(P + c, T, N=np.tile([-1.0, 0, 0], (len(P), 1))); lo, hi = P[:, 1:].min(0), P[:, 1:].max(0); gl.UV = (P[:, 1:] - lo) / (hi - lo)
    if np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])[0] > 0: gl.T = gl.T[:, ::-1]
    # a thin repeater lamp along the outer edge
    rep = tube([c + V([.036, .060, -.012]), c + V([.022, .092, -.011]), c + V([.004, .108, -.010])], .0032, 8)
    at = (.62, p[1], .93)
    for sg, f in (('L', lambda a: a), ('R', mir_uv)):
        A = at if sg == 'L' else (at[0], -at[1], at[2])
        book.add(f'Sabre_Mirror_{sg}', f(m.pick(~b)), 'Sabre_Paint'); book.more(f'Sabre_Mirror_{sg}', f(join([m.pick(b), lip, foot])), 'Sabre_BlackPlastic')
        book.add(f'Sabre_MirrorGlass_{sg}', f(gl), 'Sabre_Mirror_' + sg); book.add(f'Sabre_Repeater_{sg}', f(rep), f'Sabre_Indicator_{sg}')


def handles(book):
    for (x, z), nm, par in zip(B.HANDLES, ('F', 'R'), ('Door_Front', 'Door_Rear')):
        p, n = on_side(x - .115, z); q, _ = on_side(x + .115, z); y0 = max(p[1], q[1]) + .006; tl = (q[1] - p[1]) / .23
        def F(P):
            u, y, v = P[:, 0] - x, P[:, 1] - (y0 + tl * (P[:, 0] - x)), P[:, 2] - z; t = np.clip(np.abs(u) / .10, 0, 1); f = rbox(np.stack([u, y + .007 * t ** 3, v], 1), (0, 0, 0), (.098, .0065, .0125), .0062); return f
        m = solid(F, (x - .115, y0 - .03, z - .025), (x + .115, y0 + .02, z + .025), .0062, 14, .0025, 1)
        for sg, f in (('L', lambda a: a), ('R', lambda a: a.mirrored())): book.add(f'Sabre_Handle_{nm}{sg}', f(m), 'Sabre_Paint', f'Sabre_{par}_{sg}')


def trims(book, m):
    keep = H.mid(m); both = lambda a: join([a, a.mirrored()])
    # wheel arches and sills in textured black plastic
    a = moulded(H.piece(m, H.ARCH), .005); r_ = thin(H.relief(H.piece(m, H.SILL), B.relief_s), .0004); s = join([r_, hem(r_, LIP, lambda q: q[:, 1] > .55)])
    book.add('Sabre_ArchTrim', both(a), 'Sabre_BlackPlastic'); book.add('Sabre_Sills', both(s), 'Sabre_BlackPlastic')
    rf = H.relief(H.piece(m, H.BLACK_F), B.relief_f, B.FOLDS_F); rr = H.relief(H.piece(m, H.BLACK_R), B.relief_r, B.FOLDS_R); rf, rr = thin(rf, .0004), thin(rr, .0004); bf, br = join([rf, hem(rf, LIP, keep)]), join([rr, hem(rr, LIP, keep)])
    book.add('Sabre_LowerFront', both(bf), 'Sabre_BlackPlastic', 'Sabre_Bumper_Front'); book.add('Sabre_LowerRear', both(br), 'Sabre_BlackPlastic', 'Sabre_Bumper_Rear')
    cw = H.relief(H.piece(m, H.COWL), B.tray, [(C, lv, None) for C, lvs in ((B.tray_hood, (.004, .010, .016)), (B.tray_glass, (.006, .014, .022))) for lv in lvs], .008); cw = join([cw, hem(cw, LIP, keep)]); ch = moulded(H.piece(m, H.CHANNEL), -.002); book.add('Sabre_Cowl', both(join([cw, ch])), 'Sabre_BlackPlastic')
    for tg, d, mt in ((H.POD, .045, 'Sabre_Void'), (H.DIFF, .05, 'Sabre_Void'), (H.EXH, .060, 'Sabre_Void'), (H.VENT, .022, 'Sabre_Void')):
        p = H.off(H.piece(m, tg), .007); w, b = bucket(p, d, .05, H.mid(p) if tg == H.DIFF else None); book.more('Sabre_LowerRear' if tg != H.VENT else 'Sabre_ArchTrim', both(join([w] if tg == H.EXH else [w, b])), mt); book.more('Sabre_LowerRear', both(b), 'Sabre_Satin') if tg == H.EXH else None
    # three slats in the vent behind the front wheel
    sl = []
    for (x0, z0), (x1, z1) in (((1.128, .674), (1.076, .680)), ((1.098, .635), (1.012, .640)), ((1.056, .588), (.978, .592)), ((1.020, .540), (.948, .5405))):
        a_, _ = on_side(x0, z0); b_, n_ = on_side(x1, z1); c = (a_ + b_) / 2; e = b_ - a_; L = np.linalg.norm(e); e /= L; u_ = np.cross(n_, e); sl.append(box(c - n_ * .006, (L / 2, .016, .0030), .0015, np.stack([e, n_, np.cross(e, n_)], 1)))
    book.more('Sabre_ArchTrim', both(join(sl)), 'Sabre_BlackPlastic')
    fins, R_ = [], Round(True)
    g = lattice(None, lambda y, z: -on_rear(abs(y), z)[0][0], None, lambda a, z: B.DIFF(a, z) + .001, (.030, .018), .0035, (-.05, .41), (.05, .465), out=-.004, deep=.01); g.P[:, 0] *= -1; g.N[:, 0] *= -1; g.T = g.T[:, ::-1]; fins.append(g)
    for y in (.205, .290, -.205, -.290):
        q, _ = on_rear(abs(y), .405); fins.append(box((q[0] + .008, y, .402), (.020, .0055, .036), .003, rot((0, 1, 0), -6)))
    for sg in (1, -1):
        mm = (lambda a: a) if sg > 0 else (lambda a: a.mirrored())
        for z, s0 in ((.552, .60), (.520, .645), (.488, .69)):
            fins.append(mm(pod(R_, [(s0, z - .005), (.800, z - .005), (.800, z + .005), (s0 - .012, z + .005)], .012, .03)))
        book.add('Sabre_Reflector_' + ('L' if sg > 0 else 'R'), mm(pod(R_, [(.566, .6155), (.690, .609), (.722, .596), (.741, .576), (.580, .586)], .010, .02)), 'Sabre_Reflector', 'Sabre_Bumper_Rear')
        c, cn = on_side(-1.698, .540); e = V([1.0, 0, 0]) - cn * cn[0]; e /= np.linalg.norm(e); up = np.cross(cn, e); up = up if up[2] > 0 else -up
        mk = plate(rounded([(-.037, -.063), (-.018, -.067), (.000, -.005), (.041, .061), (.015, .065), (-.027, .023)], 5), .004, .0015, c + cn * .0125, e, up); mk = mk if (mk.N @ cn).sum() > 0 else Mesh(mk.P, mk.T[:, ::-1], N=-mk.N); book.more('Sabre_Reflector_' + ('L' if sg > 0 else 'R'), mk if sg > 0 else mk.mirrored(), 'Sabre_Reflector')
    book.more('Sabre_LowerRear', join(fins), 'Sabre_BlackPlastic')
    # wheel wells
    tubs = []
    for ax_ in (B.AX, -B.AX):
        pr = [(.374, .30), (.374, -.215)]; t = turn([(.376, .0), (.376, .15), (.376, .24), (.376, .285), (.376, .31), (.376, .33), (.376, .345)], (ax_, .555, B.R_TYRE), (0, 1, 0), 40, 60); t.N, t.T = -t.N, t.T[:, ::-1]
        if (t.N[:, 2] * (t.P[:, 2] - B.R_TYRE)).sum() > 0: t.N, t.T = -t.N, t.T[:, ::-1]
        t = t.pick(t.P[t.T].mean(1)[:, 2] > .17); w = turn([(0, 0), (.376, 0)], (ax_, .557, B.R_TYRE), (0, 1, 0), 40); w = w if w.N[:, 1].mean() > 0 else Mesh(w.P, w.T[:, ::-1], N=-w.N); w = w.pick(w.P[w.T].mean(1)[:, 2] > .12); w.P[:, 2] = np.maximum(w.P[:, 2], .168); tubs += [q_.pick((B.skin(q_.P) < -.004)[q_.T].all(1)) for q_ in (t, w)]
    book.add('Sabre_WheelWells', both(join(tubs)), 'Sabre_Liner')
    # exhaust: four tips
    for sg in (1, -1):
        for y in (.505, .593):
            q, _ = on_rear(y, .335); x = q[0] - .020; o = [(.0330, .10), (.0330, .008), (.0355, -.002), (.0380, .004), (.0385, .012), (.0385, .14)]
            t = turn(o, (x, y * sg, .334), (1, 0, 0), 36, 50); c = t.P - V([x, y * sg, .334]); r = np.hypot(c[:, 1], c[:, 2]); dirn = np.where(r > .0355, 1, -1); s = (t.N[:, 1:] * c[:, 1:]).sum(1) * dirn
            if s.sum() < 0: t.N, t.T = -t.N, t.T[:, ::-1]
            nm = f"Sabre_Exhaust_{'L' if sg > 0 else 'R'}{int(y * 100)}"; book.add(nm, t, 'Sabre_Chrome', 'Sabre_Bumper_Rear', at=(x, y * sg, .334)); b = turn([(0, .10), (.0331, .10)], (x, y * sg, .334), (1, 0, 0), 24); b = b if b.N[:, 0].mean() < 0 else Mesh(b.P, b.T[:, ::-1], N=-b.N); book.more(nm, b, 'Sabre_Void')
    # fin on the roof
    # (a loft: rows from its thin front to its upright back, each a flank that is hollow at the foot and round at the top)
    t = np.linspace(0, 1, 15) ** .9; a = np.linspace(0, np.pi, 21); rows = []
    for u in t:
        x = -.998 - .190 * u; h = .054 * u ** 1.25 + .0015; w = .0265 * np.sin(np.pi * np.clip(u * .86 + .02, 0, 1)) ** .7; ca = np.cos(a)
        y = w * np.sign(ca) * (.30 * np.abs(ca) ** .6 + .70 * np.abs(ca) ** 4); z = h * (1 - np.abs(ca) ** 5) ** .9; rows.append([[x - .010 * u * (1 - z_ / h), y_, on_top(x, abs(y_))[0][2] - .0015 + z_] for y_, z_ in zip(y, z)])
    R = V(rows); q = len(a); i, j = np.meshgrid(np.arange(len(t) - 1), np.arange(q - 1), indexing='ij'); k_ = (i * q + j).ravel(); T = [np.stack([k_, k_ + q, k_ + q + 1], 1), np.stack([k_, k_ + q + 1, k_ + 1], 1)]
    f = shade(R.reshape(-1, 3), np.concatenate(T), 60); f = f if (f.N[:, 2]).sum() > 0 else Mesh(f.P, f.T[:, ::-1], N=-f.N); e = R[-1]; g = shade(e, V([t_ for j_ in range(q // 2) for t_ in ((j_, j_ + 1, q - 1 - j_), (j_ + 1, q - 2 - j_, q - 1 - j_)) if len(set(t_)) == 3]), 60); g = g if g.N[:, 0].sum() < 0 else Mesh(g.P, g.T[:, ::-1], N=-g.N)
    book.add('Sabre_Fin', join([f, g]), 'Sabre_Paint')
    # rear plate with its lamp housing, wipers
    q, n = on_rear(0, .832); zz = np.cross(n, V([0, 1.0, 0])); zz = zz if zz[2] > 0 else -zz; pl = plate([(-.155, -.078), (.155, -.078), (.155, .078), (-.155, .078)], .003, .001, q + n * .004, V([0, -1.0, 0]), zz, True)
    book.add('Sabre_Plate', pl, 'Sabre_Plate', 'Sabre_Trunk_Lid')
    # the wipers, parked: each a node of its own that turns about its pivot (carview.js lays it on the glass at every angle). As on the real
    # car they are one long and one short flat blade (64 and 41 cm) that lie in the dark band along the foot of the glass, nearly one after the other, so the driver
    # hardly sees them; each arm lies under its blade and holds it by the middle; the pivots stand sunk in the tray, ahead of the glass.
    # y runs to the left; w is how far up the glass from the point (1.0, .98), h how far off it
    n = V([np.sin(np.radians(27)), 0, np.cos(np.radians(27))]); up = V([-n[2], 0, n[0]]); O = V([1.0, 0, .98])
    def at(y, w, h): p, _ = hit(O + V([0, y, 0]) + up * w + n * .25, -n, .6); return p + n * h
    def lay(pr, ys, ws, hs, wide):          # a bar: its section (across, up) at every station
        q = len(pr); P = V([at(y, w + a * s_, h + b) for y, w, h, s_ in zip(ys, ws, hs, wide) for a, b in pr]); T = [t for i in range(len(ys) - 1) for j in range(q) for t in ((i * q + j, (i + 1) * q + j, (i + 1) * q + (j + 1) % q), (i * q + j, (i + 1) * q + (j + 1) % q, i * q + (j + 1) % q))]
        e = (len(ys) - 1) * q; T += [(0, j, j + 1) for j in range(1, q - 1)] + [(e, e + j + 1, e + j) for j in range(1, q - 1)]; return shade(P, V(T), 40)
    for nm, (y0, w0), (ya, wa), (yb, wb) in (('L', (.462, .000), (.440, .043), (-.200, .017)), ('R', (-.050, -.046), (-.150, .003), (-.556, .051))):
        o = at(y0, w0, -.010); g = np.linspace(0, 1, 17); ys, ws = ya + (yb - ya) * g, wa + (wb - wa) * g; thin_ = 1 - .45 * np.abs(2 * g - 1) ** 4
        rub = lay([(-.0012, .0008), (.0012, .0008), (.0022, .0065), (-.0022, .0065)], ys, ws, 0 * g, 1 + 0 * g); body = lay([(-.0062, .0062), (.0062, .0062), (.0050, .0092), (.0006, .0135), (-.0040, .0098)], ys, ws, 0 * g, thin_)
        ym, wm = (ya + yb) / 2, (wa + wb) / 2; t = np.linspace(0, 1, 11); L_ = lambda a, b: a + (b - a) * t
        arm = lay([(-.0080, 0), (.0080, 0), (.0062, .0062), (-.0062, .0062)], L_(y0, ym), L_(w0, wm - .001) - .004 * np.sin(np.pi * t), .001 + .0125 * S(t / .25), 1 - .42 * t)
        d = .021 * np.sign(yb - ya); m_ = (wb - wa) / (yb - ya); hold = lay([(-.0085, 0), (.0085, 0), (.0085, .0100), (.0050, .0135), (-.0050, .0135), (-.0085, .0100)], V([ym - d, ym + d]), V([wm - d * m_, wm + d * m_]), V([.0050, .0050]), V([1, 1]))
        cap_ = turn([(0, .020), (.0095, .0192), (.0125, .015), (.0135, .004), (.0135, -.020)], o, n, 20, 40); ws_ = [m if (((m.P[m.T].mean(1) - m.P.mean(0)) * m.N[m.T].mean(1)).sum(1)).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N) for m in (rub, body, arm, hold)]
        book.add('Sabre_Wiper_' + nm, join(ws_ + [cap_]), 'Sabre_BlackPlastic', at=o)
    sp = solid(B.spoiler, (-2.42, -.52, 1.03), (-2.08, .52, 1.17), .011, 12, .003, 2); sp = sp.pick(B.skin(sp.P[sp.T].mean(1)) > -.004); book.add('Sabre_Spoiler', sp, 'Sabre_Paint', 'Sabre_Trunk_Lid')
    # the fuel flap's round seam, right side only
    t = np.linspace(0, 2 * np.pi, 60, endpoint=False); pts = [on_side(-1.596 + .098 * np.cos(a), .853 + .098 * np.sin(a)) for a in t]; book.add('Sabre_FuelFlap', tube([(q - n_ * .0008) * [1, -1, 1] for q, n_ in pts], .0019, 6, True), 'Sabre_Void')


def frame_to(n):
    """Turns a box whose thin side faces +x so that it faces n."""
    n = n / np.linalg.norm(n); u = np.cross([0, 0, 1.0], n); u /= np.linalg.norm(u); return np.stack([n, u, np.cross(n, u)], 1)


def finer(g, C, lv, cell=.016):
    """Smaller triangles along the line C = lv, so that a cut there follows it round a corner instead of cutting the corner off."""
    from sdfkit import _edges, split
    for _ in range(9):
        U, te = _edges(g.T); A, B_ = g.P[U[:, 0]], g.P[U[:, 1]]; mid_ = (A + B_) / 2; L = np.linalg.norm(A - B_, axis=1); mark = (L > cell) & (np.abs(C(mid_) - lv) < np.maximum(L * .55, .01)); lon = te[np.arange(len(te)), L[te].argmax(1)]
        for _ in range(3): mark[lon[mark[te].any(1)]] = True
        if not mark.any(): break
        split(g, mark, U, te, project(B.skin, mid_[mark], 2))


def glass(book, m):
    both = lambda a: join([a, a.mirrored()]); k = H.mid(m)
    band = H.piece(m, H.BAND); b = H.off(band, -.0004); e = hem(band, [(.0003, .0008, .5), (.0004, .003, 1), (.0004, .008, 1)])
    book.add('Sabre_WindowFrames', both(join([b, e])), 'Sabre_GlossBlack')
    p = H.off(H.piece(m, H.PANE), -.0045)
    x = p.P[p.T].mean(1)[:, 0]
    for nm, s in (('Front', x > -.30), ('Rear', (x <= -.30) & (H.divider(p.P[p.T].mean(1)) > 0)), ('Quarter', H.divider(p.P[p.T].mean(1)) <= 0)):
        q = p.pick(s)
        for sg, f in (('L', lambda a: a), ('R', lambda a: a.mirrored())): book.add(f'Sabre_Glass_{nm}_{sg}', f(q), 'Sabre_Glass', 'Car_Body')
    for tg, C, nm, w in ((H.WSCREEN, B.windscreen, 'Windscreen', .030), (H.BGLASS, B.backglass, 'Back', .028)):
        g = H.piece(m, tg); e = hem(g, [(.0, .002, 1), (.0, .010, 1)], k); finer(g, C, -w); cut(g, C, B.skin, -w); g.N = normals(B.skin, g.P); c = C(g.P[g.T].mean(1)); fr, pane = thin(g.pick(c > -w), .0006), thin(g.pick(c <= -w), .0006)
        book.add('Sabre_Glass_' + nm, both(H.off(pane, -.0025)), 'Sabre_Glass'); book.add('Sabre_Frit_' + nm, both(join([H.off(fr, -.0022), e])), 'Sabre_GlossBlack')
        i = H.off(fr, -.0040); book.add('Cabin_Frit_' + nm, both(Mesh(i.P, i.T[:, ::-1], i.tag, -i.N)), 'Sabre_Void')          # (the game draws one side only: without this the band is not there from the seat)


def panels(book, m):
    k = H.mid(m); P = lambda *t: H.piece(m, *t)
    steel(book, 'Sabre_Body_Shell', P(H.BODY), keep=k)
    steel(book, 'Sabre_Hood', P(H.HOOD), keep=k); steel(book, 'Sabre_Trunk_Lid', P(H.LID), keep=k)
    steel(book, 'Sabre_Bumper_Front', P(H.BUMP_F), keep=k); steel(book, 'Sabre_Bumper_Rear', P(H.BUMP_R), keep=k)
    for tg, nm in ((H.DOOR_F, 'Door_Front'), (H.DOOR_R, 'Door_Rear')):
        d = P(tg); steel(book, f'Sabre_{nm}_L', d, both=False); steel(book, f'Sabre_{nm}_R', d.mirrored(), both=False)
    s = P(H.STRIP); book.add('Sabre_TailStrip', join([a for q in [join([s, hem(s, INSET, k)])] for a in (q, q.mirrored())]), 'Sabre_GlossBlack')
    # behind every gap: the same strip, 14 mm in, black, so no daylight shows through
    g = P(H.SEAM); g = H.off(g, -.014); book.add('Sabre_SeamBacks', join([g, g.mirrored()]), 'Sabre_Void')
    mo = P(H.MOUTH); w, b = bucket(mo, .09, .02, k); book.add('Sabre_ScoopMouth', join([a for q in (w, b) for a in (q, q.mirrored())]), 'Sabre_Void', 'Sabre_Hood')
    v = []
    for y in (-.206, -.103, 0, .103, .206):
        q, n = on_front(abs(y), .885); v.append(box((q[0] - .030, y, .884), (.022, .0025, .026), .001))
    book.add('Sabre_ScoopVanes', join(v), 'Sabre_GrilleBlack', 'Sabre_Hood')


def build(book, cell=.026):
    m = H.cut_skin(cell); panels(book, m); glass(book, m); lamps(book, m); grille(book, m); trims(book, m); mirrors(book); handles(book); wheels(book); return m
