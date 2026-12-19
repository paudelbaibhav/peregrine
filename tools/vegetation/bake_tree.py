# Make one game tree from an Infinigen tree, headless in Blender 4.2 (bpy).
#   python -I bake_tree.py <kind: pine|broad|bush> <seed> <outdir>
# Writes <outdir>/<kind>_<seed>.glb (low trunk + leaf cards), <kind>_<seed>_cards.png (leaf-card atlas),
# <kind>_<seed>_imposter.png (8 side views), <kind>_<seed>_bark.png, <kind>_<seed>.json (stats) and
# <kind>_<seed>_compare.png (original vs game version, for my own look).
import sys, os, json, math, time
import numpy as np
import bpy, bmesh, gin
from mathutils import Matrix, Vector

kind, seed, outdir = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.makedirs(outdir, exist_ok=True)
name = f'{kind}_{seed}'
T0 = time.time()
log = lambda *a: print('[bake]', f'{time.time()-T0:6.1f}s', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
from infinigen.assets.objects.trees import generate as tg

gin.clear_config(); gin.unlock_config()
if kind == 'pine':
    gin.bind_parameter('random_species.pine_chance', 1.0)
if kind == 'bush':
    fac = tg.BushFactory(seed)
else:
    fac = tg.TreeFactory(seed, season='summer', fruit_chance=0.0)
root = fac.spawn_asset(0)
try:
    fac.finalize_assets([root])
except Exception as e:
    log('finalize skipped:', e)
log('generated', root.name)

scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()

# ------------------------------------------------------------------ find parts
skel = next((o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'NODES' for m in o.modifiers)), None)
trunk = root if root.type == 'MESH' and not root.modifiers else None
if trunk is None:
    trunk = max((o for o in bpy.data.objects if o.type == 'MESH' and not o.modifiers and o.users_scene),
                key=lambda o: len(o.data.vertices))
protos, inst = {}, []
for d in dg.object_instances:
    if d.is_instance and d.object.type == 'MESH':
        nm = d.object.original.name
        protos.setdefault(nm, d.object.original)
        inst.append((nm, d.matrix_world.copy()))
log('trunk', trunk.name, len(trunk.data.vertices), 'verts; instances', len(inst), 'of', list(protos))

def tri_count(o):
    e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); n = len(m.loop_triangles); e.to_mesh_clear(); return n

orig_tris = tri_count(trunk) + sum(len(protos[n].data.polygons) * 2 for n, _ in inst)
height = trunk.dimensions.z

# ------------------------------------------------------------------ render helpers (Cycles CPU, unlit albedo-like)
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
if scene.world is None:
    scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0

cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam

def render(path, res, objs_visible):
    for o in scene.objects:
        if o is cam: continue
        o.hide_render = o not in objs_visible
    scene.render.resolution_x = res[0]; scene.render.resolution_y = res[1]
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

def aim(center, direction, up, ortho):
    d = Vector(direction).normalized()
    cam.location = Vector(center) - d * 50
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    q = d.to_track_quat('-Z', 'Y')
    cam_data.ortho_scale = ortho; cam_data.clip_end = 200

# ------------------------------------------------------------------ 1. leaf cards: each twig seen from its face and its side
# A twig lives in its own local space; its flat face is across its two biggest box sides.
CARD = 512
card_info = {}
tmpdir = os.path.join(outdir, '_tmp'); os.makedirs(tmpdir, exist_ok=True)
proto_list = [n for n in protos if len(protos[n].data.vertices) > 50]
for k, nm in enumerate(proto_list):
    o = protos[nm]
    # put a visible copy at the origin with identity transform
    c = o.copy(); scene.collection.objects.link(c); c.matrix_world = Matrix.Identity(4)
    bb = [Vector(v) for v in o.bound_box]
    lo = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
    hi = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    size = hi - lo; mid = (hi + lo) / 2
    axes = sorted(range(3), key=lambda i: -size[i])     # biggest first
    a0, a1, a2 = axes                                     # card spans a0 x a1, seen along a2
    views = []
    for vi, (along, span_u, span_v) in enumerate([(a2, a0, a1), (a1, a0, a2)]):
        dirv = [0, 0, 0]; dirv[along] = -1
        side = max(size[span_u], size[span_v]) * 1.02
        aim(mid, dirv, None, side)
        p = os.path.join(tmpdir, f'card_{k}_{vi}.png')
        render(p, (CARD, CARD), [c])
        views.append(dict(png=p, along=along, u=span_u, v=span_v, side=side))
    bpy.data.objects.remove(c)
    card_info[nm] = dict(mid=list(mid), views=views, size=list(size))
log('cards rendered', len(proto_list))

