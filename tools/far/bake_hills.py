# Bakes the real hills round the map (1.4 to 30 km out) from the same Copernicus GLO-30 height files, seen from the same
# spot as bake_himalaya.py (place.json). Where the range's own mesh starts, farworld.js leaves the ring out (ringSector).
#   python3 -I tools/far/bake_hills.py mauntaains far terrain/terrain.json tools/far/place.json
# Out: far/hills.bin (heights, int16, see far/hills.json), far/hills_color.webp, far/hills_shape.webp (normal x and z, sun
#      reaches it). Laid out as farworld.js lays its ring: across = bearing from the middle of the baked land
#      (counter-clockwise from east), up = distance past its edge, s = out * v^2.1
import json, math, os, sys
import numpy as np, tifffile
from scipy.ndimage import map_coordinates, gaussian_filter, maximum_filter
from PIL import Image

SRC, OUT, META = sys.argv[1:4]; P = json.load(open(sys.argv[4]))
LAT0, LON0, FLOOR, R, BEND = P['lat'], P['lon'], P['floor'], 6371000.0, 0.13
ROUT, POW, NA, NR, BLEND, EDGE = 30000.0, 2.1, 1200, 151, 1400.0, -6.0
TW, TH = 6144, 1024
SUN_AZ, SUN_EL = 220.7, 30.9
b = json.load(open(META))['bounds']; HX, HY = (b['maxX'] - b['minX']) / 2, (b['maxY'] - b['minY']) / 2

big = np.full((7200, 10800), 900.0, np.float32)             # 27-29 N, 84-87 E
for la, lo in ((27, 85), (27, 86), (28, 84), (28, 85), (28, 86)):
    with tifffile.TiffFile(os.path.join(SRC, f'Copernicus_DSM_COG_10_N{la}_00_E{lo:03d}_00_DEM.tif')) as t:
        big[(28 - la) * 3600:(29 - la) * 3600, (lo - 84) * 3600:(lo - 83) * 3600] = t.pages[0].asarray()
M_LAT, M_LON = 110850.0, 111320.0 * math.cos(math.radians(LAT0))
TURN = math.radians(P['turn']); CT, ST = math.cos(TURN), math.sin(TURN)        
def real(x, n):
    x, n = x * CT + n * ST, n * CT - x * ST; return map_coordinates(big, [(29.0 - LAT0 - n / M_LAT) * 3600, (LON0 + x / M_LON - 84.0) * 3600], order=1, mode='nearest')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def r_edge(th):                                             # where the ray from the middle leaves the baked land
    c, s = np.abs(np.cos(th)), np.abs(np.sin(th)); return np.minimum(HX / np.maximum(c, 1e-9), HY / np.maximum(s, 1e-9)) - 18
def scene(h, r):                                            # as in bake_himalaya.py; ground under the valley floor less deep
    (a, b, k), (c, d, m) = P['near'], P['raise']; y = (h - FLOOR - r * r / (2 * R) * (1 - BEND)) * (k + (1 - k) * ss(a, b, r)) * (1 + (m - 1) * ss(c, d, r))
    return np.where(y < 0, y * (0.25 + 0.75 * ss(6000, 14000, r)), y)
def grid(nx, ny, half):
    th = (np.arange(nx) + half) / nx * 2 * np.pi; v = (np.arange(ny) + half) / (ny if half else ny - 1)
    T, V = np.meshgrid(th, v); S = ROUT * V ** POW; RR = r_edge(T) + S; return T, V, S, RR

# the mesh's heights: a point stands between the land at its place and the highest land of its cell, so ridges keep their crests
T, V, S, RR = grid(NA, NR, 0)
T4, V4, S4, R4 = grid(NA * 4, (NR - 1) * 4 + 1, 0); h4 = scene(real(R4 * np.cos(T4), R4 * np.sin(T4)), R4)
top = maximum_filter(h4, size=(5, 5), mode=('nearest', 'wrap'))[::4, ::4]; h = h4[::4, ::4]
k = 0.55 * ss(2500, 6000, S); hm = h * (1 - k) + top * k
os.makedirs(OUT, exist_ok=True); np.round(hm * 8).astype(np.int16).T.tofile(os.path.join(OUT, 'hills.bin'))     # NA rows of NR, eighths of a metre

