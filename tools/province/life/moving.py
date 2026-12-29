"""What drives on the road (province/flow.js): a town bus, a small bus, a truck, two kinds of car, and the people on the two- and three-wheelers of things.py. Plain shapes of the kinds one meets there: no maker,
no company, no livery, no number plate that could be anyone's. Same axes as things.py: x forward, y to the left, z up."""
import math
import numpy as np
from parts import *
import things
import standing as S

GREY = P((.33, .34, .35), .6); TYRE = .5; PLATE = P((.55, .04, .04), .5); RIMS = P((.70, .70, .70), .45); CREAM = P((.88, .86, .80), .45); BLUE = P((.05, .16, .42), .35); BLIND = P((.045, .05, .055), .12)
def ring(x, zt, zb, wt, wb, mid=None):      # one cross cut of a body: its sill, its widest line, its shoulder, its roof
    m = zb + (zt - zb) * .62 if mid is None else mid; m = min(m, zt - .02); return [(x, -wb * .96, zb), (x, -wb, zb + .10), (x, -wb, m), (x, -wt, zt - .05), (x, -wt + .07, zt), (x, 0, zt + .012), (x, wt - .07, zt), (x, wt, zt - .05), (x, wb, m), (x, wb, zb + .10), (x, wb * .96, zb)]
def arch(m, x, R, y0, y1, r):      # the dark gap round the wheel, a ring on the body's side
    for s in (-1, 1):
        a = np.linspace(-.22, math.pi + .22, 17); q = [(x + (R + .005) * math.cos(t), R + (R + .005) * math.sin(t)) for t in a]; Q = [(x + r * math.cos(t), R + r * math.sin(t)) for t in a]
        for k in range(16): m.add([(q[k][0], s * y0, q[k][1]), (q[k + 1][0], s * y0, q[k + 1][1]), (Q[k + 1][0], s * y0, Q[k + 1][1]), (Q[k][0], s * y0, Q[k][1])], [[0, 1, 2, 3] if s > 0 else [3, 2, 1, 0]], DARK)
def face(m, x, w, z, lamp=(.05, .26, .13), grill=(.6, .12)):
    for s in (-1, 1): m.box((x - .03, s * (w - .17), z), lamp, LAMP, .03); m.box((x - .045, s * (w - .04), z - .01), (.06, .05, .10), AMBER, .015)
    m.box((x - .012, 0, z - .01), (.03, *grill), DARK, .02); m.box((x + .012, 0, z - .24), (.01, .34, .11), PLATE, .003)
def tail(m, x, w, z, h=.20):
    for s in (-1, 1): m.box((x + .02, s * (w - .09), z), (.05, .13, h), RED, .02)
    m.box((x - .012, 0, z - .12), (.01, .34, .11), PLATE, .003)

