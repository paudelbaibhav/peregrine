"""The corridor of the hospital, drawn with Blender's Cycles: light that goes round corners, on the films' own people (tools/film/people).
python3 tools/film/blender/hospital.py <pictures.json of dump.mjs> <folder> [w h samples every]      -> <folder>/00000.png ..."""
import json, math, os, sys, time; import numpy as np, bpy, bmesh; from mathutils import Matrix, Vector
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here + '/../people'); from skin import Person, REST
SRC, OUT = sys.argv[1], sys.argv[2]; W, H, SPP, EVERY = [int(a) for a in sys.argv[3:7]] if len(sys.argv) > 6 else (1920, 1080, 64, 1); BIN = os.environ.get('PEOPLE', here + '/../people/bin'); os.makedirs(OUT, exist_ok=True)
F = json.load(open(SRC))[::EVERY]; ONLY = [int(x) for x in os.environ['ONLY'].split(',')] if os.environ.get('ONLY') else None
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = sc.render; R.engine = 'CYCLES'; C = sc.cycles; C.device = 'CPU'; C.samples = SPP; C.use_adaptive_sampling = True; C.adaptive_threshold = .03; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.max_bounces = 7; C.diffuse_bounces = 5; C.glossy_bounces = 3; C.transmission_bounces = 2; C.caustics_reflective = C.caustics_refractive = False; C.sample_clamp_indirect = 6; C.use_light_tree = True; R.use_persistent_data = True
R.resolution_x, R.resolution_y, R.resolution_percentage = W, H, 100; R.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 1.25
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
def mat(name, col, rough=.6, metal=0, emit=0, bump=None, spec=.5, coat=0, vary=.06, scale=6):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if emit: b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = emit
    c = lin(col); co = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 8; L.new(co.outputs['Object'], n.inputs['Vector']); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .7; r.color_ramp.elements[0].color = tuple(v * (1 - 3 * vary) for v in c[:3]) + (1,); r.color_ramp.elements[1].color = tuple(min(1, v * (1 + vary)) for v in c[:3]) + (1,); L.new(n.outputs['Fac'], r.inputs['Fac']); L.new(r.outputs['Color'], b.inputs['Base Color'])
    if bump: k = N.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = bump[0]; k.inputs['Detail'].default_value = 4; L.new(co.outputs['Object'], k.inputs['Vector']); q = N.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump[1]; q.inputs['Distance'].default_value = .004; L.new(k.outputs['Fac'], q.inputs['Height']); L.new(q.outputs['Normal'], b.inputs['Normal'])
    return m
def box(name, lo, hi, m, bevel=0):
    me = bpy.data.meshes.new(name); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=[hi[i] - lo[i] for i in range(3)], verts=b.verts); bmesh.ops.translate(b, vec=[(hi[i] + lo[i]) / 2 for i in range(3)], verts=b.verts); (bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=2, affect='EDGES') if bevel else None); b.to_mesh(me); b.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if bevel: me.shade_smooth()
    return o