# the pictures
T, V, S, RR = grid(TW, TH, 0.5); X, N = RR * np.cos(T), RR * np.sin(T); Hr = real(X, N).astype(np.float32)
f = ss(0, BLEND, S); Y = (EDGE + (scene(Hr, RR) - EDGE) * f).astype(np.float32)
wrap = lambda a: np.concatenate([a[:, -1:], a, a[:, :1]], 1)
def slope_of(Z):                                            # towards east and north
    du = (wrap(Z)[:, 2:] - wrap(Z)[:, :-2]) / 2; dv = np.gradient(Z, axis=0)
    xu, nu = (wrap(X)[:, 2:] - wrap(X)[:, :-2]) / 2, (wrap(N)[:, 2:] - wrap(N)[:, :-2]) / 2; xv, nv = np.gradient(X, axis=0), np.gradient(N, axis=0)
    det = xu * nv - nu * xv; return (du * nv - dv * nu) / det, (dv * xu - du * xv) / det
rng = np.random.default_rng(3)
def noise(size, seed):                                      # soft noise in the land's own metres, -1 to 1 (not stretched like the picture)
    g = gaussian_filter(np.random.default_rng(seed).standard_normal((1024, 1024)).astype(np.float32), 1.5, mode='wrap'); g /= 2 * g.std()
    return map_coordinates(g, [N / size * 4 % 1024, X / size * 4 % 1024], order=1, mode='wrap')
big1, mid1, fine1, tiny1 = noise(2600, 1), noise(700, 2), noise(170, 3), noise(45, 4)
gx, gn = slope_of(Y); rx, rn = slope_of(Hr); slope = np.hypot(rx, rn); He = Hr - FLOOR + 1340; south = np.clip(rn, -1, 1)
far = ss(9000, 3000, RR)                                    # fields and crowns only show close by
# trees stand on the land: a rough skin on the forest's normals
def cells(size, seed):                                      # a patchwork: each point's nearest random dot, as a number 0-1, and how near its border is
    g = np.random.default_rng(seed).random((256, 256, 3)).astype(np.float32); u, w = X / size, N / size; i, j = np.floor(u).astype(int), np.floor(w).astype(int)
    d1 = np.full(X.shape, 9.0, np.float32); d2 = d1.copy(); idn = np.zeros_like(d1)
    for a in (-1, 0, 1):
        for c in (-1, 0, 1):
            q = g[(i + a) % 256, (j + c) % 256]; d = np.hypot(i + a + q[..., 0] - u, j + c + q[..., 1] - w); m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d)); idn = np.where(m, q[..., 2], idn); d1 = np.where(m, d, d1)
    return idn, d2 - d1