def car(name, L, W, H, R, fx, rx_, hood, cowl, ws, roof0, roof1, back, belt):
    m = Model(name); w = W / 2; f, r = L / 2, -L / 2; zb = .24
    for x in (fx, rx_):
        for s in (-1, 1): m.wheel((x, s * (w - .092), R), R, .20, 'star', RIMS, 24, 5, .06)
        arch(m, x, R, w + .004, w - .10, R + .05)
    m.loft([ring(f, hood - .16, zb + .10, w * .70, w * .78), ring(f - .10, hood - .07, zb, w * .80, w * .92), ring(f - .40, hood - .01, zb, w * .84, w), ring(cowl, belt, zb, w * .88, w), ring(back + .02, belt + .01, zb, w * .88, w), ring(r + .10, belt - .02, zb, w * .84, w * .95), ring(r, belt - .12, zb + .12, w * .74, w * .84)], BODY)
    up = w * .76; m.loft([ring(cowl + .06, belt + .02, belt - .20, up, w * .86), ring(ws, H - .06, belt - .20, up * .93, w * .87, belt + .02), ring(roof0, H, belt - .20, up * .92, w * .87, belt + .02), ring(roof1, H - .02, belt - .20, up * .92, w * .87, belt + .02), ring(back, belt + .04, belt - .20, up * .96, w * .86)], BODY)
    m.sheet([[(x, y * v, z) for y in np.linspace(-1, 1, 7)] for x, z, v in ((cowl + .03, belt + .05, up * .97), ((cowl + ws) / 2 + .05, (belt + H) / 2 + .02, up * .94), (ws + .035, H - .075, up * .88))], GLASS, .02)
    m.sheet([[(x, y * v, z) for y in np.linspace(1, -1, 7)] for x, z, v in ((back - .015, belt + .08, up * .90), ((back + roof1) / 2 - .03, (belt + H) / 2 + .03, up * .88), (roof1 - .035, H - .085, up * .83))], GLASS, .02)
    for s in (-1, 1):
        y0, y1 = w * .87, up * .95; lo, hi = belt + .045, H - .11; mid = (ws + roof1) / 2 - .05
        for a, b in ((cowl - .12, mid + .035), (mid - .035, back + .16)):
            top_a = min(a, ws + .02); top_b = max(b, roof1 + .02); m.sheet([[(x, s * (y0 + (y1 - y0) * t + .008), lo + (hi - lo) * t) for x in np.linspace(a + (top_a - a) * t, b + (top_b - b) * t, 4)] for t in ((0, .5, 1) if s < 0 else (1, .5, 0))], GLASS, .012)
        m.box((cowl - .22, s * (w + .07), belt + .06), (.08, .15, .10), BODY, .03); [m.box((x, s * (w + .004), belt - .10), (.15, .014, .03), DARK, .004) for x in (mid + .16, back + .42)]; m.box((0, s * (w - .01), zb + .06), (L * .52, .03, .08), DARK, .01); [m.box((x, s * (w + .0015), .60), (.012, .004, .52), DARK, .001) for x in (cowl - .10, mid, back + .20)]
    face(m, f + .02, w * .92, hood - .22); tail(m, r - .02, w * .92, belt - .22); m.box((f - .02, 0, zb + .10), (.10, W * .86, .16), GREY, .04); m.box((r + .02, 0, zb + .12), (.10, W * .86, .16), GREY, .04); m.box((0, 0, zb + .02), (L * .84, W * .80, .06), DARK, .02); m.lean = 0; return m
def hatch(): return car('hatch', 3.68, 1.62, 1.50, .285, 1.20, -1.18, .94, .88, .32, .10, -1.28, -1.70, .98)
def jeep(): m = car('jeep', 4.32, 1.78, 1.76, .36, 1.32, -1.32, 1.10, .82, .34, .16, -1.86, -2.08, 1.14); [m.bar((.05, s * .60, 1.80), (-1.75, s * .60, 1.80), .018, DARK, 6) for s in (-1, 1)]; m.lathe((-2.20, .30, .98), [(.36, -.10), (.38, 0), (.36, .10), (0, .11)], DARK, 20, 'x'); return m

