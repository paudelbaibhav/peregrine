"""A whole car's outside from numbers: the skin as one function, the lines that cut it into panels, and everything built onto it (glass, lamps, openings,
wings, pipes, wheels). A car is a dict D in designs/<car>.py; what each number means is written where it is used here. The Talwar has files of its own (it came first);
every other car of tools/cars is made by this one builder, so a fault mended here is mended in all of them.
Middle of the axles is x = 0, ground z = 0; x forward, y left, z up; metres. Everything is the left half."""
import os, sys
import numpy as np
from scipy.interpolate import RectBivariateSpline, UnivariateSpline
import kit
from kit import V, both, box, facing, hem, join, move, opening, outward, plate, poly, rot, rounded, shade, thin, tube, turn, Mesh, Strip, net, smin, smax, S, solid, rbox, capsule
A = lambda P: np.abs(P[:, 1])


def fair(pts, s=.002):
    """A fair curve near the points: continuous curvature, up to about s metres off them. Straight on beyond its ends."""
    a = np.array(sorted(pts), float)
    if len(a) < 5: f_ = np.interp; g = np.linspace(a[0, 0], a[-1, 0], 9); from scipy.interpolate import PchipInterpolator; a = np.c_[g, PchipInterpolator(a[:, 0], a[:, 1])(g)]
    from scipy.interpolate import PchipInterpolator; lo, hi = a[0, 0], a[-1, 0]; n = 256; t_ = np.linspace(lo, hi, 400); plain = PchipInterpolator(a[:, 0], a[:, 1])(t_)
    for more in (1, 1.3, 1.7, 2.2, 3, 4, 6, 9):          # (through some points the curve can swing metres out between two of them: a little looser, and it lies)
        f = UnivariateSpline(a[:, 0], a[:, 1], w=np.ones(len(a)) / s, k=4, s=len(a) * .6 * more); off = np.abs(f(t_) - plain).max()
        if off < max(.10, .15 * np.ptp(a[:, 1])): break
        print('fair: %.2f m out between its points, looser' % off)
    g = np.linspace(lo, hi, n + 1); h = g[1] - g[0]; y, d = f(g), f.derivative()(g) * h
    c1, c2, c3 = np.r_[d[:-1], 0], np.r_[3 * (y[1:] - y[:-1]) - 2 * d[:-1] - d[1:], 0], np.r_[2 * (y[:-1] - y[1:]) + d[:-1] + d[1:], 0]
    def q(t):
        t = np.asarray(t, float); e = np.clip((t - lo) / h, 0, n); i = np.minimum(e.astype(int), n - 1); u = e - i; v = y[i] + u * (c1[i] + u * (c2[i] + u * c3[i])); return v + np.minimum(t - lo, 0) * (d[0] / h) + np.maximum(t - hi, 0) * (d[-1] / h)
    return q
def lin(pts):
    xs, vs = zip(*sorted(pts)); return lambda x: np.interp(x, xs, vs)


# how far the side turns in, by how high up it is (u = 1: the crown), at seven places along the car
US = [.10, .20, .32, .44, .56, .68, .78, .87, .95, 1.03, 1.13, 1.26]
SIDE = [(-1.75, [.10, .06, .03, .010, .002, 0, .004, .014, .042, .10, .21, .34]), (-1.0, [.07, .030, .010, .002, 0, 0, .002, .010, .032, .082, .18, .30]), (-.46, [.10, .060, .032, .012, .003, 0, .010, .028, .058, .11, .20, .32]), (0, [.095, .055, .030, .018, .006, 0, .008, .018, .043, .092, .18, .30]),
        (.53, [.095, .055, .026, .010, .002, 0, .006, .016, .038, .095, .20, .33]), (1.0, [.07, .030, .009, .002, 0, .002, .008, .018, .044, .105, .22, .38]), (1.55, [.10, .045, .015, .003, 0, .008, .026, .055, .11, .21, .34, .48])]