L = lambda *c: np.array(c, np.float32); mix = lambda a, c, t: a + (c - a) * np.clip(t, 0, 1)[..., None]
idn, brd = cells(62, 5)                                     # fields after the rice harvest: stubble, bare soil, mustard, young wheat
pal = np.stack([L(0.205, 0.155, 0.074), L(0.160, 0.118, 0.060), L(0.115, 0.080, 0.045), L(0.085, 0.108, 0.030), L(0.150, 0.138, 0.026), L(0.225, 0.172, 0.086)])
pal = pal * L(0.86, 0.88, 0.74)
field = pal[(idn * 5.999).astype(int)]; mean = pal.mean(0); field = mean + (field - mean) * (0.85 * far)[..., None]
col = field * (1 + 0.12 * fine1 + 0.10 * mid1)[..., None]
col = mix(col, L(0.050, 0.066, 0.024), 0.75 * ss(0.08, 0.02, brd) * far * ss(-0.3, 0.5, mid1))                 # hedges and bunds
step = np.abs((Hr / 16 + 0.6 * fine1) % 1 - 0.5) * 2                                                           # terrace walls along the slope
terr = ss(0.10, 0.22, slope); col = mix(col, L(0.078, 0.078, 0.030), 0.55 * terr * ss(0.62, 0.95, step) * far)
col = mix(col, L(0.092, 0.094, 0.034), 0.5 * terr)
wood = ss(-0.12, 0.16, 0.55 * big1 + 0.35 * mid1 + 0.18 * fine1 + 1.7 * (slope - 0.34) - 0.35 * south + (He - 1950) / 800 + 0.05)
wood = np.clip(np.maximum(wood * ss(0.03, 0.09, slope), 0.85 * ss(0.62, 0.8, 0.6 * fine1 + 0.5 * tiny1 + 0.3 * mid1)), 0, 1)     # groves on the flat
crown = 1 + (0.38 * tiny1 + 0.22 * fine1) * ss(16000, 4000, RR) + 0.10 * mid1
pine = mix(np.broadcast_to(L(0.036, 0.054, 0.016), X.shape + (3,)), L(0.022, 0.038, 0.014), ss(1900, 2400, He + 150 * mid1)) * crown[..., None]
pine = mix(pine, L(0.072, 0.060, 0.018), 0.35 * ss(0.4, 0.9, fine1 + 0.4 * tiny1))
col = mix(col, pine, wood)
col = mix(col, L(0.115, 0.100, 0.078), ss(0.85, 1.2, slope + 0.1 * tiny1) * 0.8)                               # slips and cliffs
out = ss(4500, 7500, RR)                                  # far out: the range's own colours (bake_himalaya.py), so the two meet unseen
fir = L(0.026, 0.036, 0.020) * (1 + 0.25 * fine1)[..., None]; hay = L(0.135, 0.108, 0.060) * (1 + 0.2 * mid1)[..., None]
high = mix(hay, fir, ss(4000, 3700, Hr + 160 * big1 + 120 * mid1 + 220 * south) * ss(1.35, 0.95, slope) * ss(-0.9, 0.1, mid1 - 0.6 * south + 0.5))
col = mix(col, high, out)
# towns and hamlets: roofs and walls as specks, thicker on flat ground, thin on the spurs
town = np.clip(ss(0.10, 0.03, slope) * (ss(-0.1, 0.8, big1 + 0.35 * mid1) * 0.55) + 0.35 * ss(0.45, 0.9, mid1 + 0.3 * big1) * ss(0.30, 0.15, slope), 0, 1) * (1 - wood) * ss(300, 900, S) * (1 - out)
hid, hb = cells(26, 9); roof = np.stack([L(0.50, 0.47, 0.43), L(0.42, 0.24, 0.15), L(0.36, 0.36, 0.38), L(0.55, 0.45, 0.30), L(0.26, 0.17, 0.12)])[((hid * 977) % 1 * 4.999).astype(int)]
house = (hid < 0.62 * town) * ss(0.10, 0.30, hb)
col = mix(col, roof, 0.9 * house * ss(14000, 6000, RR)); col = mix(col, L(0.27, 0.235, 0.20), 0.45 * town * ss(5000, 12000, RR))
col = mix(col, 0.35 * col + 0.65 * L(0.155, 0.142, 0.056) * (1 + 0.16 * mid1 + 0.12 * fine1)[..., None], 0.8 * ss(1700, 0, S))      # by the baked land: its own dry grass
near = ss(2600, 1200, S); grove = np.clip(ss(0.0, 0.22, 0.45 * big1 + 0.5 * mid1 + 0.30 * fine1 + 0.6 * slope - 0.10) + 0.3 * wood, 0, 1); col = mix(col, pine * 1.25, 0.9 * near * grove)      # and its woods, in patches as they stand there
print('wood', float(wood.mean()), 'town', float(town.mean()))
rough = wood * ss(14000, 3000, RR) * 0.30; tn = gaussian_filter(rng.standard_normal(X.shape).astype(np.float32), 0.7); tn2 = np.roll(tn, 7, 0)
nl = np.sqrt((gx + rough * tn) ** 2 + (gn + rough * tn2) ** 2 + 1); NX, NZ = -(gx + rough * tn) / nl, (gn + rough * tn2) / nl

# does the sun reach it: walk towards the sun over the same land
def at(x, n):
    r = np.hypot(x, n); th = np.arctan2(n, x) % (2 * np.pi); s = np.maximum(0, r - r_edge(th))
    return map_coordinates(Y, [np.minimum((s / ROUT) ** (1 / POW), 1) * TH - 0.5, th / (2 * np.pi) * TW - 0.5], order=1, mode='nearest')
ux, un = math.sin(math.radians(SUN_AZ)), math.cos(math.radians(SUN_AZ)); hz = np.full(Y.shape, -9.0, np.float32); t = 60.0
for _ in range(26): hz = np.maximum(hz, (at(X + ux * t, N + un * t) - Y) / t); t *= 1.2
sun = np.clip((math.tan(math.radians(SUN_EL)) - hz) / 0.05 + 0.5, 0, 1); print('sunlit', float(sun.mean()))
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
enc = lambda a, lo, hi: np.round(np.clip((a - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
Image.fromarray(enc(srgb(col), 0, 1)[::-1], 'RGB').save(os.path.join(OUT, 'hills_color.webp'), quality=86, method=4)
Image.fromarray(np.stack([enc(NX, -1, 1), enc(NZ, -1, 1), enc(sun, 0, 1)], 2)[::-1], 'RGB').save(os.path.join(OUT, 'hills_shape.webp'), quality=90, method=4)
json.dump(dict(note='The hills round Bhaktapur from Copernicus GLO-30 (tools/far/bake_hills.py): int16 eighths of a metre above BASE, around x out', around=NA, rings=NR, out=ROUT, pow=POW, unit=0.125, cut=[P['rangeFrom'] + 700, *P['ringSector']], sun=[SUN_AZ, SUN_EL]), open(os.path.join(OUT, 'hills.json'), 'w'))
