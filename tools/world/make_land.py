"""The land of the one big world: a point every 4 m over 4.9 x 4.4 km, the roads cut and banked into it, rivers dug, hills worn by water.
   node tools/world/loop.mjs /tmp/loop.json && python3 tools/world/make_net.py && node tools/world/roadpts.mjs /tmp/net.json && python3 tools/world/make_land.py
Inside the first world's fine land (terrain.json "near") the land stays what it was, except where a new road runs. base/ holds that land as it came.
Writes terrain/height_near.f32, height_far.bin (rtin.py), hills.png, splat_a.png, splat_b.png, terrain.json; and /tmp/land.npz for looking at."""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from plan import *
from plan import _N, _F
OUT = os.path.join(REPO, 'terrain'); BASE = 1300.
S = 4.0; IX, IY = 359, 483; X0 = _N['minX'] - IX * S; Y0 = _N['minY'] - IY * S; NX, NY = 64 * 19 + 1, 64 * 17 + 1
xs = X0 + np.arange(NX) * S; ys = Y0 + np.arange(NY) * S; GX, GY = np.meshgrid(xs, ys); P2 = np.c_[GX.ravel(), GY.ravel()]
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def up(q, k):   # a coarse picture of every k-th point (rows from the south), back on the 4 m grid
    return map_coordinates(q, [np.arange(NY)[:, None] / k * np.ones(NX), np.arange(NX) / k * np.ones((NY, 1))], order=3, mode='nearest')
