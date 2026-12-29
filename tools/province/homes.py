"""The houses: every outline as a rectangle that stands clear of the roads, which side looks at the street, how many floors, what kind of house. Writes OUT/homes.pkl."""
from common import *
from corridors import *
from shapely import LineString, Point, Polygon

SHED, HUT, SHOP, HOME, OFFICE, HALL, FRAME, SCHOOL, FARM = range(9)
if __name__ == '__main__':
    O, tb = kept('outline0'), kept('tables'); S, B = read('bld'); hs = np.load(os.environ.get('HEIGHTS', '/home/user/w/data/h.npy')); B = shapely.make_valid(B); B = np.array([max(shapely.get_parts(b), key=shapely.area) for b in B]); N = len(B)
    H, seen = np.full(N, np.nan), np.zeros(N); H[hs[:, 0].astype(int)] = hs[:, 1]; seen[hs[:, 0].astype(int)] = hs[:, 2]
    mrr = shapely.minimum_rotated_rectangle(B); q = np.stack([shapely.get_coordinates(m)[:4] if m.geom_type == 'Polygon' else np.zeros((4, 2)) for m in mrr]); a, b = q[:, 1] - q[:, 0], q[:, 2] - q[:, 1]; la, lb = np.hypot(*a.T), np.hypot(*b.T); C = q.mean(1); area = shapely.area(B)
    ok = (la > 1.8) & (lb > 1.8) & (area > 9) & (C[:, 0] > X0) & (C[:, 0] < X1) & (C[:, 1] > Y0) & (C[:, 1] < Y1); fillr = area / np.maximum(1, la * lb); print('outlines', N, 'on this land', int(ok.sum()), 'smaller than 9 m2 or outside', int((~ok).sum()))
    # the roads it could look at: the kerb of the big ones, the middle of the others
    A = O['A']; bounds = shapely.boundary(A); roads = [r for r in O['roads'] if r['cls'] not in ('path', 'footway', 'steps', 'cycleway')]; L = np.array([LineString(r['p']) for r in roads]); half = np.array([r['w'] / 2 for r in roads]); t2 = shapely.STRtree(L)
    ux, uy = a / np.maximum(la, 1e-6)[:, None], b / np.maximum(lb, 1e-6)[:, None]
    land = {}; LU, lg = read('land_use'); lc = LU['class'].to_pylist(); sch = shapely.STRtree(lg_s := np.array([g for g, c in zip(lg, lc) if c in ('school', 'college', 'hospital', 'education')])); ind = shapely.STRtree(lg_i := np.array([g for g, c in zip(lg, lc) if c in ('industrial', 'works')]))
    out = []; rng = np.random.default_rng(11); moved = dropped = cutdown = 0; Ab = shapely.simplify(A, .3); shapely.prepare(Ab); parts = shapely.get_parts(shapely.segmentize(bounds, 60)); segs = np.array([LineString(c[i:i + 9]) for p in parts for c in [shapely.get_coordinates(p)] for i in range(0, len(c) - 1, 8)]); t3 = shapely.STRtree(segs)
    ids = np.nonzero(ok)[0]; P = shapely.points(C[ids]); n1 = np.full(N, -1); d1 = np.full(N, 1e9); i, k = t2.query_nearest(P, max_distance=120, all_matches=False); n1[ids[i]] = k; d1[ids[i]] = shapely.distance(P[i], L[k]) - half[k]
    n2 = np.full(N, -1); d2 = np.full(N, 1e9); i, k = t3.query_nearest(P, max_distance=90, all_matches=False); n2[ids[i]] = k; d2[ids[i]] = shapely.distance(P[i], segs[k])
    inS = np.zeros(N, bool); i, k = sch.query(P, predicate='within'); inS[ids[i]] = True; inI = np.zeros(N, bool); i, k = ind.query(P, predicate='within'); inI[ids[i]] = True
    dens_t = shapely.STRtree(P); dens = np.zeros(N); i, k = dens_t.query(shapely.buffer(P, 90, quad_segs=3), predicate='intersects'); dens[ids] = np.bincount(i, minlength=len(ids))      # houses within 90 m
    main = shapely.union_all([LineString(tb[n]['c']) for n in ('main',)]); hw = LineString(tb['highway']['c']); dm, dh = shapely.distance(main, shapely.points(C)), shapely.distance(hw, shapely.points(C)); att = np.hypot(*(C - [-1042, 5321]).T); mid = np.minimum(np.hypot(*(C - [90, -6670]).T), np.hypot(*(C - [1800, -6650]).T))
    # a house with nothing between it and a big road looks at that road, whatever lane runs beside it
    cand = ids[(d2[ids] < 34) & (d2[ids] >= d1[ids] + 6)]; pc = shapely.points(C[cand]); ray = shapely.shortest_line(pc, segs[n2[cand]]); i, k = shapely.STRtree(B).query(ray, predicate='intersects'); m = (k != cand[i]) & (area[k] > 14); shut = np.bincount(i[m], minlength=len(cand)) > 0; open_ = np.zeros(N, bool); open_[cand[~shut]] = True; print('turned to the big road', int(open_.sum()))
    for e in ids:
        big = d2[e] < 45 and d2[e] < d1[e] + 6 or open_[e]; line = segs[n2[e]] if big else L[n1[e]] if n1[e] >= 0 else None; clear = .0 if big else (half[n1[e]] if n1[e] >= 0 else 0); c = C[e].copy(); dx, dy = la[e], lb[e]
        if line is None: f, W, D = (-uy[e], dx, dy) if dx >= dy else (ux[e], dy, dx); dist = 99.
        else:
            z = shapely.get_coordinates(line.interpolate(line.project(Point(c))))[0]; v = z - c; dist = float(np.hypot(*v)); v = v / max(dist, 1e-6); s = [(ux[e], dy, dx), (-ux[e], dy, dx), (uy[e], dx, dy), (-uy[e], dx, dy)]
            f, W, D = max(s, key=lambda x: x[0] @ v + (.12 if x[1] >= x[2] else 0) - (.0))
        if W * D > 2600 and fillr[e] < .85 or max(W, D) > 110: dropped += 1; continue      # (a whole yard drawn as one house)
        # it stands clear of the paving and of its footpath: moved straight back, and cut where moving is not enough
        need = 1.55 if big and dist < 40 else .35; ff = c + f * D / 2; sd = np.array([-f[1], f[0]]); probe = np.array([ff + sd * W * u for u in (-.5, -.25, 0, .25, .5)]); 
        if line is not None and dist < 60:
            pp = shapely.points(probe); gap = (np.where(shapely.contains(Ab, pp), -1, 1) * shapely.distance(line, pp)).min() if big else shapely.distance(line, pp).min() - clear
            if gap < need:
                back = min(need - gap, 6.); take = min(back, max(0, D - 4.5) * .6); c = c - f * (back - take / 2); D = D - take; moved += 1; cutdown += take > .3
                if back >= 6 or shapely.contains(Ab, Point(c)): dropped += 1; continue
        # no side street through it either
        rect = Polygon([c + f * D / 2 * i + sd * W / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]); hit = t2.query(rect, predicate='intersects')
        if len(hit) or shapely.intersects(Ab, rect):
            for _ in range(3): W, D = W * .8, D * .8; rect = shapely.affinity.scale(rect, .8, .8) if 0 else Polygon([c + f * D / 2 * i + sd * W / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
            if len(t2.query(rect, predicate='intersects')) or shapely.intersects(Ab, rect) or min(W, D) < 2.6: dropped += 1; continue
            cutdown += 1
        h, r = H[e], rng.random(); est = 1 if not np.isfinite(h) or seen[e] < .25 else max(1, int(round(h * 1.15 / 3.1))); near = min(dm[e], dh[e]); front = big and dist < 26 + D / 2; ar = W * D; city = np.interp(mid[e], [400, 1800, 3500], [1, .7, .15]); city = max(city, .55 * np.interp(att[e], [250, 900], [1, 0]))
        fl = est
        if inI[e] or ar > 420 and est < 3: kind, fl = HALL, min(est, 2)
        elif inS[e] and ar > 60: kind, fl = SCHOOL, max(1, min(3, est + (r < .5)))
        elif ar < 22: kind, fl = SHED, 1
        elif front and dens[e] > 16 and W > 3:
            fl = max(min(est, 4), 1 + int(rng.random() < .52 + .36 * city) + int(rng.random() < .10 + .40 * city) + int(ar > 70 and rng.random() < .24 * city)); kind = SHOP
            if fl >= 4 and W > 7 and rng.random() < .40 or ar > 220 and rng.random() < .10 + .15 * city: kind, fl = OFFICE, max(fl, 3 + int(rng.random() < .5))
            if W < 4.2 or D < 4: fl = min(fl, 2)
        elif dens[e] > 34 or city > .5: fl = max(est, 1 + int(rng.random() < .35 + .4 * city) + int(ar > 60 and rng.random() < .35 * city)); kind = HOME
        else: kind = HOME if est >= 2 or (ar > 55 and rng.random() < .4) else HUT; fl = est if kind == HOME else 1
        if kind == HOME and rng.random() < .045 and ar > 45: kind, fl = FRAME, max(2, min(3, fl))
        if ar < 40: fl = min(fl, 2)
        out.append((c[0], c[1], math.atan2(f[1], f[0]), W, D, min(6, fl), kind, dist - D / 2, front, dens[e]))
    out = np.array(out); print('houses', len(out), 'moved back', moved, 'made smaller', cutdown, 'left out', dropped); k, n = np.unique(out[:, 6], return_counts=True); print(dict(zip(k, n))); f = out[out[:, 8] > 0]; print('front rows', len(f), 'floors', np.bincount(f[:, 5].astype(int))); keep('homes', out)
