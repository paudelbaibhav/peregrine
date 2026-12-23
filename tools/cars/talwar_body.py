"""The Talwar V10's outside skin as one function, and the lines that cut it into panels.

A low, cab-forward car with its engine behind the seats: 4.459 x 1.924 x 1.165 m on a wheelbase of 2.620 (cars/talwar_v10.js). Only those sizes are a real
car's; the shape is our own: a nose that dips between two fenders, slim lamps with a row of teeth, a waist carved into an air intake ahead of the
rear wheel, a roof that runs down a spine of louvres to one band of light across the tail.
Middle of the axles is x = 0, ground z = 0; x forward, y left, z up."""
import numpy as np
from scipy.interpolate import RectBivariateSpline, UnivariateSpline
from sdfkit import *

WB, TRACK_F, TRACK_R = 2.620, 1.604, 1.590
R_F, R_R = .3275, .3455                                  # 245/30 R20 and 305/30 R20
R_TYRE = R_F
AX = WB / 2


def fair(pts, s):
    """A fair curve near the points: continuous curvature, up to about s metres off them."""
    a = np.array(sorted(pts), float); w = np.ones(len(a)) / s
    f = UnivariateSpline(a[:, 0], a[:, 1], w=w, k=4, s=len(a) * 0.6)
    lo, hi = a[0, 0], a[-1, 0]; n = 256; g = np.linspace(lo, hi, n + 1); h = g[1] - g[0]; y, d = f(g), f.derivative()(g) * h          # (a table with its slopes: the same curve to a hair, five times as quick)
    c1, c2, c3 = np.r_[d[:-1], 0], np.r_[3 * (y[1:] - y[:-1]) - 2 * d[:-1] - d[1:], 0], np.r_[2 * (y[:-1] - y[1:]) + d[:-1] + d[1:], 0]
    def q(t):
        t = np.asarray(t, float); e = np.clip((t - lo) / h, 0, n); i = np.minimum(e.astype(int), n - 1); u = e - i; v = y[i] + u * (c1[i] + u * (c2[i] + u * c3[i])); out = np.minimum(t - lo, 0) * (d[0] / h) + np.maximum(t - hi, 0) * (d[-1] / h); return v + out
    return q
at = lambda x, xs, vs: np.interp(x, xs, vs)

# ---- the side of the body: its widest half width along the length, and how it turns in, below and above
PLAN = fair([(-2.45, .80), (-2.2, .885), (-1.9, .931), (-1.6, .948), (-1.31, .953), (-1.0, .947), (-.7, .930), (-.35, .905), (0, .895), (.35, .897), (.7, .912), (1.0, .932), (1.31, .947), (1.6, .944), (1.85, .912), (2.05, .848), (2.25, .74)], .003)
ZS = [.10, .20, .30, .40, .50, .60, .68, .76, .84, .92, 1.0]
IN_ = {-2.2: [.10, .06, .03, .012, .003, 0, .002, .015, .055, .13, .24], -1.31: [.07, .030, .010, .002, 0, 0, .002, .010, .038, .100, .21], -.6: [.10, .055, .030, .012, .003, .000, .008, .028, .070, .14, .24],
       0: [.095, .050, .030, .018, .006, 0, .010, .034, .085, .17, .28], .7: [.095, .050, .024, .010, .002, 0, .008, .034, .095, .19, .31], 1.31: [.07, .026, .008, 0, 0, .004, .014, .044, .12, .24, .38], 2.0: [.10, .045, .015, .003, 0, .010, .035, .09, .18, .30, .44]}
_I = RectBivariateSpline(sorted(IN_), ZS, np.array([IN_[k] for k in sorted(IN_)]), kx=3, ky=3, s=.0004)

