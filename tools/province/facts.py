"""What was measured off the photos of the road itself (street/road.json), laid on the rows of the big roads: where the middle strip is open or missing, what grows in it, where the left side has a kerb, posts or trees."""
from common import *
import json, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'street')); import street
J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'street', 'road.json')))
STRIP = dict(default=0, town=1, grass=2, row=3, low=4, garden=5, none=6, thin=7, shrub=8)      # what grows in the middle
EDGE_ = dict(posts=1, trees=2, dirt=4, grass=8, gravel=16)                    # what the side of the road is: bits; 32: somebody looked at it

def rows(tb, s, v=0.):
    """the spot s metres along the lap -> (road, its row, metres to the right of its middle)"""
    x, y, _ = street.at(s, v); best = None
    for n in ('highway', 'main'):
        V = tb[n]; d = np.hypot(*(V['c'] - (x, y)).T); i = int(d.argmin())
        if best is None or d[i] < best[0]: best = (d[i], n, i, float((np.array([x, y]) - V['c'][i]) @ V['r'][i]))
    return best[1:]
def span(tb, a, b):
    """a stretch of the lap as rows of one road, the lower first"""
    n, i, _ = rows(tb, a); m, j, _ = rows(tb, b)
    assert n == m, (a, b, 'lies on two roads: write it as two')
    return n, min(i, j), max(i, j)
def lay(tb):
    """-> dict for the game's head and the arrays per row"""
    at = {n: k for k, n in enumerate(tb)}; strip = {n: np.zeros(len(V['c']), 'u1') for n, V in tb.items()}; left = {n: np.zeros(len(V['c']), 'u1') for n, V in tb.items()}; wide = {n: np.zeros(len(V['c']), 'u1') for n, V in tb.items()}; ds = {n: V['s'][1] - V['s'][0] for n, V in tb.items()}
    for a, b, k in J['strip']: n, i, j = span(tb, a, b); strip[n][i:j + 1] = STRIP[k]
    for a, b, k in J['left']: n, i, j = span(tb, a, b); left[n][i:j + 1] = sum(EDGE_[q] for q in k.split()) | 32
    right = {n: np.zeros(len(V['c']), 'u1') for n, V in tb.items()}
    for a, b, k in J['right']: n, i, j = span(tb, a, b); right[n][i:j + 1] = sum(EDGE_[q] for q in k.split()) | 32
    for a, b, _ in J['edge']: n, i, j = span(tb, a, b); wide[n][i:j + 1] = 1
    spot = lambda s: (lambda n, i, d: [at[n], i])(*rows(tb, s))
    return dict(stripes=[spot(s) for s in J['stripes']], green=[spot(s) for s in J['green']], masts=[spot(s) for s in J['masts']], walls=[(lambda n, i, j: [at[n], i, j])(*span(tb, a, b)) for a, b in J['walls']], rails=[(lambda n, i, j: [at[n], i, j])(*span(tb, a, b)) for a, b in J['rails']], solar=[spot(s) for q in J['solar'] for s in q], lone=[(lambda n, i, d: [at[n], i, round(d, 1)])(*rows(tb, s, v)) for s, v in J['lone']], drums=[[round(float(q), 2) for q in street.at(s, v)[:2]] for s, v in J['drums']], parked=[(lambda q, g, i, j: [q, i, j, g, *r_[3:]])(*(lambda n, i, j: (at[n], r_[2], i, j))(*span(tb, r_[0], r_[1]))) for r_ in J['parked']]), strip, left, wide, right
