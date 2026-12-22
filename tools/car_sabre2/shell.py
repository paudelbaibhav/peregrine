"""Cuts the skin (body.py) into the real car's panels. Left half only; build.py mirrors it."""
import numpy as np
import body as B
from sdfkit import *
from sdfkit import _edges

GAP = .0045
ROLL = [(.0005, .0004, .30), (.0011, .0014, .65), (.0013, .0035, 1.0)]          # the pressed edge of a steel panel
DEEP = [(.0013, .016, 1.0)]
# pieces (tags)
BODY, DOOR_F, DOOR_R, HOOD, LID, BUMP_F, BUMP_R = 1, 2, 3, 4, 5, 6, 7
WSCREEN, BGLASS, BAND, PANE = 10, 11, 12, 13
LAMP_F, LAMP_R, BLACK_F, BLACK_R, ARCH, SILL, STRIP = 20, 21, 30, 31, 32, 33, 34
GRILLE, FOG, SLOT, MOUTH, POD, DIFF, EXH, VENT, COWL, CHANNEL, HOLE, SEAM = 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 90, 91


def panes(P):
    """The glass inside the window band: the band less its frame and pillars."""
    x, z = P[:, 0], P[:, 2]
    f = B.WINDOW(x, z) + .019
    b = np.abs(x - (-.272 - .187 * (z - .997))) - .072         # the pillar between the doors
    b = np.minimum(b, np.abs(x - (.505 + .06 * (z - 1.05))) - .011)     # the slim post behind the mirror
    return np.maximum(np.maximum(f, -b), .42 - np.abs(P[:, 1]))


def divider(P):                 # the rear door's thin upright
    return P[:, 0] - (-.956 - .26 * (P[:, 2] - 1.05))


def mouth(P):
    """The scoop's opening, on its front face: from the dip in the hood up to the lip."""
    x, z = P[:, 0], P[:, 2]; a = np.abs(P[:, 1]); zt = B.scoop_top(1.712, a)
    f = smax(smax(z - (zt - .008), (B.HOOD(1.712) - .031) - z, .003), a - .288 + .25 * np.maximum(zt - z - .02, 0), .010)
    return np.maximum(f, 1.66 - x)


