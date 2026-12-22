"""Cuts the skin (body.py) into the real car's panels. Left half only; build.py mirrors it."""
import numpy as np
import body as B
from sdfkit import *

GAP = .0045
ROLL = [(.0005, .0004, .30), (.0011, .0014, .65), (.0013, .0035, 1.0)]          # the pressed edge of a steel panel
DEEP = [(.0013, .016, 1.0)]
# pieces (tags)
BODY, DOOR_F, DOOR_R, HOOD, LID, BUMP_F, BUMP_R = 1, 2, 3, 4, 5, 6, 7
WSCREEN, BGLASS, BAND, PANE = 10, 11, 12, 13
LAMP_F, LAMP_R, BLACK_F, BLACK_R, ARCH, SILL, STRIP = 20, 21, 30, 31, 32, 33, 34
GRILLE, FOG, SLOT, MOUTH, POD, DIFF, HOLE, SEAM = 40, 41, 42, 43, 44, 45, 90, 91


def panes(P):
    """The glass inside the window band: the band less its frame and pillars."""
    x, z = P[:, 0], P[:, 2]
    f = B.WINDOW(x, z) + .017
    b = np.abs(x - (-.225 + .06 * (z - 1.2))) - .043         # the pillar between the doors
    return np.maximum(np.maximum(f, -b), .42 - np.abs(P[:, 1]))


def divider(P):                 # the rear door's thin upright
    return P[:, 0] - (-.985 + .10 * (P[:, 2] - 1.2))


def mouth(P):
    """The scoop's opening, on its front face."""
    x, z = P[:, 0], P[:, 2]; a = np.abs(P[:, 1]); zh = B.HOOD(np.minimum(x, 1.45))
    f = smax(smax(z - (zh + .043 - .02 * (a / .33) ** 4 - .009), (zh + .011) - z, .004), a - .302, .012)
    return np.maximum(f, 1.40 - x)


def cut_skin(cell=.026, deg=8):
    F = B.skin
    m = nets(F, (-2.62, 0, .08), (2.30, 1.02, 1.52), cell, half=True)
    refine(m, F, deg=deg, tiny=.007, rounds=3)
    # mesh lines along the crisp creases, so the light runs straight along them
    on_door = lambda q: (np.abs(q[:, 0] + .1) < 1.05) & (q[:, 1] > .7) & (np.abs(B.ledge(q)) < .09)
    for lv in (-.012, .006, .024, .042): cut(m, B.ledge, F, lv, where=on_door)
    H = lambda P: P[:, 2] - B.haunch(P[:, 0])
    for lv in (-.008, .008): cut(m, H, F, lv, where=lambda q: (q[:, 1] > .7) & (q[:, 0] < .3) & (q[:, 0] > -2.25) & (np.abs(H(q)) < .06))
    Z = lambda P: P[:, 2]
    for lv in (.604, .622, .640, .655): cut(m, Z, F, lv, where=lambda q: (q[:, 0] < -2.0) & (np.abs(q[:, 2] - .63) < .07))
    refine(m, F, deg=6, tiny=.006, rounds=1)
    m.tag[:] = BODY; m.fix[:] = False
    def region(C, tag, among, near=.12):
        w = lambda q: C(q) < near
        cut(m, C, F, 0, where=w); return tag_inside(m, C, tag, among)
    def seam(C, tag, among, near=.12, gap=GAP):
        w = lambda q: np.abs(C(q)) < near
        sel = np.isin(m.tag, among)
        cut(m, C, F, gap / 2, where=w); cut(m, C, F, -gap / 2, where=w)
        tag_inside(m, C, SEAM, among, gap / 2); tag_inside(m, C, tag, [SEAM], -gap / 2)
    region(B.arch_hole, HOLE, [BODY])
    region(B.windscreen, WSCREEN, [BODY]); region(B.backglass, BGLASS, [BODY])
    region(B.arch_trim, ARCH, [BODY])
    region(B.sill, SILL, [BODY])
    region(B.lamp_f, LAMP_F, [BODY]); region(B.lamp_r, LAMP_R, [BODY])
    region(B.black_f, BLACK_F, [BODY]); region(B.black_r, BLACK_R, [BODY])
    region(B.grille, GRILLE, [BODY]); region(B.fog, FOG, [BLACK_F]); region(B.slot, SLOT, [BLACK_F])
    region(B.pod_r, POD, [BLACK_R]); region(B.diff_r, DIFF, [BLACK_R])
    region(B.dlo, BAND, [BODY]); region(panes, PANE, [BAND])
    for lv in (-.009, .009): cut(m, divider, F, lv, where=lambda q: (np.abs(divider(q)) < .06) & (q[:, 2] > .95) & (q[:, 1] > .4))
    m.tag[(m.tag == PANE) & (np.abs(divider(m.P[m.T].mean(1))) < .009)] = BAND
    region(B.tail_strip, STRIP, [BODY])
    seam(B.hoodline, HOOD, [BODY]); seam(B.trunk, LID, [BODY, STRIP] if False else [BODY])
    seam(lambda P: B.door(P, True), DOOR_F, [BODY]); seam(lambda P: B.door(P, False), DOOR_R, [BODY])
    seam(B.bumper_f, BUMP_F, [BODY]); seam(B.bumper_r, BUMP_R, [BODY])
    refine(m, F, deg=12, tiny=.003, rounds=2, where=lambda q: (np.abs(q[:, 0] - 1.45) < .03) & (q[:, 1] < .36) & (q[:, 2] > .90))
    region(mouth, MOUTH, [HOOD], .03)
    N = normals(F, m.P)
    m.N = N
    return thin(m, ERR)


def piece(m, *tags):
    return m.pick(np.isin(m.tag, tags))


ERR = .0003


def off(m, d):
    n = m.copy(); n.P = m.P + m.N * d; return n


def mid(m):                    # no hem along the car's middle line
    return lambda q: q[:, 1] > 1e-4
