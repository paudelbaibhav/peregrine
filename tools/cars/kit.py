"""What every car of tools/cars shares: cutting a skin into panels, and the parts built onto them. A car brings its own skin and lines (<car>_body.py) and its own
build file; nothing here knows a car. The Sabre's tools (../car_sabre2: shapes as functions, turned parts, the writer) are used as they are, with this car's
body in place of the Sabre's."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'car_sabre2'))
from sdfkit import *
from sdfkit import _edges, _inset
from geo import *
V = np.array



def use(body):
    """This car's body for all the shared tools."""
    sys.modules['body'] = body; global B, O, H; B = body
    import shell, outside; shell.B = outside.B = body; H, O = shell, outside; O.Round = Round; return body


_ROWS = {}
class Round:
    """Points by (s, z) along the front or rear corner (as outside.Round, its rows asked 40 at a time and shared by all)."""
    def __init__(s, rear=False): s.r = rear
    def row(s, k):
        if (s.r, k) not in _ROWS:
            ks = [q for q in range(k - k % 40, k - k % 40 + 40)]; sg = -1 if s.r else 1; a = np.linspace(-.42, 1.75, 110); U = np.stack([np.cos(a) * sg, np.sin(a), 0 * a], 1); Q = np.concatenate([V([1.35 * sg, .35, q * .004]) + U * 1.6 for q in ks]); p, n = O.hits(Q, np.tile(-U, (len(ks), 1)), 1.6, 120)
            for i, q in enumerate(ks):
                pts = np.c_[p, n][i * 110:(i + 1) * 110]; pts = pts[~np.isnan(pts[:, 0])]; sv = (B.s_rear if s.r else B.s_front)(pts[:, :3]) if len(pts) else np.zeros(0); o = np.argsort(sv); _ROWS[s.r, q] = (sv[o], pts[o])
        return _ROWS[s.r, k]
    def __call__(s, q, z, depth=0.0):
        i = int(np.floor(z / .004)); t = z / .004 - i; v = 0
        for k, w in ((i, 1 - t), (i + 1, t)): sv, pts = s.row(k); v = v + w * V([np.interp(q, sv, pts[:, j]) for j in range(6)])
        return v[:3] - depth * v[3:] / np.linalg.norm(v[3:])


GAP = .0045
class Cut:
    """A skin cut into named pieces (left half)."""
    def __init__(s, cell=.026, deg=8):
        import hashlib, pickle, tempfile; key = hashlib.md5((repr((cell, deg)) + getattr(B, "HASH", "") + open(B.__file__).read() + open(__file__).read()).encode()).hexdigest(); store = os.path.join(tempfile.gettempdir(), f'cut_{key}.pkl')       # (kept for the next run while the body stays as it is)
        if os.path.exists(store): s.tag, s.m = pickle.load(open(store, 'rb')); return
        F = B.skin; s.tag = {'BODY': 1, 'SEAM': 91}; m = s.m = nets(F, *B.BOX, cell, half=True); refine(m, F, deg=deg, tiny=.007, rounds=3)
        for C, levels, where in B.LINES:
            for lv in levels: cut(m, C, F, lv, where=where)
        refine(m, F, deg=6, tiny=.006, rounds=1); m.tag[:] = 1; m.fix[:] = False; num = lambda n: s.tag.setdefault(n, len(s.tag) + 10)
        for n, C, among in B.REGIONS:
            if n in getattr(B, 'FINE', ()): O.finer(m, C, 0, .010)          # (narrow strips and sharp corners)
            cut(m, C, F, 0, where=lambda q, C=C: C(q) < .12); tag_inside(m, C, num(n), [num(a) for a in among])
        for n, C, among in B.SEAMS:
            w = lambda q, C=C: np.abs(C(q)) < .12; sel = [num(a) for a in among]; cut(m, C, F, GAP / 2, where=w); cut(m, C, F, -GAP / 2, where=w); c = C(m.P[m.T].mean(1)); own = np.isin(m.tag, sel); m.tag[own & (c < GAP / 2)] = 91; m.tag[own & (c < -GAP / 2)] = num(n)
        m.N = normals(F, m.P); s.m = shiny(m, H.ERR, deg=getattr(B, 'SHINE', 1.0)); pickle.dump((s.tag, s.m), open(store, 'wb'))
    def __getitem__(s, names): return s.m.pick(np.isin(s.m.tag, [s.tag[n] for n in ([names] if isinstance(names, str) else names)]))


