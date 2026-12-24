"""A cabin for a car of tools/cars, built round the same driver as every car's (driver/driver.json). The driver, the steering wheel, the pedals, the handbrake,
the seats and the meters are one block: they are made in the driver's own pose, then laid into the car (C.tilt, C.at: the car file's LOOK.seat). The dash, the
console, the doors and the linings follow the car's own skin and the numbers in C, so another car is other numbers. C: see talwar_cabin.py."""
import numpy as np
import kit
from kit import V, both, box, facing, hem, join, move, outward, plate, poly, rbox, rot, rounded, shade, smax, smin, solid, thin, tube, turn, capsule, cut, nets, refine, normals, tag_inside, S, Mesh, O, H, B
import inside as I
from inside import world, basis, local, face, stitches, on, flat, ring_plate, rounded_box, shrink, disc_uv, strip, flip_to
HIP = V([-.20, .55])


class Block:
    """The book, with everything that belongs to the driver's block laid into the car."""
    def __init__(s, book, C):
        a = np.radians(C.tilt); s.b, s.R = book, V([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); s.t = V([HIP[0] + C.at[0], -C.at[2], HIP[1] + C.at[1]]); s.h = V([HIP[0], 0, HIP[1]])
    def p(s, q): return (V(q, float) - s.h) @ s.R.T + s.t
    def m(s, m):
        q = Mesh(s.p(m.P), m.T, m.tag, m.N @ s.R.T)
        if hasattr(m, 'UV'): q.UV = m.UV
        return q
    def add(s, name, mesh, mat, parent='Car_Body', at=(0, 0, 0)): return s.b.add(name, s.m(mesh), mat, parent, s.p(at) if any(at) else at)
    def more(s, name, mesh, mat): s.b.more(name, s.m(mesh), mat)
    @property
    def nodes(s): return s.b.nodes


# ------------------------------------------------------------------ the block: wheel, meters, pedals, handbrake, seats
RW = I.RW
def wheel_F(kind):
    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(x); th = np.degrees(np.arctan2(y, a)); d = I._rim_d(x, y); d = smax(d, y - kind.get('flat_top', .30), .05); grip = np.exp(-((th - 27) / 11) ** 2) + .5 * np.exp(-((th + 38) / 12) ** 2); w, h = .0152 + .0022 * grip, .0168 + .0022 * grip; f = (np.sqrt((d / w) ** 2 + (z / h) ** 2 + 1e-9) - 1) * .015
        hx, hy, hr = kind['hub']; hub = smax(rbox(P, (0, -.004, 0), (hx, hy, .5), hr), np.abs(z + .006 + 1.3 * (x * x + y * y)) - .026, .010)
        for (x0, y0), (x1, y1), w0, w1 in kind['arms']:          # each arm on both sides, in the wheel's plane
            e = V([x1 - x0, y1 - y0]); q = np.stack([a - x0, y - y0], 1); t = np.clip(q @ e / (e @ e), 0, 1); dd = np.linalg.norm(q - t[:, None] * e, axis=1) - (w0 + (w1 - w0) * t); f = smin(f, smax(smax(dd, np.abs(z + .012 + .05 * (a - .06)) - .0085, .008), np.hypot(x, y) - RW, .006), .009)
        return smin(f, hub, .006)
    return F


def steering(b, C):
    k = C.wheel; F = wheel_F(k); m = nets(F, (-.215, -.185, -.055), (.215, .215, .035), .0068); refine(m, F, deg=16, tiny=.0025, rounds=1); hx, hy, hr = k['hub']; hubd = lambda c, g=.003: rbox(np.c_[c[:, :2], 0 * c[:, 0]], (0, -.004, 0), (hx + g, hy + g, 1), hr); on_rim = lambda c: np.abs(I._rim_d(c[:, 0], c[:, 1])) - .0195
    for f_, w_ in ((lambda c: c[:, 1] * np.cos(np.radians(-30)) - np.abs(c[:, 0]) * np.sin(np.radians(-30)), lambda c: on_rim(c) < .001), (lambda c: c[:, 1] * np.cos(np.radians(46)) - np.abs(c[:, 0]) * np.sin(np.radians(46)), lambda c: on_rim(c) < .001), (on_rim, lambda c: np.abs(on_rim(c)) < .01), (hubd, lambda c: np.abs(hubd(c)) < .01)): m.fix[:] = False; cut(m, f_, F, 0, where=w_)          # every border between two materials is a line of its own
    m.N = normals(F, m.P, 2e-4); c = m.P[m.T].mean(1); rim = np.abs(I._rim_d(c[:, 0], c[:, 1])) < .0195; hub = hubd(c) < 0; arm = ~rim & ~hub; put = lambda q: world(q, I.WHEEL, I.W_AX); N = 'Steer_Wheel'; th = np.degrees(np.arctan2(c[:, 1], np.abs(c[:, 0]))); hold = rim & (np.abs(th - 8) < 38); m.tag[:] = np.select([hold, rim, hub], [1, 2, 4], 3); m = thin(m, .00025); hold, rim, arm, hub = [m.tag == q for q in (1, 2, 3, 4)]; rim |= hold
    b.add(N, put(m.pick(hold)), 'Sabre_Leather', at=I.WHEEL); b.more(N, put(m.pick(rim & ~hold)), k.get('rim', 'Sabre_SuedeDark')); b.more(N, put(m.pick(arm)), k.get('arm', 'Sabre_Carbon')); b.add('Horn_Pad', put(m.pick(hub)), 'Sabre_CabinPlastic', N, at=I.WHEEL)
    o = [(a_, b_ - .004) for a_, b_ in rounded_box(0, 0, hx + .0035, hy + .0035, hr, 6)]; b.more(N, put(tube([(a_, b_, -.002) for a_, b_ in o], .0018, 6, True)), 'Sabre_Satin')
    # our own small mark: a curved blade
    bl = [(-.017, -.004), (-.006, .0035), (.008, .0065), (.019, .006), (.008, .0030), (-.004, -.0015)]; b.more('Horn_Pad', put(plate(rounded(bl, 3), .0016, .0004, (0, .006, .0192), (1, 0, 0), (0, 1, 0))), 'Sabre_Chrome')
    # the mark at twelve o'clock, seams at the grips, thumb pods with their keys
    a = np.radians(np.linspace(86.5, 93.5, 7)); top = min(RW, k.get('flat_top', .3)); b.more(N, put(tube([(np.cos(q) * RW, top + .0002, 0) for q in a], .0180, 14, caps=True)), C.accent)
    for a0, a1 in ((14, 62), (118, 166), (-30, -26), (206, 210)):
        a = np.radians(np.linspace(a0, a1, 40)); rr = RW - .0142; b.more(N, put(stitches(np.c_[np.cos(a) * rr, np.sin(a) * rr, 0 * a + .0076], np.c_[-np.cos(a) * .78, -np.sin(a) * .78, 0 * a + .62], .0074)), 'Sabre_Stitch')
    for g_ in (46, 134, -30, 210): g = np.radians(g_); c_ = V([np.cos(g), np.sin(g), 0]) * RW; a = np.linspace(-1.9, 1.9, 22); b.more(N, put(tube([c_ + V([np.cos(g), np.sin(g), 0]) * np.sin(q) * .0154 + V([0, 0, 1.0]) * np.cos(q) * .0170 for q in a], .0007, 5)), 'Sabre_Void')
    for sg in (1, -1):
        px, py, pw, ph = k['pod']; ro = [(sg * (px + a_), py + b_) for a_, b_ in rounded_box(0, 0, pw, ph, .008, 4)][::sg]; b.more(N, put(plate(ro, .0045, .0014, (0, 0, -.0060), (1, 0, 0), (0, 1, 0))), 'Sabre_GlossBlack')
        b.more(N, put(join([turn([(0, .0040), (.0052, .0040), (.0064, .0028), (.0066, 0)], (sg * (px + a_), py + b_, -.0016), (0, 0, 1), 16, 40) for a_, b_ in ((-pw * .5, ph * .42), (pw * .5, ph * .42), (0, -ph * .42))])), 'Sabre_CabinPlastic'); b.more(N, put(turn([(0, .0062), (.0044, .0062), (.0052, .0052), (.0052, -.0052), (0, -.0062)], (sg * px, py + ph * .40, -.0006), (1, 0, 0), 14, 30)), 'Sabre_Satin')
    # the drive mode's lever low on the wheel, in the car's colour
    kx, ky = k.get('key', (.040, -.088)); b.more(N, put(turn([(0, .0065), (.0085, .0062), (.0105, .0045), (.0108, -.010)], (kx, ky, -.002), (0, 0, 1), 24, 40)), C.accent); b.more(N, put(box((kx, ky, .0052), (.0016, .0090, .0022), .0010)), 'Sabre_Satin')
    # the column, its stalks, and the two paddles that stand still behind the wheel
    col = solid(lambda P: smax(capsule(P, I.WHEEL - I.W_AX * .075, I.WHEEL - I.W_AX * .30, .046), (P - (I.WHEEL - I.W_AX * .050)) @ I.W_AX, .012), (.20, I.DY - .07, .60), (.52, I.DY + .07, .92), .014, 14, .005, 1); b.add('Cabin_Column', col, 'Sabre_CabinPlastic')
    for sg in (1, -1):
        r, u, a = basis(I.W_AX); o = I.WHEEL - a * .074 - u * .012; nm = 'Stalk_' + ('R' if sg > 0 else 'L'); b.add(nm, tube([o + r * sg * .040, o + r * sg * .085 + a * .003 - u * .004, o + r * sg * .122 + a * .006 - u * .010], [.0050, .0052, .0066], 12), 'Sabre_CabinPlastic', at=o + r * sg * .040); b.more(nm, tube([o + r * sg * .122 + a * .006 - u * .010, o + r * sg * .140 + a * .008 - u * .012], [.0078, .0074], 12), 'Sabre_GlossBlack')
        if C.paddles:
            o_ = [(.058, -.030), (.108, -.052), (.126, -.036), (.137, .010), (.132, .066), (.116, .094), (.104, .088), (.100, .030), (.060, .014)]; q = [(sg * x, y) for x, y in rounded(o_, 4)][::sg]; (b.add if 'Cabin_Paddles' not in b.nodes else b.more)('Cabin_Paddles', put(plate(q, .0042, .0014, (0, 0, -.052), (1, 0, 0), (0, 1, 0))), 'Sabre_Carbon')
            mk = [box((sg * .121, .060, -.0474), (.0040, .0008, .0004), .0002)] + ([box((sg * .121, .060, -.0474), (.0008, .0040, .0004), .0002)] if sg > 0 else []); b.more('Cabin_Paddles', put(join(mk)), 'Sabre_MarkWhite')


def meters(b, C):
    """One deep window: the revs large in the middle, the speed small on the left, the display on the right."""
    CL = I.CLUSTER + V(C.meters_by); put = lambda q: world(q, CL, I.C_AX); r, u, a = basis(I.C_AX); w, h = C.window; b.add('Meter_Back', put(flat(rounded_box(0, 0, w, h, .022, 6), -.0065)), 'Sabre_GlossBlack')
    for nm, small, (cx, cy, R) in (('Rpm', 'Temp', C.dial_rpm), ('Speed', 'Fuel', C.dial_speed)):
        c = (cx, cy, 0); b.add('Meter_' + nm, put(disc_uv(R, c)), 'Sabre_Dial' + nm); b.more('Meter_Back', put(turn([(R - .001, -.004), (R - .0005, .0045), (R + .0014, .0075), (R + .0032, .0060), (R + .0042, -.004)], c, (0, 0, 1), 64, 40)), 'Sabre_Satin'); k = R / .0535; at = CL + r * cx + u * cy
        b.add('Needle_' + nm, put(plate([(-.0011 * k, .044 * k), (.0011 * k, .044 * k), (.0020 * k, .020 * k), (-.0020 * k, .020 * k)], .0010, .0003, (cx, cy, .0042), (1, 0, 0), (0, 1, 0))), 'Sabre_Needle', at=at)      # (a short bright hand that runs round the figure in the middle)
        cs = V([cx - .40 * R, cy - .50 * R, 0]); b.add('Needle_' + small, put(plate([(-.0006 * k, .0125 * k), (.0006 * k, .0125 * k), (.0009 * k, -.003 * k), (-.0009 * k, -.003 * k)], .0008, .0002, (cs[0], cs[1], .0020), (1, 0, 0), (0, 1, 0))), 'Sabre_Needle', at=CL + r * cs[0] + u * cs[1]); b.more('Meter_Back', put(turn([(0, .0040), (.0020 * k, .0036), (.0024 * k, .001)], tuple(cs), (0, 0, 1), 14)), 'Sabre_CabinPlastic')
    cx, cy, w_ = C.display; h_ = w_ * 352 / 336; b.add('Screen_Meters', put(face(w_, h_, (cx, cy, .001), .004)), 'Sabre_ScreenMeters')


def pedals(b, C):
    for nm, (y, x) in I.PEDAL.items():
        if nm == 'Clutch' and C.paddles: continue
        th = nm == 'Throttle'; w, h = (.024, .066) if th else (.044, .032); z = .355 if th else .405; c = V([x + .035, y, z]); ax_ = V([-.88, 0, .47]) if not th else V([-.80, 0, .60]); put = lambda q: world(q, c, ax_); at = V([x + .13, y, .62]) if not th else V([x + .075, y, .285]); N = 'Pedal_' + nm
        b.add(N, put(plate(rounded_box(0, 0, w, h, .006), .005, .0015, (0, 0, -.005), (1, 0, 0), (0, 1, 0))), 'Sabre_Satin', at=at); b.more(N, put(join([box((0, j * h * .30, .0008), (w * .74, h * .07, .0014), .0008) for j in (-2, -1, 0, 1, 2)])), 'Sabre_Void')
        b.more(N, tube([c, c + V([.05, 0, .06]), c + V([.085, 0, .16]), V([x + .16, y, .64])] if not th else [c + V([.006, 0, .02]), c + V([.045, 0, .09]), c + V([.060, 0, .17])], .006, 8), 'Sabre_Void')
    b.add('Cabin_FootRest', world(plate(rounded_box(0, 0, .030, .078, .010), .006, .002, (0, 0, 0), (1, 0, 0), (0, 1, 0)), V([.655, .585, .37]), V([-.80, 0, .60])), 'Sabre_Satin')


def handbrake(b, C):
    HB = I.HANDB; tip = HB + V([.225, 0, .062]); hb = solid(lambda P: smin(capsule(P, HB + V([.055, 0, .020]), tip - V([.012, 0, .003]), .0152), capsule(P, HB, HB + V([.07, 0, .022]), .0095), .02), HB - V([.03, .03, .03]), tip + V([.03, .03, .03]), .0085, 16, .003, 1); b.add('Handbrake', hb, 'Sabre_SuedeDark', at=HB); dd = (tip - HB) / np.linalg.norm(tip - HB)
    b.more('Handbrake', turn([(.0128, 0), (.0132, .008), (.0095, .011), (0, .0118)], tip + dd * .002, dd, 24, 45), 'Sabre_Satin'); b.more('Handbrake', tube([HB + dd * t + V([0, 0, .0]) for t in (.052, .060)], .0168, 16), C.accent)


_WS = ([0, .10, .22, .34, .46, .56, .63, .70, .78, .845, .90], [.205, .228, .246, .252, .246, .222, .176, .132, .112, .098, .060])      # the shell's half width up its back
def seat_F(P):
    """A one-piece bucket: a thin shell with high sides, the head's rest part of it, and two slots for a harness."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); x = x - .03; t = np.clip((x + .46) / .50, 0, 1); zc = .455 + .040 * t - .030 * np.sin(np.pi * t)
    cu = smax(np.abs(z - (zc - .026)) - .026, smax(np.abs(x + .215) - .270, a - .238, .05), .020); bo = rbox(np.stack([x + .19, a - .226 + .30 * (z - zc), z - (zc - .010 + .030 * np.sin(np.pi * t))], 1), (0, 0, 0), (.235, .026, .058), .024); cu = smin(cu, bo, .034)
    x = x + .03; u, d = I._seat_uv(P); w = np.interp(u, *_WS); dd = .012 * np.cos((np.minimum(u, .62) - .16) * 7) - .012 + .020 * S((u - .60) / .12) * 1.0
    bk = smax(np.abs(d + .022 - dd) - .022, smax(np.abs(u - .42) - .47, a - w, .05), .018); wing = rbox(np.stack([d - .034 - dd + .22 * np.maximum(u - .30, 0), a - (w - .010) + .30 * (d - .02), u - .25], 1), (0, 0, 0), (.066, .020, .255), .019); bk = smin(bk, wing, .034)
    slot = np.maximum(np.maximum(np.abs(u - .605 - .10 * a) - .017, np.abs(a - .083) - .040), -(d + .2)); bk = smax(bk, -slot, .008)
    f = smin(cu, bk, .035); g = lambda q, e, k: k * np.exp(-(q / e) ** 2)
    pad = (z > zc - .02) & (u < .10); f = f + g(a - .165, .005, .0040) * pad + g(a - .055, .005, .0030) * pad * (x < .02); up_ = (d > -.02) & (u > .10); f = f + g(a - (w - .062), .005, .0040) * up_ * (u < .58) + g(a - .055, .005, .0030) * up_ * (u < .56) + sum(g(u - q, .0045, .0030) for q in (.16, .23, .30, .37, .44, .51)) * up_ * (a < .055); return f


def seats(b, C):
    F = lambda P: smax(seat_F(P), C.floor + .004 - b.p(P)[:, 2], .006); m = nets(F, (-.86, -.31, .33), (.12, .31, 1.36), .0155); refine(m, F, deg=13, tiny=.006, rounds=1); m.fix[:] = False; ub = lambda P: I._seat_uv(P)[0]; dv = lambda P: I._seat_uv(P)[1]; isb = lambda P: ub(P) > .10
    C1 = lambda P: np.abs(P[:, 1]) - .055; C2 = lambda P: np.where(isb(P), np.abs(P[:, 1]) - (np.interp(ub(P), *_WS) - .062), np.abs(P[:, 1]) - .165); back = lambda P: np.where(isb(P), dv(P) + .020 - .020 * S((ub(P) - .60) / .12), P[:, 2] - .440)
    for f_ in (C2, C1): cut(m, f_, F, 0, where=lambda q, f_=f_: (np.abs(f_(q)) < .05) & (back(q) > -.01) & (ub(q) < .62))
    cut(m, lambda P: ub(P) - .585, F, 0, where=lambda q: (np.abs(ub(q) - .585) < .05) & (back(q) > -.01)); cut(m, back, F, 0, where=lambda q: np.abs(back(q)) < .05); m.N = normals(F, m.P, 8e-4); c = m.P[m.T].mean(1); u = ub(c); front = back(c) > 0; low = u < .585
    m.tag[:] = 1; m.tag[front & (C2(c) < 0) & low] = 2; m.tag[front & (C1(c) < 0) & low] = 3; m.tag[~front] = 4; m = thin(m, .0005); g = lambda k: m.pick(m.tag == k); st = []
    s = np.radians(I.LEAN); f = V([np.cos(s), 0, np.sin(s)]); up = V([-np.sin(s), 0, np.cos(s)]); spot = lambda uu, ww: V([I.BACK_X, 0, .44]) + uu[:, None] * up + f * .30 + np.c_[0 * uu, ww, 0 * uu]; uu = np.linspace(.12, .56, 50)
    for ww in (np.interp(uu, *_WS) - .054, 0 * uu + .063): p, n = on(F, spot(uu, ww), [-f], .5); st.append(stitches(p + n * .0004, n, .0095))
    x = np.linspace(-.30, .04, 38)
    for w_ in (.173, .063): p, n = on(F, np.stack([x, 0 * x + w_, 0 * x + .62], 1), [(0, 0, -1)], .4); st.append(stitches(p + n * .0004, n, .0095))
    st = join(st); st = join([st, st.mirrored()])
    three = getattr(C, 'three', None)          # a driver in the middle: two more seats, further back on either side (how far aside, how far back)
    for sg, nm in ((1, 'L'), (-1, 'R'), *(((0, 'M'),) if three else ())):
        off = (0, sg * I.DY, 0) if not three or nm == 'L' else (-three[1], I.DY + (three[0] if nm == 'M' else -three[0]), three[1] * np.tan(np.radians(C.tilt))); q = lambda k: move(k if nm == 'L' or not three else Mesh(k.P * [1, .92, 1], k.T, k.tag, k.N), None, off); N = 'Seat_' + nm; b.add(N, q(g(1)), 'Sabre_Leather'); b.more(N, q(g(2)), 'Sabre_Suede'); b.more(N, q(g(3)), 'Sabre_SuedeDark' if not C.stripe else C.stripe); b.more(N, q(g(4)), C.shell); b.more(N, q(st), 'Sabre_Stitch')
        b.more(N, q(join([ring_slot(e) for e in (1, -1)])), 'Sabre_Satin')
def ring_slot(e):
    s = np.radians(I.LEAN); f = V([np.cos(s), 0, np.sin(s)]); up = V([-np.sin(s), 0, np.cos(s)]); return tube([V([I.BACK_X, 0, .44]) + up * (.605 + .10 * .083 + v) + V([0, e * .083 + w, 0]) + f * .004 for w, v in rounded_box(0, 0, .0405, .0175, .014, 5)], .0030, 6, True)


# ------------------------------------------------------------------ the car's own: dash, console, doors, linings
class Shell:
    def __init__(s, C): s.C, s.inner = C, (lambda P: B.skin(P) + C.inner)


def dashboard(book, C, blk):
    inner = lambda P: B.skin(P) + C.inner; pf = poly(rounded(C.dash, 5)); cl, ca = blk.p(I.CLUSTER + V(C.meters_by)), blk.R @ I.C_AX; yd = cl[1]; w, h = C.window; sc, sa = V(C.screen_at), V(C.screen_ax) / np.linalg.norm(C.screen_ax)
    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); f = pf(x - .060 * (a / .7) ** 2.4, z + .014 * (a / .7) ** 2); dy = y - yd
        bw, bz = C.brow; q = rbox(np.stack([x - .030 * (dy / .19) ** 2, dy, z + .020 * (dy / bw) ** 2], 1), (cl[0] + .070, 0, cl[2] + bz - .051), (.115, bw + .014, .055), .034); f = smin(f, q, .030)           # the brow over the meters
        r, u, o = local(P, cl, ca); f = smax(f, -rbox(np.stack([r, u, o], 1), (0, 0, .075), (w + .004, h + .003, .080), .024), .007)
        # a long hollow across the passenger's side: the dash is two wings, one over the other
        g = C.hollow; hz = z - (g['z'] + g['rise'] * (a - .2)); f = smax(f, -smax(np.abs(hz) - g['h'] * S((a - .15) / .12) * S((.72 - a) / .1), x - (g['x'] + .060 * (a / .7) ** 2.4), .012) - 9 * ((y * yd >= -.05) & (np.abs(dy) < .24)), .012)
        # the middle: a slim bridge that carries the screen down to the console
        r, u, o = local(P, sc, sa); f = smin(f, smax(np.maximum(o + .010, -o - .085), smax(np.abs(y - getattr(C, 'mid_y', 0.0)) - (.092 + .10 * np.maximum(u - .05, 0)), np.abs(u + .01) - .135, .02), .012), .022); f = smax(f, .034 - B.arch_hole(P), .004) if hasattr(B, 'arch_hole') else f; return smax(f, B.skin(P) + np.where(z > .70, .010, C.inner) - .001, .004)
    lo, hi = (C.dash_x[0], -.86, C.dash_z[0]), (C.dash_x[1], .86, C.dash_z[1]); m = nets(F, lo, hi, .0165); xl = C.dash_x[0] + .36; refine(m, F, deg=11, tiny=.004, rounds=2, where=lambda q: q[:, 0] < xl + .08); m.fix[:] = False; line = lambda P: P[:, 2] - (C.hollow['z'] + C.hollow['rise'] * (np.abs(P[:, 1]) - .2)); cut(m, line, F, 0, where=lambda q: (np.abs(line(q)) < .05) & (q[:, 0] < xl)); edge = lambda P: np.minimum(B.skin(P) + np.where(P[:, 2] > .70, .010, C.inner) + .005, P[:, 0] - .60); m.fix[:] = False; cut(m, edge, F, 0, where=lambda q: np.abs(edge(q)) < .05); m.N = normals(F, m.P); m = m.pick(edge(m.P[m.T].mean(1)) < 0); near = lambda q: (lambda r, u, o: (np.abs(r) < w + .03) & (np.abs(u) < h + .03) & (o > -.02) & (o < .085))(*local(q, cl, ca))
    m.fix[:] = False; refine(m, F, deg=6, tiny=.0022, rounds=3, where=lambda q: (lambda r, u, o: (np.maximum(np.abs(r) - w, np.abs(u) - h) < .030) & (np.maximum(np.abs(r) - w, np.abs(u) - h) > -.010) & (o > -.01) & (o < .12))(*local(q, cl, ca)))          # (the rim round the gauges is thin and right before the eyes)
    ring = lambda r, u: rbox(np.stack([r, u, 0 * r], 1), (0, 0, 0), (w + .009, h + .008, 1), .026); m.fix[:] = False; cut(m, lambda q: ring(*local(q, cl, ca)[:2]), F, 0, where=near)
    m.fix[:] = False; cut(m, lambda q: local(q, cl, ca)[2] - .078, F, 0, where=lambda q: (lambda r, u, o: (np.abs(r) < w + .04) & (np.abs(u) < h + .04) & (np.abs(o - .078) < .03))(*local(q, cl, ca)))          # (its rim towards the driver as well: a border that isn't cut is a saw)
    m.N = normals(F, m.P); c = m.P[m.T].mean(1)
    r, u, o = local(c, cl, ca); hole = (ring(r, u) < 0) & (o > -.02) & (o < .16) & (F(c + normals(F, c) * .004) > 0) & (o < .078); low = (line(c) < 0) & (c[:, 0] < xl + .02); m.tag[:] = np.select([hole, low], [3, 2], 1); m = thin(m, .0005); m.P = pull_in(m.P, .005); hole, low = m.tag == 3, m.tag == 2
    book.add('Cabin_Dash', m.pick(~low & ~hole), 'Sabre_SuedeDark'); book.more('Cabin_Dash', m.pick(low & ~hole), 'Sabre_Leather'); book.more('Cabin_Dash', m.pick(hole), 'Sabre_CabinPlastic')
    # A low strip at the dash's far end closes the last centimetre to the glass; its hem runs back under the cowl, which is drawn from outside only, to a lip under the foot of the glass
    ys = np.linspace(-C.apron, C.apron, 81); xs = np.linspace(.66, 1.08, 169); P = []; rows = 14; under = lambda P: .0165 + 0 * P[:, 0]
    for y in ys:
        p, _ = on(F, np.stack([xs, 0 * xs + y, 0 * xs + .93], 1), [(0, 0, -1)], .4); far = B.skin(p) > -.0175; i = far.argmax() if far.any() else len(p) - 1
        g_ = np.linspace(.30, 1.25, 381); pg = O.hits(np.c_[g_, 0 * g_ + abs(y), 0 * g_ + 2.0], (0, 0, -1.0), 1.8, 160)[0]; ws = np.flatnonzero(B.windscreen(np.nan_to_num(pg)) < 0); P.append([p[i, 0] - .002, p[i, 2], g_[ws.max()] if len(ws) else p[i, 0]])
    from scipy.ndimage import gaussian_filter1d
    P = V(P)
    for i in range(len(ys) // 2 + 1, len(ys)):          # from the middle out: where the dash meets the pillar its end jumps back by a hand; the strip runs on
        for a_, b_ in ((i, i - 1), (len(ys) - 1 - i, len(ys) - i)):
            if P[a_, 0] < P[b_, 0] - .02: P[a_, :2] = P[b_, 0] - .01, P[b_, 1]
    xe, ze, xg = P[:, 0], P[:, 1], gaussian_filter1d(P[:, 2], 2.0, mode='nearest'); xl_ = np.minimum(xe - .030, xg - .033); R = []
    for r_ in np.linspace(0, 1, rows): x = xl_ + r_ * (xe - xl_); t_ = O.hits(np.c_[x, np.abs(ys), 0 * x + 2.0], (0, 0, -1.0), 1.8, 160)[0][:, 2]; R.append(np.c_[x, ys, t_ - .0048 - .0122 * S((x - xl_) / .025)])
    top_ = R[-1][:, 2]; R.append(np.c_[xe, ys, np.minimum(ze - .02, top_ - .004)]); P = np.concatenate(R); k = len(ys); T_ = V([t for r_ in range(0, rows * k, k) for i in range(k - 1) for t in ((r_ + i, r_ + i + 1, r_ + i + k + 1), (r_ + i, r_ + i + k + 1, r_ + i + k))]); e_ = P[T_[-1]]; T_ = T_[:, ::-1] if np.cross(e_[1] - e_[0], e_[2] - e_[0])[0] > 0 else T_
    book.add('Cabin_DashApron', thin(shade(P, T_, 60), .0004), 'Sabre_Void'); book.more('Cabin_DashApron', thin(shade(P - [0, 0, .0018], T_[:-2 * (k - 1), ::-1], 60), .0004), 'Sabre_Void')          # (its hem is seen from below and, where it falls, from above)
    xo_ = xe[-1]
    # past the strip's ends, out to the body's side: a dark wall under the fender, or the road shows between the dash and the pillar
    yw_ = C.apron - .02; g_ = np.linspace(.30, 1.25, 191); ws = np.flatnonzero(B.windscreen(np.nan_to_num(O.hits(np.c_[g_, 0 * g_ + yw_, 0 * g_ + 2.0], (0, 0, -1.0), 1.8, 160)[0])) < 0); xw_ = max(min(xo_, B.ARCHES[0][0] - B.ARCHES[0][2] - .020) if hasattr(B, 'ARCHES') else xo_, g_[ws.max()] + .012 if len(ws) else 0); q = []          # (ahead of the glass's foot: under the glass itself it would stand up into the view)
    for u in np.linspace(0, 1, 9):
        for v in np.linspace(0, 1, 8):
            z = .56 + v * (O.on_top(xw_, yw_)[0][2] - .010 - .56); y_ = np.linspace(yw_, 1.02, 200); in_ = (B.skin(np.c_[0 * y_ + xw_, y_, 0 * y_ + z]) < -.010) & arch_free(np.c_[0 * y_ + xw_, y_, 0 * y_ + z]); w_ = y_[in_].max() if in_.any() else w_ if v else yw_; y = yw_ + u * (w_ - yw_); q.append((xw_, y, min(z, O.on_top(xw_, y)[0][2] - .010)))
    book.more('Cabin_DashApron', both(facing(snug(shade(V(q), V([t for i in range(8) for j in range(7) for t in ((i * 8 + j, i * 8 + j + 1, (i + 1) * 8 + j + 1), (i * 8 + j, (i + 1) * 8 + j + 1, (i + 1) * 8 + j))]), 60), under), (-1.0, 0, 0))), 'Sabre_Void')
    # and the strip's hem runs on over this wall, out under the lower corner of the glass to the pillar
    yo = np.linspace(yw_ - .004, yw_ + .130, 20); xf = []
    for y in yo: pg = O.hits(np.c_[g_, 0 * g_ + y, 0 * g_ + 2.0], (0, 0, -1.0), 1.8, 160)[0]; ws = np.flatnonzero(B.windscreen(np.nan_to_num(pg)) < 0); xf.append(g_[ws.max()] if len(ws) and ws.max() > 5 else np.nan)
    xf = V(xf); xf = np.where(np.isnan(xf), np.nanmin(xf) if np.isfinite(xf).any() else xw_, xf); xf = gaussian_filter1d(xf, 1.5, mode='nearest'); xb_ = np.maximum(xw_ + .004, xf + .02); R = []
    for r_ in np.linspace(0, 1, 12): x = (xf - .033) + r_ * (xb_ - xf + .033); t_ = O.hits(np.c_[x, yo, 0 * x + 2.0], (0, 0, -1.0), 1.8, 160)[0][:, 2]; R.append(np.c_[x, yo, t_ - .0048 - .0122 * S((x - xf + .033) / .025)])
    q = np.concatenate(R); t_ = V([t for i in range(11) for j in range(19) for t in ((i * 20 + j, i * 20 + j + 1, (i + 1) * 20 + j + 1), (i * 20 + j, (i + 1) * 20 + j + 1, (i + 1) * 20 + j))]); t_ = t_[B.skin(q[t_].mean(1)) < -.002]
    book.more('Cabin_DashApron', both(shade(q, t_, 60)), 'Sabre_Void'); book.more('Cabin_DashApron', both(shade(q - [0, 0, .0018], t_[:, ::-1], 60)), 'Sabre_Void')
    xe_ = xe.max() + .012          # where the strip runs further ahead than this wall, a return joins the two
    if xe_ > xw_ + .015: q = [(x, yw_, .56 + v * (O.on_top(x, yw_)[0][2] - .010 - .56)) for x in np.linspace(xw_, xe_, 6) for v in np.linspace(0, 1, 8)]; book.more('Cabin_DashApron', both(facing(snug(shade(V(q), V([t for i in range(5) for j in range(7) for t in ((i * 8 + j, i * 8 + j + 1, (i + 1) * 8 + j + 1), (i * 8 + j, (i + 1) * 8 + j + 1, (i + 1) * 8 + j))]), 60), under), (0, -1.0, 0))), 'Sabre_Void')
    # and along the top of the doors, a finger behind their cards and the lining: a dark band where the two meet
    back = min(C.shelf_to + .004, C.door_x[0] - .03); q = []; xs = np.linspace(back, xw_, 60)
    holes = [(B.on_side(d_['at'], d_.get('r', .006)), d_.get('deep', .09) + .045) for d_ in getattr(B, 'D', {}).get('intakes', ())]; far_in = lambda x, y, z: max([dp for d_, dp in holes if d_(V([[x, y, z]]))[0] < .030] + [0])          # behind an opening in the side the dark band stands behind the duct
    for x in xs:
        for h_ in np.linspace(min(-.24, min(C.shelf_z(x), C.shelf_z(C.wall_x)) - .07 - float(B.belt(x))) if x < C.door_x[0] else -.24, .008, 8): z = min(float(B.belt(x)), O.on_top(x, .60)[0][2] + .015) + h_; y_ = np.linspace(.40, 1.02, 260); in_ = (B.skin(np.c_[0 * y_ + x, y_, 0 * y_ + z]) < -.009) & arch_free(np.c_[0 * y_ + x, y_, 0 * y_ + z]); w_ = y_[in_].max() if in_.any() else .40; q.append((x, w_ - far_in(x, w_, z), z))
    book.more('Cabin_DashApron', both(facing(snug(shade(V(q), V([t for i in range(59) for j in range(7) for t in ((i * 8 + j, i * 8 + j + 1, (i + 1) * 8 + j + 1), (i * 8 + j, (i + 1) * 8 + j + 1, (i + 1) * 8 + j))]), 60)), (0, -1.0, 0))), 'Sabre_Void')
    # behind the shoulders, from the end of the shelf out to that band
    q = []; zb = float(B.belt(back)) - .028; za = min(C.shelf_z(back), C.shelf_z(C.wall_x)) - .07; za = min(za, zb - .05)
    for u in np.linspace(0, 1, 9):
        for v in np.linspace(0, 1, 5): z = za + v * (zb - za); y_ = np.linspace(.40, 1.02, 260); in_ = B.skin(np.c_[0 * y_ + back, y_, 0 * y_ + z]) < -.009; w_ = y_[in_].max() if in_.any() else .57; w_ = w_ - far_in(back, w_, z); y = .56 + u * (max(w_, .57) - .56); q.append((back, y, min(z, O.on_top(back, y)[0][2] - .022)))
    book.more('Cabin_DashApron', both(facing(snug(shade(V(q), V([t for i in range(8) for j in range(4) for t in ((i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1), (i * 5 + j, (i + 1) * 5 + j + 1, (i + 1) * 5 + j))]), 60)), (1.0, 0, 0))), 'Sabre_Void')
    # seams along the upper wing, a satin blade under it, vents
    py0, py1 = getattr(C, 'pass_y', (-.72, -.13))
    for rng in ((py0 + .02, py1),): ys = np.linspace(*rng, 60); zz = C.hollow['z'] + C.hollow['rise'] * (np.abs(ys) - .2) + C.hollow['h'] + .026; p, n = on(F, np.stack([0 * ys + .1, ys, zz], 1), [(1, 0, 0)]); book.add('Cabin_Stitch', stitches(p + n * .0004, n, pair=.0038), 'Sabre_Stitch')
    ys = np.linspace(py0, py1, 40); zz = C.hollow['z'] + C.hollow['rise'] * (np.abs(ys) - .2) + C.hollow['h'] * S((np.abs(ys) - .15) / .12) + .006; p, n = on(F, np.stack([0 * ys + .1, ys, zz], 1), [(1, 0, 0)]); book.add('Cabin_DashLine', strip(p + n * .0015, n, .0075, .0050), C.accent)
    for i, (y, z, wv, hv, tl) in enumerate(C.vents):
        p, n = on(F, [(.05, y, z)], [(1, 0, 0)])
        if not len(p): continue
        if hv is None:                          # a round one, turning in its ring
            d = -V([1.0, 0, -.12]); d /= np.linalg.norm(d); nm = f'Cabin_Vent_{i}'; put = lambda q: world(q, p[0] + d * .006, d); book.add(nm, put(turn([(wv - .008, .001), (wv - .006, .010), (wv - .001, .012), (wv + .002, .009), (wv + .003, -.012)], (0, 0, 0), (0, 0, 1), 40, 40)), C.vent_ring); book.more(nm, put(turn([(0, .0005), (wv - .007, .0005)], (0, 0, 0), (0, 0, 1), 32)), 'Sabre_Void'); book.more(nm, put(join([box((0, h_, .0050), (np.sqrt((wv - .009) ** 2 - h_ * h_), .0016, .0045), .0010, rot((1, 0, 0), -20)) for h_ in np.linspace(-wv * .55, wv * .55, 3)])), 'Sabre_CabinPlastic'); book.more(nm, put(turn([(0, .0130), (.0060, .0125), (.0074, .0110), (.0080, .003)], (0, 0, 0), (0, 0, 1), 22, 45)), C.accent); continue
        d = -V([1.0, 0, -.12]); d /= np.linalg.norm(d); o_ = [(a_ + tl * b_, b_) for a_, b_ in rounded([(-wv, -hv * .7), (wv * .86, -hv), (wv, hv * .7), (-wv * .86, hv)], 4)]; put = lambda q: world(q, p[0] + d * .004, d); inn = shrink(o_, .0045); nm = f'Cabin_Vent_{i}'; book.add(nm, put(ring_plate(o_, inn, .010)), 'Sabre_GlossBlack'); book.more(nm, put(flat(inn, .0008)), 'Sabre_Void'); book.more(nm, put(join([box((tl * h_, h_, .0050), (wv - .010, .0016, .0055), .0010, rot((1, 0, 0), -20)) for h_ in np.linspace(-hv * .62, hv * .62, 3)])), 'Sabre_CabinPlastic'); book.more(nm, put(turn([(0, .0170), (.0060, .0165), (.0074, .0150), (.0080, .006)], (0, 0, 0), (0, 0, 1), 22, 45)), C.accent)
    # the screen, its frame, the row of keys under it with the hazard key in the middle
    put = lambda q: world(q, sc, sa); R3 = basis(sa); W_, H_ = C.screen; o_ = rounded_box(0, 0, W_ / 2 + .007, H_ / 2 + .007, .008, 5); book.add('Cabin_Centre', put(ring_plate(o_, shrink(o_, .006), .006)), 'Sabre_GlossBlack'); book.more('Cabin_Centre', put(flat(shrink(o_, .006), .0012)), 'Sabre_GlossBlack'); book.add('Screen_Centre', put(face(W_, H_, (0, 0, .0020), .004)), 'Sabre_ScreenCentre')
    yk = -H_ / 2 - .022; book.more('Cabin_Centre', put(join([box((x_, yk, -.002), (.0105, .0085, .0060), .002) for x_ in (-.058, -.029, .029, .058)])), 'Sabre_CabinPlastic'); book.more('Cabin_Centre', put(join([box((x_, yk, .0042), (.0040, .0006, .0002), .0001) for x_ in (-.058, -.029, .029, .058)])), 'Sabre_MarkWhite')
    at_ = sc + R3[1] * yk; book.add('Button_Hazard', put(box((0, yk, -.002), (.0115, .0095, .0075), .002)), 'Sabre_CabinPlastic', at=at_); tri = lambda k: V([(k * .0062 * np.cos(q), yk - .0008 + k * .0062 * np.sin(q), .0058) for q in np.radians([90, 210, 330])]); book.add('Lamp_Hazard', put(join([tube(tri(1.0), .0006, 5, True), tube(tri(.5), .0005, 5, True)])), 'Sabre_HazardLight', 'Button_Hazard', at=at_); return F


def console(book, C, blk, dash):
    xs, zs = zip(*C.console_top); xw, ws = zip(*C.console_wide); x0, x1 = xs[0], xs[-1]; hb0, hb1 = blk.p(I.HANDB), blk.p(I.HANDB + V([.225, 0, .062]))
    top_ = lambda x: np.interp(x, xs, zs); yc = getattr(C, 'mid_y', 0.0); lever_ = getattr(C, 'lever', False)
    def F(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y - yc); f = smax(smax(a - np.interp(x, xw, ws), (z - top_(x) - .012 * (1 - (a / .1) ** 2)) * .90, .016), np.maximum(x0 - x, x - x1), .02)
        sl = smax(np.abs(y - hb0[1]) - .021, np.maximum(hb0[0] - .040 - x, x - hb1[0] - .035), .006); f = smax(f, -np.maximum(sl, hb0[2] - .035 - z), .006)                          # the handbrake lies in a slot
        return f
    m = solid(F, (x0 - .03, yc - .17, .12), (x1 + .03, yc + .17, max(zs) + .05), .0130, 13, .004, 2); c = m.P[m.T].mean(1); m.fix[:] = False; cut(m, lambda P: dash(P) + .004, F, 0, where=lambda q: np.abs(dash(q) + .004) < .06); m.fix[:] = False; c = m.P[m.T].mean(1); m = m.pick((c[:, 2] > .135) & (dash(c) > -.0041)); edge_ = lambda P: np.abs(P[:, 1] - yc) - np.interp(P[:, 0], xw, ws) + .009; cut(m, edge_, F, 0, where=lambda q: (np.abs(edge_(q)) < .03) & (q[:, 2] > top_(q[:, 0]) - .03)); m.N = normals(F, m.P); c = m.P[m.T].mean(1); soft = (c[:, 0] < C.arm_to) & (c[:, 2] > np.interp(c[:, 0], xs, zs) - .05); topf = (edge_(c) < 0) & (m.N[m.T].mean(1)[:, 2] > .12) & (c[:, 2] > top_(c[:, 0]) - .03) & ~soft
    book.add('Cabin_Console', m.pick(topf), 'Sabre_Carbon'); book.more('Cabin_Console', m.pick(soft), 'Sabre_Leather') if soft.any() else None; book.more('Cabin_Console', m.pick(~soft & ~topf), 'Sabre_CabinPlastic')
    for sg in (1, -1) if C.arm_to > x0 + .1 else (): x = np.linspace(x0 + .03, C.arm_to - .03, 30); p, n = on(F, np.stack([x, 0 * x + yc + sg * .062, 0 * x + .95], 1), [(0, 0, -1)], .85); book.more('Cabin_Console', stitches(p + n * .0004, n, .0095, pair=.0036), 'Sabre_Stitch')
    # the gearbox's keys (reverse, neutral, automatic), or the lever in its boot; and the starter under its red guard
    U = lambda x, y=None: (lambda p, n: (p[0], n[0]))(*on(F, [(x, C.keys_y + yc if y is None else y, .95)], [(0, 0, -1)], .9)); row = []
    if lever_: lever(blk, C)
    else:
        for x in C.keys: p, n = U(x); e = V([1.0, 0, 0]) - n * n[0]; e /= np.linalg.norm(e); R = np.stack([e, np.cross(n, e), n], 1); row.append((p, n, R))
        book.add('Cabin_GearFrame', join([box(p + n * .0008, (.0165, .024, .0022), .0015, R) for p, n, R in row]), 'Sabre_GlossBlack'); book.more('Cabin_GearFrame', join([box(p + n * .0045, (.0128, .0195, .0040), .0022, R) for p, n, R in row]), 'Sabre_Satin')
        for (p, n, R), ch in zip(row, 'RNA'): book.more('Cabin_GearFrame', glyph(ch, p + n * .0088, R, .0085), 'Sabre_Void')
    p, n = U(C.start_x); e = V([1.0, 0, 0]) - n * n[0]; e /= np.linalg.norm(e); R = np.stack([e, np.cross(n, e), n], 1); book.add('Button_Start', turn([(0, .0060), (.0125, .0060), (.0140, .0045), (.0145, 0)], p, n, 28, 40), 'Sabre_CabinPlastic'); book.more('Button_Start', turn([(.0150, 0), (.0156, .0040), (.0180, .0040), (.0188, 0)], p, n, 28, 40), 'Sabre_Satin')
    g = [(-.0255, .0), (-.0255, .010), (-.012, .0215), (.016, .0225), (.0215, .018), (.0185, .0195), (-.010, .0185), (-.0225, .0085), (-.0225, 0)]; book.more('Button_Start', outward(plate([(b_, a_) for a_, b_ in g][::-1], .036, .0012, p - R[:, 1] * .018, n, R[:, 0])), 'Sabre_MarkRed') if C.guard else None
    # a net pocket and two cup rings behind the lever
    cp, _ = U(C.cup_x) if C.cup_x is not None else (None, None)
    if cp is not None: book.more('Cabin_GearFrame', turn([(.0300, -.030), (.0300, .001), (.0315, .0025), (.0350, .0022), (.0362, 0)], cp * [1, 0, 1] + V([0, C.cup_y + yc, 0]), (0, 0, 1), 36, 40), 'Sabre_Satin'); book.more('Cabin_GearFrame', facing(turn([(0, .0008), (.0302, .0008)], cp * [1, 0, 1] + V([0, C.cup_y + yc, 0]), (0, 0, 1), 30), (0, 0, 1)), 'Sabre_Void')


def lever(b, C):
    """The gear lever where the driver's right hand finds it (LEVER, KNOB in the block): a frame, a leather boot in folds, a stick and a knob."""
    L, K, z0, n, k = I.LEVER, I.KNOB, .545, 48, C.knob; fr = lambda q: [(L[0] + a * q, b_ * q) for a, b_ in rounded_box(0, 0, .060, .056, .054 if k.get('round_frame') else .018, 7)]; o = V(fr(.875)); t = np.linspace(0, 1, 9); top_c = L + (K - L) * .52; rings = []
    b.add('Cabin_GearFrame', move(ring_plate(fr(1.0), fr(.86), .007, .02), None, (0, 0, z0 + .004)), 'Sabre_GlossBlack'); b.more('Cabin_GearFrame', tube(np.c_[V(fr(1.0)), np.full(len(fr(1.0)), z0 + .0085)], .0022, 6, True), 'Sabre_Satin'); A = V([np.interp(np.linspace(0, len(o), n, endpoint=False), np.arange(len(o) + 1), np.r_[o[:, i], o[0, i]]) for i in range(2)]).T; th = np.arctan2(A[:, 1], A[:, 0] - L[0]); R0 = np.hypot(A[:, 0] - L[0], A[:, 1])
    for s_ in t: e = s_ ** .62; c = V([L[0], 0]) * (1 - e) + top_c[:2] * e; R = (R0 * (1 - e) + .0165 * e) * (1 + .10 * np.sin(th * 7 + s_ * 5) * np.sin(np.pi * s_) + .07 * np.sin(s_ * 15) * (1 - s_) * s_ * 3); rings.append(np.c_[c[0] + np.cos(th) * R, c[1] + np.sin(th) * R, np.full(n, (z0 + .004) * (1 - s_ ** 1.35) + (top_c[2] + .004) * s_ ** 1.35)])
    i = np.arange(n); j = (i + 1) % n; T = np.concatenate([q for a in range(8) for q in (np.stack([i + a * n, j + a * n, j + (a + 1) * n], 1), np.stack([i + a * n, j + (a + 1) * n, i + (a + 1) * n], 1))]); b.add('Gear_Boot', flip_to(shade(np.concatenate(rings), T, 70), V([0, 0, 1.0])), 'Sabre_Leather', at=L)
    d = (K - L) / np.linalg.norm(K - L); pr = {'ball': [(0, .0270), (.0100, .0250), (.0185, .0190), (.0240, .0100), (.0258, 0), (.0240, -.0100), (.0185, -.0180), (.0115, -.0235)], 'pear': [(0, .036), (.0150, .0352), (.0215, .0315), (.0250, .024), (.0262, .012), (.0240, -.004), (.0190, -.018), (.0130, -.027)], 'drum': [(0, .030), (.0175, .0295), (.0200, .0270), (.0205, 0), (.0195, -.022), (.0165, -.026), (.0115, -.027)]}[k['kind']]
    b.add('Gear_Lever', turn(pr, K, d, 40, 60), k.get('mat', 'Sabre_Leather'), at=L); b.more('Gear_Lever', turn([(.0118, -.023), (.0125, -.034), (.0085, -.040), (.0062, -.050), (.0062, -.13)], K, d, 28, 45), 'Sabre_Satin'); cap = disc_uv(.0125, (0, 0, 0), 32); R = np.stack([V([0, -1.0, 0]), np.cross(d, V([0, -1.0, 0])), d], 1); q = Mesh(cap.P @ R.T + K + d * (pr[0][1] + .0006), cap.T, N=cap.N @ R.T); b.more('Gear_Lever', q, C.accent)


GLYPH = {'R': [[(0, 0), (0, 1), (.62, 1), (.86, .86), (.86, .64), (.62, .50), (0, .50)], [(.45, .50), (.92, 0)]], 'N': [[(0, 0), (0, 1), (.9, 0), (.9, 1)]], 'A': [[(0, 0), (.45, 1), (.9, 0)], [(.18, .36), (.72, .36)]]}
def glyph(ch, at, R, h): return join([tube([at + R[:, 0] * (y - .5) * h - R[:, 1] * (x - .45) * h * .9 for x, y in ln], h * .055, 5) for ln in GLYPH[ch]])


def doors(book, C):
    """The door cards: a soft upper part, a blade in the car's colour that sweeps down into the armrest, a pull, the switches, a speaker."""
    # the wall at the window's sill, measured: further in than a hand's width from it there is only air (between the body and the glasshouse the
    # skin's distance has a dip of its own, and the thickened card once grew a loose shelf there, half a door wide)
    x0, x1 = C.door_x; xt = np.linspace(x0 - .02, x1 + .02, 40); yt = np.linspace(.45, 1.05, 241); sill = V([yt[np.flatnonzero(B.skin(np.stack([0 * yt + a, yt, 0 * yt + float(B.belt(V([a]))[0])], 1)) < 0).max()] for a in xt])
    sill = np.maximum.accumulate(sill); base = lambda P: np.maximum(-(B.skin(P) + C.inner), np.where(P[:, 2] > .62, np.interp(P[:, 0], xt, sill) - getattr(C, 'door_in', .10) - P[:, 1], -1)); sw = lambda x: np.interp(x, *zip(*C.sweep)); arm_z = lambda x: C.arm[0] + C.arm[1] * x; topz = lambda P: P[:, 2] - (B.belt(P[:, 0]) - getattr(C, 'door_top', .030))
    def F(P):
        x, z = P[:, 0], P[:, 2]; b = base(P); s_ = z - sw(x); d = .012 + .020 * S(s_ / .035 + .5) - .010 * S((sw(x) - .045 - z) / .02) - .004 * np.exp(-((z - C.low_z) / .004) ** 2); f = b - d
        arm = smax(smax(np.abs(z - (arm_z(x) - .032)) - .032, b - .070 + .030 * S((x - C.arm[3] + .22) / .2), .020), np.maximum(C.arm[2] - x, x - C.arm[3]), .03); f = smin(f, arm, .024)
        return smax(f, -(np.maximum(np.maximum(np.abs(z - C.low_z + .040) - .024, np.abs(x - .12) - .30), np.maximum(b - .10, .004 - b))), .006)
    m = nets(F, (x0, .40, C.floor + .01), (x1, .98, .98), .0150); refine(m, F, deg=13, tiny=.005, rounds=1); m.fix[:] = False; m.tag[:] = 1; tp = lambda P: np.maximum(topz(P), np.maximum(x0 + .004 - P[:, 0], P[:, 0] - x1 + .004)); cut(m, tp, F, 0, where=lambda q: np.abs(tp(q)) < .05); m = m.pick(tp(m.P[m.T].mean(1)) < 0); m.fix[:] = False
    up = lambda P: P[:, 2] - sw(P[:, 0]); lowC = lambda P: P[:, 2] - C.low_z
    for f_ in (up, lowC): cut(m, f_, F, 0, where=lambda q, f_=f_: np.abs(f_(q)) < .05)
    m.N = normals(F, m.P, 6e-4); c = m.P[m.T].mean(1); m.tag[up(c) > 0] = 2; m.tag[lowC(c) < 0] = 3; m = thin(m, .0007); m.P = pull_in(m.P, .005); e = hem(m, [(0, -.010, .6), (0, -.020, 1), (0, -.036, 1)], lambda q: q[:, 2] > C.floor + .05); g = lambda k: m.pick(m.tag == k); P0 = lambda x_, z_: on(F, np.stack([np.atleast_1d(x_), 0 * np.atleast_1d(x_) + .30, np.atleast_1d(z_)], 1), [(0, 1, 0)], .7)
    x = np.linspace(x0 + .04, x1 - .05, 60); p, n = P0(x, sw(x) + .013); acc = strip(p + n * .0030, n, .0075, .0042); p, n = P0(x, sw(x) + .032); sew = stitches(p + n * .0005, n, .0095, pair=.0036); x = np.linspace(C.arm[2] + .02, C.arm[3] - .20, 36); q, n = P0(x, arm_z(x) - .022); sew = join([sew, stitches(q + n * .0005, n, .0095)])
    a, b_ = P0(C.pull[0], C.pull[1])[0][0], P0(C.pull[2], C.pull[3])[0][0]; han = tube([a + V([0, .010, 0]), a + V([0, -.018, 0]), (a + b_) / 2 + V([0, -.030, .004]), b_ + V([0, -.018, 0]), b_ + V([0, .010, 0])], [.0065, .0085, .0095, .0085, .0065], 12); lp, ln = P0(C.latch[0], C.latch[1]); lat = tube([lp[0] + ln[0] * .004 - V([.034, 0, 0]), lp[0] + ln[0] * .011, lp[0] + ln[0] * .006 + V([.030, 0, .003])], [.0035, .0060, .0035], 10); dish = [on(F, [(C.latch[0] + u_, .30, C.latch[1] + v_)], [(0, 1, 0)], .7) for u_, v_ in rounded_box(0, 0, .050, .021, .018, 5)]; ring = tube([q[0] + n_[0] * .0006 for q, n_ in dish], .0022, 6, True)
    xs_ = C.switch_x; y0 = P0(xs_, arm_z(xs_) - .02)[0][0][1]; O_ = V([xs_, y0 + .032, arm_z(xs_) + .0020]); U, W_ = V([1.0, 0, C.arm[1]]) / np.hypot(1, C.arm[1]), V([-C.arm[1], 0, 1.0]) / np.hypot(1, C.arm[1]); R = np.stack([U, V([0, 1.0, 0]), W_], 1); pod = flip_to(plate(rounded_box(0, 0, .070, .023, .010), .0030, .0012, O_, U, V([0, 1.0, 0])), W_); key = lambda u_, v_: box(O_ + U * u_ + V([0, 1.0, 0]) * v_ + W_ * .0055, (.0125, .0085, .0045), .0022, R @ rot((0, 1, 0), 8)); keys = join([key(-.045, -.010), key(-.045, .010)]); knob = turn([(0, .0150), (.0085, .0150), (.0100, .0135), (.0108, .002), (.0150, .0012), (.0155, 0)], O_ + U * .034 + W_ * .002, W_, 26, 40)
    q, n = P0(C.speaker[0], C.speaker[1]); spk = turn([(0, .0045), (.040, .0060), (.058, .0066), (.0600, .0050)], q[0], n[0], 40, 40); rim = turn([(.0600, .0050), (.0620, .0080), (.0655, .0075), (.0680, 0)], q[0], n[0], 40, 40)
    for sg, nm in ((1, 'L'), (-1, 'R')):
        f = (lambda a: a) if sg > 0 else (lambda a: a.mirrored()); N = 'Door_F' + nm; book.add(N, f(join([g(2), e])), 'Sabre_SuedeDark')
        for q_, mt in ((g(1), 'Sabre_Leather'), (g(3), 'Sabre_CabinPlastic'), (acc, C.accent), (sew, 'Sabre_Stitch'), (han, 'Sabre_Leather'), (outward(lat), 'Sabre_Satin'), (ring, 'Sabre_Satin'), (pod, 'Sabre_GlossBlack'), (knob, 'Sabre_CabinPlastic'), (spk, 'Sabre_SuedeDark'), (rim, 'Sabre_CabinPlastic')): book.more(N, f(q_), mt)
        if sg > 0: book.add('Button_Window', keys, 'Sabre_CabinPlastic', at=O_)
        else: book.more(N, f(keys), 'Sabre_CabinPlastic')


def tuck(m, by=.003): I.tuck(m, by)
def pull_in(P, by=.006):
    """Points that came out through the skin, or closer to it than `by`, brought back inside."""
    P = V(P, float)
    for _ in range(4):
        i = np.flatnonzero(B.skin(P) > -by)
        if not len(i): break
        q = P[i]; g = np.stack([B.skin(q + e) - B.skin(q - e) for e in np.eye(3) * .003], 1) / .006; P[i] = q - g * ((B.skin(q) + by + .001) / np.maximum((g * g).sum(1), .1))[:, None]
    return P


def arch_free(P): return B.arch_hole(P) > .014 if hasattr(B, 'arch_hole') else np.ones(len(P), bool)
def snug(m, by=lambda P: np.where(P[:, 0] < -.60, .025, .014)):
    """A dark sheet that lies along the inside of the skin: cut small, every point brought inside, then thinned. (Between two far points it cut across the hollow over a door's shoulder and showed as a black sliver in the paint.)"""
    P, T = m.P, m.T
    for _ in range(2):
        E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); U, k = np.unique(E, axis=0, return_inverse=True); k = k.ravel(); n = len(T); a, b_, c = (len(P) + k[i * n:(i + 1) * n] for i in range(3)); P = np.concatenate([P, (P[U[:, 0]] + P[U[:, 1]]) / 2]); T = np.concatenate([np.stack(q, 1) for q in ((T[:, 0], a, c), (a, T[:, 1], b_), (c, b_, T[:, 2]), (a, b_, c))])
    for _ in range(5):
        f = B.skin(P) + by(P); i = np.flatnonzero(f > 0)
        if not len(i): break
        P[i] -= normals(B.skin, P[i]) * (f[i] + .0005)[:, None]
    q = P[T]; T = T[np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-9]; w = V([(1, 1, 1), (3, 0, 0), (0, 3, 0), (0, 0, 3), (1.5, 1.5, 0), (0, 1.5, 1.5), (1.5, 0, 1.5)]) / 3; inside_ = lambda m: (B.skin(np.einsum('wk,tkc->twc', w, m.P[m.T]).reshape(-1, 3)).reshape(-1, 7) < -.002).all(1)
    m = shade(P, T, 60); m = m.pick(inside_(m))
    for e in (.0005, .0002, .00005):          # thinned only as far as no wide triangle reaches out through the skin again: dropping such a one left a slit
        t = thin(m.copy(), e)
        if inside_(t).all(): return t
    return m


