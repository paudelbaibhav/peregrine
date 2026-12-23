"""The cabin, built round a seated driver: eye at (-0.24, 0.37, 1.17), left-hand drive.

What moves is its own node, turned by the game (cabin.js) about the spot given here: Steer_Wheel, Gear_Lever, Gear_Boot,
Handbrake, Pedal_Clutch / _Brake / _Throttle, Needle_Rpm, Needle_Speed. Lamps and screens are their own materials."""
import numpy as np
import body as B
import shell as H
from sdfkit import *
from sdfkit import _inset
from geo import *
from outside import mir_uv, frame_to, hit

V = np.array
DY = .37                                                   # the driver's middle
WHEEL = V([.205, DY, .838]); TILT = 24.0                   # steering wheel: middle, and how far it leans back (degrees)
W_AX = V([-np.cos(np.radians(TILT)), 0, np.sin(np.radians(TILT))])      # out of the wheel, towards the driver
CLUSTER = V([.470, DY, .868]); C_AX = V([-.930, 0, .368]); C_AX = C_AX / np.linalg.norm(C_AX)
DIAL = .0535; DIAL_Y = .098
LEVER = V([.085, 0, .430]); KNOB = V([.062, 0, .668])
HANDB = V([-.165, .062, .478])
PEDAL = {'Clutch': (.475, .60), 'Brake': (.375, .60), 'Throttle': (.262, .60)}
SCREEN = V([.385, 0, .838]); S_AX = V([-.955, 0, .296]); S_AX = S_AX / np.linalg.norm(S_AX)
LEAN = 14.0; BACK_X = -.318                                # the seat's back: how far it leans (degrees), and where it starts
INNER = .034                                               # trim thickness inside the skin


def inner(P): return B.skin(P) + INNER


def basis(ax_):
    """(right as the driver sees it, up, out) for a face that looks along ax_."""
    ax_ = ax_ / np.linalg.norm(ax_); r = np.cross(ax_, V([0, 0, 1.0])); r = -r / np.linalg.norm(r); u = np.cross(ax_, r); u = u if u[2] > 0 else -u; return r, u, ax_


def local(P, c, ax_):
    r, u, a = basis(ax_); q = P - c; return q @ r, q @ u, q @ a


def world(m, c, ax_):
    """A piece modelled with x right, y up, z out, put on a face."""
    r, u, a = basis(ax_); R = np.stack([r, u, a], 1); q = Mesh(m.P @ R.T + c, m.T, m.tag, m.N @ R.T)
    if np.linalg.det(R) < 0: q.T = q.T[:, ::-1]
    if hasattr(m, 'UV'): q.UV = m.UV
    return q


def face(w, h, at=(0, 0, 0), r=.004, n=6):
    """A flat picture w x h (x right, y up, z out) with round corners and whole-picture coordinates."""
    P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n)): P.append((cx + r * np.cos(a), cy + r * np.sin(a), 0))
    P = V([(0, 0, 0)] + P); k = len(P) - 1; T = V([(0, 1 + i, 1 + (i + 1) % k) for i in range(k)]); m = Mesh(P + V(at), T, N=np.tile([0, 0, 1.0], (k + 1, 1))); m.UV = P[:, :2] / [w, h] + .5; return m