both = lambda a: join([a, a.mirrored()])
def facing(m, d):
    """The piece with its outside towards d."""
    return m if (m.N @ V(d, float)).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N)
def outward(m):
    """A closed lump with its outside outside."""
    c = m.P.mean(0); return m if ((m.P[m.T].mean(1) - c) * m.N[m.T].mean(1)).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N)


# ------------------------------------------------------------------ openings, meshes, lamps
def opening(book, name, m, depth, mat='Sabre_Void', parent='Car_Body', keep=None, draft=.10, wall='Sabre_BlackPlastic'):
    """A hole in the body: walls that go in, and a dark back."""
    w, b = O.bucket(m, depth, draft, keep); book.add(name, both(b), mat, parent); book.more(name, both(w), wall)
_MAP = {}
def face_x(rear=False, far=1.2):
    """x of the front (or rear) face as a quick function of (|y|, z): a table asked once, smooth between its points."""
    if rear not in _MAP:
        from scipy.interpolate import RectBivariateSpline
        y, z = np.arange(0, .985, .012), np.arange(.13, 1.0, .010); Y, Z = np.meshgrid(y, z, indexing='ij'); sg = -1 if rear else 1; p, _ = O.hits(np.stack([0 * Y.ravel() + sg * 2.8, Y.ravel(), Z.ravel()], 1), (-sg, 0, 0), 2.6, 130); x = p[:, 0].reshape(Y.shape); x = np.where(np.isnan(x), sg * far, x); _MAP[rear] = RectBivariateSpline(y, z, x, kx=1, ky=1)
    f = _MAP[rear]; return lambda y, z: f(np.abs(y), z, grid=False)
def net(field, pitch, bar, lo, hi, rear=False, out=-.012, deep=.012):
    """A wide honeycomb over the front (or the rear), kept inside field(|y|, z)."""
    x = face_x(rear); C = (lambda y, z: -float(x(y, z))) if rear else (lambda y, z: float(x(y, z))); g = O.lattice(None, C, None, field, pitch, bar, lo, hi, out=out, deep=deep)
    if rear: g.P[:, 0] *= -1; g.N[:, 0] *= -1; g.T = g.T[:, ::-1]
    return g
class Strip:
    """A long slim lamp: places in it by s (along) and f (0 at its lower edge, 1 at its upper)."""
    def __init__(s, low, high, rear=False): s.lo, s.hi, s.R = np.array(low, float).T, np.array(high, float).T, O.Round(rear)
    def z(s, q, f): a, b = np.interp(q, *s.lo), np.interp(q, *s.hi); return a + (b - a) * f
    def el(s, s0, s1, f0, f1, depth, thick, n=None, skew=0.0, bevel=.0012):
        """A moulded element from s0 to s1; skew leans its ends."""
        n = n or max(2, int(abs(s1 - s0) / .03) + 1); q = np.linspace(s0, s1, n); o = [(a, s.z(a, f0)) for a in q] + [(a + skew, s.z(a + skew, f1)) for a in q[::-1]]; return O.pod(s.R, o, depth, thick, bevel)


