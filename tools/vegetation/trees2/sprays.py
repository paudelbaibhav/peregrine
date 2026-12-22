# The leaf pictures of the trees seen close by (Dec 22, "make the trees look real close up").
# A real branch end carries a hundred leaves of 5 to 15 cm; the first pictures had about 25 leaves of 25 cm each, which read
# as cut paper. Here every leaf is modelled (bent, folded along its middle rib, with veins), hung on a twig that branches like
# the real one, and photographed from above and from the side: colour + cut-out, and which way each bit of leaf faces.
#   python -I sprays.py <outdir> [px per tile, 512]        (bpy 5.3.1; about a minute)
# Writes leaves_col.png, leaves_nrm.png (4 x 4 tiles) and sprays.json (which tile is what, and its size in metres).
import sys, os, json, math
import numpy as np, bpy
from mathutils import Vector
OUT = sys.argv[1]; PX = int(sys.argv[2]) if len(sys.argv) > 2 else 512; SS = 2
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
os.makedirs(OUT + '/tiles', exist_ok=True)
R = None
def lin(r, g, b): return ((np.array([r, g, b]) / 255.0) ** 2.2)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def frame(d, up=np.array([0., 0., 1.])):
    d = unit(np.asarray(d, float)); s = np.cross(d, up); s = unit(s) if np.linalg.norm(s) > 1e-4 else np.array([1., 0, 0]); return d, s, unit(np.cross(s, d))
def rot(v, axis, a):
    axis = unit(np.asarray(axis, float)); return v * math.cos(a) + np.cross(axis, v) * math.sin(a) + axis * np.dot(axis, v) * (1 - math.cos(a))

class Mesh:
    def __init__(s): s.v = []; s.f = []; s.c = []; s.n = 0
    def add(s, v, f, c): s.v.append(v); s.f.append(f + s.n); s.c.append(c); s.n += len(v)

# ---- one leaf: NL along x NW across; shape(t) half width; colours by ribs, edge and age
def leaf(M, base, d, up, L, W, sp, rnd):
    NL, NW = 22, 12
    t = np.linspace(0, 1, NL + 1); u = np.linspace(-1, 1, NW + 1); T, U = np.meshgrid(t, u, indexing='ij')
    half = sp['shape'](t)[:, None] * W / 2
    if sp.get('teeth'): half = half * (1 + sp['teeth'] * (np.abs(((t * sp['nteeth']) % 1) - 0.5) * 2 - 0.5))[:, None] * 1.0
    d, s, n = frame(d, up)
    bend = rnd.uniform(*sp['bend']); fold = rnd.uniform(*sp['fold']); wav = sp['wave'] * W; ph = rnd.uniform(0, 6.28)
    a = bend * T; along = L * (np.sin(a) / bend if abs(bend) > 1e-3 else T); drop = -L * ((1 - np.cos(a)) / bend if abs(bend) > 1e-3 else 0 * T)
    x = U * half; z = np.abs(U) * half * math.tan(fold) + wav * np.sin(T * 11 + ph + np.sign(U)) * np.abs(U) ** 2
    P = base + along[..., None] * d + x[..., None] * s + (drop + z)[..., None] * n
    # veins: the middle rib, and pairs curving forward to the edge
    mid = np.exp(-(x / (0.022 * W)) ** 2) * (1 - .5 * T)
    k = (T - 0.42 * np.abs(U) * (W / L)) * sp['veins']; side = np.exp(-(((k % 1) - 0.5) / 0.13) ** 2) * (1 - 0.35 * np.abs(U)) * (T < 0.93)
    age = rnd.random(); base_c = sp['cols'][min(len(sp['cols']) - 1, int(rnd.random() ** 2.4 * len(sp['cols'])))]
    c = np.ones(T.shape + (3,)) * base_c * (0.8 + 0.42 * age)
    c = c * (1 - 0.16 * (np.abs(U) ** 4))[..., None]
    c = c * (1 + 0.30 * side)[..., None]; c = c * (1 - mid[..., None]) + mid[..., None] * (base_c * 1.2 + sp['rib'] * 0.12)
    blot = 0.5 + 0.5 * np.sin(T * 9 + ph * 3 + U * 4) * np.sin(U * 5 - ph + T * 5); c = c * (0.92 + 0.16 * blot)[..., None]
    if rnd.random() < sp.get('sick', 0.08):                                         # brown tip or edge: no leaf is perfect
        k = np.clip((T - rnd.uniform(0.55, 0.85)) * 6, 0, 1)[..., None] * 0.8; c = c * (1 - k) + k * lin(120, 92, 48)
    idx = np.arange((NL + 1) * (NW + 1)).reshape(NL + 1, NW + 1)
    q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    M.add(P.reshape(-1, 3), q, c.reshape(-1, 3))
