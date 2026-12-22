"""Writes the car as a plain .glb: nodes, metre sizes, no compression (the game's loader has no decoder for it)."""
import json, struct
import numpy as np
from sdfkit import Mesh, join


class Book:
    def __init__(self):
        self.nodes, self.mats, self.images = {}, {}, {}
        self.order = []

    def node(self, name, parent=None, at=(0, 0, 0), quat=None):
        self.nodes[name] = dict(name=name, parent=parent, at=tuple(float(v) for v in at), quat=quat, parts=[]); self.order.append(name); return name

    def material(self, name, **k): self.mats[name] = k; return name

    def add(self, name, mesh, mat, parent='Car_Body', at=(0, 0, 0), quat=None):
        """One named piece. Points and `at` (the spot it turns about) are both in the car's frame."""
        if mesh is None or not len(mesh.T): return None
        assert mat in self.mats, mat
        self.node(name, parent, at, quat); self.nodes[name]['parts'].append((mesh, mat)); return name

    def more(self, name, mesh, mat):
        if mesh is not None and len(mesh.T): assert mat in self.mats, mat; self.nodes[name]['parts'].append((mesh, mat))

    def tris(self):
        return {n: sum(len(m.T) for m, _ in v['parts']) for n, v in self.nodes.items()}


# game axes: x forward, y up, z right (from x forward, y left, z up)
def ax(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)


