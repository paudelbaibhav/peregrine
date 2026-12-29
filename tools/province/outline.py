"""The big roads' paving as one outline: carriageways, crossings, the ring at Attariya, the mouths of the side streets with their round corners. What bounds it is where kerbs stand;
the holes in it are the middle strips. Writes OUT/outline.pkl: ribbons (rows of the tables), plates (triangles), runs (kerb lines, each with how wide a footpath is behind it), sides (the other roads)."""
from common import *
from tables import ROUND, RING, frame
from corridors import *
from shapely import LineString, Point, Polygon, box
from shapely.ops import unary_union

WIDTH = dict(trunk=7.0, primary=7.0, secondary=6.5, tertiary=5.8, residential=4.6, unclassified=4.4, living_street=4.4, service=4.0, track=2.8, path=1.6, footway=1.6, pedestrian=2.5, cycleway=1.6, steps=1.4, unknown=3.5)
ROW = 2      # a ribbon takes every second row of the table: 4 m

def ribbon(V, i0, i1, a, b):
    """the paving between a and b metres to the right of the middle (arrays), over the rows i0..i1"""
    k = np.arange(i0, i1 + 1, ROW); L, Rr = V['c'][k] + V['r'][k] * a[k][:, None], V['c'][k] + V['r'][k] * b[k][:, None]; return Polygon(np.vstack([L, Rr[::-1]]))
def ways(V, i0, i1):
    g, h = V['g'], V['w'] / 2
    if not V['dual'] or (g[i0:i1 + 1] - h[i0:i1 + 1]).max() < .02: return [ribbon(V, i0, i1, -(g + h), g + h)]
    return [ribbon(V, i0, i1, -(g + h), -(g - h)), ribbon(V, i0, i1, g - h, g + h)]
def big(p, least=2.): return unary_union([Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > least]) for q in shapely.get_parts(p) if q.area > least])
def closing(p, r): return p.buffer(r, quad_segs=6).buffer(-r, quad_segs=6)
def hole(V, s, half):
    """the middle strip left open round s"""
    i, k = [int(np.clip((s + q) / (V['s'][1] - V['s'][0]), 0, len(V['s']) - 1)) for q in (-half, half)]; m = np.arange(i, k + 1); G_ = V['g'][m][:, None]; return Polygon(np.vstack([V['c'][m] - V['r'][m] * G_, (V['c'][m] + V['r'][m] * G_)[::-1]])), i, k

