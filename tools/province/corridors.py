"""The big roads (OpenStreetMap by way of Overture), each as one line down its middle with its two sides: where the two carriageways lie apart, how wide each is.
Writes OUT/corridors.pkl: name -> table, one row every 2 m: x y h g w  (g: from the middle to the middle of a carriageway; w: a carriageway's width)."""
from common import *
import networkx as nx
from scipy.ndimage import gaussian_filter1d as smooth1, map_coordinates, median_filter, minimum_filter1d, maximum_filter1d

DS = 2.
# name: from, over, to (places near the road, metres), one carriageway's own direction
ROADS = {
    'highway': dict(at=[(-1110, -7822), (75, -6660), (390, -5261), (-1398, 3633), (-1050, 5300)], title='Bhimdatta Panta Highway', dual=True),
    'main': dict(at=[(3318, -7115), (2030, -6680), (93, -6680)], title='Main Road', dual=True),
    'east': dict(at=[(3318, -7115), (5551, -7942), (7300, -8680)], title='Main Road', dual=False),
    'west': dict(at=[(-1110, -7816), (-2403, -8029), (-4003, -8783), (-5150, -9525)], title='Bhansar Road', dual=False),
    'north': dict(at=[(-1035, 5360), (-1075, 6178), (2261, 13132), (1518, 18228), (1649, 18397)], title='Mahakali Highway', dual=False),
    'mahendra west': dict(at=[(-1075, 5331), (-2525, 5241), (-5250, 7010)], title='Mahendra Highway', dual=False),
    'mahendra east': dict(at=[(-1010, 5326), (1636, 5477), (7250, 3110)], title='Mahendra Highway', dual=False),
}
G = kept('ground')
def ground(p): return map_coordinates(G['H'], [(p[..., 1] - G['y0']) / G['step'], (p[..., 0] - G['x0']) / G['step']], order=1, mode='nearest')

def every(line, ds=DS):
    L = shapely.length(line); n = max(2, int(round(L / ds)) + 1); return shapely.get_coordinates(shapely.line_interpolate_point(line, np.linspace(0, L, n)))
def even(p): return every(shapely.LineString(p))
def along(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
def smooth_line(p, sig):
    """smoothed along its length, the two ends held"""
    n = int(4 * sig / DS); a = np.pad(p, ((n, n), (0, 0)), mode='reflect', reflect_type='odd'); return np.column_stack([smooth1(a[:, k], sig / DS) for k in (0, 1)])[n:-n]

if __name__ == '__main__':
    S, g = read('seg'); cl, sc, acc, st = (S[k].to_pylist() for k in ('class', 'subclass', 'access_restrictions', 'subtype'))
    def one(a): return any(x['access_type'] == 'denied' and (x.get('when') or {}).get('heading') == 'backward' for x in a or [])
    D = nx.DiGraph(); big = [k for k in range(len(g)) if st[k] == 'road' and cl[k] in ('trunk', 'primary')]
    for k in big:
        c = [tuple(p) for p in np.round(shapely.get_coordinates(g[k]), 2)]
        for a, b in zip(c, c[1:]):
            d = math.dist(a, b); D.add_edge(a, b, d=d)
            if not one(acc[k]): D.add_edge(b, a, d=d)
            elif not D.has_edge(b, a): D.add_edge(b, a, d=d * 6)      # (against its direction only where the map has a gap)
    N = np.array(D.nodes); tree = shapely.STRtree([shapely.LineString(x) for x in ()]) if 0 else None
    pieces = [(np.array(a), np.array(b)) for k in big for a, b in zip(shapely.get_coordinates(g[k]), shapely.get_coordinates(g[k])[1:])]; A, B = np.array([p[0] for p in pieces]), np.array([p[1] for p in pieces]); ones = np.array([one(acc[k]) for k in big for _ in range(len(shapely.get_coordinates(g[k])) - 1)])
    out = {}
    for name, R in ROADS.items():
        path = []
        for u, v in zip(R['at'], R['at'][1:]):
            a, b = (tuple(N[np.argmin(np.hypot(*(N - q).T))]) for q in (u, v)); q = nx.shortest_path(D, a, b, 'd'); path += q[bool(path):]
        p = even(np.array(path)); n = len(p); t = np.gradient(smooth_line(p, 8), axis=0); t /= np.hypot(*t.T)[:, None]; r = np.column_stack([t[:, 1], -t[:, 0]]); gap = np.full(n, np.nan)
        if R['dual']:      # the other carriageway: what a line to the right meets within 30 m, running the other way
            for i in range(n):
                d1, w0 = B - A, A - p[i]; near = np.nonzero((np.abs(w0) < 400).all(1) & ones)[0]; den = r[i, 0] * d1[near, 1] - r[i, 1] * d1[near, 0]; ok = np.abs(den) > 1e-9
                f = (w0[near, 0] * d1[near, 1] - w0[near, 1] * d1[near, 0])[ok] / den[ok]; u = (w0[near, 0] * r[i, 1] - w0[near, 1] * r[i, 0])[ok] / den[ok]; m = d1[near][ok]; anti = (m @ t[i]) < -.8 * np.hypot(*m.T); L = f[(f > .5) & (f < 30) & (u >= 0) & (u <= 1) & anti]
                if len(L): gap[i] = L.min()
            print(name, 'other side found on', np.isfinite(gap).mean().round(3), 'gap by km', [round(float(np.nanmedian(gap[k:k + 500])), 1) if np.isfinite(gap[k:k + 500]).any() else None for k in range(0, n, 500)])
        out[name] = dict(p=p, gap=gap, **R)
    keep('traced', out); print({k: round(along(v['p'])[-1]) for k, v in out.items()})
