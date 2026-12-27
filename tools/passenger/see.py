"""python tools/passenger/see.py name[,name] : /tmp/pas/<name>.png, from three sides, the finished files as they are"""
import bpy, numpy as np, sys, math, struct, os; from PIL import Image; from mathutils import Vector
os.makedirs('/tmp/pas', exist_ok=True)
for name in sys.argv[1].split(','):
    b = open(f'story/people/{name}.bin', 'rb').read(); n, a, h = struct.unpack('<3I', b[4:16]); Q = np.frombuffer(b, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2)], count=n, offset=28); I = np.frombuffer(b, '<u2', offset=28 + 16 * n).reshape(-1, 3); assert len(I) == a + h
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; me = bpy.data.meshes.new('p'); me.from_pydata((Q['p'][:, :3] / 1e4).tolist(), [], I.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); u = me.uv_layers.new(name='u'); l = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', l); uv = Q['t'][l] / 65535; u.data.foreach_set('uv', uv.astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices((Q['n'][:, :3] / 127.).tolist())
    im = Image.open(f'story/people/{name}.webp'); W, H = im.size; im.crop((0, 0, W, H // 2)).save(f'/tmp/pas/{name}-c.png'); im.crop((0, H // 2, W, H)).save(f'/tmp/pas/{name}-n.png'); ob = bpy.data.objects.new('p', me); s.collection.objects.link(ob); m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; B = T.nodes['Principled BSDF']; B.inputs['Roughness'].default_value = .8
    for f, cs in (('c', 'sRGB'), ('n', 'Non-Color')):
        t = T.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'/tmp/pas/{name}-{f}.png', check_existing=False); t.image.colorspace_settings.name = cs
        if f == 'c': T.links.new(t.outputs[0], B.inputs['Base Color'])
        else: k = T.nodes.new('ShaderNodeNormalMap'); k.space = 'OBJECT'; T.links.new(t.outputs[0], k.inputs['Color']); T.links.new(k.outputs[0], B.inputs['Normal'])
    me.materials.append(m); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); L.data.energy = 3; L.rotation_euler = (math.radians(50), 0, math.radians(60)); s.collection.objects.link(L); s.render.engine = 'CYCLES'; s.cycles.samples = 20; s.cycles.use_denoising = False; s.view_settings.view_transform = 'Standard'; s.render.resolution_x, s.render.resolution_y = 460, 560
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam
    for k, (p, t, f) in enumerate((((1.7, .7, 1.15), (0, 0, .78), 50), ((.1, 1.0, 1.25), (-.12, 0, .95), 38), ((.55, .27, 1.20), (-.2, 0, 1.14), 50))):
        cam.location = p; cam.data.lens = f; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'/tmp/pas/{name}_{k}.png'; bpy.ops.render.render(write_still=True)
    J = [Image.open(f'/tmp/pas/{name}_{k}.png').convert('RGB') for k in range(3)]; o = Image.new('RGB', (1380, 560)); [o.paste(i, (460 * k, 0)) for k, i in enumerate(J)]; o.save(f'/tmp/pas/{name}.png')
