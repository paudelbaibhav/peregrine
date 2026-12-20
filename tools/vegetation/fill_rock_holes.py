"""Fills the black holes in the stones' baked colour pictures (run after bake_rock.py and before make_rock_list.py).

  python3 tools/vegetation/fill_rock_holes.py vegetation/boulder_*.glb

Cycles' selected-to-active bake leaves texels black where no ray from the light stone found the full one (deep folds,
cut-off corners). Up close those show as black holes in the stone. Each black texel gets the average of its filled
neighbours, grown outward pass by pass, so a hole takes the colour of the rock round it. The glb is rewritten in place.
Needs numpy and Pillow.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

def fill(img):
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    ok = a.sum(-1) > 10
    if ok.all() or not ok.any(): return img, 0.0
    holes = float((~ok).mean())
    for _ in range(600):
        if ok.all(): break
        s = np.zeros_like(a); n = np.zeros(ok.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            okr = np.roll(np.roll(ok, dy, 0), dx, 1)
            s += np.roll(np.roll(a, dy, 0), dx, 1) * okr[..., None]; n += okr
        grow = ~ok & (n > 0)
        a[grow] = s[grow] / n[grow][:, None]; ok = ok | grow
    return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)), holes

def rewrite(path):
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl])
    bl = struct.unpack('<I', d[20 + jl:24 + jl])[0]; bin0 = d[28 + jl:28 + jl + bl]
    views = [bytes(bin0[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]
    for im in j['images']:
        if 'color' not in im.get('name', ''): continue
        new, holes = fill(Image.open(io.BytesIO(views[im['bufferView']])))
        out = io.BytesIO(); new.save(out, 'PNG'); views[im['bufferView']] = out.getvalue()
        print(path, im['name'], f'{100 * holes:.0f} % black filled')
    blob = b''
    for v, data in zip(j['bufferViews'], views):
        blob += b'\0' * (-len(blob) % 4); v['byteOffset'] = len(blob); v['byteLength'] = len(data); blob += data
    blob += b'\0' * (-len(blob) % 4); j['buffers'][0]['byteLength'] = len(blob)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js +
                           struct.pack('<I4s', len(blob), b'BIN\0') + blob)

if __name__ == '__main__':
    for p in sys.argv[1:]: rewrite(p)