def cut_skin(cell=.026, deg=8):
    F = B.skin
    m = nets(F, (-2.52, 0, .10), (2.36, 1.02, 1.52), cell, half=True)
    refine(m, F, deg=deg, tiny=.007, rounds=3)
    # mesh lines along the crisp creases, so the light runs straight along them
    on_door = lambda q: (np.abs(q[:, 0] + .1) < 1.05) & (q[:, 1] > .7) & (np.abs(B.ledge(q)) < .09)
    for lv in (-.012, .006, .024, .042): cut(m, B.ledge, F, lv, where=on_door)
    H = lambda P: P[:, 2] - B.haunch(P[:, 0])
    for lv in (-.008, .008): cut(m, H, F, lv, where=lambda q: (q[:, 1] > .7) & (q[:, 0] < .3) & (q[:, 0] > -2.25) & (np.abs(H(q)) < .06))
    Z = lambda P: P[:, 2]
    for lv in (.604, .622, .640, .655): cut(m, Z, F, lv, where=lambda q: (q[:, 0] < -2.05) & (np.abs(q[:, 2] - .63) < .07))
    refine(m, F, deg=6, tiny=.006, rounds=1)
    m.tag[:] = BODY; m.fix[:] = False
    def region(C, tag, among, near=.12):
        w = lambda q: C(q) < near
        cut(m, C, F, 0, where=w); return tag_inside(m, C, tag, among)
    def seam(C, tag, among, near=.12, gap=GAP):
        w = lambda q: np.abs(C(q)) < near
        sel = np.isin(m.tag, among)
        cut(m, C, F, gap / 2, where=w); cut(m, C, F, -gap / 2, where=w)
        c = C(m.P[m.T].mean(1)); own = np.isin(m.tag, among); m.tag[own & (c < gap / 2)] = SEAM; m.tag[own & (c < -gap / 2)] = tag
    region(B.arch_hole, HOLE, [BODY])
    region(B.windscreen, WSCREEN, [BODY]); region(B.backglass, BGLASS, [BODY])
    region(B.arch_trim, ARCH, [BODY])
    region(B.sill, SILL, [BODY])
    region(B.lamp_f, LAMP_F, [BODY]); region(B.lamp_r, LAMP_R, [BODY])
    region(B.black_f, BLACK_F, [BODY]); region(B.black_r, BLACK_R, [BODY])
    region(B.grille, GRILLE, [BODY]); region(B.fog, FOG, [BLACK_F]); region(B.slot, SLOT, [BLACK_F])
    region(B.pod_r, POD, [BLACK_R]); region(B.diff_r, DIFF, [BLACK_R]); region(B.exh_r, EXH, [BLACK_R]); region(B.vent, VENT, [ARCH]); region(B.cowl, COWL, [BODY])
    region(B.dlo, BAND, [BODY]); on_roof = lambda q: (np.abs(B.channel_y(q)) < .03) & (q[:, 2] > 1.27)
    for lv in (-.0065, .0065): cut(m, B.channel_y, F, lv, where=on_roof)          # (a strip narrower than the mesh: each side is cut as a line of its own)
    tag_inside(m, B.channel, CHANNEL, [BODY]); region(panes, PANE, [BAND])
    for lv in (-.017, .017): cut(m, divider, F, lv, where=lambda q: (np.abs(divider(q)) < .06) & (q[:, 2] > .95) & (q[:, 1] > .4))
    m.tag[(m.tag == PANE) & (np.abs(divider(m.P[m.T].mean(1))) < .017)] = BAND
    region(B.tail_strip, STRIP, [BODY])
    seam(B.hoodline, HOOD, [BODY]); seam(B.trunk, LID, [BODY])
    seam(lambda P: B.door(P, True), DOOR_F, [BODY]); seam(lambda P: B.door(P, False), DOOR_R, [BODY])
    seam(B.bumper_f, BUMP_F, [BODY]); seam(B.bumper_r, BUMP_R, [BODY])
    refine(m, F, deg=12, tiny=.003, rounds=2, where=lambda q: (np.abs(q[:, 0] - 1.73) < .07) & (q[:, 1] < .36) & (q[:, 2] > .88))
    region(mouth, MOUTH, [HOOD], .03)
    N = normals(F, m.P)
    m.N = N
    return thin(m, ERR)


def relief(m, d, folds=(), cell=.012):
    """The piece raised by d(P) along the skin's normal, with mesh and shine that follow it."""
    q = m.copy(); n0 = lambda P: normals(B.skin, P)
    for C, lv, wh in folds: q.fix[:] = False; cut(q, C, B.skin, lv, where=lambda p, C=C, lv=lv, wh=wh: (np.abs(C(p) - lv) < .05) & (True if wh is None else wh(p)))
    def up(P): return P + n0(P) * d(P)[:, None]
    for _ in range(4):
        U, te = _edges(q.T); A, B_ = q.P[U[:, 0]], q.P[U[:, 1]]; mid_ = (A + B_) / 2; L = np.linalg.norm(A - B_, axis=1)
        bend_ = np.abs(d(mid_) - (d(A) + d(B_)) / 2); mark = (L > cell) & ((bend_ > .0006) | (np.abs(d(A) - d(B_)) > .006)); Lt = L[te]; lon = te[np.arange(len(te)), Lt.argmax(1)]
        for _ in range(3): mark[lon[mark[te].any(1)]] = True
        if not mark.any(): break
        split(q, mark, U, te, project(B.skin, mid_[mark], 2))
    e = 4e-4; Q = up(q.P); t = np.cross(n0(q.P), [.31, .2, .93]); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); w = np.cross(n0(q.P), t)
    a, b = up(project(B.skin, q.P + t * e, 1)) - Q, up(project(B.skin, q.P + w * e, 1)) - Q; N = np.cross(a, b); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); N *= np.sign((N * n0(q.P)).sum(1))[:, None]
    return Mesh(Q, q.T, q.tag, N)


def piece(m, *tags):
    return m.pick(np.isin(m.tag, tags))


ERR = .0003


def off(m, d):
    n = m.copy(); n.P = m.P + m.N * d; return n


def mid(m):                    # no hem along the car's middle line
    return lambda q: q[:, 1] > 1e-4