# ------------------------------------------------------------------ wheels
def wheel(R, rim, width, spokes, disc, front=True, face=None, seg=80, nuts=5):
    """One wheel, axle along y, outside towards +y, middle at 0. R: the tyre's radius, rim: the rim's (seat of the tyre), width: the tyre's, disc: the brake disc's radius.
    spokes: n of them; arms [(degrees, r) from, (degrees, r) to, half width at each, how far behind the face]."""
    hw = width / 2; y0 = face if face is not None else hw - .032; k0 = rim / .2286; n = spokes['n']; pol = lambda d, r: V([-r * np.sin(np.radians(d)), r * np.cos(np.radians(d))]); half = 180 / n; ra = rim * .985
    dish = spokes.get('dish', .034)
    def sector(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; r = np.hypot(x, z); q = np.stack([x, z], 1); f = np.full(len(P), 9.0); fc = y0 - dish * (1 - np.clip(r / (rim * .96), 0, 1) ** 1.7)
        for k in (-2, -1, 0, 1, 2):
            for path, w0, w1, drop, thick in spokes['arms']:
                C = V([pol(a + 2 * half * k, r_) for a, r_ in path]); d = np.full(len(P), 9.0); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
                for i in range(len(C) - 1):
                    e = C[i + 1] - C[i]; t = np.clip((q - C[i]) @ e / (e @ e), 0, 1); w = w0 + (w1 - w0) * (L[i] + t * (L[i + 1] - L[i])) / L[-1]; d = np.minimum(d, np.linalg.norm(q - C[i] - t[:, None] * e, axis=1) - w)
                g = smax(d, y - (fc - drop), .005); g = smax(g, (fc - drop - thick) - y, .005); f = smin(f, np.maximum(g, r - ra - .005), .005)
        hub = smax(r - .066, np.maximum(y - (y0 - dish), (y0 - dish - .040) - y), .010); f = smin(f, hub, .010); return f
    a_ = np.radians(half); ext = ra * np.sin(a_) + .02
    m = nets(sector, (-ext, y0 - dish - .055, .0), (ext, y0 + .008, ra + .01), .0060); refine(m, sector, deg=14, tiny=.0025, rounds=2)
    for s in (1, -1): e = lambda P, s=s: s * P[:, 0] * np.cos(a_) - P[:, 2] * np.sin(a_); cut(m, e, sector); m = m.pick(e(m.P[m.T].mean(1)) < 0)
    m.N = normals(sector, m.P, 2e-4); m = thin(m, .0003, .006); fn = m.N[m.T].mean(1); m = m.pick(~(fn[:, 1] < -.75)); out = [move(m, rot((0, 1, 0), 2 * half * k)) for k in range(n)]
    yb_ = hw - .022                                                                             # the outer bead
    out.append(turn([(rim * .985, y0 - .012), (rim * 1.005, yb_ + .001), (rim * 1.030, yb_ + .006), (rim * 1.062, yb_ + .0055), (rim * 1.078, yb_ + .002), (rim * 1.070, yb_ - .006), (rim * 1.02, yb_ - .012), (rim * .985, y0 - .030), (rim * .96, y0 - .06), (rim * .955, 0), (rim * .955, -yb_ * .72), (rim * 1.03, -yb_), (rim * 1.066, -yb_ - .004)], seg=seg, angle=50))
    inner = turn([(rim * .948, -yb_ * .72), (rim * .948, 0), (rim * .955, y0 - .06), (rim * .982, y0 - .026)], seg=48, angle=60); inner = inner if (inner.N[:, [0, 2]] * inner.P[:, [0, 2]]).sum() < 0 else Mesh(inner.P, inner.T[:, ::-1], N=-inner.N)
    # the tyre: a round shoulder, four grooves
    b = rim * 1.074; T = R - b; yk = lambda f: yb_ + (hw + .001 - yb_) * f; s = [(b, yk(-.3)), (b + T * .06, yk(.40)), (b + T * .16, yk(.78)), (b + T * .32, yk(.98)), (b + T * .50, yk(1.0)), (b + T * .66, yk(.86)), (b + T * .80, yk(.52)), (b + T * .90, yk(.05)), (b + T * .955, yk(-.42)), (b + T * .985, yk(-1.1))]
    g1, g2 = hw * .53, hw * .16; t = [(R - .0006, hw * .70), (R - .0002, g1 + .006), (R - .0078, g1 + .0045), (R - .0078, g1 - .0045), (R, g1 - .006), (R, g2 + .006), (R - .0078, g2 + .0045), (R - .0078, g2 - .0045), (R, g2 - .006)]
    prof = s + t; prof = prof + [(r, -y) for r, y in prof[::-1]]; ty = turn(prof, seg=92, angle=38, uv=True); ty.UV = ty.UV * [-1, 1]
    rd, wd, yb = disc, .034 if front else .030, hw - .115
    D = [turn([(.080, yb), (rd - .001, yb), (rd, yb - .001), (rd, yb - wd * .34), (rd - .012, yb - wd * .34), (rd - .012, yb - wd * .66), (rd, yb - wd * .66), (rd, yb - wd), (.080, yb - wd)], seg=64, angle=30)]
    hat = turn([(.0, y0 - dish - .046), (.070, y0 - dish - .046), (.077, y0 - dish - .050), (.080, yb)], seg=40, angle=40)
    # a fixed caliper over the disc, behind it on the front wheel and ahead of it on the rear one
    ra_, hl, mid_ = rd - .024, (.44 if front else .34), (np.pi if front else 0) + (-.10 if front else .10)
    def cal(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; r = np.hypot(x, z); d = np.arctan2(z, x) - mid_; d = np.arctan2(np.sin(d), np.cos(d)); w = np.abs(d) * ra_ - hl * ra_; ym = y - (yb - wd / 2)
        f = smax(smax(w + .10 * np.maximum(r - rd + .02, 0), r - (rd + .020), .014), (rd - .066) - r, .012); f = smax(f, np.abs(ym) - (.052 - .20 * np.maximum(np.abs(d) - .22, 0) * .3), .012); f = smax(f, -np.maximum(np.abs(ym) - wd / 2 - .004, r - (rd + .006)), .003)
        win = np.maximum(np.abs(d) * ra_ - .030, np.abs(ym) - .016); f = smax(f, -np.maximum(win, rd - .012 - r), .004)
        for e in (-.62, 0, .62) if front else (-.5, .5): c = V([np.cos(mid_ + e * hl), np.sin(mid_ + e * hl)]) * (rd - .032); f = smin(f, np.maximum(np.hypot(x - c[0], z - c[1]) - .019, np.abs(ym) - .056), .006)
        return f
    sg = -1 if front else 1; lo, hi = sorted((sg * (rd - .13), sg * (rd + .03))); cm = solid(cal, (lo, yb - wd - .06, -.105), (hi, yb + .06, .105), .0068, 16, .003, 1)
    nt = join([turn([(.0085, 0), (.0085, .014), (.0070, .017), (0, .0175)], (*[pol(360 / nuts * (k + .5), .049)[0]], y0 - dish - .004, pol(360 / nuts * (k + .5), .049)[1]), (0, 1, 0), 6, 30) for k in range(nuts)])
    cap = turn([(0, y0 - dish + .012), (.020, y0 - dish + .0115), (.029, y0 - dish + .009), (.0315, y0 - dish - .003)], seg=32, angle=50)
    return dict(rim=join(out), barrel=inner, tyre=ty, disc=join(D), hat=hat, caliper=cm, nuts=nt, cap=cap)


def wheels(book, front, rear, swept=False):
    """The four of them, each on its own nodes. swept: the spokes lean, so the right side is mirrored and not turned."""
    for ax_, tr, tags, w, R in ((B.AX, B.TRACK_F, ('FL', 'FR'), front, B.R_F), (-B.AX, B.TRACK_R, ('RL', 'RR'), rear, B.R_R)):
        for tg, sg in zip(tags, (1, -1)):
            at_ = V([ax_, sg * tr / 2, R]); f = (lambda m: m) if sg > 0 else O.mir_uv; put = lambda m: move(f(m), None, at_); same = put if sg > 0 or swept else (lambda m: move(m, rot((0, 0, 1), 180), at_))
            book.node(f'Wheel_{tg}', 'Car', at_); book.node(f'Wheel_{tg}_Steer', f'Wheel_{tg}', at_); book.node(f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer', at_); S_, T_ = f'Wheel_{tg}_Spin', f'Wheel_{tg}_Steer'
            book.add(f'Sabre_Rim_{tg}', same(w['rim']), 'Sabre_Rim', S_, at_); book.more(f'Sabre_Rim_{tg}', put(w['barrel']), 'Sabre_RimInner'); book.more(f'Sabre_Rim_{tg}', same(w['nuts']), 'Sabre_Chrome'); book.more(f'Sabre_Rim_{tg}', put(w['cap']), 'Sabre_GlossBlack')
            book.add(f'Sabre_Tyre_{tg}', put(w['tyre']), 'Sabre_Tyre', S_, at_); book.add(f'Sabre_Disc_{tg}', put(w['disc']), 'Sabre_Disc', S_, at_); book.add(f'Sabre_DiscHat_{tg}', put(w['hat']), 'Sabre_RimInner', S_, at_); book.add(f'Sabre_Caliper_{tg}', put(w['caliper']), 'Sabre_Caliper', T_, at_)


def wells(book, floor=.150):
    """Behind each wheel: a round tub, closed on the inside."""
    tubs = []
    for ax_, r, R in B.ARCHES:
        R = R + .004; t = turn([(R, 0), (R, .10), (R, .19), (R, .25), (R, .29), (R, .33), (R, .36), (R, .39), (R, .42), (R, .45), (R, .48), (R, .52)], (ax_, .535, r), (0, 1, 0), 40, 60)
        if (t.N[:, 2] * (t.P[:, 2] - r)).sum() + (t.N[:, 0] * (t.P[:, 0] - ax_)).sum() > 0: t.N, t.T = -t.N, t.T[:, ::-1]
        t = t.pick(t.P[t.T].mean(1)[:, 2] > floor); w = facing(turn([(0, 0), (R, 0)], (ax_, .537, r), (0, 1, 0), 40), (0, 1, 0)); w = w.pick(w.P[w.T].mean(1)[:, 2] > floor - .05); w.P[:, 2] = np.maximum(w.P[:, 2], floor - .002); 
        for q in (t, w):          # out to the skin itself, 4 mm behind it: what reaches further is drawn in along y, so that no slot is left between the tub and the arch
            f = B.skin(q.P); far = f > -.004; lo, hi = np.full(len(q.P), .535), q.P[:, 1].copy(); at = q.P.copy(); at[:, 1] = lo; ok = B.skin(at) < -.004
            for _ in range(22): at[:, 1] = (lo + hi) / 2; in_ = B.skin(at) < -.004; lo, hi = np.where(in_, at[:, 1], lo), np.where(in_, hi, at[:, 1])
            q.P[far & ok, 1] = lo[far & ok]; q = q.pick(((f < -.004) | ok)[q.T].all(1)); e = q.P[q.T]; tubs.append(q.pick(np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1) > 1e-9))
    book.add('Sabre_WheelWells', both(join(tubs)), 'Sabre_Liner')


# ------------------------------------------------------------------ mirrors, wipers, glass
def mirrors(book, c, foot, half=(.112, .066), long=.105, stalk=.016):
    """Door mirrors: a shaped shell on a stalk. c: the glass's middle; foot: where the stalk leaves the door. The glass is its own piece: the game puts a live picture on it."""
    c, foot = V(c, float), V(foot, float); W_, Hh = half
    def shell_(P):
        q = P - c; x, y, z = q[:, 0], q[:, 1], q[:, 2]; t = np.clip((y + W_) / (2 * W_), 0, 1); h = Hh * (1 - .30 * t ** 2); L = long * (1 - .45 * t ** 1.6); f = (np.sqrt((np.maximum(x + .03, 0) / L) ** 2 + (z / h) ** 2 + 1e-6) - 1) * .05; f = smax(f, np.abs(y) - W_, .035); return smax(f, -x - .036, .008)
    F, open_ = shell_, lambda P: (c[0] - .029) - P[:, 0]; m = thin(solid(F, c - [.05, W_ + .02, Hh + .01], c + [long + .01, W_ + .02, Hh + .01], .0095, 11, .003, 2), .0003); low = lambda P: P[:, 2] - (c[2] - .024 - .010 * (P[:, 1] - c[1]) / .1); cut(m, open_, F); cut(m, low, F); m.N = normals(F, m.P); m = m.pick(open_(m.P[m.T].mean(1)) < 0); b = low(m.P[m.T].mean(1)) < 0; lip = hem(m, [(.0012, .0006, .4), (.0022, .0030, .85), (.0010, .0055, 1), (-.004, .0070, 1), (-.012, .0075, 1)])
    hold = c + V([.030, -W_ * .45, -Hh * .80]); G = lambda P: smin(capsule(P * [1, 1, 1], foot, hold, stalk), rbox(P, foot, (.050, .020, .012), .010), .03); lo, hi = np.minimum(foot, hold) - .06, np.maximum(foot, hold) + .06; st = solid(G, lo, hi, .010, 14, .004, 1)
    ys = np.linspace(-W_ + .007, W_ - .010, 9); zs = np.linspace(-1, 1, 7); P = V([(-.0245, y, z * (Hh * (1 - .30 * np.clip((y + W_) / (2 * W_), 0, 1) ** 2) - .0055) * np.sqrt(max(0, 1 - max(0, abs(y) - W_ + .03) ** 2 / .016 ** 2 * .10))) for y in ys for z in zs]); k = len(zs); T = V([t for i in range(8) for j in range(6) for t in ((i * k + j, i * k + j + 1, (i + 1) * k + j + 1), (i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j))]); gl = Mesh(P + c, T, N=np.tile([-1.0, 0, 0], (len(P), 1))); lo, hi = P[:, 1:].min(0), P[:, 1:].max(0); gl.UV = (P[:, 1:] - lo) / (hi - lo)
    if np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])[0] > 0: gl.T = gl.T[:, ::-1]
    rep = tube([c + V([long * .40, W_ * .55, -Hh * .16]), c + V([long * .24, W_ * .83, -Hh * .15]), c + V([.004, W_ - .003, -Hh * .14])], .0032, 8)
    for sg, f in (('L', lambda a: a), ('R', O.mir_uv)):
        book.add(f'Sabre_Mirror_{sg}', f(m.pick(~b)), 'Sabre_Paint'); book.more(f'Sabre_Mirror_{sg}', f(join([m.pick(b), lip, st])), 'Sabre_BlackPlastic'); book.add(f'Sabre_MirrorGlass_{sg}', f(gl), 'Sabre_Mirror_' + sg); book.add(f'Sabre_Repeater_{sg}', f(rep), f'Sabre_Indicator_{sg}')


