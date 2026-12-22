# Packs the house layer's texture array (houses/tex/), one 2048 set per layer, same packing as before:
#   <layer>_albedo.webp  RGB colour (sRGB), A roughness
#   <layer>_normal.webp  RG normal (OpenGL), B height (for the lattice: its cut-out mask), A ambient occlusion
# From his Poly Haven 4K sets (CC0), pushed as zips in 4k/ (<set>_4k.zip: diff, nor_gl and rough JPGs), shrunk to
# 2048. The game squeezes them into GPU-compressed arrays when it loads (housemat.js, bcpack.js), so 2048 costs about
# the graphics memory 1024 did uncompressed.
# Height is no longer guessed from the colour (that made light mortar stand out of the wall): it is integrated from
# the normal map itself (Frankot-Chellappa, by FFT: the sets tile, so the FFT's wrap-around is exact). AO from it.
# A layer with no 4K zip yet (the brown roof, clay_roof_tiles, Dec 21) keeps its old 1024 set, scaled up, until the
# zip is pushed. The lattice is baked in Blender (tools/houses/make_house_kit.py); its 1024 bake is scaled up too.
#   python -I tools/houses/pack_house_textures.py [layer ...]
import os, sys, json, zipfile, io
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
SRC4K = os.path.join(root, '4k')
OUT = os.path.join(root, 'houses', 'tex'); os.makedirs(OUT, exist_ok=True)
S = 2048
ONLY = set(sys.argv[1:])      # pack only these layers (all if none given)

# layer: (Poly Haven set, colour multiplier (linear), roughness multiplier, tile m). Order = the texture array's.
LAYERS = [
    ('brick', 'red_bricks_04', (1.0, 0.92, 0.88), 1.0, 2.2),           # Bhaktapur's dark fired brick, thin joints
    ('brick_old', 'castle_brick_broken_06', (0.62, 0.5, 0.45), 1.0, 2.0),   # old crumbling brick (his pick)
    ('plaster', 'grey_plaster_02', (1.45, 1.38, 1.22), 1.0, 3.0),      # lime plaster, whitewashed (painted per house)
    ('plaster_rough', 'rough_plaster_brick_04', (1.45, 1.36, 1.18), 1.0, 2.5),   # 2000s rendered front, worn
    ('wood', 'rough_wood', (0.42, 0.27, 0.16), 1.6, 1.5),              # oiled dark sal wood: frames, beams, struts
    ('planks', 'worn_planks', (0.42, 0.3, 0.22), 1.0, 1.6),           # doors and shop shutters
    ('roof_brown', 'clay_roof_tiles', (0.8, 0.74, 0.7), 1.0, 2.0),    # one brown roof ...
    ('roof_red', 'clay_roof_tiles_02', (0.78, 0.62, 0.56), 1.0, 2.0),    # ... and two red
    ('roof_red2', 'roof_3', (0.95, 0.5, 0.4), 1.0, 2.0),              # (mossy tiles, pulled to red)
    ('stone', 'wood_inlaid_stone_wall', (0.95, 0.92, 0.88), 1.0, 2.0), # steps, temple bases, the carved frieze band
]
# relief of each set, metres from its lowest to its highest point [estimate: brick joints and tile laps 1-3 cm,
# plaster a few mm]. The game's parallax uses it (layers.json "depth").
DEPTH = {'brick': 0.012, 'brick_old': 0.03, 'plaster': 0.004, 'plaster_rough': 0.012, 'wood': 0.006, 'planks': 0.008,
         'roof_brown': 0.025, 'roof_red': 0.025, 'roof_red2': 0.025, 'stone': 0.02, 'lattice': 0.0, 'rooms': 0.0, 'fronts': 0.0}


def to_lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def to_srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def img(im, mode): return np.asarray(im.convert(mode).resize((S, S), Image.LANCZOS), np.float32) / 255


def from_zip(src, kind, mode='RGB'):
    with zipfile.ZipFile(os.path.join(SRC4K, f'{src}_4k.zip')) as z:
        name = next(n for n in z.namelist() if n.endswith(f'{src}_{kind}_4k.jpg'))
        return img(Image.open(io.BytesIO(z.read(name))), mode)


def height_from_normal(nrm):
    """Frankot-Chellappa: the height whose slopes best match the normal map (OpenGL: green = up the texture)."""
    n = nrm * 2 - 1
    nz = np.clip(n[..., 2], 0.2, 1)
    p = -n[..., 0] / nz                 # dh/dcolumn (to the right)
    q = n[..., 1] / nz                  # dh/drow (rows go down the image, green points up it)
    h, w = p.shape
    WX, WY = np.meshgrid(np.fft.fftfreq(w) * 2 * np.pi, np.fft.fftfreq(h) * 2 * np.pi)
    d = WX ** 2 + WY ** 2; d[0, 0] = 1
    H = (-1j * WX * np.fft.fft2(p) - 1j * WY * np.fft.fft2(q)) / d
    H[0, 0] = 0
    z = np.real(np.fft.ifft2(H))
    lo, hi = np.percentile(z, 0.5), np.percentile(z, 99.5)
    return np.clip((z - lo) / max(hi - lo, 1e-6), 0, 1).astype(np.float32)


