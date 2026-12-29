"""The outline of the paving, cut into kerb lines with what stands behind each, and the paving that is not a plain ribbon as triangles. Also the middle strips' beds. Writes OUT/edges.pkl."""
from common import *
from tables import ROUND, RING
from shapely import LineString, Point, Polygon, box
from shapely.ops import unary_union

MEDIAN, TOWN, WIDE, OPEN = 0, 1, 2, 3
def triangles(poly, cell, base=0):
    """a polygon as triangles of at most about `cell` metres, so that it can follow the land"""
    P, I, seen = [], [], {}
    x0, y0, x1, y1 = poly.bounds; shapely.prepare(poly)
    for i in range(int(x0 // cell), int(x1 // cell) + 1):
        col = poly.intersection(box(i * cell, y0 - 1, (i + 1) * cell, y1 + 1))
        if col.is_empty: continue
        for j in range(int(col.bounds[1] // cell), int(col.bounds[3] // cell) + 1):
            for q in shapely.get_parts(col.intersection(box(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell))):
                if q.geom_type != 'Polygon' or q.area < 1e-3: continue
                for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q)):
                    c = shapely.get_coordinates(t)[:3]
                    if (c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[2, 0] - c[0, 0]) * (c[1, 1] - c[0, 1]) < 0: c = c[::-1]
                    for v in c: k = (round(v[0], 2), round(v[1], 2)); I.append(seen.setdefault(k, len(seen)))
    return np.array(list(seen), 'f8').reshape(-1, 2), np.array(I, 'u4')

if __name__ == '__main__':
    O, tb, homes = kept('outline0'), kept('tables'), kept('homes'); A = O['A']; ribs = unary_union([p.buffer(0) for p in O['ribbons']]).buffer(.012, join_style='mitre'); plate = A.difference(ribs); plate = unary_union([p for p in shapely.get_parts(plate) if p.area > .15])
    PV, PI = triangles(plate, 8.); print('plates', round(plate.area), 'm2', len(PV), 'points', len(PI) // 3, 'triangles')
    # houses as they stand now, for the room behind a kerb
    c, f = homes[:, :2], np.column_stack([np.cos(homes[:, 2]), np.sin(homes[:, 2])]); s = np.column_stack([-f[:, 1], f[:, 0]]); hx, hy = f * homes[:, 4:5] / 2, s * homes[:, 3:4] / 2; HR = shapely.polygons(np.stack([c + hx + hy, c + hx - hy, c - hx - hy, c - hx + hy], 1)); T3 = shapely.STRtree(HR)
    ends = [LineString([np.array(L.coords[-1]) + n * w * .52, np.array(L.coords[-1]) - n * w * .52]) for L, w, _ in O['mouths'] for d in [np.array(L.coords[-1]) - np.array(L.coords[-2])] for n in [np.array([-d[1], d[0]]) / max(1e-6, np.hypot(*d))]]
    for n, V in tb.items():
        a, b = O['cut'][n]
        if n in ('east', 'west', 'north', 'mahendra west', 'mahendra east'): ends.append(LineString([V['c'][b] - V['r'][b] * 8, V['c'][b] + V['r'][b] * 8]))
    ET = shapely.STRtree(ends)
    # which big road a spot belongs to, and how built up it is there
    C = np.vstack([V['c'][O['cut'][n][0]:O['cut'][n][1] + 1:2] for n, V in tb.items()]); NM = np.concatenate([np.full(len(V['c'][O['cut'][n][0]:O['cut'][n][1] + 1:2]), k) for k, (n, V) in enumerate(tb.items())]); BU = np.concatenate([V['built'].max(0)[O['cut'][n][0]:O['cut'][n][1] + 1:2] for n, V in tb.items()]); from scipy.spatial import cKDTree; KD = cKDTree(C); names = list(tb)
    import facts; _, _, LEFT, _, RIGHT = facts.lay(tb); FR = np.concatenate([RIGHT[n][O['cut'][n][0]:O['cut'][n][1] + 1:2] for n in tb]); FL = np.concatenate([LEFT[n][O['cut'][n][0]:O['cut'][n][1] + 1:2] for n in tb]); RT = np.vstack([V['r'][O['cut'][n][0]:O['cut'][n][1] + 1:2] for n, V in tb.items()])
    runs, beds = [], []
    for q in shapely.get_parts(A):
        for kind, ring in [(1, q.exterior)] + [(0, r) for r in q.interiors]:
            p = shapely.get_coordinates(shapely.segmentize(ring, 4.0))[:, :2]
            if (Polygon(p).exterior.is_ccw) != (kind == 1): p = p[::-1]      # the paving lies to the left hand of the way a line runs
            island = kind == 0
            if island: # what is inside it: soil, a little within the kerb
                bed = Polygon(p).buffer(-.16)
                for b in shapely.get_parts(bed):
                    if b.area > .5: beds.append(b)
            mid = (p[:-1] + p[1:]) / 2; i, k = ET.query(shapely.points(mid), predicate='dwithin', distance=.12); op = np.zeros(len(mid), bool); op[i] = True
            if op.all(): continue
            # roll so that it starts after an opening, then cut at the openings
            n = len(mid)
            if op.any(): r0 = int(np.nonzero(op)[0][0]); order = [(r0 + 1 + z) % n for z in range(n)]
            else: order = list(range(n))
            cur = []
            def close(cur, ring_):
                if len(cur) < 2: return
                e = np.array(cur); keep_ = np.r_[True, np.hypot(*np.diff(e, axis=0).T) > .02]; e = e[keep_]
                if len(e) < 2 or np.hypot(*np.diff(e, axis=0).T).sum() < .8: return
                t = np.gradient(e, axis=0) if not ring_ else (np.roll(e, -1, 0) - np.roll(e, 1, 0)); t /= np.maximum(1e-9, np.hypot(*t.T))[:, None]; out = np.column_stack([t[:, 1], -t[:, 0]]); d, j = KD.query(e); nm, bu = NM[j], BU[j]; near = np.hypot(*(e - ROUND).T) < 95
                kd = np.full(len(e), OPEN); town = np.isin(nm, [names.index('main')]) | (np.isin(nm, [names.index('highway')]) & (bu > .22)) | near; kd[town] = TOWN; kd[(nm == names.index('highway')) & ~town] = WIDE
                on = ((e - C[j]) * RT[j]).sum(1) > 0; bare = (np.where(on, FL[j], FR[j]) & 28 > 0) & (d < 30); kd[bare] = OPEN      # (no kerb there: dirt, gravel or grass up to the blacktop)
                room = np.full(len(e), 9.); rays = shapely.linestrings(np.stack([e + out * .1, e + out * 9], 1)); i, k = T3.query(rays, predicate='intersects'); np.minimum.at(room, i, shapely.distance(shapely.points(e[i]), HR[k]))
                from scipy.ndimage import minimum_filter1d, uniform_filter1d
                w = np.clip(room - .12, .9, np.where(kd == TOWN, 2.6, np.where(kd == WIDE, 2.2, 1.6))); w = uniform_filter1d(minimum_filter1d(w, 3), 3); runs.append(dict(p=e, out=out, w=w, kind=np.zeros(len(e), int) if island else kd, ring=ring_, island=island))
            for z in order:
                if op[z]: close(cur, False); cur = []; continue
                if not cur: cur = [p[z]]
                cur.append(p[(z + 1)])
            close(cur[:-1] if not op.any() else cur, not op.any())
    bv, bi, at = [], [], 0
    for b in beds:
        v, i = triangles(b, 8.); bv.append(v); bi.append(i + at); at += len(v)
    print('kerb lines', len(runs), round(sum(np.hypot(*np.diff(r['p'], axis=0).T).sum() for r in runs) / 1e3, 1), 'km, points', sum(len(r['p']) for r in runs), 'beds', len(beds), at)
    keep('edges', dict(plate=(PV, PI), beds=(np.vstack(bv), np.concatenate(bi)), runs=runs))