def van(name, L, W, H, R, fx, rx_, belt, floor, doors, rack, stripe):      # a small or a big bus: one long box with a sloping face, windows all along
    m = Model(name); w = W / 2; f, r = L / 2, -L / 2; big = H > 2.5; zb = .30 if not big else .42
    for x in (fx, rx_):
        for s in (-1, 1): m.wheel((x, s * (w - .108), R), R, .24, 'disc', RIMS, 26, hub=.11)
        arch(m, x, R, w + .004, w - .12, R + .07)
    nose = .34 if not big else .16
    m.loft([ring(f, belt - .10, zb + .08, w * .86, w * .92, belt * .7), ring(f - .06, belt, zb, w * .92, w * .98, belt * .75), ring(f - nose * .6, belt + (H - belt) * .55, zb, w * .92, w, belt), ring(f - nose * 1.25, H - .05, zb, w * .90, w, belt), ring(f - nose * 1.7, H, zb, w * .91, w, belt), ring(r + .18, H, zb, w * .91, w, belt), ring(r + .03, H - .06, zb, w * .89, w * .99, belt), ring(r, H - .30, zb + .06, w * .86, w * .96, belt)], BODY)
    m.sheet([[(x + .012, y * v, z) for y in np.linspace(-1, 1, 9)] for x, z, v in ((f - .045, belt + .05, w * .86), (f - nose * .6 + .02, belt + (H - belt) * .52, w * .87), (f - nose * 1.18 + .02, H - (.16 if not big else .42), w * .84))], GLASS, .02)
    n = 5 if not big else 7; a0, a1 = f - nose * 1.9, r + .22; lo, hi = belt + .05, H - (.22 if not big else .42); y0, y1 = w * 1.0, w * (.995 - .085 * (hi - belt) / (H - belt)); st = (a0 - a1) / n
    for s in (-1, 1):
        for k in range(n):
            b0, b1 = a0 - k * st - .035, a0 - (k + 1) * st + .035; m.sheet([[(x, s * (y0 + (y1 - y0) * t + .006), lo + (hi - lo) * t) for x in np.linspace(b0, b1, 3)] for t in ((0, 1) if s < 0 else (1, 0))], GLASS if k else BLIND, .012)
        if stripe: m.box(((f + r) / 2 - .05, s * (w + .003), belt - .28), (L * .93, .012, .20), stripe, .003); m.box(((f + r) / 2 - .05, s * (w + .003), belt - .44), (L * .93, .012, .05), AMBER, .002)
        m.box((0, s * (w - .012), zb + .05), (L * .55, .03, .10), DARK, .01); m.tube([(f - .10, s * w, belt + .30), (f + .10, s * (w + .16), belt + .34)], .014, DARK, 5); m.box((f + .10, s * (w + .19), belt + .16), (.05, .17, .34 if big else .22), DARK, .03)
    for x in doors:      # the doors, on the left where people get in
        m.box((x, w + .004, (zb + hi) / 2 + .05), (.74, .012, hi - zb - .04), GREY, .003); m.box((x, w + .011, (belt + hi) / 2 + .02), (.60, .012, hi - belt - .10), GLASS, .003); m.box((x, w + .011, (zb + belt) / 2 + .10), (.60, .012, belt - zb - .30), GLASS if big else BODY, .003); m.bar((x + .30, w + .03, belt - .2), (x + .30, w + .03, belt + .4), .012, CHROME, 5)
    face(m, f + .03, w * .92, belt * .72 if not big else .82, (.05, .28, .17)); tail(m, r - .02, w * .94, belt - .25, .30); m.box((f - .01, 0, zb + .10), (.12, W * .95, .22), GREY, .05); m.box((r + .02, 0, zb + .10), (.10, W * .93, .20), GREY, .04); m.sheet([[(r - .012 + .03 * (z > H - .4), y, z) for y in np.linspace(w * .74, -w * .74, 5)] for z in (belt + .10, H - .36)], GLASS, .014); m.box((0, 0, zb + .02), (L * .9, W * .85, .06), DARK, .02)
    if big: m.box((f - .24, 0, H - .22), (.05, W * .62, .24), BLIND, .01)
    if rack:
        for s in (-1, 1): m.bar((f - 1.0, s * w * .72, H + .14), (r + .3, s * w * .72, H + .14), .016, DARK, 5); [m.bar((x, s * w * .72, H - .02), (x, s * w * .72, H + .14), .012, DARK, 4) for x in np.linspace(f - 1.0, r + .3, 6)]
        for x in np.linspace(f - 1.0, r + .3, 7): m.bar((x, -w * .72, H + .12), (x, w * .72, H + .12), .011, DARK, 4)
        q = np.random.default_rng(4); [m.box((x, y, H + .30), (.55, .42, .34), P(c, .8), .07) for x, y, c in ((-.4, .25, (.42, .30, .20)), (-1.1, -.2, (.10, .22, .42)), (-1.0, .35, (.45, .42, .36)), (.4, -.25, (.30, .08, .08)))]
    m.lean = 0; return m
def microbus(): return van('microbus', 4.72, 1.70, 2.02, .33, 1.50, -1.45, 1.12, .3, (.42,), 1, None)
def bus(): return van('bus', 8.4, 2.32, 2.98, .46, 2.75, -2.15, 1.32, .4, (3.35, -.45), 0, BLUE)

