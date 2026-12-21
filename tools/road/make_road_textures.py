# Makes the road layer's texture sets in road/ (same packing as the terrain grounds, so one loader reads both):
#   <name>_albedo.png  RGB colour (sRGB), A roughness
#   <name>_normal.png  RG normal (tangent space, +x across the road to the left, +y along it), B height, A ambient occlusion
#
# Baked in Blender from our own recipes (blender/peregrine_terrain/roads.py):  asphalt, slabs, brickwall
# Packed from the Poly Haven photo sets he downloaded (2K files in the project folder, CC0):
#   herringbone  <- herringbone_pavement_02, re-coloured from grey pavers with a red stripe to Bhaktapur brick
#   gravel       <- ganges_river_pebbles over sandy_gravel_02, paled and greyed to the Kali Gandaki gravel (R3)
#   stones       <- ganges_river_pebbles, for stone-set walls, dry-stone walls, parapets and gabions
#   and his Dec 20 variant sets (VARIANTS below), mixed into each surface in random patches
#
#   python -I tools/road/make_road_textures.py -- [--src /mnt/project-files/game-map/textures-2k] [--only a,b]
#   (Blender as a Python module: pip install bpy)
#
# Dec 21 (whole-map plan, step 5): --4k packs every road layer at 2048 from his 4K sets instead, as the houses: the
# variant sets from the zips in 4k/, herringbone and gravel from the .blend zips on claude/textures-raw (--raw folder),
# asphalt and slabs baked in Blender at 2048. Height from each set's displacement map, else from its normal map.
#   python3 -I tools/road/make_road_textures.py -- --4k --raw /path/to/textures-raw/terrain [--only a,b]
import os, sys
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
SRC = opt('--src', '/mnt/project-files/game-map/textures-2k')
OUT = os.path.join(root, 'road')
ONLY = set(opt('--only', '').split(',')) - {''}
want = lambda n: not ONLY or n in ONLY
os.makedirs(OUT, exist_ok=True)

FOURK = '--4k' in argv
RAW = opt('--raw', '')
S4 = 2048
SIZES = {'asphalt': 1024, 'slabs': 1024, 'brickwall': 512, 'herringbone': 1024, 'gravel': 1024, 'stones': 512}
if FOURK:
    SIZES.update({'asphalt': S4, 'slabs': S4, 'herringbone': S4, 'gravel': S4})
    sys.path.insert(0, os.path.dirname(here))
    import texpack
    import glob as _glob
    def _source(name):
        for d in (os.path.join(root, '4k'), RAW):
            z = _glob.glob(os.path.join(d, f'{name}_4k*.zip')) if d else []
            if z: return texpack.Source(name, z[0])
        raise SystemExit(f'no 4K set for {name}')


def to_lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def to_srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def load(name, kind, size):
    if FOURK:
        a = _source(name).map(kind, size)
        if a is None: return None
        return np.repeat(a[..., None], 3, -1) if a.ndim == 2 else a
    im = Image.open(os.path.join(SRC, f'{name}_{kind}_2k.jpg')).convert('RGB').resize((size, size), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255


def real_height(name, nrm, size):
    """4K mode: the set's own displacement map, else integrated from its normal map (texpack.py)"""
    d = load(name, 'disp', size)
    return texpack.normalise(d.mean(-1)) if d is not None else texpack.height_from_normal(nrm)


def smooth_field(size, cells, seed):
    """Smooth random 0..1 field that tiles: a small random grid, upscaled with its wrap-around neighbours."""
    g = np.random.default_rng(seed).random((cells, cells)).astype(np.float32)
    big = np.tile(g, (3, 3))
    im = Image.fromarray(big, 'F').resize((size * 3, size * 3), Image.BICUBIC)
    return np.asarray(im, np.float32)[size:2 * size, size:2 * size]


def height_from(lin, size, blur=3):
    """No height map came with the 2K sets: a stand-in from brightness (stones are lighter than the gaps)."""
    l = lin.mean(-1); h = l.copy()
    for _ in range(blur): h = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) + h) / 5
    return (h - h.min()) / max(h.max() - h.min(), 1e-6)


def ao_from(h):
    b = h.copy()
    for _ in range(6): b = (np.roll(b, 1, 0) + np.roll(b, -1, 0) + np.roll(b, 1, 1) + np.roll(b, -1, 1) + b) / 5
    return np.clip(1 - np.clip(b - h, 0, 1) * 3.5, 0.3, 1)


