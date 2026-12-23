"""python check.py CAR.glb [body module, such as talwar_body] : looks for parts of the cabin that come out through the body, which show as odd flaps from outside.
Prints one line for each part that does, with how far and where (x forward, y left, z up, metres). Also the car's outer size."""
import json, struct, sys
import numpy as np, importlib, os
if len(sys.argv) > 2: sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cars'))
B = importlib.import_module(sys.argv[2] if len(sys.argv) > 2 else 'body')

raw = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); data = raw[28 + n:]
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def read(i, wide):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(data, KIND[a['componentType']], a['count'] * (3 if wide else 1), at).reshape(-1, 3)


parent = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
def place(i):
    t = np.zeros(3)
    while i is not None: t += np.array(j['nodes'][i].get('translation', [0, 0, 0])); i = parent.get(i)
    return t


lo, hi, bad = np.full(3, 9.), np.full(3, -9.), 0
for i, x in enumerate(j['nodes']):
    if 'mesh' not in x: continue
    for p in j['meshes'][x['mesh']]['primitives']:
        P = read(p['attributes']['POSITION'], True) + place(i); T = read(p['indices'], False).astype(int); P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
        lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0))
        if x['name'].startswith('Sabre_'): continue
        c = np.concatenate([P[T].mean(1), (P[T[:, 0]] + P[T[:, 1]]) / 2, (P[T[:, 1]] + P[T[:, 2]]) / 2, (P[T[:, 2]] + P[T[:, 0]]) / 2]); s = B.skin(c)
        if s.max() > .003: bad += 1; print(f"{x['name']} comes out {s.max() * 1000:.0f} mm at {c[s.argmax()].round(2)}")
print('length, width with mirrors, height:', (hi - lo).round(3), '| parts coming out:', bad)