# ---- the middle line of the car, and the crowns of the fenders beside it
HOOD = fair([(2.30, .40), (2.2, .455), (2.1, .502), (1.9, .580), (1.6, .660), (1.31, .714), (1.1, .748), (.95, .772), (.6, .82)], .002)
CROWN_F = fair([(2.25, .42), (2.1, .520), (1.95, .606), (1.75, .706), (1.55, .760), (1.31, .792), (1.05, .798), (.8, .795), (.5, .800), (.2, .815)], .002)
DECK = fair([(-.6, .93), (-1.0, .915), (-1.4, .905), (-1.8, .902), (-2.0, .910), (-2.15, .926), (-2.3, .946)], .0015)
CROWN_R = fair([(.2, .815), (-.2, .845), (-.6, .888), (-.9, .922), (-1.2, .944), (-1.45, .950), (-1.75, .944), (-2.0, .934), (-2.2, .932), (-2.35, .935)], .002)
ROOF = fair([(.35, 1.045), (.20, 1.092), (.05, 1.127), (-.10, 1.149), (-.25, 1.161), (-.38, 1.165), (-.52, 1.161), (-.7, 1.143), (-.9, 1.112), (-1.1, 1.074), (-1.3, 1.032), (-1.5, .990), (-1.7, .951), (-1.9, .920), (-2.1, .900)], .0015)
NOSE = fair([(.09, 2.10), (.14, 2.185), (.20, 2.205), (.27, 2.196), (.34, 2.182), (.41, 2.160), (.46, 2.132), (.50, 2.095), (.54, 2.045), (.60, 1.95)], .002)
TAIL = fair([(.10, -1.90), (.20, -2.02), (.30, -2.09), (.42, -2.135), (.55, -2.155), (.68, -2.160), (.77, -2.162), (.84, -2.178), (.90, -2.206), (.94, -2.232), (.98, -2.262)], .002)
PLAN_F = fair([(0, 0), (.15, .010), (.30, .036), (.45, .080), (.58, .140), (.70, .222), (.80, .325), (.87, .435), (.93, .60)], .003)
PLAN_R = fair([(0, 0), (.2, .003), (.4, .012), (.6, .036), (.74, .080), (.84, .150), (.90, .245), (.95, .40)], .003)
WIN_Y = fair([(1.05, .60), (.85, .690), (.6, .742), (.3, .770), (0, .780), (-.3, .770), (-.55, .738), (-.8, .675), (-1.05, .590), (-1.3, .505), (-1.6, .425), (-1.9, .37)], .002)


def belt(x):          # where the side glass meets the doors
    return at(x, [-1.0, -.6, -.2, .2, .5, .8, 1.0], [.985, .925, .880, .848, .828, .812, .805])
def ledge(P): return .505 - .055 * P[:, 0] - P[:, 2]


def waist(x): return at(x, [-1.0, -.7, -.4, 0, .4, .8, 1.0], [.775, .752, .722, .682, .652, .632, .625])      # the crease along the doors, rising to the rear fender