def tube(name, a, b, r, m, n=20):
    a, b = Vector(a), Vector(b); me = bpy.data.meshes.new(name); g = bmesh.new(); bmesh.ops.create_cone(g, cap_ends=True, segments=n, radius1=r, radius2=r, depth=(b - a).length); g.to_mesh(me); g.free(); me.materials.append(m); me.shade_smooth(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.matrix_world = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4(); return o
def ball(name, p, s, m):
    me = bpy.data.meshes.new(name); g = bmesh.new(); bmesh.ops.create_uvsphere(g, u_segments=32, v_segments=20, radius=1); g.to_mesh(me); g.free(); me.materials.append(m); me.shade_smooth(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = p; o.scale = s; return o
def text(s, size, p, rot, m, font=None):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .001
    if font and os.path.exists(font): c.font = bpy.data.fonts.load(font)
    c.materials.append(m); o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); o.location = p; o.rotation_euler = rot; return o
# ---------- the room
cream, green, white, wood, steel, dark = mat('cream', '#cfc6ae', .75, bump=(60, .25), vary=.05, scale=2.2), mat('green', '#5f8f82', .28, bump=(35, .18), vary=.08, scale=2.6, coat=.25), mat('white', '#d8d6cc', .8, bump=(50, .2), vary=.05, scale=1.6), mat('wood', '#6b4a30', .45, vary=.12, scale=14, coat=.2), mat('steel', '#9a9ea0', .32, 1, vary=.05), mat('dark', '#1c1d20', .5)
def floor():
    m = bpy.data.materials.new('floor'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; co = N.new('ShaderNodeTexCoord'); v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 95; L.new(co.outputs['Object'], v.inputs['Vector']); r = N.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements; e[0].color = lin('#8f897b'); e[1].position = .30; e[1].color = lin('#a9a292')
    for p, c in ((.55, '#6f6a60'), (.68, '#b9b2a2'), (.86, '#7c5a48')): q = e.new(p); q.color = lin(c)
    L.new(v.outputs['Color'], r.inputs['Fac']); t = N.new('ShaderNodeTexBrick'); t.offset = 0; t.inputs['Scale'].default_value = 1; t.inputs['Mortar Size'].default_value = .004; t.inputs['Brick Width'].default_value = .5; t.inputs['Row Height'].default_value = .5; t.inputs['Mortar'].default_value = (.03, .03, .028, 1); t.inputs['Mortar Smooth'].default_value = .3; L.new(co.outputs['Object'], t.inputs['Vector']); L.new(r.outputs['Color'], t.inputs['Color1']); L.new(r.outputs['Color'], t.inputs['Color2']); L.new(t.outputs['Color'], b.inputs['Base Color'])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.7; n.inputs['Detail'].default_value = 10; L.new(co.outputs['Object'], n.inputs['Vector']); k = N.new('ShaderNodeMapRange'); k.inputs['From Min'].default_value = .3; k.inputs['From Max'].default_value = .72; k.inputs['To Min'].default_value = .13; k.inputs['To Max'].default_value = .42; L.new(n.outputs['Fac'], k.inputs['Value']); L.new(k.outputs['Result'], b.inputs['Roughness']); return m
X0, X1, Y, Z = -4., 15., 1.35, 3.0; box('floor', (X0, -Y, -.1), (X1 + 3, Y, 0), floor()); box('ceiling', (X0, -Y - .2, Z), (X1 + 3, Y + .2, Z + .1), white)
def wall(y0, y1, holes, face):      # along x, with holes (x0, x1, z0, z1); green to 1.25 m, a dark line, cream above
    for lo, hi, m in ((0, 1.22, green), (1.22, 1.26, dark), (1.26, Z, cream)):
        xs = sorted({X0, X1, *[h[0] for h in holes], *[h[1] for h in holes]})
        for a, b in zip(xs, xs[1:]):
            h = next((h for h in holes if h[0] <= a and b <= h[1]), None); parts = [(lo, hi)] if not h else [(lo, min(hi, h[2])), (max(lo, h[3]), hi)]
            for p, q in parts:
                if q - p > .001: box('wall', (a, y0, p), (b, y1, q), m)
WIN = [(1.6, 3.0), (4.7, 6.1 + .5), (8.0, 9.6), (11.2, 12.6)]; wall(Y, Y + .28, [(a, b, 1.0, 2.45) for a, b in WIN], 1); wall(-Y - .2, -Y, [(12.6, 13.5, 0, 2.1), (2.0, 2.9, 0, 2.1)], -1)
for a, b in WIN:      # frames, bars, a stone sill
    box('sill', (a - .06, Y - .07, .96), (b + .06, Y + .3, 1.0), white, .006)
    for x in (a, (a + b) / 2, b): box('frame', (x - .025, Y + .10, 1.0), (x + .025, Y + .15, 2.45), wood)
    for z in (1.02, 1.95, 2.43): box('frame', (a, Y + .10, z - .025), (b, Y + .15, z + .025), wood)
    for i in range(1, 9): x = a + (b - a) * i / 9; tube('bar', (x, Y + .2, 1.0), (x, Y + .2, 2.45), .007, dark, 8)
box('skirt', (X0, Y - .015, 0), (X1, Y, .11), dark); box('skirt', (X0, -Y, 0), (X1, -Y + .015, .11), dark)
door = mat('door', '#7f8f86', .4, vary=.07, scale=5, coat=.2)
for a, b in ((12.6, 13.5), (2.0, 2.9)): box('sidedoor', (a, -Y - .12, 0), (b, -Y - .07, 2.1), door); box('jamb', (a - .06, -Y - .02, 0), (a, -Y + .02, 2.16), wood); box('jamb', (b, -Y - .02, 0), (b + .06, -Y + .02, 2.16), wood); box('jamb', (a - .06, -Y - .02, 2.1), (b + .06, -Y + .02, 2.16), wood); ball('knob', (b - .09, -Y - .04, 1.02), (.03, .03, .03), steel)
# the end wall with the two doors; behind them a white, bright room
for a, b, lo, hi, m in ((-Y, -.85, 0, 1.22, green), (.85, Y, 0, 1.22, green), (-Y, -.85, 1.26, Z, cream), (.85, Y, 1.26, Z, cream), (-.85, .85, 2.15, Z, cream), (-Y, -.85, 1.22, 1.26, dark), (.85, Y, 1.22, 1.26, dark)): box('end', (X1, a, lo), (X1 + .15, b, hi), m)
for a, b, lo, hi in ((-.92, -.85, 0, 2.22), (.85, .92, 0, 2.22), (-.92, .92, 2.15, 2.22)): box('jamb', (X1 - .03, a, lo), (X1 + .17, b, hi), wood)
leaf = []
for s in (-1, 1):
    e = bpy.data.objects.new('hinge', None); sc.collection.objects.link(e); e.location = (X1 + .08, s * .85, 0); parts = [box('leaf', (-.025, -.84 if s > 0 else 0, .01), (.025, 0 if s > 0 else .84, 2.14), door, .004), box('kick', (-.03, -.80 if s > 0 else .04, .03), (.03, -.04 if s > 0 else .80, .32), steel), box('plate', (-.032, (-.80 if s > 0 else .70), .95), (.032, (-.70 if s > 0 else .80), 1.25), steel)]
    glass = mat('port', '#cfe3e6', .25, emit=.9); parts.append(ball('port', (0, -s * .42, 1.55), (.032, .13, .13), glass)); parts.append(tube('ring', (-.034, -s * .42, 1.55), (.034, -s * .42, 1.55), .15, steel, 40)); parts[-1].scale = (1, 1, .82)
    for p in parts: p.parent = e
    leaf.append((e, s))
room = mat('room', '#dfe8e6', .7); box('back', (X1 + 2.9, -Y - .5, 0), (X1 + 3, Y + .5, Z), room); box('sideb', (X1 + .15, Y, 0), (X1 + 3, Y + .1, Z), room); box('sidec', (X1 + .15, -Y - .1, 0), (X1 + 3, -Y, Z), room); box('far', (X0 - .1, -Y, 0), (X0, Y, Z), cream)
def area(name, p, size, power, col, rot=(0, 0, 0)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = lin(col)[:3]; l.shape = 'RECTANGLE'; l.size, l.size_y = size; o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = p; o.rotation_euler = rot; o.visible_camera = False; return l
area('inside', (X1 + 1.6, 0, Z - .1), (1.6, 1.6), 60, '#e8f4ff'); tubeM = mat('tube', '#eaf6f2', .4, emit=3.2)
area('fill', (11.6, .5, Z - .16), (1.6, .9), 22, '#ffe8cc')
for x in (-1.5, 3.2, 7.4, 11.6): box('fit', (x - .62, .28, Z - .07), (x + .62, .36, Z), white); tube('tl', (x - .58, .32, Z - .09), (x + .58, .32, Z - .09), .014, tubeM, 12)
# the red lamp and the sign over the doors
red = mat('red', '#ff2010', .3, emit=0, vary=0); redB = red.node_tree.nodes['Principled BSDF']; redB.inputs['Emission Color'].default_value = (1, .035, .012, 1); box('lampbox', (X1 - .14, -.20, 2.42), (X1, .20, 2.62), dark, .01); box('lamp', (X1 - .19, -.17, 2.445), (X1 - .13, .17, 2.595), red, .02); redL = area('redL', (X1 - .24, 0, 2.52), (.34, .16), 0, '#ff2a14', (0, math.radians(-90 + 8), 0)); redL.color = (1, .05, .02)
sign = mat('sign', '#1f4f86', .4, vary=.02); ink = mat('ink', '#f1efe6', .5, emit=.15); FONT = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'; box('sign', (X1 - .02, -.62, 2.70), (X1, .62, 2.92), sign); text('OPERATION THEATRE', .115, (X1 - .024, 0, 2.81), (math.radians(90), 0, math.radians(-90)), ink, FONT)
# benches, posters, a clock, the radio on the sill, a trolley, a plant
for a, b in ((4.2, 6.5), (7.9, 10.1)):
    for i in range(4): box('slat', (a, -Y + .10 + .11 * i, .435), (b, -Y + .19 + .11 * i, .465), wood, .005)
    for i in range(2): box('slat', (a, -Y + .045, .62 + .14 * i), (b, -Y + .07, .73 + .14 * i), wood, .005)
    for x in (a + .15, (a + b) / 2, b - .15): tube('leg', (x, -Y + .12, 0), (x, -Y + .12, .44), .016, steel); tube('leg', (x, -Y + .50, 0), (x, -Y + .50, .44), .016, steel); tube('leg', (x, -Y + .12, .42), (x, -Y + .50, .42), .014, steel); tube('leg', (x, -Y + .07, .42), (x, -Y + .055, .88), .014, steel)
for x, z, w, h, c, d in ((3.45, 1.72, .5, .7, '#d9c9a0', '#b3402f'), (7.1, 1.70, .62, .44, '#e6e2d2', '#2f6f8f'), (11.0, 1.74, .46, .64, '#dfe6df', '#3f7f5a'), (6.9, 2.2, .3, .2, '#f0ede2', '#8f2f2a')): box('poster', (x, -Y, z - h / 2), (x + w, -Y + .006, z + h / 2), mat('po', c, .6)); box('po2', (x + .05, -Y + .005, z + h * .22), (x + w - .05, -Y + .008, z + h * .40), mat('pp', d, .6)); [box('po3', (x + .06, -Y + .005, z + h * (.10 - .10 * i)), (x + w - (.08 + .07 * (i % 3)), -Y + .008, z + h * (.13 - .10 * i)), dark) for i in range(5)]
CL = (10.9, -Y + .02, 2.35); cm = tube('clock', (CL[0], -Y, CL[2]), (CL[0], -Y + .04, CL[2]), .17, mat('face', '#efece0', .4), 48); tube('rim', (CL[0], -Y, CL[2]), (CL[0], -Y + .035, CL[2]), .185, dark, 48); hands = []
for l, r in ((.10, .009), (.145, .006)): e = bpy.data.objects.new('hand', None); sc.collection.objects.link(e); e.location = (CL[0], -Y + .046, CL[2]); b = box('hand', (-r, -.002, -.02), (r, .002, l), dark); b.parent = e; hands.append(e)
RD = (6.35, Y + .02, 1.0); radio = mat('radio', '#7d3f2c', .35, vary=.05, coat=.3); box('radio', (RD[0] - .16, RD[1] - .055, 1.002), (RD[0] + .16, RD[1] + .055, 1.19), radio, .012); box('grill', (RD[0] - .14, RD[1] - .06, 1.03), (RD[0] + .02, RD[1] - .053, 1.165), mat('gr', '#c9b98f', .7, bump=(300, .8))); box('dial', (RD[0] + .035, RD[1] - .06, 1.12), (RD[0] + .145, RD[1] - .054, 1.165), mat('di', '#f3d9a0', .3, emit=1.0)); tube('k1', (RD[0] + .06, RD[1] - .075, 1.07), (RD[0] + .06, RD[1] - .05, 1.07), .018, dark); tube('k2', (RD[0] + .12, RD[1] - .075, 1.07), (RD[0] + .12, RD[1] - .05, 1.07), .018, dark); tube('ant', (RD[0] + .14, RD[1], 1.19), (RD[0] + .34, RD[1] + .03, 1.62), .0035, steel, 8)
for z in (.32, .84): box('tray', (13.75, -Y + .08, z), (14.55, -Y + .55, z + .02), steel, .004)
for x in (13.79, 14.51):
    for y in (.12, .51): tube('tp', (x, -Y + y, .05), (x, -Y + y, .95), .011, steel); ball('wh', (x, -Y + y, .045), (.04, .02, .04), dark)
for i in range(4): tube('jar', (13.9 + .15 * i, -Y + .3, .86), (13.9 + .15 * i, -Y + .3, .98 + .02 * (i % 2)), .035, mat('jar', ['#dfe8ea', '#b9874a', '#cfd9dc', '#7f9fa8'][i], .12, coat=.5))
box('cloth', (14.0, -Y + .12, .34), (14.4, -Y + .5, .44), mat('linen', '#e4e6e2', .9, bump=(40, .5)), .03); pot = tube('pot', (14.65, 1.05, 0), (14.65, 1.05, .3), .15, mat('pot', '#8a4a32', .7)); leafM = mat('leaf', '#3f6b35', .4, coat=.2); rng = np.random.default_rng(3)
for i in range(34): a, h, l = rng.uniform(0, 6.28), rng.uniform(.32, .85), rng.uniform(.10, .22); q = ball('lf', (14.65 + math.cos(a) * l * .7, 1.05 + math.sin(a) * l * .7, h), (l * .6, l * .22, .006), leafM); q.rotation_euler = (rng.uniform(-.5, .5), rng.uniform(-.7, .3), a)
# ---------- daylight: a low sun through the windows, a bright sky, hills far away
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .72, 1, 1); bg.inputs[1].default_value = 1.1
sunl = bpy.data.lights.new('sun', 'SUN'); sunl.energy = 9; sunl.color = (1, .80, .56); sunl.angle = math.radians(.9); sun = bpy.data.objects.new('sun', sunl); sc.collection.objects.link(sun); out = mat('outside', '#b9d3e6', 1, emit=2.6, vary=0); box('out', (-12, 9, -2), (28, 9.1, 9), out).visible_shadow = False; hill = mat('hill', '#7f9a86', 1, emit=.55, vary=.2, scale=.5)
for i in range(9): o = ball('hill', (-8 + i * 4 + rng.uniform(-1, 1), 8.6, -1.2), (4.2, .2, rng.uniform(2.2, 3.4)), hill); o.visible_shadow = False
bpy.data.objects['out'].visible_diffuse = False
for a, b in WIN: area('win', ((a + b) / 2, Y + .32, 1.72), (b - a, 1.4), 44, '#cfe2ff', (math.radians(90), 0, 0))
# ---------- people
def cloth():
    m = bpy.data.materials.new('people'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = .78; b.inputs['Sheen Weight'].default_value = .12; b.inputs['Specular IOR Level'].default_value = .35; a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; L.new(a.outputs['Color'], b.inputs['Base Color']); co = N.new('ShaderNodeAttribute'); co.attribute_name = 'rest'; n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 420; L.new(co.outputs['Vector'], n.inputs['Vector']); q = N.new('ShaderNodeBump'); q.inputs['Strength'].default_value = .25; q.inputs['Distance'].default_value = .0012; L.new(n.outputs['Fac'], q.inputs['Height']); L.new(q.outputs['Normal'], b.inputs['Normal']); return m
CL_M = cloth(); cast = {}
def person(k, who):
    if k in cast: return cast[k]
    p = Person(f'{BIN}/{who}.bin'); me = bpy.data.meshes.new(k); me.from_pydata(p.P.tolist(), [], p.T.tolist()); me.materials.append(CL_M); c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([p.C, np.ones((len(p.C), 1))], 1).astype(np.float32).ravel()); r = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); r.data.foreach_set('vector', p.P.astype(np.float32).ravel()); me.shade_smooth(); o = bpy.data.objects.new(k, me); sc.collection.objects.link(o); cast[k] = (p, o); return cast[k]
BONE = ['hips', 'spine', 'chest', 'neck', 'head']; bundle = bpy.data.objects.new('bundle', None); sc.collection.objects.link(bundle); lm = mat('blanket', '#e6ddca', .9, bump=(60, .6)); parts = [ball('b1', (0, 0, 0), (.10, .235, .095), lm), ball('b2', (.042, -.186, .044), (.062, .064, .062), mat('babyskin', '#b98260', .55)), ball('b3', (-.008, -.204, .008), (.082, .084, .082), mat('cap', '#efe3c4', .9, bump=(90, .7))), ball('b4', (0, .05, 0), (.102, .02, .099), mat('band', '#b3423a', .9))]
for b in parts: b.parent = bundle
quat = lambda q: Matrix.LocRotScale(None, __import__('mathutils').Quaternion((q[3], q[0], q[1], q[2])), None)
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co; cam.dof.use_dof = True; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.dof.aperture_blades = 7
def pose(f):
    S = f['state']
    for k, (p, o) in cast.items(): o.hide_render = k not in f['people']
    for k, q in f['people'].items(): p, o = person(k, q['who']); o.hide_render = False; V = p.at(q['b']); o.data.vertices.foreach_set('co', V.astype(np.float32).ravel()); o.data.update(); o.matrix_world = Matrix.Translation((q['x'], q['y'], q['z'])) @ Matrix.Rotation(q['yaw'], 4, 'Z')
    bundle.hide_render = True
    for b in parts: b.hide_render = True
    for k, bone, thing in f['held']:
        if k not in f['people']: continue
        q = f['people'][k]; b = np.array(q['b']).reshape(17, 7)[BONE.index(bone)]; p, o = cast[k]; M = Matrix.Translation((q['x'], q['y'], q['z'])) @ Matrix.Rotation(q['yaw'], 4, 'Z') @ Matrix.Scale(p.size, 4) @ Matrix.Translation(b[:3]) @ quat(b[3:]) @ Matrix.Translation((.225, -.01, -.115 - (.02 if q['who'] == 'kaji' else 0))) @ Matrix.Rotation(math.radians(-8), 4, 'Y'); bundle.matrix_world = M
        for b in parts: b.hide_render = False
    redB.inputs['Emission Strength'].default_value = 16 * S['lamp'] + .02; redL.energy = 9 * S['lamp']
    for e, s in leaf: e.rotation_euler = (0, 0, -s * math.radians(78) * S['door'])
    k = S['sun']; az = math.radians(200 + 32 * k); el = math.radians(37 - 12 * k); d = Vector((math.cos(el) * math.cos(az - math.radians(90)) * .55, math.cos(el), math.sin(el))); d.x = -.55 + .95 * k; sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sunl.energy = 10 - 3 * k; sunl.color = (1, .80 - .13 * k, .56 - .20 * k)
    m = S['clock'] / 60 + 14 * 60 + 40; hands[0].rotation_euler = (0, math.radians(m / 2), 0); hands[1].rotation_euler = (0, math.radians(m * 6), 0)
    v = f['cam']; p, a = Vector(v['p']), Vector(v['at']); co.location = p; co.rotation_euler = ((a - p).to_track_quat('-Z', 'Y') @ __import__('mathutils').Quaternion((0, 0, 1), math.radians(v.get('roll', 0)))).to_euler(); cam.lens = 12 / math.tan(math.radians(v['fov']) / 2); n = (a - p).normalized(); fo = v.get('focus'); cam.dof.focus_distance = (Vector(fo) - p).dot(n) if isinstance(fo, list) else (a - p).length; cam.dof.aperture_fstop = v.get('f') or 5.6; cam.clip_start = .02
t0 = time.time()
for n, f in enumerate(F):
    if ONLY and f['i'] not in ONLY: continue
    fn = f'{OUT}/{f["i"]:05d}.png'
    if os.path.exists(fn): continue
    pose(f); C.seed = f['i']; R.filepath = fn; bpy.ops.render.render(write_still=True)
    if n % 10 == 0: print('PICTURE', f['i'], round((time.time() - t0) / (n + 1), 1), 's each', flush=True)
