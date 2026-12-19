# Copy baked trees (from bake_tree.py) into vegetation/ and write vegetation/trees.json for the game.
#   python3 tools/vegetation/make_list.py <bake-folder> [kind_seed ...]   (no names = every baked tree)
import json, os, shutil, sys
import numpy as np
from PIL import Image
src = sys.argv[1]; names = sys.argv[2:]
dst = os.path.join(os.path.dirname(__file__), '..', '..', 'vegetation')
os.makedirs(dst, exist_ok=True)
if not names:
    names = sorted(f[:-5] for f in os.listdir(src) if f.endswith('.json'))
# Leaf colour: Infinigen picks leaf greens at random, some bright spring greens. Pull each kind toward the dry-season
# olive of the reference photos (REFERENCES.md: scrub green #4F6B3A, near hill green #3F5A2E), as a colour multiplier.
TARGET = {'broad': (74, 90, 52), 'bush': (80, 86, 58), 'pine': (58, 70, 44)}
# Infinigen trees come out 6-10 m tall; chir pines in the mid-hills grow 15-30 m, Schima and Castanopsis 10-20 m.
SCALE = {'pine': 2.0, 'broad': 1.5, 'bush': 0.9}
def tint(n, kind):
    a = np.asarray(Image.open(os.path.join(src, n + '_cards.png')).convert('RGBA')).astype(float)
    mean = a[..., :3][a[..., 3] > 127].mean(0)
    t = [min(1.3, max(0.55, (tg / m) ** 2.2)) for tg, m in zip(TARGET[kind], mean)]
    return [round(x, 3) for x in t]
variants = []
for n in names:
    st = json.load(open(os.path.join(src, n + '.json')))
    for suf in ('.glb', '_imposter.png', '_compare.png'):
        shutil.copy(os.path.join(src, n + suf), os.path.join(dst, n + suf))
    variants.append(dict(id=n, kind=st['kind'], glb=n + '.glb', imposter=n + '_imposter.png', views=st['imposter_views'],
                         side=st['imposter_side_m'], centerZ=st['imposter_center_z'], height=st['height_m'],
                         triangles=st['trunk_triangles'] + st['card_triangles'],
                         tint=tint(n, st['kind']), scale=SCALE[st['kind']]))
json.dump(dict(note='Trees for layer 4, made by Infinigen in Blender and cut down by tools/vegetation/bake_tree.py.',
               seed=1, variants=variants), open(os.path.join(dst, 'trees.json'), 'w'), indent=1)
print(len(variants), 'trees listed')