# Read back the camera framing: Blender ortho camera looking along -Z with Y up; for each view, work out which
# world axis maps to image right/up so the card quad gets matching UVs.
def cam_axes(dirv):
    d = Vector(dirv).normalized(); q = d.to_track_quat('-Z', 'Y')
    return q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0))

# atlas: 2 views per prototype, one row per prototype
n_p = len(proto_list)
cols, rows = 2, max(1, n_p)
atlas = np.zeros((rows * CARD, cols * CARD, 4), np.float32)
for k, nm in enumerate(proto_list):
    for vi, v in enumerate(card_info[nm]['views']):
        img = bpy.data.images.load(v['png']); px = np.array(img.pixels[:], np.float32).reshape(CARD, CARD, 4)
        bpy.data.images.remove(img)
        atlas[(rows - 1 - k) * CARD:(rows - k) * CARD, vi * CARD:(vi + 1) * CARD] = px   # pixels are bottom-up
        v['tile'] = (vi, k)
# bleed colour into transparent pixels so mipmaps don't go dark at leaf edges
rgb, a = atlas[..., :3], atlas[..., 3:4]
mask = (a[..., 0] > 0.3)
if mask.any():
    mean = rgb[mask].mean(0)
    rgb[~mask] = mean
atlas_img = bpy.data.images.new(f'{name}_cards', cols * CARD, rows * CARD, alpha=True)
atlas_img.pixels = atlas.ravel()
atlas_path = os.path.join(outdir, f'{name}_cards.png')
atlas_img.filepath_raw = atlas_path; atlas_img.file_format = 'PNG'; atlas_img.save()

# ------------------------------------------------------------------ 2. card mesh: two crossed quads per twig instance
# A browser can't draw thousands of twigs per tree: keep at most MAXTW twigs (picked at random, fixed seed) and
# make the kept cards a little bigger so the crown keeps its fullness (as games do for far tree levels).
MAXTW = {'pine': 1100, 'broad': 900, 'bush': 400}[kind]
cand = [(nm, M) for nm, M in inst if nm in card_info]
grow = 1.0
if len(cand) > MAXTW:
    rs = np.random.default_rng(seed); pick = rs.choice(len(cand), MAXTW, replace=False)
    grow = min(1.5, math.sqrt(len(cand) / MAXTW)) ** 0.8
    cand = [cand[i] for i in sorted(pick)]
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
for nm, M in cand:
    ci = card_info[nm]; mid = Vector(ci['mid'])
    for v in ci['views']:
        dirv = [0, 0, 0]; dirv[v['along']] = -1
        r, u = cam_axes(dirv); h = v['side'] / 2 * grow
        corners = [mid - r * h - u * h, mid + r * h - u * h, mid + r * h + u * h, mid - r * h + u * h]
        uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        tx, ty = v['tile']
        verts = [bm.verts.new(M @ p) for p in corners]
        f = bm.faces.new(verts)
        for loop, (uu, vv) in zip(f.loops, uvs):
            loop[uvl].uv = ((tx + uu) / cols, (ty + vv) / rows)
cards_me = bpy.data.meshes.new(f'{name}_leaves'); bm.to_mesh(cards_me); bm.free()
cards = bpy.data.objects.new(f'{name}_leaves', cards_me); scene.collection.objects.link(cards)

# ------------------------------------------------------------------ 3. low trunk: keep trunk and main limbs, decimate
lowt = trunk.copy(); lowt.data = trunk.data.copy(); scene.collection.objects.link(lowt)
lowt.name = f'{name}_trunk'
me = lowt.data
lv = me.attributes.get('level')
if lv is not None and lv.domain == 'POINT':
    levels = np.zeros(len(me.vertices)); lv.data.foreach_get('value', levels)
    keep_max = 1 if kind != 'bush' else 2
    bm = bmesh.new(); bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    kill = [bm.verts[i] for i in np.nonzero(levels > keep_max)[0]]
    bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(me); bm.free()
target = {'pine': 1200, 'broad': 1500, 'bush': 500}[kind]
n0 = len(me.polygons) * 2
if n0 > target:
    mod = lowt.modifiers.new('dec', 'DECIMATE'); mod.ratio = max(0.0005, target / n0)
    bpy.context.view_layer.objects.active = lowt
    with bpy.context.temp_override(object=lowt, active_object=lowt):
        bpy.ops.object.modifier_apply(modifier='dec')
# UVs about 1 unit = 1 m so the bark tile reads at real size
bpy.ops.object.select_all(action='DESELECT'); lowt.select_set(True); bpy.context.view_layer.objects.active = lowt
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT')
lowt.data.materials.clear()

