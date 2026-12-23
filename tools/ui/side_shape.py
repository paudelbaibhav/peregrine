# A car's outline from the side, as SVG paths, for its card in the garage and the menu (ui/art.js): from the car's own model, so nothing is drawn by hand.
#   python3 -I tools/ui/side_shape.py sabre_wrs_v2.glb        prints { body, glass, wheels, box }: put it in cars/index.js as the car's `side`
# Numbers are centimetres, x from the tail to the nose, y down from the roof's side of the picture. Needs numpy and Pillow.
import json, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
raw = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + n]); B = raw[20 + n + 8:]
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32, 5120: np.int8, 5122: np.int16}; SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); k = SIZE[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or t.itemsize * k
    r = np.ndarray((a['count'], k), t, B, o, (st, t.itemsize)).astype(float); return r / np.iinfo(t).max if a.get('normalized') else r
def mat(d):
    if 'matrix' in d: return np.array(d['matrix']).reshape(4, 4).T
    x, y, z, w = d.get('rotation', [0, 0, 0, 1]); s = d.get('scale', [1, 1, 1]); m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * s
    m[:3, 3] = d.get('translation', [0, 0, 0]); return m
S = 400; W, H = int(5.4 * S), int(1.8 * S); body, glass = (Image.new('L', (W, H)) for _ in range(2)); wheels = {}
def walk(i, M, wheel):
    d = J['nodes'][i]; M = M @ mat(d); name = d.get('name', ''); wheel = wheel or name.startswith('Wheel_')
    if name.startswith('Wheel_') and name.endswith('_Steer') and 'L_' in name: wheels[name] = (M[0, 3], M[1, 3])
    if 'mesh' in d and not wheel:
        for p in J['meshes'][d['mesh']]['primitives']:
            m = J['materials'][p['material']]['name']; P = acc(p['attributes']['POSITION']); P = (np.c_[P, np.ones(len(P))] @ M.T)[:, :3]; T = (acc(p['indices']).astype(int) if 'indices' in p else np.arange(len(P))).reshape(-1, 3)
            side = m.endswith('_Glass')
            Q = np.c_[(P[:, 0] + 2.7) * S, H - P[:, 1] * S]; N = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
            for t, nn in zip(T, N):
                xy = [tuple(q) for q in Q[t]]; ImageDraw.Draw(body).polygon(xy, fill=255, outline=255)
                if side and abs(nn[2]) > 0.75: ImageDraw.Draw(glass).polygon(xy, fill=255, outline=255)
    for c in d.get('children', []): walk(c, M, wheel)
for r in J['scenes'][J.get('scene', 0)]['nodes']: walk(r, np.eye(4), False)
def thin(p, tol):
    a, b = np.array(p[0]), np.array(p[-1]); q = np.array(p); ab = b - a; l = np.hypot(*ab) or 1; d = np.abs(ab[0] * (q[:, 1] - a[1]) - ab[1] * (q[:, 0] - a[0])) / l; k = int(d.argmax())
    return [p[0], p[-1]] if d[k] < tol or len(p) < 3 else thin(p[:k + 1], tol)[:-1] + thin(p[k:], tol)
def paths(img, tol, least=30):
    A = np.array(img) > 0; cols = np.flatnonzero(A.any(0)); out = []
    for run in np.split(cols, np.flatnonzero(np.diff(cols) > 1) + 1):
        if len(run) < least: continue
        top = [(x, A[:, x].argmax()) for x in run]; low = [(x, H - 1 - A[::-1, x].argmax()) for x in run]; pts = thin(top, tol) + thin(low, tol)[::-1]
        out.append('M' + 'L'.join(f'{x / S * 100:.0f} {y / S * 100:.0f}' for x, y in pts) + 'Z')
    return ''.join(out)
soft = lambda im, r: im.filter(ImageFilter.GaussianBlur(r)).point(lambda v: 255 if v > 127 else 0)      # (small spikes and slits: gone)
body, glass = soft(body, 7), soft(glass, 9)
r = sorted((round((x + 2.7) * 100), round(H / S * 100 - y * 100), round(y * 100)) for x, y in wheels.values())
print(json.dumps({'body': paths(body, 1.5), 'glass': paths(glass, 1.5), 'wheels': r, 'box': [540, round(H / S * 100)]}))
