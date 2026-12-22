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
    t = np.clip((z - .60) / .36, 0, 1); w = .098 + .062 * S(t * 1.35); r, u, o = local(P, SCREEN, S_AX); c = smax(np.maximum(o + .012, -o - .16), smax(a - w, np.maximum(z - .957, .56 - z), .035), .016); f = smin(f, c, .020)
    return smax(np.maximum(f, inner(P) - .001), .565 - z, .02)


def dashboard(book):
    F = dash; m = nets(F, (.30, -.80, .54), (1.03, .80, .99), .0165); refine(m, F, deg=11, tiny=.004, rounds=2, where=lambda q: q[:, 0] < .80)
    # pads: soft top, stitched passenger pad, hard lower part
    split_ = lambda P: P[:, 2] - .7935; cut(m, split_, F, 0, where=lambda q: q[:, 0] < .60)
    m.N = normals(F, m.P); c = m.P[m.T].mean(1); m = m.pick((c[:, 0] < 1.0) & ((inner(c) < -.004) | (c[:, 2] > .90)) | (c[:, 0] < .60)); m = thin(m, .0005); c = m.P[m.T].mean(1)
    r, u, o = local(c, CLUSTER, C_AX); hole = (np.abs(r) < .172) & (np.abs(u + .004) < .064) & (o > -.02) & (o < .15) & (dash(c + normals(F, c) * .004) > 0)
    low = (split_(c) < 0) & (c[:, 0] < .72)
    book.add('Cabin_Dash', m.pick(~low & ~hole), 'Sabre_Leather'); book.more('Cabin_Dash', m.pick(low & ~hole), 'Sabre_CabinPlastic'); book.more('Cabin_Dash', m.pick(hole), 'Sabre_CabinPlastic')
    # a bright strip and a double red seam across the passenger's side
    ys = np.linspace(-.655, -.170, 40); p, n = on(F, np.stack([0 * ys + .2, ys, .797 + .0 * ys + .010 * ((ys + .17) / .5) ** 2], 1), [(1, 0, 0)]); book.add('Cabin_DashStrip', strip(p + n * .001, n, .0075, .003), 'Sabre_Satin')
    p, n = on(F, np.stack([0 * ys + .2, ys, .842 + .010 * ((ys + .17) / .5) ** 2], 1), [(1, 0, 0)]); book.add('Cabin_Stitch', stitches(p + n * .0004, n, pair=.0035), 'Sabre_Stitch')
    p, n = on(F, np.stack([0 * ys[:28] + .2, np.linspace(DY - .17, DY + .17, 28), .9175 - .036 * (np.linspace(-.17, .17, 28) / .19) ** 2 + .021], 1), [(1, 0, 0)])
    # glove box line and latch
    g = plate(rounded_box(-.40, .695, .205, .062, .016), .004, .002, V([.474, 0, 0]), V([0, 1.0, 0]), V([-.12, 0, .993])); g = flip_to(g, V([-1.0, 0, 0])); book.add('Cabin_Glovebox', g, 'Sabre_CabinPlastic'); book.more('Cabin_Glovebox', box((.461, -.40, .728), (.004, .032, .010), .003), 'Sabre_Satin')
    # air vents: two at the ends, two tall ones beside the screen
    for sg, yc in ((1, .640), (-1, -.640)):
        p, n = on(F, [(.1, yc, .848)], [(1, 0, 0)]); c, d = p[0], -V([1.0, -.10 * sg, 0]); d /= np.linalg.norm(d); fr = [(-.058, -.024), (.050, -.030), (.062, .004), (.040, .030), (-.058, .026)]; fr = [(a * sg, b) for a, b in fr]; put = lambda q: world(q, c + d * .002, d + V([0, 0, .18])); inn = [(a * .84, b * .78) for a, b in fr]
        book.add('Cabin_Vent_' + ('L' if sg > 0 else 'R'), put(ring_plate(fr, inn, .006)), 'Sabre_GlossBlack'); book.more('Cabin_Vent_' + ('L' if sg > 0 else 'R'), put(flat(inn, .0008)), 'Sabre_Void'); book.more('Cabin_Vent_' + ('L' if sg > 0 else 'R'), put(join([box((0, h, .0035), (.046, .0022, .0045), .0015, rot((1, 0, 0), -24)) for h in (-.012, 0, .012)] + [box((0, 0, .0085), (.006, .009, .003), .002)])), 'Sabre_CabinPlastic')
    # the middle panel
    put = lambda q: world(q, SCREEN, S_AX); out = [(-.152, .118), (.152, .118), (.158, .085), (.104, -.128), (.088, -.142), (-.088, -.142), (-.104, -.128), (-.158, .085)]; inn = [(a * .955, b * .955) for a, b in out]
    book.add('Cabin_Centre', put(ring_plate(out, inn, .014)), 'Sabre_Satin'); book.more('Cabin_Centre', put(flat(inn, .0095)), 'Sabre_GlossBlack')
    scr = face(.150, .206, (0, -.004, .0102), .005); book.add('Screen_Centre', put(scr), 'Sabre_ScreenCentre')
    for sg in (1, -1):
        sl = [(.093 * sg, .098), (.112 * sg, .098), (.132 * sg, .070), (.098 * sg, -.040), (.087 * sg, -.040)]; sl = sl if sg > 0 else sl[::-1]; ii = shrink(sl, .0035); book.more('Cabin_Centre', put(flat(ii, .0098)), 'Sabre_Void'); book.more('Cabin_Centre', put(ring_plate(sl, ii, .0125)), 'Sabre_Satin'); book.more('Cabin_Centre', put(join([box((.108 * sg, h, .0105), (.0014 + .009, .0016, .003), .0008, rot((1, 0, 0), 20)) for h in np.linspace(-.02, .085, 8)] + [box((.110 * sg, .035, .014), (.004, .010, .003), .002)])), 'Sabre_CabinPlastic')
        book.more('Cabin_Centre', put(turn([(.0, .011), (.0088, .011), (.0098, .010), (.0102, 0)], (.0885 * sg, -.066, .0095), (0, 0, 1), 26, 40)), 'Sabre_Satin'); book.more('Cabin_Centre', put(join([box((.0885 * sg - .002 * sg, h, .010), (.0085, .0065, .002), .0015) for h in (-.090, -.107)])), 'Sabre_CabinPlastic')
    # hazard switch and start button
    book.add('Button_Hazard', put(plate([(-.098 - .009, .096), (-.098 + .000, .108), (-.098 - .018, .108)][::-1], .0022, .0008, (0, 0, .0095), (1, 0, 0), (0, 1, 0))), 'Sabre_Needle')
    p, n = on(F, [(.1, .205, .770)], [(1, 0, 0)]); book.add('Button_Start', turn([(.0, .003), (.0125, .003), (.0135, .002)], p[0], n[0], 28, 40), 'Sabre_CabinPlastic'); book.more('Button_Start', turn([(.0135, .001), (.0142, .0042), (.0165, .0042), (.0172, 0)], p[0], n[0], 28, 40), 'Sabre_Satin'); book.more('Button_Start', turn([(.0098, .0032), (.0104, .0036), (.0110, .0032)], p[0], n[0], 28), 'Sabre_Needle')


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
    d = _rim_d(x, y); grip = np.exp(-((th - 22) / 13) ** 2); w = .0148 + .0016 * grip; h = .0168 + .0020 * grip
    f = (np.sqrt((d / w) ** 2 + (z / h) ** 2 + 1e-9) - 1) * .015
    hub = rbox(P, (0, -.004, -.004), (.066, .062, .026), .024); hub = smax(np.hypot(x / 1.02, (y + .004) / .97) - .070, np.abs(z + .006 + .10 * (x * x + y * y)) - .026, .014)
    arm = rbox(P, (0, 0, 0), (9, 9, 9), 0) * 0 + smax(np.maximum(np.abs(y + .004 - .02 * (a - .06) * 1.5) - (.030 - .10 * np.maximum(a - .07, 0)), .04 - a), smax(np.abs(z + .012 + .05 * (a - .06)) - .0085, a - .172, .01), .009)
    vx = np.abs(x) - (.022 + .10 * np.maximum(-y - .05, 0)); low = smax(np.maximum(np.abs(vx) - .0105, .03 + y), smax(np.abs(z + .014) - .0080, -y - .152, .01), .007)
    return smin(smin(smin(f, arm, .010), low, .010), hub, .006)


