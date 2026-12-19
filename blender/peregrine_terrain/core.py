# Peregrine Terrain: the maths, kept apart from Blender's UI so a script can run it headless.
# Land shapes come from A.N.T. Landscape objects (one per terrain type, made and eroded by that add-on);
# this file blends them by the zones you drag around, carves the road and the river exactly the way the
# game does (the numbers come from the game: tools/export_terrain_fields.mjs), and works out which ground
# (grass, soil, rock, gravel, city ground) covers each spot.
import json, os
import numpy as np

TYPES = ('city', 'river', 'mountain')
GROUNDS = ('grass', 'soil', 'rock', 'gravel', 'city')

# One look per terrain type. land_m: how high its land rises above the road's own smooth level (metres).
# ant: the A.N.T. Landscape settings that make its shape. erode: A.N.T. eroder passes (0 = none).
# rise_m: over how many metres past the wall its land climbs to full height (short = steep cut banks by the road).
PRESETS = {
    'city': dict(land_m=9.0, ant=dict(noise_type='hetero_terrain', basis_type='BLENDER', noise_size=0.55, noise_depth=6,
                                      dimension=1.0, lacunarity=2.0, offset=0.7, height=0.5, random_seed=11, edge_falloff='0'), erode=0, rise_m=140),
    'river': dict(land_m=24.0, ant=dict(noise_type='hybrid_multi_fractal', basis_type='PERLIN_NEW', noise_size=0.45, noise_depth=7,
                                        dimension=0.9, lacunarity=2.1, offset=0.8, gain=1.0, height=0.5, random_seed=23, edge_falloff='0'), erode=2, rise_m=120),
    'mountain': dict(land_m=80.0, ant=dict(noise_type='ridged_multi_fractal', basis_type='PERLIN_NEW', noise_size=0.38, noise_depth=8,
                                           dimension=0.95, lacunarity=2.0, offset=1.0, gain=2.4, height=0.5, random_seed=37, edge_falloff='0'), erode=4, rise_m=90),
}

def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- the game's fields
def load_fields(src):
    meta = json.load(open(os.path.join(src, 'fields.json')))
    keys = meta['keys']
    out = {'meta': meta}
    for g in ('near', 'far'):
        G = meta[g]
        a = np.fromfile(os.path.join(src, G['file']), dtype=np.float32).reshape(G['ny'], G['nx'], len(keys))
        out[g] = {k: a[:, :, i].astype(np.float64) for i, k in enumerate(keys)}
        xs = G['minX'] + np.arange(G['nx']) * G['step']; ys = G['minY'] + np.arange(G['ny']) * G['step']
        out[g]['X'], out[g]['Y'] = np.meshgrid(xs, ys)
        out[g]['grid'] = G
    return out

def combine(f, hills, BASE, F=None):
    """The game's own rule (trackmesh.js combine): land on top of the road's level, then the road's ground, then the river.
    The fields hold heights above sea level; the result is metres above the game's BASE (the scene's zero)."""
    h = f['C'] + (f['F'] if F is None else F) * hills
    h = BASE - 5 + (h - BASE + 5) * f['E']
    bed = np.where(np.isnan(f['bed']), np.inf, f['bed'] * (1 - f['s']) + h * f['s'])
    road = ~np.isnan(f['road'])
    h = np.where(road, np.nan_to_num(f['road']) + (h - np.nan_to_num(f['road'])) * f['wR'], h)
    h = np.where(f['river'] > 0.5, np.minimum(h, bed), h)
    return h - BASE

# ---------------------------------------------------------------- zones
def zone_weights(F, zones, base=0.35):
    """Which terrain type owns each spot: the lap's own parts (weakly) plus every zone you placed (strongly)."""
    X, Y = F['X'], F['Y']
    w = np.stack([F['city'] * base, F['riverPart'] * base, F['mountain'] * base], -1)
    for z in zones:  # z: dict(type, x, y, radius, strength)
        d2 = ((X - z['x']) ** 2 + (Y - z['y']) ** 2) / max(z['radius'], 1.0) ** 2
        w[:, :, TYPES.index(z['type'])] += z['strength'] * np.exp(-d2)
    return w / np.maximum(w.sum(-1, keepdims=True), 1e-6)

