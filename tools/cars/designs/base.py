"""What a car's page of numbers may leave out: everything here follows from its size (cars/<car>.js) until the page says otherwise. The meaning of each number: coach.py."""
import numpy as np

ARM = {  # wheels: [path (degrees, share of the rim)], half width in and out, how far behind the face, how thick
    'five': dict(n=5, dish=.034, arms=[([(0, .05), (0, .99)], .026, .016, 0, .030)]),
    'five_slim': dict(n=5, dish=.040, arms=[([(0, .05), (0, .99)], .017, .012, 0, .030)]),
    'split5': dict(n=5, dish=.034, arms=[([(-2, .20), (-7, .51), (-13, .79), (-17, .98)], .0135, .0085, 0, .026), ([(2, .20), (7, .51), (13, .79), (17, .98)], .0135, .0085, 0, .026)]),
    'twin5': dict(n=5, dish=.030, arms=[([(-9, .20), (-9, .99)], .0100, .0085, 0, .028), ([(9, .20), (9, .99)], .0100, .0085, 0, .028)]),
    'six': dict(n=6, dish=.030, arms=[([(0, .05), (0, .99)], .021, .015, 0, .032)]),
    'seven': dict(n=7, dish=.034, arms=[([(0, .05), (0, .99)], .015, .010, 0, .028)]),
    'ten': dict(n=10, dish=.026, arms=[([(0, .05), (0, .99)], .0105, .0075, 0, .026)]),
    'turbine': dict(n=9, dish=.030, arms=[([(0, .18), (6, .50), (15, .80), (24, .99)], .0125, .0100, 0, .024)]),
    'mesh': dict(n=10, dish=.038, arms=[([(0, .12), (9, .55), (18, .99)], .0058, .0055, 0, .020), ([(0, .12), (-9, .55), (-18, .99)], .0058, .0055, 0, .020)]),
    'fork7': dict(n=7, dish=.032, arms=[([(0, .05), (0, .55), (-10, .99)], .0110, .0080, 0, .026), ([(0, .05), (0, .55), (10, .99)], .0110, .0080, 0, .026)]),
    'fork6': dict(n=6, dish=.044, arms=[([(0, .05), (0, .45), (-13, .99)], .0135, .0090, 0, .030), ([(0, .05), (0, .45), (13, .99)], .0135, .0090, 0, .030)]),
    'star3': dict(n=3, dish=.024, arms=[([(-14, .15), (-22, .60), (-24, .99)], .0190, .0150, 0, .034), ([(14, .15), (22, .60), (24, .99)], .0190, .0150, 0, .034)]),
    'eight': dict(n=8, dish=.046, arms=[([(0, .05), (0, .99)], .0160, .0125, 0, .034)]),
    'y5': dict(n=5, dish=.028, arms=[([(0, .05), (0, .52), (-19, .98)], .0170, .0100, 0, .030), ([(0, .05), (0, .52), (19, .98)], .0170, .0100, 0, .030)]),
    'blade10': dict(n=5, dish=.030, arms=[([(0, .05), (0, .99)], .0190, .0085, 0, .028), ([(36, .22), (36, .99)], .0065, .0125, .006, .020)]),
    'sweep5': dict(n=5, dish=.034, arms=[([(0, .16), (10, .55), (24, .98)], .0210, .0130, 0, .030), ([(18, .42), (38, .98)], .0060, .0075, .006, .018)])}


def wheels(kind, tyres, discs, **kw):
    """tyres: ((width mm, side %, rim inches) front, rear); discs: their half widths, mm."""
    rim = [t[2] * .0127 for t in tyres]; pick = lambda k, r: {**ARM[k], 'arms': [([(a, q * r) for a, q in p], *w) for p, *w in ARM[k]['arms']]}; k2 = kw.pop('rear', kind); f = pick(kind, rim[0]); d = dict(rim=tuple(rim), width=tuple(t[0] / 1000 for t in tyres), disc=tuple(q / 1000 for q in discs), **f); d['rear'] = pick(k2, rim[1]); d.update(kw)
    if 'dish_' in kw: d['dish'] = d['rear']['dish'] = kw['dish_']
    return d
radius = lambda t: t[2] * .0127 + t[0] * t[1] / 1e5


def door(win, xf, xr, xt=None, low=.24, foot=.0):
    """The door's outline: its front and rear edge at half height, its top hidden behind the dark window band; xt: where its rear edge meets the glass."""
    L = np.array([(q[0], q[1]) for q in win]); xs = np.linspace(L[:, 0].min() + .02, L[:, 0].max() - .02, 80); z = []
    for x in xs:
        c = [L[i, 1] + (x - L[i, 0]) / (L[i - 1, 0] - L[i, 0]) * (L[i - 1, 1] - L[i, 1]) for i in range(len(L)) if (L[i, 0] - x) * (L[i - 1, 0] - x) <= 0 and L[i, 0] != L[i - 1, 0]]; z.append(min(c))
    b = lambda x: float(np.interp(x, xs, z)) + .026; x0 = L[:, 0].max() - .055; xt = xr - .08 if xt is None else xt; zb = b(x0); top = [(x, round(b(x), 4)) for x in np.linspace(x0, xt, 6)]
    return [(xf - .02, low + .06, 1), (xf, .45), (xf - .022, .45 + (zb - .45) * .48), (xf - .09, .45 + (zb - .45) * .82), (*top[0], 1), *top[1:-1], (*top[-1], 1), (xr - .055, .45 + (b(xt) - .45) * .72), (xr - .008, .45 + (b(xt) - .45) * .34), (xr, .42), (xr - .015, low + .022, 1), (0, low), (xf - .10, low + .005)]


