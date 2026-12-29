"""Builds the things that stand along the streets and writes province/life.bin: every thing in three shapes, with its paint and the shade in its corners.
    PYTHONPATH=<bpy> python3 tools/province/life/life.py [out.bin] [--look dir]        (bpy 5.3.1; --look also draws each one)
File: 'PVL1', length of the json, json { name: { lod: [[first corner, corners, first index, indices] x3], box: [x0, y0, z0, x1, y1, z1], lean } }, then corners (int16 x3 mm, int8 x4 normal, uint8 x4 colour + tint, uint8 x4 shade, roughness, metal, 0), then uint16 indices, packed with deflate."""
import json, math, os, struct, sys, zlib
import numpy as np, bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import things, standing, moving
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); OUT = next((a for a in sys.argv[1:] if a.endswith('.bin')), os.path.join(ROOT, 'province', 'life.bin'))
WANT = {'bloom_yellow': (2560, 384, 128), 'bloom_pink': (2560, 384, 128), 'palm': (5200, 2200, 700), 'banana': (2400, 1100, 420), 'erick': (9000, 2200, 420), 'motorbike': (9000, 1900, 360), 'scooter': (6000, 1500, 300), 'bicycle': (4200, 1000, 260), 'tractor': (8000, 2000, 420), 'pickup': (7000, 1900, 420), 'bus': (6500, 1900, 420), 'microbus': (6500, 1800, 400), 'truck': (6500, 1900, 420), 'hatch': (7000, 1900, 380), 'jeep': (7000, 1900, 380), 'moto_1': (7000, 1500, 260), 'moto_2': (7000, 1500, 260), 'scoot_1': (5000, 1300, 240), 'cycle_1': (3800, 900, 200), 'erick_1': (8000, 2000, 360), 'erick_2': (8000, 2000, 360)}
rng = np.random.default_rng(3); D = rng.normal(size=(72, 3)); D /= np.linalg.norm(D, axis=1)[:, None]

def mesh(m, fine):
    v = np.concatenate(m.V); lean = getattr(m, 'lean', 0)
    keep = [i for i in range(len(m.F)) if fine or not m.fine[i]]; me = bpy.data.meshes.new(m.name); me.from_pydata([tuple(p) for p in v], [], [m.F[i] for i in keep]); me.update()
    paints = []; idx = []
    for i in keep:
        p = m.M[i]
        if p not in paints: paints.append(p)
        idx.append(paints.index(p))
    for p in paints: me.materials.append(None)
    me.polygons.foreach_set('material_index', idx); b = bmesh.new(); b.from_mesh(me); bmesh.ops.delete(b, geom=[x for x in b.verts if not x.link_faces], context='VERTS'); bmesh.ops.dissolve_degenerate(b, dist=1e-5, edges=b.edges); b.to_mesh(me); b.free(); return me, paints

def simple(me, ratio):
    if ratio >= 1: return me
    ob = bpy.data.objects.new('x', me); bpy.context.scene.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob); return out

