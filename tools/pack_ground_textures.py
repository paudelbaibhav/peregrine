# Packs the five ground textures (terrain/<ground>_albedo.webp, _normal.webp) at 2048 from his Poly Haven 4K packs
# (whole-map plan, step 5: the city's recipe for the whole map). The 4K packs are the .blend zips on the side branch
# claude/textures-raw (terrain/<set>_4k.blend.zip); point --raw at a folder holding them, or at their unpacked maps.
# Each ground keeps the mean colour its approved 1024 set had (so the look he passed stays), with 4x the detail,
# real displacement for the height where the set has one, and the game compresses them on the graphics card
# (terrain.js, texarray.js). Needs Blender as a Python module for the EXR maps (pip install bpy==5.3.1).
#   python3 -I tools/pack_ground_textures.py --raw /path/to/raw [ground ...]
import os, sys, json, glob
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
sys.path.insert(0, here)
from texpack import Source, to_lin, height_from_normal, normalise, save, mean_linear

S = 2048
argv = sys.argv[1:]
raw = argv[argv.index('--raw') + 1] if '--raw' in argv else None
only = {a for a in argv if not a.startswith('--') and a != raw}
GROUNDS = {'grass': 'aerial_grass_rock', 'soil': 'mountainside', 'rock': 'rocky_terrain_03', 'gravel': 'ganges_river_pebbles', 'city': 'herringbone_pavement_02'}
tdir = os.path.join(root, 'terrain'); meta_path = os.path.join(tdir, 'terrain.json'); meta = json.load(open(meta_path))

def source(set_name):
    z = glob.glob(os.path.join(raw, f'{set_name}_4k*.zip'))
    return Source(set_name, z[0] if z else raw)

for g, set_name in GROUNDS.items():
    if only and g not in only: continue
    src = source(set_name)
    col = to_lin(src.map('diff', S)); nrm = src.map('nor_gl', S)
    rough = src.map('rough', S); rough = rough.mean(-1) if rough.ndim == 3 else rough
    disp = src.map('disp', S)
    h = normalise(disp.mean(-1) if disp is not None and disp.ndim == 3 else disp) if disp is not None else height_from_normal(nrm)
    old = meta['grounds'][g]['albedo']
    if old.endswith('.png') and os.path.exists(os.path.join(tdir, old)):
        keep = mean_linear(os.path.join(tdir, old))          # the approved set's mean colour
        meta['grounds'][g]['mean'] = [round(float(v), 4) for v in keep]
    keep = np.array(meta['grounds'][g].get('mean') or col.reshape(-1, 3).mean(0))
    col = np.clip(col * (keep / np.maximum(col.reshape(-1, 3).mean(0), 1e-6)), 0, 0.8)
    save(tdir, g, col, rough, nrm, h)
    for k in ('albedo', 'normal'):
        f = meta['grounds'][g][k]
        if f.endswith('.png') and os.path.exists(os.path.join(tdir, f)): os.remove(os.path.join(tdir, f))
        meta['grounds'][g][k] = f'{g}_{k}.webp'
    meta['grounds'][g]['source'] = f'Poly Haven {set_name} (CC0), 4K pack on claude/textures-raw, packed at 2048 by tools/pack_ground_textures.py'
json.dump(meta, open(meta_path, 'w'), indent=1)