def tube(M, pts, r0, r1, col, sides=7):
    pts = np.asarray(pts); n = len(pts); vs = []; up = np.array([0.1, 0.2, 1.0])
    for i, p in enumerate(pts):
        d = pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]; d, s, u = frame(d, up); r = r0 + (r1 - r0) * i / (n - 1)
        a = np.linspace(0, 2 * math.pi, sides, endpoint=False); vs.append(p + r * (np.cos(a)[:, None] * s + np.sin(a)[:, None] * u))
    v = np.concatenate(vs); f = [[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(n - 1) for j in range(sides)]
    c = np.ones((len(v), 3)) * col * (0.75 + 0.5 * np.random.default_rng(len(v)).random((len(v), 1))); M.add(v, np.array(f), c)
def path(p0, d, L, n, curve, rnd, droop=0.0):
    pts = [np.array(p0, float)]; d = unit(np.array(d, float))
    for i in range(n): d = unit(d + rnd.normal(0, curve, 3) * [1, 1, 0.5] + [0, 0, -droop / n]); pts.append(pts[-1] + d * L / n)
    return np.array(pts), d
def along(pts, t):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); x = t * s[-1]; i = min(len(pts) - 2, max(0, np.searchsorted(s, x) - 1)); f = (x - s[i]) / (s[i + 1] - s[i]); return pts[i] * (1 - f) + pts[i + 1] * f, unit(pts[i + 1] - pts[i])

# ---- a leafy branch end, lying roughly flat, from (0,0,0) along +y
def broad_spray(sp, seed):
    rnd = np.random.default_rng(seed); M = Mesh(); S = sp['size']; twig = sp['twig']
    main, _ = path([0, 0, 0], [rnd.normal(0, .06), 1, .06], S * sp['axis'], 12, 0.07, rnd, 0.25); tube(M, main, S * 0.0075, S * 0.0025, twig)
    shoots = [(main, 0.30, 1.0)]; side = 1 if rnd.random() < .5 else -1; n = sp['shoots']
    for k in range(n):
        t = 0.10 + 0.82 * (k + rnd.uniform(-.25, .25)) / n; p, d = along(main, max(.08, t)); side = -side
        a = side * rnd.uniform(0.55, 1.15) * (1 - 0.25 * t); e = rot(d, [0, 0, 1], a) + np.array([0, 0, rnd.uniform(-.28, .34)])
        ln = S * sp['spread'] * (1 - 0.55 * t) * rnd.choice([.38, .62, .85, 1.0, 1.15]) * rnd.uniform(.9, 1.1); sh, _ = path(p, e, ln, 7, .1, rnd, .3); tube(M, sh, S * .0045, S * .0017, twig, 5); shoots.append((sh, .14, ln / S))
        if ln > S * .24:
            for m in range(rnd.integers(0, 3)):
                p2, d2 = along(sh, rnd.uniform(.25, .75)); e2 = rot(d2, [0, 0, 1], rnd.choice([-1, 1]) * rnd.uniform(.5, .95)) + np.array([0, 0, rnd.uniform(-.3, .35)])
                s2, _ = path(p2, e2, ln * rnd.uniform(.35, .55), 5, .1, rnd, .3); tube(M, s2, S * .004, S * .0017, twig, 5); shoots.append((s2, .1, ln * .45 / S))
    L0 = sp['leaf'][0]; W0 = sp['leaf'][1]
    for pts, t0, ln in shoots:
        length = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum(); n = max(3, int(length * (1 - t0) / sp['every'])); sd = 1
        for k in range(n + 1):
            t = min(1, t0 + (1 - t0) * (k + rnd.uniform(-.2, .2)) / n); p, d = along(pts, max(0, t)); sd = -sd; last = k == n
            grow = (0.72 + 0.4 * math.sin(math.pi * min(1, .25 + .7 * k / n))) * rnd.uniform(.82, 1.15)
            a = rnd.normal(0, .15) if last else sd * rnd.uniform(*sp['angle']); e = rot(d, [0, 0, 1], a) + np.array([0, 0, rnd.uniform(-.45, .25)])
            tilt = unit(np.array([rnd.normal(0, sp['tilt']), rnd.normal(0, sp['tilt']), 1.0]))
            pet = L0 * sp['stalk']; e = unit(e); q = p + e * pet; tube(M, [p, q], S * .0018, S * .0014, lin(110, 120, 60), 4)
            leaf(M, q, e, tilt, L0 * grow, W0 * grow, sp, rnd)
    return M