def steering(book):
    F = wheel_F; m = nets(F, (-.215, -.185, -.055), (.215, .215, .035), .0068); refine(m, F, deg=16, tiny=.0025, rounds=1); m.N = normals(F, m.P, 2e-4); m = thin(m, .00025)
    c = m.P[m.T].mean(1); r = np.hypot(c[:, 0], c[:, 1]); rim = np.abs(_rim_d(c[:, 0], c[:, 1])) < .0195; hub = (np.hypot(c[:, 0] / 1.02, (c[:, 1] + .004) / .97) < .071); arm = ~rim & ~hub
    put = lambda q: world(q, WHEEL, W_AX); N = 'Steer_Wheel'
    book.add(N, put(m.pick(rim)), 'Sabre_Leather', at=WHEEL); book.more(N, put(m.pick(hub)), 'Sabre_CabinPlastic'); book.more(N, put(m.pick(arm)), 'Sabre_GlossBlack')
    # seam where the airbag cover meets the hub, an empty oval for our badge
    book.more(N, put(turn([(.0600, .010), (.0608, .0078), (.0616, .010)], (0, -.004, .006), (0, 0, 1), 56)), 'Sabre_Void')
    t = np.linspace(0, 2 * np.pi, 44, endpoint=False); ov = V([(np.cos(a) * .0235, .012 + np.sin(a) * .0125, .0195) for a in t]); book.more(N, put(tube(ov, .0015, 8, True)), 'Sabre_Chrome'); q = flat([(np.cos(a) * .0232, .012 + np.sin(a) * .0122) for a in t], .0198); book.more(N, put(q), 'Sabre_GlossBlack')
    # thumb switches
    for sg in (1, -1):
        pod = plate(rounded([(sg * .078, .024), (sg * .128, .017), (sg * .134, .006), (sg * .126, -.020), (sg * .078, -.026)], 5), .0040, .0014, (0, 0, -.0055), (1, 0, 0), (0, 1, 0)); book.more(N, put(pod), 'Sabre_CabinPlastic'); book.more(N, put(ring_plate(rounded_box(sg * .104, -.001, .021, .015, .005), rounded_box(sg * .104, -.001, .0195, .0135, .004), .0006 + .0, .004)), 'Sabre_Satin')
        book.more(N, put(join([box((sg * .104, h, -.0005), (.0085, .0040, .0018), .0012) for h in (.0085, -.0105)] + [box((sg * .1185, -.001, -.0005), (.0042, .0100, .0018), .0012), box((sg * .0895, -.001, -.0005), (.0042, .0100, .0018), .0012)])), 'Sabre_GlossBlack'); book.more(N, put(turn([(.0, .0045), (.0040, .0045), (.0046, .0035)], (sg * .104, -.001, -.001), (0, 1, 0), 14)), 'Sabre_Satin')
        book.more(N, put(plate([(sg * .015, -.060), (sg * .033, -.060), (sg * .040, -.128), (sg * .023, -.128)], .0014, .0006, (0, 0, -.0068), (1, 0, 0), (0, 1, 0))), 'Sabre_Satin')
    # red seam round the inside of the rim, upper part and lower corners
    for a0, a1 in ((28, 152), (-62, -28), (208, 242)):
        a = np.radians(np.linspace(a0, a1, 50)); rr = RW - .0142; pts = np.c_[np.cos(a) * rr, np.sin(a) * rr, 0 * a + .0072]; up = np.c_[-np.cos(a) * .78, -np.sin(a) * .78, 0 * a + .62]
        if a0 < 0 or a1 > 200: k = _rim_d(pts[:, 0], pts[:, 1]) < -.010; pts, up = pts[k], up[k]
        if len(pts) > 6: book.more(N, put(stitches(pts, up, .0088)), 'Sabre_Stitch')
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
        x = np.linspace(-.60, -.29, 30); p, n = on(F, np.stack([x, 0 * x + sg * .068, 0 * x + .80], 1), [(0, 0, -1)], .5); book.more('Cabin_Console', stitches(p + n * .0004, n), 'Sabre_Stitch')
    z0 = .545; fr = lambda k: [(LEVER[0] + a * k, b * k) for a, b in rounded_box(0, 0, .072, .066, .022, 6)]
    q = ring_plate(fr(1.0), fr(.86), .007, .02); q = move(q, None, (0, 0, z0 + .004)); book.add('Cabin_GearFrame', q, 'Sabre_Satin')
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
def seat_F(P):
    """A sports seat, its middle at y = 0, for a hip point at (-0.33, 0.50)."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y)
    x = x - .03; t = np.clip((x + .46) / .50, 0, 1); zc = .455 + .040 * t - .030 * np.sin(np.pi * t) ; cu = smax(np.abs(z - (zc - .062)) - .062, smax(np.abs(x + .215) - .265, a - .235, .05), .045)
    bo = rbox(np.stack([x + .20, a - .222, z - (zc - .030 + .012 * np.sin(np.pi * t))], 1), (0, 0, 0), (.225, .042, .062), .040); cu = smin(cu, bo, .030)
    cu = cu + .0035 * np.exp(-((a - .158) / .006) ** 2) * (z > zc - .05) + .003 * np.exp(-((x + .235) / .006) ** 2) * (a < .16) * (z > zc - .05)
    x = x + .03; b0 = V([BACK_X, 0, .44]); s = np.radians(LEAN); u = (x - b0[0]) * -np.sin(s) + (z - b0[2]) * np.cos(s); d = (x - b0[0]) * np.cos(s) + (z - b0[2]) * np.sin(s); w = np.interp(u, [0, .20, .42, .60], [.215, .232, .225, .150]); dd = .012 * np.cos((u - .16) * 7) - .012
    bk = smax(np.abs(d + .050 - dd) - .050, smax(np.abs(u - .30) - .315, a - w, .06), .045); wing = rbox(np.stack([d - .018 - dd, a - (w - .020), u - .255], 1), (0, 0, 0), (.050, .040, .225), .038); bk = smin(bk, wing, .030)
    bk = bk + .0035 * np.exp(-((a - (w - .075)) / .006) ** 2) * (d > -.03) + .003 * np.exp(-((u - .37) / .006) ** 2) * (a < w - .07) * (d > -.03)
    hd = rbox(np.stack([d + .045 + .10 * a * a / .02 * .06, y, u - .715], 1), (0, 0, 0), (.052, .125, .088), .045)
    return smin(smin(cu, bk, .02), hd, .004)


def seats(book):
    m = solid(seat_F, (-.80, -.31, .28), (.12, .31, 1.29), .0175, 13, .006, 1); c = m.P[m.T].mean(1); a = np.abs(c[:, 1]); s = np.radians(LEAN); u = (c[:, 0] - BACK_X) * -np.sin(s) + (c[:, 2] - .44) * np.cos(s); d = (c[:, 0] - BACK_X) * np.cos(s) + (c[:, 2] - .44) * np.sin(s); w = np.interp(u, [0, .20, .42, .60], [.215, .232, .225, .150])
    mid_ = ((c[:, 0] > -.29) & (a < .158) & (c[:, 2] > .40) & (u < .1)) | ((u > .06) & (u < .60) & (d > -.02) & (a < w - .075)) | ((u > .63) & (d > -.02) & (a < .10))
    st = []
    x = np.linspace(-.28, .05, 28); p, n = on(seat_F, np.stack([x, 0 * x + .166, 0 * x + .62], 1), [(0, 0, -1)], .4); st.append(stitches(p + n * .0004, n, .012))
    uu = np.linspace(.10, .585, 40); ww = np.interp(uu, [0, .20, .42, .60], [.215, .232, .225, .150]) - .066; f = V([np.cos(s), 0, np.sin(s)]); g = V([-np.sin(s), 0, np.cos(s)]); O = V([BACK_X, 0, .44]) + uu[:, None] * g + f * .30 + np.c_[0 * uu, ww, 0 * uu]; p, n = on(seat_F, O, [-f], .5); st.append(stitches(p + n * .0004, n, .012)); st = join(st); st = join([st, st.mirrored()])
    for sg, nm in ((1, 'L'), (-1, 'R')):
        q = lambda k: move(k, None, (0, sg * DY, 0)); book.add('Seat_' + nm, q(m.pick(mid_)), 'Sabre_Suede'); book.more('Seat_' + nm, q(m.pick(~mid_)), 'Sabre_Leather'); book.more('Seat_' + nm, q(st), 'Sabre_Stitch'); book.more('Seat_' + nm, q(join([tube([V([BACK_X - .05 * np.cos(np.radians(LEAN)) - np.sin(np.radians(LEAN)) * k_, e, .44 + np.cos(np.radians(LEAN)) * k_ - .012]) for k_ in (.58, .67)], .006, 8) for e in (-.055, .055)] + [box((-.18, e, .30), (.24, .014, .016), .004) for e in (-.19, .19)])), 'Sabre_Satin')
    # rear bench
    def R(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); cu = rbox(np.stack([x + 1.17, y, z - .395 + .03 * np.cos(x * 6 + 7)], 1), (0, 0, 0), (.255, .64, .085), .05); s = np.radians(25); u = (x + 1.36) * -np.sin(s) + (z - .42) * np.cos(s); d = (x + 1.36) * np.cos(s) + (z - .42) * np.sin(s); bk = rbox(np.stack([d + .05, y, u - .27], 1), (0, 0, 0), (.055, .62, .30), .05); f = smin(cu, bk, .02); f = f + .004 * np.exp(-((a - .17) / .008) ** 2)
        for c_ in (0, .40): f = smin(f, rbox(np.stack([d + .055, a - c_, u - .62], 1), (0, 0, 0), (.045, .11, .058), .035), .004)
        return np.maximum(f, B.skin(P) + .05)
    r = solid(R, (-1.85, -.70, .28), (-.88, .70, 1.12), .026, 16, .012, 1); c = r.P[r.T].mean(1); a = np.abs(c[:, 1]); k = (np.abs(a - .37) < .13) & (c[:, 2] > .43); book.add('Seat_Rear', r.pick(k), 'Sabre_Suede'); book.more('Seat_Rear', r.pick(~k), 'Sabre_Leather')
    # belts on the pillars, buckles by the tunnel
    for sg, nm in ((1, 'L'), (-1, 'R')):
        pts = V([(-.32, .655, 1.17), (-.34, .690, .95), (-.35, .705, .70), (-.36, .70, .42)]) * [1, sg, 1]; w_ = V([.0235, 0, 0]); P = np.concatenate([[p - w_, p + w_] for p in pts]); T = V([t for i in range(3) for t in ((2 * i, 2 * i + 1, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 2))]); q = shade(P, T, 60); q = flip_to(q, V([0, -sg, 0.0])); book.add('Belt_' + nm, q, 'Sabre_Suede'); book.more('Belt_' + nm, box((-.32, .660 * sg, 1.18), (.035, .008, .022), .006), 'Sabre_CabinPlastic'); book.more('Belt_' + nm, box((-.40, .125 * sg, .50), (.022, .012, .040), .006, rot((0, 1, 0), 15)), 'Sabre_CabinPlastic'); book.more('Belt_' + nm, box((-.391, .125 * sg, .541), (.016, .009, .003), .002, rot((0, 1, 0), 15)), 'Sabre_Reflector')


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
    R = V(rows); xs = np.linspace(.93, .04, 18); R = np.stack([np.stack([np.polyval(np.polyfit(R[:, 2, 0], R[:, j, c], 2), xs) for c in range(3)], 1) for j in range(R.shape[1])], 1); q = R.shape[1]; T = [t for i in range(len(R) - 1) for j in range(q - 1) for t in ((i * q + j, i * q + j + 1, (i + 1) * q + j + 1), (i * q + j, (i + 1) * q + j + 1, (i + 1) * q + j))]; pil = flip_to(shade(R.reshape(-1, 3), V(T), 75), V([-.2, -1.0, -.3])); book.more('Cabin_RoofLining', both(pil), 'Sabre_Headliner')
    # where the back wheels stand the side comes further in: a plain panel beside the back seat
    w = plate([(-1.80, .28), (-.90, .28), (-.90, .62), (-1.02, .84), (-1.80, .84)], .004, .002, V([0, .650, 0]), V([1.0, 0, 0]), V([0, 0, 1.0])); w = flip_to(w, V([0, -1.0, 0])); t = shade(V([(-1.80, .650, .838), (-1.02, .650, .838), (-1.02, .90, .838), (-1.80, .90, .838)]), V([(0, 1, 2), (0, 2, 3)]), 30); t = flip_to(t, V([0, 0, 1.0])); u = shade(V([(-1.02, .65, .838), (-.90, .65, .62), (-.90, .90, .62), (-1.02, .90, .838)]), V([(0, 1, 2), (0, 2, 3)]), 30); u = flip_to(u, V([1.0, 0, .5])); k = shade(V([(-.90, .65, .28), (-.90, .90, .28), (-.90, .90, .62), (-.90, .65, .62)]), V([(0, 1, 2), (0, 2, 3)]), 30); k = flip_to(k, V([1.0, 0, 0])); book.more('Cabin_DoorCards', both(join([w, t, u, k])), 'Sabre_CabinPlastic')
    # window reveals: from the lining out to the glass
    E = border(m.pick(up | (B_(c) > -.05) & ~floor)); q = m.pick(np.ones(len(m.T), bool)); e = hem(q, [(0, -.010, .5), (0, -.029, 1)], lambda p: ((H.panes(out(p)) < .02) | (B.windscreen(out(p)) < .02) | (B.backglass(out(p)) < .02)) & ~((p[:, 0] > .50) & (p[:, 2] < 1.01))); book.more('Cabin_RoofLining', both(e), 'Sabre_CabinPlastic')
    book.add('Cabin_Floor', thin_floor(), 'Sabre_Carpet')
    # door furniture
    for sg, nm in ((1, 'L'), (-1, 'R')):
        for xc, k in ((.26, 'F'), (-.80, 'R')):
            f = (lambda a: a) if sg > 0 else (lambda a: a.mirrored()); O = V([[xc, .2, z] for z in (.66, .80, .42, .91)]); p, n = on(lambda P: -F(P), O, [(0, 1, 0)], .9)
            if len(p) < 4: continue
            y = p[0][1]
            arm = solid(lambda P: np.maximum(smax(rbox(np.stack([P[:, 0] - xc, P[:, 1] - (y - .030), P[:, 2] - .655 - .06 * (P[:, 0] - xc)], 1), (0, 0, 0), (.235, .045, .032), .022), 0 * P[:, 0] - 1, .01), F(P)), (xc - .27, y - .10, .58), (xc + .27, y + .02, .73), .016, 15, .005, 1); nn = f'Door_{k}{nm}'
            book.add(nn, f(arm), 'Sabre_Leather'); pad = [(-.05, -.026), (.12, -.026), (.145, -.010), (.145, .022), (-.05, .026)]; pl = plate([(xc + .07 + a, y - .037 + b) for a, b in pad], .006, .002, (0, 0, .684), (1, 0, 0), (0, 1, 0)); pl = Mesh(pl.P + V([0, 0, 1.0]) * (.06 * (pl.P[:, :1] - xc)), pl.T, N=pl.N); pl = flip_to(pl, V([0, 0, 1.0])); book.more(nn, f(pl), 'Sabre_GlossBlack')
            if k == 'F': book.more(nn, f(join([box((xc + .055 + .034 * i, y - .040 + .020 * j - .010, .6945 + .06 * (.055 + .034 * i)), (.013, .0075, .004), .002) for i in range(3) for j in range(2 if i < 2 else 1)] + [turn([(0, .010), (.007, .009), (.009, .002)], (xc + .185, y - .040, .694 + .011), (0, 0, 1), 20)])), 'Sabre_CabinPlastic')
            q0, n0 = p[1], n[1]; h = join([tube([q0 + V([-.05, -.006, .0]), q0 + V([-.03, -.022, .004]), q0 + V([.03, -.024, .006]), q0 + V([.055, -.010, .006])], [.0055, .0070, .0070, .0055], 10)]); book.more(nn, f(h), 'Sabre_Satin'); cup = box(q0 + V([0, -.002, .003]), (.075, .004, .026), .003); book.more(nn, f(cup), 'Sabre_GlossBlack')
            st, sn = on(lambda P: -F(P), np.stack([np.linspace(xc - .40, xc + .36, 44), np.full(44, .2), np.linspace(.862, .838, 44)], 1), [(0, 1, 0)], .9); book.more(nn, f(stitches(st - sn * 0 + V([0, -.0006, 0]), V([0, -1.0, 0]))), 'Sabre_Stitch')
            sp = turn([(0, .004), (.050, .006), (.066, .008), (.072, .006), (.074, 0)], p[2] + V([.10, 0, 0]), (0, -1, 0), 32, 40); book.more(nn, f(sp), 'Sabre_CabinPlastic')
    # sun visors, roof console, the inside mirror
    for sg in (1, -1):
        p, n = on(lambda P: -F(P), [(-.105, .33 * sg, 1.20), (.055, .33 * sg, 1.20)], [(0, 0, 1)], .4); t = np.degrees(np.arctan2(p[0][2] - p[1][2], p[1][0] - p[0][0])); book.add('Cabin_Visor_' + ('L' if sg > 0 else 'R'), box(p.mean(0) + V([0, 0, -.014]), (.080, .165, .007), .006, rot((0, 1, 0), t)), 'Sabre_Headliner')
    p, n = on(lambda P: -F(P), [(.05, 0, 1.2)], [(0, 0, 1)], .4); con = p[0]; book.add('Cabin_RoofConsole', box(con + V([-.02, 0, -.008]), (.075, .060, .012), .008, rot((0, 1, 0), 10)), 'Sabre_CabinPlastic')
    # the high brake lamp on the shelf behind the back seat
    q, _ = on(lambda P: -F(P), [(-1.62, 0, .7)], [(0, 0, 1)], .9)
    if len(q): book.add('Lamp_High', box(q[0] + V([0, 0, -.030]), (.022, .115, .016), .006), 'Sabre_CabinPlastic'); book.more('Lamp_High', box(q[0] + V([-.021, 0, -.030]), (.003, .100, .008), .002), 'Sabre_BrakeLight')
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