def side(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; xc = np.clip(x, -2.2, 2.0)
    w = PLAN(x) - _I(xc, np.clip(z, .10, 1.0), grid=False)
    # under the crease the side is drawn in, more and more towards the back, until it meets the rear fender: there the engine breathes
    d = waist(x) - z; low = .235 + .045 * S((-x + .2) / 1.0)
    k = S(d / .045) * S((z - low) / .16); go = S((.62 - x) / 1.15) ** 1.15 * S((x + .872) / .075)
    w = w - .088 * k * go
    w = w + .006 * np.exp(-((d + .010) / .022) ** 2) * S((1.0 - x) / .3) * S((x + .95) / .2)
    # the fenders stand out a little round their wheels
    for ax_, r, g in ((AX, .43, .010), (-AX, .46, .012)):
        q = np.hypot(x - ax_, (z - .34) * 1.0); w = w + g * np.exp(-((q - r) / .055) ** 2) * S((z - .20) / .1)
    return y - w


def top(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.sqrt(y * y + 1e-5)
    yc = at(x, [.6, 1.0, 1.5, 2.0, 2.25], [.72, .74, .74, .66, .56])                      # the front fenders' ridge, and the hood's valley between them
    t = np.clip(a / yc, 0, 1.6); hf = HOOD(x) + (CROWN_F(x) - HOOD(x)) * S((t - .38) / .60) - .30 * np.maximum(a - yc - .02, 0) ** 1.6
    hf = hf + .010 * np.exp(-((a - (.20 + .10 * (2.2 - x))) / .05) ** 2) * S((2.1 - x) / .3)       # two low ribs that open towards the windscreen
    yr = at(x, [-2.3, -1.8, -1.31, -.6, 0], [.62, .70, .735, .745, .74])
    t = np.clip(a / yr, 0, 1.6); hr = DECK(x) + (CROWN_R(x) - DECK(x)) * S((t - .45) / .50) - .32 * np.maximum(a - yr - .02, 0) ** 1.6
    k = S((x + .15) / .7)
    return (z - (hf * k + hr * (1 - k))) * .97


def front(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.sqrt(y * y + 1e-5)
    f = .022 * S((.225 - z) / .03) * S((z - .12) / .02) * S((.72 - a) / .1)               # the splitter
    return (x - (NOSE(z) + f - PLAN_F(a))) * .78


def rear(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.abs(y)
    b = -.034 * S((z - .748) / .012) * S((.872 - z) / .014) * S((.86 - a) / .05)            # the light band lies in a groove
    b = b - .030 * S((.735 - z) / .012) * S((z - .46) / .02) * S((.655 - a) / .02)           # and the mesh below it is set in
    return ((TAIL(z) + PLAN_R(a) - b) - x) * .93


def lower(P):
    x, z = P[:, 0], P[:, 2]
    f = smax(side(P), top(P), .045)
    f = smax(f, front(P), .055)
    f = smax(f, rear(P), .030)
    return smax(f, .128 + .05 * S((x - 1.75) / .5) * 0 + .13 * S((-1.62 - x) / .55) - z, .025)


def cabin(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.sqrt(y * y + 1e-6); h = z - .85
    b = belt(x) - .04 - z; w = WIN_Y(x) - .50 * h - .95 * h * np.maximum(h, 0) - .8 * (b + np.sqrt(b * b + .012 ** 2))
    s = (a - w) * .72
    r = z - (ROOF(x) - .040 * (a / .52) ** 2.4)
    ws = (x - (1.030 - (z - .80) * 2.72 - .20 * (a / .7) ** 2.2)) * .345
    f = smax(s, r, .070)
    f = smax(f, ws, .030)
    return np.maximum(np.maximum(f, .74 - z), -2.06 - x)


def skin(P): return smin(lower(P), cabin(P), .030)


# ------------------------------------------------------------------ the cutting lines (negative inside the piece)
def s_front(P): return np.abs(P[:, 1]) + .55 * .5 * ((1.95 - P[:, 0]) + np.sqrt((1.95 - P[:, 0]) ** 2 + 4e-4))      # one distance along the front and round the corner
def s_rear(P): return np.abs(P[:, 1]) + .55 * .5 * ((P[:, 0] + 2.05) + np.sqrt((P[:, 0] + 2.05) ** 2 + 4e-4))
A = lambda P: np.abs(P[:, 1])

ARCHES = ((AX, R_F, .362), (-AX, R_R, .382))              # each wheel's middle, its radius, and its opening's
def arch_hole(P):
    def one(ax, r, R):
        d = np.hypot(P[:, 0] - ax, P[:, 2] - r); a = np.abs(P[:, 0] - ax); return np.where(P[:, 2] < r, a - R, d - R)
    return np.maximum(np.minimum(one(*ARCHES[0]), one(*ARCHES[1])), .54 - A(P))

_WD = [(.800, .822, 1), (.62, .893), (.42, .970), (.22, 1.034), (.02, 1.078), (-.20, 1.098), (-.42, 1.088), (-.64, 1.052), (-.94, .990, 1), (-.72, .952), (-.50, .922), (-.20, .892), (.20, .861), (.55, .836)]
WINDOW = poly(rounded(_WD, 6))
def dlo(P): return np.maximum(WINDOW(P[:, 0], P[:, 2]), .40 - A(P))                 # the whole dark window band
def pillar(P): return P[:, 0] - (-.545 - .35 * (P[:, 2] - 1.0))                          # between the door's glass and the small one behind it
def panes(P): return np.maximum(np.maximum(WINDOW(P[:, 0], P[:, 2]) + .014, .030 - np.abs(pillar(P))), .40 - A(P))

def foot(a): return .788 + .022 * (a / .6) ** 2                                        # the lower edge of the windscreen
def hoodend(a): return 1.196 - .215 * (a / .7) ** 2.2                                    # the rear edge of the hood
def windscreen(P):
    x, z, a = P[:, 0], P[:, 2], A(P); h = z - .85
    edge = a - (WIN_Y(np.clip(x, -.1, 1.02)) - .50 * h - .95 * h * np.maximum(h, 0) - .046)
    f = smax(edge, z - (1.098 - .030 * (a / .5) ** 2), .05); f = smax(f, foot(a) - z, .02); return np.maximum(f, .05 - x)
# the back window, and the louvres over the engine behind it: one black panel down the spine
SPINE = poly(rounded([(-.60, 0), (-.60, .30), (-.66, .355, 1), (-1.2, .300), (-1.72, .215, 1), (-1.74, 0), (-1.72, -.215, 1), (-1.2, -.300), (-.66, -.355, 1), (-.60, -.30)], 5), .012)
def spine(P): return np.maximum(SPINE(P[:, 0], P[:, 1]), .90 - P[:, 2])
def backglass(P): return np.maximum(np.maximum(spine(P) + .016, -.905 - P[:, 0]), .9 - P[:, 2])
def louvres(P): return np.maximum(spine(P) + .016, P[:, 0] + .925)

def hoodline(P):
    x, z, a = P[:, 0], P[:, 2], A(P); e = at(x, [.80, 1.0, 1.31, 1.7, 1.9, 2.05], [.665, .625, .560, .490, .440, .36])
    f = smax(a - e, x - (2.030 - .55 * a * a), .03); f = smax(f, hoodend(a) - x, .02); return np.maximum(f, .45 - z)
def tray_glass(P): return (foot(A(P)) - P[:, 2]) / .35
def tray_hood(P): return hoodend(A(P)) - P[:, 0]
def cowl(P):                 # the black tray under the wipers, between the hood and the windscreen
    return np.maximum(np.maximum(-tray_hood(P), P[:, 2] - foot(A(P)) - .006), np.maximum(A(P) - .640, .80 - P[:, 0]))

DOOR = poly(rounded([(.885, .30, 1), (.905, .45), (.880, .62), (.800, .78), (.720, .86, 1), (-.10, .905), (-.60, .955, 1), (-.560, .80), (-.515, .60), (-.505, .40), (-.520, .262, 1), (.20, .240), (.80, .245)], 6))
def door(P): return np.maximum(DOOR(P[:, 0], P[:, 2]), .55 - A(P))

INTAKE = poly(rounded([(-.800, .330), (-.790, .480), (-.792, .655), (-.805, .708), (-.874, .716), (-.879, .640), (-.879, .420), (-.868, .322)], 4))
def intake(P): return np.maximum(INTAKE(P[:, 0], P[:, 2]), .60 - A(P))

def bumper_f(P):
    a = A(P); lin = np.where(a < .60, (2.030 - .55 * a * a) - P[:, 0], P[:, 2] - at(P[:, 0], [1.60, 1.66, 1.80, 1.90, 2.0, 2.2], [.470, .500, .575, .620, .64, .64])); return np.maximum(lin, 1.52 - P[:, 0])
def bumper_r(P): return np.maximum(P[:, 2] - at(-P[:, 0], [1.60, 1.70, 1.90, 2.05, 2.15, 2.4], [.560, .600, .690, .745, .752, .752]), P[:, 0] + 1.55)
def decklid(P):              # the engine's cover: the spine, and the deck to the tail
    x, a = P[:, 0], A(P); e = at(x, [-2.3, -2.15, -1.9, -1.5, -1.1, -.9], [.63, .62, .575, .50, .450, .425]); f = smax(a - e, x + 1.00 - .10 * (a / .5) ** 2, .03); return np.maximum(f, .882 - P[:, 2])

LAMP_PTS = [(.545, .478), (.600, .520), (.720, .574), (.880, .628), (1.035, .678), (1.075, .682), (1.040, .646), (.930, .590), (.790, .532), (.660, .486), (.570, .462)]
LAMP = poly(LAMP_PTS, .004)
def lamp_f(P): return np.maximum(LAMP(s_front(P), P[:, 2]), 1.55 - P[:, 0])
BLADE = poly([(-.2, .448), (.25, .4475), (.46, .4555), (.565, .468), (.60, .490), (.52, .4745), (.25, .4615), (-.2, .461)], 0)      # the blade: a thin dark cut from lamp to lamp
def blade(P): return np.maximum(BLADE(s_front(P), P[:, 2]), 1.7 - P[:, 0])
MOUTH_PTS = [(.300, .205), (.268, .330), (.330, .382), (.520, .405), (.740, .432), (.905, .452), (.930, .425), (.890, .330), (.850, .230), (.800, .200)]      # the big openings either side
MOUTH = poly(MOUTH_PTS, .012)
def mouth(P): return np.maximum(MOUTH(s_front(P), P[:, 2]), 1.62 - P[:, 0])
SLOT = poly([(-.2, .262), (.225, .264), (.245, .206), (-.2, .206)], .010)          # the slim opening between them
def slot(P): return np.maximum(SLOT(A(P), P[:, 2]), 1.9 - P[:, 0])
def splitter(P): return np.maximum(P[:, 2] - at(s_front(P), [0, .30, .80, .95, 1.2], [.178, .180, .176, .170, .165]), 1.70 - P[:, 0])
def sill(P): return np.maximum(np.maximum(P[:, 2] - .212, np.abs(P[:, 0]) - 1.05), .5 - A(P))

def band(P): return np.maximum(np.maximum(np.maximum(P[:, 2] - .862, .758 - P[:, 2]), s_rear(P) - .905), P[:, 0] + 1.85)                       # the band of light
GRID = poly([(-.2, .728), (.648, .728), (.640, .600), (.560, .478), (-.2, .478)], .012)
def grid(P): return np.maximum(GRID(A(P), P[:, 2]), P[:, 0] + 1.9)                      # the black mesh the engine breathes out through
def black_r(P): return np.maximum(P[:, 2] - at(s_rear(P), [0, .62, .70, .80, .92, 1.0, 1.2], [.455, .455, .470, .540, .640, .668, .690]), P[:, 0] + 1.64)
EXH = [(.215, .598)]                                                                     # the tailpipes: one each side, high in the mesh

# what is cut, in order: regions first (tag, function, from which tags), then seams (a gap of 4.5 mm round the piece)
REGIONS = [('HOLE', arch_hole, ['BODY']), ('WSCREEN', windscreen, ['BODY']), ('SPINE', spine, ['BODY']), ('BGLASS', backglass, ['SPINE']), ('LOUVRE', louvres, ['SPINE']), ('SILL', sill, ['BODY']), ('LAMP_F', lamp_f, ['BODY']), ('BLADE', blade, ['BODY']), ('BAND_R', band, ['BODY']),
           ('SPLIT', splitter, ['BODY']), ('MOUTH', mouth, ['BODY']), ('SLOT', slot, ['BODY']), ('GRID', grid, ['BODY']), ('BLACK_R', black_r, ['BODY']), ('COWL', cowl, ['BODY']), ('BAND', dlo, ['BODY']), ('PANE', panes, ['BAND']), ('INTAKE', intake, ['BODY'])]
SEAMS = [('HOOD', hoodline, ['BODY']), ('LID', decklid, ['BODY']), ('DOOR_F', door, ['BODY']), ('BUMP_F', bumper_f, ['BODY']), ('BUMP_R', bumper_r, ['BODY'])]
FINE = ('BLADE', 'BAND_R', 'GRID', 'SLOT', 'LAMP_F', 'MOUTH')
# mesh lines laid along the crisp creases, so the light runs straight along them: function, levels, where
LINES = [(lambda P: P[:, 2] - waist(P[:, 0]), (-.045, -.022, 0, .012), lambda q: (A(q) > .7) & (np.abs(q[:, 0]) < .95) & (np.abs(q[:, 2] - waist(q[:, 0])) < .09)),
         (lambda P: P[:, 2], (.735, .742, .748, .754, .760, .858, .865, .872, .879, .886), lambda q: (q[:, 0] < -2.0) & (q[:, 2] > .70) & (q[:, 2] < .92)),
         (lambda P: P[:, 0], (-.872, -.835, -.797), lambda q: (A(q) > .7) & (q[:, 2] < .80) & (q[:, 2] > .25) & (np.abs(q[:, 0] + .83) < .1))]
BOX = ((-2.42, 0, .09), (2.36, 1.02, 1.22))