# bark swatch: the tree's own bark material on a 1 m plane, seen from the front
bark_mat = next((m for m in trunk.data.materials if m and 'bark' in m.name.lower()), trunk.data.materials[0])
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, 0)); pl = bpy.context.object
pl.rotation_euler = (math.pi / 2, 0, 0); pl.data.materials.append(bark_mat)
aim((0, 0, 0), (0, 1, 0), None, 1.0)
bark_path = os.path.join(outdir, f'{name}_bark.png')
render(bark_path, (256, 256), [pl]); bpy.data.objects.remove(pl)

# ------------------------------------------------------------------ 4. imposter: the original tree from 8 sides
IMP = 256
bbox_pts = [trunk.matrix_world @ Vector(v) for v in trunk.bound_box]
zmax = max(p.z for p in bbox_pts); zmin = min(p.z for p in bbox_pts)
for nm, M in inst:
    p = M.translation; zmax = max(zmax, p.z)
rad = max(max(abs(p.x), abs(p.y)) for p in bbox_pts) + 0.6
for nm, M in inst:
    p = M.translation; rad = max(rad, math.hypot(p.x, p.y) + 0.6)
full_h = zmax - zmin + 0.6; side = max(full_h, 2 * rad)
center = (0, 0, zmin + side / 2 - 0.05)
orig_vis = [o for o in scene.objects if o not in (cards, lowt, cam)]
imp = np.zeros((IMP, IMP * 8, 4), np.float32)
for i in range(8):
    ang = i * math.tau / 8
    aim(center, (-math.sin(ang), math.cos(ang), 0), None, side)
    p = os.path.join(tmpdir, f'imp_{i}.png'); render(p, (IMP, IMP), orig_vis)
    img = bpy.data.images.load(p); imp[:, i * IMP:(i + 1) * IMP] = np.array(img.pixels[:], np.float32).reshape(IMP, IMP, 4); bpy.data.images.remove(img)
m = imp[..., 3] > 0.3
if m.any(): imp[..., :3][~m] = imp[..., :3][m].mean(0)
ii = bpy.data.images.new(f'{name}_imposter', IMP * 8, IMP, alpha=True); ii.pixels = imp.ravel()
imp_path = os.path.join(outdir, f'{name}_imposter.png'); ii.filepath_raw = imp_path; ii.file_format = 'PNG'; ii.save()

# ------------------------------------------------------------------ 5. game materials and glTF
def tex_mat(nm, path, alpha):
    mt = bpy.data.materials.new(nm); mt.use_nodes = True
    nt = mt.node_tree; bsdf = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.85
    if alpha:
        nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
        mt.blend_method = 'CLIP'; mt.alpha_threshold = 0.5
    return mt
cards.data.materials.append(tex_mat(f'{name}_leafmat', atlas_path, True))
lowt.data.materials.append(tex_mat(f'{name}_barkmat', bark_path, False))
for o in scene.objects: o.select_set(o in (cards, lowt))
glb = os.path.join(outdir, f'{name}.glb')
bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_format='GLB', export_apply=True,
                          export_yup=True, export_image_format='AUTO')

# ------------------------------------------------------------------ 6. side-by-side for my own look
aim(center, (0, 1, 0), None, side)
cmp_a = os.path.join(tmpdir, 'cmp_a.png'); render(cmp_a, (384, 384), orig_vis)
for o in (cards, lowt): o.hide_render = False
cmp_b = os.path.join(tmpdir, 'cmp_b.png'); render(cmp_b, (384, 384), [cards, lowt])
A = [np.array(bpy.data.images.load(p).pixels[:], np.float32).reshape(384, 384, 4) for p in (cmp_a, cmp_b)]
both = np.concatenate(A, 1); bgc = np.array([0.82, 0.86, 0.9])
both[..., :3] = both[..., :3] * both[..., 3:4] + bgc * (1 - both[..., 3:4]); both[..., 3] = 1
ci_ = bpy.data.images.new('cmp', 768, 384); ci_.pixels = both.ravel()
ci_.filepath_raw = os.path.join(outdir, f'{name}_compare.png'); ci_.file_format = 'PNG'; ci_.save()

stats = dict(kind=kind, seed=seed, height_m=round(full_h - 0.6, 2), width_m=round(2 * rad - 1.2, 2),
             original_triangles=int(orig_tris), trunk_triangles=tri_count(lowt), card_triangles=len(cards.data.polygons) * 2,
             twigs=len(inst), twigs_kept=len(cand), card_grow=round(grow, 2), glb_kb=round(os.path.getsize(glb) / 1024), imposter_views=8, imposter_side_m=round(side, 2),
             imposter_center_z=round(center[2], 2), seconds=round(time.time() - T0))
json.dump(stats, open(os.path.join(outdir, f'{name}.json'), 'w'), indent=1)
log('DONE', json.dumps(stats))