def stitches(path, up, pitch=.0105, size=(.0034, .0008, .0006), pair=0.0):
    """A sewn seam: small raised threads along a path. up: the surface's direction at each point."""
    C = V(path, float) if not isinstance(path, np.ndarray) else path; U = np.broadcast_to(V(up, float), C.shape); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; n = max(int(s[-1] / pitch), 2); t = (np.arange(n) + .5) * s[-1] / n
    p = np.stack([np.interp(t, s, C[:, i]) for i in range(3)], 1); u = np.stack([np.interp(t, s, U[:, i]) for i in range(3)], 1); d = np.stack([np.interp(t + 1e-3, s, C[:, i]) - np.interp(t - 1e-3, s, C[:, i]) for i in range(3)], 1); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    w = np.cross(u, d); w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-9); u = np.cross(d, w); P, N, T = [], [], []
    for o in ((0,) if not pair else (-pair, pair)):
        for i in range(n):
            k = len(P); c = p[i] + w[i] * o; a, b, h = size
            for e, f, g in ((-1, 0, 0), (0, -1, .55), (0, 1, .55), (0, 0, 1.0), (1, 0, 0)): P.append(c + d[i] * e * a + w[i] * f * b + u[i] * g * h * 1.6); N.append(u[i] * 1.0 + d[i] * e * .5 + w[i] * f * .8)
            T += [(k, k + 1, k + 3), (k, k + 3, k + 2), (k + 1, k + 4, k + 3), (k + 2, k + 3, k + 4)]
    P, N, T = V(P), V(N), V(T); N /= np.linalg.norm(N, axis=1, keepdims=True); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); bad = (f * N[T].mean(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]; return Mesh(P, T, N=N)


def on(F, O, D, far=1.2, n=240):
    """Where rays meet a shape F."""
    O, D = np.atleast_2d(V(O, float)), np.atleast_2d(V(D, float)); D = np.broadcast_to(D / np.linalg.norm(D, axis=1, keepdims=True), O.shape); t = np.linspace(0, far, n); k = len(O); f = F((O[:, None] + t[None, :, None] * D[:, None]).reshape(-1, 3)).reshape(k, n); x = (f[:, :-1] > 0) & (f[:, 1:] <= 0); i = x.argmax(1); a, b = t[i], t[i + 1]
    for _ in range(20):
        c = (a + b) / 2; o = F(O + c[:, None] * D) > 0; a, b = np.where(o, c, a), np.where(o, b, c)
    p = O + a[:, None] * D; ok = x.any(1); return p[ok], normals(F, p[ok])


# ------------------------------------------------------------------ dashboard
_DASH = poly(rounded([(1.02, .952, 1), (.80, .957), (.60, .950), (.50, .934), (.452, .895), (.436, .845), (.440, .800, 1), (.468, .788, 1), (.482, .74), (.500, .64), (.545, .56, 1), (1.02, .56, 1)], 6))
def dash(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y)
    f = _DASH(x - .055 * (a / .7) ** 2.4 + .0, z + .012 * (a / .7) ** 2)
    # the meters' hood: a soft brow with a deep hollow under it
    dy = y - DY; q = rbox(np.stack([x - .10 * (dy / .2) ** 2 * .35, dy, z + .040 * (dy / .19) ** 2], 1), (.545, 0, .905), (.125, .190, .060), .045); f = smin(f, q, .035)
    r, u, o = local(P, CLUSTER, C_AX); hol = rbox(np.stack([r, u, o], 1), (0, -.004, .075), (.168, .0590, .080), .030); f = smax(f, -hol, .008)
    # the middle: the panel grows out of the dash and runs down into the console
    lip = np.maximum(S((-.155 - y) / .03), S((y - .575) / .02)) * S((.62 - x) / .04); f = f + lip * (.0065 * np.exp(-((z - .9135 + .012 * (a / .7) ** 2) / .0045) ** 2) + .010 * S((.912 - z) / .012) * S((z - .80) / .03))        # the soft top ends in a lip, the padded band lies a little further back
    t = np.clip((z - .60) / .36, 0, 1); w = .098 + .062 * S(t * 1.35); r, u, o = local(P, SCREEN, S_AX); c = smax(np.maximum(o + .012, -o - .16), smax(a - w, np.maximum(z - .957, .56 - z), .035), .016); f = smin(f, c, .020)
    return smax(np.maximum(f, inner(P) - .001), .565 - z, .02)


def dashboard(book):
    F = dash; m = nets(F, (.30, -.80, .54), (1.03, .80, .99), .0165); refine(m, F, deg=11, tiny=.004, rounds=2, where=lambda q: q[:, 0] < .80)
    # what closes the gap between the dash and the foot of the windscreen
    ys = np.linspace(-.70, .70, 29); x = 1.022 - .150 * (np.abs(ys) / .7) ** 2.2; g_ = V([(a - .004, y, z) for z, a_ in ((.84, x), (.982, x)) for a, y in zip(a_, ys)]); g_[29:, 2] -= .018 * (np.abs(ys) / .6) ** 2; T_ = V([t for i in range(28) for t in ((i, i + 1, i + 30), (i, i + 30, i + 29))]); book.add('Cabin_DashApron', flip_to(shade(g_, T_, 60), V([-1.0, 0, 0])), 'Sabre_Void')
    # pads: soft top, stitched passenger pad, hard lower part
    split_ = lambda P: P[:, 2] - .7935; cut(m, split_, F, 0, where=lambda q: q[:, 0] < .60); m.fix[:] = False
    lipz = lambda P: P[:, 2] - .9135 + .012 * (np.abs(P[:, 1]) / .7) ** 2
    for lv in (-.0135, -.0075, -.0035, 0, .0035, .0075): cut(m, lipz, F, lv, where=lambda q: (np.abs(lipz(q)) < .02) & (q[:, 0] < .62) & ((q[:, 1] < -.10) | (q[:, 1] > .54)), snap=.12)
    m.N = normals(F, m.P); c = m.P[m.T].mean(1); m = m.pick((c[:, 0] < 1.0) & ((inner(c) < -.004) | (c[:, 2] > .90)) | (c[:, 0] < .60)); m = thin(m, .0005); c = m.P[m.T].mean(1)
    r, u, o = local(c, CLUSTER, C_AX); hole = (np.abs(r) < .172) & (np.abs(u + .004) < .064) & (o > -.02) & (o < .15) & (dash(c + normals(F, c) * .004) > 0)
    low = (split_(c) < 0) & (c[:, 0] < .72)
    book.add('Cabin_Dash', m.pick(~low & ~hole), 'Sabre_Leather'); book.more('Cabin_Dash', m.pick(low & ~hole), 'Sabre_CabinPlastic'); book.more('Cabin_Dash', m.pick(hole), 'Sabre_CabinPlastic')
    # the padded band's double red seam, rising to the end vent, and under it a gloss black blade that runs on into the door
    ys = np.linspace(-.52, -.166, 34); p, n = on(F, np.stack([0 * ys + .2, ys, .846 + .016 * ((-ys - .166) / .35)], 1), [(1, 0, 0)]); book.add('Cabin_Stitch', stitches(p + n * .0004, n, pair=.0038), 'Sabre_Stitch')
    bl = [blade(F, np.linspace(-.715, -.150, 40), lambda y: (.784 + .016 * S((-y - .2) / .4), .784 + .016 * S((-y - .2) / .4) + .026 + .012 * S((-y - .25) / .2) - .030 * S((-y - .60) / .13)), .013)]
    bl += [blade(F, np.linspace(.545, .715, 14), lambda y: (.796, .796 + .034 - .024 * S((y - .60) / .13)), .012)]; book.add('Cabin_DashStrip', join(bl), 'Sabre_GlossBlack')
    ys = np.linspace(-.700, -.160, 30); zz = .7845 + .016 * S((-ys - .2) / .4); p, n = on(F, np.stack([0 * ys + .2, ys, zz - .0035], 1), [(1, 0, 0)]); book.add('Cabin_DashLine', strip(p + n * .001, n, .0032, .0035), 'Sabre_Satin')
    # glove box line and latch
    g = rounded_box(-.40, .680, .212, .088, .020, 6); g = V([[a + (b - a) * t for t in np.linspace(0, 1, 5)[:-1]] for a, b in zip(V(g), np.roll(V(g), -1, 0))]).reshape(-1, 2); p, n = on(F, np.c_[0 * g[:, 0] + .2, g], [(1, 0, 0)]); book.add('Cabin_Glovebox', tube(p, .0014, 5, True), 'Sabre_Void'); book.more('Cabin_Glovebox', join([ring_yz(.4585, -.40, .728, .046, .0165, .003)]), 'Sabre_GlossBlack'); book.more('Cabin_Glovebox', box((.4585, -.40, .7335), (.0035, .036, .0065), .002), 'Sabre_Satin'); book.more('Cabin_Glovebox', turn([(0, .003), (.0045, .003), (.0052, .001)], (.457, -.40, .7205), (-1, 0, 0), 14), 'Sabre_Chrome')
    # the end vents: slim and pointed, three slats and a round knob
    for sg, yc in ((1, .628), (-1, -.612)):
        p, n = on(F, [(.1, yc, .872)], [(1, 0, 0)]); c, d = p[0], -V([1.0, -.10 * sg, 0]); d /= np.linalg.norm(d); fr = [(-.094, -.016), (-.060, -.031), (.066, -.031), (.092, .004), (.072, .031), (-.050, .029)]; k_ = 1.0 if sg < 0 else .84; fr = [(a * sg * k_, b) for a, b in fr]; put = lambda q: world(q, c + d * .003, d + V([0, 0, .10])); inn = shrink(fr, .0055)
        nm = 'Cabin_Vent_' + ('L' if sg > 0 else 'R'); book.add(nm, put(ring_plate(fr if sg > 0 else fr[::-1], inn if sg > 0 else inn[::-1], .009)), 'Sabre_GlossBlack'); book.more(nm, put(flat(inn, .0008)), 'Sabre_Void'); fi = poly([tuple(q) for q in inn], 0); sl = []
        for h in (-.017, 0, .017):
            xs = np.linspace(-.1, .1, 161); ok = xs[fi(xs, np.full(161, h)) < -.001]; sl.append(box(((ok[0] + ok[-1]) / 2, h, .0040), ((ok[-1] - ok[0]) / 2, .0026, .0060), .0016, rot((1, 0, 0), -22)))
        book.more(nm, put(join(sl)), 'Sabre_CabinPlastic'); book.more(nm, put(strip_line([(fr[0][0] * .93, -.0002), (fr[3][0] * .93, .0045)], .0095, .0012)), 'Sabre_Satin'); book.more(nm, put(join([turn([(0, .0185), (.0075, .0180), (.0095, .0160), (.0100, .006)], (.004 * sg, .001, 0), (0, 0, 1), 26, 45)])), 'Sabre_Chrome')
    # the middle panel: one tall black face, a satin edge round its lower half, a tall vent on either side of the screen
    put = lambda q: world(q, SCREEN, S_AX); out = [(-.158, .121), (.158, .121), (.164, .100), (.160, .010), (.098, -.128), (.080, -.142), (-.080, -.142), (-.098, -.128), (-.160, .010), (-.164, .100)]; inn = shrink(out, .006)
    book.add('Cabin_Centre', put(ring_plate(out, inn, .0130)), 'Sabre_GlossBlack'); book.more('Cabin_Centre', put(flat(inn, .0095)), 'Sabre_GlossBlack')
    edge = [(-.1615, .060), (-.1600, .010), (-.0985, -.1285), (-.0805, -.1425), (.0805, -.1425), (.0985, -.1285), (.1600, .010), (.1615, .060)]; q = V([(a, b, .0125) for a, b in rounded([(a, b) for a, b in edge] + [(0, .4)], 5)]); q = q[q[:, 1] < .061]; o = np.argsort(np.unwrap(np.arctan2(q[:, 1] - .05, q[:, 0]) - np.pi / 2 - 1e-6, period=2 * np.pi) % (2 * np.pi)); book.more('Cabin_Centre', put(tube(q[o], .0036, 8)), 'Sabre_Satin')
    scr = face(.150, .206, (0, -.004, .0102), .005); book.add('Screen_Centre', put(scr), 'Sabre_ScreenCentre')
    for sg in (1, -1):
        m_ = lambda pts: [(a * sg, b) for a, b in pts] if sg > 0 else [(a * sg, b) for a, b in pts][::-1]; sl = m_([(.1130, .1060), (.1525, .1060), (.1545, .080), (.1500, .008), (.1290, -.042), (.1230, -.042)]); ii = shrink(sl, .0022); cx = lambda h: np.interp(h, [-.042, .008, .106], [.1262, .1335, .1335]) * sg
        book.more('Cabin_Centre', put(flat(ii, .0100)), 'Sabre_Void'); book.more('Cabin_Centre', put(ring_plate(sl, ii, .0150)), 'Sabre_GlossBlack'); book.more('Cabin_Centre', put(join([box((cx(h), h, .0110), (np.interp(h, [-.04, .008, .1], [.0030, .0140, .0170]), .0016, .0032), .0010, rot((1, 0, 0), 24)) for h in np.linspace(-.026, .096, 10)])), 'Sabre_CabinPlastic')
        book.more('Cabin_Centre', put(tube([(cx(-.028), -.028, .0150), (cx(.03), .03, .0172), (cx(.095), .095, .0160)], [.0016, .0024, .0020], 8)), 'Sabre_Satin'); book.more('Cabin_Centre', put(turn([(0, .0225), (.0060, .0220), (.0075, .0205), (.0080, .012)], (cx(.036), .036, 0), (0, 0, 1), 22, 45)), 'Sabre_Chrome')
        X = .0935 * sg; knob = turn([(0, .0205), (.0064, .0205), (.0076, .0195), (.0084, .0100)], (X, .010, 0), (0, 0, 1), 28, 40); book.more('Cabin_Centre', put(knob), 'Sabre_CabinPlastic'); book.more('Cabin_Centre', put(turn([(.0068, .0203), (.0074, .0209), (.0083, .0203), (.0086, .0190)], (X, .010, 0), (0, 0, 1), 28, 40)), 'Sabre_Satin')
        w_ = lambda h: (.0082 if h > -.075 else .0074); xk = lambda h: X * (1 if h > -.05 else 1 - (-.05 - h) * 1.1); book.more('Cabin_Centre', put(join([box((xk(h), h, .0100), (w_(h), hh, .0022), .0014) for h, hh in ((-.0215, .0072), (-.0455, .0080), (-.0640, .0080))])), 'Sabre_CabinPlastic')
        mark = lambda pts, z_=.0128: plate(pts, .0004, 0, (0, 0, z_ - .0004), (1, 0, 0), (0, 1, 0)); up_, dn = [(xk(-.0455) + a, -.0455 + b) for a, b in ((-.0040, -.0022), (.0040, -.0022), (0, .0032))], [(xk(-.0640) + a, -.0640 + b) for a, b in ((-.0040, .0022), (0, -.0032), (.0040, .0022))]; book.more('Cabin_Centre', put(mark(up_)), 'Sabre_MarkRed'); book.more('Cabin_Centre', put(mark(dn)), 'Sabre_MarkBlue'); book.more('Cabin_Centre', put(join([mark([(X + a, -.0215 + b) for a, b in ((-.0045, e - .0005), (.0045, e - .0005), (.0045, e + .0005), (-.0045, e + .0005))]) for e in (-.003, 0, .003)])), 'Sabre_MarkWhite'); book.more('Cabin_Centre', put(mark([(X - .0005, .0145), (X + .0005, .0145), (X + .0005, .0172), (X - .0005, .0172)], .0211)), 'Sabre_MarkWhite')
    # hazard switch (it goes in when pressed), the row of small switches low on the left, start button
    hz = (-.0935, .078); at_ = SCREEN + V(basis(S_AX)[0]) * hz[0] + V(basis(S_AX)[1]) * hz[1]; book.add('Button_Hazard', put(plate([(hz[0] + a, hz[1] + b) for a, b in rounded_box(0, 0, .0092, .0100, .0025, 4)], .0135, .0014, (0, 0, 0), (1, 0, 0), (0, 1, 0))), 'Sabre_CabinPlastic', at=at_)
    tri = lambda k: V([(hz[0] + k * .0068 * np.cos(a), hz[1] - .0010 + k * .0068 * np.sin(a), .0139) for a in np.radians([90, 210, 330])]); book.add('Lamp_Hazard', put(join([tube(tri(1.0), .0006, 5, True), tube(tri(.52), .0005, 5, True)])), 'Sabre_HazardLight', 'Button_Hazard', at=at_)
    p, n = on(F, [(.1, .620, .705)], [(1, 0, 0)]); sw = lambda q: world(q, p[0] + n[0] * .001, n[0]); book.add('Cabin_Switches', sw(ring_plate(rounded_box(0, 0, .058, .030, .005), rounded_box(0, 0, .0545, .0265, .004), .004)), 'Sabre_GlossBlack'); book.more('Cabin_Switches', sw(flat(rounded_box(0, 0, .0545, .0265, .004), .0008)), 'Sabre_Void'); book.more('Cabin_Switches', sw(join([box((-.041 + .0273 * i, .0125 - .0250 * j, .002), (.0125, .0113, .0035), .0015) for i in range(4) for j in range(2)])), 'Sabre_CabinPlastic'); book.more('Cabin_Switches', sw(join([plate([(-.041 + .0273 * i + a, .0125 - .0250 * j + b) for a, b in ((-.004, -.0005), (.004, -.0005), (.004, .0005), (-.004, .0005))], .0060, 0, (0, 0, 0), (1, 0, 0), (0, 1, 0)) for i in range(4) for j in range(2) if (i + j) % 3 != 2])), 'Sabre_MarkWhite')
    p, n = on(F, [(.1, .205, .770)], [(1, 0, 0)]); book.add('Button_Start', turn([(.0, .003), (.0125, .003), (.0135, .002)], p[0], n[0], 28, 40), 'Sabre_CabinPlastic'); book.more('Button_Start', turn([(.0135, .001), (.0142, .0042), (.0165, .0042), (.0172, 0)], p[0], n[0], 28, 40), 'Sabre_Satin'); book.more('Button_Start', turn([(.0098, .0032), (.0104, .0036), (.0110, .0032)], p[0], n[0], 28), 'Sabre_Needle')


def blade(F, ys, zr, out, rows=7):
    """A moulding laid along the dash between two heights zr(y) = (low, high), standing `out` proud with a round front."""
    R = []
    for t in np.linspace(0, 1, rows):
        lo, hi = zr(ys); p, n = on(F, np.stack([0 * ys + .1, ys, lo + (hi - lo) * t], 1), [(1, 0, 0)]); R.append(p + n * (out * (np.sin(np.pi * np.clip(t * .86 + .07, 0, 1)) ** .45) - .002) * np.minimum(1, ((hi - lo) / .014))[:, None])
    R = V(R); a, b = R.shape[:2]; i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij'); k = (i * b + j).ravel(); T = np.concatenate([np.stack([k, k + 1, k + b + 1], 1), np.stack([k, k + b + 1, k + b], 1)]); m = shade(R.reshape(-1, 3), T, 60); return flip_to(m, V([-1.0, 0, .2]))


def strip_line(pts, z, r): return tube([(a, b, z) for a, b in pts], r, 6)
def ring_yz(x, cy, cz, hw, hh, h):
    return world(ring_plate(rounded_box(0, 0, hw, hh, .006), rounded_box(0, 0, hw - .003, hh - .003, .005), h), V([x + .004, cy, cz]), V([-1.0, 0, .001]))


def rounded_box(cx, cy, hw, hh, r, n=5):
    o = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n)): o.append((cx + sx * (hw - r) + r * np.cos(a), cy + sy * (hh - r) + r * np.sin(a)))
    return o


