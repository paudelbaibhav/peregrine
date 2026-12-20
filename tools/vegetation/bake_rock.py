# One game rock from an Infinigen rock, headless in Blender 4.2 (bpy):
#   python -I bake_rock.py <kind: boulder|rock> <seed> <outdir>
# Infinigen's BoulderFactory / BlenderRockFactory make a rock of a few million triangles. This keeps its shape at
# about 700 triangles (and a 90-triangle version for pebbles and far rocks), bakes the full rock's colour and small
# bumps onto the light one with Cycles (colour and normal pictures, 512 px), and writes <kind>_<seed>.glb with both
# versions, plus <kind>_<seed>.json (size, triangles) and <kind>_<seed>_compare.png (original vs light, for my look).
import sys, os, json, math, time
import numpy as np
import bpy
from mathutils import Vector

kind, seed, outdir = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.makedirs(outdir, exist_ok=True); name = f'{kind}_{seed}'
T0 = time.time(); log = lambda *a: print('[rock]', f'{time.time()-T0:6.1f}s', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
from infinigen.assets.objects.rocks import BoulderFactory, BlenderRockFactory

F = BoulderFactory if kind == 'boulder' else BlenderRockFactory
f = F(seed); src = f.spawn_asset(0)
try: f.finalize_assets([src])
except Exception as e: log('finalize skipped', e)
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()
# the full rock as one real mesh (modifiers applied)
src_eval = src.evaluated_get(dg)
hi_me = bpy.data.meshes.new_from_object(src_eval)
hi = bpy.data.objects.new(name + '_hi', hi_me); scene.collection.objects.link(hi); hi.matrix_world = src.matrix_world.copy()
for m in src.data.materials: hi.data.materials.append(m) if m and m.name not in [x.name for x in hi.data.materials if x] else None
src.hide_render = True; src.hide_viewport = True
# put the rock's base on z = 0, centred, so the game can sink it a little into the ground
bpy.context.view_layer.update()
co = np.empty(len(hi_me.vertices) * 3); hi_me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
M = np.array(hi.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
lo_, hi_ = co.min(0), co.max(0); c = (lo_ + hi_) / 2
hi.matrix_world.translation = Vector(hi.matrix_world.translation) - Vector((c[0], c[1], lo_[2]))
size = (hi_ - lo_)
n_hi = sum(len(p.vertices) - 2 for p in hi_me.polygons)
log('full rock', n_hi, 'triangles, size', size.round(2))

def low_copy(target, label, base=None):
    # from the full rock, or (for the pebble) from the light rock: one big cut from millions to ~100 triangles
    # left a torn, spiky shape, two steps keep it a stone
    bm_ = (base.data if base else hi_me); nb = sum(len(p.vertices) - 2 for p in bm_.polygons)
    me = bm_.copy(); o = bpy.data.objects.new(f'{name}_{label}', me); scene.collection.objects.link(o)
    o.matrix_world = (base or hi).matrix_world.copy()
    mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = max(1e-5, target / max(1, nb))
    bpy.context.view_layer.objects.active = o
    for x in scene.objects: x.select_set(x is o)
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        bpy.ops.object.modifier_apply(modifier='dec')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.clear()
    return o

lo = low_copy(700, 'rock')
far = low_copy(120, 'pebble', base=lo)

# bake the full rock's colour and bumps onto the light one
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 8
RES = 512
def bake(target, btype, label, cs):
    img = bpy.data.images.new(f'{name}_{label}', RES, RES, alpha=False)
    if cs != 'sRGB': img.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new(f'{name}_{label}_m'); mat.use_nodes = True
    nt = mat.node_tree; tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; nt.nodes.active = tn
    target.data.materials.clear(); target.data.materials.append(mat)
    for x in scene.objects: x.select_set(x in (hi, target))
    bpy.context.view_layer.objects.active = target
    bk = scene.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = float(max(size)) * 0.09; bk.max_ray_distance = float(max(size)) * 0.2;   # wider: 0.04 left black holes bk.margin = 8
    if btype == 'DIFFUSE':
        bk.use_pass_direct = False; bk.use_pass_indirect = False; bk.use_pass_color = True
    bpy.ops.object.bake(type=btype)
    p = os.path.join(outdir, f'{name}_{label}.png'); img.filepath_raw = p; img.file_format = 'PNG'; img.save()
    return p
col = bake(lo, 'DIFFUSE', 'color', 'sRGB'); log('colour baked')
nrm = bake(lo, 'NORMAL', 'normal', 'Non-Color'); log('normal baked')

def game_mat(o, normal):
    m = bpy.data.materials.new(o.name + '_mat'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(col); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    if normal:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(nrm); n.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    o.data.materials.clear(); o.data.materials.append(m)
game_mat(lo, True); game_mat(far, False)
# the far version reuses the same UV layout? No: decimation changed it; bake its own colour so it matches
far_col = bake(far, 'DIFFUSE', 'pebble_color', 'sRGB')
m = bpy.data.materials.new(far.name + '_mat'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(far_col); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
b.inputs['Roughness'].default_value = 0.85; far.data.materials.clear(); far.data.materials.append(m)

for x in scene.objects: x.select_set(x in (lo, far))
glb = os.path.join(outdir, name + '.glb')
bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_format='GLB', export_yup=True, export_image_format='AUTO')

# side by side for my look: full rock | light rock | pebble version
scene.cycles.samples = 24; scene.render.film_transparent = False
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3; so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
so.rotation_euler = (math.radians(50), 0, math.radians(30))
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('cam', cd); scene.collection.objects.link(cam); scene.camera = cam
side = float(max(size)) * 1.3; cd.ortho_scale = side
d = Vector((0.6, 1, -0.45)).normalized(); mid = Vector((0, 0, size[2] / 2))
cam.location = mid - d * 30; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
scene.render.resolution_x = scene.render.resolution_y = 320
shots = []
for o in (hi, lo, far):
    for x in (hi, lo, far): x.hide_render = x is not o
    p = os.path.join(outdir, f'_{name}_{o.name}.png'); scene.render.filepath = p; bpy.ops.render.render(write_still=True); shots.append(p)
ims = [np.array(bpy.data.images.load(p).pixels[:], np.float32).reshape(320, 320, 4) for p in shots]
both = np.concatenate(ims, 1); ci = bpy.data.images.new('cmp', 960, 320); ci.pixels = both.ravel()
ci.filepath_raw = os.path.join(outdir, name + '_compare.png'); ci.file_format = 'PNG'; ci.save()

tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
st = dict(kind=kind, seed=seed, size_m=[round(float(x), 3) for x in size], original_triangles=int(n_hi), rock_triangles=tri(lo),
          pebble_triangles=tri(far), glb_kb=round(os.path.getsize(glb) / 1024), seconds=round(time.time() - T0))
json.dump(st, open(os.path.join(outdir, name + '.json'), 'w'), indent=1)
log('DONE', json.dumps(st))
