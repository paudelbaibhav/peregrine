"""Writes the roads built so far (plan.py BUILT) into worlds/bhaktapur/roads.js: the control points of a smooth curve every 5 m, in centimetres."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plan import *
KIND = {'highway': 'highway', 'main': 'main', 'street': 'street', 'alley': 'alley', 'lane': 'lane', 'sand': 'sand', 'dirt': 'dirt', 'track': 'track'}
def packed(v): v = np.round(np.asarray(v) * 100).astype(int); return ','.join(map(str, np.r_[v[0], np.diff(v)]))
def spans(m): i = np.nonzero(m)[0]; return [] if not len(i) else [[int(a[0]), int(a[-1])] for a in np.split(i, np.nonzero(np.diff(i) > 1)[0] + 1)]
rows = []
def extra(n, xy):   # stops: points where a row of stalls stands; open: no row of concrete blocks but at a real drop
    q = [int(np.hypot(xy[:, 0] - x, xy[:, 1] - y).argmin()) for x, y in STOPS.get(n, [])]; return (' stops: %s,' % q if q else '') + (' open: true,' if n in TEAWAY else '')
def even(r):   # (a closed road's points at one spacing all the way round, so its first and last meet like any others)
    if not r.closed: return r.xy, r.z, getattr(r, 'tun', None), r.deck
    q = np.vstack([r.xy, r.xy[:1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; m = round(s[-1] / 5); t = np.arange(m) * s[-1] / m; f = lambda v: np.interp(t, s, np.r_[v, v[:1]].astype(float)); return np.c_[f(r.xy[:, 0]), f(r.xy[:, 1])], f(r.z), f(r.tun) > .5 if hasattr(r, 'tun') else None, f(r.deck) > .5
for n in BUILT:
    r = NAMES[n]; xy, z, tun, deck = even(r); j = [None if q is None else q[0].name for q in r.J]
    for q in j: assert q in (None, 'today') or BUILT.index(q) < len(BUILT), n
    rows.append('  { name: %s, kind: %s, surf: %s, closed: %s, joins: %s, tunnels: %s, decks: %s,%s\n    x: [%s],\n    y: [%s],\n    h: [%s] },' % (json.dumps(n), json.dumps(KIND[r.cls]), json.dumps(r.surf), str(r.closed).lower(), json.dumps(j),
        json.dumps(spans(tun) if tun is not None else []), json.dumps([[*q, w] for q, w in zip(spans(deck), LOOKS.get(n, []) + ['pillars'] * 9)]), extra(n, xy), packed(xy[:, 0]), packed(xy[:, 1]), packed(z)))
out = '// The roads past the first lap, written by tools/world/make_net.py (the plan of them all: tools/world/plan.py). Never edited by hand.\n// x, y, h: a control point every 5 m, the first in centimetres, then the steps from one to the next. joins: what each end runs into ("today": the lap).\nexport const NET_ROADS = [\n' + '\n'.join(rows) + '\n];\n'
def river(name, L, z, half, reach, dx, dy, v, green):   # a point every 10 m: x, y, the water's level, half its bed
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(L[:, :2], axis=0).T))]; t = np.arange(0, s[-1], 10.); f = lambda q: np.interp(t, s, np.broadcast_to(np.asarray(q, float), s.shape)); I = (np.abs(f(L[:, 0]) - 350) < 2500) & (np.abs(f(L[:, 1])) < 2260)
    return '  { name: %s, reach: %g, across: %g, speed: %g, green: %g,\n    x: [%s],\n    y: [%s],\n    z: [%s],\n    half: [%s] },' % (json.dumps(name), reach, dx, v, green, *[packed(f(q)[I]) for q in (L[:, 0], L[:, 1], z, half)])
RIV = [river('Karnali', KAR, KW, 70, 96, 4, 10, 1.5, 1), river('khola', KHOLA, KHOLAz, KHOLAw, 16, 1.6, 3, 1.3, .25),
       river('jhulunge khola', GO, GOz, 8, 20, 1.6, 3, 1.6, .7), river('jharana', UP, UPz, 5, 13, 1.3, 3, 1.4, .3), river('baluwa khola', BALU, BALUz, 3.6, 10, 1, 3, .8, .1)]
out += '// the rivers of the wide land (rivers.js), a point every 10 m: x, y, the level of the water, half the width of the bed; reach: how far out the water is drawn (the land cuts it off)\nexport const RIVERS = [\n' + '\n'.join(RIV) + '\n];\n'
out += '// the dry north and the gorge: the cliffs (cliffs.js) and the road behind the water, see plan.py\nexport const CLIFFS = ' + json.dumps(CLIFFS) + ';\nexport const FALLS = ' + json.dumps(FALLS) + ';\n'
# the bed's level by x alone, near enough for the paint (a cubic), and its line, a point every 60 m or so
_q = WASH[(WASH[:, 0] > -160) & (WASH[:, 1] < 2200)]; fit = np.polyfit(_q[:, 0] / 1000, _q[:, 2], 4)[::-1]; print('wash fit off by', np.abs(np.polyval(fit[::-1], _q[:, 0] / 1000) - _q[:, 2]).max().round(2))
out += '// the dry north (drynorth.js): fit: the level of its wide bed by x (km), a0 + a1 x + ...; bed: its middle, level and half width; village: along which road, from m to m\nexport const DRY = ' + json.dumps(dict(fit=[round(float(v), 3) for v in fit], bed=[[round(float(v), 1) for v in q] for q in WASH[::18]], village=['Baluwa road', 1500, 1850])) + ';\n'
out += '// the wild land south of the river: see plan.py\nexport const WILD = ' + json.dumps(WILD) + ';\n'
open(REPO + '/worlds/bhaktapur/roads.js', 'w').write(out); print(len(out), 'bytes,', len(rows), 'roads')