def needle_spray(sp, seed):
    rnd = np.random.default_rng(seed); M = Mesh(); S = sp['size']; twig = sp['twig']
    main, _ = path([0, 0, 0], [rnd.normal(0, .05), 1, .1], S * .7, 10, .06, rnd, .1); tube(M, main, S * .0095, S * .005, twig)
    shoots = [(main, .3)]; side = 1
    for k in range(sp['shoots']):
        t = .18 + .74 * (k + rnd.uniform(-.2, .2)) / sp['shoots']; p, d = along(main, t); side = -side
        e = rot(d, [0, 0, 1], side * rnd.uniform(.5, .95)) + np.array([0, 0, rnd.uniform(-.2, .4)]); ln = S * .58 * (1 - .5 * t) * rnd.uniform(.7, 1.1)
        sh, _ = path(p, e, ln, 7, .08, rnd, -.25); tube(M, sh, S * .008, S * .004, twig, 5); shoots.append((sh, .2))
    for pts, t0 in shoots:
        length = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum(); n = int(length * (1 - t0) / sp['every']); br = sp['cols'][rnd.integers(len(sp['cols']))]
        for k in range(n):
            f = (k + rnd.random()) / n; t = t0 + (1 - t0) * f; p, d = along(pts, t); d, s, u = frame(d)
            for j in range(3):
                az = rnd.uniform(0, 6.283); op = (0.28 + 0.75 * (1 - f) ** .7) * rnd.uniform(.7, 1.25); e = d * math.cos(op) + (s * math.cos(az) + u * math.sin(az)) * math.sin(op)
                L = sp['leaf'][0] * rnd.uniform(.7, 1.1); W = sp['leaf'][1]; q = [p]; g = e.copy()
                for m in range(4): g = unit(g + np.array([0, 0, -sp['droop'] / 4])); q.append(q[-1] + g * L / 4)
                q = np.array(q); w = unit(np.cross(g, rnd.normal(0, 1, 3))) * .0 + unit(np.cross(g, [rnd.normal(0, .35), rnd.normal(0, .35), 1])); wd = np.array([1, 1, .95, .8, .35]) * W / 2
                v = np.concatenate([q - w * wd[:, None], q + w * wd[:, None]]); fc = np.array([[m, m + 1, m + 6, m + 5] for m in range(4)])
                old = rnd.random() < .035; c0 = lin(150, 104, 58) if old else br * rnd.uniform(.72, 1.3); shade = np.array([.62, .85, 1, 1.08, 1.12]); c = np.concatenate([c0 * shade[:, None]] * 2); M.add(v, fc, c)
    return M

