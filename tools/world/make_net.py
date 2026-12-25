"""Writes the roads built so far (plan.py BUILT) into worlds/bhaktapur/roads.js: the control points of a smooth curve every 5 m, in centimetres."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plan import *
KIND = {'highway': 'highway', 'main': 'main', 'street': 'street', 'alley': 'alley', 'lane': 'lane', 'sand': 'sand', 'dirt': 'dirt'}
def packed(v): v = np.round(np.asarray(v) * 100).astype(int); return ','.join(map(str, np.r_[v[0], np.diff(v)]))
def spans(m): i = np.nonzero(m)[0]; return [] if not len(i) else [[int(a[0]), int(a[-1])] for a in np.split(i, np.nonzero(np.diff(i) > 1)[0] + 1)]
rows = []
def even(r):   # (a closed road's points at one spacing all the way round, so its first and last meet like any others)
    if not r.closed: return r.xy, r.z, getattr(r, 'tun', None), r.deck
    q = np.vstack([r.xy, r.xy[:1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; m = round(s[-1] / 5); t = np.arange(m) * s[-1] / m; f = lambda v: np.interp(t, s, np.r_[v, v[:1]].astype(float)); return np.c_[f(r.xy[:, 0]), f(r.xy[:, 1])], f(r.z), f(r.tun) > .5 if hasattr(r, 'tun') else None, f(r.deck) > .5
for n in BUILT:
    r = NAMES[n]; xy, z, tun, deck = even(r); j = [None if q is None else q[0].name for q in r.J]
    for q in j: assert q in (None, 'today') or BUILT.index(q) < len(BUILT), n
    rows.append('  { name: %s, kind: %s, surf: %s, closed: %s, joins: %s, tunnels: %s, decks: %s,\n    x: [%s],\n    y: [%s],\n    h: [%s] },' % (json.dumps(n), json.dumps(KIND[r.cls]), json.dumps(r.surf), str(r.closed).lower(), json.dumps(j),
        json.dumps(spans(tun) if tun is not None else []), json.dumps(spans(deck)), packed(xy[:, 0]), packed(xy[:, 1]), packed(z)))
out = '// The roads past the first lap, written by tools/world/make_net.py (the plan of them all: tools/world/plan.py). Never edited by hand.\n// x, y, h: a control point every 5 m, the first in centimetres, then the steps from one to the next. joins: what each end runs into ("today": the lap).\nexport const NET_ROADS = [\n' + '\n'.join(rows) + '\n];\n'
open(REPO + '/worlds/bhaktapur/roads.js', 'w').write(out); print(len(out), 'bytes,', len(rows), 'roads')
