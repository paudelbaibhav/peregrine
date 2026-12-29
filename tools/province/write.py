"""Everything of the province that the game reads, in two files of plain numbers: worlds/sudurpashchim/land.bin (land, roads, water, cover) and homes.bin (the houses, by squares of 256 m)."""
from common import *
import json
import rasterio
from rasterio.features import rasterize
from scipy.ndimage import distance_transform_edt, gaussian_filter
from ground import sample

GRASS, CROP, WOOD, BUILT, WATER, SAND, WET, SCRUB, YARD = range(9)
SHED, HUT, SHOP, HOME, OFFICE, HALL, FRAME, SCHOOL = range(8); HERE = os.path.dirname(os.path.abspath(__file__))
def wall(c):      # the light a wall sent back in a photo, against its sky -> the paint of kit.js, where 1.42 is white
    t = np.asarray(c) / .40; m = t.mean(); t = m + (t - m) * 1.4; return np.clip(1.42 * np.clip(t, .05, 1.02), .12, 1.44)
def q(a, unit): return np.round(np.asarray(a) / unit).astype('i4')
def delta(a): a = np.asarray(a); return np.diff(a, prepend=a[:1] * 0, axis=0)
if __name__ == '__main__':
    G, tb, O, E, homes = (kept(k) for k in ('ground', 'tables', 'outline0', 'edges', 'homes')); arr, head = {}, dict(o=[OX, OY], zone='EPSG:32644', bounds=[X0, Y0, X1, Y1], step=2)
    # ---------- the land: 16 m, centimetres, each number the change from the guess out of its three neighbours
    H = q(G['H'], .02); d = H.copy(); d[1:, 1:] = H[1:, 1:] - H[1:, :-1] - H[:-1, 1:] + H[:-1, :-1]; d[0, 1:] = np.diff(H[0]); d[1:, 0] = np.diff(H[:, 0]); assert np.abs(d[1:, 1:]).max() < 32767; first = int(d[0, 0]); d[0, 0] = 0
    arr['ground'] = d.astype('i2'); head['ground'] = dict(x0=G['x0'], y0=G['y0'], step=16, w=H.shape[1], h=H.shape[0], unit=.02, first=first)
    # ---------- what covers it: 8 m
    st = 8.; W, Hh = int((X1 - X0) / st), int((Y1 - Y0) / st); xs, ys = X0 + st * (np.arange(W) + .5), Y0 + st * (np.arange(Hh) + .5); X, Y = np.meshgrid(xs, ys); wc = sample(f'{RAW}/wc.npz', X, Y, 0).round().astype(int); lut = np.zeros(101, 'u1'); lut[[10, 20, 30, 40, 50, 60, 80, 90]] = [WOOD, SCRUB, GRASS, CROP, BUILT, SAND, WATER, WET]; cov = lut[wc]
    tr = rasterio.transform.from_origin(X0, Y0, st, -st); L, lg = read('land'); lc = L['class'].to_pylist(); U, ug = read('land_use'); uc = U['class'].to_pylist(); R, wg = read('water'); rc = R['class'].to_pylist()
    def burn(gs, v, only=None):
        gs = [g for g in gs if shapely.get_type_id(g) in (3, 6)]
        if gs: m = rasterize([(g, 1) for g in gs], cov.shape, transform=tr, dtype='u1').astype(bool); m = m & np.isin(cov, only) if only else m; cov[m] = v
    burn([g for g, c in zip(ug, uc) if c in ('farmland', 'meadow')], CROP, [GRASS, SCRUB, BUILT, SAND, WET]); burn([g for g, c in zip(lg, lc) if c in ('forest', 'wood')], WOOD, [GRASS, SCRUB, CROP]); burn([g for g, c in zip(lg, lc) if c == 'sand'], SAND); burn([g for g, c in zip(ug, uc) if c in ('park', 'pitch', 'playground', 'recreation_ground', 'grass')], GRASS); burn([g for g, c in zip(ug, uc) if c in ('school', 'college', 'hospital', 'industrial', 'military')], YARD, [BUILT, SAND])
    arr['cover'] = cov.astype('u1'); head['cover'] = dict(x0=X0, y0=Y0, step=st, w=W, h=Hh)
    # ---------- water. How far from the shore (8 m, 1/4 m, + outside) for rivers and ponds; lines with a width for streams and canals
    poly = [g for g, c in zip(wg, rc) if shapely.get_type_id(g) in (3, 6) and c not in ('wastewater',)]; big = 4; m = rasterize([(g, 1) for g in poly], (Hh * big, W * big), transform=rasterio.transform.from_origin(X0, Y0, st / big, -st / big), dtype='u1').astype(bool); dd = (distance_transform_edt(~m) - distance_transform_edt(m)) * st / big; arr['shore'] = np.clip(np.round(dd[big // 2::big, big // 2::big] * 4), -127, 127).astype('i1'); head['shore'] = dict(x0=X0, y0=Y0, step=st, w=W, h=Hh, unit=.25)
    frame = shapely.box(X0 - 60, Y0 - 60, X1 + 60, Y1 + 60); allp = shapely.union_all([shapely.make_valid(p) for p in poly]).buffer(2); LW = []
    for g, c, n in zip(wg, rc, name_of(R)):
        if shapely.get_type_id(g) != 1: continue
        w = {'river': 11., 'stream': 4.2, 'canal': 4.6, 'ditch': 2.0}.get(c, 3.)
        for p in shapely.get_parts(shapely.difference(shapely.intersection(g, frame), allp)):
            if p.geom_type == 'LineString' and p.length > 6: LW.append((shapely.get_coordinates(shapely.simplify(p, .3)), w, n))
    # ---------- the big roads: a row every 2 m
    head['roads'] = []; T_ = []; at = 0
    for n, V in tb.items():
        a, b = O['cut'][n]; N = len(V['c']); head['roads'].append(dict(name=n, title=V['title'], dual=bool(V['dual']), at=at, n=N, from_=a, to=b, len=float(V['s'][-1]))); at += N; T_.append(V)
    head['row'] = [float(V['s'][1] - V['s'][0]) for V in T_]
    arr['rx'] = np.concatenate([delta(q(V['c'][:, 0], .001)) for V in T_]); arr['ry'] = np.concatenate([delta(q(V['c'][:, 1], .001)) for V in T_]); arr['rh'] = np.concatenate([delta(q(V['h'], .001)) for V in T_]); arr['rg'] = np.concatenate([q(V['g'], .01) for V in T_]).astype('i2'); arr['rw'] = np.concatenate([q(V['w'], .01) for V in T_]).astype('i2'); arr['rb'] = np.concatenate([np.round(V['built'] * 255).astype('u1').T.ravel() for V in T_])
    head['open'] = [[n, round(float(u), 1), round(float(h_), 1)] for n, u, h_ in O['done']]
    import facts; head['facts'], rs_, rl_, rw_ = facts.lay(tb); arr['rs'], arr['rl'], arr['re'] = (np.concatenate([q_[n] for n in tb]) for q_ in (rs_, rl_, rw_))      # what the photos show of the road itself, row by row
    # the mouths: which road, which side, where, how wide
    mo = []
    for Lm, w, k in O['mouths']:
        p = np.array(Lm.coords[1]); best = min(((np.hypot(*(V['c'] - p).T).min(), n) for n, V in tb.items())); V = tb[best[1]]; i = int(np.argmin(np.hypot(*(V['c'] - p).T))); mo.append([list(tb).index(best[1]), round(float(V['s'][i]), 1), 1 if (p - V['c'][i]) @ V['r'][i] > 0 else -1, round(w / 2, 2)])
    head['mouths'] = mo
    # ---------- plates, beds, kerb lines
    for k in ('plate', 'beds'): v, i = E[k]; arr[k + 'V'] = delta(q(v, .01)); arr[k + 'I'] = delta(i.astype('i4').reshape(-1, 3)).astype('i4')
    arr['runP'] = np.concatenate([delta(q(r['p'], .01)) for r in E['runs']]); arr['runN'] = np.concatenate([np.round(r['out'] * 127).astype('i1') for r in E['runs']]); arr['runW'] = np.concatenate([np.round(r['w'] * 50).astype('u1') for r in E['runs']]); arr['runK'] = np.concatenate([r['kind'].astype('u1') for r in E['runs']]); arr['runs'] = np.array([[len(r['p']), r['ring'], r['island']] for r in E['runs']], 'i4')
    # ---------- the other roads and the streams, as lines
    names = []; 
    def nid(n):
        if not n: return -1
        if n not in names: names.append(n)
        return names.index(n)
    RD = list(O['roads']); I, ig = read('infra'); 
    for g, c in zip(ig, I['class'].to_pylist()):
        if c in ('runway', 'taxiway') and shapely.get_type_id(g) == 1: RD.append(dict(p=shapely.get_coordinates(g), w=30. if c == 'runway' else 15., kind=1, cls='runway', name='Dhangadhi Airport', bridge=[]))
    CLS = ['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'track', 'path', 'footway', 'pedestrian', 'cycleway', 'runway', 'unknown', 'water']
    lines = [(r['p'], r['w'], r['kind'], CLS.index(r['cls']) if r['cls'] in CLS else 14, nid(r['name']), 0) for r in RD] + [(p, w, 9, 15, nid(n), 0) for p, w, n in LW]
    arr['lineP'] = np.concatenate([delta(q(l[0], .02)) for l in lines]); arr['lines'] = np.array([[len(l[0]), round(l[1] * 100), l[2], l[3], l[4]] for l in lines], 'i4').T; head['lineNames'] = names; head['classes'] = CLS
    # ---------- what stands there that the map knows: masts, pylons
    t = [(shapely.get_coordinates(g)[0], c) for g, c in zip(ig, I['class'].to_pylist()) if c in ('power_tower', 'communication_tower') and shapely.get_type_id(g) == 0]; arr['masts'] = np.array([[round(p[0] * 10), round(p[1] * 10), int(c == 'communication_tower')] for p, c in t if X0 < p[0] < X1 and Y0 < p[1] < Y1], 'i4'); pl = [shapely.get_coordinates(g) for g, c in zip(ig, I['class'].to_pylist()) if c == 'power_line']; arr['wires'] = np.concatenate([q(p, .1) for p in pl]); head['wires'] = [len(p) for p in pl]
    head['places'] = [['Dhangadhi', 420, -6400, 3], ['Attariya', -1041, 5321, 3], ['Geta', -700, 2350, 2], ['Godawari', 2261, 13000, 2], ['Malakheti', -3560, 7050, 2], ['Dhangadhi Airport', 900, -1250, 1], ['Mohana Bridge', -1290, -7940, 1], ['Kailali Nala', 2720, -7090, 1], ['Manahara Khola', -1405, 2560, 1], ['Mohana River', -2100, -3400, 1]]
    head['credits'] = 'Roads, houses, water and names: OpenStreetMap contributors, Microsoft, Google (Overture Maps, ODbL). Heights: Copernicus GLO-30, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. Cover: ESA WorldCover 2021 (CC BY 4.0). House heights: Google Open Buildings 2.5D Temporal (CC BY 4.0).'
    pack(f'{GAME}/land.bin', head, arr); 
    # ---------- the houses, by squares of 256 m
    # what the photos say of the houses beside the road (seen.py), then what was set down by hand after looking at them (hand.json)
    homes, paint, look = np.array(homes, float), np.zeros((len(homes), 3)), np.zeros(len(homes), int); from scipy.spatial import cKDTree; T = cKDTree(homes[:, :2]); told = 0
    for x, y, hi, r, g, b, n, spread in (json.load(open(f'{HERE}/seen.json')) if os.path.exists(f'{HERE}/seen.json') else []):
        d, k = T.query((x, y))
        if d > 1.5: continue
        told += 1; o_ = homes[k]; c = np.array([r, g, b])
        if spread < 1.6 and hi < 13 and o_[6] in (HUT, SHOP, HOME, OFFICE): fl = int(np.clip(round((hi - 4.0) / 3.05) + 1, 1, 6)); o_[5] = min(fl, 3) if min(o_[3], o_[4]) < 4 else fl; o_[6] = SHOP if o_[8] and o_[6] == HUT and hi > 3.4 or o_[6] == OFFICE and fl < 3 else HOME if o_[6] == HUT and fl > 1 else o_[6]
        if .17 < c.mean() < 1.2: paint[k] = wall(c)
    print('houses with a colour and a height from the photos', told)
    hand = np.zeros(len(homes), bool)
    for e in (json.load(open(f'{HERE}/hand.json')) if os.path.exists(f'{HERE}/hand.json') else []):
        if e.get('add'): homes = np.vstack([homes, [e['x'], e['y'], np.radians(e['a']), e['w'], e['d'], e['floors'], e['kind'], e.get('room', 2.5), 1, 40]]); paint = np.vstack([paint, [0, 0, 0]]); look = np.append(look, 0); hand = np.append(hand, True); k = len(homes) - 1
        else:
            d, k = T.query((e['x'], e['y']))
            if d > 2.5: print('by hand: no house at', e); continue
        for key, col in (('floors', 5), ('kind', 6), ('w', 3), ('d', 4)): homes[k, col] = e.get(key, homes[k, col])
        paint[k] = e.get('paint', paint[k]); paint[k] = np.clip(paint[k].mean() + (paint[k] - paint[k].mean()) * 1.2, .06, 1.46) if paint[k].any() else paint[k]; look[k] = e.get('look', look[k]); hand[k] = True
    # the front rows of the big road, read off the photos house by house (street/)
    import sys; sys.path.insert(0, f'{HERE}/street'); import street; from shapely import LineString, Point; from shapely.strtree import STRtree
    Ab = O['A'].buffer(.2); shapely.prepare(Ab); edge = STRtree(shapely.get_parts(shapely.segmentize(shapely.boundary(O['A']), 40))); parts = edge.geometries; small = [r for r in O['roads'] if r['cls'] not in ('path', 'footway', 'steps', 'cycleway', 'trunk') and r['w'] > 2]; SL = np.array([LineString(r['p']).buffer(r['w'] / 2 + .3, cap_style='flat') for r in small]); ST = STRtree(SL)
    def free(x, y): p = Point(x, y); d = float(shapely.distance(parts[edge.nearest(p)], p)); return (-d if Ab.contains(p) else d) - 1.3
    more, trim = np.zeros(len(homes), int), np.zeros((len(homes), 3)); (homes, paint, look, more, trim), trees, marks = street.lay(homes, paint, look, more, trim, free, hand, lambda r: not Ab.intersects(r) and not len(ST.query(r, predicate='intersects')))
    from scipy.cluster.vq import kmeans2; both = np.vstack([paint, trim]); m = both.any(1); K = min(150, max(1, len(np.unique(both[m].round(2), axis=0)))) if m.any() else 0; pno = np.zeros(len(both), int)
    if K: cent, lab = kmeans2(both[m], K, minit='++', seed=1); pno[m] = lab + 1
    pno, qno = pno[:len(homes)], pno[len(homes):]
    sq = 256.; i, j = np.floor((homes[:, 0] - X0) / sq).astype(int), np.floor((homes[:, 1] - Y0) / sq).astype(int); nx, ny = int((X1 - X0) / sq), int((Y1 - Y0) / sq); key = j * nx + i; o = np.lexsort((homes[:, 0], key)); h = homes[o]; key = key[o]; at = np.searchsorted(key, np.arange(nx * ny + 1)); i, j = key % nx, key // nx
    a = dict(at=at.astype('i4'), x=np.clip(np.round((h[:, 0] - X0 - i * sq) / sq * 65535), 0, 65535).astype('u2'), y=np.clip(np.round((h[:, 1] - Y0 - j * sq) / sq * 65535), 0, 65535).astype('u2'), a=(np.round(h[:, 2] / (2 * np.pi) * 1024).astype(int) % 1024).astype('u2'), w=np.clip(np.round(h[:, 3] * 5), 0, 65535).astype('u2'), d=np.clip(np.round(h[:, 4] * 5), 0, 65535).astype('u2'), p=pno[o].astype('u1'), q=qno[o].astype('u1'), l=look[o].astype('u1'), m=more[o].astype('u1'), k=(h[:, 6].astype(int) * 16 + h[:, 5].astype(int)).astype('u1'), s=(np.clip(np.round(h[:, 7] * 2), 0, 127).astype(int) + 128 * h[:, 8].astype(int)).astype('u1'))
    pack(f'{GAME}/homes.bin', dict(x0=X0, y0=Y0, size=sq, nx=nx, ny=ny, n=len(h), most=int(np.diff(at).max()), paints=[[round(float(v), 2) for v in c] for c in cent] if K else [], trees=trees, marks=marks), a); print('houses in the fullest square', np.diff(at).max(), 'lines', len(lines), arr['lineP'].shape, 'water lines', len(LW))