def shrink(o, d):
    A = V(o, float); s = np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]); return [tuple(q) for q in _inset(A, d)]


def flat(o, h):
    A = V(o, float)
    if np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]) < 0: A = A[::-1]
    return Mesh(np.c_[A, np.full(len(A), h)], ears(A), N=np.tile([0, 0, 1.0], (len(A), 1)))


def ring_plate(o, i, h, down=.02):
    """A raised frame between two outlines (same number of points)."""
    A, B_ = V(o, float), V(i, float); n = len(A)
    if np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]) < 0: A, B_ = A[::-1], B_[::-1]
    c = A + (B_ - A) * .3; d = A + (B_ - A) * .75; Z = lambda Q, z: np.c_[Q, np.full(n, z)]; P = np.concatenate([Z(A, -down), Z(A, h * .6), Z(c, h), Z(d, h), Z(B_, h * .45), Z(B_, -down * .2)]); k = np.arange(n); j = (k + 1) % n; T = []
    for r in range(5): T += [np.stack([k + r * n, j + r * n, j + (r + 1) * n], 1), np.stack([k + r * n, j + (r + 1) * n, k + (r + 1) * n], 1)]
    return shade(P, np.concatenate(T), 32)


def flip_to(m, d):
    return m if (m.N @ d).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N)


def strip(p, n, w, h):
    """A slim raised moulding along points with directions n."""
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(n, d); pr = [(-1, -.5), (-1, .5), (-.55, 1), (.55, 1), (1, .5), (1, -.5)]; P = np.stack([p + s * a * w / 2 + n * b * h for a, b in pr], 1).reshape(-1, 3); k = len(pr); T = []
    for i in range(len(p) - 1):
        for j in range(k - 1): a = i * k + j; T += [(a, a + k, a + k + 1), (a, a + k + 1, a + 1)]
    m = shade(P, V(T), 35); return flip_to(m, n.mean(0)) if (m.N * np.repeat(n, 1, 0)[np.clip(np.arange(len(m.N)) * 0, 0, len(n) - 1)]).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N)


def meters(book):
    put = lambda q: world(q, CLUSTER, C_AX)
    back = [(a, b) for a, b in rounded_box(0, -.004, .166, .057, .030, 6)]; book.add('Meter_Back', put(flat(back, -.0065)), 'Sabre_CabinPlastic')
    for sg, nm in ((-1, 'Rpm'), (1, 'Speed')):
        c = (sg * DIAL_Y, 0, 0); book.add('Meter_' + nm, put(disc_uv(DIAL, c)), 'Sabre_Dial' + nm)
        book.more('Meter_Back', put(turn([(DIAL - .001, -.004), (DIAL - .0005, .006), (DIAL + .0025, .0105), (DIAL + .0055, .0085), (DIAL + .0075, -.004)], c, (0, 0, 1), 64, 40)), 'Sabre_Satin')
        r, u, a = basis(C_AX); at = CLUSTER + r * c[0] + a * .0
        nd = plate([(-.0012, .040), (.0012, .040), (.0024, -.010), (-.0024, -.010)], .0010, .0003, (c[0], 0, .0042), (1, 0, 0), (0, 1, 0)); book.add('Needle_' + nm, put(nd), 'Sabre_Needle', at=at)
        book.more('Meter_Back', put(turn([(0, .0088), (.0075, .0084), (.0092, .0068), (.0095, .002)], c, (0, 0, 1), 28, 40)), 'Sabre_CabinPlastic')
        cs = V([c[0] - .40 * DIAL, -.50 * DIAL, 0]); nm2 = 'Temp' if sg < 0 else 'Fuel'; book.add('Needle_' + nm2, put(plate([(-.0007, .0125), (.0007, .0125), (.0011, -.003), (-.0011, -.003)], .0008, .0002, (cs[0], cs[1], .0020), (1, 0, 0), (0, 1, 0))), 'Sabre_Needle', at=CLUSTER + r * cs[0] + u * cs[1]); book.more('Meter_Back', put(turn([(0, .0040), (.0024, .0036), (.0028, .001)], tuple(cs), (0, 0, 1), 14)), 'Sabre_CabinPlastic')
    book.add('Screen_Meters', put(face(.084, .088, (0, -.002, .001), .004)), 'Sabre_ScreenMeters'); book.more('Meter_Back', put(ring_plate(rounded_box(0, -.002, .046, .048, .006), rounded_box(0, -.002, .0425, .0445, .005), .003, .006)), 'Sabre_GlossBlack')