def truck():      # high, painted, a box of boards behind a flat cab
    m = Model('truck'); R = .48; fx, r1 = 2.55, -1.75; w = 1.12
    for x in (fx, r1):
        for s in (-1, 1): m.wheel((x, s * (w - .12), R), R, .27, 'disc', RIMS, 26, hub=.13)
    for s in (-1, 1): m.wheel((r1, s * (w - .42), R), R, .26, 'disc', RIMS, 20, hub=.13)
    m.loft([ring(3.62, 1.55, .62, .98, 1.02, 1.2), ring(3.56, 1.75, .50, 1.0, 1.08, 1.4), ring(3.44, 2.42, .50, 1.0, 1.10, 1.6), ring(3.30, 2.55, .50, 1.0, 1.10, 1.6), ring(2.02, 2.58, .50, 1.0, 1.10, 1.6), ring(1.95, 2.50, .50, .99, 1.08, 1.6)], BODY)
    m.sheet([[(x, y, z) for y in np.linspace(-.94, .94, 7)] for x, z in ((3.585, 1.72), (3.53, 2.05), (3.47, 2.36))], GLASS, .02); face(m, 3.65, 1.02, 1.0, (.06, .26, .20), (1.0, .34)); m.box((3.62, 0, .56), (.16, 2.16, .26), CREAM, .04); arch(m, fx, R, 1.112, .98, R + .09)
    m.box((3.50, 0, 2.66), (.30, 1.8, .22), P((.85, .55, .06), .5), .05); [m.box((3.66, y, 2.66), (.02, .20, .12), P(c, .5), .01) for y, c in ((-.6, (.7, .06, .05)), (-.2, (.05, .30, .14)), (.2, (.05, .16, .45)), (.6, (.7, .06, .05)))]
    for s in (-1, 1):
        m.sheet([[(x, s * (1.105 - .05 * t), 1.68 + .68 * t) for x in np.linspace(3.36 - .02 * t, 2.35, 3)] for t in ((0, 1) if s < 0 else (1, 0))], GLASS, .012); m.tube([(3.50, s * 1.04, 1.9), (3.66, s * 1.24, 1.95)], .016, DARK, 5); m.box((3.66, s * 1.28, 1.80), (.05, .18, .42), DARK, .03); m.box((2.2, s * 1.112, 1.30), (.36, .012, .36), P((.85, .55, .06), .5), .004)
        for k in range(5): m.box((-.98, s * 1.15, 1.20 + .27 * k), (5.55, .05, .25), P((.50, .13, .06), .7) if k in (0, 4) else P((.86, .60, .12), .7) if k == 2 else P((.10, .26, .36), .7), .012)
        for k in range(8): m.box((-3.72 + .785 * k, s * 1.19, 1.72), (.09, .05, 1.40), GREY, .01)
        m.box((-.6, s * .42, .74), (7.0, .10, .20), DARK, .02); m.box((r1, s * (w - .16), 1.03), (1.35, .50, .04), DARK, .01)
    m.box((-.98, 0, 1.04), (5.6, 2.30, .10), GREY, .02); m.box((1.80, 0, 1.78), (.06, 2.30, 1.50), P((.10, .26, .36), .7), .02); m.box((-3.77, 0, 1.70), (.06, 2.30, 1.32), P((.86, .60, .12), .7), .02); m.box((-3.81, 0, 1.70), (.03, 1.2, .5), P((.50, .13, .06), .7), .02)
    m.sheet([[(x, y, 2.40 + (.42 + .07 * math.sin(2.7 * x)) * max(0, 1 - abs(y / 1.16) ** 3) * max(0, 1 - abs((x + .98) / 2.8) ** 8) + .02 * math.sin(7 * x + 5 * y)) for y in np.linspace(-1.15, 1.15, 13)] for x in np.linspace(-3.75, 1.78, 25)], P((.30, .27, .20), .85), .014); tail(m, -3.86, 1.10, .92, .16); m.lean = 0; return m