def save(name, lin_col, rough, nrm, h, ext='png'):
    if FOURK and name in ('asphalt', 'slabs', 'herringbone', 'gravel') or FOURK and name in VARIANTS: ext = 'webp'
    albedo = np.dstack([to_srgb(lin_col), np.clip(rough, 0, 1)])
    normal = np.dstack([nrm[..., 0], nrm[..., 1], h, ao_from(h)])
    for arr, nm in ((albedo, 'albedo'), (normal, 'normal')):
        im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
        # the variant sets go out as WebP (about a third of the size: his rule, keep the repo light)
        if ext == 'webp': im.save(os.path.join(OUT, f'{name}_{nm}.webp'), quality=90 if nm == 'albedo' else 92, method=6)
        else: im.save(os.path.join(OUT, f'{name}_{nm}.png'))
    print(f'{name}: mean colour (linear) {lin_col.reshape(-1, 3).mean(0).round(3)}, roughness {rough.mean():.2f}')


# ---------------------------------------------------------------- photo sets
def herringbone():
    s = SIZES['herringbone']
    col = to_lin(load('herringbone_pavement_02', 'diff', s)); nrm = load('herringbone_pavement_02', 'nor_gl', s)
    rough = load('herringbone_pavement_02', 'rough', s).mean(-1)
    # the photo is grey concrete pavers with a red stripe: keep only its light and shade, give each paver a brick
    # colour from a slow random field (C3/C4 palette: brick red #9E4A35, dark brick #6E3426, paving tan #B9875E)
    lum = col.mean(-1); lum = lum / max(np.percentile(lum, 60), 1e-6)
    red = col[..., 0] / np.maximum(col.mean(-1), 1e-6)
    lum = np.where(red > 1.25, lum * 1.25, lum)          # the red stripe pavers read darker as grey: lift them back
    field = smooth_field(s, 10, 7) * 0.7 + smooth_field(s, 40, 8) * 0.3     # slow patches plus paver-sized wobble
    field = (field - field.min()) / (field.max() - field.min())
    tan, brick, dark = to_lin(np.array([0.725, 0.53, 0.37])), to_lin(np.array([0.62, 0.29, 0.21])), to_lin(np.array([0.43, 0.20, 0.15]))
    f = field[..., None]
    tint = np.where(f < 0.45, tan + (brick - tan) * (f / 0.45), brick + (dark - brick) * ((f - 0.45) / 0.55))
    tint = tint * 0.72 + tint.mean(-1, keepdims=True) * 0.28           # Bhaktapur's old brick paving is dusty, not bright red
    out = np.clip(tint * lum[..., None] * 0.55, 0, 0.8)
    save('herringbone', out, np.clip(rough * 0.95 + 0.04, 0, 1), nrm, real_height('herringbone_pavement_02', nrm, s) if FOURK else height_from(col, s))


def gravel():
    s = SIZES['gravel']
    peb = to_lin(load('ganges_river_pebbles', 'diff', s)); pn = load('ganges_river_pebbles', 'nor_gl', s)
    pr = load('ganges_river_pebbles', 'rough', s).mean(-1)
    sand = to_lin(load('sandy_gravel_02', 'diff', s)); sn = load('sandy_gravel_02', 'nor_gl', s)
    sr = load('sandy_gravel_02', 'rough', s).mean(-1)
    # packed road gravel: pebbles show through a dust of sand where the pebble photo is brightest (stone tops)
    hp = height_from(peb, s, 2)
    m = np.clip((hp - 0.12) / 0.22, 0, 1)[..., None] * 0.85
    sand_g = sand.mean(-1, keepdims=True) * np.array([1.0, 0.97, 0.92]) * 0.9 + sand * 0.1   # greyed: R3 dust is grey-tan
    peb_g = peb * 0.75 + peb.mean(-1, keepdims=True) * 0.25          # river stones, a little greyed by dust
    col = sand_g * (1 - m) + peb_g * m
    col = col / max(col.mean(), 1e-6) * to_lin(np.array([0.56, 0.54, 0.50])).mean() * np.array([1.02, 1.0, 0.96])
    nrm = sn * (1 - m) + pn * m
    rough = sr * (1 - m[..., 0]) + pr * m[..., 0]
    if FOURK: hp4 = real_height('ganges_river_pebbles', pn, s); hs4 = real_height('sandy_gravel_02', sn, s); hfin = np.clip(hp4 * m[..., 0] + hs4 * 0.5 * (1 - m[..., 0]), 0, 1)
    save('gravel', np.clip(col, 0, 0.8), rough, nrm, hfin if FOURK else np.clip(hp * 0.7 + m[..., 0] * 0.3, 0, 1))


