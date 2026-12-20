# Copy baked rocks (from bake_rock.py) into vegetation/ and write vegetation/rocks.json for the game.
#   python3 tools/vegetation/make_rock_list.py <bake-folder>
# Rock colour: Infinigen picks rock colours at random (some red sandstone); each rock is pulled toward the grey-brown
# gneiss and schist of the Kathmandu valley hills (REFERENCES.md: gorge rock #6F655A, retaining-wall grey #9A9690),
# alternating between the two so the stones are not all one colour.
import io, json, os, shutil, struct, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fill_rock_holes import rewrite   # fills the black holes the bake leaves in the colour pictures
src = sys.argv[1]
dst = os.path.join(os.path.dirname(__file__), '..', '..', 'vegetation')
TARGETS = [(111, 101, 90), (128, 122, 114), (98, 92, 84)]
names = sorted(f[:-5] for f in os.listdir(src) if f.endswith('.json') and f.startswith('boulder_'))
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
variants = []
for k, n in enumerate(names):
    st = json.load(open(os.path.join(src, n + '.json')))
    for suf in ('.glb', '_compare.png'):
        shutil.copy(os.path.join(src, n + suf), os.path.join(dst, n + suf))
    # the game keeps 30 % of the rock's own colour and makes the rest grey (vegetation.js), then multiplies by tint,
    # so the tint is worked out against that greyed colour
    glb = os.path.join(dst, n + '.glb'); rewrite(glb)
    d = open(glb, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl]); b0 = 28 + jl
    im = next(i for i in j['images'] if i['name'].endswith('_color') and 'pebble' not in i['name']); v = j['bufferViews'][im['bufferView']]
    pic = Image.open(io.BytesIO(d[b0 + v.get('byteOffset', 0):b0 + v.get('byteOffset', 0) + v['byteLength']]))
    rgb = lin(np.asarray(pic.convert('RGB')).astype(float) / 255).reshape(-1, 3)
    l = rgb @ np.array([0.2126, 0.7152, 0.0722]); grey = 0.7 * l[:, None] + 0.3 * rgb
    mean = grey.mean(0)
    tg = lin(np.array(TARGETS[k % len(TARGETS)]) / 255)
    tint = [round(float(min(12.0, max(0.3, a / b))), 3) for a, b in zip(tg, mean)]
    variants.append(dict(id=n, glb=n + '.glb', size=st['size_m'], triangles=st['rock_triangles'], small_triangles=st['pebble_triangles'], tint=tint))
json.dump(dict(note='Stones for layer 4c: Infinigen boulders cut down by tools/vegetation/bake_rock.py.', variants=variants),
          open(os.path.join(dst, 'rocks.json'), 'w'), indent=1)
print(len(variants), 'rocks listed', [v['tint'] for v in variants])