def ao_from(h):
    """Cavities darker: worked out at 1024 (the same reach in metres as before), scaled back up."""
    s = np.asarray(Image.fromarray(h.astype(np.float32), 'F').resize((1024, 1024), Image.BILINEAR), np.float32)
    b = s.copy()
    for _ in range(6): b = (np.roll(b, 1, 0) + np.roll(b, -1, 0) + np.roll(b, 1, 1) + np.roll(b, -1, 1) + b) / 5
    ao = np.clip(1 - np.clip(b - s, 0, 1) * 3.5, 0.3, 1)
    return np.asarray(Image.fromarray(ao.astype(np.float32), 'F').resize(h.shape[::-1], Image.BILINEAR), np.float32)


def save(name, col_lin, rough, nrm, h, ao=None):
    albedo = np.dstack([to_srgb(col_lin), np.clip(rough, 0, 1)])
    normal = np.dstack([nrm[..., 0], nrm[..., 1], h, ao_from(h) if ao is None else ao])
    # download size: colour 85, the noisy roughness in its alpha lossy at 70 (lossless alpha doubled each file);
    # the normal at 88, its smooth AO alpha at 90. About 2-4 MB a set.
    for arr, nm, q, aq in ((albedo, 'albedo', 85, 70), (normal, 'normal', 88, 90)):
        Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'{name}_{nm}.webp'), quality=q, alpha_quality=aq, method=4)
    print(f'{name}: mean colour (linear) {col_lin.reshape(-1, 3).mean(0).round(3)}, roughness {np.mean(rough):.2f}')


def keep_old(name):
    """No 4K source here: the old 1024 set, scaled up as it is (no new detail, nothing lost)."""
    for nm in ('albedo', 'normal'):
        p = os.path.join(OUT, f'{name}_{nm}.webp')
        im = Image.open(p)
        if im.size[0] == S: continue
        im.convert('RGBA').resize((S, S), Image.LANCZOS).save(p, quality=90, alpha_quality=90, method=4)
    print(f'{name}: no 4K source, old set scaled to {S}')


for name, src, tint, rk, tile in LAYERS:
    if ONLY and name not in ONLY: continue
    if not os.path.exists(os.path.join(SRC4K, f'{src}_4k.zip')): keep_old(name); continue
    col = to_lin(from_zip(src, 'diff')) * np.array(tint)
    if name == 'roof_red2':       # take the green out of the moss: toward the tile's own orange
        g = col[..., 1] - 0.5 * (col[..., 0] + col[..., 2]); col[..., 1] -= np.clip(g, 0, None) * 0.8
    nrm = from_zip(src, 'nor_gl')
    save(name, np.clip(col, 0, 0.85), from_zip(src, 'rough', 'L') * rk, nrm, height_from_normal(nrm))

# the carved lattice (baked in Blender at 1024; the bake's sources live in the project folder): scaled up
if not ONLY or 'lattice' in ONLY: keep_old('lattice')
rng = np.random.default_rng(3)
if not ONLY or 'dark' in ONLY:     # the dark inside of a window or a shop's top gap
    dk = np.full((S, S, 3), 0.012, np.float32) * (0.8 + 0.4 * rng.random((S, S, 1)))
    save('dark', dk, np.full((S, S), 0.95), np.dstack([np.full((S, S), 0.5), np.full((S, S), 0.5)]), np.zeros((S, S)), ao=np.ones((S, S)))
if not ONLY or 'gold' in ONLY:     # gilded copper for the temples' finials: warm gold with a little hammered unevenness
    gd = np.ones((S, S, 3), np.float32) * np.array([0.55, 0.36, 0.09]) * (0.85 + 0.3 * rng.random((S, S, 1)))
    save('gold', gd, np.full((S, S), 0.32), np.dstack([np.full((S, S), 0.5), np.full((S, S), 0.5)]), np.zeros((S, S)), ao=np.ones((S, S)))
# (the city's own array ends with the rooms and what hangs in the openings, pack_rooms.py; 'dark' and 'gold' are still read by fillmesh.js)
names = [l[0] for l in LAYERS] + ['lattice', 'rooms', 'fronts']
tiles = [l[4] for l in LAYERS] + [0.5, 1.0, 1.0]
json.dump({'layers': names, 'tile': tiles, 'depth': [DEPTH[n] for n in names], 'size': S}, open(os.path.join(OUT, 'layers.json'), 'w'))
print('->', OUT)
