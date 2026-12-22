"""The Sabre's outside skin as one function, and the lines that cut it into panels.

Sizes: 4.669 x 1.826 x 1.468 m, wheelbase 2.672 (cars/sabre_wrs.js). The lines were read off side, front and rear
photos of the car type and are good to 2 or 3 cm. Middle of the axles is x = 0, ground z = 0."""
import numpy as np
from scipy.interpolate import RectBivariateSpline, UnivariateSpline
from sdfkit import *

WB, TRACK_F, TRACK_R, R_TYRE = 2.672, 1.562, 1.570, 0.327
AX = WB / 2


def fair(pts, s):
    """A fair curve near the points: continuous curvature, up to about s metres off them."""
    a = np.array(sorted(pts), float); w = np.ones(len(a)) / s
    f = UnivariateSpline(a[:, 0], a[:, 1], w=w, k=4, s=len(a) * 0.6)
    lo, hi = a[0, 0], a[-1, 0]; d0, d1 = f.derivative()(lo), f.derivative()(hi)
    return lambda t: np.where(t < lo, f(lo) + d0 * (t - lo), np.where(t > hi, f(hi) + d1 * (t - hi), f(np.clip(t, lo, hi))))


# ---- the side of the body: half width at length x, height z
XS = [-2.60, -2.40, -2.20, -2.00, -1.70, -1.336, -1.00, -0.60, 0.0, 0.60, 1.00, 1.336, 1.70, 1.90, 2.05, 2.25]
ZS = [0.10, 0.25, 0.36, 0.50, 0.62, 0.75, 0.86, 0.95, 1.05, 1.15]
WIDE = np.array([
    [.60, .70, .715, .725, .725, .72, .71, .70, .66, .60],
    [.68, .765, .778, .786, .787, .782, .772, .758, .72, .66],
    [.74, .812, .825, .835, .838, .834, .824, .808, .77, .71],
    [.78, .846, .860, .871, .877, .876, .864, .843, .80, .74],
    [.81, .870, .884, .895, .902, .899, .885, .860, .812, .75],
    [.82, .880, .891, .902, .908, .906, .892, .866, .822, .77],
    [.82, .875, .879, .885, .893, .898, .889, .864, .825, .78],
    [.82, .873, .869, .867, .875, .887, .882, .856, .818, .78],
    [.82, .872, .867, .863, .869, .878, .869, .840, .800, .76],
    [.82, .871, .867, .864, .870, .876, .860, .824, .780, .73],
    [.82, .874, .879, .884, .888, .882, .852, .802, .740, .67],
    [.82, .878, .889, .898, .900, .884, .838, .765, .680, .59],
    [.80, .866, .876, .882, .878, .852, .790, .700, .600, .50],
    [.76, .836, .848, .853, .845, .812, .740, .640, .540, .44],
    [.70, .790, .803, .806, .796, .755, .670, .570, .470, .37],
    [.58, .690, .705, .705, .690, .640, .550, .450, .350, .25]])
_W = RectBivariateSpline(XS, ZS, WIDE, kx=3, ky=3, s=16 * 10 * (0.0016 ** 2))

# ---- the middle line of the car
HOOD = fair([(2.30, .56), (2.17, .665), (2.09, .722), (2.02, .762), (1.90, .815), (1.756, .858), (1.61, .891), (1.435, .919), (1.26, .941), (1.085, .962), (.94, .980), (.80, .995), (.6, 1.01)], .003)
DECK = fair([(-1.5, 1.09), (-1.7, 1.105), (-1.85, 1.108), (-2.0, 1.104), (-2.12, 1.094), (-2.24, 1.087), (-2.34, 1.091), (-2.42, 1.101), (-2.5, 1.112)], .0015)
ROOF = fair([(.45, 1.325), (.327, 1.366), (.21, 1.396), (.093, 1.420), (-.023, 1.437), (-.14, 1.448), (-.257, 1.456), (-.432, 1.462), (-.607, 1.462), (-.782, 1.455), (-.957, 1.440), (-1.103, 1.420), (-1.219, 1.399), (-1.365, 1.366), (-1.55, 1.315)], .0015)
NOSE = fair([(.10, 2.03), (.15, 2.085), (.20, 2.125), (.27, 2.15), (.34, 2.160), (.42, 2.163), (.52, 2.163), (.60, 2.152), (.66, 2.132), (.72, 2.10), (.80, 2.04)], .002)
TAIL = fair([(.12, -2.20), (.20, -2.28), (.28, -2.345), (.40, -2.39), (.52, -2.40), (.62, -2.395), (.72, -2.392), (.82, -2.390), (.92, -2.386), (1.0, -2.392), (1.10, -2.415), (1.2, -2.45)], .002)
WIN_Y = fair([(.95, .705), (.7, .742), (.4, .775), (0, .797), (-.4, .803), (-.8, .797), (-1.2, .774), (-1.6, .728), (-2.0, .665), (-2.3, .60)], .002)