def corners(me, paints, tree, h, angle=38):
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces); b.faces.ensure_lookup_table(); b.verts.ensure_lookup_table(); lim = math.cos(math.radians(angle)); seen = {}; V = []; I = []
    for f in b.faces:
        if f.calc_area() < 1e-8: continue
        t = []
        for l in f.loops:
            n = Vector((0, 0, 0))
            for g in l.vert.link_faces:
                if g.material_index == f.material_index and g.normal.dot(f.normal) > lim: n += g.normal * g.calc_area()
            n = n.normalized() if n.length > 0 else f.normal; k = (l.vert.index, f.material_index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
            if k not in seen: seen[k] = len(V); V.append((tuple(l.vert.co), tuple(n), f.material_index))
            t.append(seen[k])
        I += t
    b.free(); R = min(1.2, h * .8 + .1); sh = []
    for p, n, _ in V:      # how much of the sky above each corner is open: rays to its own parts, and the ground under it
        o = Vector(p) + Vector(n) * .006; hit = tot = 0.
        for d in D:
            c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
            if c <= .05: continue
            tot += c; q = tree.ray_cast(o, Vector(d), R)
            if q[0] is not None: hit += c * (1 - .6 * q[3] / R)
            elif d[2] < 0 and -o.z / d[2] < R: hit += c * .75 * (1 - (-o.z / d[2]) / R)
        sh.append(1 - .92 * hit / max(tot, 1e-6))
    return V, I, sh

REC = [('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4), ('m', 'u1', 4)]
things_ = {}; VB, IB = [], []; nv = 0; ni = 0; look = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None; only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
KEEP = os.environ.get('KEEP')      # KEEP=old.bin ONLY=a,b: the rest is taken over from that file as it is
old = None
if KEEP: o_ = zlib.decompress(open(KEEP, 'rb').read()); n_, nv_, ni_ = struct.unpack('<III', o_[4:16]); old = (json.loads(o_[16:16 + n_]), o_[16 + n_:16 + n_ + nv_ * 20], o_[16 + n_ + nv_ * 20:])
if old:      # only what is still used is taken over
    for k, q in old[0].items():
        if k in only: continue
        lod = []
        for v0, vn, i0, n in q['lod']: lod.append([nv, vn, ni, n]); VB.append(old[1][v0 * 20:(v0 + vn) * 20]); IB.append(old[2][i0 * 2:(i0 + n) * 2]); nv += vn; ni += n
        things_[k] = {**q, 'lod': lod}
for make in things.ALL + standing.ALL + moving.ALL:
    if only and (make.__defaults__[0] if make.__defaults__ else make.__name__) not in (*only, '<lambda>'): continue
    m = make()
    if only and m.name not in only: continue
    if hasattr(m, 'ready'):
        lod = []; lo, hi = m.ready[0][0].min(0), m.ready[0][0].max(0)
        for V, T, N, C, G in m.ready:
            rec = np.zeros(len(V), dtype=REC); rec['p'][:, :3] = np.round(V * 1000); rec['n'][:, :3] = np.round(N * 127); rec['c'][:, :3] = np.clip(np.round(C * 255), 0, 255); rec['m'][:, 0] = 235; rec['m'][:, 1] = 205; rec['m'][:, 3] = G; lod.append([nv, len(V), ni, 3 * len(T)]); VB.append(rec.tobytes()); IB.append(T.astype('<u2').tobytes()); nv += len(V); ni += 3 * len(T)
        things_[m.name] = {'lod': lod, 'box': [round(float(x), 3) for x in (*lo, *hi)], 'lean': 0}; print(m.name, [(len(r[0]), len(r[1])) for r in m.ready], [round(float(x), 2) for x in hi - lo], flush=True); continue
    on = []
    if hasattr(m, 'parts'): nm = m.name; m, on = m.parts(); m.name = nm
    me, paints = mesh(m, True); me2, p2 = mesh(m, False); v = np.concatenate(m.V); lo, hi = v.min(0), v.max(0); b = bmesh.new(); b.from_mesh(me); tree = BVHTree.FromBMesh(b); b.free(); tris = sum(len(p.vertices) - 2 for p in me.polygons); tris2 = sum(len(p.vertices) - 2 for p in me2.polygons); want = WANT.get(m.name, (min(6000, tris), max(200, min(1100, tris2 // 5)), max(60, min(220, tris2 // 24)))); lod = []; counts = []
    for k, w in enumerate(want):
        src, ps, t = (me, paints, tris) if k == 0 else (me2, p2, tris2); s = simple(src, min(1, w / t)); V, I, sh = corners(s, ps, tree, hi[2] - lo[2], 38 if k == 0 else 50); rec = np.zeros(len(V), dtype=REC)
        rec['p'][:, :3] = np.round(np.array([a[0] for a in V]) * 1000); rec['n'][:, :3] = np.round(np.array([a[1] for a in V]) * 127); q = [ps[a[2]] for a in V]; rec['c'] = np.clip(np.round(np.array([[*x.rgb, x.tint] for x in q]) * 255), 0, 255); rec['m'] = np.clip(np.round(np.array([[s_, x.rough, x.metal, 1 if x.rough == 1 else 0] for x, s_ in zip(q, sh)]) * 255), 0, 255)
        I = np.array(I, int)
        for who, at, turn in on:      # the people on it
            V2, T2, N2, C2, G2 = who.ready[k]; c_, s_ = math.cos(turn), math.sin(turn); Q = np.array([[c_, s_, 0], [-s_, c_, 0], [0, 0, 1]]); r2 = np.zeros(len(V2), dtype=REC); r2['p'][:, :3] = np.round((V2 @ Q + at) * 1000); r2['n'][:, :3] = np.round(N2 @ Q * 127); r2['c'][:, :3] = np.clip(np.round(C2 * 255), 0, 255); r2['m'][:, 0] = 235; r2['m'][:, 1] = 205; r2['m'][:, 3] = 40; I = np.concatenate([I, (T2 + len(rec)).ravel()]); rec = np.concatenate([rec, r2]); hi = np.maximum(hi, (V2 @ Q + at).max(0))
        if m.name in ('erick', 'erick_1'): dark = (rec['c'][:, 3] > 127) & (rec['p'][:, 2] > 1440); rec['c'][dark] = (52, 55, 62, 0); rec['m'][dark, 1] = 225; rec['m'][dark, 2] = 0      # (most wear a dark canvas over their colour)
        lod.append([nv, len(rec), ni, len(I)]); VB.append(rec.tobytes()); IB.append(I.astype('<u2').tobytes()); nv += len(rec); ni += len(I); counts.append((len(rec), len(I) // 3))
    things_[m.name] = {'lod': lod, 'box': [round(float(x), 3) for x in (*lo, *hi)], 'lean': getattr(m, 'lean', 0)}; print(m.name, tris, counts, [round(float(x), 2) for x in hi - lo], flush=True)
head = json.dumps(things_, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); raw = b'PVL1' + struct.pack('<III', len(head), nv, ni) + head + b''.join(VB) + b''.join(IB); open(OUT, 'wb').write(zlib.compress(raw, 9)); print(OUT, len(raw), os.path.getsize(OUT))
