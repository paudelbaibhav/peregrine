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
    [.58, .68, .695, .705, .705, .70, .69, .66, .56, .46],
    [.65, .735, .750, .760, .762, .757, .742, .705, .61, .51],
    [.70, .776, .792, .800, .802, .797, .780, .745, .65, .55],
    [.755, .815, .826, .834, .836, .830, .812, .778, .69, .59],
    [.80, .858, .870, .879, .884, .878, .858, .816, .725, .62],
    [.82, .880, .891, .902, .910, .906, .882, .842, .760, .67],
    [.82, .875, .879, .885, .893, .898, .886, .855, .795, .72],
    [.82, .873, .869, .867, .875, .887, .882, .856, .810, .75],
    [.82, .872, .867, .863, .869, .878, .869, .840, .795, .73],
    [.82, .871, .867, .864, .870, .876, .858, .815, .760, .70],
    [.82, .874, .879, .884, .888, .880, .840, .772, .700, .62],
    [.82, .878, .889, .899, .902, .880, .818, .722, .630, .54],
    [.80, .866, .876, .882, .878, .850, .775, .670, .570, .47],
    [.76, .836, .848, .853, .845, .810, .730, .620, .520, .42],
    [.70, .790, .803, .806, .796, .755, .665, .560, .460, .36],
    [.58, .690, .705, .705, .690, .640, .550, .450, .350, .25]])
_W = RectBivariateSpline(XS, ZS, WIDE, kx=3, ky=3, s=16 * 10 * (0.0016 ** 2))

# ---- the middle line of the car
HOOD = fair([(2.258, .62), (2.236, .69), (2.21, .721), (2.168, .748), (2.096, .784), (2.025, .811), (1.953, .831), (1.881, .850), (1.81, .866), (1.738, .881), (1.6, .905), (1.4, .932), (1.2, .957), (1.0, .982), (.8, 1.003), (.6, 1.015)], .002)
DECK = fair([(-1.5, 1.12), (-1.7, 1.128), (-1.9, 1.126), (-1.98, 1.122), (-2.06, 1.113), (-2.13, 1.104), (-2.21, 1.097), (-2.29, 1.092), (-2.39, 1.088)], .0015)
ROOF = fair([(.45, 1.285), (.367, 1.318), (.295, 1.348), (.222, 1.376), (.149, 1.400), (.077, 1.417), (.004, 1.431), (-.069, 1.442), (-.142, 1.451), (-.288, 1.462), (-.434, 1.467), (-.581, 1.468), (-.727, 1.463), (-.874, 1.452), (-1.02, 1.434), (-1.13, 1.412), (-1.242, 1.382), (-1.39, 1.336), (-1.538, 1.288), (-1.612, 1.262)], .0015)
NOSE = fair([(.10, 2.16), (.16, 2.225), (.22, 2.247), (.30, 2.256), (.39, 2.258), (.45, 2.264), (.50, 2.267), (.56, 2.262), (.62, 2.256), (.67, 2.245), (.705, 2.231), (.74, 2.205), (.80, 2.145)], .002)
TAIL = fair([(.12, -2.15), (.20, -2.22), (.28, -2.27), (.40, -2.308), (.52, -2.319), (.64, -2.320), (.76, -2.320), (.86, -2.312), (.94, -2.302), (1.01, -2.302), (1.06, -2.312), (1.10, -2.326), (1.14, -2.342), (1.2, -2.36)], .002)
# how far the face lies back from its middle, at half width a (seen from above: a flat prow, then a sweep round the corner)
PLAN_F = fair([(0, 0), (.12, .003), (.24, .014), (.35, .036), (.43, .070), (.52, .124), (.60, .175), (.70, .242), (.767, .295), (.81, .356), (.86, .47), (.92, .66)], .003)
PLAN_R = fair([(0, 0), (.2, .004), (.4, .022), (.5, .050), (.6, .108), (.7, .200), (.763, .298), (.82, .44), (.87, .60), (.92, .85)], .003)
WIN_Y = fair([(.95, .733), (.7, .775), (.4, .811), (0, .833), (-.4, .839), (-.8, .831), (-1.2, .806), (-1.6, .756), (-2.0, .69), (-2.3, .62)], .002)


