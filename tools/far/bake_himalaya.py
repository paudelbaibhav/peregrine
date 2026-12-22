# Bakes the real Himalaya, as seen from a valley close under it, out of the Copernicus GLO-30 height files (30 m between points).
#   python3 -m pip install tifffile imagecodecs numpy scipy pillow
#   python3 -I tools/far/bake_himalaya.py mauntaains far tools/far/place.json
# In:  Copernicus_DSM_COG_10_N27_00_E085_00_DEM.tif and N27 E086, N28 E084, N28 E085, N28 E086 (206 MB, never loaded by the game)
# Out: far/hima.bin (the mesh), far/hima.json, far/hima_shape.webp (normal x and z, sun reaches it),
#      far/hima_color.webp (snow, rock, fir forest and alpine grass), far/hima_sky.webp (how much sky a point sees)
#
# Everything is laid out as you look at it: across = compass bearing, up = distance (finer close by). The Earth's curve
# (less the bend of light in the air) is taken off the heights, then they are shaped as place.json says (shape() below).
# Each mesh point is moved to the highest-looking spot of its cell, so the skyline is the real one; what no spot of the
# map can see is left out.
import json, math, os, sys
import numpy as np, tifffile
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image

SRC, OUT, P = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
LAT0, LON0, TURN, FLOOR, R, BEND = P['lat'], P['lon'], P['turn'], P['floor'], 6371000.0, 0.13
AZ0, AZ1, R0, R1 = -104.0, 98.0, float(P['rangeFrom']), 105000.0          # degrees from the game's north, metres
TW, TH = 5120, 1536
SUN_AZ, SUN_EL = 220.7, 30.9                                # the game's sun (sun.js: Nov 20, 2:15 PM)

tiles = {}
for la, lo in ((27, 85), (27, 86), (28, 84), (28, 85), (28, 86)):
    f = os.path.join(SRC, f'Copernicus_DSM_COG_10_N{la}_00_E{lo:03d}_00_DEM.tif')
    with tifffile.TiffFile(f) as t: tiles[(la, lo)] = t.pages[0].asarray().astype(np.float32)
big = np.full((7200, 10800), np.nan, np.float32)            # 27-29 N (row 0 = 29 N), 84-87 E
for (la, lo), a in tiles.items(): big[(28 - la) * 3600:(29 - la) * 3600, (lo - 84) * 3600:(lo - 83) * 3600] = a
hole = np.isnan(big); big[hole] = 900.0                     # 27-28 N, 84-85 E was not asked for: low hills, out of sight

def height(az, r):                                          # metres above the sea at a bearing (deg) and distance (m)
    a, d = np.radians(az + TURN), r / R
    la0, lo0 = math.radians(LAT0), math.radians(LON0)
    la = np.arcsin(math.sin(la0) * np.cos(d) + math.cos(la0) * np.sin(d) * np.cos(a))
    lo = lo0 + np.arctan2(np.sin(a) * np.sin(d) * math.cos(la0), np.cos(d) - math.sin(la0) * np.sin(la))
    row, col = (29.0 - np.degrees(la)) * 3600, (np.degrees(lo) - 84.0) * 3600
    out = map_coordinates(big, [row, col], order=1, mode='nearest')
    return out
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def shape(r):                                               # gentler than real close by (an open valley), taller far out
    (a, b, k), (c, d, m) = P['near'], P['raise']; return (k + (1 - k) * ss(a, b, r)) * (1 + (m - 1) * ss(c, d, r))
def lift(h, r): return (h - FLOOR - r * r / (2 * R) * (1 - BEND)) * shape(r)       # scene height
def ends(a):                                                # the range sinks behind the hills at its two ends instead of being cut
    t = np.clip(np.minimum(a - AZ0, AZ1 - a) / 9.0, 0, 1); return t * t * (3 - 2 * t)

k = math.log(R1 / R0)
az = AZ0 + (np.arange(TW) + 0.5) / TW * (AZ1 - AZ0)
rr = R0 * np.exp((np.arange(TH) + 0.5) / TH * k)
A, D = np.meshgrid(az, rr)                                  # rows: near to far
Hs = height(A, D); Y = (lift(Hs, D) * ends(A)).astype(np.float32)
print('highest', Hs.max(), 'missing data in sight', float(np.mean(height(A[::8, ::8], D[::8, ::8]) == 900.0)))

# normals of the raised land, in the scene's axes (x east, y up, z south)
drow = np.gradient(Y, axis=0) / np.gradient(rr)[:, None]
dcol = np.gradient(Y, axis=1) / (np.radians((AZ1 - AZ0) / TW) * D)
ca, sa = np.cos(np.radians(A)), np.sin(np.radians(A))
gx, gn = drow * sa + dcol * ca, drow * ca - dcol * sa       # slope towards the east and the north
nl = np.sqrt(gx * gx + gn * gn + 1); NX, NZ = -gx / nl, gn / nl