if __name__ == '__main__':
    tb = kept('tables'); S, g = read('seg'); cl, sc, acc, st, sf, fl = (S[k].to_pylist() for k in ('class', 'subclass', 'access_restrictions', 'subtype', 'road_surface', 'road_flags')); nm = name_of(S); frame_ = box(X0, Y0, X1, Y1)
    H, M = tb['highway'], tb['main']
    # ---------- where each road's own regular part begins and ends (rows)
    far = lambda V: np.hypot(*(V['c'] - ROUND).T); cut = {}
    for n, V in tb.items():
        N = len(V['c']); a, b = 0, N - 1; d = far(V)
        if n == 'highway': b = int(np.nonzero(d > 74)[0].max())
        if n in ('north', 'mahendra west', 'mahendra east'): a = int(np.nonzero(d > 66)[0].min())
        if n == 'main': a, b = 3, int(np.nonzero(shapely.distance(LineString(H['c']), shapely.points(V['c'])) > 34)[0].max())
        if n in ('east', 'west'): a = 8
        b -= (b - a) % ROW; cut[n] = [a, b]
    parts = [w for n, V in tb.items() for w in ways(V, *cut[n])]; ribbons = unary_union(parts)
    # ---------- the ring at Attariya: a circle of 9.6 m of paving, and its arms as the map draws them, each running into its road's cut
    ring = Point(ROUND).buffer(RING + 5.0, quad_segs=20).difference(Point(ROUND).buffer(RING - 4.6, quad_segs=20)); arms = []
    near = Point(ROUND).buffer(82)
    for k in np.nonzero(shapely.intersects(g, near))[0]:
        if cl[k] in ('trunk', 'primary'): arms.append(shapely.intersection(g[k], near).buffer(3.9, cap_style='flat'))
    ends = []
    for n, end in (('highway', 1), ('north', 0), ('mahendra west', 0), ('mahendra east', 0)):
        V, i = tb[n], cut[n][end]; o = 1 if end else -1; gg, hw = V['g'][i], V['w'][i] / 2; c, r, t = V['c'][i], V['r'][i], V['t'][i] * o
        for q in ((-1, 1) if V['dual'] else (0,)):
            e0, e1 = (c + r * (q * gg - hw), c + r * (q * gg + hw)) if V['dual'] else (c - r * (gg + hw), c + r * (gg + hw)); m = (e0 + e1) / 2; in_ = c + t * 26 + r * (q * 5.4); f = in_ - m; f /= np.hypot(*f); s_ = np.array([f[1], -f[0]]) * (1 if o > 0 else 1); e2, e3 = in_ - s_ * 4, in_ + s_ * 4
            ends.append(shapely.convex_hull(shapely.MultiPoint([e0, e1, e2, e3])))
    ringplate = closing(unary_union([ring, *arms, *ends]), 2.2).difference(Point(ROUND).buffer(RING - 4.6, quad_segs=20))
    # ---------- Main Road meets the highway: its two sides run on to it, the middle strip of the highway is open there
    b = cut['main'][1]; ext = []; c, r, t = M['c'][b], M['r'][b], M['t'][b]
    for q in (-1, 1):
        a0, a1 = q * M['g'][b] - M['w'][b] / 2, q * M['g'][b] + M['w'][b] / 2; ext.append(Polygon([c + r * a0, c + r * a1, c + r * a1 + t * 46, c + r * a0 + t * 46]))
    sM = LineString(H['c']).project(Point(c + t * 38)); gap, i0, i1 = hole(H, sM, 17); hb = LineString(H['c'][max(0, i0 - 30):i1 + 30]).buffer(H['g'][i0] + H['w'][i0] / 2 + .01, cap_style='flat')
    chowk = closing(unary_union([*[e.intersection(Polygon(hb.exterior).union(LineString(M['c'][b - 10:]).buffer(30))) for e in ext], hb.intersection(Point(H['c'][(i0 + i1) // 2]).buffer(40))]).difference(unary_union([Polygon()])), .01)
    side = LineString(H['c'] - H['r'] * (H['g'] + H['w'] / 2)[:, None])      # nothing of Main Road beyond the highway's far edge
    chowk = shapely.union_all([e.difference(Polygon(np.vstack([(H['c'] - H['r'] * (H['g'] + H['w'] / 2 - .01)[:, None])[i0 - 40:i1 + 40], (H['c'] - H['r'] * 90)[i0 - 40:i1 + 40][::-1]]))) for e in ext] + [gap])
    # Main Road's east end and the highway's south end, where the two sides become one road
    def join(V, i, W, k):
        a = [V['c'][i] - V['r'][i] * (V['g'][i] + V['w'][i] / 2), V['c'][i] + V['r'][i] * (V['g'][i] + V['w'][i] / 2)]; b = [W['c'][k] - W['r'][k] * 2 * W['g'][k], W['c'][k] + W['r'][k] * 2 * W['g'][k]]; return shapely.convex_hull(shapely.MultiPoint(a + b))
    joins = [join(M, cut['main'][0], tb['east'], cut['east'][0]), join(H, cut['highway'][0], tb['west'], cut['west'][0])]
    A = unary_union([ribbons, ringplate, chowk, *joins])
    # ---------- the other roads: which are there, how wide between the houses, what they are made of
    _, B = read('bld'); B = shapely.make_valid(B); tree = shapely.STRtree(B); inside = {n: LineString(V['c'][cut[n][0]:cut[n][1] + 1]).buffer(float((V['g'] + V['w'] / 2).max()) + 1) for n, V in tb.items()}; bigland = unary_union([*inside.values(), near.buffer(-6)]); shapely.prepare(bigland)
    town = shapely.points([[90, -6670], [2000, -6650], [-1042, 5321]]); rng = np.random.default_rng(5); roads, mouths, opens = [], [], []; Aprep = A.buffer(.01); shapely.prepare(Aprep)
    for k in np.nonzero(shapely.intersects(g, frame_))[0]:
        if st[k] != 'road' or cl[k] in ('steps',) or sc[k] in ('sidewalk', 'crosswalk'): continue
        L = shapely.simplify(shapely.intersection(g[k], frame_), .15)
        for q in shapely.get_parts(L):
            if q.geom_type != 'LineString' or q.length < 3: continue
            if cl[k] in ('trunk', 'primary') and shapely.length(shapely.intersection(q, bigland)) > .8 * q.length: continue
            pts = shapely.get_coordinates(q); mid = shapely.get_coordinates(shapely.line_interpolate_point(q, np.arange(4, max(5, q.length - 3), 8.))); idx = tree.query_nearest(shapely.points(mid), max_distance=8, all_matches=False); near_ = np.full(len(mid), 8.); near_[idx[0]] = shapely.distance(shapely.points(mid[idx[0]]), B[idx[1]]); clear = np.percentile(near_, 12)
            c_ = cl[k] or 'unknown'; w = min(WIDTH.get(c_, 3.5), max(2.4 if WIDTH.get(c_, 3.5) > 2.5 else 1.4, 2 * clear - .5)); s_ = [x['value'] for x in sf[k] or []]; d = float(shapely.distance(town, Point(pts.mean(0))).min()); dens = float((near_ < 7.9).mean())
            hard = c_ in ('trunk', 'primary', 'secondary', 'tertiary') or 'paved' in s_ or (c_ in ('residential', 'living_street', 'pedestrian') and rng.random() < np.interp(d, [300, 1500, 3500], [.95, .6, .25]) * (.5 + .5 * dens))
            if 'unpaved' in s_ or 'gravel' in s_ or 'dirt' in s_ or c_ in ('track', 'path'): hard = False
            kind = 1 if hard else 3 if c_ in ('track', 'path', 'footway') else 2      # 1 blacktop, 2 gravel, 3 earth
            if hard and c_ in ('residential', 'living_street', 'pedestrian') and rng.random() < .22: kind = 4      # 4 concrete
            roads.append(dict(p=pts, w=float(w), kind=kind, cls=c_, name=nm[k], bridge=[f['between'] for f in fl[k] or [] if 'is_bridge' in f['values']], id=S['id'][int(k)].as_py()))
            if c_ in ('path', 'footway', 'cycleway'): continue
            # where it runs into a big road: a mouth of blacktop with round corners
            out = shapely.difference(q, Aprep)
            for e in shapely.get_parts(out):
                if e.geom_type != 'LineString' or e.length < .5: continue
                for end in (0, 1):
                    p0 = Point(shapely.get_coordinates(e)[0 if end == 0 else -1]); 
                    if A.distance(p0) > .3: continue
                    m = shapely.get_coordinates(shapely.line_interpolate_point(e, np.array([0, 2, 5, 8.5]) if end == 0 else e.length - np.array([0, 2, 5, 8.5]))); mouths.append((LineString(np.vstack([m[0] + (m[0] - m[1]) / max(.1, np.hypot(*(m[1] - m[0]))) * 1.5, m])) if e.length > 1 else e, w, len(roads) - 1))
                    if not A.intersects(Point(m[0]).buffer(1)): continue
            if cl[k] in ('secondary', 'tertiary', 'trunk', 'primary') or shapely.length(shapely.intersection(q, bigland)) > 14: opens.append((k, q, w))
    print(len(roads), 'other roads', round(sum(np.hypot(*np.diff(x['p'], axis=0).T).sum() for x in roads) / 1e3), 'km;', len(mouths), 'mouths')
    # the middle strips open where a road crosses them or a bigger one comes in
    done = []
    for n in ('highway', 'main'):
        V = tb[n]; C = LineString(V['c'][cut[n][0]:cut[n][1] + 1]); s0 = V['s'][cut[n][0]]
        for k, q, w in opens:
            if q.distance(C) > V['g'].max() + V['w'].max(): continue
            x = shapely.intersection(q, C); s = [C.project(Point(c)) + s0 for c in shapely.get_coordinates(x)] if not x.is_empty else [C.project(Point(q.coords[i])) + s0 for i in (0, -1) if Point(q.coords[i]).distance(C) < V['g'].max() + V['w'].max() / 2 + 1.5]
            for u in s:
                if all(m != n or abs(u - v) > 40 for m, v in done) and s0 + 30 < u < V['s'][cut[n][1]] - 30: done.append((n, u))
    # ... as the photos show it (street/road.json): on the stretches they cover only those that were seen there, each as long as it is
    import facts; halves = {}
    known = [facts.span(tb, a, b) for a, b in ((15900, 18800), (21190, 28310), (28352, 29400), (30944, 31660))]; done = [(n, u) for n, u in done if not any(n == m and tb[n]['s'][i] - 1 < u < tb[n]['s'][j] + 1 for m, i, j in known)]; halves = {(n, u): 7.5 for n, u in done}
    for a, b in facts.J['gaps']: n, i, j = facts.span(tb, a, b); u = float(tb[n]['s'][i] + tb[n]['s'][j]) / 2; done.append((n, u)); halves[n, u] = (b - a) / 2
    holes = [hole(tb[n], u, halves[n, u]) for n, u in done]; print(len(done), 'ways through the middle strips', sorted((n, round(u), round(halves[n, u])) for n, u in done))
    stubs = [L.buffer(w / 2, cap_style='flat') for L, w, _ in mouths]; cuts = unary_union([Point(L.coords[-1]).buffer(w / 2 + .6) for L, w, _ in mouths])
    A2 = unary_union([A, *[h[0] for h in holes], *stubs]); zone = unary_union([Point(L.coords[1]).buffer(w / 2 + 9) for L, w, _ in mouths]); filled = closing(A2, 3.6).difference(A2).intersection(zone); strip = unary_union([ribbon(tb[n], *cut[n], -tb[n]['g'], tb[n]['g']) for n in ('highway', 'main')]).buffer(.05); A3 = big(unary_union([A2, filled.difference(strip), closing(ringplate, 2.2)]).buffer(.02).buffer(-.02), 4.)
    # the ends of the middle strips are round
    A3 = unary_union([Polygon(q.exterior, [r.exterior for h in q.interiors for r in shapely.get_parts(Polygon(h).buffer(-.55).buffer(.55, quad_segs=5)) if r.area > 5]) for q in shapely.get_parts(A3)])
    keep('outline0', dict(A=A3, ribbons=parts, mouths=mouths, roads=roads, cut=cut, done=[(n, u, halves[n, u]) for n, u in done], ringplate=ringplate, chowk=chowk, joins=joins)); print('paving', round(A3.area), 'm2', A3.geom_type, len(shapely.get_parts(A3)), 'holes', sum(len(q.interiors) for q in shapely.get_parts(A3)))
