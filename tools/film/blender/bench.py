"""The test shot (Dec 28): Kaji on the bench with the baby, drawn as a film: python3 tools/film/blender/bench.py <folder> <w> <h> <samples> <seconds, or from:to>"""
import math, os, sys, time; import numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from stage import *; import stage
OUT, W, H, SPP = sys.argv[1], *map(int, sys.argv[2:5]); os.makedirs(OUT, exist_ok=True); PLATES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plates'); rng = np.random.default_rng(7)
sc = begin(W, H, SPP, .35)
LIGHT = {}      # two set-ups, each with its own hour of light: 'child' from his left and a little behind; 'face' from where the other man stands, so Kaji sits in his shadow until he goes
SUNA = sun(103, 33, 9.5, '#ffd2a0', .7); LIGHT['child'] = [bpy.data.objects[-1]] if False else [sc.collection.objects[-1]]; SUN = sun(59, 19, 6.5, '#ffdcb8', .7); LIGHT['face'] = [sc.collection.objects[-1]]; world('#8fa9c8', '#d6d6cf', .85, SUN)
# ---------- the ground: earth, small stones, dry grass, last year's leaves
g = photo('earth', 'terrain/litter_albedo.webp', 'terrain/litter_normal.webp', 1.6, .9, (.95, .88, .78, 1)); n = 220; xs, ys = np.meshgrid(np.linspace(-9, 6, n), np.linspace(-9, 9, n), indexing='ij'); zs = .02 * np.sin(xs * 1.3 + ys * .7) + .012 * np.sin(xs * 3.1 - ys * 2.3) - .02 * np.exp(-(xs ** 2) / .3); i = np.arange(n * n).reshape(n, n); mesh('ground', np.c_[xs.ravel(), ys.ravel(), zs.ravel()], np.c_[i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()], g)
def stones(k):
    import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=2, radius=1); V = np.array([v.co for v in b.verts]); F = np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); V = V * (1 + .18 * np.sin(V @ [3.1, 2.2, 1.7])[:, None] + .1 * np.sin(V @ [-4, 5.2, 3])[:, None]) * [1, .8, .55]; p = np.c_[rng.uniform(-3, 2.5, k), rng.uniform(-3, 3, k), np.zeros(k)]; r = turn(rng.uniform(-.4, .4, k), rng.uniform(-.4, .4, k), rng.uniform(0, 6.3, k)); s = .004 + .016 * rng.random(k) ** 3; scatter('stones', V, F, p, r, s, photo('stone', 'terrain/rock_albedo.webp', 'terrain/rock_normal.webp', .5, .8))
stones(5000)
def grass(k):
    q = np.linspace(0, 1, 6); V = np.vstack([np.c_[-.0016 * (1 - q ** 1.6), .10 * q ** 2.2 * .5, q * .2], np.c_[.0016 * (1 - q ** 1.6), .10 * q ** 2.2 * .5, q * .2]]); F = [[a, a + 6, a + 7, a + 1] for a in range(5)]; c = np.c_[rng.uniform(-8, 3, 700), rng.uniform(-7, 7, 700)]; c = c[(np.abs(c[:, 0]) > .5) | (np.abs(c[:, 1]) > 1.1)]; w = rng.integers(0, len(c), k); far = c[w] + rng.normal(0, .05, (k, 2)); keep = far[:, 0] < .9; far = far[keep]; k = len(far); scatter('grass', V, F, np.c_[far, np.zeros(k)], turn(rng.normal(0, .25, k), rng.normal(0, .25, k), rng.uniform(0, 6.3, k)), rng.uniform(.5, 1.9, k), leafy('grass', '#8d8450', '#6d7a3c', .4))
grass(60000)
LEAF_V = [(0, 0, 0), (.012, .018, .004), (0, .02, 0), (-.012, .018, .004), (.013, .038, .006), (0, .04, .001), (-.013, .038, .006), (0, .066, -.004)]; LEAF_F = [[0, 1, 2], [0, 2, 3], [1, 4, 5], [1, 5, 2], [2, 5, 6], [2, 6, 3], [4, 7, 5], [5, 7, 6]]
k = 700; scatter('fallen', LEAF_V, LEAF_F, np.c_[rng.uniform(-3, 2, k), rng.uniform(-3, 3, k), np.full(k, .006)], turn(rng.normal(0, .3, k), rng.normal(0, .3, k), rng.uniform(0, 6.3, k)), rng.uniform(.6, 1.3, k), leafy('dry', '#8a5a2c', '#b58a48', .3))
# the tree above: never seen, it only breaks the sunlight into spots
def crown(k, S):
    c = np.array([S.x, S.y, S.z]) * 7.5 + [0, 0, .7]; blobs = c + rng.normal(0, 1, (46, 3)) * [1.5, 1.7, 1.2]; w = rng.integers(0, 46, k); p = blobs[w] + rng.normal(0, .22, (k, 3)); return scatter('crown', LEAF_V, LEAF_F, p, turn(rng.uniform(0, 6.3, k), rng.uniform(0, 6.3, k), rng.uniform(0, 6.3, k)), rng.uniform(1.1, 1.9, k), leafy('leaf', '#4f6b26', '#7f9440', .5))
