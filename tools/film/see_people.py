import bpy, json, sys, os, math, numpy as np; from mathutils import Vector
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'people')); from skin import Person
S = json.load(open('/tmp/film/see.json')); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; n = len(S['poses']); L = len(S['who']); m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; B = T.nodes['Principled BSDF']; B.inputs['Roughness'].default_value = .85; a = T.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; T.links.new(a.outputs[0], B.inputs['Base Color'])
k = 0
for w in S['who']:
    p = Person(f'/tmp/film/people/{w}.bin')
    for name, b in S['poses']:
        V = p.at(b); me = bpy.data.meshes.new(name); me.from_pydata((V + [0, 1.05 * (k % 7), 0] ).tolist(), [], p.T.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[p.C, np.ones(len(p.C))].ravel()); me.materials.append(m); o = bpy.data.objects.new(name, me); o.rotation_euler = (0, 0, 0); s.collection.objects.link(o); o.location = (0, 0, -2.1 * (k // 7)); k += 1
rows = (k + 6) // 7; cols = min(7, k); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3.2; l.data.angle = .02; l.rotation_euler = (math.radians(48), 0, math.radians(120)); s.collection.objects.link(l); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; yaw = math.radians(float(os.environ.get('YAW', 28)))
c = Vector((0, 1.05 * (cols - 1) / 2, .9 - 2.1 * (rows - 1) / 2)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(1.05 * cols + .4, (2.1 * rows + .1) * 16 / 9); 
for o in list(s.collection.objects):
    if o.type == 'MESH': y = [v.co for v in o.data.vertices]; cy = 1.05 * (list(s.collection.objects).index(o) % 7); o.data.transform(__import__('mathutils').Matrix.Translation((0, cy, 0)) @ __import__('mathutils').Matrix.Rotation(-yaw, 4, 'Z') @ __import__('mathutils').Matrix.Translation((0, -cy, 0)))
cam.location = c + Vector((12, 0, 1.2)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1600, 900; s.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