class Body:
    """The functions the shared tools ask a body for, made from D."""
    def __init__(s, D, file):
        s.D, s.__file__ = D, file; s.AX = D['wb'] / 2; s.TRACK_F, s.TRACK_R = D['track']; s.R_F, s.R_R = D['tyre']; s.R_TYRE = s.R_F; g = D.get
        s.ARCHES = tuple((ax, r, r + a) for ax, r, a in ((s.AX, s.R_F, D['arch'][0]), (-s.AX, s.R_R, D['arch'][1])))
        s.PLAN = fair(D['plan'], .003); lo, hi, mid = g('sides', (1, 1, 0)); u = np.array(US)          # sides: how much it turns in below, above, and how round it is between
        Z_ = np.array([np.array(q) * np.where(u < .6, lo, hi) + mid * ((u - .58) / .42) ** 2 * (u < 1.2) for _, q in SIDE])
        for sm in (.0004, .0003, .0006, .0002, .0009, .00012, .0015, .003, 0):          # (some tables cannot be met that closely: then a little less closely)
            try: s._I = RectBivariateSpline([k * s.AX for k, _ in SIDE], US, Z_, kx=3, ky=3, s=sm); break
            except ValueError: pass
        s.HOOD, s.CROWN_F, s.DECK, s.CROWN_R = (fair(D[k], .002) for k in ('hood', 'crown_f', 'deck', 'crown_r')); s.ROOF = fair(D['roof'], .0015); s.NOSE, s.TAIL = fair(D['nose'], .002), fair(D['tail'], .002)
        s.PLAN_F, s.PLAN_R = fair(D['plan_f'], .003), fair(D['plan_r'], .003); s.WIN_Y = fair(D['win'], .002); s.RF, s.RR = lin(D['ridge_f']), lin(D['ridge_r'])
        s.join_x, s.join_w = g('join', (-.15, .70)); s.nx, s.tx = max(x for _, x in D['nose']), min(x for _, x in D['tail']); s.sfx, s.srx = s.nx - .255, s.tx + .11 + g('tail_in', .0)
        s.WINDOW = poly(rounded(D['window'], 6)); w = [(q[0], q[1]) for q in D['window']]; xs = np.linspace(min(a for a, _ in w), max(a for a, _ in w), 60); L = poly(w); zz = np.linspace(.5, 1.5, 501); low = [zz[np.flatnonzero(L(np.full(501, x), zz) < 0).min()] if (L(np.full(501, x), zz) < 0).any() else np.nan for x in xs]; ok = ~np.isnan(low); s._belt = (xs[ok], np.array(low)[ok])
        s.DOOR = poly(rounded(D['door'], 6)); s.lines()
    def belt(s, x): return np.interp(x, *s._belt)

    # ---- the skin
    def side(s, P):
        D = s.D; x, y, z = P[:, 0], P[:, 1], P[:, 2]; k = S((x - s.join_x + s.join_w / 2) / s.join_w); crown = s.CROWN_F(x) * k + s.CROWN_R(x) * (1 - k)
        w = s.PLAN(x) - s._I(np.clip(x, -1.7 * s.AX, 1.5 * s.AX), np.clip(z / crown, .10, 1.26), grid=False)
        for c in D.get('creases', ()):                       # a line along the side: z along x, how far the metal steps in below it (or out, < 0), over how much height, from x to x, its bead
            d = lin(c['z'])(x) - z; (a0, a1), sf = c['x'], c.get('soft', .25); go = S((x - a0) / sf + .5) * S((a1 - x) / sf + .5); w = w - c['step'] * S(d / c.get('edge', .045)) * S((c.get('tall', .30) - d) / .12) * go + c.get('bead', 0) * np.exp(-((d + .010) / .022) ** 2) * go
        q = D.get('scallop')                                   # the side drawn in more and more towards the back, to where the engine breathes in
        if q: d = lin(q['z'])(x) - z; w = w - q['deep'] * S(d / .045) * S((z - lin(q['low'])(x)) / .16) * S((q['from'] - x) / (q['from'] - q['to'])) ** 1.15 * S((x - q['to'] + .010) / .075)
        for ax, r, g, wide, box in D.get('flares', ((s.AX, .43, .010, .055, 0), (-s.AX, .46, .012, .055, 0))):      # fenders that stand out round their wheels; box > 0: blistered on, as wide as that beyond r
            h = np.hypot(x - ax, z - .34); w = w + (g * S((r + box - h) / .060 + .5) * S((z - .15) / .1) if box else g * np.exp(-((h - r) / wide) ** 2) * S((z - .20) / .1))
        return np.abs(y) - w
    def top(s, P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.sqrt(y * y + 1e-5); D = s.D; v0, v1 = D.get('valley', ((.38, .60), (.45, .50)))          # where the valley between the fenders begins, and how wide its slope
        yc = s.RF(x); t = np.clip(a / yc, 0, 1.6); hf = s.HOOD(x) + (s.CROWN_F(x) - s.HOOD(x)) * S((t - v0[0]) / v0[1]) - .30 * np.maximum(a - yc - .02, 0) ** 1.6 - D.get('hood_round', 0) * np.minimum(t, 1) ** 2.2
        yr = s.RR(x); t = np.clip(a / yr, 0, 1.6); hr = s.DECK(x) + (s.CROWN_R(x) - s.DECK(x)) * S((t - v1[0]) / v1[1]) - .32 * np.maximum(a - yr - .02, 0) ** 1.6
        for b in D.get('bulges', ()): x0, x1 = b['x']; q = b['up'] * (np.exp(-((a - lin(b['y'])(x)) / b['w']) ** 2) if not b.get('flat') else S((lin(b['y'])(x) - a) / b['w'] + .5)) * S((x - x0) / b.get('soft', .2) + .5) * S((x1 - x) / b.get('soft', .2) + .5); hf = hf + q; hr = hr + q         # ribs and domes on the hood and the deck
        k = S((x - s.join_x + s.join_w / 2) / s.join_w); return (z - (hf * k + hr * (1 - k))) * .97
    def front(s, P):
        x, z = P[:, 0], P[:, 2]; a = np.sqrt(P[:, 1] ** 2 + 1e-5); f = s.D.get('lip', .022) * S((.225 - z) / .03) * S((z - .12) / .02) * S((s.D['half'] - .24 - a) / .1)
        for g in s.D.get('grooves_f', ()): z0, z1, a0, a1, d = g; f = f - d * S((z - z0) / .012) * S((z1 - z) / .012) * S((a1 - a) / .03) * S((a - a0) / .03 + (a0 <= 0))
        return (x - (s.NOSE(z) + f - s.PLAN_F(a))) * .78
    def rear(s, P):
        x, z = P[:, 0], P[:, 2]; a = A(P); b = 0 * x
        for z0, z1, a0, a1, d in s.D.get('grooves_r', ()): b = b - d * S((z - z0) / .012) * S((z1 - z) / .013) * S((a1 - a) / .04) * S((a - a0) / .03 + (a0 <= 0))          # what is set into the tail: from z to z, from y to y, how deep
        return ((s.TAIL(z) + s.PLAN_R(a) - b) - x) * .93
    def lower(s, P):
        x, z = P[:, 0], P[:, 2]; r = s.D.get('round', (.045, .055, .030)); f = smax(s.side(P), s.top(P), r[0]); f = smax(f, s.front(P), r[1]); f = smax(f, s.rear(P), r[2]); u = s.D.get('under', (.128, .13)); return smax(f, u[0] + u[1] * S((-s.AX - .31 - x) / .55) - z, .025)
    def win_at(s, x, z): h = z - s.D.get('waist', .85); k = s.D.get('lean', (.50, .95)); return s.WIN_Y(x) - k[0] * h - k[1] * h * np.maximum(h, 0)
    def roofline(s, x):          # ahead of its last point the roof goes on down its own slope: held level there, it met the windscreen with a small crease, a step in the pillar's edge seen from the seat
        x0 = s.D['roof'][0][0]; z0, z1 = float(s.ROOF(V([x0]))[0]), float(s.ROOF(V([x0 - .02]))[0]); return s.ROOF(np.minimum(x, x0)) + (z0 - z1) / .02 * np.maximum(x - x0, 0)
    def cabin(s, P):
        D = s.D; x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.sqrt(y * y + 1e-6); b = s.belt(x) - .04 - z; w = s.win_at(x, z) - .8 * (b + np.sqrt(b * b + .012 ** 2)); f = (a - w) * .72; r = z - (s.roofline(x) - D.get('roof_round', .040) * (a / .52) ** 2.4)
        x0, z0, m, c = D['screen']; ws = (x - (x0 - (z - z0) * m - c * (a / .7) ** 2.2)) / np.sqrt(1 + m * m); q = D.get('cab_round', (.070, .030)); f = smax(f, r, q[0]); f = smax(f, ws, q[1])          # the windscreen: x at height z, how far back per metre up, how much it wraps
        if 'hatch' in D: x1, z1, m1, c1, r1 = D['hatch']; f = smax(f, ((x1 + (z - z1) * m1 + c1 * (a / .6) ** 2.2) - x) / np.sqrt(1 + m1 * m1), r1)                                   # a cut-off back: x at height z, how far forward per metre up
        lo, xb = D.get('cab_from', (.74, s.tx + .10)); return np.maximum(np.maximum(f, lo - z), xb - x)
    def skin(s, P): return smin(s.lower(P), s.cabin(P), s.D.get('blend', .030))

    # ---- the cutting lines (negative inside the piece)
    def s_front(s, P): q = s.sfx - P[:, 0]; return A(P) + .55 * .5 * (q + np.sqrt(q * q + 4e-4))
    def s_rear(s, P): q = P[:, 0] - s.srx; return A(P) + .55 * .5 * (q + np.sqrt(q * q + 4e-4))
    def arch_hole(s, P):
        def one(ax, r, R): d = np.hypot(P[:, 0] - ax, P[:, 2] - r); a = np.abs(P[:, 0] - ax); return np.where(P[:, 2] < r, a - R, d - R)
        return np.maximum(np.minimum(one(*s.ARCHES[0]), one(*s.ARCHES[1])), .54 - A(P))
    def dlo(s, P): return np.maximum(s.WINDOW(P[:, 0], P[:, 2]), .36 - A(P))
    def pillar(s, P): x0, z0, m = s.D['pillar']; return P[:, 0] - (x0 - m * (P[:, 2] - z0))                       # between the door's glass and the small one behind it
    def panes(s, P): return np.maximum(np.maximum(s.WINDOW(P[:, 0], P[:, 2]) + s.D.get('frame', .014), .030 - np.abs(s.pillar(P))), .36 - A(P))
    def foot(s, a): return s.D['foot'][0] + s.D['foot'][1] * (a / .6) ** 2                                         # the lower edge of the windscreen
    def hoodend(s, a): return s.D['hood_end'][0] - s.D['hood_end'][1] * (a / .7) ** 2.2
    def on_glass(s, P):                                          # below 0: this is the glasshouse's metal, not the hood's (asked only near the foot of the glass)
        o = P[:, 0] - s.D['screen'][0] - .3; i = np.flatnonzero((P[:, 0] > s.D['screen'][0] - .55) & (P[:, 0] < s.D['screen'][0] + .5))
        if len(i):
            if not hasattr(s, '_steep'):                         # as a distance along the glass: where a flat windscreen meets a flat hood the two skins part slowly, and the glass's black edge, so many cm wide, would climb far up it
                x = np.linspace(s.D['screen'][0] + .15, s.D['screen'][0] - .5, 131); z = np.linspace(.4, 1.3, 451); top = V([z[np.flatnonzero(np.minimum(s.lower(q), s.cabin(q)) < 0).max()] for q in (np.c_[0 * z + v, 0 * z, z] for v in x)]); q = np.c_[x, 0 * x, top]; d = (s.cabin(q) - s.lower(q)) * .7 + .006; j = int(np.argmin(np.abs(d))); j = min(max(j, 8), len(x) - 9)
                s._steep = float(np.clip(1.0 / max(abs(d[j + 8] - d[j - 8]) / np.linalg.norm(q[j + 8] - q[j - 8]), .05), 1, 8))
            o[i] = ((s.cabin(P[i]) - s.lower(P[i])) * .7 + .006) * s._steep
        return o
    def windscreen(s, P):
        x, z, a = P[:, 0], P[:, 2], A(P); t = s.D['screen_top']; edge = a - (s.win_at(np.clip(x, s.D['screen'][0] - 1.6, s.D['screen'][0]), z) - s.D.get('post', .046)); f = smax(edge, z - (t - .030 * (a / .5) ** 2), .05); f = smax(f, s.foot(a) - z, .02); return np.maximum(np.maximum(f, s.on_glass(P)), s.D.get('screen_from', s.D['screen'][0] - .98) - x)
    def cowl(s, P): return np.maximum(np.maximum(P[:, 0] - s.hoodend(A(P)), np.minimum(P[:, 2] - s.foot(A(P)), -s.on_glass(P)) - .009), np.maximum(A(P) - s.D.get('cowl', .64), s.D['screen'][0] - .24 - P[:, 0]))
    def spine(s, P): return np.maximum(s._SP(P[:, 0], P[:, 1]), s.D['spine']['above'] - P[:, 2])                      # one black panel down the back, over the engine: glass first, then louvres
    def backglass(s, P):
        D = s.D
        if 'spine' in D: return np.maximum(np.maximum(s.spine(P) + .016, D['spine']['glass'] - P[:, 0]), D['spine']['above'] - P[:, 2])
        q = D['back']; a = A(P)                                                                                       # q: half width along z (or x), from and to, how round its corners
        t = P[:, 2] if q.get('by', 'x') == 'z' else P[:, 0]; f = smax(a - lin(q['half'])(t), np.maximum(t - q['to'], q['from'] - t), q.get('r', .05)); return np.maximum(np.maximum(f, P[:, 0] - q.get('behind', 0)), q.get('above', .8) - P[:, 2])
    def louvres(s, P): return np.maximum(s.spine(P) + .016, P[:, 0] - s.D['spine']['glass'] + .020)
    def hood_front(s, a): h, k = s.D['hoodline']['front']; return h - (s.PLAN_F(a) if k is None else k * a * a)          # the hood's front edge: bowed, or running round with the nose (None)
    def hoodline(s, P): q = s.D['hoodline']; x, a = P[:, 0], A(P); f = smax(a - lin(q['half'])(x), x - s.hood_front(a), .03); f = smax(f, s.hoodend(a) - x, .02); return np.maximum(f, q.get('above', .45) - P[:, 2])
    def door(s, P): return np.maximum(s.DOOR(P[:, 0], P[:, 2]), .50 - A(P))
    def bumper_f(s, P):
        q = s.D['bumper_f']; a = A(P)
        if 'z' not in q:          # from the hood's own corner, down to the wheel's opening
            y = np.linspace(.15, .9, 151); x = s.hood_front(y); i = int(np.argmax(y >= lin(s.D['hoodline']['half'])(x))); z = np.linspace(.3, 1.1, 801); f = s.skin(np.c_[0 * z + x[i], 0 * z + y[i], z]); zc = float(z[np.flatnonzero(f < 0).max()]); xa = s.AX + .23; za = q.get('arch', .50); t = np.linspace(0, 1, 9); q = s.D['bumper_f'] = {**q, 'in': float(y[i]), 'z': [(xa + (x[i] - xa) * u, za + (zc - za) * (u * (1.7 - .7 * u))) for u in t] + [(s.nx, zc)]}
        l = np.where(a < q['in'], s.hood_front(a) - P[:, 0], P[:, 2] - lin(q['z'])(P[:, 0])); return np.maximum(l, q.get('to', s.AX + .21) - P[:, 0])
    def bumper_r(s, P): q = s.D['bumper_r']; return np.maximum(P[:, 2] - lin(q['z'])(P[:, 0]), P[:, 0] + q.get('to', s.AX + .24))
    def lid(s, P): q = s.D['lid']; x, a = P[:, 0], A(P); f = smax(a - lin(q['half'])(x), x - q['from'] - q.get('bow', .10) * (a / .5) ** 2, .03); return np.maximum(f, q['above'] - P[:, 2])
    def sill(s, P): h = s.D.get('sill', .212); return np.maximum(np.maximum(P[:, 2] - h, np.abs(P[:, 0]) - (s.AX - .26)), .5 - A(P))
    def splitter(s, P): return np.maximum(P[:, 2] - lin(s.D['black_f'])(s.s_front(P)), s.AX + .39 - P[:, 0])
    def black_r(s, P): return np.maximum(P[:, 2] - lin(s.D['black_r'])(s.s_rear(P)), P[:, 0] + s.AX + s.D.get('black_r_to', .33))
    def on_front(s, pts, r=.010, behind=None): f = poly(pts, r); lim = s.AX + .24 if behind is None else behind; return lambda P: np.maximum(f(s.s_front(P), P[:, 2]), lim - P[:, 0])
    def on_rear(s, pts, r=.010, ahead=None): f = poly(pts, r); lim = -s.AX - .24 if ahead is None else ahead; return lambda P: np.maximum(f(s.s_rear(P), P[:, 2]), P[:, 0] - lim)
    def on_side(s, pts, r=.006, out=.52): f = poly(rounded(pts, 4), r); return lambda P: np.maximum(f(P[:, 0], P[:, 2]), out - A(P))
    def on_top(s, pts, r=.006, above=.5): f = poly(rounded(pts, 4), r); return lambda P: np.maximum(f(P[:, 0], A(P)), above - P[:, 2])

    def stripe(s, e):
        if isinstance(e, dict):
            f = poly(rounded(e['side'] if 'side' in e else e['top'], 5), .004); return (lambda P: np.maximum(f(P[:, 0], P[:, 2]), .40 - A(P))) if 'side' in e else (lambda P: np.maximum(f(P[:, 0], A(P)), e.get('above', .8) - P[:, 2]))
        y0, y1, x0, x1, *z = e; return lambda P: np.maximum(np.maximum(y0 - A(P), A(P) - y1), np.maximum(np.maximum(x0 - P[:, 0], P[:, 0] - x1), (z[0] if z else 0) - P[:, 2]))
    def lines(s):
        D = s.D; s.CUTS = {}; R = [('HOLE', s.arch_hole, ['BODY']), ('WSCREEN', s.windscreen, ['BODY'])]
        def add(n, f, among=('BODY',)): R.append((n, f, list(among))); s.CUTS[n] = f
        if 'spine' in D: q = D['spine']['shape']; s._SP = poly(rounded([(x, y) + tuple(r) for x, y, *r in q] + [(x, -y) + tuple(r) for x, y, *r in q[::-1] if y > 0], 5), .012); add('SPINE', s.spine); add('BGLASS', s.backglass, ['SPINE']); add('LOUVRE', s.louvres, ['SPINE'])
        elif 'back' in D: add('BGLASS', s.backglass)
        add('SILL', s.sill); l = D['lamp_f']; s.lamp_f = s.on_front(l['low'] + l['high'][::-1], .004, l.get('behind')); s.LAMP_F = l; add('LAMP_F', s.lamp_f)
        for i, q in enumerate(D.get('lamps_r', ())): add(f'LAMP_R{i}', s.on_rear(q['low'] + q['high'][::-1], q.get('r', .004), q.get('ahead')))
        s.FINE = ['LAMP_F'] + [f'LAMP_R{i}' for i in range(len(D.get('lamps_r', ())))]
        for i, q in enumerate(D.get('mouths', ())): add(f'MOUTH{i}', s.on_front(q['at'], q.get('r', .010), q.get('behind'))); s.FINE.append(f'MOUTH{i}')
        for i, q in enumerate(D.get('grids', ())): add(f'GRID{i}', s.on_rear(q['at'], q.get('r', .010))); s.FINE.append(f'GRID{i}')
        add('BLACK_R', s.black_r)
        s.PIPES = [i for i, (y, z, r) in enumerate(D['pipes']) if not any(poly(q['at'], q.get('r', .010))(np.array([y]), np.array([z]))[0] < 0 for q in D.get('grids', ()))]          # those that leave through the skin itself need a hole of their own
        for i in s.PIPES: y, z, r = D['pipes'][i]; add(f'PIPE{i}', s.on_rear([(y + (r + .013) * np.cos(a), z + (r + .013) * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 41)[:-1]], 0), ['BODY', 'BLACK_R']); s.FINE.append(f'PIPE{i}')
        for i, q in enumerate(D.get('intakes', ())): add(f'INTAKE{i}', s.on_side(q['at'], q.get('r', .006)))
        for i, q in enumerate(D.get('vents', ())): add(f'VENT{i}', s.on_top(q['at'], q.get('r', .006), q.get('above', .5))); s.FINE.append(f'VENT{i}')
        add('SPLIT', s.splitter); add('COWL', s.cowl); R.append(('BAND', s.dlo, ['BODY'])); R.append(('PANE', s.panes, ['BAND'])); s.REGIONS = R
        s.SEAMS = [('HOOD', s.hoodline, ['BODY'])] + ([('LID', s.lid, ['BODY'])] if 'lid' in D else []) + [('DOOR_F', s.door, ['BODY']), ('BUMP_F', s.bumper_f, ['BODY']), ('BUMP_R', s.bumper_r, ['BODY'])]
        s.LINES = []
        for z0, z1, *_ in D.get('grooves_r', ()): s.LINES.append((lambda P: P[:, 2], [z + d for z in (z0, z1) for d in (-.006, 0, .006, .012)], lambda q, a=z0, b=z1: (q[:, 0] < s.tx + .25) & (q[:, 2] > a - .03) & (q[:, 2] < b + .03)))
        for z0, z1, *_ in D.get('grooves_f', ()): s.LINES.append((lambda P: P[:, 2], [z + d for z in (z0, z1) for d in (-.006, 0, .006, .012)], lambda q, a=z0, b=z1: (q[:, 0] > s.nx - .3) & (q[:, 2] > a - .03) & (q[:, 2] < b + .03)))
        for c in D.get('creases', ()):
            f = lin(c['z']); s.LINES.append((lambda P, f=f: P[:, 2] - f(P[:, 0]), (-c.get('edge', .045), -c.get('edge', .045) / 2, 0, .012, .028, .048), lambda q, f=f, c=c: (A(q) > .6) & (q[:, 0] > c['x'][0] - .05) & (q[:, 0] < c['x'][1] + .05) & (np.abs(q[:, 2] - f(q[:, 0])) < .09)))
        for ax, r, g, wide, box in D.get('flares', ()):          # the edge of a blistered fender rises within a few centimetres: rows of points along it, or the light breaks into folds there
            if box: h_ = lambda P, ax=ax, r=r, box=box: np.hypot(P[:, 0] - ax, P[:, 2] - .34) - r - box; s.LINES.append((h_, (-.030, -.018, -.007, .007, .018, .030), lambda q, h_=h_: (A(q) > .5) & (q[:, 2] > .12) & (np.abs(h_(q)) < .07)))
        if D.get('scallop'): f = lin(D['scallop']['z']); c = D['scallop']; s.LINES.append((lambda P: P[:, 2] - f(P[:, 0]), (-.045, -.022, 0, .012), lambda q: (A(q) > .6) & (q[:, 0] > c['to'] - .05) & (q[:, 0] < c['from'] - .1) & (np.abs(q[:, 2] - f(q[:, 0])) < .09)))
        s.BOX = ((s.tx - .24, 0, .09), (s.nx + .16, max(D['half'] + .09, .98), max(z for _, z in D['roof']) + .06))


# ------------------------------------------------------------------ building it
def slab(o, half, bevel, y):
    """A blade that stands free, seen from both sides: outline in (x, z), `half` thick to each side of y."""
    a = plate(o, half, bevel, V([0, y, 0]), V([1.0, 0, 0]), V([0, 0, 1.0])); b = Mesh(a.P * [1, -1, 1] + [0, 2 * y, 0], a.T[:, ::-1], N=a.N * [1, -1, 1]); return join([a, b])


class Coach:
    def __init__(s, book, B, cell=.026):
        s.b, s.B, s.D = book, B, B.D; kit.use(B); s.O, s.H = kit.O, kit.H; s.m = kit.Cut(cell); s.k = s.H.mid(s.m.m); s.F, s.R = s.O.Round(), s.O.Round(True)
    def has(s, t): return t in s.m.tag and (s.m.m.tag == s.m.tag[t]).any()
    def lr(s): return (('L', 1, lambda a: a), ('R', -1, lambda a: a.mirrored()))

    def panels(s):
        O, D = s.O, s.D; st = D.get('stripes'); lid = 'Sabre_Trunk_Lid'
        def panel(name, g, both_=True):
            if not st: return O.steel(s.b, name, g, keep=s.k, both=both_) if both_ else O.steel(s.b, name, g, both=False)
            O.steel(s.b, name, g, keep=s.k, both=both_) if both_ else O.steel(s.b, name, g, both=False); q = g.copy() if g.P[:, 1].mean() > 0 else g.mirrored()
            f_, mt_ = s.b.nodes[name]['parts'][0]; in_ = np.zeros(len(f_.T), bool)          # the rolled edges under a second paint are in that paint too
            for e_ in st: in_ |= (s.B.stripe(e_)(f_.P)[f_.T] < .001).all(1)
            in_ &= s.B.skin(f_.P[f_.T].mean(1)) < -.0004
            if in_.any(): s.b.nodes[name]['parts'][0] = (f_.pick(~in_), mt_); s.b.more(name, f_.pick(in_), 'Sabre_Stripe')
            for i, e_ in enumerate(st):                            # a second paint over the panels, the same metal a hair further out: (from y, to y, from x, to x), or an outline from the side or from above
                w = s.B.stripe(e_)
                if not (w(q.P) < 0).any(): continue
                t = q.copy(); one = [w] if isinstance(e_, dict) else [lambda P, v=v, k=k, sg=sg: sg * ((A(P) if k == 1 else P[:, k]) - v) for v, k, sg in ((e_[0], 1, -1), (e_[1], 1, 1), (e_[2], 0, -1), (e_[3], 0, 1), *(((e_[4], 2, -1),) if len(e_) > 4 else ())) if k != 1 or v > 0]
                for w1 in one: t.fix = np.zeros(len(t.P), bool); kit.cut(t, w1, s.B.skin, 0, snap=.012, where=lambda e: np.abs(w1(e)) < .3)          # each edge of it by itself: a triangle that reaches from one side of a gap to the other shows no change of sign
                t.N = kit.normals(s.B.skin, t.P); c = w(t.P[t.T].mean(1)) < 0
                if c.any(): t = s.H.off(t.pick(c), .0006); s.b.more(name, both(t) if both_ else (t if g.P[:, 1].mean() > 0 else t.mirrored()), 'Sabre_Stripe')
        for nm, tg in (('Body_Shell', 'BODY'), ('Hood', 'HOOD'), ('Trunk_Lid', 'LID'), ('Bumper_Front', 'BUMP_F'), ('Bumper_Rear', 'BUMP_R')):
            if s.has(tg): panel('Sabre_' + nm, s.m[tg])
            else: print('no', tg)
        d = s.m['DOOR_F']; panel('Sabre_Door_Front_L', d, False); panel('Sabre_Door_Front_R', d.mirrored(), False); s.b.add('Sabre_SeamBacks', both(s.H.off(s.m['SEAM'], -.014)), 'Sabre_Void')

    def glass(s):
        O, H, B, m = s.O, s.H, s.B, s.m; b = H.off(m['BAND'], -.0004); s.b.add('Sabre_WindowFrames', both(join([b, hem(m['BAND'], [(.0003, .0008, .5), (.0004, .003, 1), (.0004, .008, 1)])])), 'Sabre_GlossBlack'); i = H.off(m['BAND'], -.0060); s.b.add('Cabin_Frames', both(Mesh(i.P, i.T[:, ::-1], i.tag, -i.N)), 'Sabre_Void')
        p = H.off(m['PANE'], -.0045); f = B.pillar(p.P[p.T].mean(1)) > 0
        for nm, q in (('Front', f), ('Quarter', ~f)):
            for t, _, g in s.lr():
                if q.any(): s.b.add(f'Sabre_Glass_{nm}_{t}', g(p.pick(q)), 'Sabre_Glass')
        kit.pane(s.b, m['WSCREEN'], B.windscreen, 'Windscreen', .030, s.k)
        if s.has('BGLASS'): kit.pane(s.b, m['BGLASS'], B.backglass, 'Back', .022, s.k)

    def spine(s):
        """The black panel over the engine: blades, open to the dark between them."""
        D, O, B, m = s.D, s.O, s.B, s.m
        if 'spine' not in D: return
        q = D['spine']; par = 'Sabre_Trunk_Lid' if 'lid' in D else 'Car_Body'; s.b.add('Sabre_Spine', both(O.moulded(m['SPINE'], .0010, s.k, O.INSET)), q.get('mat', 'Sabre_GlossBlack'), par); opening(s.b, 'Sabre_LouvreHole', m['LOUVRE'], .075, parent=par, keep=s.k, wall='Sabre_Void'); bl = []; x0, pitch, n = q['glass'] - .080, q.get('pitch', .108), q.get('blades', 7); ch = pitch * .74
        for i in range(n):
            x = x0 - pitch * i; ys = np.linspace(0, .6, 300); ins = ys[B._SP(np.full(300, x), ys) < -.017]
            if not len(ins) or B._SP(np.array([x - ch]), np.array([0.]))[0] > -.012: continue
            w = ins.max(); ys = np.linspace(-w, w, 15); P = []; pr = [(0, -.014), (0, -.0035), (-.004, .0005), (-ch, .0015), (-ch - .006, -.001), (-ch - .004, -.006), (-.006, -.018)]
            for y in ys: a, b = (O.on_top(q_, abs(y))[0] * [1, np.sign(y) or 1, 1] for q_ in (x, x - .08)); d = (b - a) / np.linalg.norm(b - a); e = np.cross(d, [0, 1.0, 0]); e = e * np.sign(e[2]); P += [a - d * dx + e * dz for dx, dz in pr]
            k = len(pr); T = [t for i_ in range(14) for j in range(k) for t in ((i_ * k + j, (i_ + 1) * k + j, (i_ + 1) * k + (j + 1) % k), (i_ * k + j, (i_ + 1) * k + (j + 1) % k, i_ * k + (j + 1) % k))]; bl.append(outward(shade(V(P), V(T), 30)))
        if bl: s.b.add('Sabre_Louvres', join(bl), 'Sabre_GrilleBlack', par)

    # ---- lamps
    def bowl(s, rnd, q, z, r, depth, fwd, kind='head'):
        """A round lamp: a mirror bowl with a lens or a bulb in it, looking along fwd. Returns {finish: mesh}."""
        c = rnd(q, z, depth); ax = V([fwd, 0, 0]); o = {}
        o['Sabre_LampChrome'] = facing(turn([(r * .22, -r * .60), (r * .55, -r * .48), (r * .82, -r * .24), (r * .96, 0)], c, ax, 36, 50), ax); o['Sabre_LampBlack'] = facing(turn([(r * .96, 0), (r * 1.0, .003), (r * 1.06, .002), (r * 1.08, -.012)], c, ax, 36, 40), ax)
        lens = turn([(0, -r * .16), (r * .20, -r * .19), (r * .36, -r * .30), (r * .42, -r * .46)], c, ax, 28, 60); o['glow'] = facing(lens, ax); o['Sabre_LampRibs'] = facing(turn([(r * .42, -r * .44), (r * .46, -r * .30), (r * .52, -r * .30), (r * .54, -r * .46)], c, ax, 28, 40), ax); return o
    def lamp_items(s, items, strip, rnd, fwd, names, inner, par):
        """The elements in a lamp: ('bar', what, s from, s to, f from, f to, depth, thick), ('cells', what, [s...], half, f from, f to, depth, thick, lean), ('round', what, s, f, r, depth), ('ribs', s from, s to, f from, f to, depth)."""
        for q in items:
            kind = q[0]
            if kind == 'ribs': _, a, b, f0, f1, d = q; g = {'Sabre_LampRibs': strip.el(a, b, f0, f1, d, .008)}; what = None
            elif kind == 'shelf': _, a, b, f0, f1, d, t = q; g = {'Sabre_LampBlack': strip.el(a, b, f0, f1, d, t)}; what = None
            elif kind == 'bar': _, what, a, b, f0, f1, d, t = q[:8]; g = {'glow': strip.el(a, b, f0, f1, d, t, skew=q[8] if len(q) > 8 else 0)}
            elif kind == 'cells':
                _, what, ss, h, f0, f1, d, t, lean = q; g = {'glow': join([strip.el(a - h, a + h, f0, f1, d, t, 3, lean) for a in ss])}
                if what == 'head': g['Sabre_LampChrome'] = join([strip.el(a - h * 1.28, a + h * 1.28, f0 - .08, f1 + .08, d + .006, t, 3, lean) for a in ss])
            elif kind == 'round': _, what, a, f, r, d = q; g = s.bowl(rnd, a, strip.z(a, f), r, d, fwd)
            elif kind == 'ring': _, what, a, f, r, w, d = q; c = rnd(a, strip.z(a, f), d); g = {'glow': facing(turn([(r - w, -.004), (r - w, .004), (r - w * .5, .006), (r, .004), (r, -.004)], c, (fwd, 0, 0), 40, 40), (fwd, 0, 0))}
            for t, sg, f_ in s.lr():
                for mat, g_ in g.items():
                    if mat == 'glow': nm, mt = names[what]; nm, mt = nm.format(t), mt.format(t); (s.b.add if nm not in s.b.nodes else s.b.more)(nm, f_(g_), mt, *([par] if nm not in s.b.nodes else []))
                    else: s.b.more(inner.format(t), f_(g_), mat)

    def lamps(s):
        O, H, B, D, m = s.O, s.H, s.B, s.D, s.m; q = D['lamp_f']; par = q.get('on', 'Sabre_Bumper_Front'); p = m['LAMP_F']; wall, back = O.bucket(p, q.get('deep', .058), .10); st = Strip(q['low'], q['high']); lens = p.copy(); kit.cut(lens, B.lamp_f, B.skin, -.0035); lens.N = kit.normals(B.skin, lens.P); c = B.lamp_f(lens.P[lens.T].mean(1)) < -.0035
        for t, sg, f in s.lr():
            s.b.add(f'Sabre_Headlamp_{t}', f(H.off(lens.pick(c), -.0004)), 'Sabre_LensClear', par); s.b.more(f'Sabre_Headlamp_{t}', f(join([H.off(lens.pick(~c), .0002), hem(p, O.INSET)])), 'Sabre_GlossBlack'); s.b.add(f'Sabre_Headlamp_{t}_In', f(join([wall, back])), q.get('tub', 'Sabre_LampBlack'), par)
        s.lamp_items(q['items'], st, s.F, 1, {'head': ('Sabre_HeadBeam_{}', 'Sabre_HeadBeam'), 'drl': ('Sabre_DRL_{}', 'Sabre_DRL'), 'turn': ('Sabre_Indicator_F{}', 'Sabre_Indicator_{}')}, 'Sabre_Headlamp_{}_In', par)
        for i, q in enumerate(D['lamps_r']):
            par = q.get('on', 'Sabre_Bumper_Rear'); p = m[f'LAMP_R{i}']; middle = min(a for a, _ in q['low']) <= 0; k = s.k if middle else None; w, bk = O.bucket(p, q.get('deep', .042), .08, k); st = Strip(q['low'], q['high'], True); n = 'Sabre_Taillamp' if not i else f'Sabre_Taillamp{i}'; s.b.add(n, both(H.off(p, -.0012)), q.get('lens', 'Sabre_LensRed'), par); s.b.more(n, both(hem(p, O.INSET, k)), 'Sabre_GlossBlack'); s.b.add(n + '_In', both(join([w, bk])), q.get('tub', 'Sabre_LampBlack'), par)
            names = {'tail': ('Sabre_Tail_{}', 'Sabre_TailLight'), 'stop': ('Sabre_Stop_{}', 'Sabre_BrakeLight'), 'turn': ('Sabre_Indicator_R{}', 'Sabre_Indicator_{}'), 'back': ('Sabre_Reverse_{}', 'Sabre_ReverseLight')}; s.lamp_items(q['items'], st, s.R, -1, names, n + '_In', par)
        x, half, *lift = D['stop_high']; bar = tube([O.on_top(x, abs(y))[0] * [1, 1 if y >= 0 else -1, 1] + V([0, 0, .0005 + (lift[0] if lift else 0)]) for y in np.linspace(-half, half, 9)], .0035, 8); s.b.add('Sabre_StopHigh', bar, 'Sabre_BrakeLight')

    # ---- openings, black parts, details
    def filled(s, name, q, field, rear, par, tag, keep):
        """What stands in an opening: a honeycomb, bars across, upright fins, or nothing."""
        xf = kit.face_x(rear); ys, zs = [a for a, _ in q['at']], [z for _, z in q['at']]; k = q.get('fill', 'mesh'); out = -q.get('back', .040)
        if k == 'mesh': s.b.add(name, net(field, q.get('pitch', (.050, .029)), q.get('bar', .0050), (-max(ys), min(zs) - .02), (max(ys), max(zs) + .02), rear, out=out, deep=.014), 'Sabre_GrilleBlack' if not q.get('bright') else 'Sabre_Chrome', par)
        elif k in ('bars', 'fins'):
            out_ = []; sg = -1 if rear else 1; n = q.get('n', 4); mat = q.get('mat', 'Sabre_GrilleBlack')
            if k == 'bars':
                for z in np.linspace(min(zs), max(zs), n + 2)[1:-1]:
                    y = np.linspace(-max(ys), max(ys), 81); ok = field(np.abs(y), np.full(81, z)) < -.002
                    for run in np.split(np.arange(81), np.flatnonzero(np.diff(ok.astype(int))) + 1):
                        if ok[run[0]] and len(run) > 2: out_.append(tube([(float(xf(abs(y[j]), z)) + sg * (out - .004), y[j], z) for j in run], q.get('bar', .0050), 8))
            else:
                for y in np.linspace(min(ys) if min(ys) > 0 else -max(ys), max(ys), n + 2)[1:-1]:
                    for e in ((1, -1) if min(ys) > 0 else (1,)):
                        z = np.linspace(min(zs), max(zs), 61); ok = z[field(np.full(61, abs(y)), z) < -.002]
                        if len(ok) > 3: zc, zh = (ok.min() + ok.max()) / 2, (ok.max() - ok.min()) / 2 + .004; out_.append(outward(box((float(xf(abs(y), zc)) + sg * (out - .02), y * e, zc), (.030, .0024, zh), .001)))
            if out_: s.b.add(name, join(out_), mat, par)
    def openings(s):
        B, D, m = s.B, s.D, s.m; xf, xr = kit.face_x(), kit.face_x(True); sf = lambda y, z: np.abs(y) + .55 * .5 * ((B.sfx - xf(y, z)) + np.sqrt((B.sfx - xf(y, z)) ** 2 + 4e-4)); sr = lambda y, z: np.abs(y) + .55 * .5 * ((xr(y, z) - B.srx) + np.sqrt((xr(y, z) - B.srx) ** 2 + 4e-4))
        for rear, key, tag, par, sfun in ((False, 'mouths', 'MOUTH', 'Sabre_Bumper_Front', sf), (True, 'grids', 'GRID', 'Sabre_Bumper_Rear', sr)):
            for i, q in enumerate(D.get(key, ())):
                if not s.has(f'{tag}{i}'): print('empty', tag, i); continue
                nm = ('Sabre_Mouth' if not rear else 'Sabre_RearHole') + str(i); keep = s.k if min(a for a, _ in q['at']) <= 0 else None; opening(s.b, nm, m[f'{tag}{i}'], q.get('deep', .10), parent=par, keep=keep); pl = poly(q['at'], q.get('r', .010)); holes = [(y, z, r + .020) for y, z, r in D.get('pipes', ())] if rear else []
                def field(y, z, pl=pl, sfun=sfun, holes=holes):
                    f = pl(sfun(y, z), z)
                    for a, b, r in holes: f = np.maximum(f, r - np.hypot(np.abs(y) - a, z - b))
                    return f
                s.filled(nm + '_Fill', q, field, rear, par, tag, keep)
                if q.get('rim'): g = m[f'{tag}{i}']; s.b.more(nm, both(hem(g, [(.004, .0005, .4), (.005, .004, .9), (.001, .010, 1)], keep)), q['rim'])
        for i, q in enumerate(D.get('intakes', ())):
            g = m[f'INTAKE{i}']; nm = f'Sabre_SideMouth{i}'; opening(s.b, nm, g, q.get('deep', .09), parent=q.get('on', 'Car_Body'), draft=.04); n = q.get('n', 0)
            if n:
                xs, zs = [a[0] for a in q['at']], [a[1] for a in q['at']]; f = poly(rounded(q['at'], 4)); bars = []
                for t in np.linspace(0, 1, n + 2)[1:-1]:
                    if q.get('fill', 'bars') == 'bars': z = min(zs) + (max(zs) - min(zs)) * t; x = np.linspace(min(xs), max(xs), 41); x = x[f(x, np.full(41, z)) < -.002]; L = [s.O.on_side(a, z)[0] for a in (x[:: max(1, len(x) // 6)] if len(x) > 2 else [])]
                    else: x = min(xs) + (max(xs) - min(xs)) * t; z = np.linspace(min(zs), max(zs), 41); z = z[f(np.full(41, x), z) < -.002]; L = [s.O.on_side(x, a)[0] for a in (z[:: max(1, len(z) // 6)] if len(z) > 2 else [])]
                    if len(L) > 1: bars.append(tube([p - V([0, .012, 0]) for p in L], q.get('bar', .0060), 8))
                if bars: s.b.more(nm, both(join(bars)), q.get('mat', 'Sabre_GrilleBlack'))
        for i, q in enumerate(D.get('vents', ())):
            if not s.has(f'VENT{i}'): print('empty vent', i); continue
            g = m[f'VENT{i}']; nm = f'Sabre_{"Hood" if q.get("on", "Sabre_Hood") == "Sabre_Hood" else "Spine"}Vent{i}'; keep = s.k if min(a[1] for a in q['at']) <= 0 else None; opening(s.b, nm, g, q.get('deep', .045), parent=q.get('on', 'Sabre_Hood'), keep=keep); f = poly(rounded(q['at'], 4)); xs = [a[0] for a in q['at']]; ys = [a[1] for a in q['at']]; bl = []
            for x in np.linspace(min(xs), max(xs), q.get('n', 4) + 2)[1:-1]:                            # slats across, leaning back
                y = np.linspace(max(0, min(ys)), max(ys), 41); y = y[f(np.full(41, x), y) < -.003]
                if len(y) < 3: continue
                L = [s.O.on_top(x, a) for a in np.linspace(y.min(), y.max(), 7)]; P = [p + V(o) for p, n in L for o in ((.012, 0, -.020), (-.010, 0, -.003), (-.014, 0, -.006), (.006, 0, -.023))]; T = [t for a in range(6) for j in range(4) for t in ((a * 4 + j, a * 4 + j + 4, a * 4 + (j + 1) % 4 + 4), (a * 4 + j, a * 4 + (j + 1) % 4 + 4, a * 4 + (j + 1) % 4))]; bl.append(outward(shade(V(P), V(T), 30)))
            if bl: s.b.more(nm, both(join(bl)), 'Sabre_SuedeDark')          # (matt: black slats with any shine flash white when the sun stands over the bonnet)

    def trims(s):
        O, H, B, D, m, F, R = s.O, s.H, s.B, s.D, s.m, s.F, s.R; low = lambda tg, out=.004: O.moulded(m[tg], out, s.k); dark = D.get('trim', 'Sabre_BlackPlastic'); half = D['half']
        s.b.add('Sabre_Sills', both(low('SILL')), D.get('sill_mat', dark)); s.b.add('Sabre_LowerFront', both(low('SPLIT')), dark, 'Sabre_Bumper_Front'); s.b.add('Sabre_LowerRear', both(low('BLACK_R')), dark, 'Sabre_Bumper_Rear'); cw = H.off(m['COWL'], -.010); s.b.add('Sabre_Cowl', both(join([cw, hem(cw, [(0, -.004, .6), (.001, -.010, 1)], s.k)])), 'Sabre_BlackPlastic')
        if D.get('splitter'):                                  # a thin shelf that runs out ahead of the nose and round to the wheels: how far out, how high
            out, h = D['splitter']; a = np.linspace(0, half + .02, 40); pr = [(-.040, .004), (.010, .0045), (.0155, .001), (.010, -.0065), (-.040, -.0065)]; P = []
            for q in a: o = np.interp(q, [0, .6 * half, .9 * half, half + .02], [out, out * 1.1, out * .85, .4]); P += [F(q, h + dz, -d * o if d > 0 else -d) for d, dz in pr]
            n = len(pr); T = [t for i in range(len(a) - 1) for j in range(n - 1) for t in ((i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1), (i * n + j, (i + 1) * n + j + 1, i * n + j + 1))]; q = shade(V(P), V(T), 30); q = q if q.N[1::n, 2].mean() > 0 else Mesh(q.P, q.T[:, ::-1], N=-q.N); s.b.more('Sabre_LowerFront', both(q), dark)
        for i, (o, z0) in enumerate(D.get('fogs', ())): s.b.add(f'Sabre_FogLamps{i}' if i else 'Sabre_FogLamps', both(O.pod(F, o, z0, .012)), 'Sabre_FogBeam', 'Sabre_Bumper_Front')
        if not D.get('fogs'): a = V(D['fog_dot']); s.b.add('Sabre_FogLamps', both(facing(turn([(0, .004), (.012, .003), (.017, -.002), (.018, -.012)], F(a[0], a[1], a[2] if len(a) > 2 else -.001), (1, 0, 0), 20, 40), (1, 0, 0))), 'Sabre_FogBeam', 'Sabre_Bumper_Front')
        for i in B.PIPES:
            if s.has(f'PIPE{i}'): opening(s.b, 'Sabre_PipeHole' + str(i), m[f'PIPE{i}'], .12, parent='Sabre_Bumper_Rear', keep=s.k if D['pipes'][i][0] == 0 else None, draft=0)
        for i, (y, z, r) in enumerate(D['pipes']):          # the tailpipes: y, z, radius (y = 0: one in the middle)
            q, _ = O.on_rear(y, z); x = q[0] - D.get('pipe_out', .012)
            for nm, sg in ((('L', 1), ('R', -1)) if y > 0 else (('L', 1),)):
                c0 = (x, y * sg, z); t = turn([(r, .13), (r, .010), (r + .003, -.003), (r + .0065, .003), (r + .008, .012), (r + .008, .15)], c0, (1, 0, 0), 44, 50); c = t.P - V(c0); e = np.hypot(c[:, 1], c[:, 2]); t = t if ((t.N[:, 1:] * c[:, 1:]).sum(1) * np.where(e > r + .003, 1, -1)).sum() > 0 else Mesh(t.P, t.T[:, ::-1], N=-t.N)
                n = f'Sabre_Exhaust{i or ""}_{nm}'; s.b.add(n, t, D.get('pipe_mat', 'Sabre_Satin'), 'Sabre_Bumper_Rear', at=c0); s.b.more(n, facing(turn([(0, .125), (r + .0001, .125)], c0, (1, 0, 0), 28), (-1, 0, 0)), 'Sabre_Void'); col = turn([(r + .0125, .004), (r + .0145, -.002), (r + .0175, .002), (r + .0185, .035)], c0, (1, 0, 0), 44, 50); s.b.more(n, col if col.N[:, 0].mean() < 0 else Mesh(col.P, col.T[:, ::-1], N=-col.N), 'Sabre_BlackPlastic')
        xr = kit.face_x(True); fins = []; u0, u1 = D.get('under', (.128, .13)); xe = B.tx + .06; under = lambda x: np.interp(x, [xe - .1, -B.AX - .41, 1.9], [u0 + u1 * .98, u0 + .020, u0])          # the floor: flat, then rising to the tail
        for y in D.get('fins', (.115, .270, .425)): z1 = u0 + u1 + .055; x0 = float(xr(y, z1)) + .012; o = [(x0 + a_, z_) for a_, z_ in ((.010, z1 - .115), (0, z1 - .10), (.004, z1), (.40, u0 + .07), (.42, u0 + .022))]; fins.append(outward(plate(rounded(o, 3), .0045, .0015, V([0, y - .0022, 0]), V([1.0, 0, 0]), V([0, 0, 1.0]), True)))
        if fins: s.b.add('Sabre_Diffuser', both(join(fins)), dark, 'Sabre_Bumper_Rear')
        f, r = B.AX, -B.AX; Rf, Rr = B.ARCHES[0][2], B.ARCHES[1][2]; xs = np.r_[np.linspace(xe, r - Rr - .02, 9), np.linspace(r - Rr + .01, r + Rr - .01, 12), np.linspace(r + Rr + .03, f - Rf - .03, 10), np.linspace(f - Rf + .01, B.nx - .25, 16)]; P = []
        for x in xs:
            z = under(x); wide = min((.545 if min(abs(x - a_) - R_ for a_, _, R_ in B.ARCHES) < .012 else 9), max([y for y in np.linspace(.2, half + .01, 78) if B.skin(V([[x, y, z + .012]]))[0] < -.012] + [.2])); P += [(x, y * wide, z) for y in (-1, -.5, 0, .5, 1)]
        T = [t for i in range(len(xs) - 1) for j in range(4) for t in ((i * 5 + j, i * 5 + j + 1, i * 5 + j + 6), (i * 5 + j, i * 5 + j + 6, i * 5 + j + 5))]; pan = shade(V(P), V(T), 40); s.b.add('Sabre_Floor', join([facing(pan, (0, 0, -1)), facing(H.off(facing(pan, (0, 0, 1)), .004), (0, 0, 1))]), 'Sabre_Liner')
        q, n = O.on_rear(0, D['plate']); zz = np.cross(n, V([0, 1.0, 0])); zz = zz if zz[2] > 0 else -zz; s.b.add('Sabre_Plate', plate([(-.155, -.052), (.155, -.052), (.155, .052), (-.155, .052)], .003, .001, q + n * .007, V([0, -1.0, 0]), zz, True), 'Sabre_Plate', 'Sabre_Bumper_Rear')
        a, z = D['reflector']
        for t, sg, f_ in s.lr(): s.b.add('Sabre_Reflector_' + t, f_(O.pod(R, [(a, z + .007), (a + .10, z + .007), (a + .10, z - .007), (a + .008, z - .007)], -.0012, .006)), 'Sabre_Reflector', 'Sabre_Bumper_Rear')
        x0, x1, z = D['handle']
        for t, sg, f_ in s.lr():
            a, na = O.on_side(x0, z); b, _ = O.on_side(x1, z); h = tube([a + na * .0005, a * .75 + b * .25 + na * .0065, a * .25 + b * .75 + na * .0065, b + na * .0005], [.0035, .0068, .0068, .0035], 10); s.b.add('Sabre_Handle_F' + t, f_(outward(h)), D.get('handle_mat', 'Sabre_Paint'), 'Sabre_Door_Front_' + t)
        fx, fz, fr = D['fuel']; t = np.linspace(0, 2 * np.pi, 60, endpoint=False); pts = [O.on_side(fx + fr * np.cos(a), fz + fr * .86 * np.sin(a)) for a in t]; s.b.add('Sabre_FuelFlap', tube([(q - n_ * .0008) * [1, -1, 1] for q, n_ in pts], .0017, 6, True), 'Sabre_Void')
        if D.get('bumpers'):                                  # bright bumper bars, on a car of the Sixties
            for rear, pts in D['bumpers']: s.b.add('Sabre_BarRear' if rear else 'Sabre_BarFront', both(tube([(R if rear else F)(a, z, -.012) for a, z in pts], .013, 10)), 'Sabre_Chrome', 'Sabre_Bumper_' + ('Rear' if rear else 'Front'))

    def wing(s):
        """What stands on the tail: ('lip', x, half width, height, how long) grown from the deck, or ('wing', x, z, half width, chord, tilt, stands' y, end plates' height)."""
        for i, w in enumerate(s.D.get('wing', ())):
            par = 'Sabre_Trunk_Lid' if 'lid' in s.D else 'Car_Body'; nm = 'Sabre_Spoiler' + (str(i) if i else ''); mat = w.get('mat', 'Sabre_BlackPlastic'); hw = w['half']; ys = np.linspace(-hw, hw, 41)
            if w['kind'] == 'lip':
                P = []; L, h = w['long'], w['high']; pr = [(L, .0), (L * .5, h * .40), (.004, h), (-.004, h - .003), (-.006, h * .4), (-.004, -.004)]
                for y in ys:
                    e = (1 - .35 * (abs(y) / hw) ** 3) * S((1.02 - abs(y) / hw) / .22); xb = float(s.B.TAIL(w.get('z', s.D['deck'][-2][1])) + s.B.PLAN_R(abs(y))) + w.get('in', .035)
                    for dx, dz in pr: g = s.O.on_top(xb + max(dx, 0), abs(y)); q = g[0] if g[0] is not None else V([xb, y, .8]); P.append((xb + dx, y, q[2] - .002 + dz * e))
                n = len(pr); T = [t for i_ in range(40) for j in range(n) for t in ((i_ * n + j, (i_ + 1) * n + j, (i_ + 1) * n + (j + 1) % n), (i_ * n + j, (i_ + 1) * n + (j + 1) % n, i_ * n + (j + 1) % n))]; e = 40 * n; T += [(0, j, j + 1) for j in range(1, n - 1)] + [(e, e + j + 1, e + j) for j in range(1, n - 1)]; s.b.add(nm, outward(shade(V(P), V(T), 35)), mat, par); continue
            c, t = w['chord'], np.radians(w.get('tilt', 6)); prof = [(0, 0), (.02, .030), (.12, .062), (.35, .080), (.70, .052), (1.0, .010), (1.0, 0), (.70, .012), (.35, .010), (.12, -.012), (.03, -.012)]; P = []          # the leading edge first; its hollow side up: it presses down
            for y in ys:
                bow = w.get('bow', .0) * (abs(y) / hw) ** 2; dr = w.get('drop', 0) * S((abs(y) / hw - .72) / .28)
                for u, v in prof: a, b = -u * c, -v * c; P.append((w['x'] + a * np.cos(t) - b * np.sin(t) * -1 + bow, y, w['z'] + b * np.cos(t) - a * np.sin(t) - dr))
            n = len(prof); T = [q for i_ in range(40) for j in range(n) for q in ((i_ * n + j, (i_ + 1) * n + j, (i_ + 1) * n + (j + 1) % n), (i_ * n + j, (i_ + 1) * n + (j + 1) % n, i_ * n + (j + 1) % n))]; e = 40 * n; T += [(0, j, j + 1) for j in range(1, n - 1)] + [(e, e + j + 1, e + j) for j in range(1, n - 1)]; s.b.add(nm, outward(shade(V(P), V(T), 35)), mat, par)
            for y in w['stands']:                              # each stand: a thin blade from the deck to the wing
                g = s.O.on_top(w['x'] - c * .35, y)[0]; zt = w['z'] - .010 + .35 * c * np.sin(t); o = [(w['x'] - c * .12 + w.get('rake', .05), g[2] - .02), (w['x'] - c * .10, zt), (w['x'] - c * .62, zt + c * .27 * np.sin(t)), (w['x'] - c * .55 + w.get('rake', .05), g[2] - .02)]
                s.b.more(nm, both(slab(rounded(o, 3), .004, .002, y)), w.get('stand_mat', mat))
            if w.get('ends'): h = w['ends']; o = [(w['x'] + .02, w['z'] + .02 - w.get('drop', 0)), (w['x'] + .01, w['z'] - h - w.get('drop', 0)), (w['x'] - c - .02, w['z'] - h - w.get('drop', 0)), (w['x'] - c - .03, w['z'] + .04 + c * np.sin(t) - w.get('drop', 0))]; s.b.more(nm, both(slab(rounded(o, 3), .003, .0015, hw + .002)), mat)

    def extras(s):
        for i, q in enumerate(s.D.get('scoops', ())):           # a box that catches air, laid on the skin: middle, half sizes, on what; its mouth looks forward (or back, face -1)
            c, h, par = V(q['at'], float), V(q['half'], float), q.get('on', 'Car_Body'); fc = q.get('face', 1); r = q.get('r', .02); F = lambda P: smax(rbox(np.stack([P[:, 0] - c[0], np.abs(P[:, 1]) - c[1], P[:, 2] - c[2] - q.get('slope', 0) * (P[:, 0] - c[0])], 1), (0, 0, 0), h, r), -rbox(np.stack([P[:, 0] - c[0] - fc * h[0], np.abs(P[:, 1]) - c[1], P[:, 2] - c[2] - q.get('slope', 0) * (P[:, 0] - c[0]) - .004], 1), (0, 0, 0), (h[0] * .8, h[1] - .012, h[2] - .012), r * .6), .004); F = lambda P, F_=F: smax(F_(P), -(s.B.skin(P) + .012), .002)          # (only what stands on the skin: the rest of a scoop on a roof hung down through the lining)
            up_ = V([0, 0, abs(q.get('slope', 0)) * h[0]]); lo, hi = c - h - .02 - up_, c + h + .02 + up_; lo[1] = -hi[1] if c[1] < h[1] + .001 else lo[1]; g = solid(F, lo, hi, .0055, 12, .002, 1); x = c[0] + fc * h[0] * .25; dk = facing(outward(box((x, c[1], c[2] + q.get('slope', 0) * (x - c[0])), (.004, h[1] - .012, h[2] - .012), .001)), (fc, 0, 0)); on_ = lambda P: -(s.B.skin(P) + .010); dk.fix = np.zeros(len(dk.P), bool); kit.cut(dk, on_, None, 0, snap=.01); dk = dk.pick(on_(dk.P[dk.T].mean(1)) < 0); nm = q.get('name', f'Sabre_Scoop{i}'); two = c[1] > h[1]; s.b.add(nm, both(g) if two else g, q.get('mat', 'Sabre_Paint'), par); s.b.more(nm, both(dk) if two else dk, 'Sabre_Void')
        for i, (pts, r, mat, par) in enumerate(s.D.get('tubes', ())): s.b.add(f'Sabre_Bar{i}', both(tube([V(p, float) for p in pts], r, 10)), mat, par)

    def wheels(s):
        w = s.D['wheels']; f, r = (dict(n=q['n'], dish=q.get('dish', .034), arms=q['arms']) for q in (w, w.get('rear', w))); rf, rr = w['rim']; tf, tr = w['width']; df, dr = w['disc']; kit.wheels(s.b, kit.wheel(s.B.R_F, rf, tf, f, df, True, w.get('face', (None, None))[0]), kit.wheel(s.B.R_R, rr, tr, r, dr, False, w.get('face', (None, None))[1]), True)

    def build(s):
        for f in (s.panels, s.glass, s.spine, s.lamps, s.openings, s.trims, s.wing, s.extras): f()
        kit.wells(s.b, .13); q = s.D['mirror']; kit.mirrors(s.b, q['at'], q['foot'], q.get('half', (.106, .058)), q.get('long', .105), q.get('stalk', .013))
        X = s.D['screen'][0]; a, _ = s.O.on_top(X - .08, 0); b, _ = s.O.on_top(X - .48, 0); c = np.linspace(X + .28, X - .33, 300); f = [x for x in c if s.B.windscreen(V([s.O.on_top(x, 0)[0]]))[0] < 0][0]; ft = s.O.on_top(f, 0)[0]; slope = np.degrees(np.arctan2(s.O.on_top(f - .40, 0)[0][2] - ft[2], .40)); s.foot, s.slope = ft, slope
        W = s.B.windscreen; cs, sn = np.cos(np.radians(slope)), np.sin(np.radians(slope)); y_ = np.linspace(.2, .9, 141); q_ = [s.O.on_top(f - .26, y)[0] for y in y_]; y_ = y_[[q is not None for q in q_]]; q_ = V([q for q in q_ if q is not None]); k_ = min(1.0, y_[W(q_) < 0].max() / .66)
        def wf(y):                                        # how far up the glass from the foot of its middle its lower edge lies at y
            for x in np.linspace(f + .05, f - .5, 180):
                p, _ = s.O.on_top(x, abs(y))
                if p is not None and W(p[None])[0] < 0: return (ft[0] - x) * cs + (p[2] - ft[2]) * sn
            return .1
        at_ = lambda y, c: (y * k_, wf(y * k_) + c); w = s.D.get('wipers', dict(L=(at_(.455, -.070), at_(.430, .032), at_(-.190, .036)), R=(at_(-.050, -.050), at_(-.100, .018), at_(-.440, .038)))); kit.wipers(s.b, (ft[0], ft[2]), slope, tuple((n, *w[n]) for n in ('L', 'R'))); s.wheels(); return s


def materials(D):
    def f(book):
        import looks; looks.materials(book, *D['badge'], D['tyre_text']); M = book.material; p = D['paint']; M('Sabre_Paint', col=p['col'], rough=p.get('rough', .26), metal=p.get('metal', .45), coat=p.get('coat', 1.0), coat_rough=.02); looks.KIT.pop('Sabre_Jamb', None); M('Sabre_Jamb', col=p.get('jamb', '#141416'), rough=.6, kit=True)
        M('Sabre_Rim', col=D['wheels'].get('col', '#5d6066'), rough=D['wheels'].get('rough', .26), metal=D['wheels'].get('metal', .90)); M('Sabre_Caliper', col=D['wheels'].get('caliper', '#8c1410'), rough=.35, metal=.1, kit=True); M('Sabre_Stripe', col=p.get('stripe', '#e8e6df'), rough=.28, metal=.1, coat=1.0, coat_rough=.02); return looks
    return f


def load(name):
    """The body of designs/<name>.py."""
    import importlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))) if os.path.dirname(os.path.abspath(__file__)) not in sys.path else None; m = importlib.import_module('designs.' + name); B = Body(m.D, m.__file__); B.HASH = open(__file__).read().split('class Coach')[0]; return B


if __name__ == '__main__':          # python3 coach.py falcata ../../assets/falcata.glb
    n = sys.argv[1]; b = load(n); kit.use(b); import cabin, importlib; m = importlib.import_module('designs.' + n); kit.main(sys.argv[1:], n + '.glb', materials(b.D), lambda book, cell=.026: Coach(book, b, cell).build(), lambda book: cabin.coach(book, b.D, m))