ell = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 0.86) ** 0.85 * (1 - 0.25 * np.clip((t - .75) / .25, 0, 1))        # chilaune: long oval, pointed
ova = lambda t: np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** 0.62) ** 0.8, 0, 1) * (1 - .72 * np.clip((t - .72) / .28, 0, 1)) + .06 * (t < .97)   # peepal, fig: broad, drawn-out tip
obo = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 1.35) ** 0.75
lan = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** 0.8) ** 1.05
G = lambda *a: [lin(*x) for x in a]
SP = {
 # sizes in the model's own metres (the game draws broad trees 1.5 x, pines 2 x, bushes 0.9 x)
 'broad_a': dict(f=broad_spray, size=.86, axis=.92, spread=.66, shoots=11, every=.0150, leaf=(.054, .0215), shape=ell, angle=(.65, 1.15), tilt=.38, stalk=.12, bend=(.15, .8), fold=(.08, .32), wave=.05, veins=9, rib=lin(170, 170, 100), twig=lin(92, 74, 58),
   cols=G((70, 92, 44), (78, 98, 46), (62, 84, 44), (92, 108, 50), (118, 122, 58)), tiles=4),
 'broad_b': dict(f=broad_spray, size=.80, axis=.90, spread=.66, shoots=10, every=.0205, leaf=(.057, .037), shape=ova, angle=(.7, 1.25), tilt=.42, stalk=.34, bend=(.1, .7), fold=(.05, .25), wave=.04, veins=8, rib=lin(180, 180, 110), twig=lin(120, 108, 92),
   cols=G((74, 98, 42), (84, 106, 46), (64, 90, 42), (98, 116, 50), (126, 130, 60)), tiles=4),
 'pine': dict(f=needle_spray, size=.80, shoots=9, every=.0068, leaf=(.125, .0032), droop=.7, twig=lin(104, 78, 58), cols=G((62, 80, 42), (70, 88, 46), (56, 74, 44), (80, 94, 48)), tiles=4),
 'bush_a': dict(f=broad_spray, size=.44, axis=.88, spread=.70, shoots=8, every=.0175, leaf=(.056, .025), shape=obo, angle=(.6, 1.1), tilt=.45, stalk=.08, bend=(.1, .6), fold=(.1, .35), wave=.03, veins=7, rib=lin(170, 165, 105), twig=lin(104, 84, 66),
   cols=G((82, 94, 52), (92, 102, 56), (74, 86, 48), (112, 114, 60)), tiles=2),
 'bush_b': dict(f=broad_spray, size=.48, axis=.88, spread=.68, shoots=9, every=.0170, leaf=(.074, .020), shape=lan, angle=(.5, .95), tilt=.4, stalk=.08, bend=(.2, .95), fold=(.1, .4), wave=.05, veins=10, rib=lin(165, 160, 100), twig=lin(96, 76, 60),
   cols=G((78, 92, 48), (86, 100, 52), (70, 84, 46), (104, 110, 56), (130, 116, 58)), tiles=2),
}
# ---- the camera
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
sc.cycles.filter_width = 1.0
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.clip_end = 100
def material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], o.inputs[0]); N = nt.nodes; L = nt.links
    if kind == 'col':
        a = N.new('ShaderNodeAttribute'); a.attribute_name = 'col'; ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .06; ao.samples = 8; ao.only_local = True
        mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .15; mr.inputs['From Max'].default_value = 1; mr.inputs['To Min'].default_value = .42; mr.inputs['To Max'].default_value = 1.08; L.new(ao.outputs['AO'], mr.inputs['Value'])
        g = N.new('ShaderNodeNewGeometry'); bf = N.new('ShaderNodeMix'); bf.data_type = 'RGBA'; bf.inputs[6].default_value = (1, 1, 1, 1); bf.inputs[7].default_value = (1.22, 1.16, 1.25, 1); L.new(g.outputs['Backfacing'], bf.inputs[0])      # (a leaf's under side is paler)
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(a.outputs['Color'], x.inputs[6]); L.new(bf.outputs[2], x.inputs[7])
        y = N.new('ShaderNodeVectorMath'); y.operation = 'SCALE'; L.new(x.outputs[2], y.inputs[0]); L.new(mr.outputs[0], y.inputs['Scale']); L.new(y.outputs[0], e.inputs['Color'])
    else:
        g = N.new('ShaderNodeNewGeometry'); t = N.new('ShaderNodeVectorTransform'); t.vector_type = 'NORMAL'; t.convert_from = 'WORLD'; t.convert_to = 'CAMERA'; L.new(g.outputs['Normal'], t.inputs[0])       # (Blender turns it to the eye by itself)
        y = N.new('ShaderNodeVectorMath'); y.operation = 'MULTIPLY_ADD'; y.inputs[1].default_value = (.5, .5, -.5); y.inputs[2].default_value = (.5, .5, .5); L.new(t.outputs[0], y.inputs[0]); L.new(y.outputs[0], e.inputs['Color'])
    return m
