# Packs the house layer's texture array (houses/tex/), one 1024 set per layer, same packing as the road:
#   <layer>_albedo.webp  RGB colour (sRGB), A roughness
#   <layer>_normal.webp  RG normal (OpenGL), B height (for the lattice: its cut-out mask), A ambient occlusion
# From the Poly Haven 2K sets he downloaded (project folder game-map/textures-2k, CC0) and the lattice baked in
# Blender (project folder game-map/houses/src, tools/houses/make_house_kit.py).
#   python -I tools/houses/pack_house_textures.py
import os, sys, json
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
SRC = '/mnt/project-files/game-map/textures-2k'
OUT = os.path.join(root, 'houses', 'tex'); os.makedirs(OUT, exist_ok=True)
S = 1024
ONLY = set(sys.argv[1:])      # pack only these layers (all if none given)

# layer: (Poly Haven set, colour multiplier (linear), roughness multiplier, tile m). Order = the texture array's.
LAYERS = [
    ('brick', 'red_bricks_04', (1.0, 0.92, 0.88), 1.0, 2.2),           # Bhaktapur's dark fired brick, thin joints
    ('brick_old', 'castle_brick_broken_06', (0.62, 0.5, 0.45), 1.0, 2.0),   # old crumbling brick (his pick)
    ('plaster', 'grey_plaster_02', (1.45, 1.38, 1.22), 1.0, 3.0),      # lime plaster, whitewashed (painted per house)
    ('plaster_rough', 'rough_plaster_brick_04', (1.45, 1.36, 1.18), 1.0, 2.5),   # 2000s rendered front, worn
    ('wood', 'rough_wood', (0.42, 0.27, 0.16), 1.6, 1.5),              # oiled dark sal wood: frames, beams, struts
    ('planks', 'worn_planks', (0.42, 0.3, 0.22), 1.0, 1.6),           # doors and shop shutters
    ('roof_brown', 'clay_roof_tiles', (0.95, 0.9, 0.85), 1.0, 2.0),    # one brown roof ...
    ('roof_red', 'clay_roof_tiles_02', (1.0, 0.9, 0.85), 1.0, 2.0),    # ... and two red
    ('roof_red2', 'roof_3', (1.25, 0.72, 0.6), 1.0, 2.0),              # (mossy tiles, pulled to red)
    ('stone', 'wood_inlaid_stone_wall', (0.95, 0.92, 0.88), 1.0, 2.0), # steps, temple bases, the carved frieze band
]


def to_lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def to_srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def load(path, mode='RGB'): return np.asarray(Image.open(path).convert(mode).resize((S, S), Image.LANCZOS), np.float32) / 255


def height_from(lin, blur=3):
    h = lin.mean(-1)
    for _ in range(blur): h = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) + h) / 5
    return (h - h.min()) / max(h.max() - h.min(), 1e-6)


def ao_from(h):
    b = h.copy()
    for _ in range(6): b = (np.roll(b, 1, 0) + np.roll(b, -1, 0) + np.roll(b, 1, 1) + np.roll(b, -1, 1) + b) / 5
    return np.clip(1 - np.clip(b - h, 0, 1) * 3.5, 0.3, 1)


def save(name, col_lin, rough, nrm, h, ao=None):
    albedo = np.dstack([to_srgb(col_lin), np.clip(rough, 0, 1)])
    normal = np.dstack([nrm[..., 0], nrm[..., 1], h, ao_from(h) if ao is None else ao])
    for arr, nm in ((albedo, 'albedo'), (normal, 'normal')):
        Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'{name}_{nm}.webp'), quality=88, method=6)
    print(f'{name}: mean colour (linear) {col_lin.reshape(-1, 3).mean(0).round(3)}, roughness {np.mean(rough):.2f}')


for name, src, tint, rk, tile in LAYERS:
    if ONLY and name not in ONLY: continue
    col = to_lin(load(f'{SRC}/{src}_diff_2k.jpg')) * np.array(tint)
    if name == 'roof_red2':       # take the green out of the moss: toward the tile's own orange
        g = col[..., 1] - 0.5 * (col[..., 0] + col[..., 2]); col[..., 1] -= np.clip(g, 0, None) * 0.8
    save(name, np.clip(col, 0, 0.85), load(f'{SRC}/{src}_rough_2k.jpg').mean(-1) * rk, load(f'{SRC}/{src}_nor_gl_2k.jpg'), height_from(col))

if not ONLY or 'lattice' in ONLY:
  pass
# the carved lattice (baked): colour, normal, and the cut-out mask in B
B = '/mnt/project-files/game-map/houses/src'
lc = to_lin(load(f'{B}/lattice_diffuse.png')); ln = load(f'{B}/lattice_normal.png'); mk = load(f'{B}/lattice_mask.png').mean(-1)
save('lattice', lc, np.full((S, S), 0.75), ln, mk, ao=0.55 + 0.45 * mk)
# the dark inside of a window or a shop's top gap
rng = np.random.default_rng(3)
dk = np.full((S, S, 3), 0.012, np.float32) * (0.8 + 0.4 * rng.random((S, S, 1)))
save('dark', dk, np.full((S, S), 0.95), np.dstack([np.full((S, S), 0.5), np.full((S, S), 0.5)]), np.zeros((S, S)), ao=np.ones((S, S)))

# gilded copper for the temples' finials: warm gold with a little hammered unevenness
gd = np.ones((S, S, 3), np.float32) * np.array([0.55, 0.36, 0.09]) * (0.85 + 0.3 * rng.random((S, S, 1)))
save('gold', gd, np.full((S, S), 0.32), np.dstack([np.full((S, S), 0.5), np.full((S, S), 0.5)]), np.zeros((S, S)), ao=np.ones((S, S)))
names = [l[0] for l in LAYERS] + ['lattice', 'dark', 'gold']
tiles = [l[4] for l in LAYERS] + [0.5, 4.0, 1.0]
json.dump({'layers': names, 'tile': tiles}, open(os.path.join(OUT, 'layers.json'), 'w'))
print('->', OUT)
