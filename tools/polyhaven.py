# Fetches Poly Haven ground scans (CC0) straight from the site and packs them for the game (Dec 25, 2026: the player opened the site to the build machine, so no more packs by hand in 4k/).
# Textures only, no models. One file at a time, each kept in --raw once fetched, so it is asked for once. At 2K: a ground's tile of 2 m is then sharper than the 1024 the game shows on High, and the raw maps need
# not go into the repo (this script gets them again). The colour is pulled to TARGET so a scan from another country sits in the valley's own colours; its light, shade and detail stay.
#   python3 -I tools/polyhaven.py --raw /some/folder/outside/the/repo [name ...]
# The small copies (small/1024, small/512) are made here too: at 512 the fourth channel is squeezed as well, or Lite's download grows past its 20 MB (test/lowend.mjs); small/index.js lists them.
import os, sys, json, urllib.request
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); sys.path.insert(0, here)
from texpack import Source, to_lin, height_from_normal, normalise, save
S = 2048
# name in the game: (Poly Haven's name, folder, colour to pull its mean to (linear), how far)
SETS = {
    'litter': ('forest_leaves_03', 'terrain', (0.108, 0.082, 0.052), 0.8),      # the dry leaves under a sal wood in December
    'turf': ('forrest_ground_01', 'terrain', (0.120, 0.118, 0.056), 0.7),       # cropped grass, roots and bare earth beside a hill road
}
def get(url, tries=3):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-fetch/1.0'}), timeout=60).read()
        except Exception:
            if k == tries - 1: raise
def fetch(name, raw):
    d = os.path.join(raw, name); os.makedirs(d, exist_ok=True); files = None
    for kind, key in (('diff', 'Diffuse'), ('nor_gl', 'nor_gl'), ('rough', 'Rough'), ('ao', 'AO'), ('disp', 'Displacement')):
        if any(f.startswith(f'{name}_{kind}_') for f in os.listdir(d)): continue
        files = files or json.loads(get(f'https://api.polyhaven.com/files/{name}'))
        if key not in files: continue
        f = files[key]['2k']; f = f.get('jpg') or f['png']; data = get(f['url']); open(os.path.join(d, os.path.basename(f['url'])), 'wb').write(data); print(name, kind, len(data) >> 10, 'KB', flush=True)
    return d
if __name__ == '__main__':
    a = sys.argv[1:]; raw = a[a.index('--raw') + 1]; only = [x for x in a if not x.startswith('--') and x != raw]
    one = lambda m: None if m is None else m.mean(-1) if m.ndim == 3 else m
    for name, (ph, folder, target, pull) in SETS.items():
        if only and name not in only: continue
        src = Source(ph, fetch(ph, raw)); col = to_lin(src.map('diff', S)); nrm = src.map('nor_gl', S); mean = col.reshape(-1, 3).mean(0)
        col = col * (1 - pull + pull * np.array(target) / np.maximum(mean, 1e-6)); disp = one(src.map('disp', S))
        save(os.path.join(root, folder), name, np.clip(col, 0, 0.8), one(src.map('rough', S)), nrm, normalise(disp) if disp is not None else height_from_normal(nrm), one(src.map('ao', S)), quality=(86, 88))
        for k, q in (('albedo', 70), ('normal', 62)):
            im = Image.open(os.path.join(root, folder, f'{name}_{k}.webp')).convert('RGBA')
            for w in (1024, 512): im.resize((w, w), Image.LANCZOS).save(os.path.join(root, 'small', str(w), folder, f'{name}_{k}.webp'), 'WEBP', quality=q + (8 if w > 512 else 0), alpha_quality=60 if w == 512 else 100, method=6, exact=True)