def wipers(book, foot, slope, blades):
    """The wipers, parked: each a node of its own that turns about its pivot (carview.js lays it on the glass at every angle).
    foot: a point (x, z) at the foot of the glass; slope: the glass's, degrees; blades: name, pivot, blade from, blade to, each (y, w): w is how far up the glass from the foot."""
    n = V([np.sin(np.radians(slope)), 0, np.cos(np.radians(slope))]); up = V([-n[2], 0, n[0]]); Q = V([foot[0], 0, foot[1]])
    def at_(y, w, h): p, _ = O.hit(Q + V([0, y, 0]) + up * w + n * .25, -n, .6); return p + n * h
    def lay(pr, ys, ws, hs, wide):
        q = len(pr); P = V([at_(y, w + a * s_, h + b) for y, w, h, s_ in zip(ys, ws, hs, wide) for a, b in pr]); T = [t for i in range(len(ys) - 1) for j in range(q) for t in ((i * q + j, (i + 1) * q + j, (i + 1) * q + (j + 1) % q), (i * q + j, (i + 1) * q + (j + 1) % q, i * q + (j + 1) % q))]; e = (len(ys) - 1) * q; T += [(0, j, j + 1) for j in range(1, q - 1)] + [(e, e + j + 1, e + j) for j in range(1, q - 1)]; return shade(P, V(T), 40)
    for nm, (y0, w0), (ya, wa), (yb, wb) in blades:
        o = at_(y0, w0, -.010); g = np.linspace(0, 1, 17); ys, ws = ya + (yb - ya) * g, wa + (wb - wa) * g; thin_ = 1 - .45 * np.abs(2 * g - 1) ** 4
        rub = lay([(-.0012, .0008), (.0012, .0008), (.0022, .0065), (-.0022, .0065)], ys, ws, 0 * g, 1 + 0 * g); body = lay([(-.0062, .0062), (.0062, .0062), (.0050, .0092), (.0006, .0135), (-.0040, .0098)], ys, ws, 0 * g, thin_); ym, wm = (ya + yb) / 2, (wa + wb) / 2; t = np.linspace(0, 1, 11); L_ = lambda a, b: a + (b - a) * t
        arm = lay([(-.0080, 0), (.0080, 0), (.0062, .0062), (-.0062, .0062)], L_(y0, ym), L_(w0, wm - .001) - .004 * np.sin(np.pi * t), .001 + .0125 * S(t / .25), 1 - .42 * t); d = .021 * np.sign(yb - ya); m_ = (wb - wa) / (yb - ya); hold = lay([(-.0085, 0), (.0085, 0), (.0085, .0100), (.0050, .0135), (-.0050, .0135), (-.0085, .0100)], V([ym - d, ym + d]), V([wm - d * m_, wm + d * m_]), V([.0050, .0050]), V([1, 1]))
        cap_ = turn([(0, .020), (.0095, .0192), (.0125, .015), (.0135, .004), (.0135, -.020)], o, n, 20, 40); book.add('Sabre_Wiper_' + nm, join([outward(q) for q in (rub, body, arm, hold)] + [cap_]), 'Sabre_BlackPlastic', at=o)