def stones():
    s = SIZES['stones']
    col = to_lin(load('ganges_river_pebbles', 'diff', s)); nrm = load('ganges_river_pebbles', 'nor_gl', s)
    rough = load('ganges_river_pebbles', 'rough', s).mean(-1)
    save('stones', np.clip(col * 0.85, 0, 0.8), rough, nrm, height_from(col, s, 2))


# ---------------------------------------------------------------- baked in Blender
def blender(names):
    sys.path.insert(0, os.path.join(root, 'blender'))
    import bpy
    bpy.ops.wm.read_homefile(use_empty=True)
    from peregrine_terrain import grounds, roads
    roads.build_all()
    for n in names:
        res = grounds.bake_ground(n, SIZES[n], OUT)
        print(f'{n}: baked in Blender, mean colour (linear) {res["linear"].reshape(-1, 3).mean(0).round(3)}')
        if FOURK and n in ('asphalt', 'slabs'):          # the road layers go out as WebP, like the rest
            for nm in ('albedo', 'normal'):
                f = os.path.join(OUT, f'{n}_{nm}.png')
                Image.open(f).save(f[:-3] + 'webp', quality=90 if nm == 'albedo' else 92, method=6); os.remove(f)


# ---------------------------------------------------------------- his variant sets (Dec 20), mixed in patches
# Each surface is drawn from several sets that the shader blends in random patches (roadmat.js), so no stretch of
# road repeats. A variant keeps its own look, but its overall colour is pulled part of the way toward its surface's
# first set, so a patch reads as the same road worn differently, not as a different road.
#   name: (Poly Haven set, surface it belongs to, pull toward that surface's colour 0..1, tint)
VARIANTS = {
    'asphalt_02': ('asphalt_02', 'asphalt', 0.35, None),          # fresh, a few cracks
    'asphalt_04': ('asphalt_04', 'asphalt', 0.45, None),          # sun-faded, whitish
    'worn_asphalt': ('worn_asphalt', 'asphalt', 0.45, None),      # old, dark, stones showing
    'klinkers': ('floor_klinkers_01', 'herringbone', 0.55, (1.05, 0.82, 0.72)),   # stretcher-bond bricks, warmed to the city's brick
    'setts': ('recycled_brick_floor', 'herringbone', 0.35, None), # small square brick setts
    'slate': ('slate_floor_03', 'slabs', 0.4, None),              # irregular flagstones in the alley
    'coral_gravel': ('coral_gravel', 'gravel', 0.4, None),        # rocky, broken stone: the edges
    'gravel_floor': ('gravel_floor', 'gravel', 0.5, None),        # fine, packed: the tyre tracks
    'gravel_ground': ('gravel_ground_01', 'gravel', 0.45, None),  # dusty ground
}
SIZES.update({k: S4 if FOURK else 1024 for k in VARIANTS})


def variant(name):
    src, base, pull, tint = VARIANTS[name]
    s = SIZES[name]
    col = to_lin(load(src, 'diff', s)); nrm = load(src, 'nor_gl', s); rough = load(src, 'rough', s).mean(-1)
    if tint is not None: col = col * np.array(tint)
    bp = os.path.join(OUT, f'{base}_albedo.png'); bp = bp if os.path.exists(bp) else bp[:-3] + 'webp'
    ref = to_lin(np.asarray(Image.open(bp).convert('RGB'), np.float32) / 255).reshape(-1, 3).mean(0)
    mean = col.reshape(-1, 3).mean(0)
    col = col * (ref / np.maximum(mean, 1e-6)) ** pull       # part of the way toward the surface's own colour
    save(name, np.clip(col, 0, 0.8), rough, nrm, real_height(src, nrm, s) if FOURK else height_from(col, s, 2), 'webp')


if want('herringbone'): herringbone()
if want('gravel'): gravel()
if want('stones'): stones()
bl = [n for n in ('asphalt', 'slabs', 'brickwall') if want(n)]
if bl: blender(bl)
for n in VARIANTS:
    if want(n): variant(n)