# does the sun reach it (over the raised land), and how much sky it sees: walks over the land in local metres
X, N = D * sa, D * ca
def at(x, n):                                               # scene height at local metres east, north
    r = np.hypot(x, n); a = np.degrees(np.arctan2(x, n))
    c = (a - AZ0) / (AZ1 - AZ0) * TW - 0.5; w = np.log(np.maximum(r, 1) / R0) / k * TH - 0.5
    return map_coordinates(Y, [w, c], order=1, mode='nearest')
def walk(bearing, steps, grow, first):
    ux, un = math.sin(math.radians(bearing)), math.cos(math.radians(bearing)); best = np.full(Y.shape, -9.0, np.float32); t = first
    for _ in range(steps):
        best = np.maximum(best, (at(X + ux * t, N + un * t) - Y) / t); t *= grow
    return best                                             # tangent of the horizon that way
hs = walk(SUN_AZ, 30, 1.2, 70.0); ts = math.tan(math.radians(SUN_EL))
sun = np.clip((ts - hs) / 0.06 + 0.5, 0, 1)
sky = np.zeros_like(Y)
for b in range(0, 360, 60): h = np.maximum(walk(b + 17, 9, 1.9, 90.0), 0); sky += 1 / (1 + h * h) / 6
print('sunlit', float(sun.mean()), 'sky', float(sky.mean()))

# what lies on it: worked out from the real heights and slopes. Late November: the monsoon's snow has settled, lying whole
# above about 5000 m, lower on the shaded sides and in gullies, gone from walls steeper than about 50 degrees
Yr = Hs.astype(np.float32); ry = np.gradient(Yr, axis=0) / np.gradient(rr)[:, None]; rx = np.gradient(Yr, axis=1) / (np.radians((AZ1 - AZ0) / TW) * D)
slope = np.hypot(rx, ry); south = np.clip(-(ry * ca - rx * sa) * -1, -2, 2)       # > 0: the ground falls away to the south
rng = np.random.default_rng(7)
def grain(s):                                               # soft noise about s pixels across, -1 to 1
    a = gaussian_filter(rng.standard_normal((TH // max(1, s // 3) + 4, TW // max(1, s // 3) + 4)).astype(np.float32), 1.2)
    a = np.asarray(Image.fromarray(a).resize((TW, TH), Image.BICUBIC)); return a / (2 * a.std())
n1, n2, n3 = grain(90), grain(24), grain(6)
# ribs and gullies finer than 30 m points can hold: they run down the slope, so on the faces turned to the map they run
# along the picture's columns. ribs > 0 on a rib, < 0 in a gully; they shape the slopes and say where snow can lie
def streak(u, v, seed): a = gaussian_filter(np.random.default_rng(seed).standard_normal(Y.shape).astype(np.float32), (v, u)); return a / a.std()
ribs = 0.62 * streak(0.6, 1.8, 1) + 0.55 * streak(1.3, 3.5, 2) + 0.45 * streak(3.0, 6, 3)
beds = np.sin((Yr + 0.35 * D * ca) / 38 + 2.0 * n1 + 1.2 * n2)                          # ledges along the beds of rock hold snow
steep = np.clip((slope - 0.18) / 0.8, 0, 1)
hollow = np.clip((gaussian_filter(Yr, 5) - Yr) / 60, -1, 1)  # > 0 in gullies and at the foot of walls
line = 4300 + 260 * n1 + 160 * n2 + 330 * np.clip(south, -1, 1) - 380 * hollow
bare = ss(1.02, 1.30, slope + 0.26 * ribs * steep + 0.10 * beds + 0.05 * n2 - 0.45 * hollow - 0.18 * ss(6000, 7200, Yr))      # too steep to hold it
snow = ss(-140, 260, Yr - line) * (1 - 0.92 * bare); dust = 0.75 * ss(-750, 50, Yr - line - 330 * ribs * steep + 150 * n2) * ss(1.3, 0.5, slope + 0.25 * ribs)
snow = np.clip(np.maximum(snow, dust), 0, 1)[..., None]
band = 0.5 + 0.5 * np.sin((Yr + 0.35 * (D * ca)) / 95 + 2.5 * n1 + n2)                # the beds of rock, dipping north
L = lambda *c: np.array(c, np.float32)
rock = L(0.115, 0.105, 0.098) * (0.62 + 0.45 * band + 0.18 * n3 + 0.16 * ribs * steep)[..., None]
rock = rock + (L(0.17, 0.135, 0.10) - rock) * (0.5 * ss(0.2, 1.2, n1))[..., None]      # the warmer beds
grass = L(0.135, 0.108, 0.060) * (1 + 0.2 * n2 + 0.12 * n3 + 0.30 * ribs * steep)[..., None]; fir = L(0.026, 0.036, 0.020) * (1 + 0.25 * n3)[..., None]
col = grass + (rock - grass) * np.clip(ss(0.55, 0.95, slope + 0.25 * ribs * steep) + ss(3850, 4300, Yr + 200 * n2), 0, 1)[..., None]
col = col + (fir - col) * (ss(4000, 3700, Yr + 160 * n1 + 120 * n2 + 220 * np.clip(south, -1, 1)) * ss(1.35, 0.95, slope) * ss(-0.9, 0.1, n2 - 0.6 * south + 0.5))[..., None]
col = col + (L(0.58, 0.61, 0.66) * (1 + 0.03 * n3 + 0.12 * ribs * steep)[..., None] - col) * snow
print('snow', float(snow.mean()))

# the mesh: columns every 0.1 degree, rings closer together near by; each point at the highest-looking spot of its cell
NC, NR = 2021, 200
caz = np.linspace(AZ0, AZ1, NC); edge = R0 * np.exp(np.linspace(0, 1, NR + 1) * k); SUB = 10
rs = np.stack([edge[:-1] + (edge[1:] - edge[:-1]) * (s + 0.5) / SUB for s in range(SUB)], 1)            # NR x SUB
ang = np.empty((NC, NR), np.float32); rad = np.empty((NC, NR), np.float32); ym = np.empty((NC, NR), np.float32)
for i, a in enumerate(caz):
    h = lift(height(np.full(rs.shape, a), rs), rs) * ends(a); t = (h - 40.0) / rs; j = t.argmax(1); q = np.arange(NR)
    ang[i], rad[i], ym[i] = t[q, j], rs[q, j], h[q, j]
# seen from the map: the eye may stand up to 1.7 km off the middle and 80 m up, so a point counts as hidden only when it
# lies well under the skyline in front of it (also three degrees to either side)
front = np.maximum.accumulate(np.concatenate([np.full((NC, 1), -9, np.float32), ang[:, :-1]], 1), axis=1)
for s in range(3, 31, 3): front = np.minimum(front, np.minimum(np.roll(front, s, 0), np.roll(front, -s, 0)))
seen = ang > front - 0.04
keep = np.zeros((NC - 1, NR - 1), bool)
keep |= seen[:-1, :-1] | seen[1:, :-1] | seen[:-1, 1:] | seen[1:, 1:]
idx = []
use = np.full((NC, NR), -1, np.int64); order = []
def vid(i, j):
    if use[i, j] < 0: use[i, j] = len(order); order.append((i, j))
    return use[i, j]
for j in range(NR - 2, -1, -1):                             # far rings first: drawn in this order, near land covers far land
    for i in np.nonzero(keep[:, j])[0]:
        a, b, c, d = vid(i, j), vid(i + 1, j), vid(i, j + 1), vid(i + 1, j + 1); idx += [a, b, c, b, d, c]
o = np.array(order); th = np.radians(caz[o[:, 0]]); r_ = rad[o[:, 0], o[:, 1]]; y_ = ym[o[:, 0], o[:, 1]]
pos = np.stack([r_ * np.sin(th), y_, -r_ * np.cos(th)], 1)
uv = np.stack([(caz[o[:, 0]] - AZ0) / (AZ1 - AZ0), np.log(r_ / R0) / k], 1)
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'hima.bin'), 'wb') as f:
    f.write(pos.astype(np.float32).tobytes())
    f.write(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16).tobytes()); f.write(np.array(idx, np.uint32).tobytes())