LIGHT['child'].append(crown(6500, SUNA)); LIGHT['face'].append(crown(10500, SUN))
# shrubs across the way: only seen as soft round lights
k = 26000; c_ = np.c_[rng.uniform(-6.5, -4.2, 60), rng.uniform(-4.5, 4.5, 60), rng.uniform(.2, 1.5, 60)]; w_ = rng.integers(0, 60, k); hp = c_[w_] + rng.normal(0, 1, (k, 3)) * [.35, .42, .38]; hp = hp[hp[:, 2] > .05]; k = len(hp); scatter('shrubs', LEAF_V, LEAF_F, hp, turn(rng.uniform(0, 6.3, k), rng.uniform(0, 6.3, k), rng.uniform(0, 6.3, k)), rng.uniform(.8, 1.7, k), leafy('shrub', '#4c5f34', '#8c8653', .45))
# ---------- the bench: three old planks on two blocks
def wood():
    m, N, L, b = nodes('wood'); co = N.new('ShaderNodeTexCoord'); ob = N.new('ShaderNodeObjectInfo'); add = N.new('ShaderNodeVectorMath'); L.new(co.outputs['Object'], add.inputs[0]); sc_ = N.new('ShaderNodeVectorMath'); sc_.operation = 'SCALE'; sc_.inputs[0].default_value = (31, 17, 9); L.new(ob.outputs['Random'], sc_.inputs['Scale']); L.new(sc_.outputs[0], add.inputs[1]); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14, .9, 14); L.new(add.outputs[0], mp.inputs['Vector'])
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 1.; n1.inputs['Detail'].default_value = 3; n1.inputs['Distortion'].default_value = .6; L.new(mp.outputs[0], n1.inputs['Vector']); wv = N.new('ShaderNodeMath'); wv.operation = 'MULTIPLY'; wv.inputs[1].default_value = 60; L.new(n1.outputs['Fac'], wv.inputs[0]); si = N.new('ShaderNodeMath'); si.operation = 'SINE'; L.new(wv.outputs[0], si.inputs[0])
    m2 = N.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = (420, 9, 420); L.new(add.outputs[0], m2.inputs['Vector']); n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Detail'].default_value = 5; n2.inputs['Scale'].default_value = 1; L.new(m2.outputs[0], n2.inputs['Vector']); n3 = N.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value = 7; n3.inputs['Detail'].default_value = 7; L.new(add.outputs[0], n3.inputs['Vector'])
    ma = lambda op, a, b_: (lambda q: (setattr(q, 'operation', op), [L.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b_))], q.outputs[0])[2])(N.new('ShaderNodeMath')); f = ma('ADD', ma('ADD', ma('MULTIPLY', si.outputs[0], .10), ma('MULTIPLY', n2.outputs['Fac'], .75)), ma('MULTIPLY', n3.outputs['Fac'], .35)); r = N.new('ShaderNodeValToRGB'); E = r.color_ramp.elements; E[0].position, E[1].position = .30, .82; E[0].color, E[1].color = lin('#33241a'), lin('#a08a70'); e = E.new(.52); e.color = lin('#6b4f38'); L.new(f, r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .0014; L.new(f, bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .62; return m
WOOD = wood()
def plank(x0, x1, y0, y1, z0, z1, bow=0):
    import bmesh; b = bmesh.new(); bmesh.ops.create_cube(b, size=1); [setattr(v, 'co', Vector(((v.co.x + .5) * (x1 - x0) + x0, (v.co.y + .5) * (y1 - y0) + y0, (v.co.z + .5) * (z1 - z0) + z0))) for v in b.verts]; bmesh.ops.subdivide_edges(b, edges=[e for e in b.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > .1], cuts=40); bmesh.ops.bevel(b, geom=[e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle() > .5], offset=.006, segments=3, affect='EDGES')
    for v in b.verts: y = v.co.y; v.co.z += bow * (1 - (y / .85) ** 2) + .0015 * math.sin(y * 23 + x0 * 40); v.co.x += .0018 * math.sin(y * 17 + x0 * 90)
    me = bpy.data.meshes.new('plank'); b.to_mesh(me); b.free(); me.materials.append(WOOD); me.shade_smooth_by_angle(angle=.7) if hasattr(me, 'shade_smooth_by_angle') else me.shade_smooth(); o = bpy.data.objects.new('plank', me); sc.collection.objects.link(o); return o
for x0, x1, bow in ((-.205, -.075, -.004), (-.062, .070, -.007), (.083, .212, -.003)): plank(x0, x1, -.86, .87, .432, .472, bow)
for y in (-.66, .66): plank(-.18, .18, y - .05, y + .05, .02, .43)
nail = nodes('nail'); nail[3].inputs['Metallic'].default_value = 1; nail[3].inputs['Base Color'].default_value = lin('#6b5a4c'); nail[3].inputs['Roughness'].default_value = .45; a = np.linspace(0, 2 * np.pi, 15)[:-1]; NV = np.vstack([[0, 0, .0012], np.c_[np.cos(a) * .0045, np.sin(a) * .0045, a * 0]]); NF = [[0, i + 1, (i + 1) % 14 + 1] for i in range(14)]; pl = [(x, y + d, .472 + b_ * (1 - (y / .85) ** 2) + .0004) for x, b_ in ((-.14, -.004), (.004, -.007), (.147, -.003)) for y in (-.66, .66) for d in (-.02, .022)]; scatter('nails', NV, NF, pl, np.tile(np.eye(3), (12, 1, 1)), np.ones(12), nail[0])
# ---------- the world far behind (the game's own), as seen from the bench
plate('field', f'{PLATES}/x_plate_0.5.webp', (1.55, 0, 1.0), (-9.25, .6, 1.25), 44, 60, 1.7); plate('road', f'{PLATES}/x_plate_1.5.webp', (-1.45, 0, 1.45), (12.75, -.6, 1.0), 44, 60, 1.6)
if not os.environ.get('EMPTY'): import bench_people as BP
else: BP = None
def card(name, p, at, size, power, col):      # a white cloth held up beside the camera, as on a film set
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = lin(col)[:3]; o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.matrix_world = Matrix.Translation(p) @ (Vector(p) - Vector(at)).to_track_quat('Z', 'Y').to_matrix().to_4x4(); o.visible_camera = False; return o
LIGHT['face'] += [card('eye light', (1.75, 1.00, 1.75), (.1, .03, 1.25), .28, 3.0, '#fff0e0'), card('edge', (-.95, -1.05, 1.95), (0, 0, 1.25), .5, 1.5, '#ffdcb0')]
CAM = camera(85, 2.0)
CUT = 3.4
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def shot(t):
    hand = lambda s: .0030 * math.sin(t * 1.3 + s) + .0014 * math.sin(t * 3.7 + s * 2)      # held by a person: it breathes
    if t < CUT: k = t / CUT; p = (1.34 - .14 * k + hand(1), .02 + .10 * k + hand(2), 1.16 + hand(3)); at = (.18, .085, .845 + .008 * k); aim(CAM, p, at, (.26, .17, .87)); CAM.data.lens = 85; CAM.data.dof.aperture_fstop = 2.4
    else: k = (t - CUT) / (8.8 - CUT); p = (1.42 - .16 * k + hand(1), .22 + .05 * k + hand(2), 1.21 + hand(3)); e = sum((BP.eyes_at(max(0, t + d))[0] for d in (-.3, 0, .3))) / 3 if BP else np.array([.09, .03, 1.25]); at = (.05, .02 + .55 * (e[1] - .02), 1.222 + .55 * (e[2] - 1.25)); aim(CAM, p, at, tuple(e + BP.f.R[BP.head][:, 0] * .012) if BP else at); CAM.data.lens = 92; CAM.data.dof.aperture_fstop = 3.2
def draw(t, name):
    shot(t); [setattr(o, 'hide_render', (n == 'child') != (t < CUT)) for n, v in LIGHT.items() for o in v]; sc.view_settings.exposure = .55 if t < CUT else .92; BP and BP.at(t); 
    if BP: BP.man.hide_render = t < CUT
    sc.render.filepath = name; t0 = time.time(); bpy.ops.render.render(write_still=True); print(f'{t:.3f} {time.time() - t0:.1f} s', flush=True)
if ':' in sys.argv[5]:
    a, b = map(float, sys.argv[5].split(':'))
    k, n = map(int, os.environ.get('SHARE', '0/1').split('/'))      # (two cards: each takes every second picture)
    for i in list(range(round(a * 24), round(b * 24)))[k::n]: f = f'{OUT}/{i:05d}.png'; os.path.exists(f) or draw(i / 24, f)
else:
    for t in sys.argv[5].split(','): draw(float(t), f'{OUT}/t{t}.png')
