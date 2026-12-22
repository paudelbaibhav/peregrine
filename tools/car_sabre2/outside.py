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
            z = k * .004; sg = -1 if s.r else 1; C = V([1.35 * sg, .35, z]); a = np.linspace(-.3, 1.75, 90); U = np.stack([np.cos(a) * sg, np.sin(a), 0 * a], 1); p, nn = hits(C + U * 1.6, -U, 1.6); pts = np.c_[p, nn][~np.isnan(p[:, 0])]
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
    chrome = slab(([(.80, .741), (.955, .780), (.94, .762), (.885, .738), (.80, .640), (.76, .628), (.79, .700)]), .014, .02)
    amber = slab(([(.872, .724), (.957, .757), (.915, .706), (.862, .660), (.838, .652)]), .017, .012)
    cool = slab(([(.705, .704), (.785, .729), (.795, .720), (.765, .640), (.742, .622), (.722, .618), (.735, .655)]), .016, .015)
    drl = tube([F(s, z, .012) for s, z in [(.572, .6645), (.63, .682), (.70, .7035), (.77, .7245), (.80, .7335)]], [.0025, .0042, .0048, .0048, .0044], 10)
    drl2 = tube([F(s, z, .012) for s, z in [(.803, .7335), (.800, .715), (.783, .675), (.768, .644), (.752, .628), (.72, .612), (.68, .604)]], [.0044, .0048, .0048, .0046, .004, .0034, .0028], 10)
    ctr = F(.688, .655, .030); n = V([1, .18, 0]); n = n / np.linalg.norm(n)
    ball = turn([(.0, .020), (.009, .0185), (.017, .0145), (.022, .008), (.024, 0)], ctr, n, 28, 60)
    ring2 = turn([(.0245, -.004), (.0245, .004), (.027, .0065), (.0295, .004), (.0305, -.02)], ctr, n, 28)
    bowl = turn([(.0305, -.004), (.040, .004), (.047, .0055), (.048, .002)], ctr, n, 28)
    for sg, mir in (('L', False), ('R', True)):
        q = lambda a: a.mirrored() if mir else a
        book.add(f'Sabre_Headlamp_{sg}', q(H.off(lens, -.0004)), 'Sabre_LensClear')
        book.more(f'Sabre_Headlamp_{sg}', q(join([H.off(ring, .0002), hem(p, INSET)])), 'Sabre_GlossBlack')
        book.add(f'Sabre_Headlamp_{sg}_In', q(join([wall, back])), 'Sabre_LampBlack'); b = f'Sabre_Headlamp_{sg}_In'
        book.more(b, q(join([chrome, ring2])), 'Sabre_LampChrome'); book.more(b, q(cool), 'Sabre_LampRibs'); book.more(b, q(bowl), 'Sabre_LampBlack')
        book.more(b, q(ball), 'Sabre_HeadBeam')
        book.add(f'Sabre_DRL_{sg}', q(join([drl, drl2])), 'Sabre_DRL'); book.add(f'Sabre_Indicator_F{sg}', q(amber), f'Sabre_Indicator_{sg}')
    # ---- rear
    p = H.piece(m, H.LAMP_R); wall, back = bucket(p, .045, .10)
    inner = poly([(.665, .918), (.845, .925), (.80, .885), (.715, .848), (.585, .812), (.578, .818)], .004); IN = lambda P: inner(sr(P), P[:, 2])
    refine(p, B.skin, .001, .003, 3); cut(p, B.lamp_r, B.skin, -.004); cut(p, IN, B.skin); p.N = normals(B.skin, p.P); ce = p.P[p.T].mean(1); rim = B.lamp_r(ce) > -.004; cl = IN(ce) < 0
    red, clear, ring = p.pick(~rim & ~cl), p.pick(cl), p.pick(rim)
    path = lambda pts, d: [R(s, z, d) for s, z in pts]
    guide = tube(path([(.505, .789), (.56, .801), (.66, .825), (.74, .846), (.82, .876), (.885, .908), (.93, .935), (.945, .951), (.935, .957), (.89, .957), (.80, .9525), (.70, .9475), (.632, .9435)], .010), .0052, 10)
    guide2 = tube(path([(.530, .782), (.62, .803), (.74, .834), (.84, .872), (.93, .923), (.978, .957)], .018), .0038, 8)
    def slab_r(poly_, depth, thick, src):
        q = src.copy(); C = lambda P: poly_(sr(P), P[:, 2]); cut(q, C, B.skin); q.N = normals(B.skin, q.P); q = q.pick(C(q.P[q.T].mean(1)) < 0); q = H.off(q, -depth); return join([q, hem(q, [(.0004, .0006, .4), (.0012, .002, .9), (.0012, thick, 1)])])
    slab_r = lambda pts, d, t: pod(R, pts, d, t)
    stop = slab_r([(.52, .790), (.70, .830), (.83, .876), (.955, .954), (.965, .966), (.80, .956), (.64, .949), (.632, .937), (.80, .942), (.895, .944), (.80, .888), (.70, .846), (.555, .812)], .022, .014)
    rev = slab_r([(.668, .911), (.822, .9175), (.782, .889), (.650, .884)], .013, .02); ind = slab_r([(.642, .878), (.768, .8825), (.722, .858), (.585, .8205)], .013, .02)
    for sg, mir in (('L', False), ('R', True)):
        q = lambda a: a.mirrored() if mir else a; nm = f'Sabre_Taillamp_{sg}'
        book.add(nm, q(H.off(red, -.0004)), 'Sabre_LensRed'); book.more(nm, q(H.off(clear, -.0004)), 'Sabre_LensClear'); book.more(nm, q(join([ring, hem(H.piece(m, H.LAMP_R), INSET)])), 'Sabre_GlossBlack')
        book.add(nm + '_In', q(join([wall, back])), 'Sabre_LampBlack')
        book.add(f'Sabre_Tail_{sg}', q(join([guide, guide2])), 'Sabre_TailLight'); book.add(f'Sabre_Stop_{sg}', q(stop), 'Sabre_BrakeLight')
        book.add(f'Sabre_Reverse_{sg}', q(rev), 'Sabre_ReverseLight'); book.add(f'Sabre_Indicator_R{sg}', q(ind), f'Sabre_Indicator_{sg}')