# ---- people who ride: the hands at the bars, the feet where they rest. at: where the seat is under them
W = dict
RIDE = {
  'moto': W(at=(-.24, .885), hand=(.29, .33, 1.045), elbow=(-.02, .29, 1.02), foot=(-.04, .20, .30), knee=(.13, .23, .80), lean=.09),
  'scoot': W(at=(-.34, .800), hand=(.31, .32, 1.005), elbow=(-.06, .27, .99), foot=(.12, .11, .37), knee=(.10, .13, .82), lean=.04),
  'cycle': W(at=(-.22, .960), hand=(.33, .26, .985), elbow=(.02, .27, 1.10), foot=(-.02, .12, .26), knee=(.10, .12, .69), lean=.16),
  'drive': W(at=(.44, .665), hand=(.75, .28, 1.045), elbow=(.50, .28, .87), foot=(.86, .13, .39), knee=(.80, .17, .76), lean=.02),
  'sit': W(at=(-1.06, .685), hand=(-.80, .10, .86), elbow=(-1.02, .25, .92), foot=(-.62, .11, .38), knee=(-.62, .11, .80), lean=-.02),
}
WHO = {
  'r_man': W(pose='moto', hat='helmet', hatc='#17181b', skin='mid', topc='#8fa3b8', collar=1, legsc='#2f323a', shoes='#231d18'),
  'r_man2': W(pose='moto', hat='helmet', hatc='#8c1d1a', skin='brown', topc='#b9512c', short=1, legsc='#3b4c6e', shoes='#cfcac0'),
  'r_back': W(pose='moto', back=1, hair='curly', hairc='#17120f', skin='mid', topc='#e2ddd0', legsc='#4d4a44', shoes='#4a3a2c'),
  'r_woman': W(pose='scoot', hat='helmet', hatc='#d8d5cf', skin='mid', wide=.93, bust=1, topc='#7a3f8c', legsc='#e4dccb', shoes='#7a5a3a'),
  'r_cyc': W(pose='cycle', hair='short', hairc='#17120f', skin='brown', hat='topi', hatc='#8a3f47', hat2='#e7dcc6', topc='#e8e4d8', legsc='#8b8272', shoes='#2a211b'),
  'r_drv': W(pose='drive', hair='short', hairc='#17120f', skin='brown', moustache='#1c1613', topc='#5c7a5a', short=1, legsc='#4a463f', shoes='#3a2c25'),
  'r_sit': W(pose='sit', hair='short', hairc='#17120f', skin='mid', topc='#dfe3e8', collar=1, legsc='#3a3d46', shoes='#2a211b'),
  'r_sari': W(pose='sit', hair='bun', hairc='#1a1412', skin='mid', wide=.95, bust=1, bindi='#8e1f1c', over='sari', overc='#c2482e', over2='#e0c25a', topc='#8a2a34', legs='skirt', legsc='#c2482e', shoes='#4a3428'),
}
_made = {}
def rider(name):
    if name not in _made:
        o = WHO[name]; q = RIDE[o['pose']]; off = np.array([q['at'][0] + .30, 0, q['at'][1] - .435]); p = lambda k: tuple(np.array(q[k]) - off); hand, elb, foot, knee = p('hand'), p('elbow'), p('foot'), p('knee')
        if o.get('back'): hand, elb = (-.10, .19, .58), (-.26, .26, .70)
        _made[name] = S.Person(name, {**o, 'arms': 'ride', 'ride': (elb, hand, knee, foot, q['lean'])}, (2600, 700, 170), off)
    return _made[name]
class Ridden:      # a thing of things.py with people on it
    def __init__(s, name, make, who): s.name, s.make, s.who, s.lean = name, make, who, 0
    def parts(s): m = s.make(); m.lean = 0; return m, [(rider(n), np.array(at, float), turn) for n, at, turn in s.who]
def two(): return things.motorbike()
ALL = [bus, microbus, truck, hatch, jeep] + [(lambda n=n, k=k, w=w: Ridden(n, k, w)) for n, k, w in (
  ('moto_1', things.motorbike, [('r_man', (0, 0, 0), 0)]), ('moto_2', things.motorbike, [('r_man2', (.06, 0, 0), 0), ('r_back', (-.27, 0, .02), 0)]), ('scoot_1', things.scooter, [('r_woman', (0, 0, 0), 0)]), ('cycle_1', things.bicycle, [('r_cyc', (0, 0, 0), 0)]),
  ('erick_1', things.erick, [('r_drv', (0, 0, 0), 0), ('r_sit', (0, .20, 0), 0), ('r_sari', (0, -.20, 0), 0)]), ('erick_2', things.erick, [('r_drv', (0, 0, 0), 0), ('r_sari', (-1.04, .18, 0), math.pi)]))]
