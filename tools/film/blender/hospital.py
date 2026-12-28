"""The corridor of the hospital: light that goes round corners. room(sc) builds it in the scene and gives what changes in it: the lamp over the doors, the doors, the sun on the floor, the clock (state(t))."""
import math, os, numpy as np, bpy, bmesh; from mathutils import Matrix, Vector
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
def ease(k): k = min(1, max(0, k)); return k * k * (3 - 2 * k)
def state(t):      # when what happens (as acted in tools/film/scenes/f_hospital.mjs)
    return dict(lamp=t < 25.2, door=0 if t < 26.9 else ease((t - 26.9) / .8) - ease((t - 31) / 1.6), sun=0 if t < 16.39 else .25 + .75 * ease((t - 16.5) / 5.0), clock=t if t < 16.4 else 16.4 + (t - 16.4) * 900 if t < 21.4 else 4600 + t)
def room(sc):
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
        for x in (a, (a + b) / 2, b): box('frame', (x - .024, Y + .102, 1.0), (x + .024, Y + .148, 2.45), wood)
        for z in (1.02, 1.95, 2.43): box('frame', (a, Y + .10, z - .025), (b, Y + .15, z + .025), wood)
        for i in range(1, 9): x = a + (b - a) * i / 9; tube('bar', (x, Y + .2, 1.0), (x, Y + .2, 2.45), .007, dark, 8)
    box('skirt', (X0, Y - .015, 0), (X1, Y, .11), dark); box('skirt', (X0, -Y, 0), (X1, -Y + .015, .11), dark)
    door = mat('door', '#7f8f86', .4, vary=.07, scale=5, coat=.2)
    for a, b in ((12.6, 13.5), (2.0, 2.9)): box('sidedoor', (a, -Y - .12, 0), (b, -Y - .07, 2.1), door); box('jamb', (a - .06, -Y - .02, 0), (a, -Y + .02, 2.099), wood); box('jamb', (b, -Y - .02, 0), (b + .06, -Y + .02, 2.099), wood); box('jamb', (a - .06, -Y - .02, 2.1), (b + .06, -Y + .02, 2.16), wood); ball('knob', (b - .09, -Y - .04, 1.02), (.03, .03, .03), steel)
    # the end wall with the two doors; behind them a white, bright room
    for a, b, lo, hi, m in ((-Y, -.85, 0, 1.22, green), (.85, Y, 0, 1.22, green), (-Y, -.85, 1.26, Z, cream), (.85, Y, 1.26, Z, cream), (-.85, .85, 2.15, Z, cream), (-Y, -.85, 1.22, 1.26, dark), (.85, Y, 1.22, 1.26, dark)): box('end', (X1, a, lo), (X1 + .15, b, hi), m)
    for a, b, lo, hi in ((-.92, -.85, 0, 2.149), (.85, .92, 0, 2.149), (-.92, .92, 2.15, 2.22)): box('jamb', (X1 - .03, a, lo), (X1 + .17, b, hi), wood)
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
    red = mat('red', '#3a0503', .3, emit=0, vary=0); redB = red.node_tree.nodes['Principled BSDF']; redB.inputs['Emission Color'].default_value = (1, .035, .012, 1); box('lampbox', (X1 - .14, -.20, 2.42), (X1, .20, 2.62), dark, .006); box('lamp', (X1 - .19, -.17, 2.445), (X1 - .13, .17, 2.595), red, .008); redL = area('redL', (X1 - .24, 0, 2.52), (.34, .16), 0, '#ff2a14', (0, math.radians(-90 + 8), 0)); redL.color = (1, .05, .02)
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
    def at(t):
        S = state(t)
        redB.inputs['Emission Strength'].default_value = 1.0 * S['lamp'] + .02; redL.energy = 9 * S['lamp']
        for e, s in leaf: e.rotation_euler = (0, 0, -s * math.radians(78) * S['door'])
        k = S['sun']; az = math.radians(200 + 32 * k); el = math.radians(37 - 12 * k); d = Vector((math.cos(el) * math.cos(az - math.radians(90)) * .55, math.cos(el), math.sin(el))); d.x = -.55 + .95 * k; sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sunl.energy = 10 - 3 * k; sunl.color = (1, .80 - .13 * k, .56 - .20 * k)
        m = S['clock'] / 60 + 14 * 60 + 40; hands[0].rotation_euler = (0, math.radians(m / 2), 0); hands[1].rotation_euler = (0, math.radians(m * 6), 0)
    return at
