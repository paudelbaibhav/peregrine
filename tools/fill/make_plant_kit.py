# Step 10 of the whole-map plan: the plants behind the edges, from his Poly Haven models in 4k/ (batch C, CC0 scans):
# shrub_01 (verges, slopes), fern_02 (damp shaded banks, the forest floor), dry_branches_medium_01 (forest edges,
# firewood). Each keeps its own textures (shrunk to 1024 WebP inside the file) and its cut-out leaves; a near version
# and a far one (about a sixth of the triangles), foot at 0, centred. Writes fill/plants/<name>.glb and plants.json.
# (dead_tree_trunk_02 was not in the push: the forest edge goes without it until it comes.)
#   python3 -I tools/fill/make_plant_kit.py
import os, json, zipfile, tempfile, glob
import bpy
from mathutils import Vector
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
OUT = os.path.join(root, 'fill', 'plants'); os.makedirs(OUT, exist_ok=True)
KIT = {'shrub': ('shrub_01_4k.gltf.zip', 6000), 'fern': ('fern_02_4k.gltf.zip', 3000), 'branches': ('dry_branches_medium_01_4k.gltf.zip', 4000)}
out = {}
for name, (zname, near_tris) in KIT.items():
    bpy.ops.wm.read_homefile(use_empty=True)
    tmp = tempfile.mkdtemp(); zipfile.ZipFile(os.path.join(root, '4k', zname)).extractall(tmp)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(tmp, '*.gltf'))[0])
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in list(bpy.context.scene.objects):
        if o != ob: bpy.data.objects.remove(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    ob.location -= Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)); bpy.ops.object.transform_apply(location=True)
    for img in bpy.data.images:
        if img.size[0] > 1024: img.scale(1024, 1024)
    tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    res = {}
    for lod, want in (('near', near_tris), ('far', max(300, near_tris // 6))):
        c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c)
        if want < tris0:
            m = c.modifiers.new('dec', 'DECIMATE'); m.ratio = want / tris0
            for o in bpy.context.scene.objects: o.select_set(o == c)
            bpy.context.view_layer.objects.active = c; bpy.ops.object.modifier_apply(modifier='dec')
        c.name = f'{name}_{lod}'
        res[lod] = sum(len(p.vertices) - 2 for p in c.data.polygons)
    bpy.data.objects.remove(ob)
    for o in bpy.context.scene.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), export_format='GLB', use_selection=True, export_yup=True,
        export_image_format='WEBP', export_materials='EXPORT')
    size = mx - mn
    out[name] = {'size': [round(size.x, 3), round(size.y, 3), round(size.z, 3)], 'tris': res, 'from_tris': tris0, 'source': zname.split('_4k')[0]}
    print(name, out[name], flush=True)
json.dump({'note': 'Made by tools/fill/make_plant_kit.py from his Poly Haven models (CC0) in 4k/. Sizes in metres (x, y, height).', 'plants': out}, open(os.path.join(OUT, 'plants.json'), 'w'), indent=1)