# ---------------------------------------------------------------- landscapes
def blur(a):
    p = np.pad(a, 1, mode='edge')
    return (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 8

class Landscape:
    """An A.N.T. landscape object read back as a square height grid over the world bounds (bilinear lookups)."""
    def __init__(self, co, maps, bounds):
        n = int(round(np.sqrt(len(co))))
        order = np.lexsort((co[:, 0], co[:, 1]))          # rows by y, then x
        self.z = co[order, 2].reshape(n, n)
        lo, hi = np.percentile(self.z, 2), np.percentile(self.z, 98)
        self.z = (self.z - lo) / max(hi - lo, 1e-6)         # 0..1 (a little over at the peaks)
        for _ in range(2): self.z = blur(self.z)               # the eroder leaves grid-aligned steps; soften them
        self.maps = {k: blur(blur(blur(v[order].reshape(n, n)))) for k, v in maps.items()}
        self.n = n
        b = bounds; self.x0, self.y0 = b['minX'], b['minY']
        self.size = max(b['maxX'] - b['minX'], b['maxY'] - b['minY'])

    def _bil(self, a, X, Y):
        fx = np.clip((X - self.x0) / self.size * (self.n - 1), 0, self.n - 1.001)
        fy = np.clip((Y - self.y0) / self.size * (self.n - 1), 0, self.n - 1.001)
        i, j = fx.astype(int), fy.astype(int); u, v = fx - i, fy - j
        return (a[j, i] * (1 - u) * (1 - v) + a[j, i + 1] * u * (1 - v) + a[j + 1, i] * (1 - u) * v + a[j + 1, i + 1] * u * v)

    def height(self, X, Y): return self._bil(self.z, X, Y)
    def map(self, name, X, Y): return self._bil(self.maps[name], X, Y) if name in self.maps else np.zeros_like(X)

def wall_distance(F):
    """Metres from the nearest wall, read back from the game's own fade (F = smoothstep((d - 15) / 200))."""
    f = np.clip(F['F'], 0, 1)
    t = 0.5 - np.sin(np.arcsin(np.clip(1 - 2 * f, -1, 1)) / 3)
    return 15 + 200 * t

def land_height(F, W, lands, presets=PRESETS):
    """The land each zone's type makes, blended by the zones, and how fast it rises away from the road."""
    hills = np.zeros_like(F['X']); reach = np.zeros_like(F['X'])
    for k, t in enumerate(TYPES):
        hills += W[:, :, k] * presets[t]['land_m'] * lands[t].height(F['X'], F['Y'])
        reach += W[:, :, k] * presets[t]['rise_m']
    d = wall_distance(F)
    return hills, smooth((d - 10) / reach)

def keep_view(F, H, road, margin=15.0, start=25.0, fade=60.0, rise_deg=1.2):
    """The Himalayas must stay in sight from the top of the loop. North of its highest point, land that would climb
    above a line from the top (minus a margin) rising at rise_deg is pressed down to a quarter of its excess, so hills
    stay rolling but sit under the far peaks (they start about 3.7 degrees up). It eases in from `start` metres past
    the top over `fade` metres, and never touches the road's own ground."""
    top = max(road, key=lambda q: q[2])
    d = np.hypot(F['X'] - top[0], F['Y'] - top[1])
    cap = top[2] - margin + d * np.tan(np.radians(rise_deg))
    w = smooth((F['Y'] - top[1] - start) / fade) * F['wR']
    over = np.maximum(H - cap, 0)
    return H - over * 0.75 * w

# ---------------------------------------------------------------- which ground where
def value_noise(X, Y, scale, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((64, 64))
    fx, fy = X / scale, Y / scale
    i, j = np.floor(fx).astype(int), np.floor(fy).astype(int); u, v = smooth(fx - i), smooth(fy - j)
    a = lambda di, dj: g[(j + dj) % 64, (i + di) % 64]
    return a(0, 0) * (1 - u) * (1 - v) + a(1, 0) * u * (1 - v) + a(0, 1) * (1 - u) * v + a(1, 1) * u * v

def fbm(X, Y, scale, seed, octaves=4):
    s, amp, tot = 0, 1, 0
    for o in range(octaves):
        s += amp * value_noise(X, Y, scale / 2 ** o, seed + o); tot += amp; amp *= 0.5
    return s / tot

def fields(X, Y, seed=5):
    """Farm plots of the valley: a rotated grid of fields 30-55 m long, each one ploughed soil or grass, soft edges."""
    a = np.radians(24); u = X * np.cos(a) + Y * np.sin(a); v = -X * np.sin(a) + Y * np.cos(a)
    v = v + 6 * np.sin(u / 90)                                   # rows follow the land a little, not ruler-straight
    cu, cv = np.floor(u / 42), np.floor(v / 28)
    r = (np.sin(cu * 12.9898 + cv * 78.233 + seed) * 43758.5453) % 1
    fu, fv = (u / 42) % 1, (v / 28) % 1
    edge = smooth(np.minimum(np.minimum(fu, 1 - fu) * 42, np.minimum(fv, 1 - fv) * 28) / 2.5)   # grass bunds between plots
    return (r < 0.45) * edge

def ground_weights(F, H, W, step, lands):
    """Weights of the five grounds (grass, soil, rock, gravel, city) at every grid point, plus wet and cavity."""
    X, Y = F['X'], F['Y']
    gy, gx = np.gradient(H, step)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    lap = (np.roll(H, 1, 0) + np.roll(H, -1, 0) + np.roll(H, 1, 1) + np.roll(H, -1, 1) - 4 * H) / step ** 2
    cavity = np.clip(lap * 40, -1, 1)                       # + hollows, - ridges
    n1, n2 = fbm(X, Y, 60, 1), fbm(X, Y, 18, 7)
    wc, wr, wm = W[:, :, 0], W[:, :, 1], W[:, :, 2]
    scree = lands['mountain'].map('scree', X, Y) * wm
    flow = lands['mountain'].map('water', X, Y) * wm + lands['river'].map('water', X, Y) * wr
    rock = smooth((slope - (44 - 6 * wm)) / 10) * (0.55 + 0.45 * n2)
    rock = np.maximum(rock, smooth((scree - 0.35) / 0.4) * 0.5 * smooth((slope - 30) / 10))
    rd = F['riverDist']
    gravel = smooth((17 - rd) / 7) * (0.7 + 0.3 * n2)
    gravel = np.maximum(gravel, wr * smooth((4 - np.abs(F['roadDist'])) / 3) * 0.6)      # river part's shoulders
    # city ground only where the town is (by the road); further out the city zone is fields of soil and grass
    dwall = wall_distance(F)
    town = smooth((120 - dwall) / 60)
    city = wc * town * (0.55 + 0.45 * smooth((n1 - 0.35) / 0.3)) * (1 - rock)
    bank = smooth((slope - 34) / 10) * (1 - rock)                                         # steep earth banks: bare soil
    soil = (smooth((5 - F['roadDist']) / 4) * 0.7 + bank * 0.9                                          # worn shoulders by the road
            + smooth((n1 - 0.55) / 0.15) * 0.6 + wc * (1 - town) * fields(X, Y) * 0.9 + smooth((flow - 0.2) / 0.5) * 0.5 + np.clip(-cavity, 0, 1) * 0.3 * wm)
    grass = np.clip(1.0 - 0.6 * smooth((slope - 30) / 15), 0.05, 1) * (0.6 + 0.4 * n2) * (1 - 0.5 * wc)
    Wg = np.stack([grass, soil, rock * 1.6, gravel * 1.8, city * 1.4], -1)
    Wg = Wg ** 2                                              # crisper borders, still soft
    Wg /= np.maximum(Wg.sum(-1, keepdims=True), 1e-6)
    wet = np.clip(smooth((14 - rd) / 10) + smooth((flow - 0.3) / 0.6) * 0.4, 0, 1)
    return Wg, wet, cavity, slope

def resample(a, F_src, X, Y):
    G = F_src['grid']
    fx = np.clip((X - G['minX']) / G['step'], 0, G['nx'] - 1.001); fy = np.clip((Y - G['minY']) / G['step'], 0, G['ny'] - 1.001)
    i, j = fx.astype(int), fy.astype(int); u, v = fx - i, fy - j
    if a.ndim == 3: u, v = u[..., None], v[..., None]
    return a[j, i] * (1 - u) * (1 - v) + a[j, i + 1] * u * (1 - v) + a[j + 1, i] * (1 - u) * v + a[j + 1, i + 1] * u * v