nl_y = lambda x, z: np.sqrt(np.maximum(1 - x * x - z * z, 0.01))
enc = lambda a, lo, hi: np.round(np.clip((a - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
cut = 0.12 + 0.68 * steep; t = cut * np.gradient(ribs, axis=1) / np.gradient(ribs, axis=1).std()                 # their side slopes
up = nl_y(NX, NZ); fx, fz = NX / up - t * ca, NZ / up - t * sa; q = np.sqrt(fx * fx + fz * fz + 1); NX, NZ = fx / q, fz / q
img = np.stack([enc(NX, -1, 1), enc(NZ, -1, 1), enc(sun, 0, 1), enc(sky, 0, 1)], 2)[::-1]                # top row = farthest
Image.fromarray(img[..., :3], 'RGB').save(os.path.join(OUT, 'hima_shape.webp'), quality=93, method=4)
Image.fromarray(img[..., 3], 'L').resize((TW // 2, TH // 2), Image.LANCZOS).save(os.path.join(OUT, 'hima_sky.webp'), quality=85, method=4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
Image.fromarray(np.round(np.clip(srgb(col), 0, 1) * 255).astype(np.uint8)[::-1], 'RGB').save(os.path.join(OUT, 'hima_color.webp'), quality=88, method=4)
sky_line = np.degrees(np.arctan(ang.max(1)))
json.dump(dict(note='The Himalaya from Copernicus GLO-30 (tools/far/bake_himalaya.py). mesh: float32 x y z, uint16 u v, uint32 triangles, far to near.',
  credit='produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
  points=len(order), triangles=len(idx) // 3, az=[AZ0, AZ1], range=[R0, R1], place=P, sun=[SUN_AZ, SUN_EL],
  skyline=[round(float(x), 2) for x in sky_line[::10]]), open(os.path.join(OUT, 'hima.json'), 'w'), indent=0)
print(len(order), 'points', len(idx) // 3, 'triangles; skyline max %.1f deg at %.1f' % (sky_line.max(), caz[sky_line.argmax()]))