HANDLES = ((-.085, .845), (-1.050, .924))


def belt(x):          # where the side glass meets the doors
    return np.interp(x, [-1.6, -1.2, -.6, .0, .55, 1.0], [1.12, 1.080, 1.012, .967, .935, .905])


def ledge(P):          # the lower doors' ledge (mesh lines are laid along it)
    return .398 - .052 * P[:, 0] - P[:, 2]


def haunch(x):        # the line that rises from the front door over the rear wheel to the tail lamp
    return np.interp(x, [-2.4, -2.02, -1.75, -1.41, -1.13, -.80, -.48, .0, .5], [.985, .965, .948, .919, .885, .831, .791, .766, .755])


def side(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    w = _W(np.clip(x, -2.6, 2.25), np.clip(z, .10, 1.15), grid=False)
    # haunch crease: the panel turns in a little above the line
    d = z - haunch(x); k = S((.10 - x) / 1.1)
    w = w - (.16 * k + .10 * S((-1.2 - x) / .7)) * .5 * (d + np.sqrt(d * d + .007 ** 2)) + .010 * k * np.exp(-(d / .06) ** 2)
    # the hollow in the lower doors, with the ledge under it that catches the sky
    zc = .398 - .052 * x; e = zc - z; span = S((.95 - x) / .22) * S((x + 1.12) / .22)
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
    zh = zh - .032 * S((.300 - a) / .035) * S((1.865 - x) / .15) * S((x - 1.2) / .1)       # the dip in front of the scoop
    zd = DECK(x) - .030 * (a / .7) ** 2.4
    k = S((x + 1.2) / 1.6)
    return z - (zh * k + zd * (1 - k))


def front(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.sqrt(y * y + 1e-5)
    # a ridge runs from under the lamp down to the grille's lower corner; the lamp's inner tip and what is below it lie in a hollow
    r = a - np.interp(z, [.42, .54, .62, .70], [.40, .46, .535, .60]); k = S((z - .44) / .08) * S((.755 - z) / .05)
    f = -.030 * k * S((r + .015) / .045) * S((.21 - r) / .12) + .006 * k * np.exp(-((r + .03) / .03) ** 2)
    # the grille's brow: the hood panel stands a little over it
    f = f + .008 * S((z - .64) / .03) * S((.74 - z) / .05) * S((.50 - a) / .1)
    return (x - (NOSE(z) + f - PLAN_F(a))) * .80


def rear(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    c = PLAN_R(a)
    b = .056 * S((.655 - z) / .05) * (1 - .25 * a)       # the bumper stands out under the trunk lid
    return ((TAIL(z) + c - b) - x) * .95


def lower(P):
    z = P[:, 2]
    f = smax(side(P), top(P), .06)
    f = smax(f, front(P), .075)
    f = smax(f, rear(P), .07)
    return smax(f, .175 + .012 * S((P[:, 0] - 1.5) / .2) + .115 * S((-1.40 - P[:, 0]) / .6) - z, .035)


def cabin(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.sqrt(y * y + 1e-6); h = z - 1.0
    b = belt(x) - .045 - z; w = WIN_Y(x) - .40 * h - .42 * h * np.maximum(h, 0) - .8 * (b + np.sqrt(b * b + .012 ** 2))       # (below the windows it goes inside the doors)
    s = (a - w) * .75
    r = z - (ROOF(x) - .034 * (a / .55) ** 2.3)
    ws = (x - (.978 - (z - 1.01) * 1.96 - .15 * (a / .7) ** 2.2)) * .454
    bg = ((-2.055 + (z - 1.105) * 2.88 + .115 * (a / .6) ** 2.2) - x) * .331
    f = smax(s, r, .085)
    f = smax(f, ws, .035)
    f = smax(f, bg, .05)
    return np.maximum(np.maximum(f, .90 - z), -2.2 - x)          # (it stands in the lower body, not under or behind it)


def scoop_top(x, a):        # the scoop's roof: it stands .034 over the hood at its mouth and runs into it at the windscreen
    t = np.clip((1.70 - x) / .66, 0, 1)
    return HOOD(np.minimum(x, 1.70)) + .034 * (1 - t) ** .75 + .004 - .016 * (a / .30) ** 4


def scoop(P):
    """The air scoop on the hood: a low shell that opens forward."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); t = np.clip((1.70 - x) / .66, 0, 1)
    w = .325 - .055 * t
    f = smax(smax(z - scoop_top(x, a), (a - w) * .9, .03), x - (1.712 + (scoop_top(1.712, 0) - z) * .5 + .45 * a * a), .012)
    return np.maximum(np.maximum(f, .80 - z), .95 - x)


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
        return np.where(z < R_TYRE, np.maximum(a - ARCH_IN, 0) + np.where(a < ARCH_IN, a - ARCH_IN, 0), d - ARCH_IN)
    return np.maximum(np.minimum(one(AX), one(-AX)), .56 - np.abs(y))

ARCH_F = poly([(1.715, .10), (1.716, .258), (1.728, .300), (1.797, .418), (1.789, .456), (1.717, .599), (1.649, .676), (1.575, .714), (1.480, .738), (1.308, .752), (1.130, .756), (1.078, .738), (1.020, .664), (.955, .518), (.880, .334), (.868, .262), (.868, .10)], .02)
ARCH_R = poly([(-1.712, .10), (-1.712, .256), (-1.784, .325), (-1.797, .441), (-1.791, .534), (-1.754, .604), (-1.682, .690), (-1.574, .756), (-1.480, .772), (-1.315, .769), (-1.175, .747), (-1.075, .716), (-.985, .650), (-.850, .452), (-.850, .393), (-.878, .300), (-.878, .10)], .02)
def arch_trim(P):
    f = np.minimum(ARCH_F(P[:, 0], P[:, 2]), ARCH_R(P[:, 0], P[:, 2]))
    return np.maximum(f, .60 - np.abs(P[:, 1]))
VENT = poly([(1.118, .688), (1.074, .694), (1.030, .640), (.955, .545), (.980, .528), (1.030, .528), (1.060, .600)], .006)     # three slats behind the front wheel
def vent(P): return np.maximum(VENT(P[:, 0], P[:, 2]), .60 - np.abs(P[:, 1]))

_WD = [(.942, .908, 1), (.802, 1.012), (.660, 1.108), (.519, 1.189), (.355, 1.268), (.193, 1.326), (-.041, 1.369), (-.229, 1.382), (-.393, 1.384), (-.628, 1.375), (-.815, 1.347), (-1.023, 1.285), (-1.161, 1.227), (-1.312, 1.133, 1), (-1.197, 1.088), (-1.053, 1.056), (-.910, 1.038), (-.254, .985), (.437, .943)]
WINDOW = poly(rounded(_WD, 6))
def channel_y(P): return np.abs(P[:, 1]) - np.interp(P[:, 0], [-1.262, -.9, -.5, 0, .2], [.520, .535, .560, .584, .590])
def channel(P):              # the black strips in the roof, from the windscreen's corners to the back window's
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y); q = np.interp(x, [-1.262, -.9, -.5, 0, .2], [.520, .535, .560, .584, .590])
    return np.maximum(np.maximum(np.abs(a - q) - .0065, 1.30 - z), np.maximum(x - .30, -1.30 - x))

def side_guard(P, lo=.35): return lo - np.abs(P[:, 1])
def dlo(P):           # the whole dark window band (glass, frames and pillars)
    return np.maximum(WINDOW(P[:, 0], P[:, 2]), .42 - np.abs(P[:, 1]))
def on_windscreen(P): return np.maximum(.35 - P[:, 0], 0)

def windscreen(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); h = z - 1.0
    edge = a - (WIN_Y(np.clip(x, -.1, .9)) - .40 * h - .42 * h * np.maximum(h, 0) - .032)
    f = smax(edge, z - (1.359 - .014 * (a / .5) ** 2), .04)
    f = smax(f, (.990 - .018 * (a / .6) ** 2) - z, .02)
    return np.maximum(f, .02 - x)

def backglass(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y); h = z - 1.0
    edge = a - (WIN_Y(x) - .40 * h - .42 * h * np.maximum(h, 0) - .066)
    f = smax(edge, x - (-1.262 + .012 * (a / .5) ** 2), .04)
    f = smax(f, 1.122 - z, .03)
    return np.maximum(f, x + .9)

def door(P, front):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    mid = np.interp(z, [.26, .61, .84, .99], [-.228, -.234, -.245, -.273])
    if front:
        f = smax(x - np.interp(z, [.20, .27, .40, .517, .70, .837, .92], [.822, .835, .853, .866, .886, .893, .885]), mid - x, .03)
    else:
        d = ARCH_R(x, z)
        f = smax(x - mid, np.interp(z, [.2, .718, .75, .79, .86, .951, 1.065, 1.13, 1.2], [-1.190, -1.198, -1.215, -1.233, -1.259, -1.288, -1.308, -1.303, -1.29]) - x, .02)
        f = smax(f, -d, .02)
    f = smax(f, (.279 - .013 * x) - z, .02)
    f = np.maximum(f, z - np.interp(x, [-1.31, -1.2, -.6, 0, .55, .95], [1.135, 1.13, 1.05, 1.0, .965, .94]))        # (up to the glass; its frame is the black band)
    return np.maximum(f, .55 - np.abs(y))

def hoodfront(a):            # where the hood ends over the grille and along the lamp's top edge
    return np.interp(a, [0, .26, .44, .53, .60, .64, .70, .76, .80], [.766, .766, .762, .747, .740, .738, .752, .775, .80])
def hoodline(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    e = np.interp(x, [.90, .96, 1.095, 1.27, 1.45, 1.714, 1.813, 1.9], [.500, .545, .612, .672, .722, .770, .790, .80])
    f = smax(a - e, (hoodfront(a) - z) * .9, .02)
    f = smax(f, (1.100 - .15 * (a / .6) ** 2.2) - x, .02)
    return np.maximum(f, .70 - z)
def cowl(P):                 # the black tray under the wipers, between hood and windscreen
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y)
    f = np.maximum(x - (1.100 - .15 * (a / .6) ** 2.2), (.930 - .15 * (a / .7) ** 2.2) - x)
    return np.maximum(np.maximum(f, z - (.992 - .018 * (a / .6) ** 2)), a - .665)

def tray_hood(P): return (1.100 - .15 * (np.abs(P[:, 1]) / .6) ** 2.2) - P[:, 0]
def tray_glass(P): return ((.990 - .018 * (np.abs(P[:, 1]) / .6) ** 2) - P[:, 2]) / .3
def tray(P):                 # it is sunk between the hood's edge and the foot of the glass
    k = S(tray_hood(P) / .016) * S(tray_glass(P) / .022) * S((.665 - np.abs(P[:, 1])) / .05); floor = (.957 - .016 * (P[:, 1] / .6) ** 2 - P[:, 2]) / .9      # (one even floor, whatever bulge of the hood ends there)
    return -.004 * (1 - k) + np.clip(floor, -.040, -.004) * k

LID = poly([(.0, 1.3), (.62, 1.3), (.600, 1.050), (.556, 1.035), (.522, 1.001), (.488, .960), (.462, .912), (.411, .818), (.388, .782), (.374, .757), (.355, .740), (.327, .730), (-.3, .727), (-.3, 1.3)], .010)
def trunk(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    f = np.maximum(LID(a, z), x - (-1.985 + .10 * (a / .6) ** 2.2))
    return np.maximum(f, x + 1.8)

def bumper_f(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    lin = np.where(a < .66, z - hoodfront(a), z - np.interp(x, [1.60, 1.648, 1.866, 1.93, 2.3], [.552, .576, .683, .76, .80]))
    return np.maximum(lin, 1.55 - x)

def bumper_r(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.abs(y)
    lin = z - np.interp(-x, [1.6, 1.731, 1.970, 2.023, 2.106, 2.20, 2.6], [.635, .681, .751, .774, .865, .87, .87])
    return np.maximum(lin, x + 1.55)

# front view (across, up)
GRILLE_PTS = [(-.2, .702), (.367, .702), (.436, .634), (.347, .512), (.310, .484), (.274, .476), (-.2, .472)]
GRILLE = poly(GRILLE_PTS, .008)
def grille(P): return np.maximum(GRILLE(np.abs(P[:, 1]), P[:, 2]), 1.95 - P[:, 0])
# along the front, round the corner and back along the side: one distance s, so a lamp is one flat outline
def s_front(P): return np.abs(P[:, 1]) + .55 * .5 * ((2.0 - P[:, 0]) + np.sqrt((2.0 - P[:, 0]) ** 2 + 4e-4))
def s_rear(P): return np.abs(P[:, 1]) + .55 * .5 * ((P[:, 0] + 2.30) + np.sqrt((P[:, 0] + 2.30) ** 2 + 4e-4))
LAMP_PTS = [(.520, .684), (.555, .702), (.655, .733), (.735, .752), (.816, .768), (.930, .797), (.958, .790), (.930, .722), (.885, .680), (.827, .645), (.760, .629), (.660, .619), (.586, .612), (.578, .619), (.606, .666), (.598, .678), (.545, .676)]
LAMP = poly(LAMP_PTS, .004)
def lamp_f(P): return np.maximum(LAMP(s_front(P), P[:, 2]), 1.60 - P[:, 0])
# all that is black below: the bar over the intake, the diagonal strut, the frame round the corner opening, the lip
BLACK_PTS = [(-.2, .407), (.360, .405), (.436, .406), (.497, .444), (.532, .464), (.566, .469), (.695, .480), (.755, .487), (.785, .479), (.831, .427), (.874, .306), (.892, .270), (1.40, .258), (1.40, .0), (-.2, .0)]
BLACK_F = poly(BLACK_PTS, .010)
def black_f(P):
    return np.maximum(BLACK_F(s_front(P), P[:, 2]), 1.62 - P[:, 0])
FOG_PTS = [(.468, .376), (.536, .430), (.755, .453), (.795, .441), (.823, .403), (.823, .292), (.785, .274), (.625, .288), (.548, .330)]
FOG = poly(FOG_PTS, .012)
def fog(P): return np.maximum(FOG(s_front(P), P[:, 2]), 1.70 - P[:, 0])
SLOT = poly([(-.2, .392), (.361, .388), (.400, .379), (.446, .352), (.535, .272), (.40, .282), (-.2, .286)], .008)
def slot(P): return np.maximum(SLOT(np.abs(P[:, 1]), P[:, 2]), 1.95 - P[:, 0])
def relief_f(P):             # how far the black front stands off the body: the lip juts out, the strut is a rib
    s, z = s_front(P), P[:, 2]
    lip = .018 * S((z - .200) / .022) * S((.285 - z) / .040) * S((.600 - s) / .14)
    d = strut_d(P); strut = .010 * S((.055 - d) / .035) * S((s - .40) / .05) * S((.70 - s) / .06)
    return .008 + np.maximum(lip, strut * (z > .19))

# rear view
TLAMP_PTS = [(.398, .791), (.430, .847), (.481, .912), (.551, .992), (.663, .989), (.817, .982), (.900, .976), (.932, .963), (.942, .930), (.930, .888), (.867, .866), (.715, .842), (.526, .814)]
TLAMP = poly(TLAMP_PTS, .005)
def lamp_r(P): return np.maximum(TLAMP(s_rear(P), P[:, 2]), P[:, 0] + 1.90)
def tail_strip(P):    # the gloss black band between the lamps
    a = np.abs(P[:, 1]); z = P[:, 2]
    return np.maximum(np.maximum(np.maximum(z - .994, .934 - z), a - .62), P[:, 0] + 2.0)
def black_r(P):
    x, z = P[:, 0], P[:, 2]; a = np.abs(P[:, 1])
    top_ = np.interp(a, [0, .52, .60, .68, .73, .78], [.660, .657, .654, .650, .642, .618]); side_ = np.interp(-x, [1.69, 1.77, 1.947, 2.004, 2.091, 2.134, 2.20], [.316, .346, .387, .484, .617, .640, .650])
    return np.maximum(z - np.minimum(np.where(a < .735, top_, 9), np.where(a > .66, side_, 9)), x + 1.70)
POD_PTS = [(.503, .608), (.520, .621), (.690, .618), (.712, .605), (.722, .577), (.722, .440), (.633, .508), (.562, .568)]
POD = poly(POD_PTS, .008)
def pod_r(P): return np.maximum(POD(np.abs(P[:, 1]), P[:, 2]), P[:, 0] + 1.9)
EXH = poly([(.338, .10), (.338, .357), (.379, .428), (.430, .463), (.512, .468), (.596, .454), (.632, .429), (.704, .350), (.704, .10)], .015)
def exh_r(P): return np.maximum(np.maximum(EXH(np.abs(P[:, 1]), P[:, 2]), .300 - P[:, 2]), P[:, 0] + 1.95)
DIFF = poly([(-.2, .462), (.048, .462), (.040, .414), (-.2, .414)], .004)
def diff_r(P): return np.maximum(DIFF(np.abs(P[:, 1]), P[:, 2]), P[:, 0] + 1.9)
def relief_r(P):             # the black rear: a shadow gap under the painted part, a raised band that runs out and down to the wheel, a rim round the pipes
    a, z = np.abs(P[:, 1]), P[:, 2]; top_ = S((.50 - a) / .05)
    gap = -.030 * S((z - .632) / .008) * S((.655 - z) / .006) * top_
    d = band_d(P)
    band = .016 * S((.034 - d) / .012)
    e = EXH(a, z); rim = .014 * S((.030 - np.abs(e - .018)) / .016)
    mid_ = .022 * S((.155 - a - .25 * (.49 - z)) / .03) * S((.488 - z) / .015)
    return .007 + gap + np.maximum(np.maximum(band, rim), mid_)
def strut_d(P): return np.abs((P[:, 2] - np.interp(s_front(P), [.43, .60, .66], [.385, .235, .20])) * .74)
def band_d(P): a = np.abs(P[:, 1]); return np.abs(P[:, 2] - np.interp(a, [0, .44, .50, .55, .80, .9], [.611, .609, .598, .565, .325, .23])) * np.interp(a, [.44, .55], [1, .74])
def rim_d(P): return np.abs(EXH(np.abs(P[:, 1]), P[:, 2]) - .018)
def mid_d(P): return .155 - np.abs(P[:, 1]) - .25 * (.49 - P[:, 2])
Z_ = lambda P: P[:, 2]
FOLDS_F = [(Z_, v, lambda q: s_front(q) < .66) for v in (.200, .222, .245, .285)] + [(strut_d, v, lambda q: (s_front(q) > .38) & (s_front(q) < .72)) for v in (.020, .038, .055)]
FOLDS_R = [(Z_, v, lambda q: np.abs(q[:, 1]) < .52) for v in (.632, .640, .649, .655)] + [(band_d, v, None) for v in (.022, .034)] + [(rim_d, v, None) for v in (.014, .030)] + [(mid_d, v, lambda q: q[:, 2] < .50) for v in (0, .03)] + [(Z_, v, lambda q: np.abs(q[:, 1]) < .18) for v in (.473, .488)]
def sill(P):
    x, z = P[:, 0], P[:, 2]
    return np.maximum(np.maximum(z - (.2735 - .013 * x), np.abs(x + .0) - 1.02), .5 - np.abs(P[:, 1]))
def relief_s(P): t = np.clip((.2735 - .013 * P[:, 0] - P[:, 2]) / .075, 0, 1); return .008 + .026 * S(t * 1.1)
def spoiler(P):
    """The lip on the trunk lid, a piece of its own colour."""
    x, z = P[:, 0], P[:, 2]; a = np.abs(P[:, 1]); t = np.clip((-2.07 - x) / .27, 0, 1); zt = DECK(x) - .030 * (a / .7) ** 2.4
    top_ = zt + .028 * t ** 1.3 + .001 - .012 * S((a - .36) / .10) * t; end = a - (.470 - .035 * t)
    f = smax(z - top_, (zt - .035 + .030 * S((-2.24 - x) / .07) + .014 * t) - z, .006); f = smax(f, np.maximum(-2.318 + .16 * a ** 2 - x, x + 2.07), .006); return smax(f, end * .9, .018)