def pane(book, g, C, nm, w, keep=None, mat='Sabre_Glass', inside=True):
    """A pane with its printed black border, w wide."""
    e = hem(g, [(.0, .002, 1), (.0, .010, 1)], keep); O.finer(g, C, -w); cut(g, C, B.skin, -w); g.N = normals(B.skin, g.P); c = C(g.P[g.T].mean(1)); fr, pn = thin(g.pick(c > -w), .0006), thin(g.pick(c <= -w), .0006); book.add('Sabre_Glass_' + nm, both(H.off(pn, -.0025)), mat); book.add('Sabre_Frit_' + nm, both(join([H.off(fr, -.0022), e])), 'Sabre_GlossBlack')
    if inside: i = H.off(fr, -.0040); book.add('Cabin_Frit_' + nm, both(Mesh(i.P, i.T[:, ::-1], i.tag, -i.N)), 'Sabre_Void')          # (the game draws one side only: without this the band is not there from the seat)


def _half(f, materials, a):
    from glb import Book
    b = Book(); looks = materials(b); looks.cabin_materials(b); b.node('Car'); b.node('Car_Body', 'Car'); f(b, *a); return b
def main(argv, name, materials, outside, inside):
    """Outside and inside, each by a process of its own, written as one car."""
    import time, multiprocessing as mp; from concurrent.futures import ProcessPoolExecutor; from glb import write
    t = time.time(); out = next((a for a in argv[1:] if a.endswith('.glb')), name); cell = float(argv[argv.index('--cell') + 1]) if '--cell' in argv else .026; do = [('--inside', outside, (cell,)), ('--outside', inside, ())]; do = [(f, a) for no, f, a in do if no not in argv]
    if len(do) == 1: b = _half(do[0][0], materials, do[0][1])
    else:
        r, w = mp.Pipe(False); ctx = mp.get_context('fork'); p = ctx.Process(target=lambda: w.send(_half(do[1][0], materials, do[1][1]))); p.start(); b = _half(do[0][0], materials, do[0][1]); c = r.recv(); p.join()
        for n in c.order:
            if n not in b.nodes: b.order.append(n); b.nodes[n] = c.nodes[n]
            else: b.nodes[n]['parts'] += c.nodes[n]['parts']
        b.mats.update(c.mats); b.images.update(c.images)
    n = b.tris(); print(sorted(n.items(), key=lambda q: -q[1])[:18]); print(write(b, out), f'{time.time() - t:.0f} s')
