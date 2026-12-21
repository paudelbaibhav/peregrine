# Packs the rock and wall kit's texture array (edges/tex/<layer>_albedo.webp, _normal.webp) at 2048 from his Poly Haven
# 4K sets in 4k/ (batch B of the whole-map plan, step 6). Same packing as the houses, ground and road (tools/texpack.py).
#   python3 -I tools/edges/pack_edge_textures.py [layer ...]
import os, sys, json
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
sys.path.insert(0, os.path.dirname(here))
from texpack import Source, to_lin, height_from_normal, normalise, save

S = 2048
OUT = os.path.join(root, 'edges', 'tex'); os.makedirs(OUT, exist_ok=True)
only = set(sys.argv[1:])
# layer: (Poly Haven set, colour multiplier (linear), tile m, relief m [estimate]). Order = the array's (roadmat.js EDGE_TEX).
# TARGET: the rock sets are pulled most of the way to the valley's grey gneiss (the ground's rock is about 0.1 linear,
# TERRAIN_NOTES.md) so a red sandstone scan doesn't read as a desert cliff; each keeps its own light, shade and detail.
TARGET = {'rock': (0.13, 0.12, 0.11), 'cliff': (0.12, 0.115, 0.105), 'rockwall': (0.13, 0.12, 0.105), 'drystone': (0.15, 0.13, 0.11),
          'mossy': (0.1, 0.11, 0.075)}   # the mossy scan is a bright tan rock: darken it to damp grey with its moss
PULL = 0.85
LAYERS = [
    ('rock', 'rock_face_03', (0.95, 0.95, 0.95), 4.0, 0.12),            # cut rock faces (grey gneiss, layered)
    ('cliff', 'cliff_side', (0.9, 0.9, 0.9), 6.0, 0.2),                 # the big mountain wall
    ('rockwall', 'rock_wall_09', (0.95, 0.93, 0.9), 3.0, 0.1),          # outcrops, boulders
    ('mossy', 'rock_pitted_mossy', (0.9, 0.95, 0.9), 3.0, 0.08),        # shaded, damp faces and seeps
    ('drystone', 'stacked_stone_wall', (1.0, 0.97, 0.93), 2.0, 0.06),   # dry-stone terrace risers
    ('rustic', 'rustic_stone_wall_02', (1.0, 0.96, 0.92), 2.0, 0.05),   # older walls, goat pens
    ('retain', 'rock_embedded_concrete_wall', (0.95, 0.95, 0.93), 2.5, 0.05),   # retaining walls
    ('concrete', 'concrete_wall_008', (0.95, 0.95, 0.95), 2.0, 0.01),   # wall caps, drains
    ('field', 'withered_grass', (0.9, 0.88, 0.8), 3.0, 0.03),          # dry November grass on the terrace fields above the walls
]
meta = []
for name, set_name, mul, tile, depth in LAYERS:
    meta.append({'name': name, 'set': set_name, 'tile_m': tile, 'depth': depth})
    if only and name not in only: continue
    src = Source(set_name, os.path.join(root, '4k', f'{set_name}_4k.zip'))
    col = to_lin(src.map('diff', S)) * np.array(mul); nrm = src.map('nor_gl', S)
    if name in TARGET:
        pull = 0.55 if name == 'mossy' else PULL                                   # the moss keeps more of its green
        lum = col.mean(-1, keepdims=True); col = col * (1 - pull) + lum * pull     # most of its own tint goes
        mean = col.reshape(-1, 3).mean(0); col = col * (np.array(TARGET[name]) / np.maximum(mean, 1e-6))
    rough = src.map('rough', S); rough = rough.mean(-1) if rough.ndim == 3 else rough
    disp = src.map('disp', S); ao = src.map('ao', S)
    h = normalise(disp.mean(-1) if disp.ndim == 3 else disp) if disp is not None else height_from_normal(nrm)
    save(OUT, name, np.clip(col, 0, 0.8), rough, nrm, h, (ao.mean(-1) if ao.ndim == 3 else ao) if ao is not None else None)
json.dump({'note': 'Made by tools/edges/pack_edge_textures.py from his Poly Haven 4K sets (CC0) in 4k/.', 'layers': meta}, open(os.path.join(OUT, 'layers.json'), 'w'), indent=1)