def facing(m, d):
    """The piece with its outside towards d, by its area. (By its points, a sheet with many small folded corners once turned its back on the driver and let the daylight in.)"""
    q = m.P[m.T]; return m if (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) @ V(d, float)).sum() > 0 else Mesh(m.P, m.T[:, ::-1], N=-m.N)
def cowl_(P): return B.cowl(P) if hasattr(B, 'cowl') else 0 * P[:, 0] + 9
def linings(book, C):
    """Roof lining, pillars, the wall behind the seats, floor: the skin again, a hand's thickness further in."""
    ducts = [(B.on_side(q['at'], q.get('r', .006)), q.get('deep', .09) + .012 - C.inner) for q in getattr(B, 'D', {}).get('intakes', ()) if max(a_ for a_, _ in q['at']) > C.wall_x - .05]          # where the side breathes in ahead of the wall, the lining goes round the duct
    def F(P):
        f = B.skin(P) + C.inner
        for d_, dp in ducts: f = f + max(dp, 0) * S((.072 - d_(P)) / .045)
        return smax(f, .020 - B.arch_hole(P), .012) if hasattr(B, 'arch_hole') else f          # and round the wheels' houses
    xb = C.wall_x; room = .60
    if hasattr(B, 'D') and B.D['layout'] != 'mid':          # the shelf runs back to the foot of the back window: a wall halfway would shut out the view
        x_ = np.linspace(-.4, -2.4, 1000); p, _ = O.hits(np.c_[x_, 0 * x_, 0 * x_ + 2.0], (0, 0, -1.0), 1.8, 160); g_ = p[B.backglass(np.nan_to_num(p)) < 0]
        if len(g_): C.shelf_to, room = g_[-1, 0] + .012, .90; C.shelf_z = lambda x, q=C.shelf_z, z=g_[-1, 2] - (.022 if 'hatch' in B.D else .040): np.minimum(q(x), z)
    m = nets(F, (min(xb - .55, C.shelf_to - .06), 0, C.floor - .02), (1.10, 1.0, max(1.20, float(O.on_top(-.25, 0)[0][2]) + .05)), .028, half=True); refine(m, F, 12, .012, 2); m.fix[:] = False; m.tag[:] = 1; out = lambda P: P + normals(F, P) * C.inner
    for C_, w_ in ((B.windscreen, -.012), (B.backglass, -.012), (B.panes, -.004)): f = lambda P, C_=C_: C_(out(P)); cut(m, f, F, w_, where=lambda q: np.abs(C_(q)) < .2); tag_inside(m, f, 9, [1], w_)          # (well under the glass's black border: with 4 mm a low look went between the two)
    belt = lambda P: P[:, 2] - (B.belt(P[:, 0]) - .026); wall = lambda P: xb - C.wall_lean * np.maximum(P[:, 2] - C.floor, 0) - .015 - P[:, 0]; cut(m, belt, F, 0, where=lambda q: (np.abs(belt(q)) < .2) & (q[:, 1] > .4)); cut(m, wall, F, 0, where=lambda q: np.abs(wall(q)) < .1); fore = lambda P: np.maximum(C.dash[0][0] - .44 - P[:, 0], np.maximum(P[:, 2] - C.dash_z[1] + .10, .64 - P[:, 2])); cut(m, fore, F, 0, where=lambda q: np.abs(fore(q)) < .1)          # (over the dash's end the dash itself reaches the skin)
    leaf = lambda P: np.maximum(np.maximum(C.door_x[0] + .012 - P[:, 0], P[:, 0] - C.door_x[1] + .012), P[:, 2] - B.belt(P[:, 0]) + .050); m.fix[:] = False; cut(m, leaf, F, 0, where=lambda q: (np.abs(leaf(q)) < .06) & (q[:, 1] > .3)); hid = (leaf(m.P[m.T].mean(1)) < 0) & (m.P[m.T].mean(1)[:, 1] > .3) & (m.tag != 9); m.tag[hid] = 9          # behind the door's own card there is none: two skins so close show through one another
    m.N = -normals(F, m.P); m.T = m.T[:, ::-1]; c = m.P[m.T].mean(1); g_ = m.tag != 9; m.tag[g_] = 10 + 1 * ((wall(c) < 0) | (c[:, 2] > C.shelf_z(c[:, 0])))[g_] + 2 * (belt(c) > 0)[g_] + 4 * (fore(c) > 0)[g_]; m = thin(m, .0012); c = m.P[m.T].mean(1); bit = lambda b_: ((m.tag - 10) & b_) > 0          # (thinned within its borders: a wide flat triangle has its middle anywhere)
    real = (B.skin(out(c)) > -.017) | (c[:, 0] < .10) | (c[:, 2] > B.belt(c[:, 0]) + .03)          # (a wing that meets the glasshouse in a hollow leaves a second sheet deep in the cabin, where two solids join: that is no lining)
    keep = real & bit(1) & (c[:, 0] < .98) & (c[:, 2] > C.floor + .01) & ~((c[:, 0] > C.dash[0][0] - .46) & (c[:, 2] > C.dash_z[1] - .06) & bit(2) & (c[:, 1] < .4)) & ~((c[:, 0] > .90) & (c[:, 2] < .75))
    if (~real & bit(4) & (c[:, 2] < B.belt(c[:, 0])) & (c[:, 2] > B.belt(c[:, 0]) - .12)).any(): keep &= bit(2) | (c[:, 0] < .10) | (c[:, 2] < B.belt(c[:, 0]) - .050)          # such a sheet frays the lining's lower strip along the door: the dark band behind it does its work
    m = m.pick(keep & bit(4) & (m.tag != 9)); up = bit(2)
    # the front pillars' trims: from the edge of the windscreen to the edge of the side window, all the way down to the dash
    rows, cross = [], []
    for x in np.linspace(*C.pillar, 26):
        z0 = min(.80, O.on_top(x, 0)[0][2] - .10); a = np.radians(np.linspace(4, 104, 201)); p, n = on(lambda P: -B.skin(P), np.tile([x, 0, z0], (len(a), 1)), np.stack([0 * a, np.sin(a), np.cos(a)], 1), 1.2, 160); s = np.flatnonzero(B.windscreen(p) <= -.012)
        if len(p) < 195 or not len(s): continue
        lo = s.max(); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; w_ = np.flatnonzero((B.panes(p) < .002) & (np.arange(len(p)) >= lo)); cross.append((x, p, n, lo, arc, int(w_[0]) if len(w_) else None))          # where the side window's glass begins: the trim never stands out over it, and in a slim pillar it leans on the windscreen's black edge
    wide = [arc[w_] - arc[lo] for x, p, n, lo, arc, w_ in cross if w_ is not None]; whole = bool(wide) and np.median(wide) < .112; x_w = max([q[0] for q in cross if q[5] is not None] + [-9]); last = [arc[w_] - arc[lo] for x, p, n, lo, arc, w_ in cross if x == x_w]          # the trim covers the whole pillar, from glass to glass; only a very broad one keeps the lining beside it
    for x, p, n, lo, arc, w_ in cross:
        if x > x_w + .072 and x_w > -9: continue          # it ends where the dash begins: further ahead, along the foot of the glass, it was cut to scraps
        w = C.pillar_w if not whole else 9 if w_ is not None else last[0] + (C.pillar_w - last[0]) * S((x - x_w) / .12); hi = min(lo + int(np.searchsorted(arc[lo:] - arc[lo], w)), len(p) - 1, len(p) - 1 if w_ is None else w_); lo = min(lo, int(np.searchsorted(arc, arc[hi] - .040)))
        if hi - lo < 2: continue
        A_, Z, d = p[lo], p[hi], n[(lo + hi) // 2]; d = d if d[1] < 0 else -d; ridge = p[(lo + hi) // 2]; rows.append([A_ + d * .003, A_ * .75 + ridge * .25 + d * .020, ridge + d * .030, Z * .75 + ridge * .25 + d * .020, Z + d * .003])
    from scipy.interpolate import UnivariateSpline
    R = V(rows); R = R[np.argsort(R[:, 2, 0])]; R = R[np.r_[True, np.diff(R[:, 2, 0]) > 1e-4]]; sm = lambda v: UnivariateSpline(R[:, 2, 0], v, k=3, s=len(R) * .0060 ** 2); xs = np.linspace(R[:, 2, 0].max(), R[:, 2, 0].min(), 26); R = np.stack([np.stack([sm(R[:, j, k])(xs) for k in range(3)], 1) for j in range(R.shape[1])], 1); run_ = (R[-1] - R[-4]) / max(np.linalg.norm(R[-1, 2] - R[-4, 2]), 1e-6); more = []
    for h_ in (.015, .030, .045, .060):          # it runs on a little under the roof's lining, and keeps to its side of the glass there
        r_ = R[-1] + run_ * h_
        for c_, C_ in ((4, B.panes), (0, B.windscreen)):
            t_ = np.linspace(1, .2, 33); f_ = np.flatnonzero(C_(r_[2] + (r_[c_] - r_[2]) * t_[:, None]) > .003); k_ = t_[f_[0]] if len(f_) else .2; r_[[c_, 3 if c_ else 1]] = r_[2] + (r_[[c_, 3 if c_ else 1]] - r_[2]) * k_
        more.append(r_)
    R = np.concatenate([R, V(more)]); q = R.shape[1]; T = [t for i in range(len(R) - 1) for j in range(q - 1) for t in ((i * q + j, i * q + j + 1, (i + 1) * q + j + 1), (i * q + j, (i + 1) * q + j + 1, (i + 1) * q + j))]; pil = flip_to(shade(R.reshape(-1, 3), V(T), 75), V([-.2, -1.0, -.3])); pil = snug(pil, lambda P: np.where(cowl_(P) < .020, .026, .006)); book.add('Cabin_RoofLining', both(pil), 'Sabre_Headliner')
    # behind a pillar's cover the lining stops: in a slim pillar its edge stood out past the cover as a black spike with light beside it
    reach_ = float(np.median(wide)) + .025 if whole else 0; by_ = np.percentile(R[:, 2, 1], 5) - .060; u_ = m.pick(up); d_ = m.pick(~up); under_ = lambda P: np.maximum(xs.min() + .014 - P[:, 0], np.maximum.reduce([P[:, 0] - x_w, B.panes(out(P)) - reach_, by_ - P[:, 1]])); u_.fix = np.zeros(len(u_.P), bool)
    if whole: cut(u_, under_, F, 0, snap=.05, where=lambda q: np.abs(under_(q)) < .1); u_ = u_.pick(under_(u_.P[u_.T].mean(1)) > 0)
    m = join([u_, d_]); book.more('Cabin_RoofLining', both(u_), 'Sabre_Headliner'); book.add('Cabin_DoorCards', both(d_), 'Sabre_CabinPlastic')
    x_ = np.linspace(-.6, 1.4, 300); p = O.hits(np.c_[x_, 0 * x_, 0 * x_ + 2.0], (0, 0, -1.0), 1.8, 160)[0]; p = np.nan_to_num(p); p = p[B.windscreen(p) < 0]; mid_ = (p[:, 2].min() + p[:, 2].max()) / 2          # (down the lower half of the windscreen the pillars' own trims reach the glass)
    e = hem(m.pick(np.ones(len(m.T), bool)), [(0, .010, .5), (0, C.inner - .0065, 1)], lambda p: ((B.panes(out(p)) < .02) | ((B.windscreen(out(p)) < .02) & (p[:, 2] > mid_)) | (B.backglass(out(p)) < .02)) & ~((p[:, 0] > .55) & (p[:, 2] < .95)) & (p[:, 1] > 2e-3)); tuck(e, .0065); book.more('Cabin_RoofLining', both(e), 'Sabre_Void')          # (from the lining's edge out to the glass; a rubber lip: sun along so narrow an edge falls in crumbs on the shadow map, so the edge is black, like the seal of a real one)
    # the wall behind the seats and the shelf under the back window
    wells_ = [(B.on_side(d_['at'], d_.get('r', .006)), d_.get('deep', .09) + .008) for d_ in getattr(B, 'D', {}).get('intakes', ())]          # and never into the duct of an opening in the side
    ry_ = np.linspace(.05, .97, 186)
    def reach(x, z):          # how far out from the middle one may go at this place, short of the skin, the wheels' houses and the ducts
        Q = np.c_[0 * ry_ + x, ry_, 0 * ry_ + z]; f = B.skin(Q); ok = f < -.018
        if hasattr(B, 'arch_hole'): ok &= B.arch_hole(Q) > .012
        for d_, dp in wells_: ok &= ~((d_(Q) < .006) & (f > -dp))
        return .05 if not ok[0] else float(ry_[-1] if ok.all() else ry_[max(int(np.argmin(ok)) - 1, 0)])          # (as far as it is free all the way from the middle: beyond a hollow it may be inside again)
    zs = np.linspace(C.floor, float(C.shelf_z(xb - C.wall_lean * (C.shelf_z(xb) - C.floor))) + .001, 14); P = V([(xb - C.wall_lean * (z - C.floor), y * reach(xb, z), z) for z in zs for y in np.linspace(-1, 1, 13)]); grid = lambda a, b_: V([t for i in range(a - 1) for j in range(b_ - 1) for t in ((i * b_ + j, i * b_ + j + 1, (i + 1) * b_ + j + 1), (i * b_ + j, (i + 1) * b_ + j + 1, (i + 1) * b_ + j))])
    w = flip_to(shade(P, grid(14, 13), 50), V([1.0, 0, 0])); xs = np.linspace(P[-1, 0], C.shelf_to, 9); P = V([(x, y_, min(C.shelf_z(x), O.on_top(x, abs(y_))[0][2] - .010)) for x in xs for y in np.linspace(-1, 1, 49) for y_ in (y * min(reach(x, C.shelf_z(x)), room),)]); s = flip_to(shade(P, grid(9, 49), 50), V([0, 0, 1.0])); zt = O.on_top(C.shelf_to, 0)[0][2] - .005; sz_ = float(C.shelf_z(C.shelf_to)); lap_ = .010 if 'hatch' in getattr(B, 'D', {}) else .005; rise_ = lambda y_, t_: (lambda top, lo: lo + t_ * (top - lap_ - lo))(*(lambda top: (top, min(sz_, top - lap_ - .007)))(O.on_top(C.shelf_to, abs(y_))[0][2])); P = V([(C.shelf_to, y_, rise_(y_, t_)) for t_ in np.linspace(0, 1, 4) for y in np.linspace(-1, 1, 49) for y_ in (y * min(reach(C.shelf_to - .02, sz_), reach(C.shelf_to, sz_) - .02, room),)])          # (its top follows the edge of the glass, which rises to the sides)
    k = flip_to(shade(P, grid(4, 49), 50), V([1.0, 0, 0])); tuck(w); tuck(s); tuck(k); book.add('Cabin_Wall', w, 'Sabre_SuedeDark'); book.more('Cabin_Wall', join([s, k]), 'Sabre_Carpet')
    book.more('Cabin_Wall', join([box((xb + .010, y, (C.floor + C.shelf_z(xb)) / 2 + .06), (.010, .004, .22), .003) for y in (-.30, -.15, 0, .15, .30)]), 'Sabre_Leather')
    # the floor, rising to the toes
    x = np.sort(np.r_[np.linspace(xb - .01, C.toe[1], 24), C.tub_x, C.tub_x + .001]); y = np.linspace(-1, 1, 25); rise = lambda a: float(C.floor + (C.toe[2] - C.floor) * S((a - C.toe[0]) / (C.toe[1] - C.toe[0]))); wide = V([min(reach(a, rise(a)), reach(a, rise(a) + .06), .56 if a > C.tub_x else 9) + .004 for a in x]); X = np.repeat(x, 25); Y = np.repeat(wide, 25) * np.tile(y, 26); Z = C.floor + (C.toe[2] - C.floor) * S((X - C.toe[0]) / (C.toe[1] - C.toe[0])); fl = flip_to(shade(np.stack([X, Y, Z], 1), grid(26, 25), 60), V([0, 0, 1.0])); book.add('Cabin_Floor', fl, 'Sabre_Carpet')
    q = x < C.tub_x + 5e-4; kx = x[q]; zf = V([rise(a) for a in kx]); hi_ = V([max(reach(a, z_ + .075), w_) + .004 for a, w_, z_ in zip(kx, wide[q], zf)]); P = np.stack([np.repeat(kx, 2), np.stack([wide[q] - .012, hi_], 1).ravel(), np.stack([zf - .001, zf + .075], 1).ravel()], 1); book.more('Cabin_Floor', both(facing(shade(P, grid(len(kx), 2), 40), (0, -.5, 1.0))), 'Sabre_Carpet')          # its edge climbs behind the door's card: no daylight between them
    zw_ = max(.62, C.dash_z[0] + .10); ys_ = np.linspace(-1, 1, 15) * .556; P = V([(C.toe[1] - .004, y_, min(z, O.on_top(C.toe[1], abs(y_))[0][2] - .030)) for z in (C.toe[2] - .03, zw_) for y_ in ys_]); book.more('Cabin_Floor', facing(shade(P, grid(2, 15), 40), (-1.0, 0, 0)), 'Sabre_SuedeDark')          # and a wall over the toes, up into the dash
    tub = [(C.tub_x, .548), (C.toe[1], .548)]; P = V([(a, y_, min(z, O.on_top(a, y_)[0][2] - .030)) for a, y_ in tub for z in (C.floor, zw_)]); si = facing(shade(P, V([(0, 2, 3), (0, 3, 1)]), 30), (0, -1, 0)); zs = np.linspace(C.floor - .01, zw_, 40); P = V([(C.tub_x, y_, z) for z in zs for y_ in (.548, max(reach(C.tub_x, z), .56) + .015)]); fr = facing(shade(P, grid(40, 2), 30), (-1, 0, 0)); book.more('Cabin_Floor', both(join([si, fr])), 'Sabre_SuedeDark')
    for sg in (1, -1) if not getattr(C, 'three', None) else (0,): o = rounded_box(C.mat[0], sg * .36, C.mat[1], .19, .04, 6); (book.add if 'Cabin_Mats' not in book.nodes else book.more)('Cabin_Mats', plate(o, .006, .002, (0, 0, C.floor + .001), (1, 0, 0), (0, 1, 0)), 'Sabre_Carpet'); book.more('Cabin_Mats', tube([(a, b_, C.floor + .0065) for a, b_ in o], .0016, 5, True), 'Sabre_Stitch')
    # visors, the roof's lamp and switch, the inside mirror, belts
    up_ = lambda x_, y_: on(lambda P: -F(P), [(x_, y_, C.head_z)], [(0, 0, 1)], .5)[0][0]; tilt = lambda a, b_: np.degrees(np.arctan2(a[2] - b_[2], b_[0] - a[0]))
    for sg in (1, -1): a, b_ = up_(C.visor[0], .30 * sg), up_(C.visor[1], .30 * sg); book.add('Cabin_Visor_' + 'LR'[sg < 0], box((a + b_) / 2 + V([0, 0, -.012]), ((C.visor[1] - C.visor[0]) / 2, .150, .006), .005, rot((0, 1, 0), tilt(a, b_))), 'Sabre_Headliner')
    a, b_ = up_(C.dome - .07, 0), up_(C.dome + .07, 0); R = rot((0, 1, 0), tilt(a, b_)); O_ = (a + b_) / 2; at_ = lambda u, v, h: O_ + R @ V([u, v, -h]); book.add('Cabin_RoofConsole', box(at_(0, 0, .008), (.064, .085, .012), .010, R), 'Sabre_CabinPlastic'); book.add('Lamp_Dome', join([box(at_(.020, sg * .050, .0205), (.026, .0230, .0026), .002, R) for sg in (1, -1)]), 'Sabre_DomeLight'); book.add('Button_Dome', join([box(at_(-.034, sg * .032, .0210), (.0110, .0140, .0036), .002, R) for sg in (1, -1)]), 'Sabre_CabinPlastic', at=at_(-.034, 0, .0210))
    c = V(C.mirror); eye = V(C.eye); d = eye - c; d /= np.linalg.norm(d); a = d + V([-1.0, 0, .03]); a /= np.linalg.norm(a); body_ = solid(lambda P: rbox(P, (0, 0, -.010), (.118, .030, .013), .012), (-.14, -.05, -.04), (.14, .05, .02), .009, 16, .003, 1); book.add('Mirror_Inside', world(body_, c, a), 'Sabre_CabinPlastic', at=c); t_ = O.on_top(c[0] + .045, 0)[0]; book.more('Mirror_Inside', tube([c - a * .02, c - a * .035 + V([0, 0, .015]), t_ - V([0, 0, .006])], [.009, .006, .011], 10), 'Sabre_CabinPlastic'); g = face(.226, .052, (0, 0, .0036), .012, 8); g.UV = [1, 0] + g.UV * [-1, 1]; book.add('Sabre_MirrorGlass_C', world(g, c, a), 'Sabre_Mirror_C', at=c)
    for sg, nm in ((1, 'L'), (-1, 'R')):
        pts = pull_in(V(C.belt_path), .045); at_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; pts = np.stack([np.interp(np.linspace(0, at_[-1], 30), at_, pts[:, k]) for k in range(3)], 1)
        pts[:, 0] = np.minimum(pts[:, 0], C.door_x[0] - .040)          # behind the door, or its rear corner covers half of the belt
        from scipy.ndimage import gaussian_filter1d
        for _ in range(40): i = F(pts) > -.014; pts[i, 1] -= .005          # in front of the lining all the way, also where that goes round a duct
        pts[:, 1] = np.minimum(pts[:, 1], gaussian_filter1d(pts[:, 1], 2.5, mode='nearest')); pts = pts * [1, sg, 1]; w_ = V([.0235, 0, 0]); P = np.concatenate([[p - w_, p + w_] for p in pts]); T = V([t for i in range(len(pts) - 1) for t in ((2 * i, 2 * i + 1, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 2))]); q = flip_to(shade(P, T, 60), V([0, -sg, .2])); book.add('Belt_' + nm, q, C.accent if C.belts else 'Sabre_Suede'); book.more('Belt_' + nm, box(pts[0], (.032, .010, .018), .005), 'Sabre_CabinPlastic')


def dial(kind, C, n=512):
    """A meter's face: figures round the rim, white on black, the hot end in the car's colour. The scale runs as PARTS.dials says in the car's file."""
    from PIL import Image, ImageDraw
    import looks; k = 2; N = n * k; im = Image.new('RGB', (N, N), '#050506'); d = ImageDraw.Draw(im); c = R = N / 2; top, step, sub, hot = C.scale[kind]; ang = lambda v: np.radians(C.dial_from - C.dial_sweep * v / top); pt = lambda a, r, o=(0, 0): (c + (np.cos(a) * r + o[0]) * R, c - (np.sin(a) * r + o[1]) * R); arc = lambda r, v0, v1, col, w: d.arc((c - R * r, c - R * r, c + R * r, c + R * r), -np.degrees(ang(v0)), -np.degrees(ang(v1)), fill=col, width=int(w * k))
    arc(.975, 0, top, '#3a3d44', 4); arc(.60, 0, top, '#17181c', 3)
    if hot: arc(.975, hot, top, C.paint, 15)
    for i in range(int(round(top / step * sub)) + 1):
        v = i * step / sub; big = i % sub == 0; a = ang(v); h = hot and v >= hot; d.line([pt(a, .93), pt(a, .80 if big else .875)], fill=C.paint if h else '#f2f3f5' if big else '#8f939b', width=int((8 if big else 3) * k))
        if big and (kind == 'rpm' or i % (2 * sub) == 0): s = str(int(round(v))); f = looks.font(int((66 if kind == 'rpm' else 56) * k)); x, y = pt(a, .66 if kind == 'rpm' else .62); d.text((x - d.textlength(s, f) / 2, y - f.size * .58), s, C.paint if h else '#ffffff', f)
    s, y = ('x1000', .16) if kind == 'rpm' else ('km/h', .14); f = looks.font((30 if kind == 'rpm' else 40) * k, 'Regular'); d.text((c - d.textlength(s, f) / 2, c - R * y - f.size * .5), s, '#a9adb5', f)
    o = (-.40, -.50); at = lambda t: np.radians(300 - 150 * t); lo, hi = ('C', 'H') if kind == 'rpm' else ('E', 'F'); d.arc((*pt(0, 0, (o[0] - .24, o[1] + .24)), *pt(0, 0, (o[0] + .24, o[1] - .24))), 60, 210, fill='#8f939b', width=int(4 * k))
    for i in range(5): t = i / 4; red = (i == 0 and kind == 'speed') or (i == 4 and kind == 'rpm'); d.line([pt(at(t), .27, o), pt(at(t), .205, o)], fill='#ff3a34' if red else '#dfe1e5', width=int((6 if i % 4 == 0 else 3) * k))
    for s, t in ((lo, -.13), (hi, 1.13)): f = looks.font(30 * k); x, y = pt(at(t), .27, o); d.text((x - d.textlength(s, f) / 2, y - f.size * .58), s, '#ffffff', f)
    return im.resize((n, n), Image.LANCZOS)


def build(book, C):
    blk = Block(book, C); steering(blk, C); meters(blk, C); pedals(blk, C); handbrake(blk, C); seats(blk, C); dash = dashboard(book, C, blk); console(book, C, blk, dash); linings(book, C); doors(book, C)
    print('eye', blk.p(V([-.24, .37, 1.17])).round(3), 'wheel', blk.p(I.WHEEL).round(3), 'axis', (blk.R @ I.W_AX).round(5), 'meters', blk.p(I.CLUSTER + V(C.meters_by)).round(3), 'axis', (blk.R @ I.C_AX).round(5), 'pedal', blk.p(V([.635, .375, .405])).round(3))


# ------------------------------------------------------------------ a cabin from a car's design (designs/<car>.py, D['cabin']); all places as in the Talwar's, moved with the driver
DASH = {'wing': dict(at=[(1.06, .748, 1), (.92, .780), (.72, .796), (.600, .788), (.552, .752), (.545, .700), (.575, .640), (.640, .560), (.72, .500, 1), (1.06, .50, 1)], hollow=dict(z=.672, rise=.02, h=.022, x=.640)),
        'shelf': dict(at=[(1.06, .748, 1), (.92, .778), (.76, .790), (.640, .784), (.575, .764), (.556, .735), (.590, .700), (.625, .640), (.650, .570), (.73, .500, 1), (1.06, .50, 1)], hollow=dict(z=.690, rise=.0, h=.014, x=.650)),          # a thin upper shelf, the lower half drawn back
        'cliff': dict(at=[(1.06, .748, 1), (.90, .778), (.70, .792), (.595, .786), (.560, .764), (.552, .710), (.560, .630), (.585, .560), (.66, .500, 1), (1.06, .50, 1)], hollow=dict(z=.655, rise=.0, h=-.06, x=.640)),            # an upright face, as cars had it
        'roll': dict(at=[(1.06, .744, 1), (.90, .772), (.72, .794), (.620, .796), (.560, .775), (.536, .735), (.545, .690), (.585, .650), (.605, .600), (.620, .550), (.70, .500, 1), (1.06, .50, 1)], hollow=dict(z=.648, rise=.03, h=.010, x=.655))}          # one thick padded roll over a lower half
WHEELS = {'blade': dict(hub=(.050, .044, .020), flat_top=.176, arms=[((.045, .010), (.180, .016), .013, .0085), ((.045, -.014), (.176, -.034), .0085, .0075), ((.022, -.040), (.052, -.150), .0095, .0085)], pod=(.098, -.008, .026, .017), key=(.046, -.086)),
          'three': dict(hub=(.046, .046, .046), arms=[((.030, .004), (.182, .014), .0135, .0105), ((.0, -.030), (.0, -.180), .0120, .0100)], pod=(.088, .002, .017, .013), key=(.030, -.070)),
          'fork': dict(hub=(.052, .050, .026), arms=[((.040, .012), (.180, .040), .0125, .0095), ((.020, -.040), (.090, -.160), .0110, .0095)], pod=(.094, .020, .022, .015), key=(.048, -.082)),
          'four': dict(hub=(.062, .050, .024), arms=[((.050, .020), (.178, .050), .0120, .0095), ((.050, -.022), (.172, -.060), .0120, .0095)], pod=(.106, -.002, .024, .016), key=(.040, -.066)),
          'yoke': dict(hub=(.056, .040, .014), flat_top=.176, arms=[((.050, .004), (.180, .008), .0165, .0120), ((.034, -.034), (.100, -.150), .0080, .0075)], pod=(.100, -.002, .028, .020), key=(.050, -.080)),
          'rim3': dict(hub=(.036, .036, .036), arms=[((.020, .008), (.180, .030), .0085, .0120), ((.0, -.020), (.0, -.182), .0085, .0120)], pod=(.070, .004, .013, .010), key=(.022, -.058), arm='Sabre_Satin')}
METERS = {'one': dict(window=(.166, .062), dial_rpm=(0, 0, .0575), dial_speed=(-.110, -.010, .0440), display=(.110, -.004, .092), brow=(.196, .096)),
          'twin': dict(window=(.178, .060), dial_rpm=(.112, 0, .0540), dial_speed=(-.112, 0, .0540), display=(0, -.002, .090), brow=(.208, .094)),
          'left': dict(window=(.172, .060), dial_rpm=(-.040, 0, .0550), dial_speed=(.072, 0, .0480), display=(-.134, -.012, .060), brow=(.202, .094)),
          'pair': dict(window=(.158, .058), dial_rpm=(-.058, 0, .0530), dial_speed=(.058, 0, .0530), display=(0, -.031, .034), brow=(.188, .092))}


def coach_numbers(D, m=None):
    """The numbers of cabin.py from a design's few."""
    from types import SimpleNamespace
    c = dict(D['cabin']); x_, z_, y_ = c['at']; dx, dz = x_ - .12, z_ + .235; X = lambda v: v + dx; Z = lambda v: v + dz; tilt = c.get('tilt', 12); ds = DASH[c.get('dash', 'wing')]; mt = METERS[c.get('meters', 'one')]; wh = dict(WHEELS[c.get('wheel', 'blade')]); wh.update(c.get('wheel_', {})); lever_ = c.get('lever', False)
    at = tuple(c['at']); a = np.radians(tilt); P = lambda q: ((V(q, float) - V([HIP[0], 0, HIP[1]])) @ V([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]).T + V([HIP[0] + at[0], -at[2], HIP[1] + at[1]])); dw = c.get('dash_', (0, 0)); xw, zw = dw          # dash_: the dash a little ahead or back, higher or lower, than the driver's own place asks
    door = D['door']; x0 = min(q[0] for q in door if q[1] < .8) + .035; x1 = min(max(q[0] for q in door) - .100, max(q[0] for q in D['window']) + .012); w0 = max(c.get('wall', X(-.640)), -(D['wb'] / 2 - D['tyre'][1] - D['arch'][1] - .030)) if D['layout'] == 'front' else c.get('wall', X(-.640)); W = V([.0, .0])
    top = [(X(-.60), Z(.385)), (X(-.30), Z(.385)), (X(-.23), Z(.365)), (X(-.15), Z(.275)), (X(.02), Z(.285)), (X(.20), Z(.318)), (X(.33), Z(.400)), (X(.44), Z(.500)), (X(.60), Z(.600))]
    if lever_: p0, p1 = P((I.LEVER[0] - .085, 0, .536)), P((I.LEVER[0] + .075, 0, .536)); top = [(X(-.60), Z(.385)), (X(-.30), Z(.385)), (X(-.23), Z(.372)), (p0[0] - .06, max(Z(.300), p0[2] - .09)), (p0[0], p0[2]), (p1[0], p1[2]), (max(p1[0] + .10, X(.36)), max(p1[2] + .02, Z(.44))), (max(p1[0] + .18, X(.44)), Z(.520)), (X(.62), Z(.600))]
    sc = c.get('screen', (.140, 0)); s_ = SimpleNamespace(tilt=tilt, at=at, eye=tuple(P((-.24, .37, 1.17))), inner=c.get('inner', .032), floor=max(Z(c.get('floor', .142)), .150), paddles=not lever_, lever=lever_, knob=c.get('knob', dict(kind='ball')), accent='Sabre_Accent', shell=c.get('shell', 'Sabre_Carbon'), stripe=c.get('stripe', 'Sabre_SuedeDark'), belts=c.get('belts', False), paint=c.get('hot', '#ff5a1e'), wheel=wh, meters_by=c.get('meters_by', (0, 0, -.026)), vent_ring=c.get('vent_ring', 'Sabre_Satin'),
        window=mt['window'], dial_rpm=mt['dial_rpm'], dial_speed=mt['dial_speed'], display=mt['display'], brow=mt['brow'], scale=c['scale'], dial_from=225, dial_sweep=270,
        dash=[(X(q[0]) + xw, Z(q[1]) + zw) + tuple(q[2:]) for q in ds['at']], dash_x=(X(.36) + xw, X(1.04) + xw), dash_z=(Z(.44) + zw, Z(.90) + zw), hollow={**ds['hollow'], 'z': Z(ds['hollow']['z']) + zw, 'x': X(ds['hollow']['x']) + xw}, vents=[(q[0], Z(q[1]) + zw) + tuple(q[2:]) for q in c.get('vents', [(.595, .742, .055, .017, .3), (-.245, .742, .070, .017, -.3), (-.575, .742, .070, .017, -.3)])], screen_at=(X(.455) + xw, c.get('mid_y', 0), Z(.610) + zw + sc[1]), screen_ax=(-.80, 0, .60), screen=(sc[0], sc[0] * 1.375),
        console_top=top, console_wide=[(X(-.60), .092), (X(0), .090), (X(.30), .086), (X(.60), .110)], arm_to=X(-.205), keys=tuple(X(q) for q in (.150, .195, .240)), keys_y=-.028, start_x=X(.290) if not lever_ else X(.395), guard=c.get('guard', True), cup_x=None if lever_ else X(-.085), cup_y=-.045, mid_y=c.get('mid_y', 0),
        door_x=(x0, x1), door_top=c.get('door_top', .032), door_in=.045, sweep=[(x0, Z(.700)), (X(-.20), Z(.690)), (X(.10), Z(.660)), (X(.35), Z(.600)), (X(.55), Z(.560)), (x1, Z(.600))], arm=(Z(.520) - .10 * dx, .10, max(X(-.330), x0 + .10), min(X(.420), x1 - .30)), low_z=Z(.395), pull=(X(.10), Z(.615), X(.30), Z(.600)), latch=(X(.40), Z(.690)), switch_x=X(.265), speaker=(min(X(.60), x1 - .14), Z(.330)),
        wall_x=w0, wall_lean=c.get('wall_lean', .10), shelf_z=(lambda x, q=c.get('shelf', (Z(.80), .10, .26)): q[0] + q[1] * np.clip((w0 - .02 - x) / q[2], 0, 1)), shelf_to=c.get('shelf_to', w0 - .275), toe=(X(.70), X(.93), Z(.46)), tub_x=min(D['wb'] / 2 - D['tyre'][0] - D['arch'][0] - .043, X(.925)), mat=(X(.24), .32), pillar=c.get('pillar', (D['screen'][0] - .11, D['screen'][0] - .85)), pillar_w=.056,
        head_z=Z(.98), visor=c.get('visor', (X(.015), X(.155))), dome=c.get('dome', X(-.02)), mirror=c.get('mirror', (X(.395), 0, Z(.966))), apron=c.get('apron', .60), belt_path=[(X(-.52), .600, Z(.985)), (X(-.53), .660, Z(.84)), (X(-.53), .715, Z(.60)), (X(-.52), .725, Z(.22))])
    s_.P = P
    if c.get('three'): s_.three = c['three']; s_.pass_y = (-.70, -.27); s_.console_top = [q for q in top if q[0] > X(-.24)]; s_.console_top = [(X(-.27), s_.console_top[0][1] + .01)] + s_.console_top; s_.arm_to = -9; s_.belt_path = [(q[0] - c['three'][1], *q[1:]) for q in s_.belt_path]
    for k, v in c.get('set', {}).items(): setattr(s_, k, v)
    return s_


def coach(book, D, m=None):
    import looks; C = coach_numbers(D); M = book.material; q = {**dict(accent='#b2480a', stitch='#e0671a', leather='#1f1f22', suede='#34353a', lining='#2c2d31', dark=None, carpet=None), **D['cabin'].get('colours', {})}; M('Sabre_Accent', col=q['accent'], rough=.55, normal='grain', tile=.03, bump=.3); M('Sabre_Stitch', col=q['stitch'], rough=.7); M('Sabre_Leather', col=q['leather'], rough=.50, normal='grain', tile=.045, bump=.45); M('Sabre_Suede', col=q['suede'], rough=.96, normal='fuzz', tile=.05, bump=.8); M('Sabre_Headliner', col=q['lining'], rough=.97, normal='fuzz', tile=.05, bump=.7)
    if q['dark']: M('Sabre_SuedeDark', col=q['dark'], rough=.95, normal='fuzz', tile=.05, bump=.7)
    if q['carpet']: M('Sabre_Carpet', col=q['carpet'], rough=.98, normal='fuzz', tile=.03, bump=1.0)
    for k in ('rpm', 'speed'): book.images['dial_' + k] = looks.jpg(dial(k, C), 92)
    build(book, C)
