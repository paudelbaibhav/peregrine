# A quick look at the house kit in Blender (Cycles), before it goes into the game: a row of houses as they'd stand
# on a street, painted with the same photo sets the game uses.
#   python -I tools/houses/preview_kit.py OUT.png [ids comma-separated] [far]
import os, sys, json, math
import bpy

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
OUT = sys.argv[1]
info = json.load(open(os.path.join(root, 'houses', 'houses.json')))
ids = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else [v['id'] for v in info['variants']][:6]
FAR = len(sys.argv) > 3 and sys.argv[3] == 'far'
T = '/mnt/project-files/game-map/textures-2k'
SRC = '/mnt/project-files/game-map/houses/src'
SETS = {'W': 'red_bricks_04', 'T': 'grey_plaster_02', 'D': 'rough_wood', 'P': 'worn_planks', 'R': 'clay_roof_tiles_02',
        'S': 'wood_inlaid_stone_wall', 'F': 'wood_inlaid_stone_wall'}
TINT = {'D': (0.32, 0.2, 0.12, 1), 'T': (1.15, 1.08, 0.95, 1), 'P': (0.55, 0.42, 0.32, 1)}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(root, 'houses', 'houses.glb'))
sc = bpy.context.scene


def slot_material(mat):
    s = mat.name.split('_')[1].split('.')[0]
    mat.use_nodes = True; nt = mat.node_tree
    for nd in list(nt.nodes): nt.nodes.remove(nd)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs[0])
    uv = nt.nodes.new('ShaderNodeUVMap'); mp = nt.nodes.new('ShaderNodeMapping')
    k = 1 / info['tile'][s]; mp.inputs['Scale'].default_value = (k, k, 1)
    nt.links.new(uv.outputs[0], mp.inputs[0])
    if s == 'K':
        b.inputs['Base Color'].default_value = (0.015, 0.012, 0.01, 1); b.inputs['Roughness'].default_value = 0.7; return
    if s == 'L':
        def img(name, cs):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(SRC, name)); n.image.colorspace_settings.name = cs
            nt.links.new(mp.outputs[0], n.inputs[0]); return n
        c, m = img('lattice_diffuse.png', 'sRGB'), img('lattice_mask.png', 'Non-Color')
        nt.links.new(c.outputs[0], b.inputs['Base Color']); nt.links.new(m.outputs[0], b.inputs['Alpha']); return
    def img(kind, cs):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(T, f'{SETS[s]}_{kind}_2k.jpg'))
        n.image.colorspace_settings.name = cs; nt.links.new(mp.outputs[0], n.inputs[0]); return n
    c = img('diff', 'sRGB')
    if s in TINT:
        mx = nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        mx.inputs[2].default_value = TINT[s]; nt.links.new(c.outputs[0], mx.inputs[1]); nt.links.new(mx.outputs[0], b.inputs['Base Color'])
    else: nt.links.new(c.outputs[0], b.inputs['Base Color'])
    r = img('rough', 'Non-Color'); nt.links.new(r.outputs[0], b.inputs['Roughness'])
    nm = img('nor_gl', 'Non-Color'); nn = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nm.outputs[0], nn.inputs[1]); nt.links.new(nn.outputs[0], b.inputs['Normal'])


for m in bpy.data.materials:
    if m.name.startswith('slot_'): slot_material(m)
# a row: each house beside the last, fronts on one line (glTF import: road toward -y again)
x = 0
keep = []
for i in ids:
    o = bpy.data.objects[i + ('_far' if FAR else '')]
    w = next(v['width'] for v in info['variants'] if v['id'] == i)
    o.location = (x + w / 2, 0, 0); x += w; keep.append(o)
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
# street, light, camera
bpy.ops.mesh.primitive_plane_add(size=200, location=(x / 2, -20, 0))
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(-30))); bpy.context.active_object.data.energy = 4
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.9, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
CAM = [float(c) for c in os.environ.get('CAM', '0.3,-16,2.2,86,-22').split(',')]
bpy.ops.object.camera_add(location=(x * CAM[0], CAM[1], CAM[2]), rotation=(math.radians(CAM[3]), 0, math.radians(CAM[4])))
cam = bpy.context.active_object; cam.data.lens = 22; sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 960, 540
sc.view_settings.view_transform = 'AgX'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('->', OUT)
