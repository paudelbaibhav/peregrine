# Packs batch C of the whole-map plan (steps 7-10) from his Poly Haven 4K zips in 4k/ at 2048 (tools/texpack.py):
#  - two new grounds for the terrain (terrain/<g>_albedo.webp, _normal.webp, added to terrain.json grounds):
#      field    dry_mud_field_001   harvested rice terraces (November stubble on dry mud)
#      furrows  farm_furrows        ploughed plots
#  - the farm buildings' and set pieces' layers (fill/tex/<layer>_*.webp, fill/tex/layers.json):
#      thatch (cattle sheds), reed (straw stacks), mud (farmyards, house plinths, paths), earth (fresh cut banks),
#      soil (kitchen gardens), dryrocks (summit pasture, dry verges)
# Each is pulled toward a valley colour (the ground's soil mean, measured from the approved sets) so it sits in the
# same light as the rest; each keeps its own shading and detail.
#   python3 -I tools/fill/pack_fill_textures.py [name ...]
import os, sys, json
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
sys.path.insert(0, os.path.dirname(here))
from texpack import Source, to_lin, height_from_normal, normalise, save

S = 2048
only = set(sys.argv[1:])
# name: (set, where, tile m, target mean (linear) or None, pull 0-1)
GROUND = {
    'field': ('dry_mud_field_001', 4.0, (0.155, 0.115, 0.07), 0.6),
    'furrows': ('farm_furrows', 3.0, (0.12, 0.085, 0.055), 0.6),
}
LAYERS = [
    ('thatch', 'thatch_roof_angled', 2.0, (0.2, 0.15, 0.085), 0.4),
    ('reed', 'reed_roof_03', 1.5, (0.24, 0.18, 0.095), 0.4),
    ('mud', 'brown_mud_dry', 3.0, (0.15, 0.105, 0.065), 0.5),
    ('earth', 'excavated_soil_wall', 3.0, (0.16, 0.11, 0.065), 0.5),
    ('soil', 'farm_soil', 3.0, (0.09, 0.065, 0.045), 0.5),
    ('dryrocks', 'dry_ground_rocks', 3.0, (0.16, 0.13, 0.095), 0.5),
]

def pack(out, name, set_name, target, pull):
    src = Source(set_name, os.path.join(root, '4k', f'{set_name}_4k.zip'))
    col = to_lin(src.map('diff', S)); nrm = src.map('nor_gl', S)
    if target is not None:
        lum = col.mean(-1, keepdims=True); col = col * (1 - pull) + lum * pull      # some of its own tint goes
        col = col * (np.array(target) / np.maximum(col.reshape(-1, 3).mean(0), 1e-6))
    rough = src.map('rough', S); rough = rough.mean(-1) if rough.ndim == 3 else rough
    disp = src.map('disp', S); ao = src.map('ao', S)
    h = normalise(disp.mean(-1) if disp is not None and disp.ndim == 3 else disp) if disp is not None else height_from_normal(nrm)
    save(out, name, np.clip(col, 0, 0.8), rough, nrm, h, (ao.mean(-1) if ao.ndim == 3 else ao) if ao is not None else None)
    return [round(float(v), 4) for v in np.clip(col, 0, 0.8).reshape(-1, 3).mean(0)]

tdir = os.path.join(root, 'terrain'); mpath = os.path.join(tdir, 'terrain.json'); meta = json.load(open(mpath))
for g, (set_name, tile, target, pull) in GROUND.items():
    if only and g not in only: continue
    mean = pack(tdir, g, set_name, target, pull)
    meta['grounds'][g] = {'albedo': f'{g}_albedo.webp', 'normal': f'{g}_normal.webp', 'tile_m': tile,
                          'source': f'Poly Haven {set_name} (CC0), his 4K zip in 4k/, packed at 2048 by tools/fill/pack_fill_textures.py', 'mean': mean}
json.dump(meta, open(mpath, 'w'), indent=1)
out = os.path.join(root, 'fill', 'tex'); os.makedirs(out, exist_ok=True)
info = []
for name, set_name, tile, target, pull in LAYERS:
    info.append({'name': name, 'set': set_name, 'tile_m': tile})
    if only and name not in only: continue
    pack(out, name, set_name, target, pull)
json.dump({'note': 'Made by tools/fill/pack_fill_textures.py from his Poly Haven 4K zips (CC0) in 4k/.', 'layers': info}, open(os.path.join(out, 'layers.json'), 'w'), indent=1)