MAT = {k: material(k) for k in ('col', 'nrm')}
def shoot(M, view, h, mid, name):
    v = np.concatenate(M.v); f = np.concatenate(M.f); c = np.concatenate(M.c); me = bpy.data.meshes.new('s'); me.from_pydata(v.tolist(), [], f.tolist()); a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype('f4').ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(MAT['col'])
    o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); d = Vector((0, 0, -1)) if view == 'top' else Vector((-1, 0, 0))
    # picture: right = x (top) or -z.. see 'side': right = +z turned so that up is always along the twig (+y)
    cam.location = Vector((mid[0], mid[1], mid[2])) - d * 10
    from mathutils import Matrix
    if view == 'top': rm = Matrix(((1, 0, 0), (0, 1, 0), (0, 0, 1))).transposed()
    else: rm = Matrix(((0, 0, -1), (0, 1, 0), (1, 0, 0))).transposed()          # columns: right = -z, up = +y, back = +x
    cam.rotation_euler = rm.to_euler(); cd.ortho_scale = 2 * h; sc.render.resolution_x = sc.render.resolution_y = PX * SS; out = []
    for k in ('col', 'nrm'):
        me.materials[0] = MAT[k]; sc.view_settings.view_transform = 'Standard' if k == 'col' else 'Raw'; sc.render.filepath = f'{OUT}/tiles/{name}_{k}.png'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
info = {}; slot = 0
from PIL import Image
for nm, sp in SP.items():
    n = sp['tiles']; info[nm] = []
    for k in range(n):
        view = 'side' if k == n - 1 else 'top'
        if not ONLY or ONLY == nm:
            M = sp['f'](sp, 100 + k * 7 + len(nm)); v = np.concatenate(M.v); lo, hi = v.min(0), v.max(0); ax = 0 if view == 'top' else 2; h = float(max((hi[ax] - lo[ax]) / 2, hi[1] / 2) * 1.03); print(nm, k, 'tris', 2 * sum(len(f) for f in M.f), 'lo', lo.round(2), 'hi', hi.round(2), 'half', round(h, 3), flush=True)
            m = float(lo[ax] + hi[ax]) / 2; shoot(M, view, h, [m, h * .97, 0] if ax == 0 else [0, h * .97, m], f'{nm}_{k}')
            info[nm].append(dict(tile=slot, view=view, half=h, base=[.5 - m / (2 * h) if ax == 0 else .5 + m / (2 * h), .015]))
        slot += 1
    if info[nm]: json.dump(info[nm], open(f'{OUT}/tiles/{nm}.json', 'w'))          # (one file a kind, so the kinds can be drawn side by side in several processes)
L = {nm: json.load(open(f'{OUT}/tiles/{nm}.json')) for nm in SP if os.path.exists(f'{OUT}/tiles/{nm}.json')}
if len(L) == len(SP): json.dump(dict(grid=4, sprays=L), open(OUT + '/sprays.json', 'w'), indent=1)