def grille(book, m):
    p = H.piece(m, H.GRILLE); k = H.mid(p); w, back = bucket(p, .075, .10, k)
    fr = p.copy(); cut(fr, B.grille, B.skin, -.020); fr.N = normals(B.skin, fr.P); fr = fr.pick(B.grille(fr.P[fr.T].mean(1)) > -.020)
    f2 = H.off(fr, .003); frm = join([f2, hem(f2, [(.0008, .001, .5), (.0014, .0035, .9), (.0014, .03, 1)], k)])
    both = lambda a: join([a, a.mirrored()])
    xs = {}
    def C(y, z):
        key = (round(abs(y), 3), round(z, 3))
        if key not in xs: q, _ = on_front(abs(y), z); xs[key] = q[0]
        return xs[key]
    g = lattice(None, C, None, lambda a, z: B.GRILLE(a, z) + .014, (.066, .046), .0085, (-.5, .40), (.5, .66), out=-.012)
    # the wing bar through the badge
    W = []
    for sg in (1,):
        ys = np.linspace(0, .455, 24); top_, bot = [], []
        prof = [(-.024, -.012), (-.004, -.0125), (.0035, -.009), (.006, 0), (.0035, .008), (-.004, .012), (-.024, .012)]; P, T = [], []
        for y in ys:
            zc = .592 - .006 * (y / .45) ** 2; k_ = 1 - .45 * (y / .455); x = C(y, zc) - .002
            for dx, dz in prof: P.append((x + dx, y, zc + dz * k_))
        n = len(prof)
        for i in range(len(ys) - 1):
            for j in range(n - 1): a = i * n + j; T += [(a, a + n, a + n + 1), (a, a + n + 1, a + 1)]
        W.append(shade(V(P), V(T), 50))
    wing = W[0]; f = wing.N[:, 0].mean()
    if f < 0: wing.T = wing.T[:, ::-1]; wing.N = -wing.N
    book.add('Sabre_Grille', g, 'Sabre_GrilleBlack', 'Sabre_Bumper_Front'); book.more('Sabre_Grille', both(join([w, back])), 'Sabre_Void'); book.more('Sabre_Grille', both(frm), 'Sabre_GlossBlack'); book.more('Sabre_Grille', both(wing), 'Sabre_Satin')
    # an empty oval where our own badge goes later
    for nm, c, d, par in (('Front', V([C(0, .592) + .003, 0, .592]), V([1, 0, .10]), 'Sabre_Bumper_Front'), ('Rear', None, None, 'Sabre_Trunk_Lid')):
        if c is None: c, d = on_rear(0, .972)
        u = V([0, 1.0, 0]); d = d / np.linalg.norm(d); v = np.cross(d, u); v /= np.linalg.norm(v); th = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        rim = []; prof = [(1.0, -.004), (1.0, .003), (.96, .0052), (.90, .0052), (.87, .0035)]
        P = V([c + u * np.cos(t) * .064 * r + v * np.sin(t) * .034 * (r if r > .95 else r - .03) + d * h for t in th for r, h in prof]); n = len(prof); T = []
        for i in range(40):
            for j in range(n - 1): a, b = i * n + j, ((i + 1) % 40) * n + j; T += [(a, b, b + 1), (a, b + 1, a + 1)]
        o = shade(P, V(T), 40); s = np.sign((o.N @ d).sum()); o = o if s > 0 else Mesh(o.P, o.T[:, ::-1], N=-o.N)
        disc = V([c + d * .0036] + [c + u * np.cos(t) * .057 + v * np.sin(t) * .0285 + d * .0034 for t in th]); T = V([(0, 1 + i, 1 + (i + 1) % 40) for i in range(40)]); q = Mesh(disc, T, N=np.tile(d, (41, 1)))
        if (np.cross(disc[1] - disc[0], disc[2] - disc[0]) @ d) < 0: q.T = q.T[:, ::-1]
        book.add('Sabre_Badge_' + nm, o, 'Sabre_Chrome', par); book.more('Sabre_Badge_' + nm, q, 'Sabre_GlossBlack')
    # corner pods and the low slot
    for tag_, nm, dp in ((H.FOG, 'Fog', .055), (H.SLOT, 'LowSlot', .085)):
        p = H.piece(m, tag_); k = H.mid(p) if tag_ == H.SLOT else None; w, back = bucket(p, dp, .12, k); lip = hem(p, [(-.0008, .001, .6), (-.0016, .004, 1)], k); lip.N, lip.T = -lip.N, lip.T[:, ::-1]
        book.add('Sabre_' + nm, both(join([w, back])), 'Sabre_Void', 'Sabre_Bumper_Front')
    g = lattice(None, C, None, lambda a, z: np.maximum(B.FOG(a, z) + .004, .262 - z), (.058, .040), .0075, (-.85, .165), (.85, .40), out=-.018)
    book.add('Sabre_FogMesh', g, 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    bars = []
    for z in (.193, .222, .252):
        y1 = .44 if z > .2 else .40; ys = np.linspace(-y1, y1, 25); path = V([(C(y, z) - .030, y, z) for y in ys]); P, T = [], []
        for q in path:
            for dx, dz in ((-.03, -.005), (0, -.0045), (.004, 0), (0, .0045), (-.03, .005)): P.append(q + V([dx, 0, dz]))
        for i in range(24):
            for j in range(4): a = i * 5 + j; T += [(a, a + 5, a + 6), (a, a + 6, a + 1)]
        q = shade(V(P), V(T), 35); q = q if q.N[:, 0].mean() > 0 else Mesh(q.P, q.T[:, ::-1], N=-q.N); bars.append(q)
    book.add('Sabre_LowBars', join(bars), 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    fog = []
    for sg in (1, -1):
        c = V([C(.735, .218) - .022, .735 * sg, .218]); d = V([1, .25 * sg, 0]); d /= np.linalg.norm(d)
        book.add('Sabre_FogLamp_' + ('L' if sg > 0 else 'R'), join([turn([(.036, -.05), (.036, .004), (.033, .007), (.029, .005), (.028, 0)], c, d, 28)]), 'Sabre_GlossBlack', 'Sabre_Bumper_Front')
        book.more('Sabre_FogLamp_' + ('L' if sg > 0 else 'R'), turn([(0, .006), (.015, .005), (.028, .001)], c, d, 28, 60), 'Sabre_HeadBeam')


def wheel(front):
    """One wheel, axle along y, outside towards +y, middle at 0: (rim, tyre, disc, caliper, nuts, cap)."""
    R, rr, hw = B.R_TYRE, .2286, .1225
    y0 = .090                                            # the face of the rim, out from the wheel's middle
    def sector(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; r = np.hypot(x, z); th = np.arctan2(x, z)
        face = y0 - .030 * (1 - np.clip(r / .21, 0, 1) ** 1.6)          # dished towards the hub
        def spoke(a0, a1, w0, w1, drop, thick):
            t = np.clip((r - .045) / .17, 0, 1.1); a = a0 + (a1 - a0) * t; d = np.abs(np.arctan2(np.sin(th - a), np.cos(th - a))) * np.maximum(r, .03); w = w0 + (w1 - w0) * t
            top_ = face - drop; g = smax(d - w, y - top_, .007); g = smax(g, (top_ - thick) - y, .006); return np.maximum(g, np.maximum(.03 - r, r - .2215))
        f = spoke(0, 0, .0125, .0215, 0, .034)
        for s in (-1, 1): f = smin(f, spoke(s * .20, s * .43, .0075, .0080, .0035, .030), .009)
        hub = smax(r - .064, np.maximum(y - (y0 - .031), (y0 - .075) - y), .010)
        for k in range(-1, 2):                                   # wells round the nuts
            a = np.pi / 5 + 2 * np.pi / 5 * k; q = np.hypot(x - .050 * np.sin(a), z - .050 * np.cos(a)) - .0125; hub = smax(hub, np.minimum(-q, 1) if False else np.maximum(-q, (y0 - .055) - y), .003)
        f = smin(f, hub, .012)
        lip = np.maximum(np.abs(r - .2205) - .0045, np.abs(y - (y0 - .012)) - .013)
        return smin(f, lip, .010)
    w = np.pi / 5
    m = nets(sector, (-.145, y0 - .085, .0), (.145, y0 + .006, .230), .0062)
    a = lambda s: (lambda P: s * P[:, 0] * np.cos(w) - P[:, 2] * np.sin(w))
    refine(m, sector, deg=14, tiny=.0025, rounds=2)
    for s in (1, -1):
        cut(m, a(s), sector); m = m.pick(a(s)(m.P[m.T].mean(1)) < 0)
    m.N = normals(sector, m.P, 2e-4); m = thin(m, .0003, .006)
    # what faces the brake is never seen: drop the back faces deep inside
    fn = m.N[m.T].mean(1); m = m.pick(~((fn[:, 1] < -.75)))
    rim = [move(m, rot((0, 1, 0), 72 * k)) for k in range(5)]
    rim.append(turn([(.218, .083), (.2215, .0995), (.2265, .1020), (.2325, .1015), (.2355, .0985), (.2340, .092), (.226, .088), (.221, .070), (.210, .045), (.207, .0), (.207, -.075), (.2245, -.100), (.232, -.104)], seg=72, angle=50))
    inner = turn([(.2055, -.075), (.2055, .0), (.2085, .045), (.2185, .071)], seg=48, angle=60); inner = inner if (inner.N[:, [0, 2]] * inner.P[:, [0, 2]]).sum() < 0 else Mesh(inner.P, inner.T[:, ::-1], N=-inner.N)
    s = [(.2340, .0905), (.2405, .1065), (.2450, .1120), (.2520, .1165), (.262, .1210), (.276, .1240), (.290, .1225), (.303, .1180), (.312, .1120), (.3175, .1055), (.3215, .0985), (.3245, .0900)]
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
    nuts = join([turn([(.0085, 0), (.0085, .014), (.0070, .017), (0, .0175)], (.050 * np.sin(np.pi / 5 * (2 * k + 1)), y0 - .056, .050 * np.cos(np.pi / 5 * (2 * k + 1))), (0, 1, 0), 6, 30) for k in range(5)])
    cap = turn([(0, y0 - .0255), (.018, y0 - .026), (.027, y0 - .0275), (.0295, y0 - .033)], seg=32, angle=50)
    return dict(rim=join(rim), barrel=inner, tyre=ty, disc=join(disc), hat=join(hat), caliper=cm, nuts=nuts, cap=cap)


def wheels(book):
    for ax_, tr, tags, front in ((B.AX, B.TRACK_F, ('FL', 'FR'), True), (-B.AX, B.TRACK_R, ('RL', 'RR'), False)):
        w = wheel(front)
        for tg, sg in zip(tags, (1, -1)):
            at = V([ax_, sg * tr / 2, B.R_TYRE]); f = (lambda m: m) if sg > 0 else mir_uv
            put = lambda m: move(f(m), None, at)
            book.node(f'Wheel_{tg}', 'Car', at); book.node(f'Wheel_{tg}_Steer', f'Wheel_{tg}', at); book.node(f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer', at)
            S_, T_ = f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer'
            book.add(f'Sabre_Rim_{tg}', put(w['rim']), 'Sabre_Rim', S_, at); book.more(f'Sabre_Rim_{tg}', put(w['barrel']), 'Sabre_RimInner'); book.more(f'Sabre_Rim_{tg}', put(join([w['nuts']])), 'Sabre_Chrome'); book.more(f'Sabre_Rim_{tg}', put(w['cap']), 'Sabre_GlossBlack')
            book.add(f'Sabre_Tyre_{tg}', put(w['tyre']), 'Sabre_Tyre', S_, at); book.add(f'Sabre_Disc_{tg}', put(w['disc']), 'Sabre_Disc', S_, at); book.add(f'Sabre_DiscHat_{tg}', put(w['hat']), 'Sabre_RimInner', S_, at)
            book.add(f'Sabre_Caliper_{tg}', put(w['caliper']), 'Sabre_Caliper', T_, at)


def mir_uv(m):
    q = m.mirrored()
    if hasattr(m, 'UV'): q.UV = [1, 0] + m.UV * [-1, 1]
    return q


def mirrors(book):
    """Door mirrors: a shaped shell on a black foot. The glass is its own piece: the game puts a live picture on it."""
    p, n = on_side(.615, .965); c = V([.560, p[1] + .125, 1.005])
    def shell_(P):
        q = P - c; x, y, z = q[:, 0], q[:, 1], q[:, 2]; t = np.clip((y + .11) / .22, 0, 1)
        h = .058 * (1 - .30 * t ** 2); L = .092 * (1 - .45 * t ** 1.6)
        f = (np.sqrt((np.maximum(x + .03, 0) / L) ** 2 + (z / h) ** 2 + 1e-6) - 1) * .05; f = smax(f, np.abs(y) - .112, .035); return smax(f, -x - .036, .008)
    F, open_ = shell_, lambda P: (c[0] - .029) - P[:, 0]
    m = thin(solid(F, c - [.05, .13, .075], c + [.10, .13, .075], .0095, 11, .003, 2), .0003); low = lambda P: P[:, 2] - (c[2] - .026 - .010 * (P[:, 1] - c[1]) / .1)
    cut(m, open_, F); cut(m, low, F); m.N = normals(F, m.P); m = m.pick(open_(m.P[m.T].mean(1)) < 0); b = low(m.P[m.T].mean(1)) < 0; lip = hem(m, [(.0012, .0006, .4), (.0022, .0030, .85), (.0010, .0055, 1), (-.004, .0070, 1), (-.012, .0075, 1)])
    foot = solid(lambda P: smin(capsule(P, (p[0] + .035, p[1] - .02, .955), (c[0] + .004, c[1] - .055, c[2] - .040), .019), rbox(P, (p[0] + .015, p[1] - .012, .945), (.055, .022, .016), .012), .03), (p[0] - .11, p[1] - .06, .90), (p[0] + .10, c[1] + .02, 1.03), .010, 14, .004, 1)
    ys = np.linspace(-.105, .102, 9); zs = np.linspace(-1, 1, 7); P = []
    for y in ys:
        t = np.clip((y + .11) / .22, 0, 1); hh = (.058 * (1 - .30 * t ** 2) - .0050) * np.sqrt(max(0, 1 - max(0, abs(y) - .082) ** 2 / .016 ** 2 * .35))
        for z in zs: P.append((-.0245, y, z * hh))
    P = V(P); k = len(zs); T = V([t for i in range(8) for j in range(6) for t in ((i * k + j, i * k + j + 1, (i + 1) * k + j + 1), (i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j))])
    gl = Mesh(P + c, T, N=np.tile([-1.0, 0, 0], (len(P), 1))); lo, hi = P[:, 1:].min(0), P[:, 1:].max(0); gl.UV = (P[:, 1:] - lo) / (hi - lo)
    if np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])[0] > 0: gl.T = gl.T[:, ::-1]
    # a thin repeater lamp along the outer edge
    rep = tube([c + V([.036, .060, -.012]), c + V([.022, .092, -.011]), c + V([.004, .108, -.010])], .0032, 8)
    at = (.60, p[1], .96)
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
    a = moulded(H.piece(m, H.ARCH), .008); s = moulded(H.piece(m, H.SILL), .010, lambda q: q[:, 1] > .55)
    book.add('Sabre_ArchTrim', both(a), 'Sabre_BlackPlastic'); book.add('Sabre_Sills', both(s), 'Sabre_BlackPlastic')
    bf = moulded(H.piece(m, H.BLACK_F), .007, keep); br = moulded(H.piece(m, H.BLACK_R), .007, keep)
    book.add('Sabre_LowerFront', both(bf), 'Sabre_BlackPlastic', 'Sabre_Bumper_Front'); book.add('Sabre_LowerRear', both(br), 'Sabre_BlackPlastic', 'Sabre_Bumper_Rear')
    for tg, d in ((H.POD, .035), (H.DIFF, .06)):
        p = H.off(H.piece(m, tg), .007); w, b = bucket(p, d, .10, H.mid(p) if tg == H.DIFF else None); book.more('Sabre_LowerRear', both(join([w, b])), 'Sabre_Void')
    fins = []
    for y in (.0, .20, .32, -.20, -.32):
        q, _ = on_rear(abs(y), .285); fins.append(box((q[0] + .050, y, .285), (.050, .004, .028), .002, rot((0, 1, 0), -6)))
    for sg in (1, -1):
        for z in (.425, .465): q, _ = on_rear(.77, z); fins.append(box((q[0] + .010, .775 * sg, z), (.012, .040, .005), .002, rot((0, 0, 1), 28 * sg)))
        q, n = on_rear(.735, .540); n = n * [1, sg, 1]; book.add('Sabre_Reflector_' + ('L' if sg > 0 else 'R'), move(box((0, 0, 0), (.006, .060, .016), .003, frame_to(n)), None, q * [1, sg, 1] - n * .006), 'Sabre_Reflector', 'Sabre_Bumper_Rear')
        q, n = on_side(-1.745, .505); n = n * [1, sg, 1]; q = q * [1, sg, 1]; mk = plate([(-.016, -.042), (.004, -.045), (.022, .030), (.004, .046)], .004, .001, q + n * .008, V([-1.0, 0, 0]) if sg < 0 else V([1.0, 0, 0]), V([0, 0, 1.0]))
        c, cn = on_side(-1.750, .505); e = V([1.0, 0, 0]) - cn * cn[0]; e /= np.linalg.norm(e); up = np.cross(cn, e); up = up if up[2] > 0 else -up
        mk = plate(rounded([(.028, -.050), (.008, -.053), (-.025, .025), (-.012, .053), (.002, .043)], 5), .004, .0015, c + cn * .0125, e, up); mk = mk if (mk.N @ cn).sum() > 0 else Mesh(mk.P, mk.T[:, ::-1], N=-mk.N); book.more('Sabre_Reflector_' + ('L' if sg > 0 else 'R'), mk if sg > 0 else mk.mirrored(), 'Sabre_Reflector')
    book.more('Sabre_LowerRear', join(fins), 'Sabre_BlackPlastic')
    # wheel wells
    tubs = []
    for ax_ in (B.AX, -B.AX):
        pr = [(.374, .30), (.374, -.215)]; t = turn([(.376, .0), (.376, .37)], (ax_, .555, B.R_TYRE), (0, 1, 0), 40, 60); t.N, t.T = -t.N, t.T[:, ::-1]
        if (t.N[:, 2] * (t.P[:, 2] - B.R_TYRE)).sum() > 0: t.N, t.T = -t.N, t.T[:, ::-1]
        t = t.pick(t.P[t.T].mean(1)[:, 2] > .17); w = turn([(0, 0), (.376, 0)], (ax_, .557, B.R_TYRE), (0, 1, 0), 40); w = w if w.N[:, 1].mean() > 0 else Mesh(w.P, w.T[:, ::-1], N=-w.N); w = w.pick(w.P[w.T].mean(1)[:, 2] > .12); w.P[:, 2] = np.maximum(w.P[:, 2], .168); tubs += [t, w]
    book.add('Sabre_WheelWells', both(join(tubs)), 'Sabre_Liner')
    # exhaust: four tips
    for sg in (1, -1):
        for y in (.573, .672):
            q, _ = on_rear(y, .30); x = q[0] + .012; o = [(.0385, .10), (.0385, .008), (.0415, -.002), (.0445, .004), (.0450, .012), (.0450, .14)]
            t = turn(o, (x, y * sg, .232), (1, 0, 0), 36, 50); c = t.P - V([x, y * sg, .232]); r = np.hypot(c[:, 1], c[:, 2]); dirn = np.where(r > .0415, 1, -1); s = (t.N[:, 1:] * c[:, 1:]).sum(1) * dirn
            if s.sum() < 0: t.N, t.T = -t.N, t.T[:, ::-1]
            nm = f"Sabre_Exhaust_{'L' if sg > 0 else 'R'}{int(y * 100)}"; book.add(nm, t, 'Sabre_Chrome', 'Sabre_Bumper_Rear', at=(x, y * sg, .232)); b = turn([(0, .10), (.0386, .10)], (x, y * sg, .232), (1, 0, 0), 24); b = b if b.N[:, 0].mean() < 0 else Mesh(b.P, b.T[:, ::-1], N=-b.N); book.more(nm, b, 'Sabre_Void')
    # fin on the roof
    c, n = on_top(-1.06, 0)
    def fin(P):
        x, y, z = P[:, 0] - c[0], P[:, 1], P[:, 2] - c[2] - .006 + .10 * np.maximum(0, -(P[:, 0] - c[0])) * 0; t = np.clip((x + .075) / .15, 0, 1); h = .058 * (1 - t) ** .8 + .006; w = .026 * np.sqrt(np.clip(1 - np.abs(2 * t - 1) ** 2.5, 0, 1)) * (1 - .82 * np.clip(z / .058, 0, 1) ** .6)
        return smax(smax(np.abs(y) - w, (z - h) * .8, .004), np.abs(x) - .078, .004)
    f = solid(fin, c - [.10, .035, .03], c + [.10, .035, .085], .006, 14, .002, 1); f = f.pick(B.skin(f.P[f.T].mean(1)) > -.004); book.add('Sabre_Fin', f, 'Sabre_Paint')
    # rear plate with its lamp housing, wipers
    q, n = on_rear(0, .795); zz = np.cross(n, V([0, 1.0, 0])); zz = zz if zz[2] > 0 else -zz; pl = plate([(-.155, -.078), (.155, -.078), (.155, .078), (-.155, .078)], .003, .001, q + n * .004, V([0, -1.0, 0]), zz, True)
    book.add('Sabre_Plate', pl, 'Sabre_Plate', 'Sabre_Trunk_Lid')
    wip = []
    for y0, y1, x0 in ((.40, -.20, .0), (-.10, -.58, .0)):
        pts = []
        for t in np.linspace(0, 1, 10):
            y = y0 + (y1 - y0) * t; x = 1.005 - .150 * (abs(y) / .7) ** 2.2 - .055 * np.sin(t * 2.2) - .02; p, n = on_top(x, y); pts.append(p + n * .010)
        wip.append(tube(pts, .0045, 6)); a = V(pts[4]); h, _ = on_top(1.02, y0 + .02); wip.append(tube([h + V([.0, 0, .004]), (h + a) / 2 + V([0, 0, .012]), a + V([0, 0, .006])], [.010, .007, .005], 8))
    book.add('Sabre_Wipers', join(wip), 'Sabre_BlackPlastic')


def frame_to(n):
    """Turns a box whose thin side faces +x so that it faces n."""
    n = n / np.linalg.norm(n); u = np.cross([0, 0, 1.0], n); u /= np.linalg.norm(u); return np.stack([n, u, np.cross(n, u)], 1)


def glass(book, m):
    both = lambda a: join([a, a.mirrored()]); k = H.mid(m)
    band = H.piece(m, H.BAND); b = H.off(band, -.0004); e = hem(band, [(.0003, .0008, .5), (.0004, .003, 1), (.0004, .008, 1)])
    book.add('Sabre_WindowFrames', both(join([b, e])), 'Sabre_GlossBlack')
    p = H.off(H.piece(m, H.PANE), -.0045)
    x = p.P[p.T].mean(1)[:, 0]
    for nm, s in (('Front', x > -.22), ('Rear', (x <= -.22) & (x > -.98)), ('Quarter', x <= -.98)):
        q = p.pick(s)
        for sg, f in (('L', lambda a: a), ('R', lambda a: a.mirrored())): book.add(f'Sabre_Glass_{nm}_{sg}', f(q), 'Sabre_Glass', 'Car_Body')
    for tg, C, nm, w in ((H.WSCREEN, B.windscreen, 'Windscreen', .030), (H.BGLASS, B.backglass, 'Back', .028)):
        g = H.piece(m, tg); e = hem(g, [(.0, .002, 1), (.0, .010, 1)], k); cut(g, C, B.skin, -w); g.N = normals(B.skin, g.P); c = C(g.P[g.T].mean(1)); fr = g.pick(c > -w)
        book.add('Sabre_Glass_' + nm, both(H.off(g.pick(c <= -w), -.0025)), 'Sabre_Glass'); book.add('Sabre_Frit_' + nm, both(join([H.off(fr, -.0022), e])), 'Sabre_GlossBlack')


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
    for y in np.linspace(-.24, .24, 7):
        q, n = on_front(abs(y), .945); q, n = (q, n) if q is not None else (V([1.44, y, .945]), None); v.append(box((q[0] - .03, y, .940), (.02, .003, .022), .001))
    book.add('Sabre_ScoopVanes', join(v), 'Sabre_GrilleBlack', 'Sabre_Hood')


def build(book, cell=.026):
    m = H.cut_skin(cell); panels(book, m); glass(book, m); lamps(book, m); grille(book, m); trims(book, m); mirrors(book); handles(book); wheels(book); return m