def coarse(k): a, b = np.meshgrid(X0 + np.arange((NX - 1) // k + 2) * S * k, Y0 + np.arange((NY - 1) // k + 2) * S * k); return a, b
def near_of(v, reach=1e9): d, i = cKDTree(v[:, :2]).query(P2, distance_upper_bound=reach, workers=-1); return d.reshape(GX.shape), i.reshape(GX.shape)
def noise(wave, seed):   # about -1..1, hills `wave` metres from one to the next
    k = max(1, int(wave / S / 8)); n = gaussian_filter(np.random.default_rng(seed).normal(size=((NY - 1) // k + 2, (NX - 1) // k + 2)), wave / S / k / 5.0, mode='reflect'); return up(n / n.std(), k)

NET = json.load(open('/tmp/net.json'))
class Rd: pass
RD = []
for r in NET: q = Rd(); q.name = r['name']; q.kind = r['kind']; q.p = np.array(r['p'], float); RD.append(q)
lap = RD[0]
SOFT = ('Purba road',)      # (a road that comes up a side valley, not through a cutting)
TOP = 8.6      # m: the top of the tunnel's concrete over the road (net.js TUNNEL.rise and its wall)
if __name__ == '__main__':
    # ---------------------------------------------------------------- the ground as it would lie with no road on it
    a, b = coarse(5); F = gaussian_filter(up(B(np.c_[a.ravel(), b.ravel()]).reshape(a.shape), 5), 10)
    allp = np.vstack([r.xy for r in ROADS]); later = np.vstack([r.xy for r in ROADS[1:]]); dr, _ = near_of(later); do, _ = near_of(TODAY)
    dk, ki = near_of(KAR)
    # how high the hills stand, by the kind of land: the south by the river is a plain, the city lies on a table, the west and north are the middle hills
    warp = 70 * noise(520, 3) + 35 * noise(210, 6); south = sm(-640, -840, GY + warp) * sm(-1990, -1880, GY + warp); dt = np.hypot(np.maximum(0, np.abs(GX + 800) - 420), np.maximum(0, np.abs(GY + 440) - 260)); town = sm(330, 60, dt + 1.3 * warp)
    west = sm(-250, -800, GX) * sm(-150, 250, GY); north = sm(1000, 1500, GY + 2.2 * warp); east = sm(1050, 1700, GX) * (1 - south)
    amp = np.maximum.reduce([np.full(F.shape, 34.), 88 * west, 60 * north * (1 - .5 * np.exp(-((GX - 680) / 800) ** 4)), 84 * east, 46 * sm(-1900, -2000, GY + warp), 60 * sm(-1500, -1750, GX) * (1 - south)]) * (1 - south) * (1 - .95 * town) + 4 * south
    # their shape: raised slowly and cut down by water at the same time (wear.py), on an 8 m grid that reaches 800 m past the land; water leaves by the rivers and the plain
    from wear import hills, fill
    q = lambda v: v[::2, ::2]; base = (q(south) > .55) | (q(town) > .6) | (q(dk) < 90)
    for L in (GO, UP, KHOLA, np.array(LOOP['stream'])[:, 1:3]): dd = cKDTree(L[:, :2]).query(np.c_[q(GX).ravel(), q(GY).ravel()], workers=-1)[0].reshape(base.shape); base |= dd < 10
    pad = 100; u = np.pad(q(amp) / 88 * (1 + .35 * q(noise(600, 1))), pad, mode='edge'); bp = np.pad(base, pad); bp[0, :] = bp[-1, :] = bp[:, 0] = bp[:, -1] = True
    import hashlib; key = '/tmp/wear_%s.npy' % hashlib.md5(np.round(u, 4).tobytes() + bp.tobytes()).hexdigest()[:12]      # (the wearing down takes longest: kept while nothing it hangs on changes)
    if os.path.exists(key): E = np.load(key)
    else: E, A = hills(u, bp, 2 * S, K=.075); E = fill(E, bp); np.save(key, E)
    E = up(E[pad:-pad, pad:-pad], 2); 
    on = np.zeros(F.shape); ii = np.vstack([r.xy[::2] if not hasattr(r, 'tun') else r.xy[~r.tun][::2] for r in ROADS]); on[np.round((ii[:, 1] - Y0) / S).astype(int), np.round((ii[:, 0] - X0) / S).astype(int)] = 1      # (measured from how high the shape is where the roads go through it: so valleys and spurs run on across a road)
    big = E - sum(k * gaussian_filter(E * on, g / S) for g, k in ((60, 1), (180, 1), (600, 1))) / (sum(gaussian_filter(on, g / S) for g in (60, 180, 600)) + 1e-9)
    lo = 14 / np.maximum(amp, 14); env = gaussian_filter(lo + (1 - lo) * sm(10, 260, np.minimum(dr, do + 60)), 9); F = F + env * big
    rim = np.minimum.reduce([GX - xs[0], xs[-1] - GX, GY - ys[0], ys[-1] - GY]); F += sm(420, 10, rim) * 38 * sm(170, 520, dk) * sm(40, 240, dr)
    # the tea hills: domes between the bends of the Chiya road, and the cone that carries the flag
    tea = sum(h * np.exp(-((GX - x) ** 2 + (GY - y) ** 2) / r ** 2) for x, y, h, r in KNOLLS); x, y, h, r = FLAG; t_ = np.sqrt(((GX - x) ** 2 + (GY - y) ** 2) / r ** 2 + .005); cone = h * (np.exp(-1.5 * t_ ** 1.35) * 1.06 - .02)
    tz = np.vstack([r.p for r in RD if r.name in TEAWAY]); tz = tz[tz[:, 1] > TEASOUTH - 60]; dt_, it_ = near_of(tz, 420); lv = np.where(np.isfinite(dt_), tz[np.minimum(it_, len(tz) - 1), 2], 0); lv = np.where(np.isfinite(dt_), gaussian_filter(lv, 14) / np.maximum(gaussian_filter(np.isfinite(dt_) * 1., 14), .3), F)
    garden = sm(330, 190, np.where(np.isfinite(dt_), dt_, 999)) * sm(TEASOUTH - 80, TEASOUTH + 10, GY); F = F + garden * ((lv + .45 * np.clip(F - lv, -14, 14) - 1.5) - F) + sm(10, 80, np.minimum(dr, 400)) * (tea + np.maximum(0, cone))      # (their floor lies with the road)
    # ---------------------------------------------------------------- the first world's own land, and round it a belt where one turns into the other
    O = old(GX.ravel(), GY.ravel()).reshape(GX.shape); nx, ny = _N['nx'], _N['ny']; JN, IN = slice(IY, IY + ny), slice(IX, IX + nx)
    out = np.hypot(np.maximum(0, np.maximum(xs[IX] - GX, GX - xs[IX + nx - 1])), np.maximum(0, np.maximum(ys[IY] - GY, GY - ys[IY + ny - 1])))
    db, _ = near_of(np.vstack([r.p for r in RD[1:]])); w = sm(330, 0, out) * (1 - sm(230, 30, db) * sm(0, 90, out)); F = F * (1 - w) + O * w; F[JN, IN] = HN; orig = F.copy()
    # ---------------------------------------------------------------- the rivers: bed and banks
    gully = np.clip(1.05 + .34 * noise(110, 31) + .20 * noise(44, 32), .82, 1.9)
    def dig(F, L, z, half, deep, flat, wall, reach=420):
        """L: the river's line, z its water level, half its half width, deep: metres in the middle, flat: metres of beach, wall: how steep the bank is behind it"""
        n = len(L); z = np.broadcast_to(np.asarray(z, float), n); half = np.broadcast_to(np.asarray(half, float), n); d, i = near_of(L, reach); ok = np.isfinite(d); d = np.minimum(d, reach); i = np.minimum(i, n - 1); h, lv = half[i], z[i]
        bed = lv - deep * np.clip(1 - (d / h) ** 2, 0, 1); bank = lv + .16 * np.maximum(0, d - h) ** .8 + wall * np.maximum(0, d - h - flat) * gully + .5 * np.clip((d - h) / 3, 0, 1)
        T = np.where(d < h, bed, bank); lift = lv - .8 - (d - h) * .25; return np.where(ok, np.maximum(np.minimum(F, T), np.where(d < h + 22, np.where(d < h, bed, np.minimum(T, lift)), -9e9)), F)
    # ---- the dry north: hills of old earth with sharp ribs, cut by rain, on both sides of the wide flat bed (plan.py WASH)
    dry = dryness(GX, GY); dw_, iw_ = near_of(WASH[:, :2], 900); okw = np.isfinite(dw_); iw_ = np.minimum(iw_, len(WASH) - 1); floor = WASH[iw_, 2]; off = np.where(okw, dw_ - WASH[iw_, 3] - 16 * noise(120, 71) - 6 * noise(38, 72), 900.)
    rib = 1 - np.abs(noise(95, 73)); rib2 = 1 - np.abs(noise(41, 74)); swell = sm(4, 150, off) * (17 + 15 * rib + 7 * rib2 + 9 * noise(330, 75)) * (.3 + .7 * sm(15, 120, dr)) * sm(1290, 1480, GY + .5 * warp)
    F = np.where(okw, F * (1 - dry) + dry * np.maximum(F, floor + swell), F)
    low = floor + .16 * noise(52, 76) + .10 * noise(17, 77); wall_ = low + .05 * np.maximum(0, off) + 1.25 * np.maximum(0, off - 3) * gully; F = np.where(okw, np.where(off < 0, low, np.minimum(F, wall_)), F)
    # the mountain's shoulder that the stream over the Jharana road comes down from: without it the stream would lie on a dyke of its own
    jp = np.array(next(r for r in RD if r.name == FALLS['road']).p); jp = jp[:int(np.argmax(jp[:, 0] > 2290))]; jp = jp[np.argsort(jp[:, 0])]; du_, iu_ = near_of(UP, 330); du_ = np.where(np.isfinite(du_), du_, 330); north = sm(2, 30, GY - np.interp(GX, jp[:, 0], jp[:, 1])) * sm(jp[0, 0], jp[0, 0] + 90, GX) * sm(2280, 2170, GX)
    shoulder = UPz[np.minimum(iu_, len(UPz) - 1)] + 3 + 7 * noise(110, 81) + 2.5 * noise(37, 82) + .05 * du_; F = F + (np.maximum(F, shoulder) - F) * sm(300, 70, du_ + 45 * noise(140, 83)) * north
    F = dig(F, BALU, BALUz, 3.4 + 1.3 * np.sin(np.arange(700) / 23.), .34, 3, .10, 40); before = F.copy()
    F = dig(F, KAR, KW, 66 + 9 * np.sin(np.arange(900) / 41.), 3.2, 46, .3, 1100); F = dig(F, GO, GOz, 8, 1.6, 16, 1.5); F = dig(F, UP, UPz, 5, 1, 6, .6); high = dig(before, UP, UPz, 5, 1, 6, .6)
    # ---- the cliffs (plan.py CLIFFS): the land behind one goes up as steep as a point every 4 m can, 4 m behind the line where the game's own rock stands
    def beside(line, reach=170):      # metres to the left of a line, how far along it (0..1), and whether a spot is beside it at all
        q = np.array(line, float); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.linspace(0, 1, 600); q = np.c_[np.interp(u, t / t[-1], q[:, 0]), np.interp(u, t / t[-1], q[:, 1])]; q = gaussian_filter(q, (9, 0), mode='nearest'); h = np.gradient(q, axis=0); h /= np.hypot(*h.T)[:, None]
        d, i = near_of(q, reach); ok = np.isfinite(d); i = np.minimum(i, 599); al = (GX - q[i, 0]) * h[i, 0] + (GY - q[i, 1]) * h[i, 1]; return -(GX - q[i, 0]) * h[i, 1] + (GY - q[i, 1]) * h[i, 0], u[i], ok & (np.abs(al) < 9), q
    for c in CLIFFS:
        a_, u, ok, q = beside(c['line']); H_ = np.interp(u, np.linspace(0, 1, len(c['h'])), c['h']); foot = np.interp(u, np.linspace(0, 1, 600), gaussian_filter(map_coordinates(F, [(q[:, 1] - Y0) / S, (q[:, 0] - X0) / S], order=1), 20))
        if c['look'] == 'ochre': T = np.maximum(F, foot + np.minimum(H_, 7 * np.maximum(0, a_ - 4)) * sm(165, 45, a_) + sm(20, 90, a_) * sm(165, 90, a_) * 7 * rib2)
        else: dg, ig = near_of(GO, 200); shore = GOz[np.minimum(ig, 899)] + .16 * np.maximum(0, dg - 8) ** .8 + .33 * np.maximum(0, dg - 18); foot = shore; T = np.where(a_ > 4, np.maximum(F, np.minimum(before, foot + 7 * (a_ - 4))), np.where((a_ > -45) & (dg > 8), np.minimum(F, shore), F))
        k = sm(0, .10, u) * sm(1, .90, u); F = np.where(ok, F * (1 - k) + T * k, F)
    def fade(F, F1, q, a, b): k = sm(a, b, np.hypot(GX - q[0], GY - q[1])); return F * (1 - k) + F1 * k
    F = fade(F, dig(F, KHOLA, KHOLAz, KHOLAw, 1.1, 5, .8), KHOLA[0], 5, 60)
    # ---------------------------------------------------------------- the roads: cut into the hill on one side, banked up on the other
    rough = noise(46, 21); steep = 1.02 + .30 * noise(120, 22); lo_, hi_ = np.full(F.shape, -9e9), np.full(F.shape, 9e9); raised = F.copy()
    PAD = 4.6; pad_of = lambda r: 2.8 if r.name == 'Nagbeli road' else PAD      # (the hairpins lie close: a narrower shelf leaves room for the slope between them)
    def plane(r, m, reach=260):
        p = r.p[m]; d, i = near_of(p, reach); ok = np.isfinite(d); i = np.minimum(i, len(p) - 1); q = p[i]; h = q[..., 3]; side = -(GX - q[..., 0]) * np.sin(h) + (GY - q[..., 1]) * np.cos(h); along = (GX - q[..., 0]) * np.cos(h) + (GY - q[..., 1]) * np.sin(h)
        e = q[..., 5] + 2.6; return d, ok, q[..., 2] - np.clip(side, -e, e) * np.tan(q[..., 4]), e, i, along, q
    for r in RD[1:]:
        d, ok, z, e, i, al, q = plane(r, r.p[:, 6] == 0); o = np.maximum(0, d - e - pad_of(r))
        dk_ = np.nonzero(r.p[:, 6] == 2)[0]; f = .58 if not len(dk_) else .58 + .9 * sm(60, 15, near_of(r.p[dk_], 120)[0])      # (steep beside a bridge's end: its wall holds the bank)
        lo_ = np.where(ok, np.maximum(lo_, z - .34 - f * o - .0007 * o * o), lo_); hi_ = np.where(ok, np.minimum(hi_, z - .30 + np.maximum(0, (steep if r.name not in SOFT else .5) * o + np.clip(o / 6, 0, 1) * 1.1 * rough)), hi_)
    F = np.minimum(np.maximum(F, lo_), hi_)
    # where the Jharana road goes behind the water (plan.py FALLS): the hill goes straight up behind the inner wall, and straight down past the edge to the pool; the rock over the road is the game's own (cliffs.js)
    jr = next(r for r in RD if r.name == FALLS['road']); m0 = int(np.hypot(jr.p[:, 0] - FALLS['at'][0], jr.p[:, 1] - FALLS['at'][1]).argmin()); d, ok, z, e, i, al, q = plane(jr, np.arange(len(jr.p)), 150); side_ = -(GX - q[..., 0]) * np.sin(q[..., 3]) + (GY - q[..., 1]) * np.cos(q[..., 3]); uu = np.abs(i - m0) * 1.0
    k = sm(FALLS['half'] + 30, FALLS['half'] + 4, uu) * ok; dg, ig = near_of(GO, 200); dg = np.minimum(dg, 200); lv_ = GOz[np.minimum(ig, len(GOz) - 1)]
    shore = lv_ - 1.6 * np.clip(1 - (dg / 9) ** 2, 0, 1) + .16 * np.maximum(0, dg - 9) ** .8 + .30 * np.maximum(0, dg - 16) + .5 * noise(23, 84) * sm(9, 14, dg); bowl = 13 + 5 * noise(19, 85); shore = np.where((dg < bowl) & (side_ > -46), np.minimum(shore, lv_ + .5 - 3.0 * np.clip(1 - (dg / bowl) ** 2, 0, 1)), shore)      # (the pool under the water: wider and deeper than the stream that leaves it)
    T = np.where(side_ > 11, np.minimum(high, z + 7 * (side_ - 11)), np.where(side_ < -9.5, np.minimum(F, np.maximum(z - 7 * (-side_ - 9.5), shore)), F)); k = k * np.where(side_ < 0, sm(195, 150, -side_), 1)
    F = F * (1 - k * (np.abs(side_) > 9)) + T * k * (np.abs(side_) > 9)
    # no hill comes to a needle: where rain gullies or two cuts leave a peak narrower than sixty metres, its top is taken down and rounded (outside the lap's own land)
    from scipy.ndimage import grey_opening; op = gaussian_filter(grey_opening(F, size=(15, 15)), 2.5); calm = sm(.05, .4, np.maximum(dry, .999 * (GX > 1650))) * sm(60, 110, np.hypot(GX - FALLS['at'][0], GY - FALLS['at'][1])); peak = op + 3 + 5 * np.tanh(np.maximum(0, F - op - 3) / 14); was = F; F = F + (np.minimum(F, peak) - F) * calm; print('needles taken down by at most', round(float((was - F).max()), 1), 'm')
    print('falls: road', np.round(jr.p[m0, :3], 1), 'top', np.round(high[int((1262 - Y0) / S), int((2000 - X0) / S)], 1))
    # the spur that the Nagbeli hairpins climb: one body of hill under all of them. Its ground is stretched like a skin between the legs of the road and the land 60 to 110 m beyond the bends
    from scipy.sparse import coo_matrix; from scipy.sparse.linalg import spsolve
    f_, u_, v_ = NAG['foot'], NAG['up'], np.array([NAG['up'][1], -NAG['up'][0]]); ga, gb = (GX - f_[0]) * u_[0] + (GY - f_[1]) * u_[1], (GX - f_[0]) * v_[0] + (GY - f_[1]) * v_[1]
    skin = np.hypot(np.maximum(0, np.abs(gb) - 105), np.maximum(0, np.maximum(-ga, ga - 372))) < 88 + 22 * noise(120, 51)
    for r in RD: d, ok, z, e, *_ = plane(r, r.p[:, 6] != 1, 60); skin &= ~(ok & (d < e + pad_of(r)))
    ids = np.full(F.shape, -1); ids[skin] = np.arange(skin.sum()); J_, I_ = np.nonzero(skin); n_ = len(J_); rhs = np.zeros(n_); rr, cc, vv = [np.arange(n_)], [np.arange(n_)], [np.full(n_, 4.)]
    for a_, b_ in ((1, 0), (-1, 0), (0, 1), (0, -1)): t = ids[J_ + a_, I_ + b_]; m = t >= 0; rr.append(np.arange(n_)[m]); cc.append(t[m]); vv.append(np.full(m.sum(), -1.)); rhs[~m] += F[J_ + a_, I_ + b_][~m]
    T = spsolve(coo_matrix((np.concatenate(vv), (np.concatenate(rr), np.concatenate(cc)))).tocsc(), rhs); k = cv2.distanceTransform(skin.astype('u1'), cv2.DIST_L2, 5) * S; F[skin] = T + (sm(3, 30, k) * (2.0 * noise(74, 52) + .9 * noise(33, 53)))[skin]
    # the new city (plan.py CITY): nobody builds beside a street on a dyke. The ground between its streets is one level stretched from street to street, and runs out into the land beyond the last row of houses
    cs = np.vstack([r.p[r.p[:, 6] != 1] for r in RD if r.name in CITY['roads']]); dc, _ = near_of(cs, 400); dc = np.where(np.isfinite(dc), dc, 400); mine = np.ones(F.shape, bool); mine[JN, IN] = False
    skin = cv2.morphologyEx((dc < CITY['reach'] + 10 * noise(150, 55)).astype('u1'), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))).astype(bool) & mine; skin[:2] = skin[-2:] = False; whole = skin.copy()
    for r in RD: d, ok, z, e, *_ = plane(r, r.p[:, 6] == 0, 60); skin &= ~(ok & (d < e + pad_of(r)))
    ids = np.full(F.shape, -1); ids[skin] = np.arange(skin.sum()); J_, I_ = np.nonzero(skin); n_ = len(J_); rhs = np.zeros(n_); rr, cc, vv = [np.arange(n_)], [np.arange(n_)], [np.full(n_, 4.)]
    for a_, b_ in ((1, 0), (-1, 0), (0, 1), (0, -1)): t = ids[J_ + a_, I_ + b_]; m = t >= 0; rr.append(np.arange(n_)[m]); cc.append(t[m]); vv.append(np.full(m.sum(), -1.)); rhs[~m] += F[J_ + a_, I_ + b_][~m]
    T = spsolve(coo_matrix((np.concatenate(vv), (np.concatenate(rr), np.concatenate(cc)))).tocsc(), rhs); print('the new city: levelled by', np.round(np.percentile(T - F[skin], [0, 5, 50, 95, 100]), 1), 'm over', n_ * 16 // 10000, 'ha'); F[skin] = T
    citygr = sm(CITY['reach'] + 14, CITY['reach'] - 26, dc + 8 * noise(60, 56)) * mine
    # what the new roads pile up never lies on the lap
    d, ok, z, e, *_ = plane(lap, lap.p[:, 6] == 0); lid = np.where(ok, z - .25 + .8 * np.maximum(0, d - e - PAD), 9e9); F = np.where(F > raised, np.maximum(raised, np.minimum(F, lid)), F); near_lap = ok & (d < e + PAD); F = np.where(near_lap, np.minimum(F, raised), F)
    own = np.zeros(F.shape, bool)      # (nor does what they cut away undermine it: only where a new road itself lies is the lap's ground lower than it was)
    for r in RD[1:]: d2, ok2, z2, e2, i2, al2, q2 = plane(r, r.p[:, 6] != 1, 40); own |= ok2 & (d2 < e2 + 3) & ~((i2 == 0) & (al2 < -1)) & ~((i2 == i2.max()) & (al2 > 1))
    F = np.where(near_lap & ~own, np.maximum(F, np.minimum(raised, z - .30)), F)
    # under a bridge the ground stays clear of it; over a tunnel there is hill enough
    tun = np.zeros(F.shape, bool)
    for r in RD[1:]:
        if (r.p[:, 6] == 2).any(): d, ok, z, e, i, al, q = plane(r, r.p[:, 6] == 2, 40); F = np.where(ok & (d < e + 1.5), np.minimum(F, z - 2.4), F)
        T = np.nonzero(r.p[:, 6] == 1)[0]
        if len(T): d, ok, z, e, i, al, q = plane(r, T, 60); s_ = np.minimum(i, len(T) - 1 - i) * 1.0; m = ok & (d < 15) & (s_ > 0); F = np.where(m, np.maximum(F, z + (TOP + 2.2) * sm(3, 15, s_) * sm(15, 11, d)), F); print('hill over the tunnel, m above the road at its middle:', np.round((F - z)[m & (d < 3)][::60], 0))

    np.savez('/tmp/land0.npz', F=F, orig=orig,  E=E, big=big, amp=amp, dr=dr, do=do, dk=dk, south=south, town=town, west=west, north=north, east=east)
    for r in RD[1:]:
        q = r.p[(r.p[:, 6] == 0)][::10]; j, i = np.round((q[:, 1] - Y0) / S).astype(int), np.round((q[:, 0] - X0) / S).astype(int); g = raised[j, i] - q[:, 2]; np.save('/tmp/g_%s.npy' % r.name.split()[0], np.c_[q[:, :3], raised[j, i]]); print(f'{r.name}: ground before the road, m over it: {np.percentile(g, [0, 5, 25, 50, 75, 95, 100]).round(1)}')
    # ================================================================ into the game's files
    import rtin, zlib, shutil
    base = os.path.join(HERE, 'base'); meta = json.load(open(base + '/terrain.json'))

    # ---- the wide land's triangles: fine beside the roads, plainer further off
    da, _ = near_of(np.vstack([r.p for r in RD]), 1200); da = np.minimum(da, 1200); tol = np.interp(da, [0, 14, 30, 90, 260, 700], [.04, .05, .08, .17, .38, .75])
    seam = np.zeros(F.shape, bool); seam[IY - 1:IY + ny + 1, IX - 1:IX + nx + 1] = True; seam[IY + 2:IY + ny - 2, IX + 2:IX + nx - 2] = False      # (point by point where it meets the fine land)
    under = np.zeros(F.shape, bool); under[IY + 2:IY + ny - 2, IX + 2:IX + nx - 2] = True
    on = rtin.simplify(F - BASE, tol, seam, under); data, G = rtin.pack(F - BASE, on, float(np.floor(F.min() - BASE + 150))); open(OUT + '/height_far.bin', 'wb').write(data)
    far = G + BASE; print(f'wide land: {on.sum()} points of {on.size}, about {2 * (on & ~under).sum() / 1e3:.0f}k triangles, {len(data) / 1e3:.0f} kB; off by {np.abs(far - F)[~under].max():.2f} m at the most')
    near = F[JN, IN].copy(); q = far[JN, IN]
    for sl in ((0, slice(None)), (-1, slice(None)), (slice(None), 0), (slice(None), -1)): near[sl] = q[sl]      # (one and the same points along the seam)
    (near - BASE).astype('<f4').tofile(OUT + '/height_near.f32')
    # ---- the hills' relief, a point a metre: gone where the ground was moved, running out beside it
    im = cv2.imread(base + '/hills.png', -1)[::-1].astype(int); m = (im[..., 2] * 256 + im[..., 1] - 32768) / 100.; mv = (np.abs(near - HN) > .012).astype('f4')
    d, ok, z, e, *_ = plane(lap, lap.p[:, 6] < 9, 1); pad = np.zeros(F.shape, bool)
    for r in RD[1:]: d, ok, z, e, *_ = plane(r, r.p[:, 6] != 1, 60); pad |= ok & (d < e + PAD + 4)
    mv = np.maximum(mv, pad[JN, IN]); K = 4; hy, hx = m.shape; g1 = map_coordinates(mv, [np.arange(hy)[:, None] / K * np.ones(hx), np.arange(hx) / K * np.ones((hy, 1))], order=1); gone = g1 > .01
    dist = cv2.distanceTransform((~gone).astype('u1'), cv2.DIST_L2, 5); k = sm(0, 16, dist); m2 = m * k; px = np.round(m2 * 100).astype(int) + 32768; im[..., 2] = px >> 8; im[..., 1] = px & 255
    low = im[..., 0] & 7; cyy, cxx = np.meshgrid(np.arange(ny - 1) * K, np.arange(nx - 1) * K, indexing='ij')
    A_ = (np.abs(m2) > .004); I_ = np.cumsum(np.cumsum(np.pad(A_, ((1, 0), (1, 0))).astype(int), 0), 1); cnt = I_[cyy + K + 1, cxx + K + 1] - I_[cyy, cxx + K + 1] - I_[cyy + K + 1, cxx] + I_[cyy, cxx]
    T_ = gone; J_ = np.cumsum(np.cumsum(np.pad(T_, ((1, 0), (1, 0))).astype(int), 0), 1); hit = J_[cyy + K + 1, cxx + K + 1] - J_[cyy, cxx + K + 1] - J_[cyy + K + 1, cxx] + J_[cyy, cxx]
    fine = low[cyy, cxx]; fine = np.where((hit > 0) & (cnt == 0), 0, fine); low[cyy, cxx] = fine; im[..., 0] = (np.where(k < .5, 0, im[..., 0] & 0xf8)) | low; im[..., 3] = np.where(k < .5, 255, im[..., 3]); cv2.imwrite(OUT + '/hills.png', im[::-1].astype('u1'), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    # ---- the ground maps, a point every 2 m
    s2 = 2; n2x, n2y = (NX - 1) * 2 + 1, (NY - 1) * 2 + 1; fine2 = lambda q: cv2.resize(q.astype('f4'), (n2x + 1, n2y + 1), interpolation=cv2.INTER_LINEAR)[:n2y, :n2x] if False else map_coordinates(q.astype('f4'), [np.arange(n2y)[:, None] / 2 * np.ones(n2x), np.arange(n2x) / 2 * np.ones((n2y, 1))], order=1)
    Z = np.where(under, F, far); Z[JN, IN] = near; gy, gx = np.gradient(gaussian_filter(Z, 1.), S); slope = np.hypot(gx, gy); hollow = gaussian_filter(Z, 4) - Z
    n1, n2_, n3, n4 = noise(90, 41), noise(34, 42), noise(260, 43), noise(17, 44); dn, _ = near_of(np.vstack([r.p for r in RD[1:] ]), 60); hw = 8.6; dn = np.minimum(dn, 60)
    dw = np.full(F.shape, 400.); hwat = np.zeros(F.shape)
    for L, h in ((KAR, 70), (GO, 8), (UP, 5), (KHOLA, 6), (BALU, 4)): d, _ = near_of(L, 400); dw = np.minimum(dw, np.minimum(d, 400) - h)
    edge = np.full(F.shape, 60.)
    for r in RD[1:]: d, ok, z, e, i, al, q = plane(r, r.p[:, 6] != 1, 60); edge = np.where(ok, np.minimum(edge, d - e + 2.6), edge)      # m past the paving
    soil = np.clip(.10 + .22 * sm(-.2, 1.1, n1 + .5 * n2_) + .55 * sm(.22, .5, slope), 0, 1); gravel = sm(16, 2, dw + 8 * n1) * sm(.5, .3, slope); rock = .5 * sm(.55, .8, slope)
    dust = sm(9.5, 2.5, edge + 1.6 * n4); soil = np.maximum(soil, .85 * dust); gravel = np.maximum(gravel, .35 * dust * sm(-.3, .8, n2_)); grass = np.clip(1 - soil - gravel - rock, 0, 1); wet = sm(9, -3, dw + 3 * n2_) * .9
    KW_ = KW - 1.; south_ = (GY < -850) * 1.
    # rice and mustard on the gentle ground: the plain by the river, the valley floors and the low slopes
    want = np.maximum(sm(-.75, .1, n3 + .3 * n1) * south, sm(.1 + .5 * north, .75 + .5 * north, n3 + .35 * n1)); field = want * sm(.30, .20, slope) * sm(14, 22, edge) * sm(12, 30, dw) * (1 - .85 * town) * sm(20, 32, np.minimum(near_of(RD[0].p, 60)[0], 60)); field = sm(.35, .6, field)
    # the dry north: bare ochre earth and small stones with a little dry grass; the wide bed grey sand and pebbles, darker and wet by its stream
    field *= 1 - dry; bed = sm(6, -6, off + 3 * n4) * okw; bs = np.minimum(near_of(BALU, 60)[0], 60); g0 = np.clip(.16 + .22 * n2_ + .12 * n4, .02, .45) * sm(.5, .3, slope)
    grass = np.where(dry > 0, grass * (1 - dry) + dry * g0, grass); gravel = gravel * (1 - dry) + dry * np.maximum(gravel, np.clip(.22 + .2 * n1, 0, .5)); rock = rock * (1 - .5 * dry); soil = np.where(dry > 0, np.clip(1 - grass - gravel - rock, 0, 1), soil)
    pebb = np.clip(.50 + .34 * n2_ + .30 * n4 + .25 * sm(30, 6, bs), 0, 1); grass, rock = grass * (1 - bed), rock * (1 - bed); gravel = gravel * (1 - bed) + bed * pebb; soil = soil * (1 - bed) + bed * (1 - pebb); wet = np.maximum(wet, sm(9, 3, bs + 2 * n4) * .95)
    # the wild land south of the river: no field in it. Under the sal trees brown leaves lie between the green, the open grassland is green and tawny, the river's own bank is sand and pebbles
    jd = np.minimum(near_of(np.vstack([r.p for r in RD[1:] if r.name in WILD['jungle']]), 320)[0], 320); sd = np.minimum(near_of(np.vstack([r.p for r in RD[1:] if r.name in WILD['sand']]), 160)[0], 160); jun = sm(WILD['reach'] + 10, WILD['reach'] - 60, jd + 18 * n1)
    opn = np.max([sm(r_ + 6, r_ - 14, np.hypot(GX - x_, GY - y_) + 10 * n2_) for x_, y_, r_ in WILD['grass']], 0); field *= (1 - jun) * (1 - opn) * sm(30, 80, sd); bank = np.maximum(sm(78, 40, sd + 14 * n2_), sm(34, 12, dw + 12 * n1 + 5 * n2_)) * sm(.5, .3, slope) * (KW_ < Z) * south_
    soil = np.maximum(soil, 0.40 * jun * (1 - opn) * sm(-.9, .5, n2_ + .7 * n4)); soil = np.where(opn > .2, soil * .5, soil); gravel = np.maximum(gravel, bank * sm(-1.2, .2, n4 + .8 * n2_) * .95); soil = np.maximum(soil * (1 - .3 * bank), .55 * bank * sm(.4, -.8, n2_)); s_ = np.maximum(1, soil + gravel + rock); soil /= s_; gravel /= s_; rock = rock / s_; grass = np.clip(1 - soil - gravel - rock, 0, 1)
    # the new city's ground: trodden earth, dust and gravel, weeds in the plots nobody has built on yet; no field in it
    field *= 1 - citygr; bare_ = citygr * np.clip(.62 + .30 * n2_ + .22 * n4, .15, 1); soil = np.maximum(soil * (1 - .5 * citygr), .72 * bare_); gravel = np.maximum(gravel * (1 - .5 * citygr), .30 * bare_ * sm(-.6, .9, n1 + .6 * n4)); s_ = np.maximum(1, soil + gravel + rock); soil /= s_; gravel /= s_; rock = rock / s_; grass = np.clip(1 - soil - gravel - rock, 0, 1)
    # the tea gardens stand on cleared ground (field), trodden earth on their paths and beside the road
    import tea as TG; bj, bi = slice(int((TG.BOX[2] - Y0) / S), int((TG.BOX[3] - Y0) / S)), slice(int((TG.BOX[0] - X0) / S), int((TG.BOX[1] - X0) / S)); g_ = garden[bj, bi]; mt = TG.inside(GX[bj, bi], GY[bj, bi], g_, slope[bj, bi], NET, TG.wave(g_.shape, 5, 8)); inn = sm(-.5, 1.5, mt); field[bj, bi] = np.maximum(field[bj, bi] * (1 - g_), inn)
    worn = sm(1.5, -.5, mt) * sm(.6, .75, g_) * sm(-9, -3, mt); soil[bj, bi] = np.maximum(soil[bj, bi], .9 * worn); grass = np.clip(1 - soil - gravel - rock, 0, 1)
    A2, B2 = cv2.imread(base + '/splat_a.png', -1)[::-1].astype('f4'), cv2.imread(base + '/splat_b.png', -1)[::-1].astype('f4'); of = dict(json.load(open(base + '/terrain.json'))['splat']); ox, oy = round((of['minX'] - X0) / 2), round((of['minY'] - Y0) / 2)
    q8 = lambda *c: np.stack([fine2(v) for v in c], -1) * 255; NA = q8(rock, soil, grass, gravel); NB = q8(np.clip(.5 + hollow * .12, 0, 1), wet, np.zeros(F.shape), 1 - field)      # (blue, green, red, alpha)
    wn = np.zeros((n2y, n2x), 'f4'); inn = fine2(out); wn[oy:oy + of['ny'], ox:ox + of['nx']] = 1; wn *= sm(60, 0, inn + 14 * fine2(n1)) * (1 - fine2(sm(26, 8, edge + 2 * n4)))
    wn *= 1 - cv2.GaussianBlur(fine2(np.clip(np.abs(F - orig) * 2, 0, 1) * (out < 1) * 1.), (0, 0), 1.2)      # (new ground where it was dug or piled up)
    OA, OB = np.zeros_like(NA), np.zeros_like(NB); OA[oy:oy + of['ny'], ox:ox + of['nx']] = A2; OB[oy:oy + of['ny'], ox:ox + of['nx']] = B2; wn = wn[..., None]; NA = NA * (1 - wn) + OA * wn; NB = NB * (1 - wn) + OB * wn

    for M in (NA, NB): keep = M[oy:oy + of['ny'], ox:ox + of['nx']].copy(); M[:] = np.round(M / 8) * 8; M[oy:oy + of['ny'], ox:ox + of['nx']] = keep      # (the new land's shares in 32 steps: half the download, and nobody sees finer)
    for n_, M in (('a', NA), ('b', NB)): cv2.imwrite(f'{OUT}/splat_{n_}.png', np.round(M).clip(0, 255).astype('u1')[::-1], [cv2.IMWRITE_PNG_COMPRESSION, 9])
    meta['bounds'] = dict(minX=X0, maxX=X0 + (NX - 1) * S, minY=Y0, maxY=Y0 + (NY - 1) * S); meta['far'] = dict(file='height_far.bin', minX=X0, minY=Y0, step=4, nx=NX, ny=NY, low=float(np.floor(F.min() - BASE + 150)))
    meta['splat'].update(minX=X0, minY=Y0, step=2, nx=n2x, ny=n2y); json.dump(meta, open(OUT + '/terrain.json', 'w'), indent=1)
    np.savez('/tmp/land.npz', F=Z, far=far, on=on, garden=garden, dry=dry); print({f: os.path.getsize(OUT + '/' + f) // 1000 for f in ('height_far.bin', 'height_near.f32', 'hills.png', 'splat_a.png', 'splat_b.png')}, 'kB')