HANDLES = ((-.075, .822), (-1.045, .892))


def belt(x):          # where the side glass meets the doors
    return np.interp(x, [-1.6, -1.2, -.6, .0, .55, 1.0], [1.075, 1.050, 1.013, .975, .944, .918])


def ledge(P):          # the lower doors' ledge (mesh lines are laid along it)
    return .315 + (.86 - P[:, 0]) * .032 - P[:, 2]


def haunch(x):        # the line that rises from the front door over the rear wheel to the tail lamp
    return np.interp(x, [-2.4, -2.02, -1.55, -1.06, -.5, .1, .5], [1.0, .985, .955, .915, .868, .815, .79])


def side(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    w = _W(np.clip(x, -2.6, 2.25), np.clip(z, .10, 1.15), grid=False)
    # haunch crease: the panel turns in a little above the line
    d = z - haunch(x); k = S((.45 - x) / 1.1)
    w = w - (.16 * k + .10 * S((-1.2 - x) / .7)) * .5 * (d + np.sqrt(d * d + .007 ** 2)) + .010 * k * np.exp(-(d / .06) ** 2)
    # the hollow in the lower doors, with the ledge under it that catches the sky
    zc = .315 + (.86 - x) * .032; e = zc - z; span = S((.95 - x) / .22) * S((x + 1.12) / .22)
    w = w + .017 * span * S((e + .012) / .05) - .008 * span * np.exp(-((z - zc - .12) / .10) ** 2)
    # front fender: a soft line from the lamp's tip back to the mirror
    d = z - np.interp(x, [.5, .9, 1.75], [.90, .862, .785]); k = S((x - .55) / .4) * S((1.86 - x) / .25)
    w = w - .20 * k * .5 * (d + np.sqrt(d * d + .012 ** 2))
    for hx, hz in HANDLES:
        q = np.sqrt(((x - hx) / .098) ** 2 + ((z - hz) / .034) ** 2 + 1e-9)
        w = w - .017 * (1 - S((q - .35) / .75))
    return y - w


def top(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    # hood: crowned, with a raised middle between two lines that run from the windscreen to the grille's corners
    yl = np.interp(x, [.9, 1.2, 2.1], [.56, .52, .43]); dome = S((yl - a) / .055 + .5)
    zh = HOOD(x) - .036 * (a / .75) ** 2.2 - .010 * (1 - dome) * S((2.12 - x) / .25) - .004
    zd = DECK(x) - .030 * (a / .7) ** 2.4
    k = S((x + 1.2) / 1.6)
    return z - (zh * k + zd * (1 - k))


def front(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.sqrt(y * y + 1e-5)
    # a ridge runs from under the lamp down to the lower corner; outside it the face is hollow
    r = a - np.interp(z, [.40, .60, .66], [.655, .555, .53]); k = S((z - .36) / .06) * S((.69 - z) / .07)
    f = .013 * k * np.exp(-(r / .055) ** 2) - .012 * k * S((r - .03) / .09) * S((.32 - r) / .1)
    # the grille's brow: the hood panel stands a little over it
    f = f + .008 * S((z - .64) / .03) * S((.74 - z) / .05) * S((.50 - a) / .1)
    return (x - (NOSE(z) + f - .235 * a ** 2 - .30 * a ** 4.5)) * .93


def rear(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    c = .12 * a ** 2 + .22 * a ** 4.5
    b = .078 * S((.655 - z) / .05) * (1 - .25 * a)       # the bumper stands out under the trunk lid
    return ((TAIL(z) + c - b) - x) * .95


def lower(P):
    z = P[:, 2]
    f = smax(side(P), top(P), .06)
    f = smax(f, front(P), .075)
    f = smax(f, rear(P), .07)
    return smax(f, .155 + .075 * S((-1.95 - P[:, 0]) / .3) - z, .05)


def cabin(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.sqrt(y * y + 1e-6); h = z - 1.0
    s = (a - (WIN_Y(x) - .40 * h - .42 * h * np.maximum(h, 0))) * .90
    r = z - (ROOF(x) - .034 * (a / .55) ** 2.3)
    ws = (x - (1.015 - (z - .965) * 2.0 - .15 * (a / .7) ** 2.2)) * .447
    bg = ((-1.985 + (z - 1.105) * 2.85 + .115 * (a / .6) ** 2.2) - x) * .331
    f = smax(s, r, .085)
    f = smax(f, ws, .035)
    f = smax(f, bg, .05)
    return np.maximum(np.maximum(f, .90 - z), -2.2 - x)          # (it stands in the lower body, not under or behind it)


def scoop(P):
    """The air scoop on the hood: a low shell that opens forward."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); t = np.clip((1.45 - x) / .50, 0, 1)
    zt = HOOD(np.minimum(x, 1.45)) + .043 * (1 - t) ** 1.1 * S((1.55 - x) / .1) + .0 - .02 * (a / .33) ** 4
    w = .335 - .06 * t
    f = smax(smax(z - zt, (a - w) * .9, .03), x - (1.455 + (HOOD(x) + .02 - z) * .35 - .25 * a * a), .02)
    return np.maximum(np.maximum(f, .80 - z), .75 - x)


def skin(P):
    f = smin(lower(P), cabin(P), .022)
    return smin(f, scoop(P), .03)


# ------------------------------------------------------------------ the cutting lines (negative inside the piece)
def xz(f): return lambda P: f(P[:, 0], P[:, 2])
def yz(f): return lambda P: f(np.abs(P[:, 1]), P[:, 2])

ARCH_IN = .372
def arch_hole(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    def one(ax):
        d = np.hypot(x - ax, z - R_TYRE); a = np.abs(x - ax)
        d = np.maximum(d, a + .0 * z) if False else d
        return np.where(z < R_TYRE, np.maximum(a - ARCH_IN, 0) + np.where(a < ARCH_IN, a - ARCH_IN, 0), d - ARCH_IN)
    return np.maximum(np.minimum(one(AX), one(-AX)), .56 - np.abs(y))

ARCH_F = poly([(1.70, .10), (1.742, .23), (1.812, .42), (1.795, .53), (1.706, .672), (1.60, .728), (1.17, .745), (1.056, .682), (.928, .42), (.893, .25), (.90, .10)], .03)
ARCH_R = poly([(-1.80, .10), (-1.798, .30), (-1.786, .55), (-1.690, .672), (-1.52, .752), (-1.19, .745), (-1.012, .668), (-.842, .39), (-.888, .245), (-.90, .10)], .03)
def arch_trim(P):
    f = np.minimum(ARCH_F(P[:, 0], P[:, 2]), ARCH_R(P[:, 0], P[:, 2]))
    return np.maximum(f, .60 - np.abs(P[:, 1]))

_WD = [(.985, .918, 1), (.80, 1.036), (.62, 1.148), (.42, 1.256), (.20, 1.340), (-.02, 1.384), (-.26, 1.402), (-.52, 1.402), (-.78, 1.380), (-1.02, 1.328), (-1.21, 1.254), (-1.355, 1.166, 1), (-1.30, 1.100), (-1.17, 1.060), (-.60, 1.024), (.0, .986), (.55, .952)]
WINDOW = poly(rounded(_WD, 6))
def side_guard(P, lo=.35): return lo - np.abs(P[:, 1])
def dlo(P):           # the whole dark window band (glass, frames and pillars)
    return np.maximum(WINDOW(P[:, 0], P[:, 2]), .42 - np.abs(P[:, 1]))
def on_windscreen(P): return np.maximum(.35 - P[:, 0], 0)

def windscreen(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); h = z - 1.0
    edge = a - (WIN_Y(np.clip(x, -.1, .9)) - .40 * h - .42 * h * np.maximum(h, 0) - .058)
    f = smax(edge, z - (1.408 - .03 * (a / .5) ** 2), .05)
    f = smax(f, (.988 - .018 * (a / .6) ** 2) - z, .02)
    return np.maximum(f, .02 - x)

def backglass(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); h = z - 1.0
    edge = a - (WIN_Y(x) - .40 * h - .42 * h * np.maximum(h, 0) - .066)
    f = smax(edge, -1.125 - .05 * (a / .5) ** 2 + 0 - (-x) if False else x - (-1.125 - .035 * (a / .5) ** 2), .05)
    f = smax(f, 1.122 - z, .03)
    return np.maximum(f, x + .9)

def door(P, front):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    t = z - .55
    mid = -.233 + .02 * t
    if front:
        f = smax(x - (.908 - .05 * (t / .3) ** 2 - .012), mid - x, .03)
    else:
        d = ARCH_R(x, z) + .0
        f = smax(x - mid, np.interp(z, [.2, .75, .95, 1.10, 1.2], [-1.235, -1.232, -1.285, -1.335, -1.335]) - x, .03)
        f = smax(f, -d, .02)
    f = smax(f, .232 - z, .03)
    return np.maximum(f, .55 - np.abs(y))

def hoodline(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    e = np.interp(x, [.8, 1.0, 1.3, 1.6, 1.80, 2.0, 2.2], [.690, .705, .715, .705, .690, .60, .52])
    nose = x - (2.048 - .10 * (a / .6) ** 2)
    f = smax(a - e, nose, .06)
    f = smax(f, (.965 - .10 * (a / .7) ** 2.2) - x, .02)
    return np.maximum(f, .70 - z)

LID = poly([(.0, 1.3), (.60, 1.3), (.605, 1.055), (.575, .985), (.545, .93), (.425, .70), (.385, .682), (-.3, .682), (-.3, 1.3)], .018)
def trunk(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    f = np.maximum(LID(a, z), x - (-2.045 + .10 * (a / .6) ** 2.2))
    return np.maximum(f, x + 1.8)

def bumper_f(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    lin = z - np.interp(x, [1.65, 1.85, 1.95, 2.02, 2.3], [.585, .675, .70, .80, .80])
    return np.maximum(lin, 1.60 - x)

def bumper_r(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    lin = z - np.interp(-x, [1.6, 1.80, 2.05, 2.22, 2.6], [.60, .655, .735, .775, .775])
    return np.maximum(lin, x + 1.55)

# front view (across, up)
GRILLE = poly([(-.2, .652), (.405, .652), (.492, .588), (.478, .560), (.322, .414), (.29, .404), (-.2, .404)], .012)
def grille(P): return np.maximum(GRILLE(np.abs(P[:, 1]), P[:, 2]), 1.85 - P[:, 0])
# along the front, round the corner and back along the side: one distance s, so a lamp is one flat outline
def s_front(P): return np.abs(P[:, 1]) + .55 * .5 * ((2.0 - P[:, 0]) + np.sqrt((2.0 - P[:, 0]) ** 2 + 4e-4))
def s_rear(P): return np.abs(P[:, 1]) + .55 * .5 * ((P[:, 0] + 2.30) + np.sqrt((P[:, 0] + 2.30) ** 2 + 4e-4))
LAMP_PTS = [(.548, .663), (.985, .792), (1.003, .782), (.955, .728), (.872, .655), (.755, .612), (.655, .593), (.622, .648)]
LAMP = poly(LAMP_PTS, .007)
def lamp_f(P): return np.maximum(LAMP(s_front(P), P[:, 2]), 1.68 - P[:, 0])
BLACK_F = poly([(-.2, .318), (.345, .318), (.47, .292), (.60, .392), (.80, .428), (.87, .425), (.95, .30), (.95, .0), (-.2, .0)], .015)
def black_f(P):
    return np.maximum(BLACK_F(np.abs(P[:, 1]), P[:, 2]), 1.62 - P[:, 0])
FOG = poly([(.505, .268), (.615, .374), (.80, .402), (.812, .386), (.795, .175), (.600, .168)], .014)
def fog(P): return np.maximum(FOG(np.abs(P[:, 1]), P[:, 2]), 1.70 - P[:, 0])
SLOT = poly([(-.2, .285), (.40, .285), (.462, .252), (.47, .235), (.385, .165), (-.2, .165)], .012)
def slot(P): return np.maximum(SLOT(np.abs(P[:, 1]), P[:, 2]), 1.85 - P[:, 0])

# rear view
TLAMP_PTS = [(.612, .957), (1.000, .976), (1.016, .966), (.885, .872), (.73, .815), (.487, .766), (.473, .776)]
TLAMP = poly(TLAMP_PTS, .006)
def lamp_r(P): return np.maximum(TLAMP(s_rear(P), P[:, 2]), P[:, 0] + 1.95)
def tail_strip(P):    # the gloss black band between the lamps
    a = np.abs(P[:, 1]); z = P[:, 2]
    return np.maximum(np.maximum(np.maximum(z - .957, .905 - z), a - .62), P[:, 0] + 2.0)
BLACK_R = poly([(-.2, .598), (.60, .598), (.80, .605), (.92, .60), (.98, .30), (.98, .0), (-.2, .0)], .012)
def black_r(P):
    x, z = P[:, 0], P[:, 2]; a = np.abs(P[:, 1])
    f = BLACK_R(a, z)
    b = z - np.interp(-x, [1.75, 1.98, 2.10, 2.20, 2.5], [.215, .275, .42, .598, .598])
    k = S((a - .66) / .08)
    return np.maximum(f * (1 - k) + b * k, x + 1.70)
POD = poly([(.615, .572), (.815, .578), (.835, .565), (.825, .40), (.79, .372), (.77, .385)], .012)
def pod_r(P): return np.maximum(POD(np.abs(P[:, 1]), P[:, 2]), P[:, 0] + 1.9)
DIFF = poly([(-.2, .335), (.115, .335), (.150, .315), (.165, .29), (.44, .285), (.47, .262), (.47, .20), (-.2, .20)], .010)
def diff_r(P): return np.maximum(DIFF(np.abs(P[:, 1]), P[:, 2]), P[:, 0] + 1.9)
def sill(P):
    x, z = P[:, 0], P[:, 2]
    return np.maximum(np.maximum(z - .222, np.abs(x + .0) - 1.02), .5 - np.abs(P[:, 1]))