def disc_uv(r, c, n=64):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False); P = np.r_[[(0, 0, 0)], np.c_[np.cos(t) * r, np.sin(t) * r, 0 * t]]; T = V([(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]); m = Mesh(P + V(c, float), T, N=np.tile([0, 0, 1.0], (n + 1, 1))); m.UV = P[:, :2] / (2 * r) + .5; return m


# ------------------------------------------------------------------ steering wheel (made flat: x right, y up, z towards the driver)
RW = .1835
def _rim_d(x, y):
    """Signed distance in the wheel's plane from the rim's middle line: round, flat at the bottom."""
    r = np.hypot(x, y); return smax(r - RW, -y - .150, .055)
def wheel_F(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(x); th = np.degrees(np.arctan2(y, a))
    d = _rim_d(x, y); grip = np.exp(-((th - 27) / 11) ** 2) + .5 * np.exp(-((th + 38) / 12) ** 2); w = .0152 + .0022 * grip; h = .0168 + .0022 * grip
    f = (np.sqrt((d / w) ** 2 + (z / h) ** 2 + 1e-9) - 1) * .015
    hub = rbox(P, (0, -.004, -.004), (.066, .062, .026), .024); hub = smax(np.hypot(x / 1.02, (y + .004) / .97) - .0655, np.abs(z + .006 + 1.6 * (x * x + y * y)) - .027, .012)
    arm = rbox(P, (0, 0, 0), (9, 9, 9), 0) * 0 + smax(np.maximum(np.abs(y + .004 - .02 * (a - .06) * 1.5) - (.030 - .10 * np.maximum(a - .07, 0)), .04 - a), smax(np.abs(z + .012 + .05 * (a - .06)) - .0085, a - .172, .01), .009)
    vx = np.abs(x) - (.0475 - .165 * np.maximum(-y - .060, 0)); low = smax(np.maximum(vx, .045 + y), smax(np.abs(z + .014 + .02 * (y + .06)) - .0085, -y - .152, .01), .006)
    return smin(smin(smin(f, arm, .010), low, .010), hub, .006)


STROKE = {'W': [[(0, 1), (.22, 0), (.5, .72), (.78, 0), (1, 1)]], 'R': [[(0, 0), (0, 1), (.62, 1), (.86, .86), (.86, .64), (.62, .50), (0, .50)], [(.45, .50), (.92, 0)]], 'S': [[(.92, .88), (.70, 1), (.22, 1), (0, .84), (0, .66), (.18, .54), (.72, .46), (.92, .32), (.92, .14), (.70, 0), (.20, 0), (0, .12)]]}
def letters(s, at, h, r, slant=.22, f=None):
    """Our own name in single strokes: h high, bars r thick, its middle at `at` (x right, y up, z out). f bends the points onto a shape."""
    out, w, g = [], h * 1.05, h * .34; L = len(s) * w + (len(s) - 1) * g
    for i, k in enumerate(s):
        for ln in STROKE[k]: p = V([(at[0] - L / 2 + i * (w + g) + x * w + (y - .5) * h * slant, at[1] + (y - .5) * h, at[2]) for x, y in ln]); out.append(tube(f(p) if f else p, r, 6))
    return join(out)


def steering(book):
    F = wheel_F; m = nets(F, (-.215, -.185, -.055), (.215, .215, .035), .0068); refine(m, F, deg=16, tiny=.0025, rounds=1); m.N = normals(F, m.P, 2e-4); m = thin(m, .00025)
    c = m.P[m.T].mean(1); r = np.hypot(c[:, 0], c[:, 1]); rim = np.abs(_rim_d(c[:, 0], c[:, 1])) < .0195; hub = (np.hypot(c[:, 0] / 1.02, (c[:, 1] + .004) / .97) < .071); arm = ~rim & ~hub
    put = lambda q: world(q, WHEEL, W_AX); N = 'Steer_Wheel'; pz = lambda x, y: .021 - 1.6 * (x * x + y * y)
    book.add(N, put(m.pick(rim)), 'Sabre_Leather', at=WHEEL); book.more(N, put(m.pick(arm)), 'Sabre_GlossBlack')
    # the airbag cover is the horn's button: a piece of its own, pressed in by the game; an empty oval for our badge
    book.add('Horn_Pad', put(m.pick(hub)), 'Sabre_CabinPlastic', N, at=WHEEL); book.more(N, put(turn([(.0655, .0), (.0668, .0052), (.0690, .0050), (.0700, -.006)], (0, -.004, 0), (0, 0, 1), 56)), 'Sabre_Void')
    t = np.linspace(0, 2 * np.pi, 44, endpoint=False); ov = V([(np.cos(a) * .0245, .012 + np.sin(a) * .0130, .0212 - .0010) for a in t]); book.more('Horn_Pad', put(tube(ov, .0015, 8, True)), 'Sabre_Chrome'); q = flat([(np.cos(a) * .0242, .012 + np.sin(a) * .0127) for a in t], .0209); book.more('Horn_Pad', put(q), 'Sabre_GlossBlack')
    # thumb switches: a pod on each arm with a satin edge, a roller and four keys
    for sg in (1, -1):
        o_ = [(.070, .034), (.112, .030), (.145, .014), (.150, .002), (.140, -.024), (.074, -.033)]; o_ = [(sg * a, b) for a, b in o_][::sg]; ro = rounded(o_, 5); pod = plate(ro, .0040, .0014, (0, 0, -.0062), (1, 0, 0), (0, 1, 0)); book.more(N, put(pod), 'Sabre_CabinPlastic')
        e_ = V([(a, b, -.0026) for a, b in shrink(ro, .0010)]); e_ = e_[np.abs(e_[:, 0]) > .076]; k = np.argsort(np.arctan2(e_[:, 1], sg * e_[:, 0] - .078)); book.more(N, put(tube(e_[k], .0011, 6)), 'Sabre_Satin')
        keys = [(.0895, .0165, .0085, .0065), (.0895, -.0165, .0085, .0065), (.1235, .0120, .0085, .0060), (.1225, -.0135, .0085, .0060)]; book.more(N, put(join([box((sg * a, b, -.0012), (w_, h_, .0018), .0012, rot((0, 0, 1), -8 * sg)) for a, b, w_, h_ in keys])), 'Sabre_GlossBlack'); book.more(N, put(join([box((sg * a, b, .0007), (.0030, .0005, .0002), .0001) for a, b, _, _ in keys] + [box((sg * a, b, .0007), (.0005, .0026, .0002), .0001) for a, b, _, _ in keys[::2]])), 'Sabre_MarkWhite')
        book.more(N, put(turn([(.0, .0070), (.0046, .0070), (.0054, .0058), (.0054, -.0058), (.0046, -.0070), (0, -.0070)], (sg * .1075, -.0005, -.0010), (1, 0, 0), 16, 30)), 'Sabre_Satin')
        book.more(N, put(plate([(sg * a, b) for a, b in ((.078, -.037), (.122, -.031), (.118, -.041), (.086, -.047))][::sg], .0020, .0008, (0, 0, -.0070), (1, 0, 0), (0, 1, 0))), 'Sabre_GlossBlack')
        x_ = lambda y_: .0475 - .165 * max(-y_ - .060, 0); book.more(N, put(tube([(sg * (x_(y_) - .0030), y_, -.0050 - .02 * (y_ + .06)) for y_ in (-.071, -.10, -.142)], .0022, 8)), 'Sabre_Satin')
    ins = [(-.0385, -.072), (.0385, -.072), (.0275, -.136), (-.0275, -.136)]; book.more(N, put(plate(rounded(ins, 4), .0022, .0010, (0, 0, -.0062), (1, 0, 0), (0, 1, 0))), 'Sabre_Carbon'); book.more(N, put(join([plate(rounded_box(0, -.121, .0165, .0052, .0015, 3), .0032, .0006, (0, 0, -.0050), (1, 0, 0), (0, 1, 0))])), 'Sabre_GlossBlack'); book.more(N, put(letters('WRS', (0, -.121, -.0014), .0062, .00055)), 'Sabre_Satin')
    # red seam round the inside of the rim, and where the leather changes at the grips
    for a0, a1 in ((14, 166), (-64, -26), (206, 244)):
        a = np.radians(np.linspace(a0, a1, 60)); rr = RW - .0142; pts = np.c_[np.cos(a) * rr, np.sin(a) * rr, 0 * a + .0076]; up = np.c_[-np.cos(a) * .78, -np.sin(a) * .78, 0 * a + .62]
        if a0 < 0 or a1 > 200: k = _rim_d(pts[:, 0], pts[:, 1]) < -.010; pts, up = pts[k], up[k]
        if len(pts) > 6: book.more(N, put(stitches(pts, up, .0074)), 'Sabre_Stitch')
    for g_ in (52, 128, -22, 202):
        g = np.radians(g_); c_ = V([np.cos(g), np.sin(g), 0]) * RW; a = np.linspace(-1.9, 1.9, 22); w_, h_ = .0154, .0170; book.more(N, put(tube([c_ + V([np.cos(g), np.sin(g), 0]) * np.sin(b) * w_ + V([0, 0, 1.0]) * np.cos(b) * h_ for b in a], .0007, 5)), 'Sabre_Void')
    # column cover and stalks
    col = solid(lambda P: smax(capsule(P, WHEEL - W_AX * .075, WHEEL - W_AX * .30 , .050), -(P - (WHEEL - W_AX * .055)) @ -W_AX * -1 if False else (P - (WHEEL - W_AX * .050)) @ W_AX, .012), (.20, DY - .07, .62), (.52, DY + .07, .92), .014, 14, .005, 1); book.add('Cabin_Column', col, 'Sabre_CabinPlastic')
    for sg in (1, -1):
        r, u, a = basis(W_AX); o = WHEEL - a * .068; s = tube([o + r * sg * .045, o + r * sg * .085 + a * .006, o + r * sg * .128 + a * .016 + u * .006], [.0055, .0058, .0075], 12); book.add('Stalk_' + ('R' if sg > 0 else 'L'), s, 'Sabre_CabinPlastic', at=o + r * sg * .045); book.more('Stalk_' + ('R' if sg > 0 else 'L'), tube([o + r * sg * .128 + a * .016 + u * .006, o + r * sg * .150 + a * .021 + u * .008], [.0088, .0085], 12), 'Sabre_GlossBlack')


# ------------------------------------------------------------------ console, lever, handbrake, pedals
def console(book):
    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); top_ = np.interp(x, [-.62, -.30, -.26, -.20, .02, .16, .30, .42, .55], [.590, .590, .580, .510, .530, .555, .605, .660, .66]); w = np.interp(x, [-.62, -.2, .05, .30, .50], [.100, .100, .102, .106, .125])
        f = smax(smax(a - w, (z - top_) * .93, .018), np.maximum(-.62 - x, x - .56), .02)
        # side rails that climb to the dash
        rail = smax(np.abs(a - .099) - .013, z - np.interp(x, [-.06, .10, .28, .44], [.535, .580, .655, .735]), .010); rail = np.maximum(rail, np.maximum(-.05 - x, x - .52)); f = smin(f, rail, .008)
        cub = rbox(P, (.285, 0, .660), (.075, .078, .055), .012); f = smax(f, -cub, .006)                                     # tray under the screen
        for cx in (-.135,): f = smax(f, -rbox(P, (cx - .025, -.030, .535), (.066, .040, .055), .012), .005)                    # cup holders
        return f
    m = solid(F, (-.66, -.17, .27), (.58, .17, .78), .0135, 13, .004, 2); c = m.P[m.T].mean(1); m = m.pick((c[:, 2] > .29) & (dash(c) > -.004)); c = m.P[m.T].mean(1)
    soft = (c[:, 0] < -.262) & (c[:, 2] > .535) | (np.abs(c[:, 1]) > .082) & (c[:, 0] > -.04) & (c[:, 2] > np.interp(c[:, 0], [-.05, .5], [.50, .60]))
    book.add('Cabin_Console', m.pick(soft), 'Sabre_Leather'); book.more('Cabin_Console', m.pick(~soft), 'Sabre_CabinPlastic')
    for sg in (1, -1):
        x = np.linspace(-.03, .40, 40); p, n = on(F, np.stack([x, 0 * x + sg * .099, 0 * x + .80], 1), [(0, 0, -1)], .5); book.more('Cabin_Console', stitches(p + n * .0004 + V([0, sg * .006, 0]), n, pair=0), 'Sabre_Stitch')
        x = np.linspace(-.60, -.29, 30); p, n = on(F, np.stack([x, 0 * x + sg * .070, 0 * x + .80], 1), [(0, 0, -1)], .5); book.more('Cabin_Console', stitches(p + n * .0004, n, .0095, pair=.0036), 'Sabre_Stitch')
    z0 = .545; fr = lambda k: [(LEVER[0] + a * k, b * k) for a, b in rounded_box(0, 0, .072, .066, .022, 6)]
    q = ring_plate(fr(1.0), fr(.86), .007, .02); q = move(q, None, (0, 0, z0 + .004)); book.add('Cabin_GearFrame', q, 'Sabre_GlossBlack'); book.more('Cabin_GearFrame', tube(np.c_[V(fr(1.0)), np.full(len(fr(1.0)), z0 + .0085)], .0022, 6, True), 'Sabre_Satin')
    cup = [tube([(-.160 + .034 * e + np.cos(a) * .031, -.030 + np.sin(a) * .034, .5165) for a in np.linspace(0, 2 * np.pi, 30, endpoint=False)], .0018, 6, True) for e in (1, -1)]; book.more('Cabin_GearFrame', join(cup), 'Sabre_Satin')
    sock = lambda y, z, r: join([turn([(r * .72, -.004), (r * .74, .003), (r, .004), (r * 1.08, .001)], (.352, y, z), (-1, 0, 0), 22, 35)]); book.more('Cabin_GearFrame', join([sock(.045, .668, .0125)]), 'Sabre_Satin'); book.more('Cabin_GearFrame', join([box((.352, -.012 - .026 * i, .668), (.003, .0085, .0045), .0012) for i in range(2)]), 'Sabre_MarkWhite'); book.more('Cabin_GearFrame', join([box((.3495, -.012 - .026 * i, .668), (.002, .0072, .0030), .0008) for i in range(2)]), 'Sabre_Void')
    for i, x_ in enumerate((-.055, -.030)): book.more('Cabin_GearFrame', box((x_, .055, .5235), (.0100, .0170, .0045), .002, rot((0, 1, 0), -4)), 'Sabre_GlossBlack')
    # boot: folds of leather from the frame up to the lever
    n = 48; rings = []; o, t = V(fr(.875)), np.linspace(0, 1, 9)
    A = V([np.interp(np.linspace(0, len(o), n, endpoint=False), np.arange(len(o) + 1), np.r_[o[:, i], o[0, i]]) for i in range(2)]).T
    top_c = LEVER + (KNOB - LEVER) * .52
    for k, s in enumerate(t):
        e = s ** .62; c = V([LEVER[0], 0]) * (1 - e) + top_c[:2] * e; th = np.arctan2(A[:, 1], A[:, 0] - LEVER[0]); R0 = np.hypot(A[:, 0] - LEVER[0], A[:, 1]); R = R0 * (1 - e) + .0165 * e; fold = 1 + .10 * np.sin(th * 7 + s * 5) * np.sin(np.pi * s) + .07 * np.sin(s * 15) * (1 - s) * s * 3; z = (z0 + .004) * (1 - s ** 1.35) + (top_c[2] + .004) * s ** 1.35; rings.append(np.c_[c[0] + np.cos(th) * R * fold, c[1] + np.sin(th) * R * fold, np.full(n, z)])
    P = np.concatenate(rings); T = []
    for k in range(len(t) - 1):
        i = np.arange(n); j = (i + 1) % n; T += [np.stack([i + k * n, j + k * n, j + (k + 1) * n], 1), np.stack([i + k * n, j + (k + 1) * n, i + (k + 1) * n], 1)]
    b = shade(P, np.concatenate(T), 70); b = flip_to(b, V([0, 0, 1.0])); book.add('Gear_Boot', b, 'Sabre_Leather', at=LEVER)
    d = KNOB - LEVER; d = d / np.linalg.norm(d); kn = turn([(0, .036), (.0150, .0352), (.0215, .0315), (.0250, .024), (.0262, .012), (.0240, -.004), (.0190, -.018), (.0160, -.027)], KNOB, d, 40, 60)
    book.add('Gear_Lever', kn, 'Sabre_Leather', at=LEVER); book.more('Gear_Lever', turn([(.0160, -.026), (.0185, -.028), (.0185, -.034), (.0125, -.037), (.0105, -.046), (.0150, -.052), (.0165, -.058), (.0125, -.066), (.0070, -.070), (.0070, -.12)], KNOB, d, 32, 45), 'Sabre_CabinPlastic')
    book.more('Gear_Lever', turn([(.0152, .0352), (.0160, .0372), (.0180, .0372), (.0196, .0338)], KNOB, d, 36), 'Sabre_Satin'); r, u, a = basis(V([0, 0, 1.0]) * .999 + V([-.045, 0, 0])); cp = disc_uv(.0152, (0, 0, 0), 32); R = np.stack([V([0, -1.0, 0]), np.cross(d, V([0, -1.0, 0])), d], 1); cp2 = Mesh(cp.P @ R.T + KNOB + d * .0366, cp.T, N=cp.N @ R.T); cp2.UV = cp.UV; book.add('Gear_Cap', cp2, 'Sabre_GearCap', 'Gear_Lever', at=LEVER)
    # handbrake
    tip = HANDB + V([.225, .0, .062]); hb = solid(lambda P: smin(capsule(P, HANDB + V([.055, 0, .020]), tip - V([.012, 0, .003]), .0155), capsule(P, HANDB, HANDB + V([.07, 0, .022]), .0095), .02), HANDB - V([.03, .03, .03]), tip + V([.03, .03, .03]), .0085, 16, .003, 1); book.add('Handbrake', hb, 'Sabre_Leather', at=HANDB); dd = (tip - HANDB) / np.linalg.norm(tip - HANDB); book.more('Handbrake', turn([(.0128, .000), (.0132, .010), (.0075, .012), (.0072, .021), (0, .0225)], tip + dd * .002, dd, 24, 45), 'Sabre_Satin'); book.more('Handbrake', stitches(np.linspace(HANDB + V([.07, 0, .006]), tip - V([.03, 0, .018]), 20), V([.26, 0, -.96])), 'Sabre_Stitch')
    # pedals: drilled metal faces with rubber studs, hung from above (clutch, brake) or hinged at the floor (throttle)
    for nm, (y, x) in PEDAL.items():
        th = nm == 'Throttle'; w, h = (.026, .062) if th else (.034, .031); z = .355 if th else .405; c = V([x + .035, y, z]); ax_ = V([-.88, 0, .47]) if not th else V([-.80, 0, .60]); put = lambda q: world(q, c, ax_); at = V([x + .13, y, .62]) if not th else V([x + .075, y, .285]); N = 'Pedal_' + nm
        book.add(N, put(plate(rounded_box(0, 0, w, h, .008), .005, .0015, (0, 0, -.005), (1, 0, 0), (0, 1, 0))), 'Sabre_Satin', at=at); st = [(i, j) for i in (-1, 0, 1) for j in ((-1, 1) if not th else (-2, -1, 0, 1, 2)) if (i + j) % 2 or not th]
        book.more(N, put(join([turn([(0, .0022), (.0050, .0022), (.0058, .0012), (.0060, -.001)], (i * w * .58, j * h * (.55 if not th else .40), 0), (0, 0, 1), 12) for i, j in st])), 'Sabre_Void'); up = V([x + .16, y, .66]); book.more(N, tube([c - V([-.004, 0, .0]), c + V([.05, 0, .06]), c + V([.085, 0, .16]), up] if not th else [c + V([.006, 0, .02]), c + V([.055, 0, .10]), c + V([.085, 0, .24])], .006, 8), 'Sabre_Void')
    fr = world(plate(rounded_box(0, 0, .030, .078, .010), .006, .002, (0, 0, 0), (1, 0, 0), (0, 1, 0)), V([.655, .585, .37]), V([-.80, 0, .60])); book.add('Cabin_FootRest', fr, 'Sabre_Satin')


# ------------------------------------------------------------------ seats
_WU = ([0, .12, .24, .36, .47, .56, .63], [.222, .238, .246, .247, .238, .196, .150])       # the back's half width up its height
def _seat_uv(P):
    x, z = P[:, 0], P[:, 2]; s = np.radians(LEAN); return (x - BACK_X) * -np.sin(s) + (z - .44) * np.cos(s), (x - BACK_X) * np.cos(s) + (z - .44) * np.sin(s)
def seat_F(P):
    """A sports seat, its middle at y = 0, for a hip point at (-0.33, 0.50)."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y)
    x = x - .03; t = np.clip((x + .46) / .50, 0, 1); zc = .455 + .040 * t - .030 * np.sin(np.pi * t) ; cu = smax(np.abs(z - (zc - .062)) - .062, smax(np.abs(x + .215) - .265, a - .235, .05), .045)
    bo = rbox(np.stack([x + .20, a - .222 + .25 * (z - zc), z - (zc - .022 + .014 * np.sin(np.pi * t))], 1), (0, 0, 0), (.225, .040, .070), .036); cu = smin(cu, bo, .028)
    cu = cu + .0040 * np.exp(-((a - _cu_c(x + .03)) / .005) ** 2) * (z > zc - .05) + .0035 * np.exp(-((a - .172) / .005) ** 2) * (z > zc - .05) + .003 * np.exp(-((x + .045 + .5 * a * a) / .006) ** 2) * (a < .172) * (z > zc - .05)
    x = x + .03; u, d = _seat_uv(P); w = np.interp(u, *_WU); dd = .012 * np.cos((u - .16) * 7) - .012
    bk = smax(np.abs(d + .050 - dd) - .050, smax(np.abs(u - .305) - .325, a - w, .06), .045)
    wing = rbox(np.stack([d - .022 - dd + .10 * np.maximum(u - .30, 0), a - (w - .014) + .35 * (d - .02), u - .235], 1), (0, 0, 0), (.058, .034, .235), .032); bk = smin(bk, wing, .030)
    bk = bk + .0045 * np.exp(-((a - _bk_c(u)) / .005) ** 2) * (d > -.03) * (u < .60) + .0040 * np.exp(-((a - (w - .070)) / .005) ** 2) * (d > -.03)
    bk = bk - .006 * np.exp(-((a - (_bk_c(u) + w - .070) / 2) / .028) ** 2) * (d > -.03) * S((.56 - u) / .06)                                        # the side strips stand a little proud
    hu = u - .745; hd = rbox(np.stack([d + .036 + .35 * a * a - .10 * hu, a + .13 * hu, hu], 1), (0, 0, 0), (.052, .132, .098), .045); hd = hd + .003 * np.exp(-((a - (.098 - .13 * hu)) / .004) ** 2) * (d > 0)
    return smin(smin(cu, bk, .02), hd, .004)
def _cu_c(x): return .098 + .022 * S((x + .30) / .3)                      # the seams between the seat's middle and its side strips
def _bk_c(u): return np.interp(u, [.05, .22, .36, .47, .55, .62], [.100, .104, .098, .108, .070, .012])


def seats(book):
    F = seat_F; m = nets(F, (-.86, -.31, .28), (.12, .31, 1.36), .0165); refine(m, F, deg=13, tiny=.006, rounds=1); m.fix[:] = False; m.tag[:] = 1
    ub = lambda P: _seat_uv(P)[0]; isb = lambda P: ub(P) > .105
    C1 = lambda P: np.where(isb(P), np.abs(P[:, 1]) - _bk_c(ub(P)), np.abs(P[:, 1]) - _cu_c(P[:, 0])); C2 = lambda P: np.where(isb(P), np.abs(P[:, 1]) - (np.interp(ub(P), *_WU) - .070), np.abs(P[:, 1]) - .172)
    front_ = lambda P: np.where(isb(P), (_seat_uv(P)[1] > -.035) & (ub(P) < .66), P[:, 2] > .40)
    for C, lv in [(C, v) for C in (C2, C1) for v in (0, -.0055, .0055)]: m.fix[:] = m.fix & (lv != 0); cut(m, C, F, lv, where=lambda q, C=C: (np.abs(C(q)) < .06) & front_(q))
    m.N = normals(F, m.P, 8e-4); c = m.P[m.T].mean(1); k1, k2, fr = C1(c) < 0, C2(c) < 0, front_(c); u = ub(c)
    m.tag[fr & k2 & (u < .605)] = 2; m.tag[fr & k1 & (u < .62)] = 3; m = thin(m, .0006); mid_, side_ = m.tag == 3, m.tag == 2
    st = []
    x = np.linspace(-.30, .05, 40); p, n = on(F, np.stack([x, 0 * x + .180, 0 * x + .62], 1), [(0, 0, -1)], .4); st.append(stitches(p + n * .0004, n, .0095, pair=.0036))
    s = np.radians(LEAN); uu = np.linspace(.12, .600, 56); ww = np.interp(uu, *_WU) - .0605; f = V([np.cos(s), 0, np.sin(s)]); g = V([-np.sin(s), 0, np.cos(s)]); spot = lambda uu, ww: V([BACK_X, 0, .44]) + uu[:, None] * g + f * .30 + np.c_[0 * uu, ww, 0 * uu]
    p, n = on(F, spot(uu, ww), [-f], .5); st.append(stitches(p + n * .0004, n, .0095, pair=.0036)); hu = np.linspace(-.075, .080, 20); p, n = on(F, spot(.745 + hu, .104 - .13 * hu), [-f], .5); st.append(stitches(p + n * .0004, n, .0095)); st = join(st); st = join([st, st.mirrored()])
    def bent(q): o, n = on(F, spot(.745 + q[:, 1], q[:, 0]), [-f], .5); return o + n * .0010
    st = join([st, letters('WRS', (0, .028, 0), .030, .0021, f=lambda p: bent(np.concatenate([np.linspace(a, b, 5)[:-1] for a, b in zip(p[:-1], p[1:])] + [p[-1:]])))])
    for sg, nm in ((1, 'L'), (-1, 'R')):
        q = lambda k: move(k, None, (0, sg * DY, 0)); book.add('Seat_' + nm, q(m.pick(mid_)), 'Sabre_SuedeDark'); book.more('Seat_' + nm, q(m.pick(side_)), 'Sabre_Suede'); book.more('Seat_' + nm, q(m.pick(~mid_ & ~side_)), 'Sabre_Leather'); book.more('Seat_' + nm, q(st), 'Sabre_Stitch'); book.more('Seat_' + nm, q(join([tube([V([BACK_X - .042 * np.cos(s) - np.sin(s) * k_, e, .44 + np.cos(s) * k_ - .010]) for k_ in (.58, .68)], .006, 8) for e in (-.052, .052)] + [box((-.18, e, .30), (.24, .014, .016), .004) for e in (-.19, .19)])), 'Sabre_Satin')
    # rear bench
    def R(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); cu = rbox(np.stack([x + 1.17, y, z - .395 + .03 * np.cos(x * 6 + 7)], 1), (0, 0, 0), (.255, .64, .085), .05); s = np.radians(25); u = (x + 1.36) * -np.sin(s) + (z - .42) * np.cos(s); d = (x + 1.36) * np.cos(s) + (z - .42) * np.sin(s); bk = rbox(np.stack([d + .05, y, u - .27], 1), (0, 0, 0), (.055, .62, .30), .05); f = smin(cu, bk, .02); f = f + .004 * np.exp(-((a - .17) / .008) ** 2)
        for c_ in (0, .40): f = smin(f, rbox(np.stack([d + .055, a - c_, u - .62], 1), (0, 0, 0), (.045, .11, .058), .035), .004)
        return np.maximum(f, B.skin(P) + .05)
    r = solid(R, (-1.85, -.70, .28), (-.88, .70, 1.12), .026, 16, .012, 1); c = r.P[r.T].mean(1); a = np.abs(c[:, 1]); k = (np.abs(a - .37) < .13) & (c[:, 2] > .43); book.add('Seat_Rear', r.pick(k), 'Sabre_Suede'); book.more('Seat_Rear', r.pick(~k), 'Sabre_Leather')
    # belts on the pillars, buckles by the tunnel
    for sg, nm in ((1, 'L'), (-1, 'R')):
        pts = V([(-.32, .655, 1.17), (-.34, .690, .95), (-.35, .705, .70), (-.36, .70, .42)]) * [1, sg, 1]; w_ = V([.0235, 0, 0]); P = np.concatenate([[p - w_, p + w_] for p in pts]); T = V([t for i in range(3) for t in ((2 * i, 2 * i + 1, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 2))]); q = shade(P, T, 60); q = flip_to(q, V([0, -sg, 0.0])); book.add('Belt_' + nm, q, 'Sabre_Suede'); book.more('Belt_' + nm, box((-.32, .660 * sg, 1.18), (.035, .008, .022), .006), 'Sabre_CabinPlastic'); book.more('Belt_' + nm, box((-.40, .125 * sg, .50), (.022, .012, .040), .006, rot((0, 1, 0), 15)), 'Sabre_CabinPlastic'); book.more('Belt_' + nm, box((-.389, .125 * sg, .543), (.019, .0115, .0045), .003, rot((0, 1, 0), 15)), 'Sabre_MarkRed')


def doors(book):
    """The four door cards: a soft rail under the window, a black swoosh round the handle, a padded middle with a double red
    seam, an armrest with its switches, a pocket and a speaker. One shape, cut into its materials."""
    rl = lambda X: np.interp(X, [-.40, -.20, .05, .30, .55, .75, .90], [.775, .785, .812, .842, .872, .905, .915])       # the soft rail's lower edge
    sw = lambda X: np.interp(X, [-.40, .10, .24, .40, .52, .62, .70, .90], [.500, .770, .8345, .795, .778, .790, .815, .885]) # the swoosh's lower edge (it starts at x = .24)
    for k, sh, lo, hi in (('F', 0.0, -.225, .885), ('R', .86, -.905, -.265)):
        X = lambda P, sh=sh: P[:, 0] + sh; base = lambda P: -(B.skin(P) + INNER)
        rail = lambda P: rl(X(P)) - P[:, 2]; swo = lambda P: np.maximum(np.maximum(rl(X(P)) * 0 + P[:, 2] - rl(X(P)), sw(X(P)) - P[:, 2]), .235 - X(P))
        top_ = lambda P: P[:, 2] - (B.belt(P[:, 0]) - .036)
        arm_z = lambda x: .632 + .085 * (x - .10)
        def F(P, k=k):
            x, z = X(P), P[:, 2]; b = base(P); r = rail(P); s_ = swo(P)
            d = .014 * S(-r / .016 + .5) + .008 * S(r / .020) - .010 * S(-s_ / .012 + .3)
            d = d - .0035 * np.exp(-((z - .505 - .03 * x) / .004) ** 2)                      # a line where the lower part starts
            e = np.hypot(x - .52, (z - .826) * 1.5); d = d - .016 * S((.075 - e) / .03)       # the dish behind the handle
            f = b - d
            arm = smax(smax(np.abs(z - (arm_z(x) - .030)) - .030 + .16 * np.maximum(-b * 0 + (b - 0), 0), b - .066 + .025 * S((x - .25) / .2), .020), np.maximum((-.190 if k == 'F' else -.025) - x, x - .60), .03); f = smin(f, arm, .022)
            if k == 'F':                                                                     # the switches' pod climbs towards the front
                q = np.stack([(x - .455) * .93 + (z - .690) * .37, b - .020, -(x - .455) * .37 + (z - .690) * .93], 1); f = smin(f, rbox(q, (0, 0, 0), (.120, .034, .026), .014), .014)
            low = smax(smax(np.abs(z - .425) - .080, b - .024, .012), np.maximum((-.195 if k == 'F' else -.030) - x, x - .43 - .6 * (z - .425)), .012); f = smin(f, low, .010)
            slot_ = np.maximum(np.maximum(np.abs(z - .488) - .020, np.abs(x - .10) - .26), np.maximum(b - .10, .002 - b)); f = smax(f, -slot_, .006)
            return f
        m = nets(F, (lo, .40, .295), (hi, .96, .99), .0150); refine(m, F, deg=13, tiny=.005, rounds=1); m.fix[:] = False; m.tag[:] = 1
        tp = lambda P: np.maximum(top_(P), np.maximum(lo + .004 - P[:, 0], P[:, 0] - hi + .004)); cut(m, tp, F, 0, where=lambda q: np.abs(tp(q)) < .05); m = m.pick(tp(m.P[m.T].mean(1)) < 0); m.fix[:] = False
        for C in (rail, swo): cut(m, C, F, 0, where=lambda q, C=C: (np.abs(C(q)) < .05) & (q[:, 2] > .70))
        lowC = lambda P: P[:, 2] - .505 - .03 * X(P); cut(m, lowC, F, 0, where=lambda q: np.abs(lowC(q)) < .05)
        m.N = normals(F, m.P, 6e-4); c = m.P[m.T].mean(1); m.tag[lowC(c) < 0] = 2; m.tag[swo(c) < 0] = 3; m = thin(m, .0007)
        e = hem(m, [(0, -.010, .6), (0, -.020, 1)], lambda q: q[:, 2] > .50); P0 = lambda x_, z_: on(F, [(x_ - sh, .30, z_)], [(0, 1, 0)], .7)
        x = np.linspace(.245, .735, 30); z = rl(x) - .0008 * 0; p, n = on(F, np.stack([x - sh, 0 * x + .3, z - .0035], 1), [(0, 1, 0)], .7); wd = np.interp(x, [.245, .40, .70, .735], [.0015, .0085, .0125, .0040]); d_ = np.gradient(p, axis=0); d_ /= np.linalg.norm(d_, axis=1, keepdims=True); up = np.cross(n, d_); up *= np.sign(up[:, 2:3])
        cr = V([[q + u_ * w_ * (h_ * 2 - .4) + n_ * (.0012 + .0022 * np.sin(np.pi * h_)) for h_ in np.linspace(0, 1, 5)] for q, u_, w_, n_ in zip(p, up, wd, n)]); a_, b_ = cr.shape[:2]; i, j = np.meshgrid(np.arange(a_ - 1), np.arange(b_ - 1), indexing='ij'); t = (i * b_ + j).ravel(); carb = shade(cr.reshape(-1, 3), np.concatenate([np.stack([t, t + 1, t + b_ + 1], 1), np.stack([t, t + b_ + 1, t + b_], 1)]), 60); carb = flip_to(carb, V([0, -1.0, 0]))
        line = strip(p - up * (wd * .45 + .0016)[:, None] + n * .0004, n, .0022, .0028)
        x = np.linspace(-.19 if k == 'F' else -.02, .60, 70); z = np.interp(x, [-.20, .05, .24, .40, .52, .62], [.758, .752, .772, .770, .757, .760]); q, n = on(F, np.stack([x - sh, 0 * x + .3, z], 1), [(0, 1, 0)], .7); sew = stitches(q + n * .0005, n, .0095, pair=.0036)
        x = np.linspace(-.19 if k == 'F' else -.02, .30, 44); q, n = on(F, np.stack([x - sh, 0 * x + .3, arm_z(x) - .022], 1), [(0, 1, 0)], .7); sew = join([sew, stitches(q + n * .0005, n, .0095, pair=.0036)])
        # the handle: a chrome blade in its dish, the lock beside it
        a, _ = P0(.468, .822); b, _ = P0(.588, .838); a, b = a[0], b[0]; y_ = min(a[1], b[1]) - .006; a, b = V([a[0], y_, .824]), V([b[0], y_, .836])
        han = join([tube([a + V([0, .012, 0]), a, a * .5 + b * .5 + V([0, -.006, -.004]), b + V([0, .002, 0]), b + V([.008, .016, .002])], [.0040, .0062, .0080, .0062, .0035], 12)]); o = [(-.066, -.004), (-.030, -.030), (.040, -.026), (.074, .012), (.030, .024), (-.040, .018)]
        rg = [on(F, [(.525 + u_ - sh, .30, .829 + v_)], [(0, 1, 0)], .7) for u_, v_ in rounded(o, 5)]; rg = tube([q[0] + n_[0] * .0006 for q, n_ in rg], .0024, 6, True); lk, _ = P0(.606, .812)
        if k == 'F':
            c0, _ = P0(.455, .60); y0 = on(F, [(.455, .30, .690)], [(0, 1, 0)], .7)[0][0][1]; U, W_ = V([.93, 0, .37]), V([-.37, 0, .93]); O = V([.455, y0 + .030, .690]) + W_ * .0262
            pod_ = plate(rounded([(-.112, -.026), (.100, -.026), (.114, -.012), (.108, .024), (-.112, .024)], 5), .0022, .0010, O, U, V([0, 1.0, 0])); pod_ = flip_to(pod_, W_); R = np.stack([U, V([0, 1.0, 0]), W_], 1); key = lambda u_, v_, a_, b_: box(O + U * u_ + V([0, 1.0, 0]) * v_ + W_ * .0050, (a_, b_, .0045), .0022, R @ rot((0, 1, 0), 9))
            sws = join([key(-.080 + .046 * i, -.012 + .025 * j, .0165, .0095) for i in range(2) for j in range(2)] + [key(.016, 0, .0095, .0170)]); knob = turn([(0, .0150), (.0085, .0150), (.0100, .0135), (.0108, .002), (.0150, .0012), (.0155, 0)], O + U * .066 + W_ * .002, W_, 26, 40); mk = join([box(O + U * (-.080 + .046 * i) + V([0, 1.0, 0]) * (-.012 + .025 * j) + W_ * .0098, (.0035, .0006, .0002), .0001, R @ rot((0, 1, 0), 9)) for i in range(2) for j in range(2)])
        else:
            y0 = on(F, [(.36 - sh, .30, arm_z(.36) - .03)], [(0, 1, 0)], .7)[0][0][1]; O = V([.36 - sh, y0 + .032, arm_z(.36) + .0005]); U, W_ = V([.996, 0, .085]), V([-.085, 0, .996]); R = np.stack([U, V([0, 1.0, 0]), W_], 1); pod_ = flip_to(plate(rounded_box(0, 0, .040, .020, .006), .0020, .0010, O, U, V([0, 1.0, 0])), W_); sws = box(O + W_ * .004, (.0165, .0100, .0045), .0022, R); knob = mk = None
        sx = .60 if k == 'F' else .47; q, n = on(F, [(sx - sh, .30, .440)], [(0, 1, 0)], .7); spk = turn([(0, .0045), (.040, .0060), (.062, .0066), (.0640, .0050)], q[0], n[0], 40, 40); rim_ = turn([(.0640, .0050), (.0660, .0085), (.0700, .0080), (.0730, .000)], q[0], n[0], 40, 40)
        for sg, nm in ((1, 'L'), (-1, 'R')):
            f = (lambda a: a) if sg > 0 else (lambda a: a.mirrored()); N = f'Door_{k}{nm}'; book.add(N, f(join([m.pick(m.tag == 1), e])), 'Sabre_Leather')
            for g_, mt in ((m.pick(m.tag == 2), 'Sabre_CabinPlastic'), (m.pick(m.tag == 3), 'Sabre_GlossBlack'), (carb, 'Sabre_Carbon'), (join([line, rg]), 'Sabre_Satin'), (han, 'Sabre_Chrome'), (sew, 'Sabre_Stitch'), (pod_, 'Sabre_GlossBlack'), (spk, 'Sabre_SuedeDark'), (rim_, 'Sabre_CabinPlastic'), (box(lk[0] + V([0, -.004, 0]), (.0085, .0050, .0055), .002), 'Sabre_CabinPlastic'), (box(lk[0] + V([-.0045, -.0088, 0]), (.0022, .0006, .0035), .0003), 'Sabre_MarkRed')): book.more(N, f(g_), mt)
            if k == 'F' and sg > 0: book.add('Button_Window', sws, 'Sabre_CabinPlastic', at=O)
            else: book.more(N, f(sws), 'Sabre_CabinPlastic')
            if knob: book.more(N, f(knob), 'Sabre_CabinPlastic'); book.more(N, f(mk), 'Sabre_MarkWhite')


def tuck(m, by=.003):
    """Nothing of the cabin comes out through the body: what does is pushed back under the skin."""
    for _ in range(4): d = np.maximum(B.skin(m.P) + by, 0); m.P = m.P - normals(B.skin, m.P) * d[:, None]


def linings(book, cell=.030):
    """Roof lining, pillars, doors and floor: the skin again, a hand's thickness further in."""
    F = lambda P: B.skin(P) + INNER; keep = lambda q: (q[:, 0] > -2.05) & (q[:, 0] < 1.02) & (q[:, 2] > .24) & ~((q[:, 0] > .60) & (q[:, 2] > .86) & (q[:, 2] < 1.0)) & ~((q[:, 2] < .80) & ((q[:, 0] < -.93) | (q[:, 0] > .90)))     # (the wheels turn there)
    m = nets(F, (-2.10, 0, .20), (1.10, 1.0, 1.46), cell, half=True); refine(m, F, 12, .012, 2); m.fix[:] = False; m.tag[:] = 1
    # the glass is asked for where it is, on the skin, not on this surface a hand further in: or the slim front pillars vanish
    out = lambda P: P + normals(F, P) * INNER
    for C_ in (B.windscreen, B.backglass, H.panes): C = lambda P, C_=C_: C_(out(P)); cut(m, C, F, -.004, where=lambda q: np.abs(C_(q)) < .2); tag_inside(m, C, 9, [1], -.004)
    B_ = lambda P: P[:, 2] - (B.belt(P[:, 0]) - .030); cut(m, B_, F, 0, where=lambda q: (np.abs(B_(q)) < .2) & (q[:, 1] > .4)); L = lambda P: P[:, 2] - .30; cut(m, L, F, 0)
    m.N = -normals(F, m.P); m.T = m.T[:, ::-1]; m = thin(m, .0012); c = m.P[m.T].mean(1); m = m.pick(keep(c) & (m.tag != 9)); c = m.P[m.T].mean(1); floor = c[:, 2] < .30; up = (B_(c) > 0) & ~floor; both = lambda a: join([a, a.mirrored()])
    book.add('Cabin_RoofLining', both(m.pick(up)), 'Sabre_Headliner'); d = m.pick(~up & ~floor); book.add('Cabin_DoorCards', both(d), 'Sabre_CabinPlastic')
    # the front pillars' trims: from the edge of the windscreen to the edge of the side window, all the way down to the dash
    rows = []
    for x in np.linspace(.98, .02, 26):
        a = np.radians(np.linspace(4, 86, 165)); O = np.tile([x, 0, .96], (len(a), 1)); D = np.stack([0 * a, np.sin(a), np.cos(a)], 1); p, n = on(lambda P: -B.skin(P), O, D, 1.2, 160)
        if len(p) < 160: continue
        s = np.flatnonzero(B.windscreen(p) <= 0)
        if not len(s): continue
        lo = s.max(); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[lo:], axis=0), axis=1))]; hi = min(lo + int(np.searchsorted(arc, .062)), len(p) - 1)
        if hi - lo < 2: continue
        A, Z, d = p[lo], p[hi], n[(lo + hi) // 2]; d = d if d[1] < 0 else -d; ridge = p[(lo + hi) // 2]; rows.append([A + d * .003, A * .75 + ridge * .25 + d * .024, ridge + d * .036, Z * .75 + ridge * .25 + d * .024, Z + d * .003])
    R = V(rows); xs = np.linspace(.93, .04, 18); R = np.stack([np.stack([np.polyval(np.polyfit(R[:, 2, 0], R[:, j, c], 2), xs) for c in range(3)], 1) for j in range(R.shape[1])], 1); q = R.shape[1]; T = [t for i in range(len(R) - 1) for j in range(q - 1) for t in ((i * q + j, i * q + j + 1, (i + 1) * q + j + 1), (i * q + j, (i + 1) * q + j + 1, (i + 1) * q + j))]; pil = flip_to(shade(R.reshape(-1, 3), V(T), 75), V([-.2, -1.0, -.3])); tuck(pil); book.more('Cabin_RoofLining', both(pil), 'Sabre_Headliner')
    # where the back wheels stand the side comes further in: a plain panel beside the back seat
    yo = lambda x, z: (lambda y: y[np.r_[B.skin(np.stack([0 * y + x, y, 0 * y + z], 1)) < -.012, False].argmin() - 1])(np.linspace(.66, .92, 120))      # out to the skin, never through it
    w = plate([(-1.80, .28), (-.90, .28), (-.90, .62), (-1.02, .84), (-1.80, .84)], .004, .002, V([0, .650, 0]), V([1.0, 0, 0]), V([0, 0, 1.0])); w = flip_to(w, V([0, -1.0, 0])); t = shade(V([(-1.80, .650, .838), (-1.02, .650, .838), (-1.02, yo(-1.02, .838), .838), (-1.80, yo(-1.80, .838), .838)]), V([(0, 1, 2), (0, 2, 3)]), 30); t = flip_to(t, V([0, 0, 1.0])); u = shade(V([(-1.02, .65, .838), (-.90, .65, .62), (-.90, yo(-.90, .62), .62), (-1.02, yo(-1.02, .838), .838)]), V([(0, 1, 2), (0, 2, 3)]), 30); u = flip_to(u, V([1.0, 0, .5])); k = shade(V([(-.90, .65, .28), (-.90, yo(-.90, .28), .28), (-.90, yo(-.90, .62), .62), (-.90, .65, .62)]), V([(0, 1, 2), (0, 2, 3)]), 30); k = flip_to(k, V([1.0, 0, 0])); book.more('Cabin_DoorCards', both(join([w, t, u, k])), 'Sabre_CabinPlastic')
    # window reveals: from the lining out to the glass
    E = border(m.pick(up | (B_(c) > -.05) & ~floor)); q = m.pick(np.ones(len(m.T), bool)); e = hem(q, [(0, -.010, .5), (0, -.029, 1)], lambda p: ((H.panes(out(p)) < .02) | (B.windscreen(out(p)) < .02) | (B.backglass(out(p)) < .02)) & ~((p[:, 0] > .50) & (p[:, 2] < 1.01)))
    tuck(e); book.more('Cabin_RoofLining', both(e), 'Sabre_CabinPlastic')
    book.add('Cabin_Floor', thin_floor(), 'Sabre_Carpet')
    # the boot's floor and the sills' tops: nobody sees them, but without them the sun shines through the windows onto the road under the car
    o = [(-2.14, .66), (-2.0, .75), (-1.9, .79), (-1.72, .83), (-1.715, .54), (-.98, .54)]; bf = shade(V([(x, y, .345) for x, y in o] + [(x, -y, .345) for x, y in o]), V([t for i in range(5) for t in ((i, i + 1, i + 7), (i, i + 7, i + 6))]), 30)
    sl = shade(V([(-.95, -.85, .24), (.93, -.85, .24), (.93, .85, .24), (-.95, .85, .24)]), V([(0, 1, 2), (0, 2, 3)]), 30); book.more('Cabin_Floor', join([flip_to(q_, V([0, 0, 1.0])) for q_ in (bf, sl)]), 'Sabre_Carpet')
    doors(book)
    # sun visors, roof console, the inside mirror
    for sg in (1, -1):
        p, n = on(lambda P: -F(P), [(-.105, .33 * sg, 1.20), (.055, .33 * sg, 1.20)], [(0, 0, 1)], .4); t = np.degrees(np.arctan2(p[0][2] - p[1][2], p[1][0] - p[0][0])); book.add('Cabin_Visor_' + ('L' if sg > 0 else 'R'), box(p.mean(0) + V([0, 0, -.014]), (.080, .165, .007), .006, rot((0, 1, 0), t)), 'Sabre_Headliner')
    p, n = on(lambda P: -F(P), [(.05, 0, 1.2)], [(0, 0, 1)], .4); con = p[0]; t = np.degrees(np.arctan2(*(lambda a, b: (a[2] - b[2], b[0] - a[0]))(on(lambda P: -F(P), [(-.13, 0, 1.2)], [(0, 0, 1)], .4)[0][0], con))); R = rot((0, 1, 0), t); O = con + V([-.075, 0, .075 * np.tan(np.radians(t))]); at_ = lambda u, v, h: O + R @ V([u, v, -h])
    book.add('Cabin_RoofConsole', box(at_(0, 0, .010), (.082, .098, .016), .012, R), 'Sabre_CabinPlastic'); book.more('Cabin_RoofConsole', box(at_(.024, 0, .0265), (.040, .040, .0015), .001, R), 'Sabre_GlossBlack'); book.more('Cabin_RoofConsole', join([box(at_(.034, y_, .0290), (.0085, .0085, .0022), .0015, R) for y_ in (-.0225, 0, .0225)]), 'Sabre_CabinPlastic')
    book.add('Lamp_Dome', join([box(at_(.012, sg * .068, .0270), (.040, .0215, .0030), .002, R) for sg in (1, -1)]), 'Sabre_DomeLight'); book.add('Button_Dome', join([box(at_(-.045, sg * .040, .0275), (.0120, .0150, .0040), .002, R) for sg in (1, -1)]), 'Sabre_CabinPlastic', at=at_(-.045, 0, .0275)); book.more('Button_Dome', join([box(at_(-.045, sg * .040, .0317), (.0030, .0006, .0002), .0001, R) for sg in (1, -1)]), 'Sabre_MarkWhite')
    for sg in (1, -1):              # rubber-backed mats with a red edge
        for x0, x1, zz in ((-.02, .60, .284), (-.86, -.62, .284)): o = rounded_box((x0 + x1) / 2, sg * .385, (x1 - x0) / 2, .205, .04, 6); mt = plate(o, .006, .002, (0, 0, zz - .003), (1, 0, 0), (0, 1, 0)); nm = 'Cabin_Mats'; (book.add if nm not in book.nodes else book.more)(nm, mt, 'Sabre_Carpet'); book.more(nm, tube([(a, b, zz + .0025) for a, b in o], .0016, 5, True), 'Sabre_Stitch')
    # the high brake lamp on the shelf behind the back seat
    xs = np.linspace(-1.44, -2.02, 9); W = [on(lambda P: -F(P), [(x, 0, .965 + .10 * S((-x - 1.44) / .5))], [(0, 1, 0)], .95)[0] for x in xs]; W = V([w[0][1] if len(w) else .55 for w in W]); zz = .965 + .10 * S((-xs - 1.44) / .5); P = V([(x, y * (w + .012), z) for x, w, z in zip(xs, W, zz) for y in np.linspace(-1, 1, 9)]); T = V([t for i in range(8) for j in range(8) for t in ((i * 9 + j, i * 9 + j + 1, i * 9 + j + 10), (i * 9 + j, i * 9 + j + 10, i * 9 + j + 9))]); shelf = flip_to(shade(P, T, 60), V([0, 0, 1.0])); fr_ = flip_to(shade(np.r_[P[:9], P[:9] - V([-.01, 0, .20])], V([t for j in range(8) for t in ((j, j + 1, j + 10), (j, j + 10, j + 9))]), 60), V([1.0, 0, 0])); book.add('Cabin_Shelf', join([shelf, fr_]), 'Sabre_Carpet')
    q = V([-1.80, 0, 1.066]); book.add('Lamp_High', box(q, (.030, .115, .016), .006), 'Sabre_CabinPlastic'); book.more('Lamp_High', box(q + V([-.029, 0, .001]), (.003, .100, .008), .002), 'Sabre_BrakeLight')
    c = V([.165, .0, 1.300]); a = V([-1.718, .656, -.262]); a /= np.linalg.norm(a); body_ = solid(lambda P: rbox(P * [1 / 1.0, 1, 1] + V([0, 0, 1.0]) * .0, (0, 0, -.012), (.122, .034, .016), .015) + .10 * P[:, 0] ** 2 * 0, (-.14, -.05, -.04), (.14, .05, .02), .009, 16, .003, 1)
    book.add('Mirror_Inside', world(body_, c, a), 'Sabre_CabinPlastic', at=c); book.more('Mirror_Inside', tube([c - a * .02, c - a * .05 + V([0, 0, .02]), V([.245, 0, 1.345])], [.010, .007, .012], 10), 'Sabre_CabinPlastic'); g = face(.232, .058, (0, 0, .0046), .014, 8); g.UV = [1, 0] + g.UV * [-1, 1]; book.add('Sabre_MirrorGlass_C', world(g, c, a), 'Sabre_Mirror_C', at=c)


def thin_floor():
    """Carpet: flat floor, the tunnel in the middle, toe boards rising under the dash."""
    x = np.linspace(-1.75, .98, 24); y = np.linspace(-.80, .80, 27); X, Y = np.meshgrid(x, y, indexing='ij'); Z = .275 + (.13 - .10 * S((-.75 - X) / .2)) * np.exp(-(np.abs(Y) / .15) ** 4) + .34 * S((X - .62) / .34) + .05 * S((-.95 - X) / .2); 
    W = V([on(lambda P: -inner(P), [(a, .2, .31)], [(0, 1, 0)], .9)[0][0][1] if len(on(lambda P: -inner(P), [(a, .2, .31)], [(0, 1, 0)], .9)[0]) else .70 for a in x]); W = np.where((x < -.88) | (x > .88), np.minimum(W, .64), W); Y = Y / .80 * np.minimum(W + .02, .9)[:, None]; edge = np.abs(Y) > W[:, None] - .03; Z = np.where(edge, .32, Z); P = np.stack([X, Y, Z], -1).reshape(-1, 3); n = len(y); T = []
    for i in range(len(x) - 1): j = np.arange(n - 1); a = i * n + j; T += [np.stack([a, a + n, a + n + 1], 1), np.stack([a, a + n + 1, a + 1], 1)]
    T = np.concatenate(T); m = shade(P, T, 80); return flip_to(m, V([0, 0, 1.0]))


def build(book):
    dashboard(book); meters(book); steering(book); console(book); seats(book); linings(book)