def boxuv(m, size):
    """Picture coordinates from the three directions, in metres / size. Corners split where the direction changes."""
    P, T = m.P, m.T; f = np.abs(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])); d = f.argmax(1)
    key = np.c_[T.ravel(), np.repeat(d, 3)]; q, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v, k = q[:, 0], q[:, 1]; p = P[v]; uv = np.where((k == 0)[:, None], p[:, [1, 2]], np.where((k == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) / size
    return P[v], m.N[v], uv, inv.reshape(-1, 3)


def write(book, path, root_extras=None):
    buf = bytearray(); views, accs, meshes, nodes, mats, texs, imgs = [], [], [], [], [], [], []
    def view(b, target=None):
        while len(buf) % 4: buf.append(0)
        views.append({k: v for k, v in dict(buffer=0, byteOffset=len(buf), byteLength=len(b), target=target).items() if v is not None}); buf.extend(b); return len(views) - 1
    def acc(a, typ, comp, target, mm=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=comp, count=len(a) if a.ndim > 1 else len(a), type=typ)
        if mm: d['min'], d['max'] = [float(v) for v in a.min(0)], [float(v) for v in a.max(0)]
        accs.append(d); return len(accs) - 1
    tex = {}
    def texture(name):
        if name not in tex:
            data, mime = book.images[name]; imgs.append(dict(name=name, mimeType=mime, bufferView=view(data))); texs.append(dict(source=len(imgs) - 1, sampler=0)); tex[name] = len(texs) - 1
        return tex[name]
    kits = [n for n, k in book.mats.items() if k.get('kit')]
    if kits:
        import io; from PIL import Image
        W = 8; a, o = np.zeros((W, W, 3)), np.zeros((W, W, 3)); spot = {}
        for i, n in enumerate(kits):
            k = book.mats[n]; r, c = divmod(i, W); a[r, c] = [int(k['col'][j:j + 2], 16) for j in (1, 3, 5)]; o[r, c] = [255, k['rough'] * 255, k.get('metal', 0) * 255]; spot[n] = ((c + .5) / W, 1 - (r + .5) / W)
        for nm, q in (('kit', a), ('kit_orm', o)):
            b = io.BytesIO(); Image.fromarray(np.uint8(np.round(q))).resize((W * 4, W * 4), 0).save(b, 'PNG'); book.images[nm] = (b.getvalue(), 'image/png')
        book.mats['Sabre_Kit'] = dict(col=[1, 1, 1], rough=1.0, metal=1.0, map='kit', orm='kit_orm')
        for v in book.nodes.values():
            new = {}; out = []
            for m, mt in v['parts']:
                if mt in spot: q = Mesh(m.P, m.T, N=m.N); q.UV = np.tile(spot[mt], (len(m.P), 1)); new.setdefault('k', []).append(q)
                else: out.append((m, mt))
            if new:
                q = join(new['k']); q.UV = np.concatenate([w.UV for w in new['k']]); out.append((q, 'Sabre_Kit'))
            v['parts'] = out
    mi = {}; used = {mt for n in book.nodes.values() for _, mt in n['parts']}
    lin = lambda h: [((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))] if isinstance(h, str) else list(h)
    for n, k in book.mats.items():
        if n not in used: continue
        pbr = dict(baseColorFactor=[*lin(k.get('col', '#808080')), k.get('alpha', 1.0)], roughnessFactor=k.get('rough', .5), metallicFactor=k.get('metal', 0.0)); d = dict(name=n, pbrMetallicRoughness=pbr, extras={}); ext = {}
        if k.get('map'): pbr['baseColorTexture'] = dict(index=texture(k['map']))
        if k.get('orm'): pbr['metallicRoughnessTexture'] = dict(index=texture(k['orm']))
        if k.get('normal'): d['normalTexture'] = dict(index=texture(k['normal']), scale=k.get('bump', 1.0))
        if k.get('emit'):
            d['emissiveFactor'] = lin(k['emit'])
            if k.get('emap'): d['emissiveTexture'] = dict(index=texture(k['emap']))
            if k.get('power', 1) != 1: ext['KHR_materials_emissive_strength'] = dict(emissiveStrength=k['power'])
        if k.get('coat'): ext['KHR_materials_clearcoat'] = dict(clearcoatFactor=k['coat'], clearcoatRoughnessFactor=k.get('coat_rough', .03))
        if k.get('alpha', 1) < 1 or k.get('blend'): d['alphaMode'] = 'BLEND'
        if k.get('cutout'): d['alphaMode'] = 'MASK'; d['alphaCutoff'] = .5
        if k.get('two'): d['doubleSided'] = True
        if ext: d['extensions'] = ext
        if not d['extras']: del d['extras']
        mi[n] = len(mats); mats.append(d)
    ni = {n: i for i, n in enumerate(book.order)}
    for n in book.order:
        v = book.nodes[n]; d = dict(name=n)
        if v['parts']:
            prims = []
            for m, mt in v['parts']:
                k = book.mats[mt]; at = np.array(v['at'])
                if hasattr(m, 'UV'): P, N, uv, T = m.P, m.N, m.UV, m.T
                elif k.get('map') or k.get('normal') or k.get('orm'): P, N, uv, T = boxuv(m, k.get('tile', .1))
                else: P, N, uv, T = m.P, m.N, None, m.T
                P, N = ax(P - at), ax(N); I = T.ravel()
                at_ = dict(POSITION=acc(P.astype('<f4'), 'VEC3', 5126, 34962, True), NORMAL=acc(N.astype('<f4'), 'VEC3', 5126, 34962))
                if uv is not None: at_['TEXCOORD_0'] = acc(np.c_[uv[:, 0], 1 - uv[:, 1]].astype('<f4'), 'VEC2', 5126, 34962)
                prims.append(dict(attributes=at_, indices=acc(I.astype('<u4' if len(P) > 65535 else '<u2'), 'SCALAR', 5125 if len(P) > 65535 else 5123, 34963), material=mi[mt]))
            meshes.append(dict(name=n, primitives=prims)); d['mesh'] = len(meshes) - 1
        par = np.array(book.nodes[v['parent']]['at']) if v['parent'] else 0
        t = ax((np.array(v['at']) - par)[None])[0]
        if np.abs(t).max() > 0: d['translation'] = [float(q) for q in t]
        if v['quat'] is not None: d['rotation'] = [float(q) for q in v['quat']]
        ch = [ni[c] for c in book.order if book.nodes[c]['parent'] == n]
        if ch: d['children'] = ch
        nodes.append(d)
    exts = sorted({e for m in mats for e in m.get('extensions', {})})
    g = dict(asset=dict(version='2.0', generator='tools/car_sabre2'), scene=0, scenes=[dict(nodes=[ni[n] for n in book.order if not book.nodes[n]['parent']])], nodes=nodes, meshes=meshes, materials=mats, accessors=accs, bufferViews=views, buffers=[dict(byteLength=0)])
    if texs: g.update(textures=texs, images=imgs, samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
    if exts: g['extensionsUsed'] = exts
    while len(buf) % 4: buf.append(0)
    g['buffers'][0]['byteLength'] = len(buf); j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(buf))); f.write(struct.pack('<I4s', len(j), b'JSON')); f.write(j); f.write(struct.pack('<I4s', len(buf), b'BIN\0')); f.write(buf)
    return dict(tris=sum(len(m.T) for n in book.nodes.values() for m, _ in n['parts']), bytes=len(buf), nodes=len(nodes), materials=len(mats))