def car(**k):
    """D with everything filled in."""
    tyres = k.pop('tyres'); H = k.get('height'); W = k['half']; AX = k['wb'] / 2; N, T = max(x for _, x in k['nose']), min(x for _, x in k['tail']); s = W / .976; wc = k.pop('waisted', .925); cf, cr = k.pop('corner_f', 1.0), k.pop('corner_r', 1.0); wf = k.pop('front_w', .987)
    rf, rr = radius(tyres[0]), radius(tyres[1]); win = k['window']; x_wf = max(q[0] for q in win); bz = min(q[1] for q in win); he = k.get('hood_end', (k['screen'][0] + .155, .215)); hx = N - .225; dk = lambda x: float(np.interp(x, *zip(*sorted(k['deck']))))
    d = dict(tyre=(rf, rr), arch=(.036, .037),
        plan=[(T - .17, .82 * W), (T + .08, .922 * W), (-AX - .275, .985 * W), (-AX, W), (-AX + .32, .992 * W), (-AX + .62, .968 * W), (-.35, (wc + .012) * W), (0, wc * W), (.35, (wc + .003) * W), (AX - .62, (wc + .3 * (wf - wc)) * W), (AX - .32, (wc + .75 * (wf - wc)) * W), (AX, wf * W), (AX + .275, (wf - .012) * W), (N - .43, (wf - .06) * W), (N - .23, .855 * W), (N - .03, .75 * W)],
        ridge_f=[(.6, .75 * W), (1.0, .784 * W), (1.5, .784 * W), (N - .28, .70 * W), (N - .03, .575 * W)], ridge_r=[(T - .1, .66 * W), (T + .45, .75 * W), (-AX, .784 * W), (-.6, .78 * W), (0, .77 * W)], valley=((.30, .62), (.40, .55)),
        plan_f=[(a * s, v * cf) for a, v in ((0, 0), (.15, .010), (.30, .036), (.45, .080), (.58, .136), (.70, .208), (.80, .288), (.88, .380), (.95, .52))], plan_r=[(a * s, v * cr) for a, v in ((0, 0), (.2, .004), (.4, .018), (.6, .050), (.74, .100), (.84, .170), (.91, .27), (.97, .43))],
        waist=bz + .02, lean=(.48, .90), foot=(k['screen'][1] - .003, .022), hood_end=he, blend=.030, door=door(win, k.pop('door_f', AX - rf - .075), k.get('door_x', (-.50, None))[0], k.get('door_x', (0, None))[1]),
        hoodline=dict(half=[(.70, .70 * W), (1.0, .66 * W), (AX, .60 * W), (N - .33, .47 * W), (N - .18, .39 * W)], front=(hx, .55)), bumper_f={'in': .44 * W}, bumper_r=dict(z=[(T - .2, .715), (T + .13, .715), (T + .24, .705), (T + .38, .66), (-AX - .37, .60), (-AX - .27, .565)]),
        lid={'half': [(T - .1, .60 * W), (T + .4, .58 * W), (-AX + .2, .52 * W), (-.9, .49 * W)], 'from': k.get('lid_x', -1.0), 'above': bz - .05}, black_f=[(0, .165), (.80 * s, .165), (.95 * s, .170), (1.2, .165)], black_r=[(0, .36), (.55, .36), (.75, .38), (.95, .42), (1.2, .43)],
        reflector=(.74 * s, .40), fog_dot=(.33, .185), handle=(k.get('door_x', (-.5, 0))[0] + .06, k.get('door_x', (-.5, 0))[0] + .21, bz - .075), fuel=(-AX + .30, bz - .02, .062), fins=(.12, .28, .44), plate=.475, splitter=(.040, .158), mirror=dict(at=(x_wf - .20, W + .040, bz + .150), foot=(x_wf - .12, .815 * s, bz + .045)), stop_high=(-.66, .20), sketch=(205, 60, 50), tank=70)
    pl = []
    for x, v in sorted(d['plan']):          # (on a short car the points of the nose and of the wheel run into each other: one of them is enough)
        if not pl or x - pl[-1][0] > .10: pl.append((x, v))
    d['plan'] = pl
    for q, v in k.items(): d[q] = {**d[q], **v} if isinstance(v, dict) and isinstance(d.get(q), dict) and q not in ('spine', 'back') else v
    return d
