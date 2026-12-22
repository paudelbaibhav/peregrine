# Puts the pictures of make_rooms.py and make_fronts.py into two layers of the houses' texture array (houses/tex/):
#   rooms_albedo   4 x 4 rooms: colour = the light coming out of the room x GAIN (sRGB), alpha = 255
#   rooms_normal   r g the surface's normal (x, up), b how deep the room is there (0 the opening, 1 its back wall), a 255
#   fronts_albedo  curtains, shutters, doors and hung things (CELLS in make_fronts.py): colour, alpha = roughness
#   fronts_normal  r g normal, b cut-out (255 solid), a AO
# They take the place of the 'dark' and 'gold' layers, which were one flat colour each (the game paints those two itself
# now), so the city's textures take no more memory than before. Writes layers.json too.
#   python -I tools/houses/pack_rooms.py ROOMS_DIR FRONTS_DIR          (needs opencv-python-headless, numpy, pillow)
import sys, os, json
import numpy as np, cv2
from PIL import Image
RD, FD = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'houses', 'tex')
S = 2048; GAIN = 2.5            # (GAIN: must match housemat.js OPENINGS.stored)
srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, None) ** (1 / 2.4) - 0.055)
def rd(p):
    a = cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; return np.dstack([a[..., 2], a[..., 1], a[..., 0]] + ([a[..., 3]] if a.shape[2] == 4 else []))
def fit(a, w, h): return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if a.shape[1] >= w else cv2.INTER_CUBIC)
def save(arr, name, q, aq): Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name + '.webp'), quality=q, alpha_quality=aq, method=6)

names = json.load(open(os.path.join(RD, 'rooms.json'))); assert len(names) == 16
A, N = np.ones((S, S, 4), np.float32), np.ones((S, S, 4), np.float32)
for k, n in enumerate(names):
    y, x = (k // 4) * 512, (k % 4) * 512; c, g = rd(f'{RD}/{n}_col.png'), rd(f'{RD}/{n}_geo.png')
    A[y:y + 512, x:x + 512, :3] = srgb(np.clip(fit(c[..., :3], 512, 512) * GAIN, 0, 1)); g = fit(g, 512, 512); N[y:y + 512, x:x + 512, 0], N[y:y + 512, x:x + 512, 1], N[y:y + 512, x:x + 512, 2] = g[..., 1], g[..., 2], g[..., 0]
save(A, 'rooms_albedo', 88, 60); save(N, 'rooms_normal', 90, 60)

F = json.load(open(os.path.join(FD, 'fronts.json'))); A, N = np.ones((S, S, 4), np.float32) * 0.5, np.ones((S, S, 4), np.float32); N[..., :2] = 0.5
for n, f in F.items():
    x, y, w, h = [v * 32 for v in f['cell']]; c, g = fit(rd(f'{FD}/{n}_col.png'), w, h), fit(rd(f'{FD}/{n}_geo.png'), w, h); al = np.clip(c[..., 3], 0, 1); col = c[..., :3] / np.maximum(al, 0.02)[..., None]
    if al.min() < 0.5:           # spread the colour out past the cut-out's edge, or its small copies get a dark rim
        solid = (al > 0.6).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); idx = np.zeros(lab.max() + 1, np.int64); fl = np.flatnonzero(solid.ravel()); idx[lab.ravel()[fl]] = fl; near = idx[lab]; col = col.reshape(-1, 3)[near]; g = g.reshape(-1, g.shape[2])[near]
    else: al = np.ones_like(al)
    if n in ('fruit', 'rice', 'dal', 'bean', 'peas'): col = col * (0.25 + 0.75 * al)[..., None]; al = np.ones_like(al)      # heaped goods: dark between them, not holes
    A[y:y + h, x:x + w, :3] = srgb(np.clip(col, 0, 1)); A[y:y + h, x:x + w, 3] = f['rough']; N[y:y + h, x:x + w, 0], N[y:y + h, x:x + w, 1], N[y:y + h, x:x + w, 2] = g[..., 1], g[..., 2], al
save(A, 'fronts_albedo', 86, 80); save(N, 'fronts_normal', 88, 80)

p = os.path.join(OUT, 'layers.json'); L = json.load(open(p))
for old, new, tile in (('dark', 'rooms', 1.0), ('gold', 'fronts', 1.0)):
    if old in L['layers']: i = L['layers'].index(old); L['layers'][i] = new; L['tile'][i] = tile; L['depth'][i] = 0.0
json.dump(L, open(p, 'w')); print({f: os.path.getsize(os.path.join(OUT, f)) // 1024 for f in os.listdir(OUT) if f.startswith(('rooms', 'fronts'))}, L)
